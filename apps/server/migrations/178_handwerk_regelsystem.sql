-- Handwerk als Regelsystem (Leitung 30.11., „Handwerk 2"): die Mechaniken
-- „Crafting" (Grundlage) und „Recipe learning" (erweitert sie, E-100).
--
-- 1. Register: dieselbe Zeile wie in `packages/registry` — `RuleMechanic.method`
--    kennt dazu `crafting` und `recipeLearning`.
-- 2. Bestand: nichts. Die Ebenen „Crafting" (Regelsystem) und ihre beiden
--    Mechaniken legt der Start an, wenn sie fehlen (`regelsystemeNachziehen`,
--    START_LAYERS), wie die des Inventars. Aufgeschaltet wird nichts: ohne
--    die Ebene lernt man weiter nach der Regel der Kampagne.
--
-- Nummer nach dem Stand von preprod und offenen Zweigen gewählt: 176 trägt
-- play-dashboards-ebenen, 177 der offene Zweig sitzung-board-szenen (#494).

update interface_def
   set schema = '{"type": "object", "properties": {"method": {"type": "string", "title": "Mechanic", "enum": ["weight", "slots", "grid", "shapes", "crafting", "recipeLearning"], "description": "What the app runs for this mechanic: weight, slots, the grid, default shapes for items, crafting with recipes, or learning recipes (common ones known from the start, others taught)."}}}'::jsonb
 where name = 'RuleMechanic';
