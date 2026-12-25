// Vercel Serverless Function: responde por /copia.json e /mercado.json (veja vercel.json).
// Mostra os dados que o painel do site do Claude mandou para o Cloudflare (cloudflare/site.js). Se o servidor
// não responder, ou se os arquivos do repositório forem mais novos, mostra os arquivos do repositório.
// /api/site?f=copia&base=1 devolve sempre o arquivo: é com ele que o servidor compara o que chega.
const ARQ = { copia: require('../copia.json'), mercado: require('../mercado.json') };
const SERVIDOR = (process.env.FRB_SERVIDOR || 'https://frb27.tvsaaron16.workers.dev').replace(/\/$/, '');

module.exports = async (req, res) => {
  const u = new URL(req.url, 'http://x'), q = new URLSearchParams({ ...Object.fromEntries(u.searchParams), ...(req.query || {}) }), f = q.get('f') || (/^\/(copia|mercado)\.json$/.exec(u.pathname) || [])[1];
  if (!Object.hasOwn(ARQ, f)) { res.status(404).json({ error: 'arquivo desconhecido' }); return; }
  let tx = '', de = 'arquivo';
  if (!q.has('base')) {
    try {
      const r = await fetch(`${SERVIDOR}/site/${f}.json`, { signal: AbortSignal.timeout(4000) });
      if (r.ok && Number(r.headers.get('x-at')) >= ARQ.copia.at) { const t = await r.text(); if (JSON.parse(t).v === 1) { tx = t; de = 'painel'; } }
    } catch (e) { console.error('servidor', e && e.message); }
  }
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('x-frb-origem', de);
  res.setHeader('cache-control', q.has('base') ? 'no-store' : 'public, max-age=0, s-maxage=5, stale-while-revalidate=20');
  res.status(200).send(tx || JSON.stringify(ARQ[f]));
};
