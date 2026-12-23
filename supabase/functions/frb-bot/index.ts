// Supabase Edge Function: frb-bot
// O pg_cron chama esta função a cada poucos segundos (supabase/bot-discord.sql). Ela lê as mensagens novas do
// chat geral e do canal de comandos e responde a quem marcou o bot ou usou um comando.
// Não usa IA: as respostas saem de reply.ts, com os dados do site (league.ts).
// Segredo (Supabase > Edge Functions > Secrets): DISCORD_BOT_TOKEN.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { build, type League, SITE } from './league.ts';
import { chat, cleanText, clip, command, isMention, type Msg } from './reply.ts';

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

const API = 'https://discord.com/api/v10';
const BOT = '1585343796789510227';
const CHANNELS = ['1575147329298628729', '1575147330468978801']; // geral, bot-commands
const TOKEN = (Deno.env.get('DISCORD_BOT_TOKEN') || '').trim().replace(/^Bot\s+/i, '');
const USER_PER_MIN = 4, ALL_PER_MIN = 15, MAX_AGE = 5 * 60_000;

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

const discord = (path: string, init: RequestInit = {}) =>
  fetch(API + path, { ...init, signal: AbortSignal.timeout(10_000), headers: { authorization: 'Bot ' + TOKEN, 'content-type': 'application/json' } });
const must = <T>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data; };
const newer = (a: Msg, b: Msg) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1);
const sentAt = (id: string) => Number(BigInt(id) >> 22n) + 1420070400000;

let cache: { at: number; league: League } | null = null;
async function league(): Promise<League> {
  if (cache && Date.now() - cache.at < 60_000) return cache.league;
  const js = await fetch(SITE + '/data.js', { signal: AbortSignal.timeout(10_000) }).then(r => { if (!r.ok) throw new Error('data.js ' + r.status); return r.text(); });
  const base = JSON.parse(js.slice(js.indexOf('{', js.indexOf('window.FRB')), js.lastIndexOf('}') + 1));
  const rows = must(await db.from('league').select('key,data').in('key', ['results', 'fantasy', 'track', 'teams', 'dates']));
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  cache = { at: Date.now(), league: build(base, rows || [], today) };
  return cache.league;
}

async function count(since: number, user?: string) {
  let q = db.from('bot_replies').select('*', { count: 'exact', head: true }).gte('at', new Date(Date.now() - since).toISOString());
  if (user) q = q.eq('author', user);
  const { count: n, error } = await q;
  if (error) throw new Error(error.message);
  return n ?? 0;
}

// As últimas mensagens do canal: servem para entender a conversa e não repetir piada. Nada disso é guardado.
async function recent(ch: string): Promise<Msg[]> {
  const r = await discord(`/channels/${ch}/messages?limit=100`).catch(() => null);
  return r?.ok ? await r.json() : [];
}

// Quem é quem: usuário do Discord -> usuário do Roblox (tabela bot_people, copiada das escalações oficiais).
let people: { at: number; nick: Map<string, string> } | null = null;
async function nicks() {
  if (people && Date.now() - people.at < 600_000) return people.nick;
  const rows = must(await db.from('bot_people').select('discord,nick')) || [];
  people = { at: Date.now(), nick: new Map(rows.map(r => [r.discord, r.nick])) };
  return people.nick;
}

async function handle(ch: string, m: Msg) {
  const text = cleanText(m, BOT), mention = isMention(m, BOT);
  if (!mention && !/^![a-zà-ú]/i.test(text)) return;
  const L = await league(), nick = await nicks(), nickOf = (u: { username?: string }) => nick.get(u.username || '') || '';
  const last = mention || /^!piada|^!palpite/i.test(text) ? await recent(ch) : [], mine = nickOf(m.author).toLowerCase();
  const cx = {
    rnd: Math.random,
    recent: last.filter(x => x.author.id === BOT).map(x => x.content).join('\n'),
    reply: m.referenced_message?.content || '',
    history: last.filter(x => BigInt(x.id) < BigInt(m.id) && sentAt(m.id) - sentAt(x.id) < 10 * 60_000).slice(0, 8).map(x => x.content),
    me: mine ? L.pilotos.find(p => p.nick.toLowerCase() === mine) || null : null,
  };
  const cmd = command(text, L, cx);
  if (!cmd && !mention) return;
  if (await count(60_000, m.author.id) >= USER_PER_MIN || await count(60_000) >= ALL_PER_MIN) return;
  // A chave primária garante uma resposta só, mesmo com duas execuções ao mesmo tempo.
  const claim = await db.from('bot_replies').insert({ message_id: m.id, channel: ch, author: m.author.id });
  if (claim.error) { if (claim.error.code === '23505') return; throw new Error(claim.error.message); }
  const out = cmd ?? chat(m, BOT, L, cx, nickOf);
  let status = 'sent';
  if (!out) status = 'ignored';
  else {
    const r = await discord(`/channels/${ch}/messages`, { method: 'POST', body: JSON.stringify({ content: clip(out), flags: 4, message_reference: { message_id: m.id, fail_if_not_exists: false }, allowed_mentions: { parse: [], replied_user: true } }) });
    if (!r.ok) { status = 'error_' + r.status; console.error('discord', r.status, (await r.text()).slice(0, 200)); }
  }
  must(await db.from('bot_replies').update({ status }).eq('message_id', m.id));
}

async function poll(ch: string) {
  const row = must(await db.from('bot_cursor').select('last_id').eq('channel', ch).maybeSingle());
  const r = await discord(`/channels/${ch}/messages?` + (row ? `after=${row.last_id}&limit=100` : 'limit=1'));
  if (!r.ok) { console.error('leitura', ch, r.status); return; }
  const list = ((await r.json()) as Msg[]).sort(newer);
  if (!list.length) return;
  // Na primeira vez só marca onde está, sem responder mensagens antigas.
  must(await db.from('bot_cursor').upsert({ channel: ch, last_id: list[list.length - 1].id }));
  if (!row) return;
  for (const m of list) {
    if (m.author.bot || Date.now() - sentAt(m.id) > MAX_AGE) continue;
    try { await handle(ch, m); } catch (e) { console.error('mensagem', m.id, e instanceof Error ? e.message : e); }
  }
}

Deno.serve(async req => {
  const { data } = await db.from('bot_secret').select('key').eq('id', 1).maybeSingle();
  if (!data?.key || req.headers.get('x-bot-key') !== data.key) return new Response('não autorizado', { status: 401 });
  if (new URL(req.url).searchParams.has('check')) {
    const L = await league();
    return Response.json({ token: !!TOKEN, equipes: L.equipes.length, pilotos: L.pilotos.length, clima: L.clima() });
  }
  if (!TOKEN) return Response.json({ off: 'falta DISCORD_BOT_TOKEN' });
  EdgeRuntime.waitUntil(Promise.all(CHANNELS.map(c => poll(c).catch(e => console.error('canal', c, e instanceof Error ? e.message : e)))));
  return Response.json({ ok: true });
});
