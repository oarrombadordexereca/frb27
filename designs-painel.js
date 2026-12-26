/* ============================================================
   DESIGNS DA FRB: aba do painel
   O admin escolhe a etapa, confere de quem é cada design e aprova. Só o aprovado é desenhado.
   As aprovações ficam neste navegador (localStorage), com as cores escolhidas por design; nada disso vai para o banco do site.
   ============================================================ */
(() => {
const X = window.FRB_DESIGNS, CH = 'frb-designs', SITE = () => window.FRB_SITE;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let D = {}; try { D = JSON.parse(localStorage.getItem(CH) || '{}') || {}; } catch (e) { D = {}; }
const FOTO = {};  // fotos enviadas só para o design: ficam na memória até fechar a página
const grava = () => { try { localStorage.setItem(CH, JSON.stringify(D)); } catch (e) { /* sem espaço: segue valendo até fechar a página */ } };
const slug = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const CAT_PT = { sess: 'Resultados da sessão', camp: 'Campeonato', pil: 'Pilotos', news: 'Notícias e eventos' };

X.painel = box => {
  let S, evs, cat = D._cat && CAT_PT[D._cat] ? D._cat : 'sess', ev = '', L = [], abre = null, vez = 0, fila = Promise.resolve();
  const est = id => { const e = D[ev] = D[ev] || {}; return e[id] = e[id] || {}; };
  const e0 = () => S.events.find(e => e.key === ev);
  const temRes = e => Object.values((S.R[e.key] || {}).sessions || {}).some(r => r && r.length);
  const nomeEv = e => (e.kind === 'test' ? 'Teste ' + String(e.round).replace(/\D/g, '') : 'R' + e.round) + ' · ' + e.country + (temRes(e) ? '' : ' (sem resultado)');

  /* Monta a lista: candidatos de cada modelo e a sugestão. A sugestão foge de quem já foi escolhido em outro design da etapa. */
  function monta(){
    S = X.prepara(SITE().designs); evs = S.events;
    if (!evs.some(e => e.key === ev)) { const c = evs.filter(temRes); ev = evs.some(e => e.key === D._ev) ? D._ev : (c[c.length - 1] || evs[0] || {}).key; }
    const uso = {}, e = e0(), soma = c => { if (c.ids.length === 1) uso[c.ids[0]] = (uso[c.ids[0]] || 0) + 1; };  // pódios e tabelas não contam
    L = X.modelos.map(m => { let cs = []; try { cs = m.cands(S, e); } catch (x) { console.error('Design', m.id, x); } const s = est(m.id); if (!m.vars.some(v => v[0] === s.r)) s.r = ''; cs.forEach(c => { c.var = s.r; }); return { m, cs, s }; });  // s.r = versão escolhida
    L.forEach(o => { o.c = o.s.k ? o.cs.find(c => c.k === o.s.k) || null : null; if (o.s.ok && !o.c) { o.s.ok = 0; o.mudou = 1; } if (o.c && !o.s.nao) soma(o.c); });
    [...L].sort((a, b) => Math.min(a.cs.length, 2) - Math.min(b.cs.length, 2)).forEach(o => { if (o.c || !o.cs.length) return; const t = o.cs.slice(0, 6), n = c => c.ids.length === 1 ? uso[c.ids[0]] || 0 : 0; o.c = t.reduce((a, b) => n(b) < n(a) ? b : a); if (!o.s.nao) soma(o.c); });
  }
  const outros = (o, c) => c.ids.length !== 1 ? [] : L.filter(x => x !== o && x.s.ok && x.c && x.c.ids.length === 1 && x.c.ids[0] === c.ids[0]).map(x => x.m.n);
  const campos = o => o.m.campos(o.c, S);
  const chFoto = (o, k) => [ev, o.m.id, o.c.k, k].join('|');
  const val = o => { const v = {}, g = (o.s.v || {})[o.c.k] || {}; campos(o).forEach(f => { v[f.k] = f.t === 'img' ? FOTO[chFoto(o, f.k)] || '' : g[f.k] ?? f.v; }); return v; };
  const chAdj = o => o.c.k + (o.s.r ? '~' + o.s.r : '');  // cada versão tem o seu enquadramento
  const adj = o => (o.s.a || {})[chAdj(o)] || {};
  // cores e tamanhos escolhidos: valem para este design e esta versão em todas as etapas. { f: fundo, l: { '*' ou equipe: { c, z } } }
  const chP = o => o.m.id + (o.s.r ? '~' + o.s.r : ''), pers = o => (D._p || {})[chP(o)] || {};
  const mudaP = (o, f) => { const t = D._p = D._p || {}, p = t[chP(o)] = t[chP(o)] || {}; f(p); Object.keys(p.l || {}).forEach(k => { if (!Object.keys(p.l[k]).length) delete p.l[k]; }); if (p.l && !Object.keys(p.l).length) delete p.l; if (!Object.keys(p).length) delete t[chP(o)]; };
  const falta = o => { const v = val(o); return campos(o).filter(f => f.req && !String(v[f.k] ?? '').trim()); };
  // páginas que já dá para gerar (sem as porcentagens, a votação só tem a capa)
  const pags = o => { const t = [...Array(o.m.pags(o.c)).keys()]; return falta(o).length ? t.filter(p => (o.m.semReq || []).includes(p)) : t; };
  const nomePag = (o, p) => (o.m.nomes || [])[p] || (o.m.pags(o.c) > 1 ? String(p + 1) : '');
  const arquivo = (o, p) => ['frb', ev, slug(o.m.n), o.c.ids.length === 1 ? slug(o.c.rot) : slug(o.c.k), slug(o.s.r), slug(nomePag(o, p))].filter(Boolean).join('-') + '.png';
  const pinta = (o, p, esc2) => X.desenha(o.m, S, o.c, val(o), adj(o), p, esc2, { mede: 1, ...pers(o) });

  function tudo(){
    monta(); vez++;
    box.innerHTML = `<h3>Designs</h3><p class="d">O site preenche cada design com os resultados da etapa. Confira de quem é, aprove, e só então ele é feito. Nada aqui aparece para os visitantes.</p>
      <div class="row"><label class="fld">Etapa<select id="dgEv" data-cat="1">${evs.map(e => `<option value="${esc(e.key)}"${e.key === ev ? ' selected' : ''}>${esc(nomeEv(e))}</option>`).join('')}</select></label></div>
      <div class="tabs dg-cats" role="group" aria-label="Categorias">${X.categorias.map(([k]) => `<button type="button" data-cat="${k}">${esc(CAT_PT[k])} <small></small></button>`).join('')}</div>
      <div class="dg-lista" id="dgL"></div>
      <div class="acts dg-fim"><button type="button" class="btn w" id="dgZip">Baixar aprovados (ZIP)</button><span class="msg" id="dgMsg" role="status"></span></div>`;
    lista();
  }
  function topo(){
    box.querySelectorAll('.dg-cats button').forEach(b => { const l = L.filter(o => o.m.cat === b.dataset.cat), n = l.filter(o => o.s.ok).length; b.classList.toggle('on', b.dataset.cat === cat); b.setAttribute('aria-pressed', b.dataset.cat === cat); b.querySelector('small').textContent = n ? `${n} de ${l.length}` : l.length; });
    const n = L.filter(o => o.s.ok).length, z = box.querySelector('#dgZip'); if (!z.dataset.vai) { z.disabled = !n; z.textContent = n ? `Baixar os ${n} aprovados (ZIP)` : 'Nenhum design aprovado ainda'; if (n === 1) z.textContent = 'Baixar o aprovado (ZIP)'; }
  }
  function lista(){
    topo(); const el = box.querySelector('#dgL'), l = L.filter(o => o.m.cat === cat), ok = l.filter(o => o.cs.length), sem = l.filter(o => !o.cs.length);
    el.innerHTML = ok.map(cartao).join('') + (sem.length ? `<div class="dg-sem"><b>Ainda sem dados nesta etapa</b><ul>${sem.map(o => `<li><b>${esc(o.m.n)}</b> precisa de ${esc(o.m.falta)}.</li>`).join('')}</ul></div>` : '');
    ok.forEach(previa);
  }
  function aviso(o){ const f = falta(o), m = o.m; return `<p data-av class="${f.length ? 'dg-av' : 'dg-q'}">${esc(((f.length ? `${m.semReq ? 'Para as outras imagens, preencha' : 'Para gerar, preencha'}: ${f.map(x => x.l).join(', ')}. ` : '') + (m.avisa || '')).trim())}</p>`; }
  // ao digitar, muda só o aviso e o botão, sem refazer o cartão (o cursor continua no campo)
  function confere(o){ const w = el(o); if (!w) return; const f = falta(o); w.querySelector('[data-av]').outerHTML = aviso(o); w.querySelector('[data-x=png]').disabled = !pags(o).length; w.querySelectorAll('[data-f]').forEach(i => i.closest('.fld').classList.toggle('req', f.some(x => x.k === i.dataset.f))); }
  function cartao(o){
    const { m, s, c } = o, u = outros(o, c), st = s.ok ? 'ok' : s.nao ? 'nao' : '', f = s.ok ? falta(o) : [], aberto = abre === m.id && s.ok;
    const op = x => { const q = outros(o, x); return `<option value="${esc(x.k)}"${x === c ? ' selected' : ''}>${esc(x.rot)}${q.length ? ' (já em ' + esc(q.join(', ')) + ')' : ''}</option>`; };
    return `<article class="dg ${st}" data-id="${m.id}"><div class="dg-h"><div><h4>${esc(m.n)}</h4><p>${esc(m.d)}</p></div>${st ? `<span class="dg-st">${s.ok ? 'Aprovado' : 'Não fazer'}</span>` : ''}</div>
      ${o.mudou ? '<p class="dg-av">O resultado mudou e a escolha anterior não vale mais. Confira de novo.</p>' : ''}
      ${s.nao ? '' : `<label class="fld">${c.ids.length === 1 ? 'Sobre quem' : 'Conteúdo'}<select data-cat="1" data-x="k"${o.cs.length < 2 ? ' disabled' : ''}>${o.cs.map(op).join('')}</select></label><p class="dg-q">${esc(c.q || '')}</p>${u.length ? `<p class="dg-av">${esc(c.rot.split(' · ')[0])} já está em ${esc(u.join(', '))}.</p>` : ''}<label class="fld">Versão<select data-cat="1" data-x="r">${m.vars.map(([k, l]) => `<option value="${k}"${k === s.r ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`}
      ${s.ok ? `<div class="dg-pv" data-pv></div>${aviso(o)}` : ''}
      <div class="dg-b">${s.ok ? `<button type="button" class="btn w sm" data-x="png"${pags(o).length ? '' : ' disabled'}>Baixar PNG</button><button type="button" class="btn sm" data-x="aj" aria-expanded="${aberto}">${aberto ? 'Fechar ajustes' : f.length ? 'Preencher' : 'Ajustar'}</button><button type="button" class="dg-l" data-x="volta">Desfazer aprovação</button>` : s.nao ? '<button type="button" class="btn sm" data-x="volta">Voltar para a lista</button>' : '<button type="button" class="btn w sm" data-x="ok">Aprovar</button><button type="button" class="dg-l" data-x="nao">Não fazer</button>'}<span class="msg" role="status"></span></div>
      ${aberto ? ajustes(o) : ''}</article>`;
  }
  function ajustes(o){
    const v = val(o), a = adj(o), pil = [...S.people].sort((x, y) => x.name.localeCompare(y.name));
    const cp = f => { const b = `data-cat="1" data-f="${esc(f.k)}"`; if (f.t === 'driver') return `<select ${b}>${pil.map(d => `<option value="${esc(d.id)}"${d.id === v[f.k] ? ' selected' : ''}>${esc(d.name)} · ${esc(S.tname(S.team(d.team)))}</option>`).join('')}</select>`; if (f.t === 'sel') return `<select ${b}>${f.ops.map(([k, l]) => `<option value="${esc(k)}"${k === v[f.k] ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`; if (f.t === 'img') return `<input type="file" accept="image/*" ${b}>`; return `<input ${b} value="${esc(v[f.k])}"${f.t === 'num' ? ' inputmode="decimal"' : ''}${f.req ? ' placeholder="Preencher"' : ''}>`; };
    const fs = o.m.fotos(o.c, S), r = (i, k, l, mi, ma) => `<label class="fld">${l}<input type="range" data-cat="1" data-s="${i}" data-e="${k}" min="${mi}" max="${ma}" step="${k === 'z' ? .02 : 1}" value="${(a[i] || {})[k] ?? (k === 'z' ? 1 : 0)}"></label>`;
    return `<div class="dg-aj"><div class="dg-cp">${campos(o).map(f => `<label class="fld${f.req && !String(v[f.k] ?? '').trim() ? ' req' : ''}">${esc(f.l)}${cp(f)}</label>`).join('')}</div>${fs.map((n, i) => `<fieldset><legend>${esc(n)}</legend>${r(i, 'z', 'Tamanho', .6, 2)}${r(i, 'x', 'Para os lados', -50, 50)}${r(i, 'y', 'Para cima ou baixo', -50, 50)}</fieldset>`).join('')}<button type="button" class="dg-l" data-x="zera">Voltar textos e fotos ao original</button>${cores(o)}</div>`;
  }
  /* Cores: fundo e logos das equipes. O seletor de equipe mostra só as que aparecem no design (o desenho conta quais são) */
  function cores(o){
    const p = pers(o), eq = (o.eqs || []).map(id => S.team(id)), q = eq.length === 1 ? '*' : o.eq && eq.some(t => t.id === o.eq) ? o.eq : '*', l = (p.l || {})[q] || {}, t = eq.find(x => x.id === q);
    const cor = (k, nome, v, base) => `<div class="dg-cor"><label class="fld">${nome}<input type="color" data-cat="1" data-p="${k}" value="${esc(v || base)}"></label><button type="button" class="dg-l" data-x="pd" data-k="${k}"${v ? '' : ' disabled'}>Cor original</button></div>`;
    return `<fieldset data-cores><legend>Cores e logos</legend>${o.m.semFundo ? '' : cor('f', 'Cor do fundo', p.f, o.fundo || '#14131c')}${eq.length ? `${eq.length > 1 ? `<label class="fld">Logo de qual equipe<select data-cat="1" data-x="eq"><option value="*">Todas as equipes</option>${eq.map(x => `<option value="${esc(x.id)}"${x.id === q ? ' selected' : ''}>${esc(S.tname(x))}${(p.l || {})[x.id] ? ' (mudada)' : ''}</option>`).join('')}</select></label>` : ''}${cor('c', 'Cor do logo', l.c, '#ffffff')}<label class="fld">Tamanho do logo<input type="range" data-cat="1" data-p="z" min=".5" max="1.6" step=".05" value="${l.z || ((p.l || {})['*'] || {}).z || 1}"></label>` : ''}<p class="dg-q">Vale para este design e esta versão em todas as etapas. Fica salvo neste navegador.</p><button type="button" class="dg-l" data-x="pz"${Object.keys(p).length ? '' : ' disabled'}>Voltar às cores e tamanhos originais</button></fieldset>`;
  }
  const equipeSel = o => { const i = el(o).querySelector('[data-x=eq]'); return i ? i.value : '*'; };
  const refazCores = o => { const w = el(o), f = w && w.querySelector('[data-cores]'); if (f) f.outerHTML = cores(o); };
  const el = o => box.querySelector(`.dg[data-id="${o.m.id}"]`);
  // prévia menor; uma de cada vez, e só se a tela ainda for a mesma
  function previa(o){
    const w = el(o), pv = w && w.querySelector('[data-pv]'); if (!pv || !o.s.ok) return; const n = o.n = (o.n || 0) + 1, t = vez;
    if (!pv.children.length) pv.innerHTML = pags(o).length ? '<p class="dg-q">Fazendo o design…</p>' : '';
    fila = fila.then(async () => { if (o.n !== n || vez !== t || !pv.isConnected) return; try { const cs = []; for (const p of pags(o)) { const cv = await pinta(o, p, .5); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', `Prévia: ${o.m.n}, ${o.c.rot}${nomePag(o, p) ? ', ' + nomePag(o, p) : ''}`); cs.push(cv); } if (o.n === n && vez === t) { pv.replaceChildren(...cs); const ids = [...new Set(cs.flatMap(c => [...(c.equipes || [])]))], novo = ids.join() !== (o.eqs || []).join() || (cs[0] && cs[0].fundo !== o.fundo); o.eqs = ids; if (cs[0]) o.fundo = cs[0].fundo; const a = document.activeElement; if (novo && !(a && a.closest && a.closest('[data-cores]') && w.contains(a))) refazCores(o); } } catch (e) { pv.innerHTML = `<p class="dg-av">${esc(e.message)}</p>`; } });
  }
  function redesenha(o){ const w = el(o); if (!w) return; w.outerHTML = cartao(o); previa(o); }
  const diz = (m, t, ruim) => { if (!m) return; m.className = 'msg' + (ruim ? ' err' : t ? ' ok' : ''); m.textContent = t; };
  async function arquivos(o){ const r = []; for (const p of pags(o)) r.push({ nome: arquivo(o, p), blob: await X.png(await pinta(o, p, 2)) }); return r; }
  async function entrega(as, nome, m){ const a = as.length === 1 ? as[0] : { nome, blob: await X.zip(as) }; const r = await SITE().baixar(a.nome, a.blob); diz(m, r ? 'Download iniciado.' : 'Download cancelado.', !r); }

  box.addEventListener('click', async e => {
    const c = e.target.closest('.dg-cats button'); if (c) { cat = D._cat = c.dataset.cat; grava(); lista(); return; }
    if (e.target.id === 'dgZip') { const b = e.target, m = box.querySelector('#dgMsg'), l = L.filter(o => o.s.ok), as = [], fora = []; b.disabled = true; b.dataset.vai = 1;
      try { for (let i = 0; i < l.length; i++) { diz(m, `Gerando ${i + 1} de ${l.length}: ${l[i].m.n}`); if (falta(l[i]).length) fora.push(l[i].m.n); as.push(...await arquivos(l[i])); } if (as.length) { await entrega(as, `frb-${ev}-designs.zip`, m); if (fora.length) m.textContent += ` Falta preencher dados em: ${fora.join(', ')}.`; } else diz(m, 'Preencha os dados que faltam nos designs aprovados.', 1); } catch (x) { diz(m, x.message, 1); }
      delete b.dataset.vai; topo(); return; }
    const b = e.target.closest('[data-x]'), w = e.target.closest('.dg'); if (!b || !w || b.tagName === 'SELECT') return; const o = L.find(x => x.m.id === w.dataset.id), s = o.s;
    switch (b.dataset.x) {
      case 'ok': s.ok = 1; s.nao = 0; s.k = o.c.k; abre = falta(o).length ? o.m.id : abre; break;
      case 'nao': s.ok = 0; s.nao = 1; break;
      case 'volta': s.ok = 0; s.nao = 0; break;
      case 'aj': abre = abre === o.m.id ? null : o.m.id; lista(); return;
      case 'zera': if (s.v) delete s.v[o.c.k]; if (s.a) delete s.a[chAdj(o)]; campos(o).forEach(f => delete FOTO[chFoto(o, f.k)]); grava(); redesenha(o); return;
      case 'pd': mudaP(o, p => { if (b.dataset.k === 'f') delete p.f; else { const k = equipeSel(o); if (p.l && p.l[k]) delete p.l[k].c; } }); grava(); refazCores(o); previa(o); return;
      case 'pz': if (D._p) delete D._p[chP(o)]; grava(); refazCores(o); previa(o); return;
      case 'png': { const m = w.querySelector('.msg'); b.disabled = true; diz(m, 'Gerando…'); try { await entrega(await arquivos(o), arquivo(o, 0).replace(/(-completo|-capa|-piloto|-\d)*(-capa)?\.png$/, '') + '.zip', m); } catch (x) { diz(m, x.message, 1); } b.disabled = false; return; }
    }
    grava(); const alvo = o.m.id; monta(); lista(); const nw = box.querySelector(`.dg[data-id="${alvo}"] .dg-b button`); if (nw) nw.focus({ preventScroll: true });
  });
  box.addEventListener('change', async e => {
    const t = e.target; if (t.id === 'dgEv') { ev = D._ev = t.value; abre = null; grava(); tudo(); return; }
    const w = t.closest('.dg'); if (!w) return; const o = L.find(x => x.m.id === w.dataset.id);
    if (t.dataset.x === 'k') { o.s.k = t.value; o.s.ok = 0; grava(); monta(); lista(); return; }  // trocou de quem é: precisa aprovar de novo
    if (t.dataset.x === 'eq') { o.eq = t.value; refazCores(o); el(o).querySelector('[data-x=eq]').focus({ preventScroll: true }); return; }
    if (t.dataset.x === 'r') { o.s.r = t.value; o.cs.forEach(c => { c.var = o.s.r; }); grava(); redesenha(o); const n = el(o).querySelector('[data-x=r]'); if (n) n.focus({ preventScroll: true }); return; }  // só muda o visual: a aprovação continua
    if (t.type === 'file' && t.files[0]) { const r = new FileReader(); r.onload = () => { FOTO[chFoto(o, t.dataset.f)] = r.result; previa(o); }; r.readAsDataURL(t.files[0]); return; }
  });
  box.addEventListener('input', e => {
    const t = e.target, w = t.closest('.dg'); if (!w || t.type === 'file' || t.dataset.x) return; const o = L.find(x => x.m.id === w.dataset.id), k = o.c.k;
    if (t.dataset.p) { const k = t.dataset.p, q = equipeSel(o); mudaP(o, p => { if (k === 'f') p.f = t.value; else { p.l = p.l || {}; (p.l[q] = p.l[q] || {})[k] = k === 'z' ? +t.value : t.value; if (k === 'z' && +t.value === 1 && q === '*') delete p.l[q].z; } }); const f = t.closest('[data-cores]'), v = t.closest('.dg-cor'); if (v) v.querySelector('button').disabled = false; f.querySelector('[data-x=pz]').disabled = !Object.keys(pers(o)).length; }
    else if (t.dataset.f) { const v = o.s.v = o.s.v || {}; (v[k] = v[k] || {})[t.dataset.f] = t.value; confere(o); } else if (t.dataset.e) { const a = o.s.a = o.s.a || {}, q = a[chAdj(o)] = a[chAdj(o)] || {}; (q[t.dataset.s] = q[t.dataset.s] || {})[t.dataset.e] = +t.value; } else return;
    clearTimeout(o.t); o.t = setTimeout(() => { grava(); previa(o); }, 180);
  });
  tudo();
};
})();
