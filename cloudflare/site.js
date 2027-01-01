/* Dados do site para a Vercel: o painel do site do Claude manda, pelo conector "Jogo FRB", o que o admin salvou.
   - ferramentas do conector (chamadas em rascunhos.js): site_estado, site_imagem e site_enviar
   - roblox_foto: o avatar atual de um jogador, porque a página do Claude não acessa o Roblox
   - GET /site/copia.json, /site/mercado.json e /site/img/<nome>: públicos, só leitura. Quem lê é a Vercel (api/site.js)
   Nada muda aqui sem passar por conferir(): se sumir equipe, resultado ou nota, o painel pergunta antes.
   Guarda as últimas MAX_VERSOES versões, para dar para voltar. Fica numa instância só dela ('site'), longe das contas. */
const NOME = { results: 'Resultados', fantasy: 'Notas do Fantasy', track: 'Track Info', news: 'Notícias', newsAuto: 'Notícias automáticas', teams: 'Equipes e pilotos', links: 'Links', sponsors: 'Patrocínios', media: 'Mídia', dates: 'Datas' };
const CHAVES = Object.keys(NOME);
const IMG = /^(?:assets\/sb\/([\w.-]+)\.(?:png|jpe?g|webp|gif)|\/_blob\/([\w-]+))$/;
const MAX_VERSOES = 40, MAX_DADOS = 1000000, MAX_IMG = 950000, MAX_IMGS = 400, MAX_FOTO = 2000000;
const nomeOk = n => typeof n === 'string' && /^[\w.-]{1,120}$/.test(n);

/* ---- contas puras ---- */
const canon = v => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon(v[k])])) : v;
const igual = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
const troca = (v, f) => Array.isArray(v) ? v.map(x => troca(x, f)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, troca(x, f)])) : typeof v === 'string' ? f(v) : v;
const folhas = v => v && typeof v === 'object' ? Object.values(v).reduce((s, x) => s + folhas(x), 0) : v === '' || v == null ? 0 : 1;
const equipes = L => new Set((Array.isArray(L.teams) ? L.teams : []).map(t => t.id));
const sessoes = L => new Set(Object.entries(L.results || {}).flatMap(([e, r]) => Object.entries(r?.sessions || {}).filter(([, x]) => x?.length).map(([s]) => e + ' ' + s)));
const notas = L => { const o = new Map(); Object.entries(L.fantasy || {}).forEach(([t, P]) => Object.entries(P || {}).forEach(([p, A]) => { if (A && typeof A === 'object') Object.entries(A).forEach(([a, v]) => o.set(t + '|' + p + '|' + a, v)); })); return o; };
const faltam = (a, b) => [...a].filter(x => !b.has(x));
const lista = l => { l = [...new Set(l)]; return l.slice(0, 8).join(', ') + (l.length > 8 ? ` e mais ${l.length - 8}` : ''); };

// o que parece ter se perdido de velho para novo. antigas: versões anteriores, para notar nota que voltou no tempo
export function conferir(novo, velho, antigas = []) {
  const N = novo.league, V = velho.league, e = [];
  for (const k in V) {
    if (!(k in N)) { e.push(`${NOME[k] || k}: a parte sumiu inteira`); continue; }
    const a = folhas(V[k]), b = folhas(N[k]); if (a - b > Math.max(8, a * .05)) e.push(`${NOME[k] || k}: a parte encolheu de ${a} para ${b} dados`);
  }
  if (novo.at < velho.at) e.push('esta página está com dados mais antigos que os da Vercel');
  let f = faltam(equipes(V), equipes(N)); if (f.length) e.push('equipes que sumiram: ' + lista(f));
  f = faltam(sessoes(V), sessoes(N)); if (f.length) e.push('resultados que sumiram: ' + lista(f));
  const vn = notas(V), nn = notas(N), de = k => k.split('|')[1];
  f = [...vn.keys()].filter(k => !nn.has(k)); if (f.length) e.push('notas que sumiram: ' + lista(f.map(de)));
  const mud = [...nn.keys()].filter(k => vn.has(k) && vn.get(k) !== nn.get(k)), volta = [];
  if (mud.length) antigas.forEach(x => { const a = notas(x.league); mud.forEach(k => { if (a.has(k) && a.get(k) === nn.get(k)) volta.push(de(k)); }); });
  if (volta.length) e.push('notas que voltaram a um valor antigo: ' + lista(volta));
  return e;
}
function mercadoOk(m, L) {
  if (m?.v !== 1 || !m.eventos?.length || !Object.keys(m.ratings || {}).length || !m.ativos?.p?.length) return false;
  // toda sessão com piloto no resultado precisa estar no mercado: garante que os dois saíram do mesmo estado do site
  return Object.entries(L.results || {}).every(([e, r]) => !m.eventos.some(x => x.k === e) || Object.entries(r?.sessions || {}).every(([s, x]) => !(x || []).some(y => y?.d) || m.res?.[e]?.[s]?.length));
}
const tipoImg = b => b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45 ? 'image/webp' : b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e ? 'image/png' : b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : '';

/* ---- banco: roda dentro do Durable Object ---- */
const BANCO = {
  ler(sql) { const r = sql.exec('SELECT at, copia, mercado, em FROM versao ORDER BY n DESC LIMIT 1').toArray()[0]; return r ? { at: r.at, copia: r.copia, mercado: r.mercado, em: r.em } : null; },
  img(sql, { nome }) { const r = sql.exec('SELECT tipo, dados FROM img WHERE nome = ?', nome).toArray()[0]; return r ? { tipo: r.tipo, dados: r.dados } : null; },
  guardarImg(sql, { nome, dados }, agora) {
    let b; try { b = Uint8Array.from(atob(dados), c => c.charCodeAt(0)); } catch (e) { return { erro: 'Imagem inválida.' }; }
    const tipo = tipoImg(b); if (!tipo) return { erro: 'Imagem inválida.' };
    if (sql.exec('SELECT count(*) AS n FROM img').one().n >= MAX_IMGS) return { erro: 'Imagens demais guardadas.' };
    sql.exec('INSERT INTO img (nome, tipo, dados, em) VALUES (?, ?, ?, ?) ON CONFLICT (nome) DO UPDATE SET tipo = excluded.tipo, dados = excluded.dados, em = excluded.em', nome, tipo, b.buffer, agora);
    return { r: 'ok' };
  },
  // base: a cópia que está nos arquivos do repositório. As imagens dela já existem na Vercel, como assets/sb/<nome>.webp
  enviar(sql, { novo, base, forcar, origem }, agora) {
    const naBase = new Set(JSON.stringify(base.copia).match(/assets\/sb\/[\w.-]+/g) || []), aqui = new Set(sql.exec('SELECT nome FROM img').toArray().map(x => x.nome)), falta = new Set();
    const league = troca(novo.league, s => {
      const m = IMG.exec(s); if (!m) return s;
      const nome = m[1] || 'b-' + m[2], arq = `assets/sb/${nome}.webp`;
      if (naBase.has(arq)) return arq;
      if (aqui.has(nome)) return `${origem}/site/img/${nome}`;
      falta.add(s); return s;
    });
    if (falta.size) return { faltam: [...falta] };
    const ult = BANCO.ler(sql), atual = ult && ult.at >= base.copia.at ? { at: ult.at, league: JSON.parse(ult.copia).league, mercado: JSON.parse(ult.mercado) } : { ...base.copia, mercado: base.mercado };
    if (igual(atual.league, league) && igual(atual.mercado, novo.mercado)) return { r: 'igual', at: atual.at };
    if (!forcar) {
      const antigas = [base.copia, ...sql.exec('SELECT copia FROM versao ORDER BY n DESC').toArray().map(x => JSON.parse(x.copia))].filter(x => !igual(x.league, atual.league));
      const erros = conferir({ at: novo.at, league }, atual, antigas); if (erros.length) return { erros };
    }
    // com o ok do admin, uma versão mais antiga também vale: o relógio dela anda para ficar na frente
    const at = Math.max(novo.at, atual.at);
    sql.exec('INSERT INTO versao (at, copia, mercado, em) VALUES (?, ?, ?, ?)', at, JSON.stringify({ v: 1, at, league }), JSON.stringify(novo.mercado), agora);
    sql.exec('DELETE FROM versao WHERE n <= (SELECT max(n) FROM versao) - ?', MAX_VERSOES);
    // imagens que nenhuma versão guardada usa mais
    const uso = sql.exec('SELECT copia FROM versao').toArray().map(x => x.copia).join('');
    sql.exec('SELECT nome FROM img WHERE em < ?', agora - 864e5).toArray().forEach(x => { if (!uso.includes(`/site/img/${x.nome}"`)) sql.exec('DELETE FROM img WHERE nome = ?', x.nome); });
    return { r: 'ok', at };
  }
};
export function site(sql, op, arg) {
  sql.exec(`CREATE TABLE IF NOT EXISTS versao (n INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, copia TEXT NOT NULL, mercado TEXT NOT NULL, em INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS img (nome TEXT PRIMARY KEY, tipo TEXT NOT NULL, dados BLOB NOT NULL, em INTEGER NOT NULL);`);
  return BANCO[op](sql, arg, Date.now());
}

/* ---- conector ---- */
const obj = (properties, required) => ({ type: 'object', properties, ...(required ? { required } : {}), additionalProperties: false });
export const TOOLS_SITE = [
  { name: 'site_estado', title: 'Ver a cópia da Vercel', description: 'Diz de quando são os dados que o site da Vercel mostra agora.', inputSchema: obj({}), annotations: { readOnlyHint: true, openWorldHint: false } },
  { name: 'site_imagem', title: 'Mandar foto para a Vercel', description: 'Guarda uma foto enviada pelo painel, para o site da Vercel mostrar.', inputSchema: obj({ nome: { type: 'string' }, dados: { type: 'string', description: 'base64' } }, ['nome', 'dados']), annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
  { name: 'site_enviar', title: 'Atualizar o site da Vercel', description: 'Manda o que foi salvo no painel do site do Claude para o site da Vercel. Recusa se parecer que algum dado se perdeu.', inputSchema: obj({ dados: { type: 'string', description: 'JSON com at, league e mercado' }, forcar: { type: 'boolean' } }, ['dados']), annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
  { name: 'roblox_foto', title: 'Buscar foto no Roblox', description: 'Busca o avatar atual de um usuário do Roblox, para o painel atualizar a foto dele.', inputSchema: obj({ usuario: { type: 'string', description: 'usuário do Roblox' } }, ['usuario']), annotations: { readOnlyHint: true, openWorldHint: true } }
];
const banco = (env, op, arg) => env.LIGA.get(env.LIGA.idFromName('site')).site(op, arg);
async function base(env) {
  const ler = async f => { const r = await fetch(`${new URL(env.DADOS).origin}/api/site?base=1&f=${f}`); if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); };
  const [copia, mercado] = await Promise.all([ler('copia'), ler('mercado')]);
  if (!copia?.league?.teams || !copia.at) throw new Error('copia.json inválido');
  return { copia, mercado };
}
const em64 = b => { let t = ''; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(t); };
// quem fala com o Roblox é a Vercel (api/roblox.js). Foto que não veio volta em `falha`: só = o problema é desse usuário, não do serviço
async function robloxFoto(usuario, env) {
  if (!/^[A-Za-z0-9_]{3,20}$/.test(usuario || '')) return { falha: 'usuário do Roblox inválido', so: true };
  try {
    const r = await fetch(`${new URL(env.DADOS).origin}/api/roblox?u=${usuario}&t=${Math.floor(Date.now() / 6e4)}`, { signal: AbortSignal.timeout(25000) });
    if (!r.ok) { const j = await r.json().catch(() => ({})); return { falha: j.error || 'o Roblox não respondeu', so: r.status === 404 }; }
    const b = new Uint8Array(await r.arrayBuffer());
    return tipoImg(b) === 'image/png' && b.length <= MAX_FOTO ? { dados: em64(b) } : { falha: 'a foto veio inválida', so: true };
  } catch (e) { console.error('roblox', e.message); return { falha: 'o Roblox não respondeu' }; }
}
// devolve o resultado, ou null se a ferramenta não é daqui
export async function ferramentaSite(nome, a, env, origem) {
  if (nome === 'site_estado') { const v = await banco(env, 'ler'); return v ? { at: v.at, em: v.em } : { at: 0, em: 0 }; }
  if (nome === 'site_imagem') return nomeOk(a.nome) && typeof a.dados === 'string' && a.dados.length <= MAX_IMG ? banco(env, 'guardarImg', { nome: a.nome, dados: a.dados }) : { erro: 'Imagem inválida ou grande demais.' };
  if (nome === 'roblox_foto') return robloxFoto(a.usuario, env);
  if (nome !== 'site_enviar') return null;
  let d; try { d = typeof a.dados === 'string' && a.dados.length <= MAX_DADOS ? JSON.parse(a.dados) : null; } catch (e) { d = null; }
  if (!d || !Number.isSafeInteger(d.at) || d.at <= 0 || d.at > Date.now() + 3600e3 || !d.league || typeof d.league !== 'object') return { erro: 'Dados inválidos ou grandes demais.' };
  const league = Object.fromEntries(CHAVES.filter(k => d.league[k] !== undefined).map(k => [k, d.league[k]]));
  if (!Array.isArray(league.teams) || !league.teams.length || !league.results || !Object.keys(league.results).length) return { erro: 'Os dados vieram sem equipes ou sem resultados.' };
  if (!mercadoOk(d.mercado, league)) return { erro: 'Os dados do Fantasy vieram incompletos.' };
  let b; try { b = await base(env); } catch (e) { console.error('base', e.message); return { erro: 'Não consegui ler a cópia publicada na Vercel. Tente de novo em um minuto.' }; }
  return banco(env, 'enviar', { novo: { at: d.at, league, mercado: d.mercado }, base: b, forcar: a.forcar === true, origem });
}

/* ---- leitura pública ---- */
export async function rotaSite(req, env) {
  const p = new URL(req.url).pathname; if (!p.startsWith('/site/')) return null;
  const nada = () => new Response('Não encontrado', { status: 404, headers: { 'cache-control': 'no-store' } });
  if (req.method !== 'GET' && req.method !== 'HEAD') return nada();
  if (p.startsWith('/site/img/')) {
    const nome = p.slice(10), i = nomeOk(nome) ? await banco(env, 'img', { nome }) : null;
    return i ? new Response(i.dados, { headers: { 'content-type': i.tipo, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff', 'access-control-allow-origin': '*' } }) : nada();
  }
  const f = { '/site/copia.json': 'copia', '/site/mercado.json': 'mercado' }[p], v = f && await banco(env, 'ler');
  return v ? new Response(v[f], { headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-at': String(v.at) } }) : nada();
}
