-- Ausbau eines Gebäudes (T-479, REQ-397): die Strassenkarte der Allee.
-- Ein Ort trägt Stufe und Betrieb (`Place.stage`, `Place.business`), die
-- Stufen hängen mit `hasStage` an (Nummer, Kosten, Ertrag an der Kante),
-- die Optionen eines Bauplatzes mit `buildOption`. Das Element
-- `development` steht in der Kurzansicht und auf der Seite des Orts.
--
-- Nur, wo ein Register schon steht und das Feld oder die Kante noch fehlt;
-- was jemand im Register geändert hat, bleibt. Kein Artikel wird geändert,
-- nichts entfernt. Die Nummer ist auf origin/preprod und in den offenen
-- Zweigen nachgesehen (171 belegt #450).

update interface_def
   set schema = jsonb_set(schema::jsonb, '{properties,stage}', '{"type":"number","min":0,"max":10,"title":"Stage","description":"The stage this building is developed to. 0: an empty lot or a building not yet run. What each stage brings and costs is on the stages (has stage edges) of the place or of what it is run as."}'::jsonb)::json
 where name = 'Place'
   and jsonb_typeof(schema::jsonb -> 'properties') = 'object'
   and not ((schema::jsonb -> 'properties') ? 'stage');

update interface_def
   set schema = jsonb_set(schema::jsonb, '{properties,business}', '{"type":"string","format":"link","title":"Run as","target":{"interfaces":["Rule"]},"description":"What this building is run as — one of the build options of the lot, chosen by the group and confirmed by the GM. Its stages apply when the place has none of its own."}'::jsonb)::json
 where name = 'Place'
   and jsonb_typeof(schema::jsonb -> 'properties') = 'object'
   and not ((schema::jsonb -> 'properties') ? 'business');

insert into relation_def (type, label, inverse_label, from_ifaces, to_ifaces, owned, cardinality, props, means)
select 'hasStage', 'has stage', 'stage of building', '{Place,Rule}'::text[], '{Rule}'::text[], false, 'many',
       '{"type":"object","properties":{"level":{"type":"number","min":1,"max":10,"title":"Stage","description":"Which stage this is: 1 is what the building has once it is run."},"cost":{"type":"string","title":"Cost","description":"What developing to this stage costs: coins, materials, a mission — as text, the GM confirms."},"yield":{"type":"string","title":"Yield","description":"What the building brings in at this stage, as text (the inn: +2 gp an evening, rumours). Nothing is computed from it."}}}'::jsonb,
       'A building, or what a building is run as, has a stage: its text is the bonus, the edge says which stage, what developing to it costs and what it yields; the stage lists the buildings it belongs to.'
 where exists (select 1 from relation_def)
on conflict (type) do nothing;

insert into relation_def (type, label, inverse_label, from_ifaces, to_ifaces, owned, cardinality, props, means)
select 'buildOption', 'can become', 'possible at', '{Place}'::text[], '{Rule}'::text[], false, 'many',
       '{"type":"object","properties":{"cost":{"type":"string","title":"Cost","description":"What opening this business here costs, as text."}}}'::jsonb,
       'An empty lot can become a business — the group proposes one of its options, the GM confirms; the business lists the lots it is possible at.'
 where exists (select 1 from relation_def)
on conflict (type) do nothing;

-- Die Kurzansicht des Orts: dieselbe Zeile wie `quick` an `Place` in
-- `packages/registry/src/ansichten.ts` (`ansichten.test.ts` prüft es) — wo
-- sie noch steht, wie 052/127 sie brachten.
update interface_def i
   set views = jsonb_set(i.views::jsonb, '{quick}', v.wert)
  from (values
    ('Place', 'quick', '{"adjust":{"add":{"q-f":["Place.kind","Place.environment","Place.state"]},"extra":[{"id":"oq-dev","el":"development","pos":5}]}}'::jsonb)
  ) as v(art, ansicht, wert)
 where i.name = v.art
   and i.views::jsonb -> 'quick' = '{"adjust":{"add":{"q-f":["Place.kind","Place.environment","Place.state"]}}}'::jsonb;

-- Hat jemand die Kurzansicht geändert, kommt nur das Element dazu.
update interface_def
   set views = jsonb_set(views::jsonb, '{quick,adjust,extra}',
         coalesce(views::jsonb #> '{quick,adjust,extra}', '[]'::jsonb) || '[{"id":"oq-dev","el":"development","pos":5}]'::jsonb)
 where name = 'Place'
   and jsonb_typeof(views::jsonb #> '{quick,adjust}') = 'object'
   and not exists (select 1 from jsonb_array_elements(coalesce(views::jsonb #> '{quick,adjust,extra}', '[]'::jsonb)) e where e ->> 'id' = 'oq-dev');

-- Die Seite des Orts: das Element nach der Feldtabelle, Stufe und Betrieb nicht doppelt.
update interface_def d
   set views = jsonb_set(
         d.views::jsonb,
         '{full}',
         (select jsonb_agg(x.el order by x.ord)
            from (
              select case when e.el ->> 'id' = 'o-f' and not (e.el ? 'except')
                          then e.el || '{"except":["Place.stage","Place.business"]}'::jsonb
                          else e.el end as el,
                     e.ord::numeric as ord
                from jsonb_array_elements(d.views::jsonb -> 'full') with ordinality as e(el, ord)
              union all
              select '{"id":"o-dev","el":"development"}'::jsonb,
                     coalesce((select f.ord from jsonb_array_elements(d.views::jsonb -> 'full') with ordinality as f(el, ord) where f.el ->> 'id' = 'o-f'), 0) + 0.5
            ) x)
       )
 where d.name = 'Place'
   and jsonb_typeof(d.views::jsonb -> 'full') = 'array'
   and not exists (select 1 from jsonb_array_elements(d.views::jsonb -> 'full') e where e ->> 'id' = 'o-dev');
