/* Servidor do FRB Fantasy e das Apostas.
   Um único objeto (Liga) guarda contas, times e apostas num banco SQLite e atende um pedido de cada vez,
   então ninguém gasta o mesmo cristal duas vezes. As regras são as de fantasy-regras.js, iguais às do site.
   O navegador só pede ações: preço, cotação, prazo e saldo são sempre conferidos aqui. */
import { DurableObject } from 'cloudflare:workers';
import '../fantasy-regras.js';
const F = globalThis.FRBRegras;

class Erro extends Error { constructor(m, s = 400) { super(m); this.s = s; } }
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sorte = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
async function hashSenha(s, sal) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(s), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(sal), iterations: 100000 }, k, 256));
}
// compara sem revelar pelo tempo onde está a diferença
const igual = async (a, b) => { const [x, y] = await Promise.all([sha(a), sha(b)]); let d = 0; for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i); return d === 0; };
const chaveNick = n => n.normalize('NFKC').toLowerCase();

export class Liga extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql; this.freio = new Map(); this.lidoEm = 0;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS jogador (id TEXT PRIMARY KEY, chave TEXT UNIQUE NOT NULL, sal TEXT NOT NULL, senha TEXT NOT NULL, u TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessao (tk TEXT PRIMARY KEY, id TEXT NOT NULL, em INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS sessao_id ON sessao (id);
      CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);`);
    this.closes = this.meta('closes') || {}; this.ov = this.meta('ov') || {};
    const d = this.meta('dados'); if (d) this.usa(d);
  }
  meta(k, v) {
    if (v === undefined) { const r = this.sql.exec('SELECT v FROM meta WHERE k = ?', k).toArray()[0]; return r ? JSON.parse(r.v) : null; }
    this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', k, JSON.stringify(v));
  }
  usa(d) { this.D = d; this.M = F.mercado(d); this.txt = JSON.stringify(d); this.rk = null; }
  async dados() {
    if (Date.now() - this.lidoEm < 60e3 && this.D) return;
    this.lidoEm = Date.now();
    try {
      const r = await fetch(this.env.DADOS, { cf: { cacheTtl: 30 } }); if (!r.ok) throw new Error('mercado.json ' + r.status);
      const d = await r.json(); if (d.v !== 1 || !d.eventos?.length || !Object.keys(d.ratings || {}).length || !d.ativos?.p?.length) throw new Error('mercado.json inválido');
      if (JSON.stringify(d) !== this.txt) { this.usa(d); this.meta('dados', d); }
    } catch (e) { console.error('dados', e.message); if (!this.D) { this.lidoEm = 0; throw new Erro('Os dados do campeonato não carregaram. Tente de novo em um minuto.', 503); } }
  }
  // limite simples por chave: n tentativas a cada ms
  limite(k, n, ms) {
    const t = Date.now(); if (this.freio.size > 5000) for (const [x, v] of this.freio) if (v.f < t) this.freio.delete(x);
    let v = this.freio.get(k); if (!v || v.f < t) this.freio.set(k, v = { n: 0, f: t + ms });
    if (++v.n > n) throw new Erro('Muitas tentativas. Espere um pouco e tente de novo.', 429);
  }
  ler(id) { const r = this.sql.exec('SELECT u FROM jogador WHERE id = ?', id).toArray()[0]; return r ? JSON.parse(r.u) : null; }
  gravar(u) { this.sql.exec('UPDATE jogador SET u = ? WHERE id = ?', JSON.stringify(u), u.id); this.rk = null; }
  rodadas(agora) { if (F.fecharRodadas(this.D, this.closes, agora, this.ov)) this.meta('closes', this.closes); }
  ranking(agora) {
    if (this.rk && agora - this.rkEm < 30e3) return this.rk;
    const l = this.sql.exec('SELECT u FROM jogador').toArray().map(r => { const u = JSON.parse(r.u); if (F.atualiza(u, this.D, this.M, this.closes, agora)) this.sql.exec('UPDATE jogador SET u = ? WHERE id = ?', JSON.stringify(u), u.id); return F.linhaRanking(u, this.D, this.M); });
    this.rkEm = agora; return this.rk = l;
  }
  // devolve os 100 primeiros de cada lista, mais a linha de quem pediu
  rankingDe(u, agora) {
    const l = this.ranking(agora), fica = new Set(), pega = f => l.filter(x => f(x) != null).sort((a, b) => f(b) - f(a)).slice(0, 100).forEach(x => fica.add(x));
    pega(x => x.pat); pega(x => x.ovr); this.D.eventos.forEach(e => pega(x => x.rod[e.k]?.pt));
    const out = [...fica].map(x => u && x.n === u.nick ? { ...x, eu: 1 } : x);
    if (u && !out.some(x => x.eu)) { const x = l.find(y => y.n === u.nick); if (x) out.push({ ...x, eu: 1 }); }
    return out;
  }
  async abrir(id) { const tk = sorte(24); this.sql.exec('DELETE FROM sessao WHERE em < ?', Date.now() - 180 * 864e5); this.sql.exec('INSERT INTO sessao (tk, id, em) VALUES (?, ?, ?)', await sha(tk), id, Date.now()); return tk; }

  async pedido(b, ip) {
    const acao = String(b.acao || ''); this.limite('ip' + ip, 240, 60e3);
    await this.dados();
    let u = null, tk; const th = typeof b.tk === 'string' ? await sha(b.tk) : '';
    if (acao === 'criar' || acao === 'entrar') {
      const nick = String(b.nick || '').trim(), senha = String(b.senha || '');
      if (!F.nickOk(nick)) throw new Erro('O nick precisa ter de 3 a 16 letras, números, espaço, ponto, hífen ou _.');
      const ch = chaveNick(nick);
      if (acao === 'criar') {
        if (senha.length < 8 || senha.length > 72) throw new Erro('A senha precisa ter de 8 a 72 caracteres.');
        this.limite('novo' + ip, 5, 864e5);
        const sal = sorte(16), h = await hashSenha(senha, sal), id = sorte(8);
        // sem await daqui até gravar: dois pedidos com o mesmo nick não passam juntos
        if (this.sql.exec('SELECT 1 FROM jogador WHERE chave = ?', ch).toArray().length) throw new Erro('Esse nick já existe. Escolha outro.', 409);
        this.sql.exec('INSERT INTO jogador (id, chave, sal, senha, u) VALUES (?, ?, ?, ?, ?)', id, ch, sal, h, JSON.stringify(F.novo(id, nick, Date.now())));
        this.rk = null; tk = await this.abrir(id); u = this.ler(id);
      } else {
        this.limite('in' + ip, 20, 9e5); this.limite('in' + ch, 10, 9e5);
        const r = this.sql.exec('SELECT id, sal, senha FROM jogador WHERE chave = ?', ch).toArray()[0], h = await hashSenha(senha.slice(0, 72), r ? r.sal : 'x');
        if (!r || !await igual(h, r.senha)) throw new Erro('Nick ou senha incorretos.', 403);
        tk = await this.abrir(r.id); u = this.ler(r.id);
      }
    } else if (th) {
      const s = this.sql.exec('SELECT id FROM sessao WHERE tk = ?', th).toArray()[0]; u = s ? this.ler(s.id) : null;
      if (!u) throw new Erro('Sua sessão acabou. Entre de novo.', 401);
    }
    if (acao === 'sair') { if (th) this.sql.exec('DELETE FROM sessao WHERE tk = ?', th); return {}; }

    // daqui para baixo não há await fora de 'org': cada pedido lê, decide e grava sem ser interrompido
    if (acao === 'org') await this.org(b, ip);
    const agora = Date.now(); this.rodadas(agora);
    if (u) {
      u = this.ler(u.id); if (!u) throw new Erro('Conta não encontrada.', 401);
      let mudou = F.atualiza(u, this.D, this.M, this.closes, agora);
      if (Object.prototype.hasOwnProperty.call(F.ACOES, acao)) {
        const e = F.ACOES[acao](u, { D: this.D, M: this.M, R: F.rodada(this.D, agora, this.ov), ov: this.ov, agora }, b);
        if (e) { if (mudou) this.gravar(u); throw new Erro(e); }
        F.atualiza(u, this.D, this.M, this.closes, agora); mudou = true;
      }
      if (mudou) this.gravar(u);
    } else if (Object.prototype.hasOwnProperty.call(F.ACOES, acao)) throw new Erro('Entre na sua conta primeiro.', 401);
    const out = { ov: this.ov, u, tk };
    if (acao === 'estado' || acao === 'criar' || acao === 'entrar') out.d = this.D;
    if (['estado', 'ranking', 'org', 'criar', 'entrar'].includes(acao)) out.rank = this.rankingDe(u, agora);
    return out;
  }
  async org(b, ip) {
    this.limite('org' + ip, 60, 6e5);
    const c = this.env.CHAVE_ORG || ''; if (c.length < 12) throw new Erro('A chave da organização ainda não foi configurada no Cloudflare.', 403);
    if (!await igual(String(b.chave || ''), c)) { this.limite('org!' + ip, 8, 9e5); throw new Erro('Chave incorreta.', 403); }
    if (b.k !== undefined) {
      const [ev, ss] = String(b.k).split(':'), e = this.D.eventos.find(x => x.k === ev); if (!e || (ss && !e.ss.includes(ss)) || !['', 'aberto', 'fechado'].includes(b.v)) throw new Erro('Ajuste inválido.');
      const k = ss ? ev + ':' + ss : ev; if (b.v) this.ov[k] = b.v; else delete this.ov[k];
      // reabrir uma rodada que ainda não tem resultado desfaz o time guardado no fechamento
      if (!ss && b.v !== 'fechado' && this.closes[ev] && F.fase(this.D, e, Date.now(), this.ov) === 'aberto') {
        delete this.closes[ev]; this.meta('closes', this.closes);
        this.sql.exec('SELECT u FROM jogador').toArray().forEach(r => { const u = JSON.parse(r.u); if (u.rod[ev]) { delete u.rod[ev]; this.gravar(u); } });
      }
      this.meta('ov', this.ov);
    }
    if (b.nick !== undefined) {
      const r = this.sql.exec('SELECT id FROM jogador WHERE chave = ?', chaveNick(String(b.nick).trim())).toArray()[0]; if (!r) throw new Erro('Não achei esse nick.');
      const n = String(b.novo || '').trim();
      if (!n) { this.sql.exec('DELETE FROM sessao WHERE id = ?', r.id); this.sql.exec('DELETE FROM jogador WHERE id = ?', r.id); }
      else {
        if (!F.nickOk(n)) throw new Erro('Nick novo inválido.');
        if (this.sql.exec('SELECT 1 FROM jogador WHERE chave = ? AND id <> ?', chaveNick(n), r.id).toArray().length) throw new Erro('Esse nick já existe.');
        const u = this.ler(r.id); u.nick = n; this.gravar(u); this.sql.exec('UPDATE jogador SET chave = ? WHERE id = ?', chaveNick(n), r.id);
      }
      this.rk = null;
    }
  }
  async fetch(req) {
    let s = 200, j;
    try { j = await this.pedido(JSON.parse(await req.text()), req.headers.get('x-ip') || '-'); }
    catch (e) { if (e instanceof Erro) { s = e.s; j = { erro: e.message }; } else if (e instanceof SyntaxError) { s = 400; j = { erro: 'Pedido inválido.' }; } else { console.error(e.stack || e); s = 500; j = { erro: 'Erro no servidor. Tente de novo.' }; } }
    return Response.json(j, { status: s });
  }
}

export default {
  async fetch(req, env) {
    const o = req.headers.get('origin') || '', ok = String(env.ORIGENS || '').split(',').map(x => x.trim()).includes(o), h = { 'access-control-allow-origin': ok ? o : 'null', vary: 'origin', 'cache-control': 'no-store' };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...h, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } });
    if (new URL(req.url).pathname !== '/api' || req.method !== 'POST') return new Response('FRB Fantasy', { status: 404, headers: h });
    if (!ok) return Response.json({ erro: 'Site não autorizado.' }, { status: 403, headers: h });
    if (Number(req.headers.get('content-length') || 0) > 4096) return Response.json({ erro: 'Pedido grande demais.' }, { status: 413, headers: h });
    const r = await env.LIGA.get(env.LIGA.idFromName('frb27')).fetch('https://liga/', { method: 'POST', body: await req.text(), headers: { 'x-ip': req.headers.get('cf-connecting-ip') || '-' } });
    return new Response(r.body, { status: r.status, headers: { ...h, 'content-type': 'application/json' } });
  }
};
