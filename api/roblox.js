// Vercel Serverless Function: /api/roblox?u=<usuario do Roblox>
// Busca o avatar oficial do jogador no Roblox e devolve o PNG (fundo transparente).
// O navegador não consegue chamar a API do Roblox direto (CORS), por isso passa por aqui.
const NAME = /^[A-Za-z0-9_]{3,20}$/;

async function json(url, opts) {
  const r = await fetch(url, { ...opts, headers: { accept: 'application/json', ...(opts && opts.headers) } });
  if (!r.ok) throw new Error('roblox ' + r.status);
  return r.json();
}

module.exports = async (req, res) => {
  const u = String((req.query && req.query.u) || '').trim();
  const kind = (req.query && req.query.kind) === 'bust' ? 'avatar-bust' : 'avatar';
  if (!NAME.test(u)) { res.status(400).json({ error: 'usuário inválido' }); return; }
  try {
    const users = await json('https://users.roblox.com/v1/usernames/users', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ usernames: [u], excludeBannedUsers: false })
    });
    const user = users && users.data && users.data[0];
    if (!user) { res.status(404).json({ error: 'usuário não encontrado no Roblox' }); return; }
    const size = kind === 'avatar' ? '720x720' : '420x420';
    let thumb = null;
    for (let i = 0; i < 4; i++) {
      const t = await json(`https://thumbnails.roblox.com/v1/users/${kind}?userIds=${user.id}&size=${size}&format=Png&isCircular=false`);
      thumb = t && t.data && t.data[0];
      if (thumb && thumb.state === 'Completed' && thumb.imageUrl) break;
      await new Promise(r => setTimeout(r, 900));
    }
    if (!thumb || !thumb.imageUrl) { res.status(502).json({ error: 'o Roblox ainda não gerou a imagem deste avatar, tente de novo' }); return; }
    const img = await fetch(thumb.imageUrl);
    if (!img.ok) throw new Error('imagem ' + img.status);
    const buf = Buffer.from(await img.arrayBuffer());
    res.setHeader('content-type', 'image/png');
    res.setHeader('cache-control', 'public, max-age=600, s-maxage=3600');
    res.setHeader('x-roblox-user', `${user.id}:${user.name}`);
    res.status(200).send(buf);
  } catch (e) {
    res.status(502).json({ error: 'não deu para falar com o Roblox agora' });
  }
};
