-- CEOs e chefes de equipe com usuário do Roblox (19/12/2026).
-- Mesma pessoa nos dois cargos = uma entrada só, com os 2 cargos.
-- Depois de rodar: painel da Vercel > Equipes > "Atualizar skins de todos" para baixar as fotos do Roblox.
-- Pode rodar mais de uma vez: só preenche equipes que ainda não têm a lista de CEO/chefe.
with m(id, staff) as (values
  ('stake', '[{"id": "s-minecraft123zbk1", "name": "Slow", "nick": "minecraft123zbk1", "photo": "", "roles": ["ceo", "chief"]}]'::jsonb),
  ('michael', '[{"id": "s-vectinxx", "name": "Michael", "nick": "VECTINxx", "photo": "", "roles": ["ceo", "chief"]}]'::jsonb),
  ('aston', '[{"id": "s-coronel3348", "name": "Martins", "nick": "Coronel3348", "photo": "", "roles": ["ceo"]}, {"id": "s-jllmath", "name": "jllmath", "nick": "jllmath", "photo": "", "roles": ["chief"]}]'::jsonb),
  ('williams', '[{"id": "s-duduleone_25", "name": "Dudu Leone", "nick": "DuduLeone_25", "photo": "", "roles": ["ceo"]}, {"id": "s-azpead", "name": "AZPEAD", "nick": "AZPEAD", "photo": "", "roles": ["chief"]}]'::jsonb),
  ('sierra', '[{"id": "s-creeperbrasil1900", "name": "Pavezao", "nick": "creeperbrasil1900", "photo": "", "roles": ["ceo", "chief"]}]'::jsonb),
  ('velkyn', '[{"id": "s-vini77_spfc", "name": "Vinini", "nick": "vini77_spfc", "photo": "", "roles": ["ceo", "chief"]}]'::jsonb),
  ('mercedes', '[{"id": "s-gabriex_f1", "name": "Gabriex", "nick": "gabriex_f1", "photo": "", "roles": ["ceo", "chief"]}]'::jsonb),
  ('ferrari', '[{"id": "s-brunogamer112458", "name": "Bruno Silva", "nick": "BrunoGamer112458", "photo": "", "roles": ["ceo", "chief"]}]'::jsonb),
  ('honda', '[{"id": "s-david021ma", "name": "Luk", "nick": "david021ma", "photo": "", "roles": ["ceo", "chief"]}]'::jsonb),
  ('apx', '[{"id": "s-m4th35801", "name": "Matheus Leao", "nick": "M4TH35801", "photo": "", "roles": ["ceo"]}, {"id": "s-juliovictor", "name": "Julio Victor", "nick": "juliovictor", "photo": "", "roles": ["chief"]}]'::jsonb),
  ('byd', '[{"id": "s-aspectiorr", "name": "Clock", "nick": "Aspectiorr", "photo": "", "roles": ["ceo"]}, {"id": "s-divinity20773813", "name": "Divinity", "nick": "Divinity20773813", "photo": "", "roles": ["chief"]}]'::jsonb),
  ('porsche', '[{"id": "s-mabas00", "name": "Mabaso", "nick": "Mabas00", "photo": "", "roles": ["ceo"]}, {"id": "s-iuriamorim", "name": "Iuri Amorim", "nick": "iuriamorim", "photo": "", "roles": ["chief"]}]'::jsonb),
  ('audi', '[{"id": "s-alfreomacarrao1234", "name": "Alfreo", "nick": "alfreomacarrao1234", "photo": "", "roles": ["ceo"]}, {"id": "s-86vini2d", "name": "Vini Ferro", "nick": "86vini2d", "photo": "", "roles": ["chief"]}]'::jsonb)
)
update public.league
set data = (
  select jsonb_agg(
    case when m.id is not null and coalesce(jsonb_array_length(e->'staff'), 0) = 0 then
      e || jsonb_build_object(
        'staff', m.staff,
        'ceo',   (select coalesce(string_agg(x->>'name', ' / '), '') from jsonb_array_elements(m.staff) x where x->'roles' ? 'ceo'),
        'chief', (select coalesce(string_agg(x->>'name', ' / '), '') from jsonb_array_elements(m.staff) x where x->'roles' ? 'chief'))
    else e end
    order by o)
  from jsonb_array_elements(data) with ordinality as y(e, o)
  left join m on m.id = y.e->>'id'
),
at = now()
where key = 'teams';

-- Confere
select e->>'id' as equipe, e->>'ceo' as ceo, e->>'chief' as chefe,
       (select string_agg((x->>'name') || ' @' || (x->>'nick') || ' [' || (select string_agg(r, ' & ') from jsonb_array_elements_text(x->'roles') r) || ']', ', ') from jsonb_array_elements(e->'staff') x) as direcao
from public.league, jsonb_array_elements(data) e
where key = 'teams';
