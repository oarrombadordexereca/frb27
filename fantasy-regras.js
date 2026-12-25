/* Regras do FRB Fantasy e das Apostas.
   Este arquivo roda igual em dois lugares: no navegador (para mostrar preços e prêmios) e no Cloudflare
   (cloudflare/worker.js, que é quem decide de verdade). Mudou uma regra aqui, publique os dois.

   D = dados do campeonato, montados por mercadoDados() no index.html e gravados em mercado.json
   M = mercado calculado a partir de D (preços, histórico e pontos de cada sessão)
   U = um jogador (saldo, time, rodadas e apostas) */
(function (G) {
'use strict';

const CFG = {
  inicial: 4000,        // cristais de quem entra
  piso: 3000,           // patrimônio mínimo: abaixo disso a liga completa
  luxo: 12000,          // acima disso, cada rodada cobra a taxa de luxo...
  luxoTaxa: 0.25,       // ...de 25% do que passar
  teto: 20000,          // patrimônio máximo
  porPonto: 22,         // cristais por ponto do time
  ganhoMax: 4500,       // o máximo que um time rende por fim de semana (preço da carta mais cara)
  ganhoMin: -1100,      // o máximo que um time perde por fim de semana
  apostaMin: 50, apostaMax: 400,
  abertasMax: 800,     // soma das apostas em aberto por sessão
  retornoMax: 2000,     // o máximo que uma aposta paga
  margem: 0.90,         // 1 = cotação justa; 0.90 deixa 10% com a casa
  margemPac: 0.85,      // a carta do pacotinho vale, em média, 85% do que ele custa
  colecaoMax: 60,       // cartas guardadas fora do time
  pacotesDia: 10,       // pacotinhos por dia
  momentoMax: 3,        // quanto a forma recente mexe no rating de mercado
  aband: { race: 0.06, sprint: 0.04 }, // chance de abandono usada nas cotações
  semMomento: ['t1:test', 't2:test'] // sessões anteriores ao lançamento: não mexem nos preços iniciais
};
/* Presente que o jogador resgata em Meu time, uma vez por conta. Só para contas criadas até "ate" (quando ele foi anunciado),
   para ninguém criar conta só por ele. Para dar outro, troque tudo, com um k novo. */
const PRESENTE = { k: 'natal2026', nome: 'Presente de Natal', v: 1000, ate: Date.parse('2026-12-25T04:26:55Z'),
  // contas criadas depois que a organização liberou, uma a uma: nick (como em chaveNick) e hora do pedido, para uma conta nova com o mesmo nick não ganhar
  mais: { robinho: Date.parse('2026-12-25T05:05:25Z') } };
/* ---------- pacotinhos ----------
   cs = o que vem dentro: [quantidade, tipos possíveis, chance de cada raridade]. A raridade vem do rating de mercado;
   dentro dela, todas as cartas têm a mesma chance. O preço não é fixo: é o valor médio do que sai dividido por
   CFG.margemPac, então acompanha o mercado e abrir pacote nunca vira lucro garantido.
   unico = uma vez por conta, vendido pelo valor justo e sem carta repetida dentro dele. */
/* Pacotinho da sorte: de vez em quando, sorteado no servidor na hora de abrir, o pacote inteiro sai com mais chance de carta
   boa (x = quanto cada raridade pesa a mais ou a menos). O preço já conta com isso. O Kit não tem: senão valeria a pena
   criar conta atrás de conta até sair um kit bom. */
const SORTE = { chance: .1, x: { com: .3, inc: 1, rar: 3, epi: 5, len: 6 } };
const RARIDADES = [['com', 'Comum', 0], ['inc', 'Incomum', 70], ['rar', 'Rara', 78], ['epi', 'Épica', 84], ['len', 'Lendária', 89]];
const raridade = r => { let k = 'com'; RARIDADES.forEach(x => { if (r >= x[2]) k = x[0]; }); return k; };
const PACOTES = {
  kit: { nome: 'Kit inicial', gr: 'kit', unico: true, txt: 'Um time inteiro para começar: 2 pilotos, 1 equipe, 1 motor e 1 chefe. Só dá para abrir uma vez.', cs: [[2, ['p'], { com: 75, inc: 25 }], [1, ['e'], { inc: 94, rar: 6 }], [1, ['m'], { rar: 98, epi: 2 }], [1, ['c'], { inc: 92, rar: 8 }]] },
  bronze: { nome: 'Bronze', gr: 'p', txt: 'O mais barato, para começar a coleção.', cs: [[1, ['p'], { com: 72, inc: 24, rar: 3.6, epi: .37, len: .03 }]] },
  prata: { nome: 'Prata', gr: 'p', txt: 'Menos comuns e mais incomuns.', cs: [[1, ['p'], { com: 38, inc: 45, rar: 14.5, epi: 2.2, len: .3 }]] },
  trio: { nome: 'Trio', gr: 'p', txt: '3 pilotos de uma vez.', cs: [[3, ['p'], { com: 60, inc: 32, rar: 7, epi: .9, len: .1 }]] },
  ouro: { nome: 'Ouro', gr: 'p', txt: 'Nunca sai carta comum.', cs: [[1, ['p'], { inc: 64, rar: 29, epi: 6.2, len: .8 }]] },
  elite: { nome: 'Elite', gr: 'p', txt: 'Rara ou melhor, sempre.', cs: [[1, ['p'], { rar: 71, epi: 24, len: 5 }]] },
  chefe: { nome: 'Chefe', gr: 'b', txt: '1 chefe de equipe.', cs: [[1, ['c'], { inc: 62, rar: 30, epi: 7, len: 1 }]] },
  paddock: { nome: 'Paddock', gr: 'b', txt: 'Chefe, motor ou equipe, na sorte.', cs: [[1, ['c', 'm', 'e'], { inc: 60, rar: 32, epi: 7, len: 1 }]] },
  motor: { nome: 'Motor', gr: 'b', txt: '1 motor.', cs: [[1, ['m'], { rar: 84, epi: 13, len: 3 }]] },
  equipe: { nome: 'Equipe', gr: 'b', txt: '1 equipe.', cs: [[1, ['e'], { inc: 66, rar: 28, epi: 5.2, len: .8 }]] }
};
const VAGAS = { p: 2, e: 1, m: 1, c: 1 };
const TIPOS = ['p', 'e', 'm', 'c'];
const NOME_TIPO = { p: 'Piloto', e: 'Equipe', m: 'Motor', c: 'Chefe' };
/* preço = min + (max - min) * ((rating - lo) / (hi - lo)) ^ exp (1.6 se não tiver)
   Nos pilotos a curva é mais íngreme: os melhores custam bem mais que um pacotinho, os comuns quase não mudam.
   hi é o rating de quem era o mais caro no lançamento: Neto 3.000, Porsche 4.500, Honda 3.000 e Iuri 1.100 */
const FAIXA = {
  p: { lo: 60, hi: 92,   min: 150,  max: 3000, exp: 2.6 },
  e: { lo: 70, hi: 91.5, min: 900,  max: 4500 },
  m: { lo: 72, hi: 92,   min: 1000, max: 3000 },
  c: { lo: 70, hi: 91,   min: 200,  max: 1100 }
};
const TAB = {
  test:   [5, 4, 3, 3, 2, 2, 1, 1, 1, 1],
  fp:     [5, 4, 3, 3, 2, 2, 1, 1, 1, 1],
  quali:  [12, 10, 8, 7, 6, 5, 4, 3, 2, 1],
  sprint: [8, 7, 6, 5, 4, 3, 2, 1, 0, 0],
  race:   [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]
};
const PESO = { test: .6, fp: .6, quali: 1, sprint: 1, race: 1.4 }; // quanto a sessão mexe na forma
const SIGMA = { test: 13, fp: 13, quali: 10, sprint: 10.5, race: 11 };  // imprevisibilidade, para as cotações
const tipoS = s => /^fp/.test(s) ? 'fp' : s;
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
const r1 = v => Math.round(v * 10) / 10;
const media = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;

function preco(t, rat) {
  const f = FAIXA[t], x = Math.max(0, (rat - f.lo) / (f.hi - f.lo));
  return Math.round((f.min + (f.max - f.min) * Math.pow(x, f.exp || 1.6)) / 5) * 5;
}

/* ---------- pontos de uma sessão ----------
   Piloto: tabela do top 10 + desempenho contra o próprio rating (chegar à frente do esperado soma, atrás tira)
           + posições ganhas e volta mais rápida na corrida. Abandono: -10 na corrida, -5 na sprint.
   Equipe: média dos dois melhores carros, +2 com dois no top 10. Motor: média dos três melhores carros.
   Chefe: metade dos pontos da equipe + o desempenho dos pilotos dele contra o esperado, em dobro. */
function pontosSessao(D, ev, ss, ovr) {
  const E = D.res[ev] || {}, rows = (E[ss] || []).filter(x => x.d), ts = tipoS(ss), out = { p: {}, e: {}, m: {}, c: {}, g: {} };
  if (!rows.length) return null;
  const esp = rows.map(x => x.d).sort((a, b) => (ovr[b] ?? 60) - (ovr[a] ?? 60) || (a < b ? -1 : 1)), pe = {};
  esp.forEach((d, i) => pe[d] = i);
  const q = ts === 'race' ? (E.quali || []).filter(x => x.d).map(x => x.d) : [], n = rows.length;
  const eq = {}, mo = {}, des = {};
  rows.forEach((x, i) => {
    let v;
    const cap = ts === 'fp' || ts === 'test' ? 3 : 5;
    const dv = x.x ? -cap : lim(Math.round((pe[x.d] - i) / 2), -cap, cap);
    if (x.x) v = ts === 'race' ? -10 : ts === 'sprint' ? -5 : -3;
    else {
      v = (TAB[ts][i] || 0) + dv;
      if (ts === 'race') {
        const s = q.indexOf(x.d); if (s >= 0) v += lim(s - i, -5, 5);
        if (E.fl === x.d) v += 5;
      }
    }
    out.p[x.d] = v;
    out.g[x.d] = x.x ? -1 : lim((pe[x.d] - i) / Math.max(4, n / 3), -1, 1);
    if (x.t) { (eq[x.t] = eq[x.t] || []).push([v, i, x.x]); (des[x.t] = des[x.t] || []).push([dv, out.g[x.d]]); }
    if (x.m) (mo[x.m] = mo[x.m] || []).push([v, out.g[x.d]]);
  });
  const top = (l, k) => l.map(y => y[0]).sort((a, b) => b - a).slice(0, k);
  Object.keys(eq).forEach(t => out.e[t] = r1(media(top(eq[t], 2)) + (eq[t].filter(y => !y[2] && y[1] < 10).length > 1 ? 2 : 0)));
  Object.keys(mo).forEach(m => out.m[m] = r1(media(top(mo[m], 3))));
  out.ge = {}; out.gm = {};
  Object.keys(des).forEach(t => out.ge[t] = media(des[t].map(y => y[1])));
  Object.keys(mo).forEach(m => out.gm[m] = media(mo[m].map(y => y[1])));
  (D.ativos.c || []).forEach(c => { if (out.e[c.t] != null) out.c[c.id] = r1(out.e[c.t] * .5 + media(des[c.t].map(y => y[0])) * 2); });
  return out;
}

/* ---------- mercado ----------
   Rating de mercado = overall da carta + forma recente (até 3 pontos para cima ou para baixo).
   A forma muda a cada sessão, conforme o resultado contra o esperado, e o preço sai só do rating de mercado. */
function mercado(D) {
  const M = { p: {}, e: {}, m: {}, c: {}, pts: {}, sess: [] };
  const ks = Object.keys(D.ratings).sort((a, b) => a - b); let k = ks[0] || '0';
  const mom = { p: {}, e: {}, m: {}, c: {} }, A = {};
  TIPOS.forEach(t => (D.ativos[t] || []).forEach(a => {
    const x = A[t + a.id] = { ...a, tipo: t, hist: [], jogos: 0 }; M[t][a.id] = x;
  }));
  // piloto que já correu mas ainda não tem carta: nota provisória de 60 a 85, pela posição média nas sessões
  const lug = {}, nota = (t, id) => { const o = ((D.ratings[k] || {})[t] || {})[id]; return o != null || t !== 'p' || !lug[id] ? o : Math.round(60 + 25 * media(lug[id])); };
  const foto = s => TIPOS.forEach(t => Object.values(M[t]).forEach(a => {
    const o = nota(t, a.id); if (o == null) { a.fora = true; return; }
    a.fora = false; a.ovr = o; a.prov = ((D.ratings[k] || {})[t] || {})[a.id] == null; a.rat = r1(o + (mom[t][a.id] || 0));
    const novo = preco(t, a.rat); a.var = a.preco == null ? 0 : novo - a.preco; a.preco = novo;
    a.hist.push({ s, preco: novo, pts: s ? (M.pts[s] || {})[t]?.[a.id] ?? null : null });
  }));
  foto('');
  D.eventos.forEach(e => e.ss.forEach(ss => {
    const id = e.k + ':' + ss, notas = {};
    (D.ativos.p || []).forEach(a => { const o = nota('p', a.id); if (o != null) notas[a.id] = o; });
    const P = pontosSessao(D, e.k, ss, notas); if (!P) return;
    const L = D.res[e.k][ss].filter(x => x.d); L.forEach((x, i) => (lug[x.d] = lug[x.d] || []).push(L.length > 1 && !x.x ? 1 - i / (L.length - 1) : 0));
    M.pts[id] = P; M.sess.push(id);
    if (!CFG.semMomento.includes(id)) {
      const w = PESO[tipoS(ss)], anda = (t, a, g) => { const m = mom[t][a.id] || 0; mom[t][a.id] = lim(g == null ? m * .8 : m * .6 + g * w * 1.5, -CFG.momentoMax, CFG.momentoMax); };
      Object.values(M.p).forEach(a => anda('p', a, P.g[a.id]));
      Object.values(M.e).forEach(a => anda('e', a, P.ge[a.id]));
      Object.values(M.m).forEach(a => anda('m', a, P.gm[a.id]));
      Object.values(M.c).forEach(a => anda('c', a, P.ge[a.t]));
    }
    if (ss === 'race' && D.ratings[String(e.r)]) k = String(e.r);
    foto(id);
  }));
  // notas de uma etapa digitadas antes de existir corrida: valem assim que aparecem
  const ult = ks[ks.length - 1]; if (ult && ult !== k) { k = ult; foto('notas'); }
  TIPOS.forEach(t => Object.keys(M[t]).forEach(id => {
    const a = M[t][id]; if (a.preco == null || a.fora) { delete M[t][id]; return; }
    const j = a.hist.filter(h => h.pts != null).map(h => h.pts); a.jogos = j.length; a.ult = j.length ? j[j.length - 1] : null; a.med = j.length ? r1(media(j)) : null;
  }));
  // time completo mais barato: o piso garante que ele sempre cabe no bolso
  M.barato = TIPOS.reduce((s, t) => s + Object.values(M[t]).map(a => a.preco).sort((a, b) => a - b).slice(0, VAGAS[t]).reduce((x, y) => x + y, 0), 0);
  M.piso = Math.max(CFG.piso, Math.ceil(M.barato * 1.05 / 100) * 100);
  return M;
}

// o que pode sair de um pacote e o preço agora. cs: [{ n, t, g: [{ k, nome, p (chance de 0 a 1), l (cartas) }] }]
function pacote(M, id) {
  const P = PACOTES[id]; let vm = 0, qt = 0;
  const cs = P.cs.map(([n, t, ch]) => {
    const todas = t.flatMap(x => Object.values(M[x])), g = RARIDADES.map(([k, nome]) => ({ k, nome, p: ch[k] || 0, l: todas.filter(a => raridade(a.rat) === k) })).filter(x => x.p && x.l.length);
    // se uma raridade ficar sem carta nenhuma, a chance dela vai para as outras; se todas ficarem, vale a carta mais barata
    if (!g.length && todas.length) { const a = todas.reduce((x, y) => y.preco < x.preco ? y : x), k = raridade(a.rat); g.push({ k, nome: RARIDADES.find(x => x[0] === k)[1], p: 1, l: [a] }); }
    const s = g.reduce((a, x) => a + x.p, 0), sb = g.reduce((a, x) => a + x.p * SORTE.x[x.k], 0), q = P.unico ? 0 : SORTE.chance;
    g.forEach(x => { x.ps = x.p * SORTE.x[x.k] / sb; x.p /= s; }); // p = chance normal, ps = no pacotinho da sorte
    vm += n * g.reduce((a, x) => a + ((1 - q) * x.p + q * x.ps) * media(x.l.map(c => c.preco)), 0); qt += n;
    return { n, t, g };
  });
  return { id, ...P, cs, qt, preco: Math.ceil(vm / (P.unico ? 1 : CFG.margemPac) / 10) * 10 };
}

/* ---------- calendário ----------
   O jogo anda de sessão em sessão. O mercado e as apostas abrem assim que sai o resultado de uma sessão e fecham no
   começo da próxima: na hora marcada para ela (ini, no painel de resultados) ou, na primeira da etapa, na data e hora
   do calendário (sem hora, à meia-noite). Horários em Brasília.
   Sem horário marcado o mercado fica aberto, e a proteção vem depois: o resultado só vale com a hora em que a sessão
   começou, e tudo o que foi feito depois dela é desfeito (ver fecharRodadas e o servidor).
   ov = ajustes da organização: { 'r1': 'fechado' | 'cancelada', 'r1:quali': 'fechado' (só as apostas) }
   closes = guardado pelo servidor: { 'r1:quali': hora em que fechou, '=r1:quali': 1 se o resultado já vale, '!r1': cancelada } */
function inicio(e) {
  const d = String(e.data || '').split('-').map(Number); if (!d[2]) return 0;
  const h = /^\d{1,2}:\d{2}$/.test(e.hora || '') ? e.hora.split(':').map(Number) : [0, 0];
  return Date.UTC(d[0], d[1] - 1, d[2], h[0] + 3, h[1]);
}
const comeco = (e, ss) => (e.ini && e.ini[ss]) || (ss === e.ss[0] ? inicio(e) : 0);
const temRes = (D, ev, ss) => ((D.res[ev] || {})[ss] || []).length > 0;
// todas as sessões em ordem; passou = já tem resultado, foi pulada (uma mais à frente tem resultado) ou a etapa foi cancelada
function sessoes(D, ov) {
  const l = D.eventos.flatMap(e => e.ss.map(ss => ({ e, ss, k: e.k + ':' + ss, res: temRes(D, e.k, ss) })));
  for (let i = l.length - 1, f = false; i >= 0; i--) { f = f || l[i].res; l[i].passou = f || (ov || {})[l[i].e.k] === 'cancelada'; }
  return l;
}
/* a próxima sessão e se o mercado está aberto. fecha = quando fecha (0 = sem horário marcado);
   falta = sessão com resultado mas sem a hora em que começou: o jogo espera a organização preencher */
function rodada(D, agora, ov, closes) {
  const l = sessoes(D, ov), c = closes || {}, falta = l.find(x => x.res && !c['=' + x.k]), x = l.find(y => !y.passou);
  if (!x) return { ev: null, aberto: false };
  const i = comeco(x.e, x.ss), aberto = !falta && !c['=' + x.k] && (ov || {})[x.e.k] !== 'fechado' && !(i && agora >= i);
  return { ev: x.e, ss: x.ss, aberto, fecha: i, falta: falta ? { ev: falta.e, ss: falta.ss } : null };
}
/* marca a hora em que cada sessão fechou e quais resultados já valem. Devolve { mudou, volta }:
   volta = uma sessão começou nessa hora com o mercado ainda aberto, então quem guarda as contas precisa trazê-las de
   volta ao que eram antes dela. Só acontece na chegada do resultado, uma vez por sessão. */
function fecharRodadas(D, closes, agora, ov) {
  const l = sessoes(D, ov), antes = JSON.stringify(closes); let volta = 0, frente = false;
  D.eventos.forEach(e => { const x = '!' + e.k; if ((ov || {})[e.k] !== 'cancelada') delete closes[x]; else if (!closes[x]) closes[x] = agora; });
  for (let i = l.length - 1; i >= 0; i--) {
    const x = l[i], vale = '=' + x.k;
    if (closes[vale]) { frente = true; continue; }
    if (!x.res) continue;
    // chegou depois de uma sessão mais à frente já ter valido: não conta no jogo (1 = antes de qualquer conta existir)
    if (frente) { closes[x.k] = 1; closes[vale] = 1; continue; }
    const c = comeco(x.e, x.ss), t = c && c <= agora ? c : closes[x.k]; if (!t) continue;
    if (t < (closes[x.k] || agora)) volta = volta ? Math.min(volta, t) : t;
    closes[x.k] = t; closes[vale] = 1;
  }
  const R = rodada(D, agora, ov, closes);
  l.forEach(x => {
    if (closes['=' + x.k]) return;
    if (!R.falta && R.ev === x.e && R.ss === x.ss && !R.aberto) { if (!closes[x.k]) closes[x.k] = R.fecha && R.fecha <= agora ? R.fecha : agora; }
    else if (!x.res) delete closes[x.k]; // adiada: reabre
  });
  return { mudou: JSON.stringify(closes) !== antes, volta };
}
function podeApostar(D, ev, ss, agora, ov, closes) {
  const e = D.eventos.find(x => x.k === ev); if (!e || !e.ss.includes(ss)) return false;
  const R = rodada(D, agora, ov, closes); if (!R.aberto || R.ev.k !== ev || e.ss.indexOf(ss) < e.ss.indexOf(R.ss)) return false;
  const i = comeco(e, ss); return !(i && agora >= i) && (ov || {})[ev + ':' + ss] !== 'fechado';
}

/* ---------- cotações ----------
   Cada piloto anda como o rating de mercado, com uma dose de sorte. A chance de cada posição é calculada
   contra os titulares do grid, sem sorteio, então o servidor e o site chegam sempre ao mesmo número. */
const erf = x => { const s = x < 0 ? -1 : 1; x = Math.abs(x); const t = 1 / (1 + .3275911 * x); return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x)); };
const phi = z => .5 * (1 + erf(z / Math.SQRT2));
function chances(M, ss, id) {
  const eu = M.p[id]; if (!eu) return null;
  const sg = SIGMA[tipoS(ss)], ok = 1 - (CFG.aband[tipoS(ss)] || 0), out = Array(10).fill(0); let tw = 0;
  const riv = Object.values(M.p).filter(a => a.id !== id && a.papel !== 'R').map(a => a.rat);
  for (let z = -3; z <= 3.001; z += .25) {
    const w = Math.exp(-z * z / 2), x = eu.rat + z * sg; tw += w;
    let dp = [1, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    riv.forEach(r => { const p = ok * phi((r - x) / sg); for (let i = 9; i >= 0; i--) dp[i] = dp[i] * (1 - p) + (i ? dp[i - 1] * p : 0); });
    dp.forEach((v, i) => out[i] += w * v);
  }
  return out.map(v => v / tw * ok);
}
const TIPO_AP = { v: 'Vence a sessão', t3: 'Termina no top 3', t5: 'Termina no top 5', t10: 'Termina no top 10', pos: 'Posição exata' };
function cota(ch, tipo, pos) {
  if (!ch) return null;
  const n = { v: 1, t3: 3, t5: 5, t10: 10 }[tipo];
  const p = tipo === 'pos' ? ch[pos - 1] : ch.slice(0, n).reduce((a, b) => a + b, 0);
  if (!(p >= 0)) return null;
  return Math.round(lim(CFG.margem / Math.max(p, 1e-6), 1.05, 60) * 100) / 100;
}
const risco = o => o < 1.6 ? ['Baixo', 1] : o < 3 ? ['Médio', 2] : o < 8 ? ['Alto', 3] : ['Altíssimo', 4];
function resultadoAposta(D, a) {
  const rows = ((D.res[a.ev] || {})[a.ss] || []).filter(x => x.d); if (!rows.length) return null;
  const i = rows.findIndex(x => x.d === a.d); if (i < 0) return 'd'; // não correu: devolve
  if (rows[i].x) return 'p';
  const n = { v: 1, t3: 3, t5: 5, t10: 10 }[a.t];
  return (a.t === 'pos' ? i + 1 === a.pos : i < n) ? 'g' : 'p';
}

/* ---------- jogador ---------- */
const novo = (id, nick, agora) => ({ id, nick, criado: agora, saldo: CFG.inicial, time: { p: [], e: [], m: [], c: [] }, col: [], pc: { d: 0, n: 0 }, un: {}, x2: null, rod: {}, ap: [], ext: [{ em: agora, v: CFG.inicial, m: 'Cristais de boas-vindas' }] });
const cartas = U => TIPOS.flatMap(t => U.time[t].map(c => ({ ...c, t })));
const valorTime = (U, M) => cartas(U).reduce((s, c) => s + (M[c.t][c.id] ? M[c.t][c.id].preco : c.pago), 0);
const valorCol = (U, M) => U.col.reduce((s, c) => s + (M[c.t][c.id] ? M[c.t][c.id].preco : c.pago), 0);
const emJogo = U => U.ap.filter(a => a.r == null).reduce((s, a) => s + a.v, 0);
const patrimonio = (U, M) => U.saldo + valorTime(U, M) + valorCol(U, M) + emJogo(U);
// o time só corre com motor e equipe; piloto e chefe podem faltar
const podeCorrer = U => U.time.m.length > 0 && U.time.e.length > 0;
const faltaCorrer = U => [!U.time.m.length && 'motor', !U.time.e.length && 'equipe'].filter(Boolean).join(' e ');
const podePresente = U => U.criado <= PRESENTE.ate || U.criado <= (new Map(Object.entries(PRESENTE.mais)).get(chaveNick(U.nick)) || 0);
const temPresente = U => podePresente(U) && !(U.pres && U.pres[PRESENTE.k]);
const completo = U => TIPOS.every(t => U.time[t].length === VAGAS[t]);
const extrato = (U, em, v, m) => { if (!v) return; const j = /^Pontos/.test(m) && U.ext.find(x => x.m === m); if (j) { j.v += v; j.em = em; return; } U.ext.unshift({ em, v, m }); while (U.ext.length > 100) U.extv = (U.extv || 0) + U.ext.pop().v; };
// todo cristal que entra ou sai passa pelo extrato, então o saldo é sempre a soma dele (extv = linhas antigas que saíram da lista).
// Diferente de zero é erro nosso: o servidor não grava uma ação que mude este número
const diferenca = U => U.saldo - (U.extv || 0) - U.ext.reduce((s, x) => s + x.v, 0);
const copias = (U, t, id) => U.col.filter(c => c.t === t && c.id === id).length + (U.time[t].some(c => c.id === id) ? 1 : 0);
// cobra um valor; se o saldo não der, vende as cartas guardadas mais baratas até cobrir (o time escalado fica)
function cobra(U, M, v, agora, m) {
  while (U.saldo < v && U.col.length) { const c = U.col.reduce((a, b) => M[b.t][b.id].preco < M[a.t][a.id].preco ? b : a), a = M[c.t][c.id]; U.col.splice(U.col.indexOf(c), 1); U.saldo += a.preco; extrato(U, agora, a.preco, `Vendida pela liga: ${a.nome}`); }
  const x = Math.min(Math.max(0, U.saldo), v); U.saldo -= x; extrato(U, agora, -x, m); return x;
}
// tira do saldo algo que já tinha sido pago e foi corrigido: se faltar, vende cartas (guardadas primeiro, depois as do time)
function corrige(U, M, v, agora) {
  U.saldo -= v; const barata = l => l.reduce((a, b) => M[b.t][b.id].preco < M[a.t][a.id].preco ? b : a);
  while (U.saldo < 0) {
    const tm = cartas(U); if (!U.col.length && !tm.length) break;
    const c = barata(U.col.length ? U.col : tm), a = M[c.t][c.id];
    if (U.col.length) U.col.splice(U.col.indexOf(c), 1); else { U.time[c.t] = U.time[c.t].filter(y => y.id !== c.id); if (U.x2 === c.t + c.id) U.x2 = null; }
    U.saldo += a.preco; extrato(U, agora, a.preco, `Vendida para cobrir uma correção: ${a.nome}`);
  }
}
// já teve time escalado em alguma rodada que fechou
const jogou = U => Object.values(U.rod).some(R => Object.values(R.s).some(x => x.c.length));
// pontos de uma etapa. Cada sessão conta com o time que estava escalado quando ela começou (R.s)
const pontosRodada = (R, evk, M) => {
  const out = { total: 0, ss: {}, c: {} };
  Object.keys(R.s).forEach(ss => {
    const P = M.pts[evk + ':' + ss], T = R.s[ss]; if (!P) return; let v = 0;
    T.c.forEach(([t, id]) => { const p = P[t][id]; if (p == null) return; const x = T.x === t + id ? p * 2 : p; v += x; out.c[t + id] = r1((out.c[t + id] || 0) + x); });
    out.ss[ss] = r1(v); out.total += v;
  });
  out.total = r1(out.total); return out;
};
/* Põe o jogador em dia: guarda o time das rodadas que fecharam, paga pontos e apostas, cobra a taxa de luxo e aplica
   o piso e o teto. Pode rodar quantas vezes quiser; se um resultado for corrigido, a diferença entra ou sai do saldo. */
function atualiza(U, D, M, closes, agora) {
  const antes = JSON.stringify(U);
  // carta que saiu do jogo (piloto sem vaga, por exemplo): devolve o que foi pago
  TIPOS.forEach(t => U.time[t] = U.time[t].filter(c => { if (M[t][c.id]) return true; U.saldo += c.pago; extrato(U, agora, c.pago, 'Carta fora do mercado: valor devolvido'); if (U.x2 === t + c.id) U.x2 = null; return false; }));
  U.col = U.col.filter(c => { if (M[c.t][c.id]) return true; U.saldo += c.pago; extrato(U, agora, c.pago, 'Carta fora do mercado: valor devolvido'); return false; });
  const vale = k => !!closes['=' + k], ult = D.eventos.reduce((m, e, i) => e.ss.some(ss => vale(e.k + ':' + ss)) ? i : m, -1);
  // sessão que não vai mais acontecer: uma mais à frente já valeu
  const pulada = (e, ss) => { const i = D.eventos.indexOf(e); return !temRes(D, e.k, ss) && !vale(e.k + ':' + ss) && (i < ult || (i === ult && e.ss.slice(e.ss.indexOf(ss) + 1).some(s => vale(e.k + ':' + s)))); };
  D.eventos.forEach((e, i) => {
    e.ss.forEach(ss => {
      const t = closes[e.k + ':' + ss], R = U.rod[e.k];
      if (!t) { if (R) delete R.s[ss]; return; }
      if (U.criado > t || (R && R.s[ss])) return;
      // sem motor ou sem equipe o carro não anda: a sessão fica sem time e não pontua
      const corre = podeCorrer(U), cs = cartas(U); (U.rod[e.k] = R || { s: {}, g: 0, pt: 0 }).s[ss] = corre ? { c: cs.map(c => [c.t, c.id]), x: U.x2 } : { c: [], x: null };
      if (!corre && cs.length) U.ext.unshift({ em: agora, v: 0, m: `Seu time não correu em ${e.nome}: faltou ${faltaCorrer(U)}` });
    });
    const R = U.rod[e.k]; if (!R) return;
    if (!Object.keys(R.s).length && !R.g && R.lx == null) { delete U.rod[e.k]; return; }
    const V = { s: Object.fromEntries(Object.entries(R.s).filter(([ss]) => vale(e.k + ':' + ss))) };
    const P = pontosRodada(V, e.k, M), g = lim(Math.round(P.total * CFG.porPonto), CFG.ganhoMin, CFG.ganhoMax), d = g - R.g;
    R.pt = P.total; if (d) { if (d < 0 && R.lx != null) corrige(U, M, -d, agora); else U.saldo += d; R.g = g; extrato(U, agora, d, `Pontos do time · ${e.nome}`); }
    if (R.lx == null && (i < ult || vale(e.k + ':' + e.ss[e.ss.length - 1]))) {
      const x = patrimonio(U, M) - CFG.luxo; R.lx = x > 0 ? cobra(U, M, Math.round(x * CFG.luxoTaxa), agora, 'Taxa de luxo') : 0;
    }
  });
  U.ap.forEach(a => {
    if (a.fim) return; // devolvida de vez: a sessão foi pulada
    const e = D.eventos.find(x => x.k === a.ev), i = e && inicio(e);
    let r = vale(a.ev + ':' + a.ss) ? resultadoAposta(D, a) : null;
    if (r == null && closes['!' + a.ev]) r = 'd';
    if (r == null && (!e || pulada(e, a.ss) || (i && agora > i + 14 * 864e5 && !temRes(D, a.ev, a.ss)))) { r = 'd'; a.fim = 1; }
    const pg = r === 'g' ? a.ret : r === 'd' ? a.v : 0, d = pg - (a.pg || 0);
    if (r !== a.r || d) { a.r = r; a.pg = pg; if (d < 0) corrige(U, M, -d, agora); else U.saldo += d; extrato(U, agora, d, d < 0 ? 'Aposta corrigida' : (r === 'd' ? 'Aposta devolvida' : 'Aposta ganha') + (M.p[a.d] ? `: ${M.p[a.d].nome}` : '')); }
  });
  if (U.ap.length > 120) { const ab = U.ap.filter(a => a.r == null), fe = U.ap.filter(a => a.r != null); U.ap = [...ab, ...fe].slice(0, 120); }
  if (U.saldo < 0) { const v = -U.saldo; U.saldo = 0; extrato(U, agora, v, 'Correção maior que o saldo: o resto não foi cobrado'); }
  const p = patrimonio(U, M);
  // a ajuda vem no máximo uma vez por etapa, para ninguém arriscar tudo sem parar e ser coberto sempre
  const rd = D.eventos.filter(e => e.ss.some(ss => closes[e.k + ':' + ss])).length;
  if (p < M.piso) { if (U.aj === rd) return JSON.stringify(U) !== antes; U.aj = rd; U.saldo += M.piso - p; extrato(U, agora, M.piso - p, 'Ajuda da liga (patrimônio mínimo)'); }
  else if (p > CFG.teto) cobra(U, M, p - CFG.teto, agora, 'Passou do patrimônio máximo');
  return JSON.stringify(U) !== antes;
}

/* ---------- ações: devolvem uma mensagem de erro, ou nada se deu certo ---------- */
const CHEIA = `Sua coleção está cheia (${CFG.colecaoMax} cartas). Venda alguma antes.`;
const FECHADO = 'O mercado está fechado agora.';
// contas novas não abrem pacote atrás de sorte: quem quer uma conta boa precisa jogar
const PRIMEIRA = 'Este pacotinho libera depois da sua primeira etapa com time escalado.';
// a página manda o preço que estava na tela. Se não for o de agora, nada é cobrado nem pago
const VELHA = 'Sua página está desatualizada. Recarregue a página e tente de novo. Nada foi cobrado.';
const mudou = (nome, de, para) => `O preço mudou: ${nome} foi de C$ ${de.toLocaleString('pt-BR')} para C$ ${para.toLocaleString('pt-BR')}. Nada foi feito. Confira e tente de novo.`;
const ACOES = {
  comprar(U, X, { t, id, preco, tem }) {
    if (!TIPOS.includes(t)) return 'Carta inválida.';
    if (!X.R.aberto) return FECHADO;
    const a = Object.prototype.hasOwnProperty.call(X.M[t], id) && X.M[t][id]; if (!a) return 'Essa carta não está no mercado.';
    const cabe = U.time[t].length < VAGAS[t] && !U.time[t].some(c => c.id === id);
    if (!cabe && U.col.length >= CFG.colecaoMax) return CHEIA;
    if (typeof preco !== 'number' || typeof tem !== 'number') return VELHA;
    if (preco !== a.preco) return mudou(a.nome, preco, a.preco);
    // tem = quantas cópias a tela mostrava: pega compra repetida sem querer, por exemplo em duas abas
    if (tem !== copias(U, t, id)) return `Sua tela estava desatualizada: você tem ${copias(U, t, id)} de ${a.nome}. Nada foi cobrado.`;
    if (U.saldo < a.preco) return `${a.nome} custa C$ ${a.preco.toLocaleString('pt-BR')} e você tem C$ ${U.saldo.toLocaleString('pt-BR')}. Nada foi cobrado.`;
    U.saldo -= a.preco; if (cabe) U.time[t].push({ id, pago: a.preco }); else U.col.push({ t, id, pago: a.preco }); X.saiu = { cartas: [{ t, id, time: cabe }] }; extrato(U, X.agora, -a.preco, `Comprou ${a.nome} (${cabe ? 'entrou no time' : 'foi para a coleção'})`);
  },
  // vende uma cópia: primeiro a que está guardada, depois a do time (time = vender a que está escalada)
  vender(U, X, { t, id, time, preco }) {
    if (!TIPOS.includes(t)) return 'Carta inválida.';
    if (!X.R.aberto) return FECHADO;
    const g = !time && U.col.find(y => y.t === t && y.id === id), c = g || U.time[t].find(y => y.id === id); if (!c) return 'Você não tem essa carta.';
    const a = X.M[t][id], v = a.preco; if (typeof preco !== 'number') return VELHA; if (preco !== v) return mudou(a.nome, preco, v);
    U.saldo += v;
    if (g) U.col.splice(U.col.indexOf(g), 1); else { U.time[t] = U.time[t].filter(y => y !== c); if (U.x2 === t + id) U.x2 = null; }
    extrato(U, X.agora, v, `Vendeu ${a.nome}${v !== c.pago ? ` (${v > c.pago ? 'lucro' : 'prejuízo'} de ${Math.abs(v - c.pago)})` : ''}`);
  },
  // vende as repetidas e deixa uma cópia de cada carta (a do time conta como a cópia)
  repetidas(U, X, { preco }) {
    if (!X.R.aberto) return FECHADO; if (typeof preco !== 'number') return VELHA;
    const tem = new Set(cartas(U).map(c => c.t + c.id)); let n = 0, s = 0;
    const fica = U.col.filter(c => { const k = c.t + c.id; if (!tem.has(k)) { tem.add(k); return true; } n++; s += X.M[c.t][c.id].preco; return false; });
    if (!n) return 'Você não tem cartas repetidas.';
    if (preco !== s) return mudou('o total das repetidas', preco, s);
    U.col = fica; U.saldo += s; extrato(U, X.agora, s, `Vendeu ${n} ${n > 1 ? 'repetidas' : 'repetida'}`);
  },
  // tira do time e guarda na coleção
  guardar(U, X, { t, id }) {
    if (!TIPOS.includes(t)) return 'Carta inválida.';
    if (!X.R.aberto) return FECHADO;
    const c = U.time[t].find(y => y.id === id); if (!c) return 'Essa carta não está no seu time.';
    if (U.col.length >= CFG.colecaoMax) return CHEIA;
    U.time[t] = U.time[t].filter(y => y !== c); U.col.push({ t, id, pago: c.pago }); if (U.x2 === t + id) U.x2 = null;
  },
  // põe no time uma carta da coleção; com a vaga cheia, troca pela carta "sai"
  escalar(U, X, { t, id, sai }) {
    if (!TIPOS.includes(t)) return 'Carta inválida.';
    if (!X.R.aberto) return FECHADO;
    const c = U.col.find(y => y.t === t && y.id === id); if (!c) return 'Essa carta não está na sua coleção.';
    if (U.time[t].some(y => y.id === id)) return 'Essa carta já está no seu time.';
    if (U.time[t].length >= VAGAS[t]) {
      const v = VAGAS[t] === 1 ? U.time[t][0] : U.time[t].find(y => y.id === sai); if (!v) return 'Escolha qual piloto sai do time.';
      U.time[t] = U.time[t].filter(y => y !== v); U.col.push({ t, id: v.id, pago: v.pago }); if (U.x2 === t + v.id) U.x2 = null;
    }
    U.col.splice(U.col.indexOf(c), 1); U.time[t].push({ id, pago: c.pago });
  },
  // abre um pacotinho. Carta com vaga livre no time já entra nele; as outras vão para a coleção.
  // Funciona também com o mercado fechado, mas aí tudo vai para a coleção
  pacote(U, X, { p, preco }) {
    if (typeof p !== 'string' || !Object.prototype.hasOwnProperty.call(PACOTES, p)) return 'Pacote inválido.';
    const P = pacote(X.M, p); if (P.cs.some(c => !c.g.length)) return 'Esse pacote está vazio agora.';
    if (!P.unico && !jogou(U)) return PRIMEIRA;
    if (P.unico && U.un[p]) return 'Esse pacote só pode ser aberto uma vez.';
    if (U.col.length + P.qt > CFG.colecaoMax) return CHEIA;
    const dia = Math.floor((X.agora - 3 * 36e5) / 864e5), n = U.pc.d === dia ? U.pc.n : 0; if (n >= CFG.pacotesDia) return `O limite é ${CFG.pacotesDia} pacotinhos por dia. Volte amanhã.`;
    if (typeof preco !== 'number') return VELHA; if (preco !== P.preco) return mudou(`o pacote ${P.nome}`, preco, P.preco);
    if (U.saldo < P.preco) return `O pacote custa C$ ${P.preco.toLocaleString('pt-BR')} e você tem C$ ${U.saldo.toLocaleString('pt-BR')}. Nada foi cobrado.`;
    const saiu = [], sorte = !P.unico && X.sorte() < SORTE.chance;
    P.cs.forEach(c => { for (let i = 0; i < c.n; i++) {
      let z = X.sorte(), g = c.g[c.g.length - 1]; for (const x of c.g) { const p = sorte ? x.ps : x.p; if (z < p) { g = x; break; } z -= p; }
      const novas = P.unico ? g.l.filter(a => !saiu.includes(a)) : g.l, l = novas.length ? novas : g.l;
      saiu.push(l[Math.min(l.length - 1, Math.floor(X.sorte() * l.length))]);
    } });
    U.saldo -= P.preco; U.pc = { d: dia, n: n + 1 }; if (P.unico) U.un[p] = 1;
    X.saiu = { pacote: p, preco: P.preco, sorte: sorte ? 1 : 0, cartas: saiu.map(a => {
      const t = a.tipo, time = X.R.aberto && U.time[t].length < VAGAS[t] && !U.time[t].some(c => c.id === a.id);
      if (time) U.time[t].push({ id: a.id, pago: a.preco }); else U.col.push({ t, id: a.id, pago: a.preco });
      return { t, id: a.id, time };
    }) };
    extrato(U, X.agora, -P.preco, `Pacote ${P.nome}${sorte ? ' da sorte' : ''}: ${saiu.map(a => a.nome).join(', ')}`);
  },
  // vale com o mercado aberto ou fechado. A marca fica na conta: se a ação for desfeita, o presente volta junto
  presente(U, X, { k }) {
    if (k !== PRESENTE.k) return VELHA;
    if (!podePresente(U)) return `${PRESENTE.nome}: só para contas criadas antes do anúncio.`;
    if (!temPresente(U)) return 'Você já resgatou este presente.';
    U.pres = { ...U.pres, [k]: X.agora }; U.saldo += PRESENTE.v; extrato(U, X.agora, PRESENTE.v, PRESENTE.nome);
  },
  // equipe favorita no grid: só enfeite, aparece ao lado do nick. Vazio tira
  favorita(U, X, { id }) {
    if (id && !Object.prototype.hasOwnProperty.call(X.M.e, id)) return 'Equipe inválida.';
    if (id) U.fav = String(id); else delete U.fav;
  },
  x2(U, X, { t, id }) {
    if (!X.R.aberto) return FECHADO;
    if (!TIPOS.includes(t) || !U.time[t].some(c => c.id === id)) return 'Escolha uma carta do seu time.';
    U.x2 = U.x2 === t + id ? null : t + id;
  },
  apostar(U, X, { ev, ss, d, t, pos, v, odd }) {
    if (typeof ev !== 'string' || typeof ss !== 'string' || !Object.prototype.hasOwnProperty.call(TIPO_AP, t)) return 'Aposta inválida.';
    if (!podeApostar(X.D, ev, ss, X.agora, X.ov, X.closes)) return 'As apostas dessa sessão estão fechadas.';
    pos = t === 'pos' ? Number(pos) : 0; if (t === 'pos' && !(Number.isInteger(pos) && pos >= 1 && pos <= 10)) return 'Escolha uma posição de 1 a 10.';
    v = Number(v); if (!Number.isInteger(v) || v < CFG.apostaMin || v > CFG.apostaMax) return `Aposte de ${CFG.apostaMin} a ${CFG.apostaMax} cristais.`;
    if (U.saldo < v) return 'Saldo insuficiente.';
    const ab = U.ap.filter(a => a.r == null);
    if (ab.filter(a => a.ev === ev && a.ss === ss).reduce((s, a) => s + a.v, 0) + v > CFG.abertasMax) return `O limite é ${CFG.abertasMax} cristais por sessão.`;
    if (ab.length >= 40) return 'Você já tem 40 apostas em aberto.';
    if (typeof d !== 'string' || !Object.prototype.hasOwnProperty.call(X.M.p, d)) return 'Piloto inválido.';
    if (ab.some(a => a.ev === ev && a.ss === ss && a.d === d && a.t === t && a.pos === pos)) return 'Você já fez essa aposta.';
    const o = cota(chances(X.M, ss, d), t, pos); if (!o) return 'Cotação indisponível.';
    if (typeof odd !== 'number') return VELHA; if (Math.abs(odd - o) > .001) return 'A cotação mudou. Confira e aposte de novo.';
    U.saldo -= v; U.ap.unshift({ id: X.agora.toString(36) + Math.floor(Math.random() * 1e6).toString(36), ev, ss, d, t, pos, v, o, ret: Math.min(CFG.retornoMax, Math.floor(v * o)), em: X.agora, r: null, pg: 0 });
    extrato(U, X.agora, -v, `Aposta: ${X.M.p[d].nome}`);
  },
  cancelar(U, X, { id }) {
    const a = U.ap.find(y => y.id === id); if (!a || a.r != null) return 'Aposta não encontrada.';
    if (!podeApostar(X.D, a.ev, a.ss, X.agora, X.ov, X.closes)) return 'Essa sessão já fechou.';
    U.ap = U.ap.filter(y => y !== a); U.saldo += a.v; extrato(U, X.agora, a.v, 'Aposta cancelada');
  }
};
const NICK = /^[\p{Script=Latin}\d][\p{Script=Latin}\d _.\-]{1,14}[\p{Script=Latin}\d]$/u;
// nicks que parecem iguais contam como o mesmo: acento, maiúscula, separador, 0/o e 1/l/i não diferenciam
const chaveNick = n => String(n).normalize('NFKD').replace(/[\u0300-\u036f _.\-]/g, '').toLowerCase().replace(/0/g, 'o').replace(/[1l|]/g, 'i');
const OBVIAS = ['12345678', '123456789', '1234567890', 'password', 'senha123', 'senha1234', 'qwertyui', 'qwerty123', 'abcd1234', 'abc12345', '11111111', '00000000', 'roblox123', 'iloveyou', 'brasil123', 'flamengo', 'corinthians'];
function senhaRuim(s, nick) {
  s = String(s || ''); const l = s.toLowerCase();
  if (s.length < 8 || s.length > 72) return 'A senha precisa ter de 8 a 72 caracteres.';
  if (OBVIAS.includes(l) || /^(.)\1+$/.test(s)) return 'Essa senha é muito fácil de adivinhar. Escolha outra.';
  if (nick && chaveNick(nick).length > 2 && chaveNick(l).includes(chaveNick(nick))) return 'A senha não pode conter o seu nick.';
  return '';
}
const nickOk = n => typeof n === 'string' && NICK.test(n) && !/ {2}/.test(n);

/* linha do ranking. tm e x = o time montado agora e a carta 2X, à vista de todos; rod = o time da última sessão de cada etapa */
function linhaRanking(U, D, M) {
  const cs = cartas(U).map(c => M[c.t][c.id]).filter(Boolean), rod = {};
  D.eventos.forEach(e => { const R = U.rod[e.k], ss = R && e.ss.filter(x => M.pts[e.k + ':' + x] && R.s[x] && R.s[x].c.length).pop(); if (ss) rod[e.k] = { pt: R.pt, ...R.s[ss], g: R.g }; });
  return { n: U.nick, fav: M.e[U.fav] ? U.fav : undefined, pat: patrimonio(U, M), ovr: completo(U) ? r1(media(cs.map(a => a.rat))) : null, tm: cartas(U).filter(c => M[c.t][c.id]).map(c => [c.t, c.id]), x: U.x2, rod };
}

G.FRBRegras = { CFG, PRESENTE, temPresente, VAGAS, TIPOS, NOME_TIPO, FAIXA, TIPO_AP, preco, mercado, pontosSessao, pontosRodada, inicio, comeco, sessoes, rodada, fecharRodadas, podeApostar, temRes, chances, cota, risco, novo, diferenca, copias, atualiza, cartas, valorTime, valorCol, emJogo, jogou, RARIDADES, SORTE, raridade, PACOTES, pacote, chaveNick, senhaRuim, patrimonio, completo, podeCorrer, faltaCorrer, ACOES, nickOk, linhaRanking };
})(typeof globalThis !== 'undefined' ? globalThis : this);
