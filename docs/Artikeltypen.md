# Artikeltypen — zum Durchgehen

<!-- Erzeugt aus `packages/registry`. Nicht von Hand ändern:
     `pnpm --filter @nw/registry catalogue` schreibt die Datei neu. -->

Stand 2026-12-04. 97 Schnittstellen, 84 Kantenarten.

Je Art vier Fragen: **welche Felder sie selbst trägt**, **welche sie
erbt**, **welche Kanten** sie trägt und **wie sie gezeichnet wird**. Geerbtes
steht kursiv dabei — ohne das liest man bei `Weapon` drei Waffenfelder
und übersieht, dass sie über `Item` die halbe Kampagne trägt.

---

## World

*Wer und was es gibt.* — 16 Arten.

### Armor

`Armor` · erbt von `Item` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Image` ← `Source` ← `Lore` ← `Secrets` ← `Facts` ← `Effects`

**Eigene Felder**

- `ac` *number*, `armorType` *light | medium | heavy | shield*, `strength` *1…30*, `stealthDisadvantage` *boolean*

**Geerbte Felder**

- *`Item`* — `itemType` *adventuring gear | ammunition | artisan tools | explosive | food and drink | gaming set | instrument | tool | tack and harness | light armor | medium armor | heavy armor | shield | melee weapon | ranged weapon | potion | scroll | ring | rod | staff | wand | wondrous item | spellcasting focus | mount | vehicle | trade good | treasure | art object | gemstone | coinage | other*, `rarity` *none | common | uncommon | rare | very rare | legendary | artifact | varies | unknown*, `tier` *minor | major*, `attunement` *boolean*, `attunementNote` *string*, `charges` *0…∞*, `recharge` *dawn | dusk | midnight | shortRest | longRest | special*, `rechargeAmount` *string*, `bonusWeapon` *signed*, `bonusAc` *signed*, `bonusSpellAttack` *signed*, `bonusSave` *signed*, `availability` *string*, `copperPrice` *number*, `priceNote` *string*, `stackSize` *number*, `weight` *number in lb*, `lightBright` *measure in ft*, `lightDim` *measure in ft*, `rows` *grid*, `width` *gerechnet*, `height` *gerechnet*, `cells` *gerechnet*, `inventoryImage` *asset*, `inventoryFrame` *object*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Lore`* — `lore` *long*
- *`Secrets`* — `secret` *long*
- *`Facts`* — `fact` *long*
- *`Effects`* — `effects` *array*

**Kanten von hier**

- `casts` → Spell — „casts"
- `hasProperty` → ItemProperty — „has property"
- `enchantedWith` → Enhancement — „enhanced with"
- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `carries` → Inventory — „carries"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `instanceOf` → same — „instance of"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `equips` → „equipped by"
- GlossaryTerm — `explains` → „explained by"
- Shop — `sells` → „sold at"
- Shop — `buys` → „bought at"
- Inventory — `holds` → „held in"
- Session — `leftBehind` → „left behind at"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Recipe | BuildingStage — `needs` → „used in"
- Recipe — `yields` → „made by"
- Campaign | Party | Creature — `craftsWith` → „crafted differently by"
- Board — `placed` → „lies on"
- Encounter | Story | Quest — `loot` → „found in"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- Statblock | Item | CraftingOrder | Map | Encounter — `instanceOf` → „instances"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Item`): `image`, `item`, `shape`, `description`, `fields` (ohne Item, Weapon, Armor, Material), `linked`, `prose`, `composed`, `crafting`, `usedBy`, `standing`, `relations`

### Article

`Article` · erbt von `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Todos` ← `Lore` ← `Secrets`

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Todos`* — `items` *array*
- *`Lore`* — `lore` *long*
- *`Secrets`* — `secret` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- * — `describedIn` → „describes"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Creature

`Creature` · erbt von `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Image` ← `Source` ← `Vars` ← `Vitals` ← `Lore` ← `Facts` ← `Secrets` ← `ReadAloud`

**Eigene Felder**

- `appearance` *long*, `personality` *long*, `background` *long*, `keyInfo` *long*, `agenda` *long*, `species` *string*, `kind` *string*, `role` *string*, `attitude` *freundlich | neutral | feindlich | unbekannt*, `figure` *male | female | neutral*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*
- *`Vitals`* — `hp` *number*, `hpTemp` *number*, `hitDiceLeft` *number*, `deathSuccess` *number*, `deathFail` *number*, `inspiration` *boolean*, `inspirationPoints` *0…∞*, `inspirationPotency` *0…∞*, `potencyOffer` *link → Creature*, `legendaryActionUsed` *boolean*, `conditions` *link → Condition*, `nat1` *number*, `slotsUsed` *array*, `concentration` *link → Spell*, `durations` *object*, `hidden` *boolean*, `turnUsed` *action | bonus | reaction*
- *`Lore`* — `lore` *long*
- *`Facts`* — `fact` *long*
- *`Secrets`* — `secret` *long*
- *`ReadAloud`* — `readaloud` *long*

**Kanten von hier**

- `worksAt` → Place — „works at"
- `worships` → Deity — „worships"
- `owes` → Creature — „owes"
- `inCollection` → Collection — „in collection"
- `memberOf` → Faction — „member of"
- `livesIn` → Place — „lives in"
- `discount` → Creature | Party | Faction — „discount for"
- `describedIn` → Article | Story | BookPart — „described in"
- `memberOfParty` → Party — „in the party"
- `carries` → Inventory — „carries"
- `knowledge` → Information — „knowledge about it"
- `craftsWith` → Recipe | Item — „crafts with"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"
- `crafting` → Recipe — „working on"
- `follows` → Creature — „follows"
- `regards` → Creature | Party | Faction — „regards"

**Kanten hierher**

- Statblock — `belongsTo` → „statblock of"
- Place — `ownedBy` → „owns"
- GlossaryTerm — `explains` → „explained by"
- Creature — `owes` → „creditor of"
- Shop | Faction | Creature — `discount` → „discount from"
- Shop — `shopkeeper` → „keeps shop"
- Quest — `questGiver` → „gives"
- Quest — `questAbout` → „concerned by"
- Story | Encounter — `features` → „appears in"
- Information | Knowledge — `knownBy` → „knows"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Encounter — `participates` → „fights in"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"
- Creature — `follows` → „followed by"
- Creature | Party | Faction — `regards` → „judged by"

**Gezeichnet** (aus `Creature`): `sheet`, Reiter:
  - **Overview** — `image`, `token`, `description`, `linked` (ohne Inventory), `fields` (ohne Vitals), `prose`
  - **Combat** — `turn`, `composed`
  - **Spells** — `spells`
  - **Gear** — `inventory`
  - **Crafting** — `crafting`
  - **Campaign** — `campaign`
  - **Ties** — `standing`, `relations`

### Deity

`Deity` · erbt von `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Image` ← `Source` ← `Lore` ← `Secrets`

**Eigene Felder**

- `pantheon` *string*, `title` *string*, `alignment` *string*, `domains` *link → Subclass*, `symbol` *string*, `province` *string*, `plane` *string*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Lore`* — `lore` *long*
- *`Secrets`* — `secret` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Creature | Faction — `worships` → „worshipped by"
- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Event

`Event` · erbt von `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Time` ← `Lore` ← `Secrets` ← `ReadAloud`

**Eigene Felder**

- `kind` *string*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Time`* — `sort` *number*, `display` *date*, `untilSort` *number*, `until` *date*, `duration` *string*
- *`Lore`* — `lore` *long*
- *`Secrets`* — `secret` *long*
- *`ReadAloud`* — `readaloud` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `involves` → * — „involves"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Faction

`Faction` · erbt von `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Image` ← `Lore` ← `Secrets`

**Eigene Felder**

- `kind` *string*, `color` *color*, `ranks` *array*, `goal` *long*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Lore`* — `lore` *long*
- *`Secrets`* — `secret` *long*

**Kanten von hier**

- `worships` → Deity — „worships"
- `casts` → Spell — „casts"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `controls` → Place — „controls"
- `discount` → Creature | Party | Faction — „discount for"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"
- `regards` → Creature | Party | Faction — „regards"

**Kanten hierher**

- Place — `ownedBy` → „owns"
- GlossaryTerm — `explains` → „explained by"
- Creature — `memberOf` → „members"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Shop | Faction | Creature — `discount` → „discount from"
- Quest — `questGiver` → „gives"
- Quest — `questAbout` → „concerned by"
- Story | Encounter — `features` → „appears in"
- Information | Knowledge — `knownBy` → „knows"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"
- Creature | Party | Faction — `regards` → „judged by"

**Gezeichnet** (aus `Faction (angepasst)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`, `structure`

### Hazard

`Hazard` · erbt von `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Image` ← `Source` ← `Secrets`

**Eigene Felder**

- `kind` *trap | hazard*, `category` *MECH | MAG | WTH | ENV | WLD*, `tier` *1…20*, `threat` *setback | dangerous | deadly*, `trigger` *long*, `duration` *string*, `effect` *long*, `countermeasures` *long*, `initiative` *number*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Secrets`* — `secret` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Story | Encounter — `features` → „appears in"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Item

`Item` · erbt von `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Image` ← `Source` ← `Lore` ← `Secrets` ← `Facts` ← `Effects`

**Eigene Felder**

- `itemType` *adventuring gear | ammunition | artisan tools | explosive | food and drink | gaming set | instrument | tool | tack and harness | light armor | medium armor | heavy armor | shield | melee weapon | ranged weapon | potion | scroll | ring | rod | staff | wand | wondrous item | spellcasting focus | mount | vehicle | trade good | treasure | art object | gemstone | coinage | other*, `rarity` *none | common | uncommon | rare | very rare | legendary | artifact | varies | unknown*, `tier` *minor | major*, `attunement` *boolean*, `attunementNote` *string*, `charges` *0…∞*, `recharge` *dawn | dusk | midnight | shortRest | longRest | special*, `rechargeAmount` *string*, `bonusWeapon` *signed*, `bonusAc` *signed*, `bonusSpellAttack` *signed*, `bonusSave` *signed*, `availability` *string*, `copperPrice` *number*, `priceNote` *string*, `stackSize` *number*, `weight` *number in lb*, `lightBright` *measure in ft*, `lightDim` *measure in ft*, `rows` *grid*, `width` *gerechnet*, `height` *gerechnet*, `cells` *gerechnet*, `inventoryImage` *asset*, `inventoryFrame` *object*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Lore`* — `lore` *long*
- *`Secrets`* — `secret` *long*
- *`Facts`* — `fact` *long*
- *`Effects`* — `effects` *array*

**Kanten von hier**

- `casts` → Spell — „casts"
- `hasProperty` → ItemProperty — „has property"
- `enchantedWith` → Enhancement — „enhanced with"
- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `carries` → Inventory — „carries"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `instanceOf` → same — „instance of"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `equips` → „equipped by"
- GlossaryTerm — `explains` → „explained by"
- Shop — `sells` → „sold at"
- Shop — `buys` → „bought at"
- Inventory — `holds` → „held in"
- Session — `leftBehind` → „left behind at"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Recipe | BuildingStage — `needs` → „used in"
- Recipe — `yields` → „made by"
- Campaign | Party | Creature — `craftsWith` → „crafted differently by"
- Board — `placed` → „lies on"
- Encounter | Story | Quest — `loot` → „found in"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- Statblock | Item | CraftingOrder | Map | Encounter — `instanceOf` → „instances"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Item`): `image`, `item`, `shape`, `description`, `fields` (ohne Item, Weapon, Armor, Material), `linked`, `prose`, `composed`, `crafting`, `usedBy`, `standing`, `relations`

### Material

`Material` · erbt von `Item` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Image` ← `Source` ← `Lore` ← `Secrets` ← `Facts` ← `Effects`

**Eigene Felder**

- `materialType` *string*, `trades` *array*

**Geerbte Felder**

- *`Item`* — `itemType` *adventuring gear | ammunition | artisan tools | explosive | food and drink | gaming set | instrument | tool | tack and harness | light armor | medium armor | heavy armor | shield | melee weapon | ranged weapon | potion | scroll | ring | rod | staff | wand | wondrous item | spellcasting focus | mount | vehicle | trade good | treasure | art object | gemstone | coinage | other*, `rarity` *none | common | uncommon | rare | very rare | legendary | artifact | varies | unknown*, `tier` *minor | major*, `attunement` *boolean*, `attunementNote` *string*, `charges` *0…∞*, `recharge` *dawn | dusk | midnight | shortRest | longRest | special*, `rechargeAmount` *string*, `bonusWeapon` *signed*, `bonusAc` *signed*, `bonusSpellAttack` *signed*, `bonusSave` *signed*, `availability` *string*, `copperPrice` *number*, `priceNote` *string*, `stackSize` *number*, `weight` *number in lb*, `lightBright` *measure in ft*, `lightDim` *measure in ft*, `rows` *grid*, `width` *gerechnet*, `height` *gerechnet*, `cells` *gerechnet*, `inventoryImage` *asset*, `inventoryFrame` *object*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Lore`* — `lore` *long*
- *`Secrets`* — `secret` *long*
- *`Facts`* — `fact` *long*
- *`Effects`* — `effects` *array*

**Kanten von hier**

- `casts` → Spell — „casts"
- `hasProperty` → ItemProperty — „has property"
- `enchantedWith` → Enhancement — „enhanced with"
- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `carries` → Inventory — „carries"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `instanceOf` → same — „instance of"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `equips` → „equipped by"
- GlossaryTerm — `explains` → „explained by"
- Shop — `sells` → „sold at"
- Shop — `buys` → „bought at"
- Inventory — `holds` → „held in"
- Session — `leftBehind` → „left behind at"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Recipe | BuildingStage — `needs` → „used in"
- Recipe — `yields` → „made by"
- Campaign | Party | Creature — `craftsWith` → „crafted differently by"
- Board — `placed` → „lies on"
- Encounter | Story | Quest — `loot` → „found in"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- Statblock | Item | CraftingOrder | Map | Encounter — `instanceOf` → „instances"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Item`): `image`, `item`, `shape`, `description`, `fields` (ohne Item, Weapon, Armor, Material), `linked`, `prose`, `composed`, `crafting`, `usedBy`, `standing`, `relations`

### Party

`Party` · erbt von `Identity` ← `Prose` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Image` ← `Lore` ← `Notes`

**Eigene Felder**

- `level` *number*, `motto` *string*, `day` *number*, `watch` *number*, `sinceRation` *number*, `sinceLight` *number*, `actions` *object*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Lore`* — `lore` *long*
- *`Notes`* — `note` *long*

**Kanten von hier**

- `abilityPool` → AbilityMethod — „rolled ability pool"
- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `partyOf` → Campaign — „party of"
- `carries` → Inventory — „carries"
- `knowledge` → Information — „knowledge about it"
- `craftsWith` → Recipe | Item — „crafts with"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"
- `crafting` → Recipe — „working on"
- `regards` → Creature | Party | Faction — „regards"

**Kanten hierher**

- Place — `ownedBy` → „owns"
- GlossaryTerm — `explains` → „explained by"
- Shop | Faction | Creature — `discount` → „discount from"
- Creature — `memberOfParty` → „members"
- Quest — `questAbout` → „concerned by"
- Information | Knowledge — `knownBy` → „knows"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Encounter — `participates` → „fights in"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"
- Creature | Party | Faction — `regards` → „judged by"

**Gezeichnet** (aus `Party`): `image`, `description`, `travel`, `fields`, `inventory`, `crafting`, `relations`

### Place

`Place` · erbt von `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Image` ← `Lore` ← `ReadAloud` ← `Secrets` ← `Source`

**Eigene Felder**

- `kind` *PlaceKind: Reich | Stadt | Distrikt | Gasse | Gebäude | Raum | Wildnis*, `environment` *string*, `state` *hidden | discovered | explored*, `arrival` *long*, `stage` *0…10*, `business` *link → Rule*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Lore`* — `lore` *long*
- *`ReadAloud`* — `readaloud` *long*
- *`Secrets`* — `secret` *long*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `buildOption` → Rule — „can become"
- `ownedBy` → Creature | Party | Faction — „owned by"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `tableFor` → Table — „rolls on"
- `route` → Place — „leads to"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Creature — `worksAt` → „staff"
- GlossaryTerm — `explains` → „explained by"
- Creature — `livesIn` → „residents"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Faction — `controls` → „controlled by"
- Quest — `questAbout` → „concerned by"
- Story | Encounter — `happensAt` → „scenes and encounters here"
- Map — `mapOf` → „maps"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Place — `route` → „reached from"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Place`): `image`, `description`, `fields` (ohne Place.stage, Place.business), `development`, `prose`, `crawl`, `table`, `collection`, `collection`, `relations`

### Player character

`PlayerCharacter` · erbt von `Creature` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Image` ← `Source` ← `Vars` ← `Vitals` ← `Lore` ← `Facts` ← `Secrets` ← `ReadAloud`

**Eigene Felder**

- `backstory` *long*, `level` *gerechnet*, `downtime` *cook | serve | entertain | craft | build | suppliers | rumours | reputation | training | other*, `downtimeNote` *string*, `proficiency` *gerechnet*

**Geerbte Felder**

- *`Creature`* — `appearance` *long*, `personality` *long*, `background` *long*, `keyInfo` *long*, `agenda` *long*, `species` *string*, `kind` *string*, `role` *string*, `attitude` *freundlich | neutral | feindlich | unbekannt*, `figure` *male | female | neutral*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*
- *`Vitals`* — `hp` *number*, `hpTemp` *number*, `hitDiceLeft` *number*, `deathSuccess` *number*, `deathFail` *number*, `inspiration` *boolean*, `inspirationPoints` *0…∞*, `inspirationPotency` *0…∞*, `potencyOffer` *link → Creature*, `legendaryActionUsed` *boolean*, `conditions` *link → Condition*, `nat1` *number*, `slotsUsed` *array*, `concentration` *link → Spell*, `durations` *object*, `hidden` *boolean*, `turnUsed` *action | bonus | reaction*
- *`Lore`* — `lore` *long*
- *`Facts`* — `fact` *long*
- *`Secrets`* — `secret` *long*
- *`ReadAloud`* — `readaloud` *long*

**Kanten von hier**

- `worksAt` → Place — „works at"
- `worships` → Deity — „worships"
- `casts` → Spell — „casts"
- `hasClass` → Class — „class"
- `hasAncestry` → Ancestry — „ancestry"
- `hasBackground` → Background — „background"
- `scoredWith` → AbilityMethod — „scores from"
- `chose` → Choices — „chose"
- `owes` → Creature — „owes"
- `inCollection` → Collection — „in collection"
- `memberOf` → Faction — „member of"
- `livesIn` → Place — „lives in"
- `discount` → Creature | Party | Faction — „discount for"
- `describedIn` → Article | Story | BookPart — „described in"
- `memberOfParty` → Party — „in the party"
- `carries` → Inventory — „carries"
- `knowledge` → Information — „knowledge about it"
- `craftsWith` → Recipe | Item — „crafts with"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"
- `crafting` → Recipe — „working on"
- `follows` → Creature — „follows"
- `regards` → Creature | Party | Faction — „regards"

**Kanten hierher**

- Statblock — `belongsTo` → „statblock of"
- Place — `ownedBy` → „owns"
- GlossaryTerm — `explains` → „explained by"
- Creature — `owes` → „creditor of"
- Shop | Faction | Creature — `discount` → „discount from"
- Shop — `shopkeeper` → „keeps shop"
- Quest — `questGiver` → „gives"
- Quest — `questAbout` → „concerned by"
- Story | Encounter — `features` → „appears in"
- Information | Knowledge — `knownBy` → „knows"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Encounter — `participates` → „fights in"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"
- Creature — `follows` → „followed by"
- Creature | Party | Faction — `regards` → „judged by"

**Gezeichnet** (aus `Creature`): `sheet`, Reiter:
  - **Overview** — `image`, `token`, `description`, `linked` (ohne Inventory), `fields` (ohne Vitals), `prose`
  - **Combat** — `turn`, `composed`
  - **Spells** — `spells`
  - **Gear** — `inventory`
  - **Crafting** — `crafting`
  - **Campaign** — `campaign`
  - **Ties** — `standing`, `relations`

### Shop

`Shop` · erbt von `Place` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Image` ← `Lore` ← `ReadAloud` ← `Secrets` ← `Source`

**Eigene Felder**

- `priceMod` *string*, `buyRate` *0…∞*

**Geerbte Felder**

- *`Place`* — `kind` *PlaceKind: Reich | Stadt | Distrikt | Gasse | Gebäude | Raum | Wildnis*, `environment` *string*, `state` *hidden | discovered | explored*, `arrival` *long*, `stage` *0…10*, `business` *link → Rule*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Lore`* — `lore` *long*
- *`ReadAloud`* — `readaloud` *long*
- *`Secrets`* — `secret` *long*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `buildOption` → Rule — „can become"
- `ownedBy` → Creature | Party | Faction — „owned by"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `sells` → Item | Collection — „sells"
- `buys` → Item | Collection — „buys"
- `discount` → Creature | Party | Faction — „discount for"
- `shopkeeper` → Creature — „shopkeeper"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `tableFor` → Table — „rolls on"
- `route` → Place — „leads to"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Creature — `worksAt` → „staff"
- GlossaryTerm — `explains` → „explained by"
- Creature — `livesIn` → „residents"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Faction — `controls` → „controlled by"
- Quest — `questAbout` → „concerned by"
- Story | Encounter — `happensAt` → „scenes and encounters here"
- Map — `mapOf` → „maps"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Place — `route` → „reached from"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Shop (angepasst)`): `image`, `description`, `fields` (ohne Place.stage, Place.business), `wares`, `development`, `prose`, `crawl`, `table`, `collection`, `collection`, `relations`

### Tavern

`Tavern` · erbt von `Place` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Image` ← `Lore` ← `ReadAloud` ← `Secrets` ← `Source`

**Eigene Felder**

- `cook` *0…5*, `kitchen` *0…3*, `drinks` *0…5*, `appeal` *0…1000*, `reputation` *0…10*, `contentment` *-5…10*, `alley` *0…10*, `seats` *0…∞*, `evenings` *0…7*, `supplies` *0…100*, `wage` *0…∞*, `license` *0…∞*, `conditions` *link → Condition*

**Geerbte Felder**

- *`Place`* — `kind` *PlaceKind: Reich | Stadt | Distrikt | Gasse | Gebäude | Raum | Wildnis*, `environment` *string*, `state` *hidden | discovered | explored*, `arrival` *long*, `stage` *0…10*, `business` *link → Rule*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Lore`* — `lore` *long*
- *`ReadAloud`* — `readaloud` *long*
- *`Secrets`* — `secret` *long*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `buildOption` → Rule — „can become"
- `ownedBy` → Creature | Party | Faction — „owned by"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `tableFor` → Table — „rolls on"
- `route` → Place — „leads to"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Creature — `worksAt` → „staff"
- GlossaryTerm — `explains` → „explained by"
- Creature — `livesIn` → „residents"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Faction — `controls` → „controlled by"
- Quest — `questAbout` → „concerned by"
- Story | Encounter — `happensAt` → „scenes and encounters here"
- Map — `mapOf` → „maps"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Place — `route` → „reached from"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Tavern (angepasst)`): `image`, `description`, `fields` (ohne Place.stage, Place.business), `development`, `prose`, `crawl`, `table`, `collection`, `collection`, `relations`, `tavern`

### Weapon

`Weapon` · erbt von `Item` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Image` ← `Source` ← `Lore` ← `Secrets` ← `Facts` ← `Effects`

**Eigene Felder**

- `category` *simple | martial*, `damage` *string*, `damage2` *string*, `damageType` *DamageType: acid | bludgeoning | cold | fire | force | lightning | necrotic | piercing | poison | psychic | radiant | slashing | thunder*, `range` *measure in ft*, `ammoType` *link → Item*

**Geerbte Felder**

- *`Item`* — `itemType` *adventuring gear | ammunition | artisan tools | explosive | food and drink | gaming set | instrument | tool | tack and harness | light armor | medium armor | heavy armor | shield | melee weapon | ranged weapon | potion | scroll | ring | rod | staff | wand | wondrous item | spellcasting focus | mount | vehicle | trade good | treasure | art object | gemstone | coinage | other*, `rarity` *none | common | uncommon | rare | very rare | legendary | artifact | varies | unknown*, `tier` *minor | major*, `attunement` *boolean*, `attunementNote` *string*, `charges` *0…∞*, `recharge` *dawn | dusk | midnight | shortRest | longRest | special*, `rechargeAmount` *string*, `bonusWeapon` *signed*, `bonusAc` *signed*, `bonusSpellAttack` *signed*, `bonusSave` *signed*, `availability` *string*, `copperPrice` *number*, `priceNote` *string*, `stackSize` *number*, `weight` *number in lb*, `lightBright` *measure in ft*, `lightDim` *measure in ft*, `rows` *grid*, `width` *gerechnet*, `height` *gerechnet*, `cells` *gerechnet*, `inventoryImage` *asset*, `inventoryFrame` *object*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Lore`* — `lore` *long*
- *`Secrets`* — `secret` *long*
- *`Facts`* — `fact` *long*
- *`Effects`* — `effects` *array*

**Kanten von hier**

- `casts` → Spell — „casts"
- `hasProperty` → ItemProperty — „has property"
- `enchantedWith` → Enhancement — „enhanced with"
- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `carries` → Inventory — „carries"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `instanceOf` → same — „instance of"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `equips` → „equipped by"
- GlossaryTerm — `explains` → „explained by"
- Shop — `sells` → „sold at"
- Shop — `buys` → „bought at"
- Inventory — `holds` → „held in"
- Session — `leftBehind` → „left behind at"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Recipe | BuildingStage — `needs` → „used in"
- Recipe — `yields` → „made by"
- Campaign | Party | Creature — `craftsWith` → „crafted differently by"
- Board — `placed` → „lies on"
- Encounter | Story | Quest — `loot` → „found in"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- Statblock | Item | CraftingOrder | Map | Encounter — `instanceOf` → „instances"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Item`): `image`, `item`, `shape`, `description`, `fields` (ohne Item, Weapon, Armor, Material), `linked`, `prose`, `composed`, `crafting`, `usedBy`, `standing`, `relations`

### World

`World` · erbt von `Identity` ← `Prose` ← `Description` ← `Visibility` ← `Tags` ← `Image` ← `Lore` ← `Notes`

**Eigene Felder**

- `calendar` *string*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Lore`* — `lore` *long*
- *`Notes`* — `note` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `inWorld` → „campaigns"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

---

## story

6 Arten.

### Arc

`Arc` · erbt von `Story` ← `Identity` ← `Prose` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Todos` ← `Time` ← `Lore` ← `Secrets` ← `ReadAloud` ← `Notes` ← `Source`

**Eigene Felder**

- `levelFrom` *1…20*, `levelTo` *1…20*, `hook` *long*, `outcome` *long*

**Geerbte Felder**

- *`Story`* — `kind` *string*, `played` *string*, `summary` *long*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Todos`* — `items` *array*
- *`Time`* — `sort` *number*, `display` *date*, `untilSort` *number*, `until` *date*, `duration` *string*
- *`Lore`* — `lore` *long*
- *`Secrets`* — `secret` *long*
- *`ReadAloud`* — `readaloud` *long*
- *`Notes`* — `note` *long*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `happensAt` → Place — „happens at"
- `features` → Creature | Statblock | Faction | Hazard — „features"
- `knowledge` → Information — „knowledge about it"
- `onMap` → Map — „fought on"
- `loot` → Item | Information | Feat | Skill — „loot"
- `tableFor` → Table — „rolls on"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Chapter — `chapterOf` → „read as chapter"
- * — `describedIn` → „describes"
- Quest — `questAbout` → „concerned by"
- Map — `mapOf` → „maps"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Story (angepasst)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`, `collection`

### Campaign

`Campaign` · erbt von `Story` ← `VisibilityRules` ← `CampaignState` ← `Identity` ← `Prose` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Todos` ← `Time` ← `Lore` ← `Secrets` ← `ReadAloud` ← `Notes` ← `Source`

**Eigene Felder**

- `compareFor` *gm | players*, `playerStart` *board | compendium*, `languages` *Language articles*, `feats` *boolean*, `hitPoints` *either | average | roll*, `inventory` *grid | weight | slots*, `itemPricing` *combined | base | none*, `enhancementsBy` *gm | players*, `stowing` *anytime | bySessionEnd | immediately*, `craftFailure` *noProgress | progressLost | materialsLost | halfLost | nothingLost | custom*, `craftCritSuccess` *asSuccess | double*, `craftCritFailure` *asFailure | progressLost | materialsLost*, `craftConfirm` *gm | player*, `craftLearning` *all | taught | rarity*, `craftLearnRarity` *none | common | uncommon | rare | very rare | legendary*, `playerRolls` *table | gm*, `inspirationStart` *reset | carry*, `inspirationAuto` *manual | session*, `weeklyIncome` *0…∞*, `inspirationMax` *0…∞*, `inspirationLegendary` *off | on*, `ruleGraphs` *off | on*, `combat` *on | off*, `initNames` *cover | real*, `initHealth` *none | coarse | exact*, `initEffects` *all | party | none*, `initActions` *hidden | shown*, `overkill` *off | on*, `initColumns` *init | ac | hp | effects | actions*, `initQuickActions` *damage | heal | effect | delay | reroll | remove*, `turnPlanner` *off | move | actions | full*, `fog` *party | player*, `moves` *free | confirm*, `tokenMove` *none | own | party | allies | all*, `revealOnMove` *boolean*, `doors` *players | gm*, `tokenSizes` *rules | tinyHalf*, `passageTrigger` *gm | players | both*, `passageWhen` *any | turn | roundEnd*, `passageMove` *none | square | half | all*, `passageAction` *none | action | bonus*, `passageConfirm` *moves | always | never*, `mapLinkShow` *jump | frame | icon | hidden*, `mapLinkShowPlayers` *jump | frame | icon | hidden*, `mapLinkOuter` *faded | none*, `mapTools` *object*, `markerViews` *object*

**Geerbte Felder**

- *`Story`* — `kind` *string*, `played` *string*, `summary` *long*
- *`VisibilityRules`* — `visibilityRules` *array*
- *`CampaignState`* — `currentSession` *link → Session*, `mode` *prep | play*, `playBoards` *link → Board*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Todos`* — `items` *array*
- *`Time`* — `sort` *number*, `display` *date*, `untilSort` *number*, `until` *date*, `duration` *string*
- *`Lore`* — `lore` *long*
- *`Secrets`* — `secret` *long*
- *`ReadAloud`* — `readaloud` *long*
- *`Notes`* — `note` *long*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*

**Kanten von hier**

- `allowsMethod` → AbilityMethod — „allows ability method"
- `allowsSubstitution` → Substitution — „allows substitution"
- `allowsEquipment` → EquipmentMethod — „allows equipment method"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `happensAt` → Place — „happens at"
- `features` → Creature | Statblock | Faction | Hazard — „features"
- `knowledge` → Information — „knowledge about it"
- `craftsWith` → Recipe | Item — „crafts with"
- `onMap` → Map — „fought on"
- `loot` → Item | Information | Feat | Skill — „loot"
- `tableFor` → Table — „rolls on"
- `inLayer` → Layer — „from"
- `inWorld` → World — „in the world"
- `activates` → Layer — „Layers in play"
- `layerRule` → Layer — „Type rule for"
- `enables` → * — „Extra content"
- `prefers` → * — „Prefers"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Chapter — `chapterOf` → „read as chapter"
- * — `describedIn` → „describes"
- Party — `partyOf` → „parties"
- Quest — `questAbout` → „concerned by"
- Map — `mapOf` → „maps"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Layer — `layerOf` → „Part layers"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Campaign`): `description`, `rules`, `fields`, `stack`, `members`, `quests`, `timeline`, `prep`, `prose`, `relations`

### Quest

`Quest` · erbt von `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Todos` ← `Time` ← `Lore` ← `Secrets`

**Eigene Felder**

- `progress` *rumoured | offered | accepted | done | failed | abandoned*, `reward` *string*, `deadline` *string*, `restriction` *string*, `tasks` *array*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Todos`* — `items` *array*
- *`Time`* — `sort` *number*, `display` *date*, `untilSort` *number*, `until` *date*, `duration` *string*
- *`Lore`* — `lore` *long*
- *`Secrets`* — `secret` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `questGiver` → Creature | Faction — „given by"
- `questAbout` → * — „concerns"
- `knowledge` → Information — „knowledge about it"
- `loot` → Item | Information | Feat | Skill — „loot"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Quest`): `quests`, `description`, `fields` (ohne Quest.tasks), `prose`, `relations`

### Scene / Encounter

`Scene` · erbt von `Story` ← `Tactics` ← `Difficulty` ← `Identity` ← `Prose` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Todos` ← `Time` ← `Lore` ← `Secrets` ← `ReadAloud` ← `Notes` ← `Source`

**Eigene Felder**

- `mode` *roleplay | encounter | exploration | downtime*

**Geerbte Felder**

- *`Story`* — `kind` *string*, `played` *string*, `summary` *long*
- *`Tactics`* — `tactics` *long*
- *`Difficulty`* — `difficulty` *1…20*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Todos`* — `items` *array*
- *`Time`* — `sort` *number*, `display` *date*, `untilSort` *number*, `until` *date*, `duration` *string*
- *`Lore`* — `lore` *long*
- *`Secrets`* — `secret` *long*
- *`ReadAloud`* — `readaloud` *long*
- *`Notes`* — `note` *long*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `happensAt` → Place — „happens at"
- `features` → Creature | Statblock | Faction | Hazard — „features"
- `knowledge` → Information — „knowledge about it"
- `onMap` → Map — „fought on"
- `loot` → Item | Information | Feat | Skill — „loot"
- `tableFor` → Table — „rolls on"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Chapter — `chapterOf` → „read as chapter"
- * — `describedIn` → „describes"
- Quest — `questAbout` → „concerned by"
- Map — `mapOf` → „maps"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Scene (angepasst)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`, `collection`

### Session

`Session` · erbt von `Story` ← `Identity` ← `Prose` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Todos` ← `Time` ← `Lore` ← `Secrets` ← `ReadAloud` ← `Notes` ← `Source`

**Eigene Felder**

- `activeScene` *link → Scene*, `activeEncounter` *link → Encounter*, `activeMap` *link → Map*, `mapNavigation` *boolean*, `nowPlaying` *string*, `moves` *array*, `log` *array*, `partyNote` *long*, `stewardship` *gm | table*

**Geerbte Felder**

- *`Story`* — `kind` *string*, `played` *string*, `summary` *long*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Todos`* — `items` *array*
- *`Time`* — `sort` *number*, `display` *date*, `untilSort` *number*, `until` *date*, `duration` *string*
- *`Lore`* — `lore` *long*
- *`Secrets`* — `secret` *long*
- *`ReadAloud`* — `readaloud` *long*
- *`Notes`* — `note` *long*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `leftBehind` → Item — „left behind"
- `happensAt` → Place — „happens at"
- `features` → Creature | Statblock | Faction | Hazard — „features"
- `knowledge` → Information — „knowledge about it"
- `onMap` → Map — „fought on"
- `loot` → Item | Information | Feat | Skill — „loot"
- `tableFor` → Table — „rolls on"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Chapter — `chapterOf` → „read as chapter"
- * — `describedIn` → „describes"
- Quest — `questAbout` → „concerned by"
- Map — `mapOf` → „maps"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Session`): `collection`, `notes`, `collection`, `collection`, `live`, `collection`, `collection`, `collection`, `collection`, `prep`, `description`, `fields`, `prose`, `relations`

### Story

`Story` · erbt von `Identity` ← `Prose` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Todos` ← `Time` ← `Lore` ← `Secrets` ← `ReadAloud` ← `Notes` ← `Source`

**Eigene Felder**

- `kind` *string*, `played` *string*, `summary` *long*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Todos`* — `items` *array*
- *`Time`* — `sort` *number*, `display` *date*, `untilSort` *number*, `until` *date*, `duration` *string*
- *`Lore`* — `lore` *long*
- *`Secrets`* — `secret` *long*
- *`ReadAloud`* — `readaloud` *long*
- *`Notes`* — `note` *long*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `happensAt` → Place — „happens at"
- `features` → Creature | Statblock | Faction | Hazard — „features"
- `knowledge` → Information — „knowledge about it"
- `onMap` → Map — „fought on"
- `loot` → Item | Information | Feat | Skill — „loot"
- `tableFor` → Table — „rolls on"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Chapter — `chapterOf` → „read as chapter"
- * — `describedIn` → „describes"
- Quest — `questAbout` → „concerned by"
- Map — `mapOf` → „maps"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Story (angepasst)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`, `collection`

---

## Rules

*Woran man sich hält.* — 32 Arten.

### Ability score method

`AbilityMethod` · erbt von `Rule` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `method` **Pflicht** *array | pointBuy | roll*, `scores` *array*, `budget` *0…∞*, `costs` *object*, `dice` *string*, `count` *1…12*, `scope` *character | party*, `template` *standard-array | point-buy | roll | group-pool*, `adjustments` *object*

**Geerbte Felder**

- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- Campaign — `allowsMethod` → „allowed in"
- GlossaryTerm — `explains` → „explained by"
- PlayerCharacter — `scoredWith` → „characters scored"
- Party — `abilityPool` → „pool of"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Action

`Action` · erbt von `Rule` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `actionType` **Pflicht** *link → ActionType*, `recharge` *string*, `uses` *string*, `attack` *melee weapon | ranged weapon | melee spell | ranged spell*, `ability` *str | dex | con | int | wis | cha | finesse | spell | primary*, `toHitBonus` *signed*, `reach` *number in ft*, `range` *measure in ft*, `target` *string*, `damageDice` *string*, `damageBonus` *signed*, `damageType` *DamageType: acid | bludgeoning | cold | fire | force | lightning | necrotic | piercing | poison | psychic | radiant | slashing | thunder*, `extraDamageDice` *string*, `extraDamageType` *DamageType: acid | bludgeoning | cold | fire | force | lightning | necrotic | piercing | poison | psychic | radiant | slashing | thunder*, `saveDc` *1…∞*, `saveAbility` *Ability: str | dex | con | int | wis | cha*, `round` *1…10*

**Geerbte Felder**

- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- GlossaryTerm — `explains` → „explained by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Action type

`ActionType` · erbt von `Rule` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `per` *turn | round*, `count` *1…∞*

**Geerbte Felder**

- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- GlossaryTerm — `explains` → „explained by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Ancestry

`Ancestry` · erbt von `Rule` ← `Proficiencies` ← `Choices` ← `Lore` ← `Image` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `size` *Size: tiny | small | medium | large | huge | gargantuan*, `speed` *measure in ft*, `abilityBonus` *object*, `abilityNote` *string*, `age` *string*, `darkvision` *number in ft*, `creatureType` *string*, `resistances` *DamageType: acid | bludgeoning | cold | fire | force | lightning | necrotic | piercing | poison | psychic | radiant | slashing | thunder*

**Geerbte Felder**

- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Proficiencies`* — `proficient` *Skill articles + Language articles + Item articles + Weapon articles + Weapon.category + Armor.armorType*, `expertise` *Skill articles + Language articles + Item articles + Weapon articles + Weapon.category + Armor.armorType*, `saves` *Ability: str | dex | con | int | wis | cha*
- *`Choices`* — `choices` *array*
- *`Lore`* — `lore` *long*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `subraceOf` → Ancestry — „subrace of"
- `grants` → Rule — „grants"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `tableFor` → Table — „rolls on"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- Ancestry — `subraceOf` → „subraces"
- PlayerCharacter — `hasAncestry` → „ancestry of"
- GlossaryTerm — `explains` → „explained by"
- PlayerCharacter — `chose` → „chosen by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Information | Knowledge — `knownBy` → „knows"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Ancestry (angepasst)`): `image`, `description`, `originOverview`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Background

`Background` · erbt von `Rule` ← `Proficiencies` ← `Choices` ← `Lore` ← `Image` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `startingEquipment` *long*

**Geerbte Felder**

- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Proficiencies`* — `proficient` *Skill articles + Language articles + Item articles + Weapon articles + Weapon.category + Armor.armorType*, `expertise` *Skill articles + Language articles + Item articles + Weapon articles + Weapon.category + Armor.armorType*, `saves` *Ability: str | dex | con | int | wis | cha*
- *`Choices`* — `choices` *array*
- *`Lore`* — `lore` *long*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `grants` → Rule — „grants"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `tableFor` → Table — „rolls on"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- PlayerCharacter — `hasBackground` → „background of"
- GlossaryTerm — `explains` → „explained by"
- PlayerCharacter — `chose` → „chosen by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Information | Knowledge — `knownBy` → „knows"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Background (angepasst)`): `image`, `description`, `originOverview`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Building stage

`BuildingStage` · erbt von `Rule` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `bonus` *string*, `gold` *0…∞*, `workers` *0…∞*, `days` *0…∞*, `housing` *0…∞*, `jobs` *0…∞*, `food` *number*, `morale` *number*, `wealth` *number*, `requirements` *long*

**Geerbte Felder**

- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `requires` → Rule — „requires"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `needs` → Item | MaterialGroup — „needs"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- GlossaryTerm — `explains` → „explained by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Class

`Class` · erbt von `Rule` ← `Proficiencies` ← `Choices` ← `Lore` ← `Image` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `hitDie` *4…12*, `primaryAbility` *Ability: str | dex | con | int | wis | cha*, `startingEquipment` *long*, `startingGold` *string*, `multiclassRequirement` *string*, `multiclassProficient` *Skill articles + Language articles + Item articles + Weapon articles + Weapon.category + Armor.armorType*, `subclassTitle` *string*, `casterProgression` *full | half | third | pact | artificer*, `spellAbility` *Ability: str | dex | con | int | wis | cha*

**Geerbte Felder**

- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Proficiencies`* — `proficient` *Skill articles + Language articles + Item articles + Weapon articles + Weapon.category + Armor.armorType*, `expertise` *Skill articles + Language articles + Item articles + Weapon articles + Weapon.category + Armor.armorType*, `saves` *Ability: str | dex | con | int | wis | cha*
- *`Choices`* — `choices` *array*
- *`Lore`* — `lore` *long*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `spellList` → Spell — „spell list"
- `grants` → Rule — „grants"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `tableFor` → Table — „rolls on"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- Subclass — `subclassOf` → „subclasses"
- PlayerCharacter — `hasClass` → „taken by"
- GlossaryTerm — `explains` → „explained by"
- PlayerCharacter — `chose` → „chosen by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Information | Knowledge — `knownBy` → „knows"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Class (angepasst)`): `image`, `description`, `classOverview`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Collection

`Collection` · erbt von `Rule` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `types` *array*, `tags` *array*, `fields` *array*

**Geerbte Felder**

- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- GlossaryTerm — `explains` → „explained by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- * — `inCollection` → „members (by hand)"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Shop — `sells` → „sold at"
- Shop — `buys` → „bought at"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Collection (angepasst)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`, `collection`

### Condition

`Condition` · erbt von `Rule` ← `Effects` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `kind` *condition | status*, `stage` *1…∞*, `recovery` *none | shortRest | longRest | longRestStep | save | special*

**Geerbte Felder**

- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Effects`* — `effects` *array*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `stageOf` → Condition — „stage of"
- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Condition — `stageOf` → „has stages"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- GlossaryTerm — `explains` → „explained by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Disease

`Disease` · erbt von `Condition` ← `Rule` ← `Effects` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `kind` *string*, `save` *Ability: str | dex | con | int | wis | cha*, `dc` *1…30*, `incubation` *string*, `transmission` *string*

**Geerbte Felder**

- *`Condition`* — `kind` *condition | status*, `stage` *1…∞*, `recovery` *none | shortRest | longRest | longRestStep | save | special*
- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Effects`* — `effects` *array*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `stageOf` → Condition — „stage of"
- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Condition — `stageOf` → „has stages"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- GlossaryTerm — `explains` → „explained by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Enhancement

`Enhancement` · erbt von `ItemFeature` ← `Rule` ← `Effects` ← `Image` ← `Lore` ← `Secrets` ← `Facts` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `rarity` *Item.rarity*, `attunement` *boolean*, `attunementNote` *string*, `bonusWeapon` *signed*, `bonusAc` *signed*, `bonusSpellAttack` *signed*, `bonusSave` *signed*

**Geerbte Felder**

- *`ItemFeature`* — `appliesTo` *array*, `namePrefix` *string*, `nameSuffix` *string*, `priceAdd` *0…∞*, `priceMult` *0…∞*, `mechanics` *two-handed | versatile | light | finesse*
- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Effects`* — `effects` *array*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Lore`* — `lore` *long*
- *`Secrets`* — `secret` *long*
- *`Facts`* — `fact` *long*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- GlossaryTerm — `explains` → „explained by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Item — `enchantedWith` → „enhances"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Starting equipment method

`EquipmentMethod` · erbt von `Rule` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `method` **Pflicht** *rules | gold | free*, `gold` *string*, `budget` *0…∞*, `magic` *object*, `itemTypes` *Item.itemType*

**Geerbte Felder**

- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- GlossaryTerm — `explains` → „explained by"
- Campaign — `allowsEquipment` → „allowed in"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Feat

`Feat` · erbt von `Rule` ← `Choices` ← `Effects` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `prerequisite` *string*, `repeatable` *boolean*

**Geerbte Felder**

- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Choices`* — `choices` *array*
- *`Effects`* — `effects` *array*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `grants` → Rule — „grants"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- GlossaryTerm — `explains` → „explained by"
- PlayerCharacter — `chose` → „chosen by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Information | Knowledge — `knownBy` → „knows"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Encounter | Story | Quest — `loot` → „found in"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Feature

`Feature` · erbt von `Rule` ← `Choices` ← `Effects` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `featureType` *string*

**Geerbte Felder**

- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Choices`* — `choices` *array*
- *`Effects`* — `effects` *array*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- GlossaryTerm — `explains` → „explained by"
- PlayerCharacter — `chose` → „chosen by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Glossary term

`GlossaryTerm` · erbt von `Rule` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `sort` *app | rule | condition | property | action | other*, `effect` *long*, `example` *long*, `translations` *array*

**Geerbte Felder**

- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `explains` → * — „explains"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- GlossaryTerm — `explains` → „explained by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Information

`Information` · erbt von `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Secrets` ← `Facts`

**Eigene Felder**

- `fields` *array*, `applies` *object*, `tier` *open | rumour | secret*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Secrets`* — `secret` *long*
- *`Facts`* — `fact` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `knownBy` → Creature | Party | Faction | Ancestry | Background | Class | Subclass | Feat — „known by"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- * — `knowledge` → „about"
- Knowledge — `includes` → „part of"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Encounter | Story | Quest — `loot` → „found in"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Inventory

`Inventory` · erbt von `Identity` ← `Prose` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Notes`

**Eigene Felder**

- `capacity` *number*, `copper` *number*, `unstowedCopper` *0…∞*, `grid` *grid*, `zones` *DrawTime: free action | bonus action | action | turn | round*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Notes`* — `note` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `holds` → Item — „holds"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Creature | Party | Item — `carries` → „carried by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Inventory`): `inventory`, `description`, `fields` (ohne Inventory.copper), `relations`

### Item feature — *abstrakt*

`ItemFeature` · erbt von `Rule` ← `Effects` ← `Image` ← `Lore` ← `Secrets` ← `Facts` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `appliesTo` *array*, `namePrefix` *string*, `nameSuffix` *string*, `priceAdd` *0…∞*, `priceMult` *0…∞*, `mechanics` *two-handed | versatile | light | finesse*

**Geerbte Felder**

- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Effects`* — `effects` *array*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Lore`* — `lore` *long*
- *`Secrets`* — `secret` *long*
- *`Facts`* — `fact` *long*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- GlossaryTerm — `explains` → „explained by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Item property

`ItemProperty` · erbt von `ItemFeature` ← `Rule` ← `Effects` ← `Image` ← `Lore` ← `Secrets` ← `Facts` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `abbreviation` *string*

**Geerbte Felder**

- *`ItemFeature`* — `appliesTo` *array*, `namePrefix` *string*, `nameSuffix` *string*, `priceAdd` *0…∞*, `priceMult` *0…∞*, `mechanics` *two-handed | versatile | light | finesse*
- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Effects`* — `effects` *array*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Lore`* — `lore` *long*
- *`Secrets`* — `secret` *long*
- *`Facts`* — `fact` *long*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- GlossaryTerm — `explains` → „explained by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Weapon | Item | Armor — `hasProperty` → „property of"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Knowledge

`Knowledge` · erbt von `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags`

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `knownBy` → Creature | Party | Faction | Ancestry | Background | Class | Subclass | Feat — „known by"
- `includes` → Information — „includes"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Knowledge (angepasst)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`, `knowledgeContents`

### Language

`Language` · erbt von `Rule` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `languageType` *standard | exotic | rare | secret*, `script` *string*, `typicalSpeakers` *string*

**Geerbte Felder**

- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- GlossaryTerm — `explains` → „explained by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Material group

`MaterialGroup` · erbt von `Collection` ← `Rule` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `materialTypes` *array*, `rarityMin` *Item.rarity*, `rarityMax` *Item.rarity*, `tags` *array*, `items` *Item articles*

**Geerbte Felder**

- *`Collection`* — `types` *array*, `tags` *array*, `fields` *array*
- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- GlossaryTerm — `explains` → „explained by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- * — `inCollection` → „members (by hand)"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Shop — `sells` → „sold at"
- Shop — `buys` → „bought at"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Recipe | BuildingStage — `needs` → „used in"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Collection (angepasst)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`, `collection`

### Recipe

`Recipe` · erbt von `Identity` ← `Prose` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Notes` ← `Secrets` ← `Lore`

**Eigene Felder**

- `trade` *Trade articles*, `tool` *Item articles*, `ability` *Ability: str | dex | con | int | wis | cha*, `dc` *number*, `time` *string*, `days` *number*, `checks` *1…∞*, `yieldCount` *number*, `onFailure` *string*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Notes`* — `note` *long*
- *`Secrets`* — `secret` *long*
- *`Lore`* — `lore` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `needs` → Item | MaterialGroup — „needs"
- `yields` → Item — „yields"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Campaign | Party | Creature — `craftsWith` → „crafted differently by"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"
- Creature | PlayerCharacter | Party — `crafting` → „worked on by"

**Gezeichnet** (aus `Recipe`): `crafting`, `description`, `fields`, `prose`, `relations`

### Rule Element

`Rule` · erbt von `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- GlossaryTerm — `explains` → „explained by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Skill

`Skill` · erbt von `Rule` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `ability` *Ability: str | dex | con | int | wis | cha*

**Geerbte Felder**

- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- GlossaryTerm — `explains` → „explained by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Encounter | Story | Quest — `loot` → „found in"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Spell

`Spell` · erbt von `Rule` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `level` *0…9*, `school` *abjuration | conjuration | divination | enchantment | evocation | illusion | necromancy | transmutation*, `castingTime` *1…∞*, `castingAction` *link → ActionType*, `castingUnit` *minute | hour*, `castingCondition` *string*, `rangeKind` *point | touch | self | sight | unlimited | special | radius | sphere | cone | line | cube | cylinder | hemisphere | emanation*, `range` *number in ft*, `components` *v | s | m*, `material` *string*, `materialCost` *0…∞*, `materialConsumed` *boolean*, `duration` *instant | timed | permanent | special*, `durationAmount` *1…∞*, `durationUnit` *round | minute | hour | day*, `concentration` *boolean*, `ritual` *boolean*, `higherLevels` *long*, `save` *Ability: str | dex | con | int | wis | cha*, `attack` *melee | ranged*, `damageTypes` *DamageType: acid | bludgeoning | cold | fire | force | lightning | necrotic | piercing | poison | psychic | radiant | slashing | thunder*

**Geerbte Felder**

- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- Statblock | PlayerCharacter | Item | Subclass | Ancestry | Feat | Faction | Rule — `casts` → „cast by"
- Class | Subclass — `spellList` → „on the spell list of"
- GlossaryTerm — `explains` → „explained by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Spell`): `spell`, `fields` (ohne Spell), `prose` (ohne Prose.paragraph), `composed`, `usedBy`, `relations`

### Statblock

`Statblock` · erbt von `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Abilities` ← `Proficiencies` ← `Vars` ← `Tactics` ← `Lore` ← `Image`

**Eigene Felder**

- `system` *string*, `size` *Size: tiny | small | medium | large | huge | gargantuan*, `creatureType` *string*, `alignment` *string*, `ac` *number*, `acNote` *string*, `hp` *number*, `hpFormula` *string*, `speed` *measure in ft*, `cr` *string*, `prof` *number*, `carryExtra` *gerechnet*, `combatRole` *string*, `senses` *string*, `languageNote` *string*, `resistances` *string*, `vulnerabilities` *string*, `immunities` *string*, `conditionImmunities` *link → Condition*, `legendaryActions` *1…∞*, `legendaryActionsLair` *1…∞*, `bonuses` *object*, `saveProf` *signed*, `minion` *boolean*, `primaryAbility` *Ability: str | dex | con | int | wis | cha*, `pbFrom` *leader | level*, `addPb` *ac | damage | dc | hp*, `hpPerLevel` *0…∞*, `tempHpPerLevel` *0…∞*, `token` *asset*, `spellAbility` *Ability: str | dex | con | int | wis | cha*, `casterLevel` *1…20*, `spellSlots` *array*, `spellDc` *gerechnet*, `spellAttack` *gerechnet*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Abilities`* — `str` *number*, `strMod` *gerechnet*, `dex` *number*, `dexMod` *gerechnet*, `con` *number*, `conMod` *gerechnet*, `int` *number*, `intMod` *gerechnet*, `wis` *number*, `wisMod` *gerechnet*, `cha` *number*, `chaMod` *gerechnet*, `initiative` *gerechnet*, `passivePerception` *gerechnet*
- *`Proficiencies`* — `proficient` *Skill articles + Language articles + Item articles + Weapon articles + Weapon.category + Armor.armorType*, `expertise` *Skill articles + Language articles + Item articles + Weapon articles + Weapon.category + Armor.armorType*, `saves` *Ability: str | dex | con | int | wis | cha*
- *`Vars`* — `bindings` *object*
- *`Tactics`* — `tactics` *long*
- *`Lore`* — `lore` *long*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*

**Kanten von hier**

- `composedOf` → Rule — „composed of"
- `belongsTo` → Creature — „belongs to"
- `casts` → Spell — „casts"
- `equips` → Item — „equips"
- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `instanceOf` → same — „instance of"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Story | Encounter — `features` → „appears in"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Encounter — `participates` → „fights in"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- Statblock | Item | CraftingOrder | Map | Encounter — `instanceOf` → „instances"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Statblock`): `image`, `token`, `statblock`, `fields` (ohne Statblock, Abilities, Proficiencies), `prose`, `usedBy`, `relations`

### Subclass

`Subclass` · erbt von `Rule` ← `Proficiencies` ← `Choices` ← `Lore` ← `Image` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `shortName` *string*, `casterProgression` *full | half | third | pact | artificer*, `spellAbility` *Ability: str | dex | con | int | wis | cha*

**Geerbte Felder**

- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Proficiencies`* — `proficient` *Skill articles + Language articles + Item articles + Weapon articles + Weapon.category + Armor.armorType*, `expertise` *Skill articles + Language articles + Item articles + Weapon articles + Weapon.category + Armor.armorType*, `saves` *Ability: str | dex | con | int | wis | cha*
- *`Choices`* — `choices` *array*
- *`Lore`* — `lore` *long*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `spellList` → Spell — „spell list"
- `subclassOf` → Class — „subclass of"
- `grants` → Rule — „grants"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `tableFor` → Table — „rolls on"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- GlossaryTerm — `explains` → „explained by"
- PlayerCharacter — `chose` → „chosen by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Information | Knowledge — `knownBy` → „knows"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Material substitution

`Substitution` · erbt von `Rule` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `replaces` *array*, `with` *array*, `withTags` *array*, `rarity` *same | atLeast | any*, `ratio` *1…∞*

**Geerbte Felder**

- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- Campaign — `allowsSubstitution` → „allowed in"
- GlossaryTerm — `explains` → „explained by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Table

`Table` · erbt von `Identity` ← `Prose` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Notes` ← `Secrets`

**Eigene Felder**

- `kind` *loot | encounter | name | shop | event | generic | deck | crafting*, `die` *string*, `columns` *array*, `rows` *array*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Notes`* — `note` *long*
- *`Secrets`* — `secret` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `entry` → * — „entry"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Place | Story | Encounter | Class | Subclass | Ancestry | Background — `tableFor` → „used at"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Table`): `table`, `description`, `fields` (ohne Table.rows), `prose`

### Trade

`Trade` · erbt von `Rule` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `tools` *Item articles*

**Geerbte Felder**

- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- GlossaryTerm — `explains` → „explained by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Trade (angepasst)`): `image`, `description`, `crafting`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Zone kind

`ZoneKind` · erbt von `Rule` ← `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Vars`

**Eigene Felder**

- `moveCost` *1…10*, `light` *bright | dim | dark*, `obscured` *none | light | heavy*, `hiddenUntil` *1…30*, `damage` *string*, `damageType` *string*, `save` *Ability: str | dex | con | int | wis | cha*, `saveDC` *1…30*, `condition` *link → Condition*, `trigger` *enter | start | end*

**Geerbte Felder**

- *`Rule`* — `kind` *RuleKind: rule | travel | sense | reward | boon | option | upgrade | facility | card | system*, `autolink` *boolean*, `key` *string*, `graph` *object*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Vars`* — `bindings` *object*

**Kanten von hier**

- `hasStage` → Rule — „has stage"
- `affects` → Rule — „affects"
- `casts` → Spell — „casts"
- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- Statblock — `composedOf` → „used in"
- Place | Rule — `hasStage` → „stage of building"
- Place — `buildOption` → „possible at"
- BuildingStage — `requires` → „required by"
- Rule — `affects` → „affected by"
- GlossaryTerm — `explains` → „explained by"
- Class | Subclass | Ancestry | Background | Feat — `grants` → „granted by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `zone` → „lies on"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

---

## Play

*Worauf man während der Sitzung schaut.* — 5 Arten.

### Board

`Board` · erbt von `Identity` ← `Prose` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Notes`

**Eigene Felder**

- `width` *number*, `height` *number*, `snap` *number*, `background` *asset*, `backgroundColor` *string*, `backgroundFit` *stretch | tile | fixed*, `backgroundMap` *link → Map*, `rules` *object*, `shapes` *array*, `anchors` *array*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Notes`* — `note` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `placed` → * — „on the board"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Board`): `board`, `fields` (ohne Board.shapes, Board.anchors)

### Crafting order

`CraftingOrder` · erbt von `Recipe` ← `Identity` ← `Prose` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Notes` ← `Secrets` ← `Lore`

**Eigene Felder**

- `progress` *0…∞*, `outcome` *open | succeeded | failed | aborted*, `started` *string*, `checks` *array*

**Geerbte Felder**

- *`Recipe`* — `trade` *Trade articles*, `tool` *Item articles*, `ability` *Ability: str | dex | con | int | wis | cha*, `dc` *number*, `time` *string*, `days` *number*, `checks` *1…∞*, `yieldCount` *number*, `onFailure` *string*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Notes`* — `note` *long*
- *`Secrets`* — `secret` *long*
- *`Lore`* — `lore` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `needs` → Item | MaterialGroup — „needs"
- `yields` → Item — „yields"
- `inLayer` → Layer — „from"
- `instanceOf` → same — „instance of"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Campaign | Party | Creature — `craftsWith` → „crafted differently by"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- Statblock | Item | CraftingOrder | Map | Encounter — `instanceOf` → „instances"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"
- Creature | PlayerCharacter | Party — `crafting` → „worked on by"

**Gezeichnet** (aus `CraftingOrder`): `crafting`, `fields`, `prose`, `relations`

### Encounter

`Encounter` · erbt von `Identity` ← `Prose` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Todos` ← `Tactics` ← `ReadAloud` ← `Notes` ← `Secrets` ← `Difficulty` ← `Played` ← `Source`

**Eigene Felder**

- `kind` *EncounterKind: combat | social | puzzle | exploration | hazard | trap | resource | story*, `xpBudget` *number*, `phase` *planned | running | done | skipped*, `round` *number*, `turn` *number*, `surprise` *string*, `solution` *long*, `hint` *long*, `goal` *long*, `check` *string*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Todos`* — `items` *array*
- *`Tactics`* — `tactics` *long*
- *`ReadAloud`* — `readaloud` *long*
- *`Notes`* — `note` *long*
- *`Secrets`* — `secret` *long*
- *`Difficulty`* — `difficulty` *1…20*
- *`Played`* — `playedAt` *string*, `playedIn` *link → Session*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `happensAt` → Place — „happens at"
- `features` → Creature | Statblock | Faction | Hazard — „features"
- `knowledge` → Information — „knowledge about it"
- `participates` → Creature | Statblock | Party — „in the fight"
- `onMap` → Map — „fought on"
- `loot` → Item | Information | Feat | Skill — „loot"
- `tableFor` → Table — „rolls on"
- `inLayer` → Layer — „from"
- `instanceOf` → same — „instance of"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- Statblock | Item | CraftingOrder | Map | Encounter — `instanceOf` → „instances"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Encounter`): `initiative`, `description`, `prose`, `fields`, `prose`, `fields`, `standing`, `collection`, `fields`, `collection`, `collection`, `collection`, `fields`, `prose`

### Map

`Map` · erbt von `Identity` ← `Prose` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Image` ← `Notes` ← `Secrets` ← `ReadAloud` ← `Played`

**Eigene Felder**

- `sheets` *array*, `floors` *array*, `floorReveal` *object*, `floorReleased` *object*, `baseHidden` *boolean*, `baseGmOnly` *boolean*, `kind` *world | region | settlement | district | building | battle*, `markerView` *symbol | name | image | card*, `gridShape` *none | square | hex*, `gridSize` *number*, `gridOffsetX` *number*, `gridOffsetY` *number*, `gridColor` *color*, `gridOpacity` *0…1*, `gridHidden` *boolean*, `snapTokens` *boolean*, `scale` *measure in m*, `lighting` *bright | dim | dark*, `fog` *boolean*, `released` *boolean*, `reveal` *array*, `revealOnMove` *boolean*, `walls` *array*, `tiles` *string*, `tileCols` *number*, `tileRows` *number*, `tileSize` *number*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Notes`* — `note` *long*
- *`Secrets`* — `secret` *long*
- *`ReadAloud`* — `readaloud` *long*
- *`Played`* — `playedAt` *string*, `playedIn` *link → Session*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `mapOf` → Place | Story — „map of"
- `insideMap` → Map — „inside"
- `marker` → * — „marker"
- `zone` → ZoneKind — „zone"
- `territory` → * — „territory"
- `inLayer` → Layer — „from"
- `instanceOf` → same — „instance of"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `insideMap` → „zoom into"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Encounter | Story — `onMap` → „fights here"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- Statblock | Item | CraftingOrder | Map | Encounter — `instanceOf` → „instances"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Map`): `map`, `description`, `fields`

### Note

`Note` · erbt von `Identity` ← `Description` ← `Status` ← `Visibility` ← `Tags`

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Description`* — `description` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

---

## Ohne Bereich

*Abstrakte Oberbegriffe — sie tragen keine Artikel.* — 38 Arten.

### Abilities — *abstrakt*

`Abilities`

**Eigene Felder**

- `str` *number*, `strMod` *gerechnet*, `dex` *number*, `dexMod` *gerechnet*, `con` *number*, `conMod` *gerechnet*, `int` *number*, `intMod` *gerechnet*, `wis` *number*, `wisMod` *gerechnet*, `cha` *number*, `chaMod` *gerechnet*, `initiative` *gerechnet*, `passivePerception` *gerechnet*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Asset

`Asset` · erbt von `Identity` ← `Prose` ← `Notes` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Image` ← `Source`

**Eigene Felder**

- `backend` *app | nas | external*, `ref` **Pflicht** *string*, `kind` *image | map | token | prop*, `mime` *string*, `width` *number*, `height` *number*, `bytes` *number*, `round` *boolean*, `frame` *object*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Notes`* — `note` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Book part — *abstrakt*

`BookPart` · erbt von `Identity` ← `Visibility` ← `Tags` ← `Source` ← `Notes`

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Notes`* — `note` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- * — `describedIn` → „describes"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Campaign state — *abstrakt*

`CampaignState`

**Eigene Felder**

- `currentSession` *link → Session*, `mode` *prep | play*, `playBoards` *link → Board*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Chapter

`Chapter` · erbt von `Identity` ← `Prose` ← `Description` ← `Visibility` ← `Tags` ← `Source` ← `Notes`

**Eigene Felder**

- `ordinal` *string*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Notes`* — `note` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `chapterOf` → Story — „chapter of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Choices — *abstrakt*

`Choices`

**Eigene Felder**

- `choices` *array*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- PlayerCharacter — `chose` → „chosen by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Description — *abstrakt*

`Description`

**Eigene Felder**

- `description` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Difficulty — *abstrakt*

`Difficulty`

**Eigene Felder**

- `difficulty` *1…20*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Effects — *abstrakt*

`Effects`

**Eigene Felder**

- `effects` *array*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Embedded article

`Embed` · erbt von `BookPart` ← `Identity` ← `Visibility` ← `Tags` ← `Source` ← `Notes`

**Eigene Felder**

- `target` **Pflicht** *link → Identity*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Notes`* — `note` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- * — `describedIn` → „describes"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Facts — *abstrakt*

`Facts`

**Eigene Felder**

- `fact` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Heading

`Heading` · erbt von `BookPart` ← `Identity` ← `Visibility` ← `Tags` ← `Source` ← `Notes`

**Eigene Felder**

- `level` *1…6*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Notes`* — `note` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- * — `describedIn` → „describes"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Identity — *abstrakt*

`Identity`

**Eigene Felder**

- `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Illustration

`Illustration` · erbt von `BookPart` ← `Image` ← `Identity` ← `Visibility` ← `Tags` ← `Source` ← `Notes`

**Geerbte Felder**

- *`Image`* — `image` *asset*, `caption` *string*, `alt` *string*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Notes`* — `note` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- * — `describedIn` → „describes"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Image — *abstrakt*

`Image`

**Eigene Felder**

- `image` *asset*, `caption` *string*, `alt` *string*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Layer

`Layer` · erbt von `Identity` ← `Prose` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Notes`

**Eigene Felder**

- `kind` *system | expansion | book | adventure | world | pack | campaign | player | test | overrides | group*, `order` *number*, `abbreviation` *string*, `published` *string*, `author` *string*, `version` *string*, `levels` *string*, `storyline` *string*, `groupBy` *category | publisher*, `play` *story | maps | boards | crafting | holdings | inspiration*, `takes` *array*, `defaultAudience` *Audience: public | campaign | players | gm*

**Geerbte Felder**

- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Notes`* — `note` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `layerOf` → Campaign — „Part of campaign"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- * — `inLayer` → „brings"
- Campaign — `activates` → „In play in"
- Campaign — `layerRule` → „Type rule in"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Layer (angepasst)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`, `contents`, `reader`

### Lore — *abstrakt*

`Lore`

**Eigene Felder**

- `lore` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Notes — *abstrakt*

`Notes`

**Eigene Felder**

- `note` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Paragraph

`Paragraph` · erbt von `BookPart` ← `Prose` ← `Identity` ← `Visibility` ← `Tags` ← `Source` ← `Notes`

**Eigene Felder**

- `kind` *text | list | table | sidebar | quote*

**Geerbte Felder**

- *`Prose`* — `paragraph` *long*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Notes`* — `note` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- * — `describedIn` → „describes"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Played — *abstrakt*

`Played`

**Eigene Felder**

- `playedAt` *string*, `playedIn` *link → Session*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Proficiencies — *abstrakt*

`Proficiencies`

**Eigene Felder**

- `proficient` *Skill articles + Language articles + Item articles + Weapon articles + Weapon.category + Armor.armorType*, `expertise` *Skill articles + Language articles + Item articles + Weapon articles + Weapon.category + Armor.armorType*, `saves` *Ability: str | dex | con | int | wis | cha*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Text — *abstrakt*

`Prose`

**Eigene Felder**

- `paragraph` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Read aloud — *abstrakt*

`ReadAloud`

**Eigene Felder**

- `readaloud` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Read-aloud text

`ReadAloudText` · erbt von `BookPart` ← `ReadAloud` ← `Identity` ← `Visibility` ← `Tags` ← `Source` ← `Notes`

**Geerbte Felder**

- *`ReadAloud`* — `readaloud` *long*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Source`* — `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*
- *`Notes`* — `note` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- * — `describedIn` → „describes"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Rule mechanic

`RuleMechanic` · erbt von `Layer` ← `ShapeDefaults` ← `Identity` ← `Prose` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Notes`

**Eigene Felder**

- `method` *weight | slots | grid | shapes | crafting | recipeLearning | inspiration*, `leftOver` *party | floor*

**Geerbte Felder**

- *`Layer`* — `kind` *system | expansion | book | adventure | world | pack | campaign | player | test | overrides | group*, `order` *number*, `abbreviation` *string*, `published` *string*, `author` *string*, `version` *string*, `levels` *string*, `storyline` *string*, `groupBy` *category | publisher*, `play` *story | maps | boards | crafting | holdings | inspiration*, `takes` *array*, `defaultAudience` *Audience: public | campaign | players | gm*
- *`ShapeDefaults`* — `shapeGroups` *array*, `shapeItems` *array*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Notes`* — `note` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `compatibleWith` → RuleMechanic — „compatible with"
- `extendsMechanic` → RuleMechanic — „extends"
- `excludesMechanic` → RuleMechanic — „excludes"
- `inLayer` → Layer — „from"
- `layerOf` → Campaign — „Part of campaign"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- RuleMechanic — `compatibleWith` → „also works with"
- RuleMechanic — `extendsMechanic` → „extended by"
- RuleMechanic — `excludesMechanic` → „excluded by"
- * — `inLayer` → „brings"
- Campaign — `activates` → „In play in"
- Campaign — `layerRule` → „Type rule in"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Layer (angepasst)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`, `contents`, `reader`

### Rule system

`RuleSystem` · erbt von `Layer` ← `Identity` ← `Prose` ← `Status` ← `Description` ← `Visibility` ← `Tags` ← `Notes`

**Eigene Felder**

- `sort` *inventory | partyInventory | items | crafting | abilities | equipment | character | magic | creatures | travel | units | map | combat | table*

**Geerbte Felder**

- *`Layer`* — `kind` *system | expansion | book | adventure | world | pack | campaign | player | test | overrides | group*, `order` *number*, `abbreviation` *string*, `published` *string*, `author` *string*, `version` *string*, `levels` *string*, `storyline` *string*, `groupBy` *category | publisher*, `play` *story | maps | boards | crafting | holdings | inspiration*, `takes` *array*, `defaultAudience` *Audience: public | campaign | players | gm*
- *`Identity`* — `name` **Pflicht** *string*, `id` **Pflicht** *string*, `aliases` *array*, `cover` *string*, `icon` *icon*
- *`Prose`* — `paragraph` *long*
- *`Status`* — `status` *State: idea | prepared | ready*
- *`Description`* — `description` *long*
- *`Visibility`* — `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*
- *`Tags`* — `tags` *tags*
- *`Notes`* — `note` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `partOf` → Place | Story | Event | Layer | Chapter | Rule | Faction — „part of"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `layerOf` → Campaign — „Part of campaign"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Place | Story | Quest | Event | Board | Encounter | Layer | Chapter | BookPart | Rule | Faction — `partOf` → „contains"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- * — `inLayer` → „brings"
- Campaign — `activates` → „In play in"
- Campaign — `layerRule` → „Type rule in"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `Layer (angepasst)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`, `contents`, `reader`

### Secrets — *abstrakt*

`Secrets`

**Eigene Felder**

- `secret` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Default shapes — *abstrakt*

`ShapeDefaults`

**Eigene Felder**

- `shapeGroups` *array*, `shapeItems` *array*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Source — *abstrakt*

`Source`

**Eigene Felder**

- `publication` *string*, `page` *string*, `anchor` *string*, `url` *string*, `srd` *boolean*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Status — *abstrakt*

`Status`

**Eigene Felder**

- `status` *State: idea | prepared | ready*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Tactics — *abstrakt*

`Tactics`

**Eigene Felder**

- `tactics` *long*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Tags — *abstrakt*

`Tags`

**Eigene Felder**

- `tags` *tags*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Time — *abstrakt*

`Time`

**Eigene Felder**

- `sort` *number*, `display` *date*, `untilSort` *number*, `until` *date*, `duration` *string*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Todos — *abstrakt*

`Todos`

**Eigene Felder**

- `items` *array*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Variables — *abstrakt*

`Vars`

**Eigene Felder**

- `bindings` *object*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Visibility — *abstrakt*

`Visibility`

**Eigene Felder**

- `audience` *Audience: public | campaign | players | gm*, `revealedTo` *link → Creature | Party | Faction*, `hiddenFrom` *link → Creature | Party | Faction*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Visibility by group — *abstrakt*

`VisibilityRules`

**Eigene Felder**

- `visibilityRules` *array*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

### Vitals — *abstrakt*

`Vitals`

**Eigene Felder**

- `hp` *number*, `hpTemp` *number*, `hitDiceLeft` *number*, `deathSuccess` *number*, `deathFail` *number*, `inspiration` *boolean*, `inspirationPoints` *0…∞*, `inspirationPotency` *0…∞*, `potencyOffer` *link → Creature*, `legendaryActionUsed` *boolean*, `conditions` *link → Condition*, `nat1` *number*, `slotsUsed` *array*, `concentration` *link → Spell*, `durations` *object*, `hidden` *boolean*, `turnUsed` *action | bonus | reaction*

**Kanten von hier**

- `inCollection` → Collection — „in collection"
- `describedIn` → Article | Story | BookPart — „described in"
- `knowledge` → Information — „knowledge about it"
- `inLayer` → Layer — „from"
- `variantOf` → * — „variant of"
- `overrides` → * — „replaces"

**Kanten hierher**

- GlossaryTerm — `explains` → „explained by"
- Quest — `questAbout` → „concerned by"
- Map — `marker` → „on the map"
- Map — `territory` → „holds ground on"
- Board — `placed` → „lies on"
- Event — `involves` → „took part in"
- Table — `entry` → „rolled on"
- Campaign — `enables` → „Enabled in"
- Campaign — `prefers` → „Preferred in"
- * — `variantOf` → „has variants"
- * — `overrides` → „replaced by"

**Gezeichnet** (aus `(Vorgabe)`): `image`, `description`, `fields`, `linked`, `prose`, `parts`, `composed`, `usedBy`, `standing`, `relations`

