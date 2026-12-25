/* FRB Fantasy (meu time, mercado, ranking) e Apostas.
   As regras ficam em fantasy-regras.js. Aqui é só a tela e a conversa com o servidor.
   Três modos, escolhidos pelo config.js:
     api     config.fantasyApi preenchido e fora do Claude: contas e cristais de verdade, no Cloudflare
     previa  config.previa = true: tudo roda e fica salvo só neste navegador, com botão para simular sessões
     vitrine sem nenhum dos dois: mostra preços e cotações, mas ninguém joga
   A página do Claude não consegue acessar outros sites, então lá nunca é o modo api. */
{
const F = window.FRBRegras, S = window.FRB_SITE, CF = window.FRB_CONFIG || {};
const $ = id => document.getElementById(id), esc = S.esc;
const API = !S.inClaude && !CF.previa && /^https:\/\/|^http:\/\/localhost/.test(CF.fantasyApi || '') ? CF.fantasyApi.replace(/\/$/, '') : '';
const MODO = CF.previa ? 'previa' : API ? 'api' : 'vitrine';
const SITE = 'https://frb27-gilt.vercel.app';
const mem = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
const nf = v => Math.round(v).toLocaleString('pt-BR'), n1 = v => v == null ? '–' : (Math.round(v * 10) / 10).toLocaleString('pt-BR');
const GEM = '<i class="gem" aria-hidden="true">C$</i>';
const cr = v => `<span class="cr">${GEM}${nf(v)}<span class="sr"> cristais</span></span>`;
const vr = v => v > 0 ? `<span class="vr u">▲ ${nf(v)}</span>` : v < 0 ? `<span class="vr d">▼ ${nf(-v)}</span>` : '<span class="vr">= 0</span>';
const sinal = v => (v > 0 ? '+' : v < 0 ? '−' : '') + n1(Math.abs(v));
const quando = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

/* ================= dados ================= */
let D = null, M = null, U = null, R = null, OV = {}, CL = {}, RANK = null, CARGA = false, LIDO = 0;
const now = () => Date.now();
const rec = () => { R = F.rodada(D, now(), OV, CL); };

/* ---------- prévia: o mesmo motor de regras, rodando neste navegador ---------- */
const LK = 'frb-fantasy-previa5';
const NOVO_L = () => ({ u: null, cts: {}, sim: {}, closes: {}, ov: {}, ex: null });
let L = MODO === 'previa' ? Object.assign(NOVO_L(), mem.get(LK) || {}) : null;
const rnd = a => a[Math.floor(Math.random() * a.length)];
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
function timeExemplo(i) {
  const u = F.novo('ex' + i, 'Exemplo ' + (i + 1), 1), X = { D, M, R: { aberto: true }, ov: {}, agora: 1 };
  const min = t => Math.min(...Object.values(M[t]).map(a => a.preco)), ped = ['e', 'm', 'c', 'p', 'p'];
  for (let g = 0; g < 60 && !F.completo(u); g++) {
    F.TIPOS.forEach(t => u.time[t] = []); u.col = []; u.saldo = F.CFG.inicial;
    // escolhe ao acaso entre o que cabe no bolso, guardando o mínimo para as outras vagas
    ped.forEach((t, i) => { const r = ped.slice(i + 1).reduce((s, x) => s + min(x) * (x === 'p' ? 1.2 : 1), 0), l = Object.values(M[t]).filter(a => a.preco <= u.saldo - r && !u.time[t].some(c => c.id === a.id)); if (l.length) { const a = rnd(l); F.ACOES.comprar(u, X, { t, id: a.id, preco: a.preco, tem: 0 }); } });
  }
  const c = F.cartas(u); if (c.length) { const x = rnd(c); u.x2 = x.t + x.id; } u.fav = rnd(Object.keys(M.e)); u.ext = [];
  return u;
}
// contas da prévia: ficam neste navegador, com a senha embaralhada (PBKDF2), como no servidor
const hx = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function embaralha(s, sal) { const e = new TextEncoder(), k = await crypto.subtle.importKey('raw', e.encode(s), 'PBKDF2', false, ['deriveBits']); return hx(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode(sal), iterations: 100000 }, k, 256)); }
const dado = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
const Previa = {
  sync() {
    D = S.mercado(Object.keys(L.sim).length ? L.sim : null); M = F.mercado(D); OV = L.ov; CL = L.closes;
    F.fecharRodadas(D, L.closes, now(), OV, CL);
    if (!L.ex) L.ex = Array.from({ length: 9 }, (_, i) => timeExemplo(i));
    L.ex.forEach(u => F.atualiza(u, D, M, L.closes, now()));
    if (L.u) F.atualiza(L.u, D, M, L.closes, now());
    U = L.u; rec(); mem.set(LK, L);
    RANK = [...L.ex.map(u => ({ ...F.linhaRanking(u, D, M), ex: 1 })), ...(U ? [{ ...F.linhaRanking(U, D, M), eu: 1 }] : [])];
  },
  async acao(a, d) {
    if (a === 'criar' || a === 'entrar' || a === 'senha') {
      const ch = F.chaveNick(a === 'senha' ? L.u.nick : d.nick), c = L.cts[ch], ruim = a === 'entrar' ? '' : F.senhaRuim(a === 'senha' ? d.nova : d.senha, a === 'senha' ? L.u.nick : d.nick);
      if (a === 'criar' && c) throw new Error('Esse nick já existe, ou é parecido demais com outro. Escolha outro.');
      if (a !== 'criar') {
        if (c && c.ate > now()) throw new Error('Muitas senhas erradas. Espere 15 minutos e tente de novo.');
        if (!c || await embaralha(d.senha, c.sal) !== c.h) { if (c) { c.er = (c.er || 0) + 1; if (c.er >= 6) { c.er = 0; c.ate = now() + 9e5; } mem.set(LK, L); } throw new Error(a === 'senha' ? 'A senha atual está errada.' : 'Nick ou senha incorretos.'); }
        c.er = 0;
      }
      if (ruim) throw new Error(ruim);
      if (a === 'entrar') L.u = c.u;
      else { const sal = hx(crypto.getRandomValues(new Uint8Array(16))), h = await embaralha(a === 'senha' ? d.nova : d.senha, sal); if (a === 'criar') { L.u = F.novo('eu', d.nick, now()); L.cts[ch] = { sal, h }; } else Object.assign(c, { sal, h }); }
      this.sync(); return;
    }
    if (a === 'sair' || a === 'sairtodos') { L.cts[F.chaveNick(L.u.nick)].u = L.u; L.u = null; this.sync(); return; }
    if (a === 'apagar') {
      const ch = F.chaveNick(L.u.nick), c = L.cts[ch]; if (String(d.confirma).trim().toUpperCase() !== 'APAGAR') throw new Error('Escreva APAGAR para confirmar.');
      if (await embaralha(d.senha, c.sal) !== c.h) throw new Error('A senha está errada. Nada foi apagado.');
      delete L.cts[ch]; L.u = null; this.sync(); return;
    }
    const u = JSON.parse(JSON.stringify(L.u)), X = { D, M, R, ov: OV, closes: CL, agora: now(), sorte: dado }, e = F.ACOES[a](u, X, d); if (e) throw new Error(e);
    L.u = u; this.sync(); return X.saiu;
  },
  // guarda o time de cada um na hora em que a sessão começa
  fecha() { [...L.ex, L.u].forEach(u => u && F.atualiza(u, D, M, L.closes, now())); },
  // sorteia um resultado a partir dos ratings e passa pelo mesmo cálculo dos resultados de verdade
  simular() {
    if (!R.ev) return null; const { ev: e, ss } = R, k = e.k + ':' + ss;
    if (!L.closes[k]) { L.closes[k] = now(); this.fecha(); }
    const cor = ss === 'race', g = Object.values(M.p).filter(a => a.papel !== 'R').map(a => ({ id: a.id, v: a.rat + gauss() * 8 })).sort((a, b) => b.v - a.v);
    let t = 80 + Math.random() * 6; const fora = cor || ss === 'sprint' ? g.filter(() => Math.random() < .05).slice(0, 3) : [];
    const rows = g.filter(a => !fora.includes(a)).map((a, i) => { if (i) t += .03 + Math.random() * .09; const s = S.tempo(t); return cor || ss === 'sprint' ? { d: a.id, time: i ? '+' + (i * 2.1).toFixed(3) : '45:00.000', best: S.tempo(t + Math.random() * .4) } : { d: a.id, time: s }; });
    fora.forEach(a => rows.push({ d: a.id, st: 'DNF' }));
    L.sim[e.k] = L.sim[e.k] || { sessions: {} }; L.sim[e.k].sessions[ss] = rows; this.sync();
    return `${S.sessao(ss)} de ${e.nome}: ${nomeP(rows[0].d)} em 1º.`;
  },
  zerar() { L = NOVO_L(); this.sync(); }
};

/* ---------- Cloudflare ---------- */
const TK = 'frb-fantasy-tk', DV = 'frb-fantasy-dv';
let VD = '', DUV = null, SEQ = 0, APL = 0; // versão dos preços que esta página tem; clique que ficou sem resposta; ordem dos pedidos
const espere = ms => new Promise(ok => setTimeout(ok, ms));
const novoPid = () => hx(crypto.getRandomValues(new Uint8Array(12)));
const Nuvem = {
  async chama(acao, d = {}) {
    LIDO = now(); const n = ++SEQ; let r, j; try { r = await fetch(API + '/api', { method: 'POST', signal: AbortSignal.timeout(15e3), headers: { 'content-type': 'application/json' }, body: JSON.stringify({ acao, vd: VD || undefined, tk: mem.get(TK) || undefined, ...(/^(criar|entrar|senha|apagar)$/.test(acao) ? { dv: mem.get(DV) || undefined } : {}), ...d }) }); j = await r.json(); } catch (e) { LIDO = 0; throw Object.assign(new Error('Não consegui falar com o servidor. Confira sua internet e tente de novo.'), { rede: 1 }); }
    if (r.status === 401) { mem.set(TK, null); U = null; }
    if (j.tk) mem.set(TK, j.tk); if (j.dv) mem.set(DV, j.dv);
    // resposta atrasada de um pedido mais antigo não troca o saldo mais novo que já está na tela
    if (n < APL) { if (!r.ok) throw new Error(j.erro || 'Algo deu errado. Tente de novo.'); return j; }
    APL = n; if (j.d) { D = j.d; M = F.mercado(D); VD = j.vd; CH = {}; } if (j.ov) OV = j.ov; if (j.closes) CL = j.closes; if (j.u !== undefined) U = j.u; if (j.rank) RANK = j.rank;
    if (D) rec(); if (!r.ok) throw new Error(j.erro || 'Algo deu errado. Tente de novo.');
    if (acao === 'estado') DUV = null; return j;
  },
  async sync() { try { await this.chama('estado'); } catch (e) { if (mem.get(TK)) await this.chama('estado').catch(() => {}); else throw e; } },
  async acao(a, d) {
    let j; if (!F.ACOES[a]) j = await this.chama(a, d);
    else {
      // cada clique tem um código. Sem resposta, manda o mesmo de novo: o servidor reconhece e não cobra duas vezes
      const k = a + JSON.stringify(d), pid = DUV && DUV.k === k ? DUV.pid : novoPid(); DUV = { k, pid };
      for (let i = 0; !j; i++) try { j = await this.chama(a, { ...d, pid }); } catch (e) { if (!e.rede) { DUV = null; throw e; } if (i >= 2) throw new Error('A internet falhou e não sei se deu certo. Seu saldo e suas cartas aparecem certos quando a conexão voltar. Você não paga duas vezes.'); await espere(800 * (i + 1)); }
      DUV = null;
    }
    mem.set('frb-fantasy-mud', now()); // avisa as outras abas
    if (a === 'sair' || a === 'sairtodos' || a === 'apagar') { mem.set(TK, null); U = null; }
    return j.saiu;
  }
};
const Vitrine = { sync() { D = S.mercado(); M = F.mercado(D); CL = {}; F.fecharRodadas(D, CL, now(), OV, CL); rec(); RANK = []; }, async acao() { throw new Error('O jogo ainda não está aberto aqui.'); } };
const B = MODO === 'previa' ? Previa : MODO === 'api' ? Nuvem : Vitrine;

/* ================= tela ================= */
const V = Object.assign({ aba: 'ratings', tipo: 'p', cf: '', troca: '', conta: false, ord: 'preco', dir: -1, busca: '', abre: '', vt: '', dup: '', extT: false, graf: 'pts', rk: 'pat', rkEv: '', ss: '', ap: 'v', pos: 1, sel: '', val: 100, form: 'criar', res: '' }, (() => { try { return JSON.parse(sessionStorage.getItem('fz-v')) || {}; } catch (e) { return {}; } })());
const guarda = () => { try { sessionStorage.setItem('fz-v', JSON.stringify({ aba: V.aba, tipo: V.tipo })); } catch (e) {} };
const nomeP = id => (M.p[id] || S.piloto(id) || { nome: id }).nome || (S.piloto(id) || {}).name || id;
const cor = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#5b6470';
// tudo que a tela precisa de uma carta: nome, cor, foto e logo
function info(t, id) {
  const a = M[t][id] || { id, nome: id }, eq = t === 'e' ? S.equipe(id) : t === 'm' ? null : S.equipe(a.t || (S.piloto(id) || {}).team), x = t === 'p' ? S.piloto(id) : t === 'c' ? S.chefe(id) : null, m = t === 'm' ? S.motor(id) : null;
  return { a, nome: t === 'm' ? a.nome || m.name : a.nome, cor: cor((eq || m || {}).color), foto: S.safeSrc((x || {}).photo || ''), logo: S.safeSrc((eq || m || {}).logo || ''),
    sub: t === 'p' ? (a.papel === 'R' ? 'Reserva' : 'Titular') + ' · ' + (eq.short || '') : t === 'c' ? 'Chefe · ' + (eq.short || '') : t === 'e' ? 'Equipe · motor ' + (S.motor(a.m).name || '–') : 'Motor · ' + Object.values(M.e).filter(y => y.m === id).length + ' equipes' };
}
const ini = n => esc(String(n || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase());
const rosto = i => i.foto ? `<img src="${esc(i.foto)}" alt="" loading="lazy">` : `<span class="ini">${ini(i.nome)}</span>`;
const marca = i => i.logo ? `<img class="lg" src="${esc(i.logo)}" alt="" loading="lazy">` : '';
// logo da equipe favorita, ao lado do nick
const escudo = id => { if (!id || !M.e[id]) return ''; const i = info('e', id); return `<span class="fav" style="--c:${i.cor}" title="Equipe favorita: ${esc(i.nome)}">${i.logo ? `<img src="${esc(i.logo)}" alt="${esc(i.nome)}">` : `<span class="ini">${ini(i.nome)}</span>`}</span>`; };
const noTime = (t, id) => !!U && U.time[t].some(c => c.id === id);
const copias = (t, id) => !U ? 0 : F.copias(U, t, id);
const RAR = Object.fromEntries(F.RARIDADES.map(([k, n]) => [k, n])), selo = r => { const k = F.raridade(r); return `<span class="rr r-${k}">${RAR[k]}</span>`; };
const nivel = r => `<span class="rt t-${S.tierOf(r)}">${Math.round(r)}</span>`;

function toast(m, ruim) { let t = $('fzToast'); if (!t) { t = document.createElement('div'); t.id = 'fzToast'; t.setAttribute('role', 'status'); document.body.append(t); } t.textContent = m; t.className = 'on' + (ruim ? ' ruim' : ''); clearTimeout(toast.t); toast.t = setTimeout(() => t.className = '', 4200); }

/* ---------- topo: rodada e carteira ---------- */
function prazo() {
  if (!R.ev) return 'Temporada encerrada';
  const n = S.sessao(R.ss);
  if (R.falta) return `Mercado fechado: conferindo o resultado de ${S.sessao(R.falta.ss)}`;
  if (!R.aberto) return R.fecha && now() >= R.fecha ? `Mercado fechado: abre com o resultado de ${n}` : `Mercado fechado antes de ${n}`;
  if (!R.fecha) return `Mercado aberto até ${n} · horário a definir`;
  const s = Math.max(0, R.fecha - now()) / 1000, d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
  return `Mercado aberto até ${n} · fecha em ${d ? d + 'd ' : ''}${h}h ${String(m).padStart(2, '0')}min`;
}
function topo(titulo, sub) {
  const e = R.ev, ev = e ? S.evento(e.k) : null;
  return `<div class="fz-top"><div class="wrap">
    <div class="fz-tt"><h1>${titulo}</h1><p>${sub}</p></div>
    ${U ? `<div class="fz-eu on">${escudo(U.fav)}<small>${esc(U.nick)}</small><b>${cr(U.saldo)}</b></div>` : MODO === 'vitrine' ? '' : '<div class="fz-eu"><button type="button" class="btn w" data-z="login" data-k="criar">Criar conta</button><button type="button" class="btn" data-z="login" data-k="entrar">Entrar</button></div>'}
    <div class="fz-rd">${e ? `${S.flag(e.cc)}<div><b>${esc(e.nome)}</b><small class="${R.aberto ? 'ok' : 'no'}" data-prazo>${prazo()}</small></div>` : '<div><b>Fim da temporada</b></div>'}</div>
  </div></div>
  ${MODO === 'previa' ? `<div class="fz-sim"><div class="wrap"><p><b>Modo prévia.</b> Cristais e jogadores aqui são de teste e ficam só neste navegador. Simule uma sessão para ver preços, pontos e apostas mudarem.</p><button type="button" class="btn sm" data-z="simular">Simular próxima sessão</button><button type="button" class="fz-lk" data-z="zerar">Zerar teste</button></div></div>` : ''}
  ${MODO === 'vitrine' ? `<div class="fz-sim"><div class="wrap"><p>${S.inClaude ? `<b>Aqui é só para ver.</b> Para montar seu time e apostar, entre no site oficial: <a href="${SITE}/#fantasy" target="_blank" rel="noopener">${SITE.replace('https://', '')}</a>` : '<b>O jogo abre em breve.</b> Por enquanto, veja os preços e as cotações.'}</p></div></div>` : ''}`;
}
function carteira() {
  if (!U) return '';
  const vt = F.valorTime(U, M) + F.valorCol(U, M), ej = F.emJogo(U), p = U.saldo + vt + ej;
  return `<div class="fz-cart"><div><small>Saldo</small><b>${cr(U.saldo)}</b></div><div><small>Suas cartas</small><b>${cr(vt)}</b></div><div><small>Em apostas</small><b>${cr(ej)}</b></div><div><small>Patrimônio</small><b>${cr(p)}</b></div><div class="nk"><small>Jogador</small><b>${escudo(U.fav)}${esc(U.nick)}</b><span><button type="button" class="fz-lk" data-z="conta" aria-expanded="${V.conta}">Conta</button><button type="button" class="fz-lk" data-z="sair">Sair</button></span></div></div>${V.conta ? contaHtml() : ''}`;
}
// extrato com o saldo que ficou depois de cada linha: começa no saldo de agora e volta no tempo
function extratoHtml() {
  let s = U.saldo; const l = U.ext.map(x => { const y = { ...x, s }; s -= x.v; return y; }), v = V.extT ? l : l.slice(0, 8);
  return `<p class="ext-s">Saldo agora ${cr(U.saldo)}</p><ul class="ext">${v.map(x => `<li><span>${esc(x.m)}<small>${quando(x.em)}</small></span>${x.v ? `<span class="vl"><b class="${x.v < 0 ? 'neg' : 'pos'}">${x.v < 0 ? '−' : '+'}${nf(Math.abs(x.v))}</b><small>ficou ${nf(x.s)}</small></span>` : ''}</li>`).join('')}</ul>${l.length > 8 ? `<button type="button" class="fz-lk" data-z="extrato">${V.extT ? 'Mostrar menos' : `Ver tudo (${l.length})`}</button>` : ''}`;
}
function contaHtml() {
  const op = (id, h, n) => `<button type="button" data-z="favorita" data-id="${esc(id)}" class="${(U.fav || '') === id ? 'on' : ''}" aria-pressed="${(U.fav || '') === id}">${h}<span>${esc(n)}</span></button>`;
  return `<section class="fz-in fz-fav"><div><h2>Equipe favorita no grid</h2><p>O logo aparece ao lado do seu nick, no ranking e na sua conta. Não muda pontos nem preços.</p></div>
    <div class="fvs" role="group" aria-label="Equipe favorita">${Object.keys(M.e).map(id => op(id, escudo(id), M.e[id].nome)).join('')}${op('', '<i>–</i>', 'Nenhuma')}</div></section>
  <form class="fz-in" id="fzSe"><div><h2>Trocar a senha</h2><p>Trocar a senha tira a sua conta de todos os outros aparelhos.</p></div><input type="text" autocomplete="username" value="${esc(U.nick)}" hidden>
    <label>Senha atual<input id="fzS0" type="password" maxlength="72" autocomplete="current-password" required></label><label>Senha nova<input id="fzS1" type="password" minlength="8" maxlength="72" autocomplete="new-password" required></label><label>Repita a senha nova<input id="fzS2" type="password" minlength="8" maxlength="72" autocomplete="new-password" required></label>
    <button class="btn w">Salvar</button>${MODO === 'api' ? '<button type="button" class="fz-lk" data-z="sairtodos">Sair de todos os aparelhos</button>' : ''}</form>
  <form class="fz-in fz-apg" id="fzAp"><div><h2>Apagar a conta</h2><p>Apaga seu nick, seus cristais, suas cartas e suas apostas. Não dá para desfazer. ${MODO === 'api' ? 'Quem apaga só pode criar outra conta neste aparelho depois de 7 dias.' : ''}</p></div>
    <label>Sua senha<input id="fzA0" type="password" maxlength="72" autocomplete="off" required></label><label>Escreva APAGAR<input id="fzA1" maxlength="10" autocomplete="off" autocapitalize="characters" required></label>
    <button class="btn">Apagar minha conta</button></form>`;
}
function entrar() {
  if (U || MODO === 'vitrine') return '';
  const c = V.form === 'criar';
  return `<form class="fz-in" id="fzIn"><div><h2>${c ? 'Crie sua conta' : 'Entre na sua conta'}</h2><p>${c ? `O nick aparece no ranking global e só entra com a sua senha. Você começa com ${nf(F.CFG.inicial)} cristais.` : 'Use o nick e a senha que você criou.'}</p></div>
    <label>Nick<input id="fzNick" maxlength="16" autocomplete="username" required placeholder="3 a 16 letras ou números"></label>
    <label>Senha<input id="fzSenha" type="password" ${c ? 'minlength="8"' : ''} maxlength="72" autocomplete="${c ? 'new-password' : 'current-password'}" required placeholder="${c ? 'Pelo menos 8 caracteres' : ''}"></label>
    ${c ? '<label>Repita a senha<input id="fzSen2" type="password" minlength="8" maxlength="72" autocomplete="new-password" required></label>' : ''}
    <button class="btn w">${c ? 'Criar conta' : 'Entrar'}</button>
    <button type="button" class="fz-lk" data-z="form">${c ? 'Já tenho conta' : 'Criar conta nova'}</button>${c ? '<small>Não use a senha do Roblox nem a de outro site. Não dá para recuperar a senha por e-mail, então guarde bem.</small>' : ''}</form>`;
}

/* ---------- meu time ---------- */
const LACO = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 21h36v22H6z" fill="#fff"/><path d="M3 13h42v10H3z" fill="#ffe3e3"/><path d="M20 13h8v30h-8z" fill="#f5c542"/><path d="M24 13C14 14 10 10 12 6s10-1 12 7c2-8 10-11 12-7s-2 8-12 7z" fill="none" stroke="#f5c542" stroke-width="4"/></svg>';
const presente = () => U && F.temPresente(U) ? `<section class="fz-pres" aria-labelledby="fzPr">${LACO}<div><h2 id="fzPr">${esc(F.PRESENTE.nome)}</h2><p>Feliz Natal, ${esc(U.nick)}! A FRB deixou ${cr(F.PRESENTE.v)} para você. Vale um resgate por conta.</p></div><button type="button" class="btn" data-z="presente">Resgatar C$ ${nf(F.PRESENTE.v)}</button></section>` : '';
function slot(t, i, larga) {
  const c = U && U.time[t][i];
  if (!c) return `<button type="button" class="fz-c vazio${larga ? ' larga' : ''}" data-z="ir" data-t="${t}"><i>+</i><b>${F.NOME_TIPO[t]}</b><small>${U && U.col.some(c => c.t === t) ? 'Escolher na coleção' : 'Escolher no mercado'}</small></button>`;
  const x = info(t, c.id), a = x.a, on = U.x2 === t + c.id, d = a.preco - c.pago, pes = t === 'p' || t === 'c';
  return `<div class="fz-c${larga ? ' larga' : ''}${on ? ' dobro' : ''} k-${t}" style="--c:${x.cor}">
    <div class="im">${pes ? marca(x) + rosto(x) : (marca(x) || `<span class="ini">${ini(x.nome)}</span>`)}</div>
    ${R.aberto || on ? `<button type="button" class="x2${on ? ' on' : ''}" data-z="x2" data-t="${t}" data-id="${esc(c.id)}" aria-pressed="${on}" aria-label="Pontuação em dobro para ${esc(x.nome)}" ${R.aberto ? '' : 'disabled'}>2X</button>` : ''}
    ${R.aberto ? `<button type="button" class="rm" data-z="guardar" data-t="${t}" data-id="${esc(c.id)}" title="Tirar do time e guardar na coleção" aria-label="Tirar ${esc(x.nome)} do time e guardar na coleção">✕</button>` : ''}
    <div class="nm"><small>${F.NOME_TIPO[t]}</small><b>${esc(x.nome)}</b>${nivel(a.rat)}</div>
    <div class="pr">${cr(a.preco)}<span title="Diferença para o preço que você pagou">${vr(d)}</span>${R.aberto ? `<button type="button" class="fz-lk" data-z="vender" data-time="1" data-t="${t}" data-id="${esc(c.id)}" data-v="${a.preco}" aria-label="Vender ${esc(x.nome)} por ${nf(a.preco)} cristais">Vender</button>` : ''}</div></div>`;
}
function rodadaHtml() {
  const ks = U ? D.eventos.map(e => e.k).filter(k => U.rod[k] && Object.values(U.rod[k].s).some(x => x.c.length)).reverse() : [];
  if (!ks.length) return `<div class="fz-box"><h3>Última rodada</h3><p class="mt">Os pontos do seu time aparecem aqui depois da primeira sessão.</p></div>`;
  const k = ks.includes(V.res) ? V.res : ks[0], Q = U.rod[k], e = D.eventos.find(x => x.k === k), P = F.pontosRodada(Q, k, M),
    // quem pontuou na etapa, mesmo que tenha saído do time entre uma sessão e outra, e em quantas sessões valeu 2X
    cs = {}; Object.values(Q.s).forEach(T => T.c.forEach(([t, id]) => { const c = cs[t + id] = cs[t + id] || { t, id, d: 0 }; if (T.x === t + id) c.d++; }));
  return `<div class="fz-box"><div class="hd"><h3>Pontos da rodada</h3>${ks.length > 1 ? `<select id="fzRes" aria-label="Rodada">${ks.map(x => `<option value="${esc(x)}" ${x === k ? 'selected' : ''}>${esc(D.eventos.find(y => y.k === x).nome)}</option>`).join('')}</select>` : `<span>${esc(e.nome)}</span>`}</div>
    <div class="big"><b class="${P.total < 0 ? 'neg' : ''}">${sinal(P.total)}</b><span>pontos</span><em>${Q.g >= 0 ? '+' : '−'}${cr(Math.abs(Q.g))}</em></div>
    <div class="chips">${e.ss.map(s => `<span>${esc(S.sessao(s))}<b>${P.ss[s] == null ? '–' : sinal(P.ss[s])}</b></span>`).join('')}</div>
    <ul>${Object.values(cs).map(({ t, id, d }) => `<li><span>${esc(info(t, id).nome)}${d ? ' <em class="dx">2X</em>' : ''}</span><b class="${(P.c[t + id] || 0) < 0 ? 'neg' : ''}">${P.c[t + id] == null ? '–' : sinal(P.c[t + id])}</b></li>`).join('')}</ul></div>`;
}
// sem horário marcado o mercado não sabe quando fechar: avisa que o que vier depois do início não vale
const aviso = () => R.aberto && !R.fecha && MODO !== 'vitrine' ? `<p class="fz-nt">${esc(S.sessao(R.ss))} ainda não tem horário. Compras, trocas e apostas feitas depois que a sessão começar são desfeitas quando o resultado sair.</p>` : '';
function telaTime() {
  const n = U ? F.cartas(U).length : 0, falta = 5 - n;
  return `${presente()}${carteira()}${entrar()}<div class="fz-g">
    <div><div class="fz-pit"><div class="l2">${slot('p', 0)}${slot('p', 1)}</div><div class="l2">${slot('m', 0)}${slot('c', 0)}</div>${slot('e', 0, true)}</div>
      <p class="fz-st ${U && !F.podeCorrer(U) ? 'no' : falta || !U || !U.x2 ? '' : 'ok'}">${U && !R.aberto ? (n && !F.podeCorrer(U) ? `Mercado fechado. Seu time não corre nesta sessão: falta ${F.faltaCorrer(U)}.` : n ? 'Mercado fechado. Este é o time que está valendo nesta sessão.' : 'Mercado fechado. Você monta o time assim que sair o resultado desta sessão.') : !U ? 'Monte com 2 pilotos (titulares ou reservas), 1 motor, 1 chefe e 1 equipe.' : !F.podeCorrer(U) ? `Seu time não corre sem ${F.faltaCorrer(U)}. Escale para pontuar na próxima sessão.`: falta ? `Faltam ${falta} ${falta > 1 ? 'cartas' : 'carta'}. Dá para correr assim, mas ele pontua menos.` : !U.x2 ? 'Toque em 2X na carta que vale em dobro na próxima sessão, para o bem e para o mal.' : 'Time pronto. Dá para trocar até o mercado fechar.'}</p>${aviso()}</div>
    <div class="fz-side">${rodadaHtml()}
      ${U ? `<div class="fz-box"><h3>Extrato</h3>${extratoHtml()}</div>` : ''}</div></div>`;
}

/* ---------- mercado ---------- */
const COL = [['rat', 'Rating'], ['ult', 'Última'], ['med', 'Média'], ['preco', 'Preço'], ['var', 'Variação']];
function grafico(a) {
  const pts = a.hist.filter(h => h.pts != null), rot = s => { const [e, x] = s.split(':'); const v = D.eventos.find(y => y.k === e); return `${v ? v.tipo === 'test' ? 'Dia ' + String(v.k).slice(1) : 'R' + v.r : e} ${({ test: 'PST', fp1: 'TL1', fp2: 'TL2', fp3: 'TL3', quali: 'Class.', sprint: 'Sprint', race: 'Corrida' })[x] || ''}`; };
  if (V.graf === 'pts') {
    const l = pts.slice(-10); if (!l.length) return '<p class="mt">Ainda não participou de nenhuma sessão.</p>';
    const mx = Math.max(5, ...l.map(h => h.pts)), mn = Math.min(0, ...l.map(h => h.pts)), T = mx - mn, z = -mn / T * 100, md = l.reduce((s, h) => s + h.pts, 0) / l.length;
    return `<div class="gb" role="img" aria-label="Pontos nas últimas sessões">${l.map(h => `<div><div class="ar"><i class="${h.pts < 0 ? 'neg' : ''}" style="bottom:${h.pts < 0 ? z - -h.pts / T * 100 : z}%;height:${Math.max(1, Math.abs(h.pts) / T * 100)}%"></i><b style="bottom:calc(${h.pts < 0 ? z : z + h.pts / T * 100}% + 3px)">${n1(h.pts)}</b><u style="bottom:${(md - mn) / T * 100}%"></u></div><small>${esc(rot(h.s))}</small></div>`).join('')}</div>`;
  }
  const l = a.hist.slice(-14), v = l.map(h => h.preco), mx = Math.max(...v), mn = Math.min(...v), f = Math.max(40, mx - mn), W = 460, H = 150, x = i => l.length > 1 ? 14 + i * (W - 28) / (l.length - 1) : W / 2, y = p => 26 + (mx - p) / f * (H - 50);
  return `<svg class="gl" viewBox="0 0 ${W} ${H}" role="img" aria-label="Preço, de ${nf(v[0])} para ${nf(v[v.length - 1])} cristais"><path d="M${l.map((h, i) => `${x(i).toFixed(1)} ${y(h.preco).toFixed(1)}`).join('L')}"/>${l.map((h, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(h.preco).toFixed(1)}" r="4"/>${i === 0 || i === l.length - 1 ? `<text x="${x(i).toFixed(1)}" y="${(y(h.preco) - 10).toFixed(1)}" text-anchor="${l.length < 2 ? 'middle' : i ? 'end' : 'start'}">${nf(h.preco)}</text>` : ''}`).join('')}</svg>`;
}
function detalhe(t, a) {
  const forma = Math.round((a.rat - a.ovr) * 10) / 10, dono = U && U.time[t].find(c => c.id === a.id), pg = a.hist.filter(h => h.pts != null).map(h => h.pts);
  return `<div class="det"><dl><div><dt>${a.prov ? 'Rating provisório' : 'Rating da carta'}</dt><dd>${n1(a.ovr)}</dd></div><div><dt>Forma recente</dt><dd>${forma ? sinal(forma) : '0'}</dd></div><div><dt>Rating de mercado</dt><dd>${n1(a.rat)}</dd></div><div><dt>Melhor sessão</dt><dd>${pg.length ? sinal(Math.max(...pg)) : '–'}</dd></div><div><dt>Pior sessão</dt><dd>${pg.length ? sinal(Math.min(...pg)) : '–'}</dd></div>${dono ? `<div><dt>Você pagou</dt><dd>${nf(dono.pago)}</dd></div>` : `<div><dt>Preço inicial</dt><dd>${nf(a.hist[0].preco)}</dd></div>`}</dl>
    <div><div class="gt" role="group" aria-label="Gráfico"><button type="button" data-z="graf" data-g="pts" class="${V.graf === 'pts' ? 'on' : ''}">Pontuação</button><button type="button" data-z="graf" data-g="preco" class="${V.graf === 'preco' ? 'on' : ''}">Preço</button></div>${grafico(a)}</div></div>`;
}
const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function linhas() {
  const t = V.tipo, q = norm(V.busca);
  const l = Object.values(M[t]).map(a => ({ a, x: info(t, a.id) })).filter(y => !q || norm(y.x.nome + ' ' + y.x.sub).includes(q)).sort((p, r) => V.dir * ((p.a[V.ord] ?? -1e9) - (r.a[V.ord] ?? -1e9)) || r.a.preco - p.a.preco);
  if (!l.length) return '<div class="empty">Nenhuma carta com esse nome.</div>';
  return l.map(({ a, x }) => {
    const n = copias(t, a.id), meu = n > 0, sem = U && U.saldo < a.preco, ab = V.abre === t + a.id;
    const bt = `<span class="bts">${meu ? `<button type="button" class="bt v" data-z="vender" data-t="${t}" data-id="${esc(a.id)}" data-v="${a.preco}" ${R.aberto ? '' : 'disabled'}>Vender</button>` : ''}<button type="button" class="bt" data-z="comprar" data-t="${t}" data-id="${esc(a.id)}" data-v="${a.preco}" data-n="${n}" ${!U || !R.aberto || sem ? 'disabled' : ''} title="${!U ? 'Crie sua conta para comprar' : !R.aberto ? 'Mercado fechado' : sem ? 'Saldo insuficiente' : ''}">${sem && !meu ? 'Sem saldo' : meu ? (V.dup === t + a.id ? 'Confirmar' : 'Mais uma') : 'Comprar'}</button></span>`;
    return `<div class="mk${meu ? ' meu' : ''}${ab ? ' ab' : ''}" style="--c:${x.cor}"><div class="rw">
      <span class="es">${marca(x)}</span><span class="ft">${t === 'p' || t === 'c' ? rosto(x) : marca(x)}</span>
      <span class="nm"><b>${esc(x.nome)}</b><small>${esc(x.sub)}</small><small>${meu ? `Você tem ${n}` : `${a.jogos} ${a.jogos === 1 ? 'sessão' : 'sessões'}`}</small></span>
      <span class="c-rat">${nivel(a.rat)}</span><span class="c-n">${n1(a.ult)}</span><span class="c-n">${n1(a.med)}</span>
      <span class="c-p">${cr(a.preco)}</span><span class="c-v">${vr(a.var)}</span>${bt}
      <button type="button" class="ch" data-z="abre" data-k="${esc(t + a.id)}" aria-expanded="${ab}" aria-label="Detalhes de ${esc(x.nome)}">⌄</button></div>${ab ? detalhe(t, a) : ''}</div>`;
  }).join('');
}
function telaMercado() {
  return `${carteira()}${entrar()}<div class="fz-f"><div class="tabs">${F.TIPOS.map(t => `<button type="button" data-z="tipo" data-t="${t}" class="${V.tipo === t ? 'on' : ''}">${({ p: 'Pilotos', e: 'Equipes', m: 'Motores', c: 'Chefes' })[t]}${U ? ` <small>${U.time[t].length}/${F.VAGAS[t]}</small>` : ''}</button>`).join('')}</div>
    <input id="fzBusca" type="search" placeholder="Buscar por nome ou equipe" aria-label="Buscar carta" value="${esc(V.busca)}"></div>
    <div class="mk-h"><span></span><span></span><span>Carta</span>${COL.map(([k, n]) => `<button type="button" data-z="ord" data-k="${k}" class="${V.ord === k ? 'on' : ''}">${n}${V.ord === k ? (V.dir < 0 ? ' ↓' : ' ↑') : ''}</button>`).join('')}</div>
    <label class="mk-s">Ordenar por<select id="fzOrd">${COL.map(([k, n]) => `<option value="${k}" ${V.ord === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <div id="fzLista">${linhas()}</div>
    <p class="fz-nt">O preço sai só do rating de mercado: a nota da carta mais a forma nas últimas sessões, que muda até ${F.CFG.momentoMax} pontos. Você vende pelo preço do momento, com lucro ou prejuízo. Se a vaga do time estiver ocupada, a carta comprada vai para a coleção.</p>`;
}

/* ---------- pacotinhos ---------- */
const CORES = { bronze: ['#f6d2ae', '#9b5c2f'], prata: ['#f7f9fc', '#9aa5b3'], ouro: ['#fbedb6', '#c9a24a'], elite: ['#dcc2ff', '#7a35d8'], paddock: ['#b9f5d1', '#12834a'], kit: ['#c4f0ff', '#1577c9'], trio: ['#ffc9b8', '#c93a22'], chefe: ['#ffd7f0', '#b52f86'], motor: ['#dfe4e8', '#46525e'], equipe: ['#d9f26b', '#6d8f0d'] };
const pct = p => (p * 100).toLocaleString('pt-BR', { maximumFractionDigits: p < .001 ? 2 : 1 }) + '%';
const hojeN = () => { const d = Math.floor((now() - 3 * 36e5) / 864e5); return U && U.pc.d === d ? U.pc.n : 0; };
const NG = { p: ['piloto', 'pilotos'], e: ['equipe', 'equipes'], m: ['motor', 'motores'], c: ['chefe', 'chefes'] };
function pacoteHtml(k) {
  const P = F.pacote(M, k), ja = P.unico && U && U.un[k], cheia = U && U.col.length + P.qt > F.CFG.colecaoMax, lim = hojeN() >= F.CFG.pacotesDia, sem = U && U.saldo < P.preco, nv = U && !P.unico && !F.jogou(U);
  const nm = c => `${c.n} ${NG[c.t[0]][c.n > 1 ? 1 : 0]}`, ch = c => P.unico ? `<ul>${c.g.map(g => `<li class="r-${g.k}"><span>${g.nome}</span><b>${pct(g.p)}</b></li>`).join('')}</ul>` : `<ul class="sr2"><li><span></span><small>Normal</small><small>Da sorte</small></li>${c.g.map(g => `<li class="r-${g.k}"><span>${g.nome}</span><b>${pct(g.p)}</b><b>${pct(g.ps)}</b></li>`).join('')}</ul>`;
  return `<section class="pc${P.unico ? ' kit' : ''}" style="--pa:${CORES[k][0]};--pb:${CORES[k][1]}"><div class="pcv"><img src="assets/logo-frb27.png" alt="" loading="lazy"><b>${esc(P.nome)}</b></div><div class="pci"><h3>${P.unico ? esc(P.nome) : 'Pacote ' + esc(P.nome)}</h3><p>${esc(P.txt)}</p>
      ${P.cs.length > 1 ? `<div class="kc">${P.cs.map(c => `<div><h4>${nm(c)}</h4>${ch(c)}</div>`).join('')}</div>` : ch(P.cs[0])}
      <button type="button" class="btn w" data-z="pacote" data-k="${k}" data-v="${P.preco}" ${!U || ja || nv || sem || cheia || lim ? 'disabled' : ''}>${!U ? 'Crie sua conta' : ja ? 'Você já abriu' : nv ? `Bloqueado ${cr(P.preco)}` : cheia ? 'Coleção cheia' : lim ? 'Limite de hoje atingido' : sem ? 'Sem saldo · C$ ' + nf(P.preco) : `Abrir por ${cr(P.preco)}`}</button>
      <details><summary>Ver o que pode sair</summary>${P.cs.map(c => (P.cs.length > 1 ? `<h4>${nm(c)}</h4>` : '') + c.g.map(g => `<p><b class="r-${g.k}">${g.nome}</b> ${pct(g.p / g.l.length)} cada${P.unico ? '' : ` (${pct(g.ps / g.l.length)} no da sorte)`}: ${g.l.slice().sort((a, b) => b.rat - a.rat).map(a => esc(info(a.tipo, a.id).nome)).join(', ')}</p>`).join('')).join('')}</details></div></section>`;
}
function telaPacotes() {
  const gr = g => Object.keys(F.PACOTES).filter(k => F.PACOTES[k].gr === g).map(pacoteHtml).join(''), usou = U && U.un.kit;
  return `${carteira()}${entrar()}${usou ? '' : gr('kit')}${U && !F.jogou(U) ? '<p class="fz-st">Os pacotinhos abaixo liberam depois da sua primeira etapa com time escalado.</p>' : ''}<div class="fz-so"><b>Pacotinho da sorte</b><p>A cada abertura, há ${pct(F.SORTE.chance)} de chance de o pacote sair "da sorte", com bem mais chance de carta boa. É sorteado na hora, custa o mesmo e vale para todos, menos o Kit.</p></div><h2 class="pch">Pilotos</h2><div class="pcs">${gr('p')}</div><h2 class="pch">Chefes, motores e equipes</h2><div class="pcs">${gr('b')}</div>
    <p class="fz-nt">Se houver vaga no time e o mercado estiver aberto, a carta já entra escalada. As outras vão para a coleção e podem repetir. Em média, as cartas valem ${Math.round(F.CFG.margemPac * 100)}% do que o pacote custa: sai bem mais em conta que comprar um piloto de ponta, mas depende da sorte. No mercado você paga mais e escolhe a carta. Fora o Kit, os pacotinhos liberam depois da sua primeira etapa com time escalado. O limite é de ${F.CFG.pacotesDia} por dia${U ? `, e você abriu ${hojeN()} hoje` : ''}.</p>`;
}

/* ---------- coleção ---------- */
function telaColecao() {
  if (!U) return `${entrar()}<div class="empty"><b>Sua coleção aparece aqui</b>Crie sua conta para comprar cartas e abrir pacotinhos.</div>`;
  const g = {}; [...F.cartas(U).map(c => ({ ...c, tm: 1 })), ...U.col].forEach(c => { const x = g[c.t + c.id] = g[c.t + c.id] || { t: c.t, id: c.id, n: 0, pago: 0 }; x.n++; x.pago += c.pago; if (c.tm) x.tm = 1; });
  const todas = Object.values(g), l = todas.filter(c => !V.cf || c.t === V.cf).sort((a, b) => M[b.t][b.id].preco - M[a.t][a.id].preco), rep = todas.reduce((s, c) => s + (c.n - 1) * M[c.t][c.id].preco, 0), nr = todas.reduce((s, c) => s + c.n - 1, 0);
  const carta = c => {
    const x = info(c.t, c.id), a = x.a, k = c.t + c.id, pes = c.t === 'p' || c.t === 'c', tr = V.troca === k && c.t === 'p' && U.time.p.length > 1;
    return `<div class="fz-c cl r-${F.raridade(a.rat)} k-${c.t}" style="--c:${x.cor}"><div class="im">${pes ? marca(x) + rosto(x) : (marca(x) || `<span class="ini">${ini(x.nome)}</span>`)}</div>${c.n > 1 ? `<span class="qt">${c.n}x</span>` : ''}${selo(a.rat)}
      <div class="nm"><small>${F.NOME_TIPO[c.t]}</small><b>${esc(x.nome)}</b>${nivel(a.rat)}</div><div class="pr">${cr(a.preco)}<span title="Diferença para o preço médio que você pagou">${vr(a.preco - Math.round(c.pago / c.n))}</span></div>
      ${tr ? `<div class="ac tr"><small>Quem sai do time?</small>${U.time.p.map(y => `<button type="button" class="bt" data-z="escalar" data-t="p" data-id="${esc(c.id)}" data-sai="${esc(y.id)}">${esc(info('p', y.id).nome)}</button>`).join('')}</div>`
        : `<div class="ac">${c.tm ? '<em class="tg g">No time</em>' : `<button type="button" class="bt" data-z="escalar" data-t="${c.t}" data-id="${esc(c.id)}" ${R.aberto ? '' : 'disabled'}>Escalar</button>`}<button type="button" class="bt v" data-z="vender" data-t="${c.t}" data-id="${esc(c.id)}" data-v="${M[c.t][c.id].preco}" ${R.aberto ? '' : 'disabled'}>Vender</button></div>`}</div>`; };
  return `${carteira()}<div class="fz-f"><div class="tabs">${[['', 'Todas'], ['p', 'Pilotos'], ['e', 'Equipes'], ['m', 'Motores'], ['c', 'Chefes']].map(([k, n]) => `<button type="button" data-z="cf" data-k="${k}" class="${V.cf === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    ${nr ? `<button type="button" class="btn sm" data-z="repetidas" data-v="${rep}" ${R.aberto ? '' : 'disabled'}>Vender ${nr} ${nr > 1 ? 'repetidas' : 'repetida'} por ${cr(rep)}</button>` : ''}</div>
    ${R.aberto ? '' : `<p class="fz-st" style="margin:0 0 16px">Mercado fechado. Você volta a vender e escalar assim que sair o resultado desta sessão. Os pacotinhos continuam abertos.</p>`}
    ${l.length ? `<div class="cls">${l.map(carta).join('')}</div>` : `<div class="empty"><b>Nenhuma carta aqui ainda</b>Compre no mercado ou abra um pacotinho.</div>`}
    <p class="fz-nt">${U.col.length} de ${F.CFG.colecaoMax} cartas guardadas, fora as do time. Você vende cada cópia pelo preço de mercado do momento.</p>`;
}

/* ---------- ranking ---------- */
function telaRanking() {
  const l = RANK || [], evs = D.eventos.filter(e => l.some(x => x.rod[e.k])).reverse(), ev = evs.some(e => e.k === V.rkEv) ? V.rkEv : (evs[0] || {}).k;
  const val = { pat: x => x.pat, ovr: x => x.ovr, rod: x => (x.rod[ev] || {}).pt }[V.rk], L2 = l.filter(x => val(x) != null).sort((a, b) => val(b) - val(a) || (a.n < b.n ? -1 : 1)), top = L2.slice(0, 100), eu = L2.findIndex(x => x.eu);
  // o time de cada um: o da última sessão, no ranking do fim de semana, ou o que está montado agora. Tocar abre os nomes
  const timeDe = x => V.rk === 'rod' ? x.rod[ev] : { c: x.tm || [], x: x.x }, abertoT = x => V.vt === x.n;
  const mini = x => { const T = timeDe(x); return T.c.length ? `<button type="button" class="fz-mi" data-z="vertime" data-n="${esc(x.n)}" aria-expanded="${abertoT(x)}" aria-label="Ver o time de ${esc(x.n)}">${T.c.map(([t, id]) => { const i = info(t, id); return `<span class="${T.x === t + id ? 'on' : ''}" style="--c:${i.cor}" title="${esc(i.nome)}">${t === 'p' || t === 'c' ? rosto(i) : marca(i)}</span>`; }).join('')}</button>` : '<span class="fz-mi vz">Sem time ainda</span>'; };
  const cartasDe = x => { const T = timeDe(x); return abertoT(x) && T.c.length ? `<ul class="fz-tm">${T.c.map(([t, id]) => { const i = info(t, id); return `<li><small>${F.NOME_TIPO[t]}</small><b>${esc(i.nome)}${T.x === t + id ? ' <em class="dx">2X</em>' : ''}</b>${i.a.rat == null ? '' : nivel(i.a.rat)}</li>`; }).join('')}</ul>` : ''; };
  const linha = (x, i) => `<li class="${x.eu ? 'eu' : ''}${i < 3 ? ' p' + (i + 1) : ''}"><b class="ps">${i + 1}</b><span class="nk"><span class="nn">${escudo(x.fav)}${esc(x.n)}</span>${x.ex ? '<small>jogador de exemplo</small>' : x.eu ? '<small>você</small>' : ''}</span>${mini(x)}<b class="vl">${V.rk === 'pat' ? cr(x.pat) : V.rk === 'ovr' ? nivel(x.ovr) + n1(x.ovr) : sinal(val(x)) + ' pts'}</b>${cartasDe(x)}</li>`;
  const tx = { pat: 'Saldo, valor de todas as cartas e apostas em aberto, somados. Toque no time para ver as cartas.', ovr: 'Média do rating das cinco cartas. Só entra time completo. Toque no time para ver as cartas.', rod: 'Pontos do time no fim de semana, com o 2X contado. O time mostrado é o da última sessão.' }[V.rk];
  return `${carteira()}${entrar()}<div class="fz-f"><div class="tabs">${[['pat', 'Mais ricos'], ['ovr', 'Melhor rating'], ['rod', 'Fim de semana']].map(([k, n]) => `<button type="button" data-z="rk" data-k="${k}" class="${V.rk === k ? 'on' : ''}">${n}</button>`).join('')}</div>${V.rk === 'rod' && evs.length ? `<select id="fzRkEv" aria-label="Rodada">${evs.map(e => `<option value="${esc(e.k)}" ${e.k === ev ? 'selected' : ''}>${esc(e.nome)}</option>`).join('')}</select>` : ''}</div>
    <p class="fz-nt" style="margin:0 0 16px">${tx}</p>${top.length ? `<ol class="fz-rk">${top.map(linha).join('')}${eu >= 100 ? linha(L2[eu], eu) : ''}</ol>` : `<div class="empty"><b>${V.rk === 'rod' ? 'Nenhuma rodada pontuada ainda' : 'Ninguém no ranking ainda'}</b>${V.rk === 'rod' ? 'O ranking do fim de semana começa na primeira sessão com times escalados.' : 'Crie sua conta e seja o primeiro.'}</div>`}`;
}

/* ---------- como funciona ---------- */
function telaRegras() {
  const c = F.CFG;
  const b = [['Monte o time', `Você começa com ${nf(c.inicial)} cristais, o bastante para um time simples: os melhores vêm com o tempo. Escale até 2 pilotos (titulares ou reservas), 1 equipe, 1 motor e 1 chefe. Dá para trocar tudo antes de cada sessão. Sem motor ou sem equipe o time não corre e não pontua. Piloto e chefe podem faltar.`],
    ['Escolha o 2X', 'Uma carta do time vale em dobro. Se ela for bem, os pontos dobram. Se for mal, a perda também dobra.'],
    ['Pontue em toda sessão', `Treinos, classificação, sprint e corrida contam. Vale a posição no top 10 e o quanto o piloto superou o próprio rating. Cada ponto rende ${c.porPonto} cristais, até ${nf(c.ganhoMax)} por fim de semana. Um time ruim pode perder até ${nf(-c.ganhoMin)}.`],
    ['Compre e venda', `O preço segue o rating de mercado e muda depois de cada sessão. O mercado e as apostas abrem quando sai o resultado e fecham no horário da próxima sessão. Se ela não tiver horário, o que for feito depois do começo dela é desfeito. Quem anda acima do esperado valoriza, quem anda abaixo desvaloriza.`],
    ['Abra pacotinhos', `As chances de cada raridade estão escritas no pacote, e carta muito boa é rara. De vez em quando (${pct(F.SORTE.chance)}) o pacote sai "da sorte", com chances bem maiores. Se houver vaga no time, ela já entra escalada. Repetidas são normais: guarde até ${c.colecaoMax} cartas e venda cada cópia pelo preço de mercado.`],
    ['Aposte', `De ${c.apostaMin} a ${nf(c.apostaMax)} cristais por aposta, até ${nf(c.abertasMax)} por sessão, e cada uma paga no máximo ${nf(c.retornoMax)}. Se o piloto não correr ou a sessão for pulada, o valor volta.`],
    ['Ninguém quebra, ninguém dispara', `Se o seu patrimônio cair abaixo de ${nf(M.piso)}, a liga completa, uma vez por etapa. Acima de ${nf(c.luxo)}, cada etapa cobra ${Math.round(c.luxoTaxa * 100)}% do que passar, e se faltar saldo a liga vende cartas guardadas. O máximo é ${nf(c.teto)}.`]];
  const T = [['Treinos e testes', '5, 4, 3, 3, 2, 2, 1, 1, 1, 1'], ['Classificação', '12, 10, 8, 7, 6, 5, 4, 3, 2, 1'], ['Sprint', '8, 7, 6, 5, 4, 3, 2, 1'], ['Corrida', '25, 18, 15, 12, 10, 8, 6, 4, 2, 1']];
  return `<div class="fz-rg">${b.map(x => `<section><h3>${x[0]}</h3><p>${x[1]}</p></section>`).join('')}</div>
    <div class="fz-g ig"><div class="fz-box"><h3>Pontos por posição (1º ao 10º)</h3><ul>${T.map(x => `<li><span>${x[0]}</span><b>${x[1]}</b></li>`).join('')}</ul></div>
    <div class="fz-box"><h3>O que mais conta</h3><ul><li><span>Acima ou abaixo do esperado pelo rating</span><b>até ±5 (±3 em treinos)</b></li><li><span>Posições ganhas ou perdidas na corrida</span><b>até ±5</b></li><li><span>Volta mais rápida da corrida</span><b>+5</b></li><li><span>Abandono na corrida / sprint / treino</span><b>−10 / −5 / −3</b></li><li><span>Equipe</span><b>média dos 2 melhores carros, +2 com dois no top 10</b></li><li><span>Motor</span><b>média dos 3 melhores carros</b></li><li><span>Chefe</span><b>metade da equipe + desempenho dos pilotos em dobro</b></li></ul></div></div>
    <p class="fz-nt">Os cristais são só do jogo. Não valem dinheiro, não podem ser comprados e não podem ser trocados por nada.</p>${orga()}`;
}
/* organização: abre e fecha rodadas e sessões, e modera nicks. A chave é conferida no Cloudflare. */
let CHAVE = '';
function orga() {
  if (MODO !== 'api') return '';
  const e = R.ev, bt = (k, n, r) => `<li><span>${esc(n)}</span><select data-ov="${esc(k)}" aria-label="${esc(n)}">${[['', 'Automático'], ['fechado', 'Fechado'], ...(r ? [['cancelada', 'Cancelada']] : [])].map(([v, t]) => `<option value="${v}" ${(OV[k] || '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></li>`;
  return `<details class="fz-org" ${CHAVE ? 'open' : ''}><summary>Organização da liga</summary>${CHAVE ? `<div class="fz-g ig"><div class="fz-box"><h3>Mercado e apostas</h3><p class="mt">Automático abre depois de cada resultado e fecha no horário da próxima sessão. Os horários ficam no painel do site: em Datas, para a primeira sessão da etapa, e em Resultados, para as outras. Fechado tranca antes da hora. Cancelada devolve as apostas e passa para a próxima etapa.</p><ul>${e ? bt(e.k, 'Mercado · ' + e.nome, 1) + sessAp().map(s => bt(e.k + ':' + s, 'Apostas · ' + S.sessao(s))).join('') : ''}</ul></div>
    <form class="fz-box" id="fzMod"><h3>Moderar jogador</h3><label>Nick atual<input id="fzMn" required></label><label>Novo nick (vazio apaga a conta)<input id="fzMv" maxlength="16"></label><button class="btn sm">Aplicar</button></form></div>` : `<form class="fz-in" id="fzCh"><label>Chave da organização<input id="fzKey" type="password" required autocomplete="off"></label><button class="btn w">Abrir</button></form>`}</details>`;
}

/* ---------- apostas ---------- */
const AP = [['v', 'Vence'], ['t3', 'Top 3'], ['t5', 'Top 5'], ['t10', 'Top 10'], ['pos', 'Posição exata']];
let CH = {}; // chances por sessão, guardadas até os dados mudarem
const chS = (ss, id) => { const k = ss + '|' + id; return CH[k] || (CH[k] = F.chances(M, ss, id)); };
const sessAp = () => R.ev ? R.ev.ss.slice(R.ev.ss.indexOf(R.ss)) : [];
const nomeAp = a => a.t === 'pos' ? `Termina em ${a.pos}º` : F.TIPO_AP[a.t];
function bilhete() {
  if (!V.sel) return `<div class="fz-box bil"><h3>Bilhete</h3><p class="mt">Toque na cotação de um piloto para montar a aposta.</p></div>`;
  const x = info('p', V.sel), o = F.cota(chS(V.ss, V.sel), V.ap, V.pos), ret = Math.min(F.CFG.retornoMax, Math.floor(V.val * o)), rk = F.risco(o), ok = F.podeApostar(D, R.ev.k, V.ss, now(), OV, CL);
  return `<div class="fz-box bil on"><div class="hd"><h3>Bilhete</h3><button type="button" class="fz-lk" data-z="limpa">Limpar</button></div>
    <div class="bp" style="--c:${x.cor}"><span class="ft">${rosto(x)}</span><div><b>${esc(x.nome)}</b><small>${esc(nomeAp({ t: V.ap, pos: V.pos }))} · ${esc(S.sessao(V.ss))}</small></div><b class="od">${o.toFixed(2).replace('.', ',')}x</b></div>
    <div class="rs r${rk[1]}"><span>Risco ${rk[0].toLowerCase()}</span><i></i><i></i><i></i><i></i></div>
    <label>Quanto apostar<span class="vl"><input id="fzVal" type="number" inputmode="numeric" min="${F.CFG.apostaMin}" max="${F.CFG.apostaMax}" step="10" value="${V.val}">${GEM}</span></label>
    <div class="qk">${[50, 100, 200, 300, F.CFG.apostaMax].map(v => `<button type="button" data-z="val" data-v="${v}">${nf(v)}</button>`).join('')}</div>
    <div class="rt2"><span>Se acertar, você recebe</span><b id="fzRet">${cr(ret)}</b></div>
    <button type="button" class="btn w" data-z="apostar" ${U && ok ? '' : 'disabled'}>${!U ? 'Crie sua conta para apostar' : ok ? 'Confirmar aposta' : 'Apostas fechadas'}</button></div>`;
}
function minhas() {
  if (!U) return '';
  const st = { g: ['Ganhou', 'g'], p: ['Perdeu', 'p'], d: ['Devolvida', 'd'] };
  const li = a => { const x = info('p', a.d), e = D.eventos.find(y => y.k === a.ev); return `<li><span class="ft" style="--c:${x.cor}">${rosto(x)}</span><span class="nm"><b>${esc(x.nome)}</b><small>${esc(nomeAp(a))} · ${esc(S.sessao(a.ss))}, ${esc(e ? e.nome : a.ev)}</small></span><span class="v2"><b>${nf(a.v)} × ${a.o.toFixed(2).replace('.', ',')}</b><small>${a.r == null ? 'pode pagar ' + nf(a.ret) : a.r === 'g' ? 'recebeu ' + nf(a.pg) : a.r === 'd' ? 'voltou ' + nf(a.pg) : 'não acertou'}</small></span>${a.r == null ? (F.podeApostar(D, a.ev, a.ss, now(), OV, CL) ? `<button type="button" class="fz-lk" data-z="cancelar" data-id="${esc(a.id)}">Cancelar</button>` : '<em class="tg">Em jogo</em>') : `<em class="tg ${st[a.r][1]}">${st[a.r][0]}</em>`}</li>`; };
  const ab = U.ap.filter(a => a.r == null), fe = U.ap.filter(a => a.r != null).slice(0, 20);
  return `<div class="fz-g ig"><div class="fz-box"><h3>Em aberto</h3>${ab.length ? `<ul class="ma">${ab.map(li).join('')}</ul>` : '<p class="mt">Nenhuma aposta em aberto.</p>'}</div><div class="fz-box"><h3>Encerradas</h3>${fe.length ? `<ul class="ma">${fe.map(li).join('')}</ul>` : '<p class="mt">Os resultados das suas apostas aparecem aqui.</p>'}</div></div>`;
}
function cotacoes() {
  const l = Object.values(M.p).map(a => ({ a, x: info('p', a.id), o: F.cota(chS(V.ss, a.id), V.ap, V.pos) })).sort((p, q) => p.o - q.o || q.a.rat - p.a.rat);
  const gr = r => l.filter(y => (y.a.papel === 'R') === r).map(({ a, x, o }) => `<button type="button" class="cot${V.sel === a.id ? ' on' : ''}" data-z="sel" data-id="${esc(a.id)}" style="--c:${x.cor}"><span class="ft">${rosto(x)}</span><span class="nm"><b>${esc(x.nome)}</b><small>${esc(x.sub.split(' · ')[1] || '')}</small></span><b class="od r${F.risco(o)[1]}">${o.toFixed(2).replace('.', ',')}</b></button>`).join('');
  return `<div class="cots">${gr(false)}</div><h3 class="sb">Reservas</h3><p class="mt">Se o reserva não correr, a aposta é devolvida.</p><div class="cots">${gr(true)}</div>`;
}
function telaApostas() {
  const s = sessAp(); if (!s.length) return `${carteira()}${entrar()}<div class="empty"><b>Nenhuma sessão para apostar agora</b>A temporada terminou.</div>${minhas()}`;
  if (!s.includes(V.ss) || V.ssEv !== R.ev.k) { V.ssEv = R.ev.k; V.ss = s[0]; V.sel = ''; }
  const ab = F.podeApostar(D, R.ev.k, V.ss, now(), OV, CL);
  return `${carteira()}${entrar()}<div class="fz-ss" role="group" aria-label="Sessão">${s.map(x => `<button type="button" data-z="ss" data-s="${x}" class="${x === V.ss ? 'on' : ''}"><b>${esc(S.sessao(x))}</b><small>${F.podeApostar(D, R.ev.k, x, now(), OV, CL) ? 'Aberta' : 'Fechada'}</small></button>`).join('')}</div>
    <div class="fz-g ap"><div>
      <div class="tabs">${AP.map(([k, n]) => `<button type="button" data-z="ap" data-k="${k}" class="${V.ap === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      ${V.ap === 'pos' ? `<div class="ps10" role="group" aria-label="Posição">${Array.from({ length: 10 }, (_, i) => `<button type="button" data-z="pos" data-p="${i + 1}" class="${V.pos === i + 1 ? 'on' : ''}">${i + 1}º</button>`).join('')}</div>` : ''}
      ${ab ? aviso() : '<p class="fz-st">As apostas desta sessão estão fechadas.</p>'}${cotacoes()}</div><div class="fz-side">${bilhete()}</div></div>${minhas()}`;
}

/* ---------- desenho ---------- */
const ABAS = [['ratings', 'Ratings'], ['time', 'Meu time'], ['mercado', 'Mercado'], ['pacotes', 'Pacotinhos'], ['colecao', 'Coleção'], ['ranking', 'Ranking'], ['regras', 'Como funciona']];
let ERRO = '';
const espera = () => `<div class="sec"><div class="wrap"><div class="empty">${ERRO ? `<b>O jogo não carregou</b>${esc(ERRO)} <button type="button" class="fz-lk" data-z="tenta">Tentar de novo</button>` : 'Carregando o FRB Fantasy…'}</div></div></div>`;
function desenha() {
  // guarda o que está sendo digitado: a tela é refeita inteira
  const f = document.activeElement, id = f && f.id && f.closest && f.closest('#v-fantasy,#v-apostas') ? f.id : '', dig = {}; document.querySelectorAll('#fzJogo form input,#fzApostas form input').forEach(e => dig[(e.closest('#fzApostas') ? 'a' : 'f') + e.id] = e.value);
  const ap = location.hash === '#apostas';
  $('fzRatings').hidden = V.aba !== 'ratings';
  const abas = `<div class="fz-nav"><div class="wrap" role="tablist">${ABAS.map(([k, n]) => `<button type="button" role="tab" aria-selected="${V.aba === k}" data-z="aba" data-k="${k}" class="${V.aba === k ? 'on' : ''}">${n}</button>`).join('')}<a href="#apostas">Apostas →</a></div></div>`;
  if (!M) { $('fzJogo').innerHTML = abas + (V.aba === 'ratings' ? '' : espera()); $('fzApostas').innerHTML = espera(); return; }
  // só a tela aberta é montada: as duas têm os mesmos campos
  $('fzJogo').innerHTML = ap ? '' : topo('FRB Fantasy', 'Compre as cartas, monte o time do fim de semana e acumule cristais.') + abas + (V.aba === 'ratings' ? '' : `<div class="sec fz"><div class="wrap">${({ time: telaTime, mercado: telaMercado, pacotes: telaPacotes, colecao: telaColecao, ranking: telaRanking, regras: telaRegras })[V.aba]()}</div></div>`);
  $('fzApostas').innerHTML = !ap ? '' : topo('Apostas', 'Aposte cristais no top 10 da próxima sessão. Quanto maior o risco, maior o prêmio.') + `<div class="fz-nav"><div class="wrap"><button type="button" class="on">Apostas</button><a href="#fantasy">← FRB Fantasy</a></div></div><div class="sec fz"><div class="wrap">${telaApostas()}</div></div>`;
  document.querySelectorAll('#fzJogo form input,#fzApostas form input').forEach(e => { const v = dig[(ap ? 'a' : 'f') + e.id]; if (v) e.value = v; });
  document.querySelectorAll('.fz-nav .on').forEach(b => { const n = b.parentElement; n.scrollLeft = b.offsetLeft - n.offsetLeft - 70; }); // no celular, a aba aberta fica à vista
  if (id && $(id)) { $(id).focus({ preventScroll: true }); }
}
let ocup = false;
async function faz(fn, ok) { if (ocup) return; ocup = true; try { const m = await fn(); CH = {}; desenha(); if (ok || m) toast(ok || m); } catch (e) { desenha(); toast(e.message, true); } finally { ocup = false; } }
// compra ou pacotinho: faz a ação e abre a carta que veio, com a animação. Pacote com várias cartas abre uma por vez
let FILA = null;
async function abre(fn) { let s; await faz(async () => { s = await fn(); }); if (s) { FILA = { ...s, i: 0 }; revela(); } }
function revela() {
  const s = FILA, c = s.cartas[s.i], x = info(c.t, c.id), a = x.a, P = s.pacote && F.PACOTES[s.pacote], q = s.cartas.length, fim = s.i === q - 1, tot = s.cartas.reduce((v, y) => v + M[y.t][y.id].preco, 0), d = s.pacote ? tot - s.preco : 0;
  const at = `data-t="${c.t}" data-id="${esc(c.id)}"`, est = noTime(c.t, c.id), P2 = P && !P.unico && fim && F.pacote(M, s.pacote), n = copias(c.t, c.id), bt = (z, t, m = '') => `<button type="button" class="btn sm${m ? ' w' : ''}" data-z="${z}" ${z === 'pacote' ? `data-k="${s.pacote}" data-v="${P2.preco}"` : `${at} data-v="${a.preco}"`}>${t}</button>`;
  S.abrirCarta({ t: c.t, id: c.id, ov: Math.round(a.ovr), cor: x.cor, rotulo: F.NOME_TIPO[c.t], pacote: P && (s.sorte ? P.nome + ' da sorte' : P.nome), cores: P && (s.sorte ? ['#fff3b0', '#f2a900'] : CORES[s.pacote]),
    info: `${s.sorte ? '<p class="fz-sg">Pacotinho da sorte!</p>' : ''}<h3>${esc(x.nome)} ${selo(a.rat)}</h3><p>${q > 1 ? `Carta ${s.i + 1} de ${q} · ` : ''}${esc(x.sub)}</p><p>Vale ${cr(a.preco)}${n > 1 ? ` · você tem ${n}` : ''}${c.time ? ' · entrou no time' : ''}</p>${P && fim ? `<p>${q > 1 ? `As ${q} cartas valem ${cr(tot)}` : ''}${d ? `${q > 1 ? ' · ' : ''}<b class="${d > 0 ? 'ga' : 'pe'}">${nf(Math.abs(d))} ${d > 0 ? 'a mais' : 'a menos'} que o pacote</b>` : ''}</p>` : ''}`,
    acts: fim ? bt('ok', q > 1 ? 'Concluir' : c.time ? 'Está no time' : 'Guardar', 'w') + (!c.time && !est && R.aberto ? bt('escalar', 'Escalar') : '') + (R.aberto && P ? bt('vender', `Vender por ${nf(a.preco)}`) : '') + (P2 && U.saldo >= P2.preco ? bt('pacote', `Abrir outro · ${nf(P2.preco)}`) : '')
      : bt('prox', 'Próxima carta', 'w') });
}
// a prévia só começa com o copia.json carregado: com os dados antigos do data.js, cartas do time pareceriam fora do mercado
async function carrega() { if (MODO === 'previa' && !S.versao()) { desenha(); return; } ERRO = ''; try { await B.sync(); CH = {}; CARGA = true; } catch (e) { ERRO = e.message; } desenha(); }

document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-z]'); if (!b || !b.closest('#v-fantasy,#v-apostas,#pk')) return;
  const d = b.dataset, z = d.z; if (b.closest('#pk')) S.fecharCarta();
  if (z === 'aba') { V.aba = d.k; guarda(); desenha(); if (d.k === 'ranking' && MODO === 'api') faz(() => Nuvem.chama('ranking').then(() => '')); }
  else if (z === 'ir') { const c = U && U.col.some(y => y.t === d.t); V.aba = c ? 'colecao' : 'mercado'; V.cf = V.tipo = d.t; V.busca = ''; guarda(); desenha(); }
  else if (z === 'tipo') { V.tipo = d.t; V.abre = V.busca = ''; guarda(); desenha(); }
  else if (z === 'ord') { V.dir = V.ord === d.k ? -V.dir : -1; V.ord = d.k; desenha(); }
  else if (z === 'abre') { V.abre = V.abre === d.k ? '' : d.k; $('fzLista').innerHTML = linhas(); }
  else if (z === 'graf') { V.graf = d.g; $('fzLista').innerHTML = linhas(); }
  else if (z === 'rk') { V.rk = d.k; desenha(); }
  else if (z === 'form') { V.form = V.form === 'criar' ? 'entrar' : 'criar'; desenha(); }
  else if (z === 'ss') { V.ss = d.s; desenha(); }
  else if (z === 'ap') { V.ap = d.k; desenha(); }
  else if (z === 'pos') { V.pos = +d.p; desenha(); }
  else if (z === 'sel') { V.sel = V.sel === d.id ? '' : d.id; desenha(); }
  else if (z === 'limpa') { V.sel = ''; desenha(); }
  else if (z === 'val') { V.val = +d.v; desenha(); }
  else if (z === 'tenta') carrega();
  else if (z === 'comprar') {
    // segunda cópia pede confirmação: custa de novo e não rende mais pontos
    const k = d.t + d.id; if (+d.n > 0 && (V.dup !== k || now() - V.dupEm < 700)) { if (V.dup === k) return; V.dup = k; V.dupEm = now(); setTimeout(() => { if (V.dup === k) { V.dup = ''; const q = $('fzLista'); if (q) q.innerHTML = linhas(); } }, 8e3); $('fzLista').innerHTML = linhas(); toast(`Você já tem ${info(d.t, d.id).nome}. Clique em Confirmar para pagar C$ ${nf(+d.v)} por outra cópia.`); return; }
    V.dup = ''; abre(() => B.acao('comprar', { t: d.t, id: d.id, preco: +d.v, tem: +d.n }));
  }
  else if (z === 'pacote') abre(() => B.acao('pacote', { p: d.k, preco: +d.v }));
  else if (z === 'cf') { V.cf = d.k; V.troca = ''; desenha(); }
  else if (z === 'login') { V.form = d.k; if (V.aba === 'ratings') V.aba = 'time'; guarda(); desenha(); const i = $('fzNick'); if (i) { i.focus({ preventScroll: true }); i.closest('form').scrollIntoView({ block: 'center' }); } }
  else if (z === 'vertime') { V.vt = V.vt === d.n ? '' : d.n; desenha(); }
  else if (z === 'extrato') { V.extT = !V.extT; desenha(); }
  else if (z === 'conta') { V.conta = !V.conta; desenha(); }
  else if (z === 'guardar') faz(() => B.acao('guardar', { t: d.t, id: d.id }), `${info(d.t, d.id).nome} foi para a coleção.`);
  else if (z === 'escalar') { const k = d.t + d.id; if (d.t === 'p' && !d.sai && U.time.p.length > 1) { V.aba = 'colecao'; V.cf = V.cf && 'p'; V.troca = k; desenha(); const q = document.querySelector('.ac.tr'); if (q) q.scrollIntoView({ block: 'center' }); return; } faz(async () => { await B.acao('escalar', { t: d.t, id: d.id, sai: d.sai }); V.troca = ''; }, `${info(d.t, d.id).nome} está no time.`); }
  else if (z === 'repetidas') faz(() => B.acao('repetidas', { preco: +d.v }), 'Repetidas vendidas.');
  else if (z === 'ok') return;
  else if (z === 'prox') { FILA.i++; revela(); }
  else if (z === 'sairtodos') faz(() => B.acao('sairtodos', {}), 'Sua conta saiu de todos os aparelhos.');
  else if (z === 'vender') { const a = M[d.t][d.id]; faz(() => B.acao('vender', { t: d.t, id: d.id, time: d.time ? 1 : 0, preco: +d.v }), `${a.nome} vendido por ${nf(+d.v)} cristais.`); }
  else if (z === 'presente') faz(() => B.acao('presente', { k: F.PRESENTE.k }), `Feliz Natal! C$ ${nf(F.PRESENTE.v)} entraram no seu saldo.`);
  else if (z === 'favorita') faz(() => B.acao('favorita', { id: d.id }), d.id ? 'Equipe favorita salva.' : 'Equipe favorita retirada.');
  else if (z === 'x2') faz(() => B.acao('x2', { t: d.t, id: d.id }));
  else if (z === 'cancelar') faz(() => B.acao('cancelar', { id: d.id }), 'Aposta cancelada.');
  else if (z === 'apostar') faz(async () => { await B.acao('apostar', { ev: R.ev.k, ss: V.ss, d: V.sel, t: V.ap, pos: V.pos, v: V.val, odd: F.cota(chS(V.ss, V.sel), V.ap, V.pos) }); V.sel = ''; }, 'Aposta feita. Boa sorte!');
  else if (z === 'sair') { V.conta = false; faz(() => B.acao('sair', {})); }
  else if (z === 'simular') faz(async () => Previa.simular() || 'A temporada acabou. Zere o teste para começar de novo.');
  else if (z === 'zerar') faz(async () => { Previa.zerar(); }, 'Teste zerado.');
});
document.addEventListener('submit', ev => {
  const f = ev.target; if (!/^fz(In|Ch|Mod|Se|Ap)$/.test(f.id)) return; ev.preventDefault();
  if (f.id === 'fzSe') { const a = $('fzS0').value, n = $('fzS1').value; if (n !== $('fzS2').value) { toast('As duas senhas novas não são iguais.', true); return; } faz(async () => { await B.acao('senha', { senha: a, nova: n }); V.conta = false; }, 'Senha trocada.'); return; }
  if (f.id === 'fzAp') { const a = $('fzA0').value, c = $('fzA1').value; faz(async () => { await B.acao('apagar', { senha: a, confirma: c }); V.conta = false; V.aba = 'time'; }, 'Sua conta foi apagada.'); return; }
  if (f.id === 'fzCh') { const k = $('fzKey').value; faz(async () => { await Nuvem.chama('org', { chave: k }); CHAVE = k; $('fzKey').value = ''; }); return; }
  if (f.id === 'fzMod') { const n = $('fzMn').value.trim(), v = $('fzMv').value.trim(); faz(async () => { await Nuvem.chama('org', { chave: CHAVE, nick: n, novo: v }); $('fzMn').value = $('fzMv').value = ''; }, v ? 'Nick trocado.' : 'Conta apagada.'); return; }
  const nick = $('fzNick').value.trim(); if (!F.nickOk(nick)) { toast('O nick precisa ter de 3 a 16 letras, números, espaço, ponto, hífen ou _.', true); return; }
  const senha = $('fzSenha').value, novo = V.form === 'criar', ruim = novo && (F.senhaRuim(senha, nick) || (senha !== $('fzSen2').value ? 'As duas senhas não são iguais.' : '')); if (ruim) { toast(ruim, true); return; }
  faz(() => B.acao(novo ? 'criar' : 'entrar', { nick, senha }), `Boas-vindas, ${nick}!`);
});
document.addEventListener('input', ev => {
  if (ev.target.id === 'fzBusca') { V.busca = ev.target.value; $('fzLista').innerHTML = linhas(); }
  if (ev.target.id === 'fzVal') { V.val = Math.floor(+ev.target.value) || 0; $('fzRet').innerHTML = cr(Math.min(F.CFG.retornoMax, Math.floor(V.val * F.cota(chS(V.ss, V.sel), V.ap, V.pos)))); }
});
document.addEventListener('change', ev => {
  const e = ev.target;
  if (e.id === 'fzOrd') { V.ord = e.value; V.dir = -1; desenha(); }
  else if (e.id === 'fzRes') { V.res = e.value; desenha(); }
  else if (e.id === 'fzRkEv') { V.rkEv = e.value; desenha(); }
  else if (e.dataset && e.dataset.ov) faz(() => Nuvem.chama('org', { chave: CHAVE, k: e.dataset.ov, v: e.value }), 'Salvo.');
});
const aqui = () => /^#(fantasy|apostas)$/.test(location.hash);
addEventListener('hashchange', () => { if (!aqui()) return; if (!CARGA && MODO === 'api') carrega(); else desenha(); });
// busca preços, saldo e mercado de novo sem ninguém clicar. Só refaz a tela se algo mudou
let REN = false;
async function renova() {
  if (REN || ocup) return; REN = true; const f = () => JSON.stringify([U, VD, CL, OV, R && R.aberto]), a = f(), vd = VD;
  try { await B.sync(); if (f() !== a || !CARGA) { CARGA = true; ERRO = ''; desenha(); if (vd && VD !== vd) toast('Os preços do mercado foram atualizados.'); } } catch (e) { if (f() !== a) desenha(); } finally { REN = false; }
}
if (MODO === 'api') {
  addEventListener('storage', e => { if ((e.key === 'frb-fantasy-mud' || e.key === TK) && M) { LIDO = 0; if (!document.hidden && aqui()) renova(); } });
  const volta = () => { if (M && !document.hidden && aqui() && now() - LIDO > 1e4) renova(); };
  document.addEventListener('visibilitychange', volta); addEventListener('focus', volta); addEventListener('online', () => { LIDO = 0; volta(); });
}
setInterval(() => { if (!M || document.hidden || !aqui()) return; const a = R.aberto, k = R.ev && R.ev.k + R.ss; rec(); if (R.aberto !== a || (R.ev && R.ev.k + R.ss) !== k || (MODO === 'api' && now() - LIDO > 6e4)) { MODO === 'api' ? renova() : (B.sync(), desenha()); return; } document.querySelectorAll('[data-prazo]').forEach(e => e.textContent = prazo()); }, 20e3);
// o site chama isto quando os dados do campeonato mudam. No modo api, os dados vêm do Cloudflare.
window.FRBJogo = { dados() { if (MODO !== 'api') carrega(); else if (CARGA) desenha(); } };
if (MODO !== 'api' || aqui()) carrega(); else desenha();
}
