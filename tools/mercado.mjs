#!/usr/bin/env node
/* Grava mercado.json: calendário, resultados e ratings que o servidor do FRB Fantasy (Cloudflare) lê.
   Abre o próprio index.html, com o copia.json atual, e guarda o que mercadoDados() devolve. Assim os números
   são sempre os mesmos do site. Rode depois de tools/copia.py, antes de publicar.
   Uso: node tools/mercado.mjs      (precisa do Playwright) */
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const RAIZ = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const TIPO = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
const srv = createServer(async (q, r) => {
  const f = path.join(RAIZ, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  try { if (!f.startsWith(RAIZ + path.sep)) throw 0; const b = await readFile(f); r.writeHead(200, { 'content-type': TIPO[path.extname(f)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); }
}).listen(0, '127.0.0.1');
await new Promise(ok => srv.once('listening', ok));
const base = `http://127.0.0.1:${srv.address().port}`, nav = await chromium.launch();
try {
  const p = await nav.newPage(), erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.route('**/*', x => x.request().url().startsWith(base) ? x.continue() : x.abort());
  const copia = p.waitForResponse(x => x.url().endsWith('/copia.json'));
  await p.goto(base + '/index.html'); if (!(await copia).ok()) throw new Error('copia.json não carregou');
  const at = JSON.parse(await readFile(path.join(RAIZ, 'copia.json'), 'utf8')).at;
  await p.waitForFunction(a => window.FRB_SITE && FRB_SITE.versao() === a, at);
  const d = await p.evaluate(() => FRB_SITE.mercado());
  if (erros.length) throw new Error('o site abriu com erro: ' + erros[0]);
  if (!d.eventos.length || !d.ativos.p.length || !Object.keys(d.ratings).length) throw new Error('faltam dados');
  await writeFile(path.join(RAIZ, 'mercado.json'), JSON.stringify(d) + '\n');
  console.log(JSON.stringify({ sessoes: Object.values(d.res).reduce((s, e) => s + Object.keys(e).filter(k => k !== 'fl').length, 0), pilotos: d.ativos.p.length }));
} finally { await nav.close(); srv.close(); }
