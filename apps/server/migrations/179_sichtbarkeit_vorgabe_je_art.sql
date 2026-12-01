-- Vorgabe der Sichtbarkeit je Art (REQ-405, Leitung 1.12.2026).
--
-- 1. `interface_def.default_audience`: was ein Artikel dieser Art sieht,
--    wenn weder er, noch eine Regel der Kampagne, noch seine Ebene etwas
--    sagt — geerbt die `extends`-Kette hoch wie `area`.
-- 2. `interface_def.default_audience_except`: über welche Kante an welchen
--    Arten die Vorgabe nicht gilt (der Statblock einer Spielerfigur und,
--    über `follows`, der ihres Gefolges).
-- 3. Dieselben Vorgaben wie in `packages/registry`: die Gefahr `gm` — nur,
--    wo die Art noch keine trägt. Szene und Begegnung nicht: Sitzung,
--    Ablauf und Tracker zeigen sie den Spielenden; ob Szenen bei der
--    Leitung bleiben, sagt eine Regel der Kampagne (`type:Scene`), die sich
--    umstellen lässt. Der Statblock bekommt nur die Ausnahme; seine Vorgabe
--    entscheidet die Leitung (ein verborgener Statblock verbirgt sein Token).
--
-- Der Seed schreibt nur in eine leere Datenbank, also kommt es hier nach.
-- Nichts wird entfernt, kein Artikel geändert. Wer eine Art offen haben
-- will, setzt `default_audience` auf null (Register).
-- Nummer nach dem Stand von preprod und offenen Zweigen: 178 handwerk-regelsystem.

alter table interface_def add column if not exists default_audience text;
alter table interface_def add column if not exists default_audience_except jsonb;

update interface_def set default_audience = 'gm'
 where name = 'Hazard' and default_audience is null;

update interface_def
   set default_audience_except = '{"relation": "belongsTo", "types": ["PlayerCharacter"], "through": "follows"}'::jsonb
 where name = 'Statblock' and default_audience_except is null;
