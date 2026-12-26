/* ============================================================
   DESIGNS DA FRB: motor de desenho
   Desenha em canvas e exporta em PNG. Os modelos ficam em designs-modelos.js e a tela em designs-painel.js.
   O painel do admin (aba Designs) e o site público (início, awards e resultados) usam estes dois arquivos.
   Coordenadas: 1080 × 1350 (4:5). O PNG sai com o dobro: 2160 × 2700.
   ============================================================ */
(() => {
// T = Plus Jakarta Sans, a fonte do site. H = assinatura, só no primeiro nome
const FONTES = { T: ['FRB Texto', 'jakarta', '200 800'], H: ['FRB Assinatura', 'assinatura', '400'] };
// D = título, N = número, S = texto, M = texto espaçado: mudam o peso e o espaço entre letras
const ESP = { D: -.035, S: -.01, M: 0, N: -.03, H: 0 }, FAM = f => f === 'H' ? 'H' : 'T';
let fontes = null;
const CAP = {};  // altura da maiúscula de cada fonte (fração do tamanho)
function carregaFontes(){
  return fontes = fontes || Promise.all(Object.values(FONTES).map(async ([fam, arq, w]) => { const f = new FontFace(fam, `url(assets/fonts/${arq}.woff2)`, { weight: w }); await f.load(); document.fonts.add(f); }))
    .then(() => { const x = document.createElement('canvas').getContext('2d'); for (const k in ESP) { x.font = fonte(k, 800, 200); CAP[k] = x.measureText('H').actualBoundingBoxAscent / 200; } })
    .catch(e => { fontes = null; throw new Error('Não deu para carregar as fontes dos designs. Recarregue a página e tente de novo.'); });
}
const fonte = (k, w, s) => `${k === 'H' ? 400 : k === 'D' || k === 'N' ? 800 : Math.min(800, w || 700)} ${s}px "${FONTES[FAM(k)][0]}"`;

/* ---------- cores ---------- */
const rgb = h => { h = String(h || '').trim().replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); const n = /^[0-9a-f]{6}$/i.test(h) ? parseInt(h, 16) : 0x777777; return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { a = rgb(a); b = rgb(b); return hex(a.map((v, i) => v + (b[i] - v) * t)); };
const al = (c, a) => { const [r, g, b] = rgb(c); return `rgba(${r},${g},${b},${a})`; };
const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }, [r, g, b] = rgb(c); return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
const NEG = '#0d0d12', ROXO = '#6a00f4', LIMA = '#d8ff2b', AZUL = '#15151e';
const on = c => lum(c) > .44 ? NEG : '#ffffff';                    // texto sobre a cor
const fundo = c => lum(c) > .6 ? mix(c, '#000000', .42) : c;       // cor da equipe como fundo de texto branco
const viva = c => lum(c) < .09 ? mix(c, '#ffffff', .38) : c;       // cor da equipe como texto sobre fundo escuro

/* ---------- imagens ---------- */
const IMG = new Map();
function carrega(src){
  if (IMG.has(src)) return IMG.get(src).p;
  const o = { img: null }; IMG.set(src, o);
  return o.p = new Promise(ok => {
    const i = new Image(); let fim = false; const pronto = v => { if (fim) return; fim = true; o.img = v; if (!v) setTimeout(() => IMG.delete(src), 0); ok(v); };
    if (/^https:/.test(src)) i.crossOrigin = 'anonymous';
    i.onload = () => pronto(i); i.onerror = () => pronto(null); i.src = src; setTimeout(() => pronto(null), 20000);
  });
}
const svgUri = (corpo, vb, w, h) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${w}" height="${h}" preserveAspectRatio="none">${corpo}</svg>`);
const tela = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
// recorta a sobra transparente do logo e mede a cor média, para saber se ele aparece sobre o fundo
const LOGO = new Map();
function medeLogo(img, src){
  if (LOGO.has(src)) return LOGO.get(src);
  const s = Math.min(1, 200 / Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width * s)), h = Math.max(1, Math.round(img.height * s)), c = tela(w, h), x = c.getContext('2d', { willReadFrequently: true });
  let o = { x: 0, y: 0, w: img.width, h: img.height, cores: [] };
  try {
    x.drawImage(img, 0, 0, w, h); const p = x.getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = 0, y1 = 0; const cs = {}; let n = 0;
    for (let i = 0; i < p.length; i += 4) { if (p[i + 3] < 60) continue; const q = i / 4, a = q % w, b = (q / w) | 0; if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b; const k = [p[i] >> 5, p[i + 1] >> 5, p[i + 2] >> 5].join(); (cs[k] = cs[k] || [0, 0, 0, 0]); cs[k][0] += p[i]; cs[k][1] += p[i + 1]; cs[k][2] += p[i + 2]; cs[k][3]++; n++; }
    if (n) { o = { x: x0 / s, y: y0 / s, w: (x1 - x0 + 1) / s, h: (y1 - y0 + 1) / s, cores: Object.values(cs).filter(v => v[3] > n * .04).map(v => ({ c: hex([v[0] / v[3], v[1] / v[3], v[2] / v[3]]), n: v[3] / n })) }; }
  } catch (e) { /* imagem de outro site: usa inteira */ }
  LOGO.set(src, o); return o;
}
const dist = (a, b) => { a = rgb(a); b = rgb(b); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };
function tinge(img, r, w, h, cor){
  const c = tela(w, h), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
  x.globalCompositeOperation = 'source-in'; x.fillStyle = cor; x.fillRect(0, 0, c.width, c.height); return c;
}

// brasão de várias cores em uma cor só: a cor principal fica cheia e as outras viram desenho vazado
const principal = m => [...m.cores].sort((a, b) => b.n - a.n)[0], varias = m => { const p = principal(m); return !!p && m.cores.reduce((s, q) => s + (dist(q.c, p.c) > 105 ? q.n : 0), 0) > .08; };
function brasao(img, m, w, h, cor){
  const p0 = principal(m); if (!varias(m)) return tinge(img, m, w, h, cor);
  const c = tela(w, h), x = c.getContext('2d', { willReadFrequently: true }), k = rgb(p0.c), t = rgb(cor); x.imageSmoothingQuality = 'high'; x.drawImage(img, m.x, m.y, m.w, m.h, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data; for (let i = 0; i < p.length; i += 4) { const q = Math.hypot(p[i] - k[0], p[i + 1] - k[1], p[i + 2] - k[2]); p[i + 3] *= 1 - .9 * Math.max(0, Math.min(1, (q - 50) / 90)); p[i] = t[0]; p[i + 1] = t[1]; p[i + 2] = t[2]; } x.putImageData(d, 0, 0); return c;
}

// equipes com logo branco que ganham cor própria nos designs: [no fundo escuro, no fundo claro]. Sem contraste, o logo segue a regra normal
const INDIGO = { sierra: ['#9a70ff', '#6a35e0'] }, contraste = (a, b) => { a = lum(a) + .05; b = lum(b) + .05; return a > b ? a / b : b / a; };

/* cor de fundo escolhida pelo admin: o fundo original vira tons dela, mais claro onde era mais claro. "m" é o brilho médio do original */
const brilho = (r, g, b) => (.299 * r + .587 * g + .114 * b) / 255, SOBRA = 1.15;
const tons = (cor, m) => { const k = rgb(cor), t = []; for (let i = 0; i < 256; i++) { const d = Math.max(-1, Math.min(1, (i / 255 - m) * SOBRA)), a = d > 0 ? 255 : 0; t.push(k.map(v => Math.round(v + (a - v) * Math.abs(d)))); } return t; };
const partes = cor => { if (/^#/.test(cor)) return [...rgb(cor), 1]; const n = String(cor).match(/[\d.]+/g); return n && n.length > 2 ? [+n[0], +n[1], +n[2], n[3] == null ? 1 : +n[3]] : null; };

/* ---------- pincel ---------- */
// pers = ajustes do admin neste design: { f: cor do fundo, l: { '*' ou id da equipe: { c: cor, z: tamanho } } }
function pincel(cv, k, W, H, S, adj, falta, pers = {}){
  const c = cv.getContext('2d'); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.setTransform(k, 0, 0, k, 0, 0);
  const pega = src => { if (!src) return null; const o = IMG.get(src); if (o && o.img) return o.img; if (!o) falta.add(src); return null; };
  // o fundo termina no primeiro texto, foto ou logo: ali ele é medido e, se o admin escolheu uma cor, pintado de novo
  let paleta = null, frente = false; const eqs = new Set();
  const troca = cor => { const q = partes(cor); if (!q) return cor; const n = paleta[Math.round(brilho(q[0], q[1], q[2]) * 255)]; return `rgba(${n[0]},${n[1]},${n[2]},${q[3]})`; };
  const daEquipe = o => { const t = o && o.id && S.team(o.id); return !!t && t.logo === o.logo; };
  const doLogo = o => { if (!pers.l || !daEquipe(o)) return {}; return { ...pers.l['*'], ...pers.l[o.id] }; };
  // com fundo trocado, texto ou logo da FRB que sumiria no que está atrás vira claro ou escuro
  const atras = (x, y, w, h) => { const T = c.getTransform(), ps = [.08, .3, .5, .7, .92], s = [0, 0, 0]; try { ps.forEach((a, i) => { const t = new DOMPoint(x + w * a, y + h * (i % 2 ? .2 : .8)).matrixTransform(T), d = c.getImageData(Math.max(0, Math.min(cv.width - 1, t.x | 0)), Math.max(0, Math.min(cv.height - 1, t.y | 0)), 1, 1).data; s.forEach((v, j) => { s[j] = v + d[j] / ps.length; }); }); return hex(s); } catch (e) { return null; } };
  // degradê de texto (prata, ouro, branco) conta como claro
  const legivel = (cor, x, y, w, h) => { if (!paleta) return cor; const q = typeof cor === 'string' ? partes(cor) : [226, 214, 190, 1]; if (!q || q[3] < .7) return cor; const f = atras(x, y, w, h); return f && contraste(hex(q.slice(0, 3)), f) < 2 ? on(f) : cor; };
  const g = {
    c, W, H, S,
    // daqui para a frente não é mais fundo
    frente(){
      if (frente) return; frente = true; if (!pers.f && !pers.mede) return;
      try { const d = c.getImageData(0, 0, cv.width, cv.height), p = d.data; let s = [0, 0, 0], n = 0; for (let i = 0; i < p.length; i += 4) { s[0] += p[i]; s[1] += p[i + 1]; s[2] += p[i + 2]; n++; } s = s.map(v => v / n); cv.fundo = hex(s);
        if (pers.f) { paleta = tons(pers.f, brilho(...s)); for (let i = 0; i < p.length; i += 4) { const q = paleta[Math.round(brilho(p[i], p[i + 1], p[i + 2]) * 255)]; p[i] = q[0]; p[i + 1] = q[1]; p[i + 2] = q[2]; } c.putImageData(d, 0, 0); }
      } catch (e) { /* imagem de outro site no fundo: fica como está */ }
    },
    ret(x, y, w, h, cor){
      // sombras, degradês e painéis grandes feitos depois do fundo acompanham a cor escolhida
      const area = w * h / (W * H); if (paleta && typeof cor === 'string' && area > .3) cor = troca(cor);
      if (paleta && cor && cor.fim && area > (cor.some ? .1 : .3)) { const l = cor.novo(); cor.fim.forEach(([p, q]) => l.addColorStop(p, troca(q))); cor = l; }
      c.fillStyle = cor; c.fillRect(x, y, w, h); },
    pol(p, cor){ c.beginPath(); p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); if (cor) { if (paleta && typeof cor === 'string' && Math.abs(p.reduce((s, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * y; }, 0)) / 2 > W * H * .3) cor = troca(cor); c.fillStyle = cor; c.fill(); } },
    // faixa inclinada "/": x é o canto de baixo, i a inclinação
    faixa(x, w, cor, y0 = 0, y1 = H, i = .84){ const t = (H - y0) * i, b = (H - y1) * i; g.pol([[x + t, y0], [x + w + t, y0], [x + w + b, y1], [x + b, y1]], cor); },
    lin(x0, y0, x1, y1, ...st){ return g.grad(() => c.createLinearGradient(x0, y0, x1, y1), st); },
    rad(x, y, r, ...st){ return g.grad(() => c.createRadialGradient(x, y, 0, x, y, r), st); },
    grad(novo, st){ const l = novo(); st.forEach(([p, cor]) => l.addColorStop(p, cor)); l.novo = novo; l.fim = st; l.some = st.some(([, cor]) => { const q = partes(cor); return q && !q[3]; }); return l; },
    traco(x0, y0, x1, y1, cor, w = 1, tr){ c.save(); c.strokeStyle = cor; c.lineWidth = w; if (tr) c.setLineDash(tr); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.restore(); },
    arred(x, y, w, h, r, cor){ c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); if (cor) { c.fillStyle = cor; c.fill(); } },
    pontos(x, y, w, h, passo, r, cor, a = () => 1){ c.fillStyle = cor; for (let j = y + passo / 2; j < y + h; j += passo) for (let i = x + passo / 2; i < x + w; i += passo) { const o = a((i - x) / w, (j - y) / h); if (o <= .02) continue; const q = r * Math.min(1, o); c.fillRect(i - q, j - q, q * 2, q * 2); } },
    dentro(cam, f){ c.save(); cam(); c.clip(); f(); c.restore(); },
    caixa(x, y, w, h, f){ g.dentro(() => { c.beginPath(); c.rect(x, y, w, h); }, f); },
    som(cor, b, x = 0, y = 0){ c.shadowColor = cor; c.shadowBlur = b * k; c.shadowOffsetX = x * k; c.shadowOffsetY = y * k; },
    semSom(){ c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetX = c.shadowOffsetY = 0; },
    /* texto: y é a linha de base; cap = altura da maiúscula; mx = largura máxima (estreita e depois diminui); fw = largura do título, que cresce ou diminui para chegar nela */
    larg(t, o){ const f = o.f || 'D', s = o.s || o.cap / CAP[f], ls = (o.ls ?? ESP[f]) * s; c.font = fonte(f, o.w, s); const ch = [...t]; return c.measureText(t).width + ls * Math.max(0, ch.length - 1); },
    txt(t, x, y, o = {}){
      t = String(t ?? ''); if (!t) return 0; if (!o.fundo) g.frente();
      const f = o.f || 'D'; let s = o.s || o.cap / CAP[f], L = g.larg(t, { ...o, s }), sx = 1;
      // a letra quase não é esticada: falta de espaço diminui o texto, sobra de espaço aumenta até "sobe" vezes
      const cabe = (q, mi) => { sx = Math.max(mi, Math.min(1.04, q)); s *= q / sx; L *= q / sx; };
      if (o.fw) cabe(Math.min(o.fw / L, o.sobe || 1.14), .94); else if (o.mx && L > o.mx) cabe(o.mx / L, .92);
      const ls = (o.ls ?? ESP[f]) * s; c.save(); c.translate(x, y); if (o.rot) c.rotate(o.rot); c.transform(sx, 0, o.it ? -.2 : 0, 1, 0, 0);
      c.font = fonte(f, o.w, s); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
      let px = o.a === 'c' ? -L / 2 : o.a === 'r' ? -L : 0; const cor = o.oco ? o.cor : legivel(o.cor || '#fff', o.a === 'c' ? -L / 2 : o.a === 'r' ? -L : 0, -CAP[f] * s, L, CAP[f] * s), ch = [...t], cheio = typeof cor === 'function' ? cor(px, L, s) : cor;
      if (o.som) g.som(...o.som);
      const pinta = (q, a) => { if (o.borda) { c.lineJoin = 'round'; c.lineWidth = o.borda[1]; c.strokeStyle = o.borda[0]; c.strokeText(q, a, 0); } if (!o.oco) { c.fillStyle = cheio; c.fillText(q, a, 0); } };
      if (!ls) pinta(t, px); else { let pre = ''; ch.forEach((q, i) => { const a = px + c.measureText(pre + q).width - c.measureText(q).width + ls * i; pinta(q, a); pre += q; }); }
      c.restore(); return L * sx;
    },
    // duas partes na mesma linha, com estilos diferentes
    txt2(a, oa, b, ob, x, y, al2, vao = 10, mx){ let la = a ? g.larg(a, oa) : 0, lb = b ? g.larg(b, ob) : 0, v = a && b ? vao : 0, q = mx && la + lb + v > mx ? mx / (la + lb + v) : 1; if (q < 1) { const e = o => o.s ? { ...o, s: o.s * q } : { ...o, cap: o.cap * q }; oa = e(oa); ob = e(ob); la *= q; lb *= q; v *= q; } const T = la + lb + v, x0 = al2 === 'c' ? x - T / 2 : al2 === 'r' ? x - T : x; g.txt(a, x0, y, { ...oa, a: 'l' }); g.txt(b, x0 + la + v, y, { ...ob, a: 'l' }); return T; },
    /* imagens */
    im: pega,
    cobre(src, x, y, w, h, slot, cz){ g.frente(); const i = pega(src); if (!i) return false; const a = (slot != null && adj[slot]) || {}, z = a.z || 1, r = Math.max(w / i.width, h / i.height) * z, iw = i.width * r, ih = i.height * r;
      const mx = Math.max(0, (iw - w) / 2), my = Math.max(0, (ih - h) / 2), dx = Math.max(-mx, Math.min(mx, (a.x || 0) * w / 100)), dy = Math.max(-my, Math.min(my, (a.y || 0) * h / 100)); g.caixa(x, y, w, h, () => c.drawImage(i, x + (w - iw) / 2 + dx, y + (h - ih) / 2 + dy, iw, ih)); return true; },
    // busto do piloto: quadrado de lado "l", centro em cx, topo em y. slot = foto que o admin pode ajustar
    busto(d, cx, y, l, o = {}){ g.frente();
      const a = (o.slot != null && adj[o.slot]) || {}, z = a.z || 1, src = d && S.safeSrc(d.photo), i = src && pega(src); const L = l * z; cx += (a.x || 0) * l / 100; y += (l - L) / 2 + (a.y || 0) * l / 100;
      c.save(); if (o.alfa != null) c.globalAlpha = o.alfa; if (o.som) g.som(...o.som);
      if (o.flip) { c.translate(cx * 2, 0); c.scale(-1, 1); }
      if (i) c.drawImage(o.some ? some(o.pb ? cinza(i, src) : i, L * k, o.some) : o.pb ? cinza(i, src) : i, cx - L / 2, y, L, L);
      else g.vulto(cx, y, L, o.vulto || '#3a3942');
      c.restore();
    },
    // rosto recortado para as linhas de tabela; o pé da foto encosta no fim da caixa
    rosto(d, x, y, w, h, o = {}){ g.frente();
      const q = o.q || .47, l = Math.max(w / .62, h / q), src = d && S.safeSrc(d.photo), i = src && pega(src), topo = o.topo ?? .045;
      g.caixa(x, y, w, h, () => { const x0 = x + w / 2 - l / 2, y0 = y - topo * l + Math.max(0, h - q * l); if (i) { const f = o.pb ? cinza(i, src) : i; if (o.some) { const t = tela(w * k, h * k), q = t.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(f, (x0 - x) * k, (y0 - y) * k, l * k, l * k); c.drawImage(some(t, w * k, o.some), x, y, w, h); } else c.drawImage(f, x0, y0, l, l); } else g.vulto(x + w / 2, y0, l, o.vulto || '#00000066'); });
    },
    vulto(cx, y, l, cor){ c.fillStyle = cor; c.beginPath(); c.ellipse(cx, y + l * .29, l * .15, l * .19, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(cx - l * .36, y + l); c.bezierCurveTo(cx - l * .36, y + l * .62, cx - l * .22, y + l * .55, cx, y + l * .55); c.bezierCurveTo(cx + l * .22, y + l * .55, cx + l * .36, y + l * .62, cx + l * .36, y + l); c.closePath(); c.fill(); },
    // logo da equipe ou do motor dentro de uma caixa centrada; muda de cor se sumir no fundo. cor { so } = só troca a cor dos logos de uma cor
    logo(o, cx, cy, w, h, bg, cor){ g.frente(); const meu = doLogo(o), z = meu.z || 1; w *= z; h *= z; if (daEquipe(o)) eqs.add(o.id); cv.equipes = eqs;
      const src = o && S.safeSrc(o.logo), i = src && pega(src); if (!i) return false; const m = medeLogo(i, src), r = Math.min(w / m.w, h / m.h), lw = m.w * r, lh = m.h * r;
      if (cor && cor.so) cor = varias(m) ? null : cor.so;
      if (paleta) { bg = atras(cx - lw / 2, cy - lh / 2, lw, lh) || bg; if (cor) cor = legivel(cor, cx - lw / 2, cy - lh / 2, lw, lh); }
      if (meu.c) cor = meu.c;
      if (!cor && bg && INDIGO[o.id]) cor = INDIGO[o.id].find(x => contraste(x, bg) > 2.6);
      if (!cor && bg) { const some = m.cores.filter(x => dist(x.c, bg) < 105).reduce((s, x) => s + x.n, 0); if (some > .55) cor = on(bg); }
      if (cor) c.drawImage((/^#/.test(cor) ? brasao : tinge)(i, m, lw * k, lh * k, cor), cx - lw / 2, cy - lh / 2, lw, lh); else c.drawImage(i, m.x, m.y, m.w, m.h, cx - lw / 2, cy - lh / 2, lw, lh); return true;
    },
    // largura que o logo vai ocupar nessa caixa
    medida(o, w, h){ const src = o && S.safeSrc(o.logo), i = src && pega(src); if (!i) return 0; const m = medeLogo(i, src); return m.w * Math.min(w / m.w, h / m.h) * (doLogo(o).z || 1); },
    // logo da FRB no lugar do logo do campeonato
    frb(x, y, h, cor = '#fff', a = 'l'){ g.frente(); const src = 'assets/logo-frb27.png', i = pega(src); if (!i) return; const m = medeLogo(i, src), w = m.w / m.h * h; cor = legivel(cor, a === 'c' ? x - w / 2 : a === 'r' ? x - w : x, y, w, h); c.drawImage(tinge(i, m, w * k, h * k, cor), a === 'c' ? x - w / 2 : a === 'r' ? x - w : x, y, w, h); return w; },
    parceiro(cx, cy, w, h, cor){ g.frente(); const src = 'assets/globant.png', i = pega(src); if (!i) return; const m = medeLogo(i, src), r = Math.min(w / m.w, h / m.h), t = tinge(i, m, m.w * r * k, m.h * r * k, cor || '#fff'); c.drawImage(t, cx - m.w * r / 2, cy - m.h * r / 2, m.w * r, m.h * r); },
    band(cc, x, y, w, h, borda){ g.frente(); const i = pega(svgUri(S.FL[cc] || '<rect width="30" height="20" fill="#444"/>', '0 0 30 20', 300, 200)); if (i) { c.drawImage(i, x, y, w, h); if (borda) { c.strokeStyle = borda; c.lineWidth = 1; c.strokeRect(x, y, w, h); } } },
    // bandeira balançando: cada coluna de pixels sobe ou desce, com luz e sombra nas dobras. a = altura da onda, rot = inclinação
    onda(cc, x, y, w, h, o = {}){ g.frente(); const i = pega(svgUri(S.FL[cc] || '<rect width="30" height="20" fill="#444"/>', '0 0 30 20', 1200, 800)); if (!i) return; const A = h * (o.a || .05), t = tela(w * k, (h + A * 2) * k), q = t.getContext('2d'), n = t.width, f = v => Math.sin(v * 9 + 1) * .7 + Math.sin(v * 21) * .3, p = Math.max(1, Math.round(k * 2));
      for (let j = 0; j < n; j += p) { const v = j / n, z = (f(v + .012) - f(v - .012)) * 2.4, dy = (A + f(v) * A) * k; q.drawImage(i, v * i.width, 0, Math.min(i.width * p / n, i.width * (1 - v)), i.height, j, dy, p, h * k); q.fillStyle = z > 0 ? `rgba(255,255,255,${Math.min(.28, z * .5)})` : `rgba(0,0,0,${Math.min(.4, -z * .75)})`; q.fillRect(j, dy, p, h * k); }
      c.save(); if (o.alfa != null) c.globalAlpha = o.alfa; c.translate(x + w / 2, y + h / 2); c.rotate(o.rot || 0); c.drawImage(t, -w / 2, -h / 2 - A, w, h + A * 2); c.restore(); },
    tempo(id, cx, cy, l){ const w = S.WX[id]; if (!w) return false; const i = pega(svgUri(w[1], '0 0 32 32', 320, 320)); if (i) c.drawImage(i, cx - l / 2, cy - l / 2, l, l); return true; },
    // traçado: linha do circuito (desenho do site) ou a imagem enviada no Track Info
    pista(e, x, y, w, h, cor, lw, miolo){
      const T = S.traco(e); if (T) { const n = T.d.match(/-?[\d.]+/g).map(Number); let a = 1e9, b = 1e9, d = -1e9, f = -1e9; for (let i = 0; i + 1 < n.length; i += 2) { a = Math.min(a, n[i]); d = Math.max(d, n[i]); b = Math.min(b, n[i + 1]); f = Math.max(f, n[i + 1]); }
        const r = Math.min(w / (d - a), h / (f - b)); c.save(); c.translate(x + w / 2 - (a + d) / 2 * r, y + h / 2 - (b + f) / 2 * r); c.scale(r, r); c.lineJoin = c.lineCap = 'round'; const P = new Path2D(T.d); c.strokeStyle = cor; c.lineWidth = lw / r; c.stroke(P); if (miolo) { c.strokeStyle = miolo; c.lineWidth = lw * .42 / r; c.stroke(P); } c.restore(); return true; }
      const src = S.safeSrc((S.tiOf(e) || {}).map), i = src && pega(src); if (i) { const r = Math.min(w / i.width, h / i.height); c.drawImage(i, x + (w - i.width * r) / 2, y + (h - i.height * r) / 2, i.width * r, i.height * r); }
      return !!src;
    }
  };
  return g;
}
// foto cortada na borda do quadrado: some aos poucos nos lados [esquerda, direita], em fração da largura
function some(i, l, [a, b]){ const t = tela(l, l * i.height / i.width), x = t.getContext('2d'), m = x.createLinearGradient(0, 0, t.width, 0); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, t.width, t.height); m.addColorStop(0, a ? 'rgba(0,0,0,0)' : '#000'); if (a) m.addColorStop(a, '#000'); if (b) m.addColorStop(1 - b, '#000'); m.addColorStop(1, b ? 'rgba(0,0,0,0)' : '#000'); x.globalCompositeOperation = 'destination-in'; x.fillStyle = m; x.fillRect(0, 0, t.width, t.height); return t; }
const PB = new Map();
function cinza(i, src){ if (PB.has(src)) return PB.get(src); const t = tela(Math.min(700, i.width), Math.min(700, i.height)), x = t.getContext('2d'); x.drawImage(i, 0, 0, t.width, t.height); x.globalCompositeOperation = 'saturation'; x.fillStyle = '#777'; x.fillRect(0, 0, t.width, t.height); x.globalCompositeOperation = 'destination-in'; x.drawImage(i, 0, 0, t.width, t.height); PB.set(src, t); return t; }

/* Desenha uma página. Passa uma vez pequeno para descobrir as imagens, espera todas e desenha de verdade. */
async function desenha(m, S, cand, val, adj, pag, escala, pers){
  await carregaFontes();
  const [W, H] = (m.tam && m.tam(cand, pag)) || [1080, 1350], roda = (cv, k, falta) => { const g = pincel(cv, k, W, H, S, adj || {}, falta, pers); g.c.save(); m.draw(g, cand, val, pag); g.c.restore(); };
  for (let i = 0; i < 4; i++) { const f = new Set(); roda(tela(W / 20, H / 20), .05, f); if (!f.size) break; await Promise.all([...f].map(carrega)); }
  const cv = tela(W * escala, H * escala); roda(cv, escala, new Set()); return cv;
}
const png = cv => new Promise((ok, bad) => { try { cv.toBlob(b => b ? ok(b) : bad(new Error('A imagem não pôde ser gerada.')), 'image/png'); } catch (e) { bad(new Error('Uma das fotos vem de outro site e o navegador bloqueou a exportação. Envie essa foto pelo painel.')); } });

/* ZIP sem compressão (PNG já é comprimido) */
const TAB = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let v = n; for (let k = 0; k < 8; k++) v = v & 1 ? 0xEDB88320 ^ v >>> 1 : v >>> 1; t[n] = v >>> 0; } return t; })();
async function zip(arqs){
  const enc = new TextEncoder(), partes = [], dir = []; let pos = 0;
  for (const a of arqs) {
    const b = new Uint8Array(await a.blob.arrayBuffer()), n = enc.encode(a.nome); let v = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) v = TAB[(v ^ b[i]) & 255] ^ v >>> 8; v = (v ^ 0xFFFFFFFF) >>> 0;
    const cab = (sig, central) => { const h = new DataView(new ArrayBuffer(central ? 46 : 30)); let p = 0; const u2 = x => { h.setUint16(p, x, true); p += 2; }, u4 = x => { h.setUint32(p, x, true); p += 4; }; u4(sig); if (central) u2(20); u2(20); u2(0x800); u2(0); u2(0); u2(0x21); u4(v); u4(b.length); u4(b.length); u2(n.length); u2(0); if (central) { u2(0); u2(0); u2(0); u4(0); u4(pos); } return new Uint8Array(h.buffer); };
    dir.push(cab(0x02014b50, true), n); const l = cab(0x04034b50, false); partes.push(l, n, b); pos += l.length + n.length + b.length;
  }
  const td = dir.reduce((s, x) => s + x.length, 0), f = new DataView(new ArrayBuffer(22)); f.setUint32(0, 0x06054b50, true); f.setUint16(8, arqs.length, true); f.setUint16(10, arqs.length, true); f.setUint32(12, td, true); f.setUint32(16, pos, true);
  return new Blob([...partes, ...dir, new Uint8Array(f.buffer)], { type: 'application/zip' });
}
window.FRB_DESIGNS = { desenha, png, zip, tela, cor: { rgb, hex, mix, al, lum, on, fundo, viva, NEG, ROXO, LIMA, AZUL }, modelos: [], categorias: [] };
})();
