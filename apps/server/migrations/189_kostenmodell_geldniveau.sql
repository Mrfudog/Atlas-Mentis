-- Kostenmodell für Gebäude (REQ-413, D117; Leitung 2.12.2026): ein
-- Geldniveau je Kampagne, Grundwerte an der Ausbaustufe, gezeigt wird
-- Grundwert × Geldniveau (gerechnet beim Lesen, D8).
--
-- 1. `Campaign.weeklyIncome`: was die Gruppe in einer Woche an Gold
--    erwarten darf. Leer: Faktor 1, alles wie bisher.
-- 2. `BuildingStage`: `gold` heisst jetzt „Base cost“ (der Wert bleibt,
--    nur Titel und Beschreibung), dazu `workers`, `days` (Bau) und die
--    Siedlungswerte `housing`, `jobs`, `food`, `morale`, `wealth`.
--
-- Dieselben Zeilen wie in `packages/registry`, nur wo sie fehlen. Kein
-- Artikel wird geändert, nichts entfernt: ohne Geldniveau zeigt jede Stufe
-- denselben Preis wie vorher. Nummer: 187 ist die letzte auf preprod, 188
-- belegt der offene PR #526.

update interface_def
   set schema = (
         schema::jsonb || jsonb_build_object('properties', (schema::jsonb -> 'properties') || '{
           "weeklyIncome":{"type":"number","title":"Money level (gp per week)","min":0,"description":"How much gold the party can expect in a week, all in. Building costs, upkeep and yield are base values times this ÷ 500; empty shows the base values as written. Build time and workers do not change."}
         }'::jsonb)
       )
 where name = 'Campaign'
   and schema::jsonb #> '{properties,weeklyIncome}' is null;

update interface_def
   set schema = (
         schema::jsonb || jsonb_build_object('properties', (schema::jsonb -> 'properties') || '{
           "gold":{"type":"number","min":0,"title":"Base cost (gp)","description":"What developing to this stage costs at the reference money level (a party earning 500 gp a week). The price shown is this times the campaign’s money level; without one it is shown as written. A later stage without a base cost takes half of stage 1. Paying with materials instead: the resources on its needs edges."},
           "workers":{"type":"number","min":0,"title":"Builders","description":"How many workers are bound while this stage is built. Empty: estimated from the base cost."},
           "days":{"type":"number","min":0,"title":"Build time (days)","description":"How many days building this stage takes. Empty: estimated from the base cost. Time does not change with the money level."},
           "housing":{"type":"number","min":0,"title":"Housing","description":"Settlement value: how many residents a building at this stage houses."},
           "jobs":{"type":"number","min":0,"title":"Labour needed","description":"Settlement value: how many workers a building at this stage needs to run."},
           "food":{"type":"number","title":"Food","description":"Settlement value: food a building at this stage produces (+) or uses (−) each cycle."},
           "morale":{"type":"number","title":"Morale","description":"Settlement value: what a building at this stage adds to (+) or takes from (−) morale."},
           "wealth":{"type":"number","title":"Wealth","description":"Settlement value: wealth points each cycle. A point is 100 gp a week at the reference money level — positive is yield, negative is upkeep; both follow the campaign’s money level."}
         }'::jsonb)
       )
 where name = 'BuildingStage'
   and schema::jsonb #> '{properties,wealth}' is null;
