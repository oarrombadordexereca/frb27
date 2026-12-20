// Vercel Serverless Function: /api/youtube?h=aaronvb438,alfastv
// Para cada canal do YouTube (pelo @ do canal): o vídeo mais recente (com thumbnail) e,
// se o canal estiver ao vivo agora, a transmissão que está rolando.
// Não precisa de chave da API do YouTube: usa o feed RSS público do canal e a página /live.
// O navegador não consegue ler o YouTube direto (CORS), por isso passa por aqui.
const HANDLE = /^[A-Za-z0-9._-]{3,30}$/;
const CHAN = /^UC[A-Za-z0-9_-]{22}$/;
const VID = /^[A-Za-z0-9_-]{11}$/;
const HEAD = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
  'accept-language': 'pt-BR,pt;q=0.9,en;q=0.8',
  cookie: 'CONSENT=YES+cb; SOCS=CAI'
};
const ids = new Map(); // @handle -> UC... (não muda, fica guardado enquanto a função estiver quente)

async function text(url) {
  const r = await fetch(url, { headers: HEAD, redirect: 'follow' });
  if (!r.ok) throw new Error('youtube ' + r.status);
  return r.text();
}
const unxml = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();

async function channelId(h) {
  if (ids.has(h)) return ids.get(h);
  const html = await text('https://www.youtube.com/@' + encodeURIComponent(h));
  const m = html.match(/"externalId":"(UC[A-Za-z0-9_-]{22})"/) || html.match(/feeds\/videos\.xml\?channel_id=(UC[A-Za-z0-9_-]{22})/) || html.match(/<meta itemprop="identifier" content="(UC[A-Za-z0-9_-]{22})"/) || html.match(/"channelId":"(UC[A-Za-z0-9_-]{22})"/);
  if (!m) throw new Error('canal não encontrado');
  ids.set(h, m[1]);
  return m[1];
}

// Plano B quando o feed RSS do YouTube falha (ele às vezes devolve 404/503 para servidores):
// lê a aba "Vídeos" do canal. O título e o "há X dias" vêm antes do id de cada vídeo no JSON da página.
async function latestFromPage(cid) {
  const html = await text('https://www.youtube.com/channel/' + cid + '/videos');
  const name = unxml((html.match(/<meta property="og:title" content="([^"]*)"/) || [])[1]);
  const m = html.match(/"contentId":"([A-Za-z0-9_-]{11})","contentType":"LOCKUP_CONTENT_TYPE_VIDEO"/) || html.match(/"videoRenderer":\{"videoId":"([A-Za-z0-9_-]{11})"/);
  if (!m) return { name, video: null };
  const id = m[1], before = html.slice(Math.max(0, m.index - 9000), m.index), j = before.lastIndexOf('lockupMetadataViewModel');
  const parts = j >= 0 ? [...before.slice(j, j + 1500).matchAll(/"content":"((?:[^"\\]|\\.)*)"/g)].map(x => { try { return JSON.parse('"' + x[1] + '"'); } catch (e) { return x[1]; } }) : [];
  let title = parts[0] || '';
  if (!title) { try { const o = await (await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id), { headers: HEAD })).json(); title = o.title || ''; } catch (e) {} }
  const ago = parts.slice(1).find(x => /\b(há|ago|hora|dia|semana|mês|meses|ano|h|min)\b/i.test(x) && !/^\d+$/.test(x)) || '';
  return { name, video: { id, title, published: '', ago, url: 'https://www.youtube.com/watch?v=' + id, thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` } };
}
const last = new Map(); // último resultado bom de cada canal, para uma falha passageira não apagar a seção

async function latest(cid) {
  try { const r = await latestRss(cid); if (r.video) { last.set(cid, r); return r; } } catch (e) {}
  try { const r = await latestFromPage(cid); if (r.video) { last.set(cid, r); return r; } } catch (e) {}
  return last.get(cid) || { name: '', video: null };
}

async function latestRss(cid) {
  const xml = await text('https://www.youtube.com/feeds/videos.xml?channel_id=' + cid);
  const name = unxml((xml.match(/<title>([\s\S]*?)<\/title>/) || [])[1]);
  const videos = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(m => {
    const e = m[1];
    const id = (e.match(/<yt:videoId>([^<]+)<\/yt:videoId>/) || [])[1];
    const link = (e.match(/<link rel="alternate" href="([^"]+)"/) || [])[1] || '';
    return { id, title: unxml((e.match(/<title>([\s\S]*?)<\/title>/) || [])[1]), published: (e.match(/<published>([^<]+)<\/published>/) || [])[1] || '', short: /\/shorts\//.test(link) };
  }).filter(v => VID.test(v.id || ''));
  // prefere um vídeo normal (não Short); se o canal só tiver Shorts, usa o mais novo
  const v = videos.find(x => !x.short) || videos[0] || null;
  return { name, video: v ? { id: v.id, title: v.title, published: v.published, url: 'https://www.youtube.com/watch?v=' + v.id, thumb: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg` } : null };
}

async function live(cid) {
  const html = await text('https://www.youtube.com/channel/' + cid + '/live');
  // só conta quando a página /live é de uma transmissão que está no ar agora (não agendada nem encerrada)
  if (!/"isLiveNow":true/.test(html)) return null;
  const id = (html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})"/) || html.match(/"videoDetails":\{"videoId":"([A-Za-z0-9_-]{11})"/) || [])[1];
  if (!id) return null;
  const title = unxml((html.match(/<meta name="title" content="([^"]*)"/) || html.match(/<title>([^<]*)<\/title>/) || [])[1]).replace(/ - YouTube$/, '');
  const started = (html.match(/"startTimestamp":"([^"]+)"/) || [])[1] || '';
  return { id, title, started, url: 'https://www.youtube.com/watch?v=' + id, thumb: `https://i.ytimg.com/vi/${id}/hqdefault_live.jpg` };
}

module.exports = async (req, res) => {
  const hs = [...new Set(String((req.query && req.query.h) || '').split(',').map(x => x.trim().replace(/^@/, '')).filter(x => HANDLE.test(x)))].slice(0, 4);
  if (!hs.length) { res.status(400).json({ error: 'informe o @ do canal em ?h=' }); return; }
  const out = await Promise.all(hs.map(async h => {
    try {
      const cid = CHAN.test(h) ? h : await channelId(h);
      const [l, v] = await Promise.all([live(cid).catch(() => null), latest(cid).catch(() => ({ name: '', video: null }))]);
      return { handle: h, channel: cid, name: v.name, url: 'https://www.youtube.com/@' + h, live: l, video: v.video };
    } catch (e) {
      return { handle: h, error: 'não deu para ler o canal agora' };
    }
  }));
  // live muda rápido: guarda só 2 minutos na Vercel
  const ok = out.some(c => c.video);
  res.setHeader('cache-control', ok ? 'public, max-age=60, s-maxage=120, stale-while-revalidate=300' : 'public, max-age=15, s-maxage=20');
  res.status(200).json({ at: new Date().toISOString(), channels: out });
};
