-- Inspiration nach Arcadia, Einstellungen (REQ-410, Leitung 2.12.2026):
-- Sitzungsbeginn von selbst oder per Knopf, eine Grenze der Punkte, und das
-- Inspiration-Widget auf einem Board.
--
-- 1. `Campaign.inspirationAuto` (`manual` · `session`) und
--    `Campaign.inspirationMax` (leer: Übungsbonus, 0: keine Grenze).
-- 2. `placed.props.widget` (`inspiration`): eine Kante des Boards auf sich
--    selbst, die ein Werkzeug zeigt — wie Abfrage und Struktur.
--
-- Dieselben Zeilen wie in `packages/registry`, nur wo sie fehlen. Kein
-- Artikel wird geändert, nichts entfernt. Nummer: 186 ist die letzte auf
-- preprod.

update interface_def
   set schema = (
         schema::jsonb || jsonb_build_object('properties', (schema::jsonb -> 'properties') || '{
           "inspirationAuto":{"type":"string","title":"Inspiration: session start","enum":["manual","session"],"default":"manual","description":"With Inspiration (Arcadia): manual — the GM presses Start session; session — it happens by itself once a session of this campaign is running at the table (a map, scene or fight set), once per session."},
           "inspirationMax":{"type":"number","title":"Inspiration: maximum points","min":0,"description":"With Inspiration (Arcadia): the most inspiration points a character may hold. Empty: their proficiency bonus; 0: no maximum."}
         }'::jsonb)
       )
 where name = 'Campaign'
   and schema::jsonb #> '{properties,inspirationAuto}' is null;

update relation_def
   set props = jsonb_set(props::jsonb, '{properties,widget}', '{"type":"string","title":"Widget","enum":["inspiration"],"description":"Widget card (REQ-410): a tool instead of an article — inspiration shows the party’s inspiration points and potency for the GM to hand out."}'::jsonb)
 where type = 'placed'
   and jsonb_typeof(props::jsonb -> 'properties') = 'object'
   and props::jsonb #> '{properties,widget}' is null;
