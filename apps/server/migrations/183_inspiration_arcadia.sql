-- Inspiration nach Arcadia (REQ-407, Hausregel der Leitung, 2.12.2026):
-- ein Regelsystem „Inspiration" mit der Mechanik „Inspiration (Arcadia)".
--
-- 1. Register: dieselben Zeilen wie in `packages/registry` —
--    `RuleMechanic.method` kennt `inspiration`; `Vitals` trägt Punkte,
--    Potenz, das offene Angebot und die verbrauchte Legendäre Aktion;
--    `Campaign` sagt, was der Sitzungsbeginn tut und ob die Legendäre
--    Aktion frei ist.
-- 2. Bestand: nichts. Die Ebenen legt der Start an, wenn sie fehlen
--    (`regelsystemeNachziehen`, START_LAYERS). Aufgeschaltet wird nichts:
--    ohne die Ebene bleibt das Häkchen der Grundregeln.
--
-- Nichts fällt weg. Nummer: 181 ist die letzte auf preprod, 182 bleibt dem
-- parallelen Zweig für Play frei.

update interface_def
   set schema = '{"type": "object", "properties": {"method": {"type": "string", "title": "Mechanic", "enum": ["weight", "slots", "grid", "shapes", "crafting", "recipeLearning", "inspiration"], "description": "What the app runs for this mechanic: weight, slots, the grid, default shapes for items, crafting with recipes, learning recipes (common ones known from the start, others taught), or inspiration after Arcadia (points and potency)."}}}'::jsonb
 where name = 'RuleMechanic';

update interface_def
   set schema = (
         schema::jsonb || jsonb_build_object('properties', (schema::jsonb -> 'properties') || '{
           "inspirationPoints":{"type":"number","title":"Inspiration points","min":0,"glossary":"Inspiration","description":"Inspiration points held now, at most the proficiency bonus. Spent in Play › Inspiration."},
           "inspirationPotency":{"type":"number","title":"Inspiration potency","min":0,"description":"Potency to give to another character, where it becomes an inspiration point. One per session."},
           "potencyOffer":{"type":"string","format":"link","target":{"interfaces":["Creature"]},"title":"Potency offered to","description":"The character this one’s potency is offered to, until the GM confirms or vetoes it."},
           "legendaryActionUsed":{"type":"boolean","title":"Legendary action used","description":"Inspiration (Arcadia): the legendary action was taken and comes back after a long rest."}
         }'::jsonb)
       )
 where name = 'Vitals'
   and schema::jsonb #> '{properties,inspirationPoints}' is null;

update interface_def
   set schema = (
         schema::jsonb || jsonb_build_object('properties', (schema::jsonb -> 'properties') || '{
           "inspirationStart":{"type":"string","title":"Inspiration at session start","enum":["reset","carry"],"default":"reset","description":"With Inspiration (Arcadia): reset — every character starts the session with one inspiration point; carry — one more, up to the proficiency bonus. Potency is always one."},
           "inspirationLegendary":{"type":"string","title":"Inspiration: legendary action","enum":["off","on"],"default":"off","description":"With Inspiration (Arcadia): whether characters may spend inspiration and a reaction for an extra action at the end of a turn, once per long rest."}
         }'::jsonb)
       )
 where name = 'Campaign'
   and schema::jsonb #> '{properties,inspirationStart}' is null;

-- 3. `Layer.play` kennt das Dashboard `inspiration` (Play › Inspiration).
update interface_def
   set schema = jsonb_set(schema::jsonb, '{properties,play}', '{"type":"array","items":{"type":"string"},"enum":["story","maps","boards","crafting","holdings","inspiration"],"title":"In Play","description":"The dashboards this layer brings to Play while a campaign has it in play: story (arcs, sessions, scenes), boards, maps, crafting, holdings, inspiration. Empty: it brings none.","facet":false}'::jsonb)::json
 where name = 'Layer'
   and (schema::jsonb -> 'properties') ? 'play';
