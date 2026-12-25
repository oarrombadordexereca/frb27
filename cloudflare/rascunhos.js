/* Rascunhos de resultado: o jogo (Roblox) manda o resultado de cada sessão para cá e o painel do site do Claude lê.
   Nada daqui vai para o site ou para o mercado.json: quem publica é a organização, no painel.
   - POST /jogo           o jogo cria ou atualiza um rascunho (cabeçalho x-chave)
   - POST /mcp/<chave>    conector do Claude (protocolo MCP), com que o painel lista e marca os rascunhos
   A página do Claude não acessa outros sites, então ela chega aqui pelo conector da conta de quem abre o painel. */

import { TOOLS_SITE, ferramentaSite } from './site.js';

// Resumo SHA-256 da chave do jogo (64 letras e números sorteados). A chave fica em ServerStorage > FRB_SiteKey, no Studio.
// Para trocar: sorteie outra, ponha no Studio, no endereço do conector, e o resumo dela aqui.
const CHAVE_SHA256 = 'a1c2277d0b57e0e3b0b2298943418c9a4c198d2b260763dd88c9064f76727874';
const MAX = 100000, MAX_RASCUNHOS = 200, SITUACOES = ['draft', 'published', 'discarded'];

async function chaveOk(k) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(k || ''))));
  let d = 0; h.forEach((b, i) => { d |= b ^ parseInt(CHAVE_SHA256.substr(i * 2, 2), 16); }); return d === 0;
}

/* ---- banco: roda dentro do Durable Object, numa instância só dos rascunhos ---- */
export const BANCO = {
  receber(sql, { id, data }, agora) {
    const antes = sql.exec('SELECT st FROM rascunho WHERE id = ?', id).toArray()[0];
    if (antes && antes.st !== 'draft') return { r: 'fechado' }; // publicado ou descartado: não muda mais
    if (!antes && sql.exec("SELECT count(*) AS n FROM rascunho WHERE st = 'draft'").one().n >= MAX_RASCUNHOS) return { erro: 'Rascunhos demais no painel.' };
    sql.exec("DELETE FROM rascunho WHERE st <> 'draft' AND em < ?", agora - 180 * 864e5);
    sql.exec('INSERT INTO rascunho (id, data, em) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data, em = excluded.em', id, JSON.stringify(data), agora);
    return { r: 'ok' };
  },
  listar(sql) { return { rascunhos: sql.exec("SELECT id, data, em FROM rascunho WHERE st = 'draft' ORDER BY em DESC LIMIT 60").toArray().map(x => ({ id: x.id, data: JSON.parse(x.data), at: x.em })) }; },
  marcar(sql, { ids, situacao }) {
    let n = 0; ids.forEach(id => { n += sql.exec('UPDATE rascunho SET st = ? WHERE id = ? RETURNING id', situacao, id).toArray().length; });
    return { marcados: n };
  }
};
export function rascunho(sql, op, arg) {
  sql.exec("CREATE TABLE IF NOT EXISTS rascunho (id TEXT PRIMARY KEY, data TEXT NOT NULL, st TEXT NOT NULL DEFAULT 'draft', em INTEGER NOT NULL)");
  return BANCO[op](sql, arg, Date.now());
}

const json = (o, status = 200) => Response.json(o, { status, headers: { 'cache-control': 'no-store' } });
const idOk = id => typeof id === 'string' && /^[\w-]{8,64}$/.test(id);

/* ---- o jogo manda ---- */
async function doJogo(req, banco) {
  if (!await chaveOk(req.headers.get('x-chave'))) return json({ erro: 'Chave inválida.' }, 403);
  const tx = await req.text(); if (tx.length > MAX) return json({ erro: 'Resultado grande demais.' }, 413);
  let b; try { b = JSON.parse(tx); } catch (e) { return json({ erro: 'Pedido inválido.' }, 400); }
  const d = b && b.data;
  if (!idOk(b && b.id) || !d || typeof d !== 'object' || typeof d.sess !== 'string' || !Array.isArray(d.rows)) return json({ erro: 'Resultado inválido.' }, 400);
  const r = await banco('receber', { id: b.id, data: d }); return json(r, r.erro ? 409 : 200);
}

/* ---- o painel lê, pelo conector ---- */
const TOOLS = [
  { name: 'rascunhos_listar', title: 'Listar rascunhos do jogo', description: 'Lista os resultados que o jogo do Roblox mandou e que ainda não foram publicados nem descartados.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true, openWorldHint: false } },
  { name: 'rascunhos_marcar', title: 'Marcar rascunhos do jogo', description: 'Tira rascunhos da lista (published ou discarded) ou devolve para ela (draft). Não publica nada no site.',
    inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 20 }, situacao: { type: 'string', enum: SITUACOES } }, required: ['ids', 'situacao'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } }
];
const VERSOES = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
async function mensagem(m, banco, site) {
  if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Pedido inválido.' } };
  if (m.id === undefined || m.id === null) return null; // aviso: não tem resposta
  const ok = result => ({ jsonrpc: '2.0', id: m.id, result }), erro = (code, message) => ({ jsonrpc: '2.0', id: m.id, error: { code, message } }), p = m.params || {};
  if (m.method === 'initialize') return ok({ protocolVersion: VERSOES.includes(p.protocolVersion) ? p.protocolVersion : VERSOES[0], capabilities: { tools: {} }, serverInfo: { name: 'jogo-frb', title: 'Jogo FRB', version: '1.1.0' } });
  if (m.method === 'ping') return ok({});
  if (m.method === 'tools/list') return ok({ tools: [...TOOLS, ...TOOLS_SITE] });
  if (m.method !== 'tools/call') return erro(-32601, 'Método desconhecido.');
  const a = p.arguments || {}; let r;
  if (p.name === 'rascunhos_listar') r = await banco('listar');
  else if (p.name === 'rascunhos_marcar') {
    if (!Array.isArray(a.ids) || !a.ids.length || a.ids.length > 20 || !a.ids.every(idOk) || !SITUACOES.includes(a.situacao)) return ok({ content: [{ type: 'text', text: 'Pedido inválido.' }], isError: true });
    r = await banco('marcar', { ids: a.ids, situacao: a.situacao });
  } else {
    r = await site(p.name, a); if (!r) return erro(-32602, 'Ferramenta desconhecida.');
    if (r.erro) return ok({ content: [{ type: 'text', text: r.erro }], isError: true });
  }
  return ok({ content: [{ type: 'text', text: JSON.stringify(r) }], structuredContent: r });
}
async function doConector(req, chave, banco, site) {
  if (!await chaveOk(chave)) return new Response('Não encontrado', { status: 404 });
  if (req.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } });
  let b; try { b = JSON.parse(await req.text()); } catch (e) { return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON inválido.' } }, 400); }
  if (Array.isArray(b)) { const L = (await Promise.all(b.slice(0, 20).map(m => mensagem(m, banco, site)))).filter(Boolean); return L.length ? json(L) : new Response(null, { status: 202 }); }
  const r = await mensagem(b, banco, site); return r ? json(r) : new Response(null, { status: 202 });
}

// devolve a resposta, ou null se o endereço não é dos rascunhos
export async function rotaRascunhos(req, env) {
  const u = new URL(req.url), p = u.pathname, banco = (op, arg) => env.LIGA.get(env.LIGA.idFromName('rascunhos')).rascunho(op, arg);
  if (p === '/jogo' && req.method === 'POST') return doJogo(req, banco);
  if (p.startsWith('/mcp/')) return doConector(req, p.slice(5), banco, (nome, a) => ferramentaSite(nome, a, env, u.origin));
  return null;
}
