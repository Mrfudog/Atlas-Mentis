-- Gruppenpool als Vorgabe für jede Kampagne (T-491): ein Attributsverfahren
-- darf die Instanz einer Vorgabe aus dem Code sein (`AbilityMethod.template`)
-- und Zuschläge je Figur tragen (`AbilityMethod.adjustments`); die Figur
-- nennt ihr Verfahren und den Zuschlag, der ihr gilt, über die Kante
-- `scoredWith`.
--
-- Nur, wo ein Register schon steht und das Feld oder die Kante noch fehlt;
-- was jemand im Register geändert hat, bleibt. Kein Artikel wird geändert,
-- nichts entfernt. Die Nummer ist auf origin/preprod und in den offenen
-- Zweigen nachgesehen (171 belegt #450, 172 die Allee).

update interface_def
   set schema = jsonb_set(schema::jsonb, '{properties,template}', '{"type":"string","title":"Based on","enum":["standard-array","point-buy","roll","group-pool"],"description":"The built-in method this one is an instance of. Whatever this article leaves empty comes from it; set only what differs, such as the scores your table rolled."}'::jsonb)::json
 where name = 'AbilityMethod'
   and jsonb_typeof(schema::jsonb -> 'properties') = 'object'
   and not ((schema::jsonb -> 'properties') ? 'template');

update interface_def
   set schema = jsonb_set(schema::jsonb, '{properties,adjustments}', '{"type":"object","title":"Adjustments per character","description":"Named bonuses or penalties a character may take on top of the scores, such as {\"Best rolls\": 1, \"Worst rolls\": -1}. In the character builder the player picks the one that applies and the ability it goes to."}'::jsonb)::json
 where name = 'AbilityMethod'
   and jsonb_typeof(schema::jsonb -> 'properties') = 'object'
   and not ((schema::jsonb -> 'properties') ? 'adjustments');

insert into relation_def (type, label, inverse_label, from_ifaces, to_ifaces, owned, cardinality, props, means)
select 'scoredWith', 'scores from', 'characters scored', '{PlayerCharacter}'::text[], '{AbilityMethod}'::text[], false, 'one',
       '{"type":"object","properties":{"adjustment":{"type":"string","title":"Adjustment","description":"The name of the adjustment from the method that applies to this character, if any."},"ability":{"type":"string","title":"On ability","enumRef":"Ability","description":"The ability the adjustment goes to."}}}'::jsonb,
       'A character got its ability scores with a method, and takes one of its adjustments on an ability; the method lists the characters scored with it.'
 where exists (select 1 from relation_def)
on conflict (type) do nothing;
