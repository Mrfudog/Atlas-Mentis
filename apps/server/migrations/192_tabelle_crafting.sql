-- Crafting-Tabellen auf Play › Crafting (REQ-437; Wunsch der Leitung 4.12.2026):
-- `Table.kind` kennt den Wert `crafting`, und das Feld sagt, was er tut.
--
-- Dieselbe Zeile wie in `packages/registry`, nur wo sie fehlt. Kein
-- Artikel wird geändert, nichts entfernt. Nummer: 190 ist die letzte auf
-- preprod, 191 belegt der offene PR #538.

update interface_def
   set schema = jsonb_set(
         jsonb_set(schema::jsonb, '{properties,kind,enum}', (schema::jsonb #> '{properties,kind,enum}') || '["crafting"]'::jsonb),
         '{properties,kind,description}',
         '"What the table is for. Crafting tables (looting, gathering, harvesting) show on Play › Crafting; tag them looting, gathering or harvesting to pick the section."'::jsonb
       )
 where name = 'Table'
   and jsonb_typeof(schema::jsonb #> '{properties,kind,enum}') = 'array'
   and not (schema::jsonb #> '{properties,kind,enum}') ? 'crafting';
