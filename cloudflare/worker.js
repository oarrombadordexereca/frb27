/* Servidor do FRB Fantasy e das Apostas.
   Um único objeto (Liga) guarda contas, times e apostas num banco SQLite e atende um pedido de cada vez,
   então ninguém gasta o mesmo cristal duas vezes. As regras são as de fantasy-regras.js, iguais às do site.
   O navegador só pede ações: preço, cotação, prazo e saldo são sempre conferidos aqui. */
import { DurableObject } from 'cloudflare:workers';
import '../fantasy-regras.js';
import { rascunho, rotaRascunhos } from './rascunhos.js';
import { site, rotaSite } from './site.js';
import { votos } from './votos.js';
const F = globalThis.FRBRegras;

class Erro extends Error { constructor(m, s = 400, x) { super(m); this.s = s; this.x = x; } }
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sorte = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
async function hashSenha(s, sal) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(s), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(sal), iterations: 100000 }, k, 256));
}
// compara sem revelar pelo tempo onde está a diferença
const igual = async (a, b) => { const [x, y] = await Promise.all([sha(a), sha(b)]); let d = 0; for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i); return d === 0; };
// número de 0 a 1 para os pacotinhos, sorteado aqui e nunca no navegador
const dado = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

// uma casa com IPv6 tem bilhões de endereços: vale o prefixo /64 dela, que é o mesmo para todos os aparelhos
const rede = ip => {
  if (!ip.includes(':') || ip.includes('.')) return ip;
  const [a, b] = ip.toLowerCase().split('::'), x = a ? a.split(':') : [], y = b ? b.split(':') : [];
  return (b === undefined ? x : [...x, ...Array(Math.max(0, 8 - x.length - y.length)).fill('0'), ...y]).slice(0, 4).map(h => h.replace(/^0+(?=.)/, '')).join(':');
};

// limpeza pedida pelo dono da liga em 24/12/2026: contas repetidas da mesma pessoa. Roda uma vez, só apaga conta criada antes
// de `ate` e guarda uma cópia na tabela apagada. Os nicks ficam livres na hora
const LIMPEZA = { k: 'limpeza-1', ate: 1798151417000, chaves: ['neto', 'netorossi.27', 'Neto Rossi 2', 'Neto Rossi 3', 'Neto Rossi 4'].map(F.chaveNick) };

export class Liga extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql; this.freio = new Map(); this.lidoEm = 0;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS jogador (id TEXT PRIMARY KEY, chave TEXT UNIQUE NOT NULL, sal TEXT NOT NULL, senha TEXT NOT NULL, u TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessao (tk TEXT PRIMARY KEY, id TEXT NOT NULL, em INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS sessao_id ON sessao (id);
      CREATE TABLE IF NOT EXISTS freio (k TEXT PRIMARY KEY, n INTEGER NOT NULL, f INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS aparelho (dv TEXT NOT NULL, id TEXT NOT NULL, PRIMARY KEY (dv, id));
      CREATE INDEX IF NOT EXISTS aparelho_id ON aparelho (id);
      CREATE TABLE IF NOT EXISTS antes (id TEXT NOT NULL, em INTEGER NOT NULL, u TEXT NOT NULL, PRIMARY KEY (id, em));
      CREATE TABLE IF NOT EXISTS feito (id TEXT NOT NULL, pid TEXT NOT NULL, em INTEGER NOT NULL, r TEXT NOT NULL, PRIMARY KEY (id, pid));
      CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);`);
    this.closes = this.meta('closes') || {}; this.ov = this.meta('ov') || {};
    const d = this.meta('dados'); if (d) this.usa(d);
    if (!this.meta(LIMPEZA.k)) ctx.storage.transactionSync(() => this.limpa());
  }
  meta(k, v) {
    if (v === undefined) { const r = this.sql.exec('SELECT v FROM meta WHERE k = ?', k).toArray()[0]; return r ? JSON.parse(r.v) : null; }
    this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', k, JSON.stringify(v));
  }
  usa(d) { this.D = d; this.M = F.mercado(d); this.txt = JSON.stringify(d); this.rk = null; let h = 5381; for (let i = 0; i < this.txt.length; i++) h = (h * 33 ^ this.txt.charCodeAt(i)) >>> 0; this.vd = h.toString(36); }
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
  // limite que fica no banco, para as tentativas de senha continuarem contadas se o servidor reiniciar
  erros(k) { const r = this.sql.exec('SELECT n, f FROM freio WHERE k = ?', k).toArray()[0]; return r && r.f > Date.now() ? r.n : 0; }
  errou(k, ms) { const t = Date.now(), n = this.erros(k); this.sql.exec('DELETE FROM freio WHERE f < ?', t); this.sql.exec('INSERT INTO freio (k, n, f) VALUES (?, 1, ?) ON CONFLICT (k) DO UPDATE SET n = ?', k, t + ms, n + 1); }
  // confere a senha com limite por rede+conta, por rede e por conta. Aparelho que já entrou nessa conta tem o próprio
  // limite, então ninguém consegue trancar o dono errando a senha dele de outro lugar
  async confere(r, ch, senha, ip, dv) {
    const ks = dv ? [['d' + dv + '|' + ch, 10]] : [['a' + ip + '|' + ch, 6], ['b' + ip, 25], ['c' + ch, 100]];
    if (ks.some(([k, n]) => this.erros(k) >= n)) throw new Erro('Muitas senhas erradas. Espere 15 minutos e tente de novo.', 429);
    ks.forEach(([k]) => this.errou(k, 9e5)); // conta antes de conferir: pedidos ao mesmo tempo não passam do limite
    const h = await hashSenha(senha.slice(0, 72), r ? r.sal : 'x'); if (!r || !await igual(h, r.senha)) return false;
    ks.forEach(([k], i) => i ? this.sql.exec('UPDATE freio SET n = max(0, n - 1) WHERE k = ?', k) : this.sql.exec('DELETE FROM freio WHERE k = ?', k)); return true;
  }
  conhece(dh, r) { return dh && r && this.sql.exec('SELECT 1 FROM aparelho WHERE dv = ? AND id = ?', dh, r.id).toArray().length ? dh : ''; }
  ler(id) { const r = this.sql.exec('SELECT u FROM jogador WHERE id = ?', id).toArray()[0]; return r ? JSON.parse(r.u) : null; }
  gravar(u) { this.sql.exec('UPDATE jogador SET u = ? WHERE id = ?', JSON.stringify(u), u.id); this.rk = null; }
  rodadas(agora) {
    const val = () => Object.keys(this.closes).filter(k => k[0] === '=').length, n = val(), r = F.fecharRodadas(this.D, this.closes, agora, this.ov);
    if (r.volta) this.volta(r.volta, agora);
    if (val() !== n) this.sql.exec('DELETE FROM antes'); // resultado valendo: o que veio antes dele não volta mais
    if (r.mudou) { this.meta('closes', this.closes); this.rk = null; }
  }
  // guarda como a conta estava antes da ação, uma vez por minuto, para poder desfazer (ver volta)
  guarda(id, u, agora) {
    if (this.sql.exec('SELECT 1 FROM antes WHERE id = ? AND em > ?', id, agora - 6e4).toArray().length) return;
    this.sql.exec('INSERT OR IGNORE INTO antes (id, em, u) VALUES (?, ?, ?)', id, agora, u);
  }
  // uma sessão começou em t com o mercado ainda aberto: desfaz o que cada conta fez dali em diante
  volta(t, agora) {
    this.sql.exec('SELECT id, min(em) AS em FROM antes WHERE em >= ? GROUP BY id', t).toArray().forEach(({ id, em }) => {
      const hoje = this.ler(id); if (!hoje) return;
      const u = JSON.parse(this.sql.exec('SELECT u FROM antes WHERE id = ? AND em = ?', id, em).one().u); u.nick = hoje.nick; u.fav = hoje.fav;
      u.ext.unshift({ em: agora, v: 0, m: 'A sessão já tinha começado: o que você fez depois disso foi desfeito' }); this.gravar(u);
    });
  }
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
  // código do aparelho: fica no navegador mesmo depois de sair, e só serve para o limite acima
  async marca(id, dv) { if (!/^[0-9a-f]{48}$/.test(dv)) dv = sorte(24); this.sql.exec('INSERT OR IGNORE INTO aparelho (dv, id) VALUES (?, ?)', await sha(dv), id); return dv; }
  limpa() {
    this.sql.exec('CREATE TABLE IF NOT EXISTS apagada (id TEXT PRIMARY KEY, em INTEGER NOT NULL, chave TEXT NOT NULL, sal TEXT NOT NULL, senha TEXT NOT NULL, u TEXT NOT NULL)');
    const foi = []; LIMPEZA.chaves.forEach(ch => {
      const r = this.sql.exec('SELECT * FROM jogador WHERE chave = ?', ch).toArray()[0]; if (!r || !(JSON.parse(r.u).criado < LIMPEZA.ate)) return;
      this.sql.exec('INSERT INTO apagada (id, em, chave, sal, senha, u) VALUES (?, ?, ?, ?, ?, ?)', r.id, Date.now(), r.chave, r.sal, r.senha, r.u); this.apagar(r.id); foi.push(ch);
    });
    this.sql.exec("DELETE FROM freio WHERE k LIKE 'n%'"); // zera o limite de contas por dia, para a pessoa conseguir criar a nova hoje
    this.meta(LIMPEZA.k, foi);
  }
  // apaga tudo o que é da conta
  apagar(id) { ['sessao', 'aparelho', 'antes', 'feito', 'jogador'].forEach(t => this.sql.exec(`DELETE FROM ${t} WHERE id = ?`, id)); this.rk = null; }
  async abrir(id) { const tk = sorte(24); this.sql.exec('DELETE FROM sessao WHERE em < ?', Date.now() - 60 * 864e5); this.sql.exec('INSERT INTO sessao (tk, id, em) VALUES (?, ?, ?)', await sha(tk), id, Date.now()); return tk; }

  async pedido(b, ip) {
    const acao = String(b.acao || ''); this.limite('ip' + ip, 240, 60e3);
    await this.dados();
    let u = null, tk, dv; const dh = typeof b.dv === 'string' ? await sha(b.dv) : '', th = typeof b.tk === 'string' ? await sha(b.tk) : '';
    if (acao === 'criar' || acao === 'entrar') {
      const nick = String(b.nick || '').trim(), senha = String(b.senha || '');
      if (!F.nickOk(nick)) throw new Erro('O nick precisa ter de 3 a 16 letras, números, espaço, ponto, hífen ou _.');
      const ch = F.chaveNick(nick);
      if (acao === 'criar') {
        const ruim = F.senhaRuim(senha, nick); if (ruim) throw new Erro(ruim);
        if (this.sql.exec('SELECT 1 FROM jogador WHERE chave = ?', ch).toArray().length) throw new Erro('Esse nick já existe, ou é parecido demais com outro. Escolha outro.', 409);
        if (this.erros('xn' + ch)) throw new Erro('Esse nick era de uma conta apagada e fica guardado por 7 dias. Escolha outro.', 409);
        if (dh && this.erros('xd' + dh)) throw new Erro('Uma conta foi apagada neste aparelho. Dá para criar outra 7 dias depois de apagar.', 429);
        if (this.erros('n' + ip) >= 5) throw new Erro('Muitas contas criadas neste aparelho hoje. Tente amanhã.', 429);
        this.errou('n' + ip, 864e5);
        const sal = sorte(16), h = await hashSenha(senha, sal), id = sorte(8);
        // sem await daqui até gravar: dois pedidos com o mesmo nick não passam juntos
        if (this.sql.exec('SELECT 1 FROM jogador WHERE chave = ?', ch).toArray().length) throw new Erro('Esse nick já existe, ou é parecido demais com outro. Escolha outro.', 409);
        this.sql.exec('INSERT INTO jogador (id, chave, sal, senha, u) VALUES (?, ?, ?, ?, ?)', id, ch, sal, h, JSON.stringify(F.novo(id, nick, Date.now())));
        this.rk = null; tk = await this.abrir(id); u = this.ler(id);
      } else {
        const r = this.sql.exec('SELECT id, sal, senha FROM jogador WHERE chave = ?', ch).toArray()[0];
        if (!await this.confere(r, ch, senha, ip, this.conhece(dh, r))) throw new Erro('Nick ou senha incorretos.', 403);
        tk = await this.abrir(r.id); u = this.ler(r.id);
      }
      dv = await this.marca(u.id, String(b.dv || ''));
    } else if (th) {
      const s = this.sql.exec('SELECT id FROM sessao WHERE tk = ? AND em > ?', th, Date.now() - 60 * 864e5).toArray()[0]; u = s ? this.ler(s.id) : null;
      if (!u) throw new Erro('Sua sessão acabou. Entre de novo.', 401);
    }
    if (acao === 'sair') { if (th) this.sql.exec('DELETE FROM sessao WHERE tk = ?', th); return {}; }

    // o próprio jogador apaga a conta: pede a senha e a palavra APAGAR. O nick e os aparelhos dela esperam 7 dias para criar
    // outra, para apagar não virar jeito de ganhar os cristais iniciais e o kit de novo
    if (acao === 'apagar') {
      if (!u) throw new Erro('Entre na sua conta primeiro.', 401);
      if (String(b.confirma || '').trim().toUpperCase() !== 'APAGAR') throw new Erro('Escreva APAGAR para confirmar.');
      const r = this.sql.exec('SELECT id, chave, sal, senha FROM jogador WHERE id = ?', u.id).toArray()[0];
      if (!await this.confere(r, F.chaveNick(u.nick), String(b.senha || ''), ip, this.conhece(dh, r))) throw new Erro('A senha está errada. Nada foi apagado.', 403);
      const ap = this.sql.exec('SELECT dv FROM aparelho WHERE id = ?', u.id).toArray().map(x => x.dv); if (dh) ap.push(dh);
      ['xn' + r.chave, ...new Set(ap.map(x => 'xd' + x))].forEach(k => this.errou(k, 7 * 864e5));
      this.apagar(u.id); return {};
    }
    if (acao === 'sairtodos' || acao === 'senha') {
      if (!u) throw new Erro('Entre na sua conta primeiro.', 401);
      if (acao === 'senha') {
        const nova = String(b.nova || ''), r = this.sql.exec('SELECT id, sal, senha FROM jogador WHERE id = ?', u.id).toArray()[0], ruim = F.senhaRuim(nova, u.nick);
        if (!await this.confere(r, F.chaveNick(u.nick), String(b.senha || ''), ip, this.conhece(dh, r))) throw new Erro('A senha atual está errada.', 403);
        if (ruim) throw new Erro(ruim);
        const sal = sorte(16), h = await hashSenha(nova, sal); this.sql.exec('UPDATE jogador SET sal = ?, senha = ? WHERE id = ?', sal, h, u.id);
        this.sql.exec('DELETE FROM aparelho WHERE id = ?', u.id); dv = await this.marca(u.id, String(b.dv || ''));
      }
      this.sql.exec('DELETE FROM sessao WHERE id = ?', u.id); // derruba todos os aparelhos
      return acao === 'senha' ? { tk: await this.abrir(u.id), dv } : {};
    }

    // daqui para baixo não há await fora de 'org': cada pedido lê, decide e grava sem ser interrompido
    if (acao === 'org') await this.org(b, ip);
    const agora = Date.now(); let saiu; this.rodadas(agora);
    // vd = versão dos preços que a página tem: se for outra, os dados novos vão junto em qualquer resposta
    const base = () => ({ ov: this.ov, closes: this.closes, u, vd: this.vd, ...(b.vd !== this.vd ? { d: this.D } : {}) });
    if (u) {
      u = this.ler(u.id); if (!u) throw new Erro('Conta não encontrada.', 401);
      let mudou = F.atualiza(u, this.D, this.M, this.closes, agora);
      // pid = código que a página dá a cada clique. Se a internet cair e o mesmo clique chegar de novo, não faz nem cobra outra vez
      const eh = Object.prototype.hasOwnProperty.call(F.ACOES, acao), pid = eh && typeof b.pid === 'string' && /^[\w-]{8,40}$/.test(b.pid) ? b.pid : '';
      const ja = pid && this.sql.exec('SELECT r FROM feito WHERE id = ? AND pid = ?', u.id, pid).toArray()[0];
      if (ja) saiu = JSON.parse(ja.r).saiu;
      else if (eh) {
        const antes = JSON.stringify(u), dif = F.diferenca(u), X = { D: this.D, M: this.M, R: F.rodada(this.D, agora, this.ov, this.closes), ov: this.ov, closes: this.closes, agora, sorte: dado }, e = F.ACOES[acao](u, X, b); saiu = X.saiu;
        if (e) { if (mudou) this.gravar(u); throw new Erro(e, 400, base()); }
        if (u.saldo < 0 || !Number.isInteger(u.saldo) || F.diferenca(u) !== dif) { console.error('saldo não bate com o extrato', acao, u.id); throw new Erro('Algo não bateu na conta de cristais e nada foi feito. Avise a organização.', 500); }
        this.guarda(u.id, antes, agora);
        F.atualiza(u, this.D, this.M, this.closes, agora); mudou = true;
        if (pid) { this.sql.exec('DELETE FROM feito WHERE id = ? AND em < ?', u.id, agora - 36e5); this.sql.exec('INSERT INTO feito (id, pid, em, r) VALUES (?, ?, ?, ?)', u.id, pid, agora, JSON.stringify({ saiu })); }
      }
      if (mudou) this.gravar(u);
    } else if (Object.prototype.hasOwnProperty.call(F.ACOES, acao)) throw new Erro('Entre na sua conta primeiro.', 401);
    const out = { ...base(), tk, dv, saiu };
    // conferência das contas: quantas são e em quais o saldo não é a soma do extrato
    if (acao === 'conferir') { this.limite('conferir', 30, 60e3); const l = this.sql.exec('SELECT u FROM jogador').toArray().map(r => JSON.parse(r.u)); return { contas: l.length, erradas: l.filter(x => F.diferenca(x)).map(x => ({ n: x.nick, dif: F.diferenca(x), linhas: x.ext.length })) }; }
    if (['estado', 'ranking', 'org', 'criar', 'entrar'].includes(acao)) out.rank = this.rankingDe(u, agora);
    return out;
  }
  async org(b, ip) {
    this.limite('org' + ip, 60, 6e5);
    const c = this.env.CHAVE_ORG || ''; if (c.length < 12) throw new Erro('A chave da organização ainda não foi configurada no Cloudflare.', 403);
    if (!await igual(String(b.chave || ''), c)) { this.limite('org!' + ip, 8, 9e5); throw new Erro('Chave incorreta.', 403); }
    if (b.k !== undefined) {
      const [ev, ss] = String(b.k).split(':'), e = this.D.eventos.find(x => x.k === ev); if (!e || (ss && !e.ss.includes(ss)) || !['', 'fechado', ...(ss ? [] : ['cancelada'])].includes(b.v)) throw new Erro('Ajuste inválido.');
      const k = ss ? ev + ':' + ss : ev; if (b.v) this.ov[k] = b.v; else delete this.ov[k];
      this.meta('ov', this.ov);
    }
    if (b.nick !== undefined) {
      const r = this.sql.exec('SELECT id FROM jogador WHERE chave = ?', F.chaveNick(String(b.nick).trim())).toArray()[0]; if (!r) throw new Erro('Não achei esse nick.');
      const n = String(b.novo || '').trim();
      if (!n) this.apagar(r.id);
      else {
        if (!F.nickOk(n)) throw new Erro('Nick novo inválido.');
        if (this.sql.exec('SELECT 1 FROM jogador WHERE chave = ? AND id <> ?', F.chaveNick(n), r.id).toArray().length) throw new Erro('Esse nick já existe.');
        const u = this.ler(r.id); u.nick = n; this.gravar(u); this.sql.exec('UPDATE jogador SET chave = ? WHERE id = ?', F.chaveNick(n), r.id);
      }
      this.rk = null;
    }
  }
  // rascunhos de resultado do jogo: usados só na instância 'rascunhos', com banco separado das contas
  rascunho(op, arg) { return rascunho(this.sql, op, arg); }
  // dados que a Vercel mostra: usados só na instância 'site'
  site(op, arg) { return site(this.sql, op, arg); }
  // votação do Piloto do Dia: usada só na instância 'votos'
  async voto(b, ip) {
    try { this.limite('ip' + ip, 120, 60e3); await this.dados(); return await votos(this.sql, this.D, b, ip, Date.now()); }
    catch (e) { if (e instanceof Erro) return [e.s, { erro: e.message }]; console.error(e.stack || e); return [500, { erro: 'Erro no servidor. Tente de novo.' }]; }
  }
  async fetch(req) {
    let s = 200, j;
    try { j = await this.pedido(JSON.parse(await req.text()), req.headers.get('x-ip') || '-'); }
    catch (e) { if (e instanceof Erro) { s = e.s; j = { ...e.x, erro: e.message }; } else if (e instanceof SyntaxError) { s = 400; j = { erro: 'Pedido inválido.' }; } else { console.error(e.stack || e); s = 500; j = { erro: 'Erro no servidor. Tente de novo.' }; } }
    return Response.json(j, { status: s });
  }
}

export default {
  async fetch(req, env) {
    const rs = await rotaRascunhos(req, env); if (rs) return rs;
    const st = await rotaSite(req, env); if (st) return st;
    const o = req.headers.get('origin') || '', ok = String(env.ORIGENS || '').split(',').map(x => x.trim()).includes(o), h = { 'access-control-allow-origin': ok ? o : 'null', vary: 'origin', 'cache-control': 'no-store' };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...h, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } });
    const rota = new URL(req.url).pathname;
    if (!['/api', '/voto'].includes(rota) || req.method !== 'POST') return new Response('FRB Fantasy', { status: 404, headers: h });
    if (!ok) return Response.json({ erro: 'Site não autorizado.' }, { status: 403, headers: h });
    if (Number(req.headers.get('content-length') || 0) > 4096) return Response.json({ erro: 'Pedido grande demais.' }, { status: 413, headers: h });
    const ip = rede(req.headers.get('cf-connecting-ip') || '-');
    if (rota === '/voto') {
      let b; try { b = JSON.parse(await req.text()); } catch (e) { b = null; }
      if (!b || typeof b !== 'object') return Response.json({ erro: 'Pedido inválido.' }, { status: 400, headers: h });
      const [status, j] = await env.LIGA.get(env.LIGA.idFromName('votos')).voto(b, ip); return Response.json(j, { status, headers: h });
    }
    const r = await env.LIGA.get(env.LIGA.idFromName('frb27')).fetch('https://liga/', { method: 'POST', body: await req.text(), headers: { 'x-ip': ip } });
    return new Response(r.body, { status: r.status, headers: { ...h, 'content-type': 'application/json' } });
  }
};
