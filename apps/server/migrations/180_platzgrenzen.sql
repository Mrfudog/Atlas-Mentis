-- Wie viele Plätze eine Gruppe am Körper hat (Basil, 01.12.2026).
--
-- Die neue Einstellung `slotLimits` begrenzt eine Gruppe aus `slotDraw`:
-- `neck:1` heisst eine Halskette, auch wenn `slotDraw` vier Plätze nennt.
-- Kein Artikel wird geändert — was an `neck2` … hängt, steht danach unter
-- „Other places" und lässt sich umhängen. Nur, wo schon ein Register steht
-- (wie 167).

insert into setting_def (key, value)
select 'slotLimits', 'neck:1'
 where exists (select 1 from setting_def)
on conflict (key) do nothing;

-- Das Inventarbild als Beitrag des Inventar-Layers (Basil, 01.12.2026):
-- ein Eintrag in `ShapeDefaults.shapeItems` darf ein Asset nennen, das der
-- Form entspricht. Es gilt wie `Item.inventoryImage`, solange der
-- Gegenstand selbst keines nennt — der Gegenstand im fremden Buch bleibt
-- unberührt. Nur das Schema wächst, kein Artikel wird geändert.

update interface_def
   set schema = jsonb_set(
         jsonb_set(
           schema::jsonb,
           '{properties,shapeItems,entry,properties,image}',
           '{"type":"string","format":"asset","title":"Inventory image","description":"An image that fits the shape; shown in the grid unless the item names its own."}'::jsonb
         ),
         '{properties,shapeItems,description}',
         '"Per item: its group, its reference item, its own shape or stack size, and the inventory image that fits the shape."'::jsonb
       )::json
 where name = 'ShapeDefaults'
   and schema::jsonb #> '{properties,shapeItems,entry,properties}' is not null
   and schema::jsonb #> '{properties,shapeItems,entry,properties,image}' is null;
