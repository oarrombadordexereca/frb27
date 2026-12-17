-- =============================================================
--  FRB 2027 - Votação "Piloto do Dia"
--  Cole tudo no Supabase > SQL Editor > New query > Run.
--  No fim aparece uma linha com a CHAVE: copie e coloque na Vercel
--  (Settings > Environment Variables) com o nome VOTE_KEY.
--
--  Ninguém lê nem grava essas tabelas direto pelo site. Só a função
--  /api/piloto-do-dia da Vercel (que sabe a chave) consegue abrir a
--  votação e registrar votos. Assim o IP de quem vota vem da Vercel e
--  não dá para inventar um IP ou votar de fora do site.
-- =============================================================

-- Uma votação por corrida (r1, r2...). Os 5 candidatos ficam gravados
-- quando a votação abre, então ninguém troca a lista depois.
create table if not exists public.dotd_polls (
  race       text primary key,
  candidates jsonb not null,
  opens_at   timestamptz not null default now(),
  closes_at  timestamptz not null
);

-- Um voto por linha.
create table if not exists public.dotd_votes (
  id     bigserial primary key,
  race   text not null references public.dotd_polls(race) on delete cascade,
  driver text not null,
  at     timestamptz not null default now()
);
create index if not exists dotd_votes_race on public.dotd_votes(race);

-- "Marcas" de quem já votou: IP (com hash, o IP real não fica salvo) e
-- dispositivo (id do navegador + cookie). Cada marca só vale uma vez por corrida.
create table if not exists public.dotd_marks (
  race text not null references public.dotd_polls(race) on delete cascade,
  mark text not null,
  primary key (race, mark)
);

-- Chave secreta que a Vercel usa para falar com o banco.
create table if not exists public.dotd_secret (
  id  int primary key default 1 check (id = 1),
  key text not null
);
insert into public.dotd_secret (id, key)
values (1, replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
on conflict (id) do nothing;

-- Tranca tudo: RLS ligado e nenhuma política = ninguém acessa pelo site.
alter table public.dotd_polls  enable row level security;
alter table public.dotd_votes  enable row level security;
alter table public.dotd_marks  enable row level security;
alter table public.dotd_secret enable row level security;
revoke all on public.dotd_polls, public.dotd_votes, public.dotd_marks, public.dotd_secret from anon, authenticated;

create or replace function public.dotd_ok(p_key text)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.dotd_secret where id = 1 and key = p_key);
$$;
revoke all on function public.dotd_ok(text) from public, anon, authenticated;

-- Estado de uma votação: candidatos, prazo, votos por piloto e se essa
-- pessoa (pelas marcas) já votou. Abre a votação se p_open vier preenchido.
create or replace function public.dotd_state(p_key text, p_race text, p_marks text[], p_open jsonb default null, p_hours int default 24)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_poll public.dotd_polls; v_counts jsonb; v_voted boolean;
begin
  if not public.dotd_ok(p_key) then raise exception 'chave inválida'; end if;
  if p_open is not null and jsonb_typeof(p_open) = 'array' and jsonb_array_length(p_open) between 2 and 5 then
    insert into public.dotd_polls (race, candidates, closes_at)
    values (p_race, p_open, now() + make_interval(hours => greatest(1, least(p_hours, 72))))
    on conflict (race) do nothing;
  end if;
  select * into v_poll from public.dotd_polls where race = p_race;
  if not found then return null; end if;
  select coalesce(jsonb_object_agg(driver, n), '{}'::jsonb) into v_counts
    from (select driver, count(*) n from public.dotd_votes where race = p_race group by driver) c;
  select exists (select 1 from public.dotd_marks where race = p_race and mark = any(coalesce(p_marks, '{}'))) into v_voted;
  return jsonb_build_object(
    'race', v_poll.race, 'candidates', v_poll.candidates,
    'opens', v_poll.opens_at, 'closes', v_poll.closes_at, 'now', now(),
    'open', now() < v_poll.closes_at, 'votes', v_counts, 'voted', v_voted);
end $$;
revoke all on function public.dotd_state(text, text, text[], jsonb, int) from public;
grant execute on function public.dotd_state(text, text, text[], jsonb, int) to anon, authenticated;

-- Registra um voto. Respostas: ok, fechada, repetido, invalido.
create or replace function public.dotd_vote(p_key text, p_race text, p_driver text, p_marks text[])
returns text language plpgsql security definer set search_path = public as $$
declare v_poll public.dotd_polls; m text;
begin
  if not public.dotd_ok(p_key) then raise exception 'chave inválida'; end if;
  if coalesce(array_length(p_marks, 1), 0) = 0 then return 'invalido'; end if;
  select * into v_poll from public.dotd_polls where race = p_race;
  if not found or now() >= v_poll.closes_at then return 'fechada'; end if;
  if not exists (select 1 from jsonb_array_elements(v_poll.candidates) c where c->>'d' = p_driver) then return 'invalido'; end if;
  begin
    foreach m in array p_marks loop
      insert into public.dotd_marks (race, mark) values (p_race, m);
    end loop;
  exception when unique_violation then
    return 'repetido';
  end;
  insert into public.dotd_votes (race, driver) values (p_race, p_driver);
  return 'ok';
end $$;
revoke all on function public.dotd_vote(text, text, text, text[]) from public;
grant execute on function public.dotd_vote(text, text, text, text[]) to anon, authenticated;

-- ===== COPIE A CHAVE ABAIXO PARA A VERCEL (VOTE_KEY) =====
select key as "VOTE_KEY (cole na Vercel)" from public.dotd_secret;
