// Vercel Serverless Function: /api/piloto-do-dia
//
// Votação "Piloto do Dia" (estilo Driver of the Day da F1).
//   GET  /api/piloto-do-dia            -> votação da última corrida com resultado (abre sozinha)
//   GET  /api/piloto-do-dia?race=r3    -> votação da corrida r3 (só lê)
//   POST /api/piloto-do-dia {race, d, dev, t} -> registra o voto
//
// Anti-spam:
//  - 1 voto por IP por corrida. O IP vem da Vercel (o visitante não consegue inventar)
//    e só o hash dele é guardado. Em IPv6 conta a rede inteira (/64) do aparelho.
//  - 1 voto por dispositivo: id do navegador (localStorage) + cookie httpOnly.
//  - O voto precisa de um "ticket" assinado que a página pega ao abrir a votação
//    (vale 30 min, e só depois de 1 s), então robô que só manda POST não vota.
//  - Só aceita pedidos vindos do próprio site (Origin).
//  - Quem confere tudo é o banco (supabase/piloto-do-dia.sql), com a chave VOTE_KEY.
const crypto = require('crypto');
const vm = require('vm');

const SUPA_URL = process.env.SUPABASE_URL || 'https://cgkrzigccgsgkonpelaf.supabase.co';
const SUPA_ANON = process.env.SUPABASE_ANON_KEY || 'sb_publishable_xmDinSo7H_eZpmTHM0RYSg_HPWVus2e';
const KEY = process.env.VOTE_KEY || '';
const HOURS = 24;
const RACE = /^r\d{1,2}$/;
const DEV = /^[a-z0-9]{16,64}$/;

const sha = s => crypto.createHash('sha256').update(KEY + '|' + s).digest('hex').slice(0, 40);
const hmac = s => crypto.createHmac('sha256', KEY).update(s).digest('hex').slice(0, 32);

function clientIp(req) {
  const h = req.headers;
  let ip = String(h['x-vercel-forwarded-for'] || h['x-real-ip'] || h['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '').split(',')[0].trim();
  if (ip.startsWith('::ffff:')) ip = ip.slice(7);
  if (ip.includes(':')) { // IPv6: um aparelho costuma ter a rede /64 inteira
    const full = ip.split('::');
    const a = full[0] ? full[0].split(':') : [], b = full[1] !== undefined && full[1] ? full[1].split(':') : [];
    const parts = full.length > 1 ? [...a, ...Array(8 - a.length - b.length).fill('0'), ...b] : a;
    ip = parts.slice(0, 4).map(x => (x || '0').toLowerCase().replace(/^0+(?=.)/, '')).join(':') + '::/64';
  }
  return ip;
}

function cookies(req) {
  const out = {};
  String(req.headers.cookie || '').split(';').forEach(c => { const i = c.indexOf('='); if (i > 0) out[c.slice(0, i).trim()] = c.slice(i + 1).trim(); });
  return out;
}

async function rpc(fn, args) {
  const r = await fetch(`${SUPA_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SUPA_ANON, authorization: 'Bearer ' + SUPA_ANON, 'content-type': 'application/json' },
    body: JSON.stringify(args)
  });
  const tx = await r.text();
  if (!r.ok) throw new Error('banco ' + r.status + ' ' + tx.slice(0, 200));
  return tx ? JSON.parse(tx) : null;
}

// Dados da liga: calendário do data.js + resultados (do banco, se tiver; senão do data.js)
let baseCache = null;
async function league(host) {
  if (!baseCache || Date.now() - baseCache.at > 5 * 60e3) {
    const code = await (await fetch(`https://${host}/data.js`)).text();
    const ctx = { window: {} };
    vm.runInNewContext(code, ctx, { timeout: 500 });
    baseCache = { at: Date.now(), data: ctx.window.FRB || {} };
  }
  const base = baseCache.data;
  let results = base.results || {};
  try {
    const r = await fetch(`${SUPA_URL}/rest/v1/league?key=eq.results&select=data`, { headers: { apikey: SUPA_ANON, authorization: 'Bearer ' + SUPA_ANON } });
    const rows = await r.json();
    if (Array.isArray(rows) && rows[0] && rows[0].data) results = rows[0].data;
  } catch (e) { /* fica com o data.js */ }
  const races = (base.calendar || []).filter(e => e.kind === 'race');
  return { races, results };
}

// Os 5 candidatos: vencedor, 2º, 3º e os dois que mais ganharam posições
// (largada = ordem da classificação). Se faltar quem ganhou posições, entra o 4º, 5º...
function pickCandidates(ses) {
  const race = (ses.race || []).filter(x => x && x.d);
  if (race.length < 2) return null;
  const out = [];
  const add = (d, why, gain) => { if (out.length < 5 && !out.some(o => o.d === d)) out.push(gain ? { d, why, gain } : { d, why }); };
  race.slice(0, 3).forEach((x, i) => add(x.d, ['win', 'p2', 'p3'][i]));
  const grid = (ses.quali || []).map(x => x && x.d);
  if (grid.length) {
    race.map((x, i) => ({ d: x.d, st: x.st, gain: grid.indexOf(x.d) >= 0 ? grid.indexOf(x.d) - i : 0 }))
      .filter(x => !x.st && x.gain > 0)
      .sort((a, b) => b.gain - a.gain)
      .forEach(x => add(x.d, 'gain', x.gain));
  }
  race.filter(x => !x.st).forEach((x, i) => add(x.d, 'pos', 0));
  return out;
}

module.exports = async (req, res) => {
  res.setHeader('cache-control', 'no-store');
  if (!KEY) { res.status(503).json({ error: 'votação ainda não configurada (falta VOTE_KEY na Vercel)' }); return; }
  const host = String(req.headers.host || '');
  const ip = clientIp(req);
  const ipMark = 'ip:' + sha(ip);
  const ck = cookies(req);
  let dev = DEV.test(ck.frb_dev || '') ? ck.frb_dev : '';
  if (!dev) {
    dev = crypto.randomBytes(16).toString('hex');
    res.setHeader('set-cookie', `frb_dev=${dev}; Path=/api; Max-Age=31536000; HttpOnly; Secure; SameSite=Strict`);
  }

  try {
    if (req.method === 'GET') {
      const q = req.query || {};
      const local = DEV.test(String(q.dev || '')) ? String(q.dev) : '';
      const marks = [ipMark, 'dv:' + sha(dev), ...(local ? ['dv:' + sha(local)] : [])];
      const { races, results } = await league(host);
      const done = races.filter(r => (((results['r' + r.round] || {}).sessions || {}).race || []).length > 0);
      const latest = done[done.length - 1];
      let race = RACE.test(String(q.race || '')) ? String(q.race) : latest ? 'r' + latest.round : '';
      if (!race) { res.status(200).json({ poll: null }); return; }
      const isLatest = latest && race === 'r' + latest.round;
      const cands = isLatest ? pickCandidates((results[race] || {}).sessions || {}) : null;
      const st = await rpc('dotd_state', { p_key: KEY, p_race: race, p_marks: marks, p_open: cands, p_hours: HOURS });
      if (!st) { res.status(200).json({ poll: null, race }); return; }
      const ts = Date.now();
      st.t = ts + '.' + hmac(`${race}|${ipMark}|${ts}`);
      st.latest = !!isLatest;
      res.status(200).json({ poll: st });
      return;
    }

    if (req.method === 'POST') {
      const origin = String(req.headers.origin || '');
      if (origin && origin !== `https://${host}` && !(/^localhost(:\d+)?$/.test(host) && origin === `http://${host}`)) { res.status(403).json({ error: 'pedido de fora do site' }); return; }
      let b = req.body;
      if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
      b = b || {};
      const race = String(b.race || ''), d = String(b.d || ''), local = String(b.dev || ''), t = String(b.t || '');
      if (!RACE.test(race) || !/^[A-Za-z0-9_.-]{1,40}$/.test(d)) { res.status(400).json({ error: 'voto inválido' }); return; }
      const [ts, sig] = t.split('.');
      const age = Date.now() - Number(ts);
      if (!sig || sig !== hmac(`${race}|${ipMark}|${ts}`) || !(age > 1000 && age < 30 * 60e3)) {
        res.status(400).json({ error: 'a página ficou aberta muito tempo, atualize e tente de novo', code: 'ticket' }); return;
      }
      const marks = [ipMark, 'dv:' + sha(dev), ...(DEV.test(local) ? ['dv:' + sha(local)] : [])];
      const r = await rpc('dotd_vote', { p_key: KEY, p_race: race, p_driver: d, p_marks: marks });
      const msg = { ok: 'Voto registrado!', repetido: 'Já existe um voto desta conexão ou deste aparelho nesta corrida.', fechada: 'A votação desta corrida já terminou.', invalido: 'Esse piloto não está na votação.' };
      res.status(r === 'ok' ? 200 : r === 'repetido' ? 409 : 400).json({ result: r, msg: msg[r] || r });
      return;
    }

    res.status(405).json({ error: 'método não aceito' });
  } catch (e) {
    res.status(502).json({ error: 'não deu para falar com o banco da votação agora' });
  }
};

module.exports.pickCandidates = pickCandidates;
module.exports.clientIp = clientIp;
