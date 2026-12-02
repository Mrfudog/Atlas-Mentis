-- Unverstautes in die Gruppe statt zu Boden; Geld kommt unverstaut an
-- (REQ-408, D115; Leitung 02.12.2026).
--
-- 1. `RuleMechanic.leftOver` (party | floor): an der Raster-Mechanik, was
--    mit Unverstautem geschieht, wenn die Sitzung endet oder der Tisch
--    weiterzieht. Ohne Angabe `party` — das ersetzt das bisherige
--    Liegenlassen (`leftBehind`) als Vorgabe.
-- 2. `Inventory.unstowedCopper`: Geld, das angekommen, aber noch nicht im
--    Beutel ist (die Bilanz der Taverne).
--
-- Nur das Schema wächst, kein Artikel wird geändert, nichts entfernt.
-- Nummer auf origin/preprod nachgesehen (184 auf preprod, 185 belegt #517).

update interface_def
   set schema = (schema::jsonb || jsonb_build_object('properties', (schema::jsonb -> 'properties') || jsonb_build_object('leftOver', '{"type":"string","title":"Left lying","enum":["party","floor"],"description":"Grid: what happens to items not stowed when the session ends or the table moves on (the campaign’s stowing rule). party — they go into the party inventory, still not stowed; floor — they are left behind where the session is. Empty: party."}'::jsonb)))
 where name = 'RuleMechanic'
   and schema::jsonb #> '{properties,leftOver}' is null;

update interface_def
   set schema = (schema::jsonb || jsonb_build_object('properties', (schema::jsonb -> 'properties') || jsonb_build_object('unstowedCopper', '{"type":"number","min":0,"title":"Coins not stowed (copper)","description":"Money that has arrived but is not in the purse yet — a tavern’s weekly balance, for one. Stow moves it into the purse."}'::jsonb)))
 where name = 'Inventory'
   and schema::jsonb #> '{properties,unstowedCopper}' is null;
