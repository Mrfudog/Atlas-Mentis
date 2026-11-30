-- Besitzübersicht, Ausbaustufen als Artikel und der Abend der Taverne
-- (REQ-400, D104; baut auf T-479/172 auf).
--
-- 1. Neue Arten: `BuildingStage` (unter Rule: Bonus, Goldpreis,
--    Voraussetzungen) und `Tavern` (unter Place: Koch, Küche, Getränke,
--    Aussehen, Reputation, Zufriedenheit, Gasse von Hand, Plätze). Ansehen,
--    Verpflegung, Unterhaltung und Erfolg rechnet der Server beim Lesen.
-- 2. Neue Kanten: `requires` (Ausbaustufe → Stufe, die vorher erreicht sein
--    muss) und `ownedBy` (Gebäude → Figur, Gruppe, Fraktion).
-- 3. `needs` nimmt auch die Ausbaustufe (die Materialien eines Ausbaus).
-- 4. Die Ansicht `holdings` (Besitzübersicht): Karte über `mapOf`, darunter
--    die Gebäudezeilen.
--
-- Dieselben Zeilen wie in `packages/registry`, nur wo schon ein Register
-- steht und die Zeile noch fehlt; was jemand geändert hat, bleibt. Kein
-- Artikel wird geändert, nichts entfernt. Nummer auf origin/preprod und in
-- den offenen Zweigen nachgesehen (171 belegt #450, 172 T-479, 173 #486, 174 #488).

insert into interface_def (name, label, abstract, extends, schema, area, views, icon)
select 'BuildingStage', 'Building stage', false, array['Rule']::text[], '{"type":"object","properties":{"bonus":{"type":"string","title":"Bonus","description":"What a building at this stage brings, in one line — a workshop bonus, a discount, a new service. Without it the description of the stage is the bonus."},"gold":{"type":"number","min":0,"title":"Gold (gp)","description":"What developing to this stage costs in gold pieces. Paying with materials instead: the resources on its needs edges."},"requirements":{"type":"string","format":"long","title":"Requirements","description":"What must hold before this stage can be built, as a sentence (a mason in the street, the group’s standing with the owner). A stage that must be reached first is a requires edge — that one is checked."}}}'::jsonb, 'rules', '{"overview":[{"id":"bst-ov","el":"fields","fields":["BuildingStage.bonus","BuildingStage.gold"]}]}'::jsonb, 'hammer'
 where exists (select 1 from interface_def)
on conflict (name) do nothing;

insert into interface_def (name, label, abstract, extends, schema, area, views, icon)
select 'Tavern', 'Tavern', false, array['Place']::text[], '{"type":"object","properties":{"cook":{"type":"number","min":0,"max":5,"title":"Cook (recipe level)","description":"The recipe level the cooks work at, 0 to 5 — 0 while nobody cooks. Fare is cook × kitchen bonus + drinks."},"kitchen":{"type":"number","min":0,"max":3,"default":1,"title":"Kitchen bonus","description":"What the kitchen adds to the cooking, 1 to 2: pots, utensils, a butcher’s block. Multiplies the recipe level."},"drinks":{"type":"number","min":0,"max":5,"title":"Drinks","description":"What the drinks add to the fare, 0 to 3: standard ale 1, sourced wine and beer more."},"appeal":{"type":"number","min":0,"max":1000,"title":"Appeal","description":"How the tavern looks, 0 to 1000 points from its furnishings and displays. Adds appeal ÷ 100 to both standing and entertainment."},"reputation":{"type":"number","min":0,"max":10,"title":"Reputation","description":"The tavern’s reputation in the city, 0 to 10, set by the GM. Adds reputation ÷ 10 to its standing."},"contentment":{"type":"number","min":-5,"max":10,"title":"Contentment bonus","description":"Performances, exhibitions and how content the guests were last week. Added to the entertainment."},"alley":{"type":"number","min":0,"max":10,"title":"Alley (by hand)","description":"Leave empty: the street computes it — the average stage of the buildings run beside the tavern. Set it only to override that. Adds alley ÷ 10 to the standing."},"seats":{"type":"number","min":0,"title":"Seats","description":"How many guests the tavern seats. Shown with the evening; not yet part of the reckoning."}}}'::jsonb, 'world', '{"full":{"adjust":{"extra":[{"id":"tav-evening","el":"tavern","pos":25}]}}}'::jsonb, 'coins'
 where exists (select 1 from interface_def)
on conflict (name) do nothing;

insert into relation_def (type, label, inverse_label, from_ifaces, to_ifaces, owned, cardinality, props, means)
select 'requires', 'requires', 'required by', '{BuildingStage}'::text[], '{Rule}'::text[], false, 'many',
       '{"type":"object","properties":{"note":{"type":"string","title":"Note","description":"Why, or where it must be reached — shown beside the requirement."}}}'::jsonb,
       'A building stage requires another stage to be reached first, by a building in the same street, district or settlement; the required stage lists what it unlocks.'
 where exists (select 1 from relation_def)
on conflict (type) do nothing;

insert into relation_def (type, label, inverse_label, from_ifaces, to_ifaces, owned, cardinality, props, means)
select 'ownedBy', 'owned by', 'owns', '{Place}'::text[], '{Creature,Party,Faction}'::text[], false, 'many',
       '{"type":"object","properties":{"share":{"type":"string","title":"Share","description":"What part is theirs, if it is shared — half, the cellar, a silent partner."}}}'::jsonb,
       'A building (a place) is owned by a creature, the party or a faction; the owner lists what it owns. Several owners share it.'
 where exists (select 1 from relation_def)
on conflict (type) do nothing;

update relation_def
   set from_ifaces = array_append(from_ifaces, 'BuildingStage'),
       means = 'A recipe or a building stage needs an item — or any piece of a material group — in a quantity; the item lists the recipes and stages that use it.'
 where type = 'needs'
   and not ('BuildingStage' = any(from_ifaces));

insert into view_def (key, label, ord, config)
select 'holdings', 'Holdings', 6,
 '{"label":"Holdings","order":6,"group":"holdings","applies":{"types":["Place"],"where":[{"incoming":"mapOf"}]},"fields":"none","description":true,"composed":false,"relations":false,"bindings":false,"image":false,"layout":[{"id":"hold-desc","el":"description"},{"id":"hold-map","el":"map","path":[{"relation":"mapOf","dir":"in"}]},{"id":"hold-buildings","el":"buildings"}]}'::jsonb
 where exists (select 1 from interface_def)
on conflict (key) do nothing;
