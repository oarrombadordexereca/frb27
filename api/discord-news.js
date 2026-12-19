// Vercel Serverless Function: /api/discord-news
// Publica notícias novas do site no canal do Discord da liga, por um webhook.
// Quem chama é o próprio site, no navegador de um admin logado: a função confere no Supabase
// se o login é de administrador antes de postar. O endereço do webhook fica só na Vercel,
// na variável de ambiente DISCORD_WEBHOOK_URL (nunca no código nem no banco público).
const SUPA_URL = process.env.SUPABASE_URL || 'https://cgkrzigccgsgkonpelaf.supabase.co';
const SUPA_KEY = process.env.SUPABASE_ANON_KEY || 'sb_publishable_xmDinSo7H_eZpmTHM0RYSg_HPWVus2e';
const SITE = (process.env.SITE_URL || 'https://frb27-gilt.vercel.app').replace(/\/$/, '');
// Cargo marcado nas notícias (ID numérico do cargo @(PING) Media). Pode ser trocado pela variável DISCORD_ROLE_ID.
const ROLE_ID = String(process.env.DISCORD_ROLE_ID || '1575147262416392192').trim();
const ROLE = /^\d{15,22}$/.test(ROLE_ID) ? ROLE_ID : '';
const HOOK = /^https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;
const clip = (s, n) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.status(405).json({ error: 'use POST' }); return; }
  const hook = String(process.env.DISCORD_WEBHOOK_URL || '').trim();
  if (!HOOK.test(hook)) { res.status(501).json({ error: 'webhook do Discord não configurado na Vercel' }); return; }
  const tok = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!tok) { res.status(401).json({ error: 'faça login no painel' }); return; }
  try {
    const r = await fetch(SUPA_URL + '/rest/v1/rpc/is_admin', { method: 'POST', headers: { apikey: SUPA_KEY, authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: '{}' });
    if (!r.ok || (await r.json()) !== true) { res.status(403).json({ error: 'conta sem permissão de administrador' }); return; }
  } catch (e) { res.status(502).json({ error: 'não consegui conferir o login' }); return; }

  let body = req.body || {};
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  const items = (Array.isArray(body.items) ? body.items : []).slice(0, 10);
  const sent = [];
  for (const it of items) {
    const color = parseInt(String(it.color || '').replace('#', ''), 16);
    const embed = {
      title: clip(it.title, 256),
      description: clip(it.text, 4000),
      url: SITE + '/#noticias',
      color: Number.isFinite(color) ? color : 0x6a00f4,
      footer: { text: clip(['Formula Pro News', it.tag].filter(Boolean).join(' · '), 200) },
      timestamp: new Date().toISOString()
    };
    if (/^https:\/\/[^\s"'<>]+$/.test(String(it.thumb || ''))) embed.thumbnail = { url: String(it.thumb) };
    // O cargo é marcado uma vez por envio, na primeira notícia, para não notificar a mesma pessoa várias vezes seguidas.
    const ping = ROLE && !sent.length;
    const payload = JSON.stringify({ username: 'Formula Pro News', content: ping ? '<@&' + ROLE + '>' : undefined, embeds: [embed], allowed_mentions: ping ? { parse: [], roles: [ROLE] } : { parse: [] } });
    let d = await fetch(hook + '?wait=true', { method: 'POST', headers: { 'content-type': 'application/json' }, body: payload });
    if (d.status === 429) { const j = await d.json().catch(() => ({})); await sleep(Math.min(5000, (j.retry_after || 1) * 1000)); d = await fetch(hook + '?wait=true', { method: 'POST', headers: { 'content-type': 'application/json' }, body: payload }); }
    if (!d.ok) break;
    sent.push(String(it.id));
    await sleep(600);
  }
  res.status(200).json({ sent });
};
