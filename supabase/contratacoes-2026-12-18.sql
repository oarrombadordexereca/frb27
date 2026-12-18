-- Novas contratações (18/12/2026) + nacionalidade da BYD = China.
-- Pode rodar mais de uma vez: se os pilotos já estiverem lá, não duplica.
update public.league
set data = (
  select jsonb_agg(
    case e->>'id'
      when 'byd' then jsonb_set(
        jsonb_set(e, '{cc}', '"CN"'),
        '{drivers}', coalesce(e->'drivers', '[]'::jsonb) || '[{"id":"arthurgiovany09","name":"Naosey","nick":"ARTHURGIOVANY09","photo":"","role":"R"}]'::jsonb)
      when 'stake' then jsonb_set(
        jsonb_set(e, '{drivers}', coalesce(e->'drivers', '[]'::jsonb) || '[{"id":"admiradorest","name":"Yuki","nick":"admiradorest","photo":"","role":"R"}]'::jsonb),
        '{engineers}', (
          select coalesce(jsonb_agg(case when lower(v #>> '{}') = 'alegames257play' then to_jsonb('Ale (alegames257play)'::text) else v end order by i), '[]'::jsonb)
          from jsonb_array_elements(coalesce(e->'engineers', '[]'::jsonb)) with ordinality as y(v, i)
        ) || case when exists (select 1 from jsonb_array_elements_text(coalesce(e->'engineers', '[]'::jsonb)) t where lower(t) like '%alegames257play%')
                  then '[]'::jsonb else '["Ale (alegames257play)"]'::jsonb end)
      when 'audi' then jsonb_set(e, '{drivers}', coalesce(e->'drivers', '[]'::jsonb) || '[{"id":"manugame2011","name":"Px","nick":"manugame_2011","photo":"","role":"R"}]'::jsonb)
      else e
    end
    order by o)
  from jsonb_array_elements(data) with ordinality as x(e, o)
),
at = now()
where key = 'teams'
  and not data @> '[{"drivers":[{"id":"arthurgiovany09"}]}]'::jsonb;

-- Confere
select e->>'id' as equipe, e->>'cc' as pais, e->'engineers' as engenheiros,
       (select string_agg((d->>'name') || ' (' || (d->>'role') || ')', ', ') from jsonb_array_elements(e->'drivers') d) as pilotos
from public.league, jsonb_array_elements(data) e
where key = 'teams' and e->>'id' in ('byd', 'stake', 'audi');
