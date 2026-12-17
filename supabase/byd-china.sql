-- Corrige a nacionalidade da BYD para China (CN) no Supabase.
update public.league
set data = (
  select jsonb_agg(case when e->>'id' = 'byd' then jsonb_set(e, '{cc}', '"CN"') else e end order by o)
  from jsonb_array_elements(data) with ordinality as x(e, o)
),
at = now()
where key = 'teams';

-- Confere: deve mostrar CN
select e->>'id' as equipe, e->>'cc' as pais
from public.league, jsonb_array_elements(data) e
where key = 'teams' and e->>'id' = 'byd';
