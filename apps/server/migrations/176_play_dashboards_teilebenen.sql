-- Play als Sammlung von Dashboards, Aufbau und Boards als Teilebenen der
-- Kampagne (D106, D107; REQ-409 vorgeschlagen).
--
-- 1. **Das Manifest einer Ebene**: `Layer.play` (welche Dashboards sie in
--    Play bringt: story, maps, boards, crafting, holdings) und
--    `Layer.takes` (welche Arten ohne genannte und ohne gewählte
--    Schreibebene in sie angelegt werden).
-- 2. **Die Kante `layerOf`** (Ebene → Kampagne): eine Teilebene gehört zu
--    genau einer Kampagne; deren `gm` und `co-gm` schreiben darin.
-- 3. **Jede Kampagne bekommt ihre zwei Teilebenen**, wenn sie sie nicht
--    hat: `ly_<kampagne>_structure` (Arcs, Kapitel, Sitzungen, Szenen;
--    bringt story und maps) und `ly_<kampagne>_boards` (Boards; bringt
--    boards), aufgeschaltet dicht unter der Ebene der Kampagne (−2, −3;
--    die Spielerebenen stehen bei −1). Neue Kampagnen bekommen sie beim
--    Anlegen (`POST /api/campaigns`).
-- 4. **Das Manifest wird einmal vorbelegt** (D107), nur wo `play` noch
--    fehlt: eine Ebene, die Rezepte oder Berufe hält, bringt crafting; eine,
--    die Ausbaustufen hält, bringt holdings. Danach gilt, was an der Ebene
--    steht — die Leitung ändert es auf der Ebenenseite.
--
-- **Umgehängt wird nichts.** Welche Artikel einer Kampagne in ihre
-- Teilebenen gehören, entscheidet ihre Leitung; für „Aus Nebel wacht…“ auf
-- dev tut es `scripts/teilebenen-einspielen.mjs` (mit Sicherung vorher).
-- Kein Artikel wird geändert ausser den neuen Ebenen und den Kampagnen, die
-- sie aufschalten; nichts wird entfernt. Nummer auf origin/preprod und in den
-- offenen Zweigen nachgesehen (175 ist #489).

-- 1. Das Manifest am Typ `Layer`.
update interface_def
   set schema = jsonb_set(schema::jsonb, '{properties,play}', '{"type":"array","items":{"type":"string"},"enum":["story","maps","boards","crafting","holdings"],"title":"In Play","description":"The dashboards this layer brings to Play while a campaign has it in play: story (arcs, sessions, scenes), boards, maps, crafting, holdings. Empty: it brings none.","facet":false}'::jsonb)::json
 where name = 'Layer'
   and jsonb_typeof(schema::jsonb -> 'properties') = 'object'
   and not ((schema::jsonb -> 'properties') ? 'play');

update interface_def
   set schema = jsonb_set(schema::jsonb, '{properties,takes}', '{"type":"array","items":{"type":"string"},"title":"New articles of","description":"Kinds of article that are created in this layer when nobody names or chooses another — a session in the campaign’s structure, a board in its boards. Subtypes count.","facet":false}'::jsonb)::json
 where name = 'Layer'
   and jsonb_typeof(schema::jsonb -> 'properties') = 'object'
   and not ((schema::jsonb -> 'properties') ? 'takes');

-- 2. Die Kante.
insert into relation_def (type, label, inverse_label, from_ifaces, to_ifaces, owned, cardinality, props, means)
select 'layerOf', 'Part of campaign', 'Part layers', '{Layer}'::text[], '{Campaign}'::text[], false, 'one', '{}'::jsonb,
       'A layer belongs to one campaign as a part of it — its structure (arcs, sessions, scenes) or its boards; the campaign lists its part layers. Its GM and co-GMs write in it.'
 where exists (select 1 from relation_def)
on conflict (type) do nothing;

-- 3. Die Teilebenen je Kampagne.
create temp table d106_teile on commit drop as
select c.entity_id as campaign,
       coalesce(nullif(btrim(i.payload->>'name'), ''), c.entity_id) as name,
       t.part, t.label, t.below, t.play, t.takes, t.text
  from component c
  left join component i on i.entity_id = c.entity_id and i.type = 'Identity'
  cross join (values
    ('structure', 'Structure', 2, '["story","maps"]'::jsonb, '["Story","Chapter","Session","Scene"]'::jsonb,
     'The structure of the campaign: its arcs, chapters, sessions and scenes. The GM and co-GMs edit what is in it; new arcs, sessions and scenes land here.'),
    ('boards', 'Boards', 3, '["boards"]'::jsonb, '["Board"]'::jsonb,
     'The boards of the campaign. The GM and co-GMs edit what is in it; new boards land here.')
  ) as t(part, label, below, play, takes, text)
 where c.type = '__meta'
   and c.payload->'interfaces'->>0 = 'Campaign'
   and not exists (select 1 from entity e where e.id = 'ly_' || c.entity_id || '_' || t.part);

create temp table d106_neu on commit drop as
select t.*,
       'ly_' || t.campaign || '_' || t.part as layer,
       'layer-' || lpad((coalesce((select max(substring(x.payload->>'id' from '^layer-(\d+)$')::int)
                                     from component x where x.type = 'Identity'), 0)
                         + row_number() over (order by t.name, t.campaign, t.part))::text, 4, '0') as nummer,
       -- Dicht unter der Ebene der Kampagne; ohne sie unter allem, was die Kampagne zeigt.
       coalesce((select case when (a.props->>'order') ~ '^-?\d+(\.\d+)?$' then (a.props->>'order')::numeric end
                   from relation a
                  where a.from_id = t.campaign and a.type = 'activates' and a.to_id = 'ly_' || t.campaign),
                100) - t.below as stufe
  from d106_teile t;

insert into entity(id) select layer from d106_neu;

insert into component(entity_id, type, payload)
select n.layer, k.type, k.payload
  from d106_neu n
  cross join lateral (values
    ('Identity',    jsonb_build_object('name', n.name || ' · ' || n.label, 'id', n.nummer, 'aliases', '[]'::jsonb)),
    ('Status',      jsonb_build_object('status', 'ready')),
    ('Description', jsonb_build_object('description', n.text)),
    ('Layer',       jsonb_build_object('kind', 'campaign', 'order', n.stufe, 'play', n.play, 'takes', n.takes)),
    ('__meta',      jsonb_build_object('interfaces', jsonb_build_array('Layer'), 'adhoc', '[]'::jsonb))
  ) as k(type, payload);

insert into relation(id, from_id, to_id, type, props, ord)
select n.layer || '~layerOf-' || n.campaign, n.layer, n.campaign, 'layerOf', '{}'::jsonb, 1
  from d106_neu n;

insert into relation(id, from_id, to_id, type, props, ord)
select n.campaign || '~activates-' || n.layer,
       n.campaign,
       n.layer,
       'activates',
       jsonb_build_object('order', n.stufe),
       coalesce((select max(x.ord) from relation x where x.from_id = n.campaign), 0)
         + row_number() over (partition by n.campaign order by n.part desc)
  from d106_neu n;

-- 4. Das Manifest einmal vorbelegen (D107): nur Ebenen ohne `play`.
create temp table d107_manifest on commit drop as
select l.entity_id as layer,
       jsonb_agg(distinct x.dash) as play
  from component l
  join relation r on r.to_id = l.entity_id and r.type = 'inLayer'
  join component m on m.entity_id = r.from_id and m.type = '__meta'
  cross join lateral (select case
           when m.payload->'interfaces'->>0 in ('Recipe', 'Trade') then 'crafting'
           when m.payload->'interfaces'->>0 = 'BuildingStage' then 'holdings'
         end as dash) x
 where l.type = 'Layer'
   and not (l.payload ? 'play')
   and x.dash is not null
 group by l.entity_id;

update component c
   set payload = c.payload || jsonb_build_object('play', m.play)
  from d107_manifest m
 where c.entity_id = m.layer and c.type = 'Layer';

-- Geändert heisst geschrieben: der Server liest den Bestand neu (`stempel`).
update entity set updated_at = now()
 where id in (select campaign from d106_neu)
    or id in (select layer from d106_neu)
    or id in (select layer from d107_manifest);

do $$
declare
  neu int;
  manifest int;
begin
  select count(*) into neu from d106_neu;
  select count(*) into manifest from d107_manifest;
  if neu > 0 then
    raise notice 'Teilebenen angelegt: % (Aufbau und Boards je Kampagne)', neu;
  end if;
  if manifest > 0 then
    raise notice 'Manifest vorbelegt für % Ebene(n) (crafting, holdings)', manifest;
  end if;
end $$;
