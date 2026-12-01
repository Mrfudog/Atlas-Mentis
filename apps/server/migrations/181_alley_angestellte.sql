-- Play › Alley: Angestellte und die Bilanz der Woche (REQ-406, D111;
-- Auftrag der Leitung 01.12.2026).
--
-- 1. Neue Kante `worksAt` (Kreatur → Ort, Rolle und Stufe an der Kante):
--    wer in einer Taverne, einem Laden, einer Werkstatt arbeitet. Wer
--    kocht, setzt die Rezeptstufe; jede Stufe kostet Lohn.
-- 2. Vier Felder an `Tavern` für die Wochenbilanz: offene Abende,
--    Vorräte in Prozent, Lohn je Stufe und Abend, Lizenzen je Woche.
--    Ohne Eintrag gelten die Vorgaben (7, 20, 0.1, 1).
--
-- Dieselben Zeilen wie in `packages/registry`, nur wo schon ein Register
-- steht und die Zeile noch fehlt; was jemand geändert hat, bleibt. Kein
-- Artikel wird geändert, nichts entfernt. Nummer auf origin/preprod und in
-- den offenen Zweigen nachgesehen (180 ist die letzte, kein offener PR).

insert into relation_def (type, label, inverse_label, from_ifaces, to_ifaces, owned, cardinality, props, means)
select 'worksAt', 'works at', 'staff', '{Creature}'::text[], '{Place}'::text[], false, 'many',
       '{"type":"object","properties":{"role":{"type":"string","title":"Role","description":"What they do there — cook, server, entertainer, sommelier, butcher, guard. A cook sets the recipe level of a tavern."},"level":{"type":"number","min":0,"max":5,"title":"Level","description":"How good they are at it, 0 to 5; without a level they count as 1. Each level costs wage in the weekly balance."}}}'::jsonb,
       'A creature works at a building — a tavern, a shop, a workshop — in a role and at a level; the building lists its staff.'
 where exists (select 1 from relation_def)
on conflict (type) do nothing;

update interface_def
   set schema = (
         schema::jsonb || jsonb_build_object('properties', (schema::jsonb -> 'properties') || '{
           "evenings":{"type":"number","min":0,"max":7,"default":7,"title":"Evenings open","description":"How many evenings a week the tavern is open, 0 to 7. The week’s income is the success of an evening times this."},
           "supplies":{"type":"number","min":0,"max":100,"default":20,"title":"Supplies (% of income)","description":"What restocking food and drink costs each week, as a percentage of the income. Subtracted in the weekly balance."},
           "wage":{"type":"number","min":0,"default":0.1,"title":"Wage per level (gp)","description":"What each member of staff earns per level and evening, in gold — 0.1 is one silver. Staff are creatures that “work at” the tavern."},
           "license":{"type":"number","min":0,"default":1,"title":"Licences per week (gp)","description":"What the guild licences cost each week, in gold. Subtracted in the weekly balance."}
         }'::jsonb)
       )
 where name = 'Tavern'
   and schema::jsonb #> '{properties,evenings}' is null;
