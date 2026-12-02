---
id: "F-026"
title: "Inventar"
typ: "feature"
epic: "[[EP-04 Spielererlebnis]]"
beschreibung: "Liste und Raster, Behälter und Zonen, Ausrüstungsfigur, Ziehen und Verstauen, Gruppeninventar, Gegenstände als Instanz."
tags: ["vtt", "feature"]
---
# F-026 Inventar

Liste und Raster, Behälter und Zonen, Ausrüstungsfigur, Ziehen und Verstauen, Gruppeninventar, Gegenstände als Instanz.

Epic: [[EP-04 Spielererlebnis]]

## Stories

<!-- stories:anfang — erzeugt von anforderungen.mjs, nicht von Hand ändern -->
25 Stories · 65 Punkte · 8 steht · 8 teils · 9 offen

| Story | Rolle | Prio | Stand |
|---|---|---|---|
| [[REQ-064]] Inventar als Liste | Spieler | 2 | steht |
| [[REQ-065]] Inventar als Raster | Spieler | 4 | steht |
| [[REQ-183]] Gruppeninventar | Spieler | 3 | steht |
| [[REQ-214]] Ausrüstungsfigur | Spieler | 4 | steht |
| [[REQ-215]] Tragraster aus Grösse und Stärke | Spieler | 3 | teils |
| [[REQ-216]] Behälter in Behältern | Spieler | 3 | teils |
| [[REQ-217]] Ziehen am Bogen | Spieler | 3 | steht |
| [[REQ-225]] Fallenlassen und Verstauen | Spieler | 3 | teils |
| [[REQ-275]] Erhaltene Gegenstände als Instanz | Spieler | 2 | teils |
| [[REQ-276]] Unverstaute Gegenstände gelten als liegengelassen | Spielleitung | 4 | offen |
| [[REQ-277]] Gegenstände mit Form spiegeln | Spieler | 4 | offen |
| [[REQ-320]] Formen frei malen, auch nicht rechteckig | Spielleitung | 2 | offen |
| [[REQ-321]] Stapel im Raster | Spieler | 2 | offen |
| [[REQ-322]] Besondere Zonen mit eigenen Regeln | Spieler | 2 | teils |
| [[REQ-323]] Alle möglichen Plätze eines Gegenstands | Spieler | 2 | teils |
| [[REQ-324]] Hände als Plätze mit Regeln | Spieler | 2 | teils |
| [[REQ-325]] Gegenstandsartikel im Detailbereich | Spieler | 2 | offen |
| [[REQ-326]] Ziehen und Ablegen im Raster | Spieler | 2 | offen |
| [[REQ-327]] Packen am Telefon | Spieler | 2 | offen |
| [[REQ-328]] Ablage für nicht Verstautes | Spieler | 2 | offen |
| [[REQ-333]] Vorgaben für Formen und Stapel | Spielleitung | 2 | teils |
| [[REQ-355]] Tragraster, Zonen und Behälter einstellen | Spielleitung | 2 | steht |
| [[REQ-356]] Tragblatt aus Bausteinen mit Zonen und Bedingungen | Spielleitung | 2 | steht |
| [[REQ-391]] Tragestufen mit Folgen | Spieler | 3 | offen |
| [[REQ-408]] Unverstautes wandert ins Gruppeninventar statt zu Boden, einstellbar an der Raster-Ebene | Spielleitung | 1 | steht |
<!-- stories:ende -->

## Ausrüsten in die Hände (T-244, Demo-Etappe)

Im Reiter **Gear** einer Figur stehen über dem Raster die Hände. Ein Stück
antippen (Raster, Liste, „Not stowed"), dann eine Hand — oder mit der Maus
hinziehen. Gerechnet wird in `packages/model/src/wield.ts`: `wieldPlan`
sagt, ob der Griff geht und wer weichen muss, `applyWield` schreibt die
Kanten (`holds.props.slot`, `holds.props.grip: two` für beide Hände),
`wieldOptions` listet alle Ziele mit ✓/⚠/✗ und Grund, `handChecks` sagt,
was die Hände erlauben. Was die Hände sperren, rechnet weiter `handState`
(T-247) — dieselbe Sperre in „Your turn".

```mermaid
flowchart TD
  A[Stück antippen<br>Raster · Liste · Not stowed] --> B[Hand antippen<br>oder hinziehen]
  B --> C{wieldPlan}
  C -- Grund --> X[✗ Hinweis, nichts ändert sich]
  C -- frei --> W[applyWield schreibt holds]
  C -- belegt --> D[Warnung: verstauen · fallen lassen · abbrechen]
  C -- vielseitig beidhändig, Nebenhand gebraucht --> G[Warnung: Griff wechselt auf eine Hand]
  D -- verstauen --> S[stowSpots: freier Platz im Raster, sonst Not stowed]
  D -- fallen lassen --> F[tier ground]
  S --> W
  F --> W
  G --> W
  W --> H[handState → Hände, Prüfungen, Your turn mit 🔒 Grund]
```

Zweite Etappe (T-244): Gürtel als Gegenstand mit Raster und Verbund,
Köcher mit Filter, Verstaukosten aus dem Modul, Stapel teilen, Anker,
schwebende Werkzeugleiste, Telefon-Muster.

## Das Gear erklärt sich (T-365, E-153)

Was das ältere Inventory-Design besser zeigte, steht jetzt im Reiter
**Gear**: über dem Raster die Herleitung (V1, „Small 4×4 + extra 2×2
(STR 14 → +2)“, Naht zwischen den Bausteinen, Sperrfelder schraffiert),
je Stück die **Ziehzeit mit Begründung** (V2) in Liste, Detail und
Tooltip, die Zonen getönt mit Legende statt Kürzeln (V3), kein Zonenmalen
im Gear — die Leitung findet „Edit zones“ nach Rules & options (V4), die
**Körperplätze** des Moduls mit Ringen je Hand, einem Rüstungsplatz und
dem Zähler der Einstimmung (V5), und jeder Behälter als **eigener
Bereich** neben „Carried“, am Telefon untereinander und zuklappbar
(V7, Klappstand am Konto). V6 (Figur wählbar) entfällt. Gerechnet wird in
`packages/model/src/gear.ts` (Datenmodell G16), die Stufe weiter in
`drawStage`.

```mermaid
flowchart LR
  P[Stück] --> K[Kette: Platz oder Zone<br>in Carried]
  K --> B1[Behälter +1<br>oder eigene langsamere Zone]
  B1 --> B2[… jeder weitere Behälter]
  B2 --> S[drawStage → Stufe]
  S --> R[drawReason → „turn (zone action, Bag of Holding +1)“]
```

Seit 4.11.2026 (Nachtrag der Leitung 22.10.) stehen die Bereiche nicht
nur im Gear: auch das Inventar der Gruppe und die Seite eines Inventars
oder Behälters zeigen jeden Behälter darin als eigenen, zuklappbaren
Bereich; der erste heisst „Carried“, wo eine Figur oder Gruppe trägt,
sonst wie das Inventar. Ein Behälter in einem Behälter öffnet sich weiter
in seinem Bereich.

Offen: Gurt und Rücken als besondere Plätze (T-367), Kleidung einzeln
mit neuem AC-System (T-388); Ziehzeit in „Your turn“ (Combat) noch nicht;
Behälter in Behältern als eigener Bereich oben.

## Näher am Design (30.11.2026)

Auftrag der Leitung: die Ansicht dem Inventory-Design annähern. Jedes
Stück steht im Raster als **eine Kachel mit Namen** (maskiert auf seine
Form, längs bei einem Spalt breiten Stück), die Zonen sind blasser, der
Kopf jedes Bereichs zählt die Stücke, die Liste darunter liest sich als
Block. Ein leerer Bereich sagt, was zu tun ist, ein ladender zeigt einen
Umriss. **Verschieben** zur Gruppe, zu Mitgliedern und in Behälter geht
mit Knöpfen unter „Move to“, und das Stück liegt gleich am ersten freien
Platz im Raster des Ziels (`moveHeld` mit `spot`, nur wo die Form am Ziel
selbst steht — Truhe der Gruppe, Behälter). Abgleich und Bilder:
[docs/vorschlaege/Inventar-Design-Abgleich.md](../../docs/vorschlaege/Inventar-Design-Abgleich.md).

```mermaid
flowchart LR
  A[Stück in der Liste wählen] --> B[Move to: Party · Mitglied · Into …]
  B --> C{Form am Ziel?}
  C -- Truhe der Gruppe / Behälter --> D[firstFreeSpot → gx, gy, rot]
  C -- Inventar einer Figur --> E[ohne Platz: not in the grid]
  D --> F[moveHeld schreibt beide Inventare]
  E --> F
```

### Vorsehen statt einräumen (01.12.2026)

Seit #487 legte „Party: …“ ein Stück sofort in die Truhe; vorher landete
es ohne Platz in der Liste der Gruppe, und die Gruppe entschied, wohin.
Basil wollte beides. Neben „Party: …“ steht jetzt **„Set aside“**: es
gibt das Stück der Gruppe ohne Platz (`moveHeld` ohne `spot`), es steht
dort unter „not in the grid“ und wird mit „Into the grid“ oder durch
Ziehen eingeräumt. Angeboten nur, wo die Kampagne mit Raster spielt
(`Campaign.inventory: grid`) — sonst gibt es keinen Unterschied. Ein
Stück, das unverstaut war (`unstowed`, T-140), bleibt es auch hier.
Geprüft in `apps/web/e2e/inventar-design.spec.ts` (Spielerin und Leitung).

## Wegwerfen und Verkaufen am Stück (T-407, REQ-404)

Am gewählten Stück stehen **Discard** und **Sell** statt „Remove". Remove
nahm nur die `holds`-Kante weg und liess die Instanz liegen: ein Stück, das
niemand hält und keine Liste zeigt. Jetzt rechnet `discardPiece`
(`packages/model/src/discard.ts`) den Stapel; ist er ganz weg und war das
Stück eine Instanz, die sonst niemand hält, **geht sie mit**. Ein
Grundartikel geht nie mit. Der Server (`apps/server/src/wegwerfen.ts`)
schreibt gegen die gelesene Revision, prüft die Sperre für Reserviertes
(T-134) und protokolliert `inventory.discarded` samt alter Kante und
gelöschter Instanz. **Undo** legt beides zurück, einmal und nur, solange das
Inventar unverändert ist.

**Sell** fragt `GET /api/inventories/:id/sell-offers`: die sichtbaren Läden
mit ihrem Ankaufspreis (`buybackFor`, E-045 b, E-175), die am Ort der Szene
oder Karte im Spiel zuerst (`shopsHere`). Verkauft wird über die Route des
Ladens (T-133), damit Preis, Sperre und Protokoll an einer Stelle stehen.
Aus der Truhe der Gruppe verkauft jedes Mitglied für die Gruppe; das Geld
geht in den Beutel des Inventars, aus dem verkauft wird. Gerechnet wird in
der Grundwährung (Kupfer), gezeigt über `formatMoney`; Münzsorten folgen
nach E-129/E-130.

```mermaid
flowchart TD
  A[Stück gewählt] --> B{Reserviert?}
  B -- ja --> R[Meldung: erst freigeben]
  B -- nein --> C{Discard oder Sell}
  C -- Discard --> D[Rückfrage + Anzahl]
  D --> E[discardPiece: Stapel kleiner oder weg]
  E --> F{Instanz, die niemand hält?}
  F -- ja --> G[Instanz löschen, im Protokoll festhalten]
  F -- nein --> H[nur die Kante]
  G --> U[Undo: Kante und Instanz zurück, solange unverändert]
  H --> U
  C -- Sell --> S[sell-offers: Läden mit Ankaufspreis, Here zuerst]
  S --> T[Laden + Anzahl wählen]
  T --> V[POST /api/shops/:id/sell — Münzen in den Beutel]
```

Wo eine Figur ist, kennt das Modell nicht; „Here" heisst darum: der Laden
teilt eine Kante mit Szene oder Karte im Spiel, oder liegt (`partOf`) in
einem Ort, den sie nennen oder der sie nennt.

## Gegenstandsmerkmale (T-324, E-163)

Was an einen Gegenstand kommt, ohne selbst einer zu sein, ist ein
**Regelartikel** der Art `ItemFeature` — wie ein Monstermerkmal am
Statblock. Zwei Sorten: die **Eigenschaft** (`ItemProperty`: Finesse,
Versatile, Two-Handed) hängt mit `hasProperty` am Gegenstand, das
**Enhancement** (+1 Weapon, Silvered) mit `enchantedWith` an einem Stück.
Was ein Merkmal am Bogen bewirkt, steht in seinem Feld `mechanics`, nicht
in seinem Namen; was es bei diesem Gegenstand heisst (Versatile 1d10,
Thrown 20/60), an der Kante. Name, Preis und Boni des Stücks rechnet das
Lesen (D8). Migration 163 hat die eingelesenen Varianten zu Enhancements
gemacht; Felder, die ein Merkmal nicht trägt, stehen in ihren Notizen.

```mermaid
flowchart LR
  W[Longsword<br>Weapon] -- hasProperty<br>damage 1d10 --> V[Versatile<br>ItemProperty<br>mechanics: versatile]
  S[Stück von Longsword] -- instanceOf --> W
  S -- enchantedWith --> P[+1 Weapon<br>Enhancement<br>Präfix, Aufpreis, Bonus]
  S -- enchantedWith --> Si[Silvered<br>Enhancement]
  V -. mechanics .-> B[Bogen: Griff mit beiden Händen<br>nimmt den Würfel der Kante]
  P -. enhanceItem .-> N[„+1 Silvered Longsword“<br>Preis gerechnet]
```

## Vorgabeformen (T-394, E-165)

Form und Stapel eines Gegenstands werden beim Lesen gerechnet (D8): aus
dem Untermodul „Default shapes“ des Inventarmoduls — Gruppen und Werte je
Gegenstand —, nicht aus Artikeln je Gegenstand. Die Werte stehen in der
Ebene der Mechanik **Grid** und kommen so mit dem Regelwerk (D90); eine
Kampagne schaltet sie auf und passt sie mit einer eigenen Ebene darüber an. Der erste Treffer gilt:

```mermaid
flowchart TD
  A["Item.rows am Gegenstand?"] -- ja --> E1["eigene Angabe (item)"]
  A -- nein --> B["eigene Form im Untermodul?"]
  B -- ja --> E2["own (auch: keine)"]
  B -- nein --> C["Referenzgegenstand?"]
  C -- ja --> C2["dessen Form, Kette ≤ 6 (reference)"]
  C -- nein --> D["Gruppe trägt nicht?"]
  D -- ja --> E3["keine Form (none)"]
  D -- nein --> F["Auswahl nach Preis?"]
  F -- ja --> E4["Zufallsform aus der Id (random)"]
  F -- nein --> G["Form der Gruppe oder ihres Referenzgegenstands (group)"]
```

Ein Stapel am Gegenstand oder im Untermodul gilt über jeder geerbten Form.
Die Herkunft kommt mit dem Artikel (`refs.shape`). Regel: G15 in
`docs/Datenmodell.md`; Code: `packages/model/src/defaultShapes.ts`.

**Übersicht und Wahl am Gegenstand** (T-394): `/inventory/shapes`
(Rules & options › Inventory › Item shapes) zeigt links die Gruppen,
rechts die Gegenstände mit geltender Form, Herkunft und der Marke „local“
für eigene Angaben; das Element Shape am Gegenstand sagt, woher seine
Form kommt, und setzt Gruppe und Referenzgegenstand („Group &
reference“). Geschrieben wird in die Karte `ShapeDefaults` einer
Formebene, gegen die gelesene Revision.

**Ankerzelle** (REQ-402, T-406): Wer ein liegendes Stück an einer seiner
Zellen wählt, hält es dort; ein Tippen auf ein freies Feld legt es so ab,
dass genau diese Zelle dort liegt (`grabAnchor`, `placeByAnchor`). Aus
„Not stowed“ hält man es am ersten belegten Feld der obersten Zeile
(`defaultAnchor`). Die Ankerzelle ist markiert.

## Ziehstufe und Kosten der Hände in der Seite (T-350)

Stand 29.10.2026. Jedes Stück nennt seine Ziehstufe die Kette hinauf (`drawStage`); ein eingebettetes Inventar bekommt die Stufe seines Behälters mit. Die Hände nennen die Kosten aus `handActions`.

## Stapel, Körperzeile, Bilder aus dem Inventar-Layer (01.12.2026)

Basils Wünsche nach dem Design-Durchgang:

- **Stapel teilen und zusammenführen.** „Split off“ mit Anzahl nimmt Stück
  auf eine neue Kante ohne Platz (`splitHeld`); „Merge with …“ oder ein
  Stapel, auf einen gleichen gezogen, führt zusammen (`mergeHeld`). Gleich
  heisst derselbe Gegenstand oder Stücke derselben Vorlage ohne Eigenes
  (`sameKindHeld`, wie `receivePiece` stapelt). Reserviertes und
  Getragenes bleiben, wie sie sind.
- **Körper.** Schultern, Rüstung und Beine teilen sich eine Zeile
  (`BodyGroup.row`), die Halskette ist eine — `slotLimits: neck:1`, an
  der Kampagne unter Rules & options änderbar (Migration 180).
- **Raster am Telefon.** Eine Zelle darf bis 2.9rem wachsen, soweit der
  Kasten reicht (vorher höchstens 2.1rem, rund 34 px; jetzt rund 45 px
  bei 390 px Breite).
- **Bilder aus dem Inventar-Layer.** Das Inventar ist ein eigener Layer
  als Ruleset und bringt die Bilder mit, weil sie der Form entsprechen
  müssen. Ein Wert je Gegenstand in `ShapeDefaults` nennt das Bild
  (`image`); es gilt wie `Item.inventoryImage`, solange der Gegenstand
  keines nennt, und der Gegenstand im fremden Buch bleibt unberührt.

```mermaid
flowchart LR
  U[Bilder hochladen<br/>Into layer: Inventar] --> V[Assign to items…]
  V --> M[match-images:<br/>Name/Alias ohne Base]
  M --> W[Leitung wählt, wo mehrdeutig]
  W --> P[PUT /api/inventory/shapes<br/>shapeItems: id, image]
  P --> L[(Inventar-Layer<br/>ShapeDefaults)]
  L --> R[withDefaultShape beim Lesen<br/>→ Item.inventoryImage]
  R --> G[Bild im Raster]
```


## Stand: Unverstautes in die Gruppe (REQ-408, D115)

Seit 2.12.2026: was nach `Campaign.stowing` noch unverstaut ist, wandert
ins Gruppeninventar, weiter nicht verstaut; die Raster-Mechanik kann mit
`leftOver: floor` das Liegenlassen an der Sitzung zurückholen. Geld kommt
als `Inventory.unstowedCopper` an (Tavernenbilanz), „Stow“ legt es in den
Beutel. Migration 186.
