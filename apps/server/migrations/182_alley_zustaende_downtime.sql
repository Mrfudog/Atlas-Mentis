-- Play › Alley, Woche 2: Zustände der Taverne und Downtime der Figuren
-- (REQ-406 Nachtrag, D112; Antworten der Leitung 02.12.2026).
--
-- 1. `Tavern.conditions`: die Zustände dieser Woche, Ids von Condition-
--    Artikeln mit Wirkungen auf tavern.* — wie Vitals.conditions.
-- 2. `PlayerCharacter.downtime` und `downtimeNote`: was die Figur diese
--    Woche tut; Kochen, Bedienen und Unterhalten arbeiten in der Taverne.
--
-- Nur das Schema wächst, kein Artikel wird geändert, nichts entfernt.
-- Nummer auf origin/preprod nachgesehen (181 ist die letzte, kein offener PR).

update interface_def
   set schema = (schema::jsonb || jsonb_build_object('properties', (schema::jsonb -> 'properties') || jsonb_build_object('conditions', '{"type":"array","format":"link","title":"Conditions this week","items":{"type":"string"},"target":{"interfaces":["Condition"]},"description":"What holds for the tavern this week — conditions whose effects target tavern values (tavern.drinks add -1, tavern.income add 50). Rolling the week sets them from the event row."}'::jsonb)))
 where name = 'Tavern'
   and schema::jsonb #> '{properties,conditions}' is null;

update interface_def
   set schema = (schema::jsonb || jsonb_build_object('properties', (schema::jsonb -> 'properties') || jsonb_build_object('downtime', '{"type":"string","title":"Downtime this week","enum":["cook","serve","entertain","craft","build","suppliers","rumours","reputation","training","other"],"description":"One activity a week. Cook, serve or entertain work in the party’s tavern — one level better than its best staff in that role, at least 1, without wage."}'::jsonb, 'downtimeNote', '{"type":"string","title":"Downtime note","description":"What exactly — the recipe being crafted, the rumour sought, the training."}'::jsonb)))
 where name = 'PlayerCharacter'
   and schema::jsonb #> '{properties,downtime}' is null;
