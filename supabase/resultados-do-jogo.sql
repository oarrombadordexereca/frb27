-- =============================================================
--  FRB 2027 - Resultados do jogo (Roblox) como rascunho no painel
--  Cole tudo no Supabase > SQL Editor > New query > Run.
--  Pode rodar mais de uma vez: não apaga rascunhos nem troca a chave.
--
--  O jogo só consegue CRIAR rascunhos, e só com a chave dele. Ele não
--  lê, não apaga e não publica nada. Quem publica é o admin, no painel.
--  A chave aparece no painel (Resultados > Rascunhos do jogo).
-- =============================================================

create table if not exists public.game_results (
  id     text primary key,
  data   jsonb not null,
  status text not null default 'draft' check (status in ('draft', 'published', 'discarded')),
  at     timestamptz not null default now()
);

create table if not exists public.game_secret (
  id  int primary key default 1 check (id = 1),
  key text not null
);
insert into public.game_secret (id, key)
values (1, replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
on conflict (id) do nothing;

alter table public.game_results enable row level security;
alter table public.game_secret  enable row level security;
revoke all on public.game_results, public.game_secret from anon, authenticated;

-- Só administradores veem os rascunhos e marcam como publicado ou descartado
grant select, update (status) on public.game_results to authenticated;
drop policy if exists "game_results leitura admins" on public.game_results;
create policy "game_results leitura admins" on public.game_results
  for select to authenticated using (public.is_admin());
drop policy if exists "game_results update admins" on public.game_results;
create policy "game_results update admins" on public.game_results
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- O jogo manda ou atualiza um rascunho. Depois de publicado ou descartado, o rascunho não muda mais.
create or replace function public.game_result_push(p_key text, p_id text, p_data jsonb)
returns text language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.game_secret where id = 1 and key = p_key) then raise exception 'chave inválida'; end if;
  if p_id is null or length(p_id) not between 8 and 64 or jsonb_typeof(p_data) is distinct from 'object'
     or jsonb_typeof(p_data->'rows') is distinct from 'array' or length(p_data::text) > 100000 then
    raise exception 'resultado inválido';
  end if;
  if not exists (select 1 from public.game_results where id = p_id)
     and (select count(*) from public.game_results where status = 'draft') >= 200 then
    raise exception 'rascunhos demais no painel';
  end if;
  insert into public.game_results as g (id, data) values (p_id, p_data)
  on conflict (id) do update set data = excluded.data, at = now() where g.status = 'draft';
  return case when found then 'ok' else 'fechado' end;
end $$;
revoke all on function public.game_result_push(text, text, jsonb) from public;
grant execute on function public.game_result_push(text, text, jsonb) to anon, authenticated;

-- A chave do jogo, só para administradores (o painel mostra o botão de copiar)
create or replace function public.game_key()
returns text language sql security definer stable set search_path = public as $$
  select key from public.game_secret where id = 1 and public.is_admin();
$$;
revoke all on function public.game_key() from public, anon;
grant execute on function public.game_key() to authenticated;

select 'Pronto. Agora abra o painel do site > Resultados > Rascunhos do jogo e copie a chave.' as resultado;
