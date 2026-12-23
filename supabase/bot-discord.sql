-- =============================================================
--  FRB 2027 - Bot do Discord (função frb-bot)
--  Tabelas internas do bot e o relógio que o acorda a cada 10 segundos.
--  Pode rodar mais de uma vez. Para desligar o bot:
--    select cron.unschedule('frb-bot');
-- =============================================================
create extension if not exists pg_cron;
create extension if not exists pg_net;

create table if not exists public.bot_secret (id int primary key default 1 check (id = 1), key text not null);
insert into public.bot_secret (id, key)
values (1, replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
on conflict (id) do nothing;

-- Última mensagem lida de cada canal
create table if not exists public.bot_cursor (channel text primary key, last_id text not null);

-- Uma linha por mensagem atendida: evita resposta dupla e limita spam. Não guarda o texto.
create table if not exists public.bot_replies (
  message_id text primary key,
  channel    text not null,
  author     text not null,
  status     text not null default 'claimed',
  at         timestamptz not null default now()
);
create index if not exists bot_replies_at on public.bot_replies (at);

-- Usuário do Discord -> usuário do Roblox, para o bot saber quem está falando.
-- Mudou o line-up? insert into public.bot_people values ('usuario_do_discord', 'NickDoRoblox') on conflict (discord) do update set nick = excluded.nick;
create table if not exists public.bot_people (discord text primary key, nick text not null);

alter table public.bot_people  enable row level security;
alter table public.bot_secret  enable row level security;
alter table public.bot_cursor  enable row level security;
alter table public.bot_replies enable row level security;
revoke all on public.bot_secret, public.bot_cursor, public.bot_replies, public.bot_people from anon, authenticated;
grant select, insert, update, delete on public.bot_secret, public.bot_cursor, public.bot_replies, public.bot_people to service_role;
-- O bot só lê os dados da liga (os mesmos que o site mostra)
grant select on public.league to service_role;

select cron.schedule('frb-bot', '10 seconds', $$
  select net.http_post(
    url := 'https://cgkrzigccgsgkonpelaf.supabase.co/functions/v1/frb-bot',
    headers := jsonb_build_object('content-type', 'application/json', 'x-bot-key', (select key from public.bot_secret where id = 1)),
    body := '{}'::jsonb, timeout_milliseconds := 8000)
$$);
select cron.schedule('frb-bot-limpeza', '17 6 * * *', $$
  delete from public.bot_replies where at < now() - interval '7 days';
  delete from cron.job_run_details where end_time < now() - interval '1 day';
$$);
