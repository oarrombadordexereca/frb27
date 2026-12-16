-- =============================================================
--  FRB 2027 - configuração do banco (Supabase)
--  Cole tudo no Supabase > SQL Editor > New query > Run.
--  Antes de rodar, troque SEU-EMAIL@exemplo.com pelo(s) e-mail(s)
--  dos administradores da liga (última parte do arquivo).
-- =============================================================

-- Dados da liga: uma linha por bloco (results, fantasy, teams, news...)
create table if not exists public.league (
  key  text primary key,
  data jsonb not null,
  at   timestamptz not null default now()
);

-- Lista de administradores (só quem está aqui pode editar)
create table if not exists public.admins (
  email text primary key
);

-- Permissões de acesso (projetos novos do Supabase não liberam sozinhos)
grant usage on schema public to anon, authenticated;
grant select on public.league to anon, authenticated;
grant insert, update, delete on public.league to authenticated;

alter table public.league enable row level security;
alter table public.admins enable row level security;
-- A tabela admins não tem nenhuma política: ninguém consegue ler
-- nem mudar essa lista pelo site, só pelo painel do Supabase.

-- Diz se a conta logada é administradora
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- Todo mundo pode LER os dados da liga (o site é público)
drop policy if exists "league leitura publica" on public.league;
create policy "league leitura publica" on public.league
  for select using (true);

-- Só administradores podem GRAVAR
drop policy if exists "league insert admins" on public.league;
create policy "league insert admins" on public.league
  for insert to authenticated with check (public.is_admin());
drop policy if exists "league update admins" on public.league;
create policy "league update admins" on public.league
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "league delete admins" on public.league;
create policy "league delete admins" on public.league
  for delete to authenticated using (public.is_admin());

-- Imagens enviadas pelo painel (logos, fotos, notícias)
insert into storage.buckets (id, name, public)
values ('midia', 'midia', true)
on conflict (id) do update set public = true;

drop policy if exists "midia upload admins" on storage.objects;
create policy "midia upload admins" on storage.objects
  for insert to authenticated with check (bucket_id = 'midia' and public.is_admin());
drop policy if exists "midia update admins" on storage.objects;
create policy "midia update admins" on storage.objects
  for update to authenticated using (bucket_id = 'midia' and public.is_admin());
drop policy if exists "midia delete admins" on storage.objects;
create policy "midia delete admins" on storage.objects
  for delete to authenticated using (bucket_id = 'midia' and public.is_admin());

-- ===== ADMINISTRADORES =====
-- Troque pelo seu e-mail. Para mais admins, repita a linha com outro e-mail.
insert into public.admins (email) values ('SEU-EMAIL@exemplo.com') on conflict do nothing;
