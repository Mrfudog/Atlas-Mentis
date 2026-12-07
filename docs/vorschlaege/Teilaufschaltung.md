# Teilaufschaltung: Ebene → Typ → Artikel, mit Abhängigkeiten

Vorschlag vom 4.12.2026, **nichts umgesetzt**. Stories: REQ-423 bis REQ-428
(Feature [F-004 Ebenen & Stapel](../../VTT/Features/F-004%20Ebenen%20%26%20Stapel.md)). Abgestimmt mit dem Konzept
„Sichtbarkeit in Stufen im selben Layer“ (T-509, Variante A „Kaskade im
Layer“), das parallel zur Entscheidung steht.

## Der Wunsch

Die Leitung will auf der Kampagnenseite (und im Popup der Kopfleiste)

1. eine Ebene **aufklappen, auch wenn sie nicht in der Kampagne ist**, und
   daraus **einzelne Typen** aufnehmen;
2. einen Typ **aufklappen** und **einzelne Artikel** aufschalten;
3. dabei die **Abhängigkeiten mitnehmen** — ein Statblock ohne seine
   Aktionen ist unvollständig.

## Zwei Wörter, zwei Fragen

„Aufschalten“ heisst hier, was es im Code heisst: **in den Stapel bringen**
(`inPlay`, die nullte Frage). Das T-509-Konzept braucht dasselbe Wort auch
für „für Spielende freigeben“ (Sichtbarkeit). Das sind zwei Fragen in der
festen Reihenfolge der Regeln (CLAUDE.md, „Die nullte Frage“, „Zwei Fragen“):

| | Frage | Wer fragt | Speichert |
|---|---|---|---|
| **Stapel** (dieser Vorschlag) | Ist der Artikel in dieser Kampagne überhaupt da? | `inPlay`, `playStack` | Kanten an der Kampagne: `activates` (mit `types`/`areas`), `enables` |
| **Sichtbarkeit** (T-509) | Wer von denen, für die er da ist, sieht ihn? | `articleVisible`, danach `redactEntity` | `visibilityRules`, `Visibility` am Artikel, neu `Layer.audienceByType` |

Beide brauchen **dieselbe Abhängigkeitsrechnung** („was gehört mit dazu“).
Der Vorschlag ist darum: **eine Regel an der Kantenart, drei Nutzer** —
Stapel, Freigabe für Spielende und Übernahme dev → prod (Rückfrage R1).

## Ist-Stand im Code (preprod, 4.12.)

Das Modell kann fast alles schon; es fehlt die Oberfläche, die Abhängigkeit und die Leistung.

| Baustein | Steht | Wo |
|---|---|---|
| Ebene teilweise aufschalten (Bereiche, Arten) | ja, `activates.props.areas/types` (T-105, REQ-255) | `packages/model/src/stack.ts` (`filterOf`, `passesFilter`) |
| Typ-Regel für eine ganze Gruppe | ja, `layerRule` (T-187) | `stack.ts` (`layerRules`, `ruleFor`) |
| Einzelne Artikel aus einer nicht aufgeschalteten Ebene | ja, `enables` (T-187), Rang `PICK_RANK` unter jeder Ebene | `stack.ts` (`enabledArticles`), `PUT/DELETE /api/campaigns/:c/enabled/:id` |
| Baum Ebene → Art → Artikel mit Häkchen | ja, aber **nur an der Ebenenseite** (Element `contents`, T-189) | `apps/server/src/quelleninhalt.ts`, `apps/web/src/app/artikel/quelleninhalt.ts` |
| Typauswahl auf der Kampagnenseite | **nur für aufgeschaltete oder Vergleichsebenen** (`@if ((l.active \|\| l.compare) …)`) | `apps/web/src/app/verwaltung/ebenen.ts` |
| Artikel in der Typauswahl der Kampagnenseite | **nein** | – |
| Abhängigkeiten beim Aufschalten | **nein** | – |
| Abhängigkeiten bei der Übernahme | ja, fest im Code: `belongsTo`, `partOf` ganz, `carries`, `holds`, `instanceOf` tief, alles andere einen Schritt | `packages/model/src/uebernahme.ts` (`withDependencies`) |
| Baum seitenweise | **nein**: `GET /api/layers/:layer/contents` liefert alle Artikel aller Arten auf einmal (verletzt P3 bei einem Buch mit Tausenden) | `quelleninhalt.ts` |
| Ein Artikel aus einer gebrachten Art ausnehmen | **nein** (`inLayer` mit `mode: 'removes'` schriebe ins Buch) | – |

## Der Baum

```mermaid
flowchart TD
  K[Kampagnenseite / Popup] --> L1["Ebene: Monster Manual<br/>☐ nicht im Spiel · ▸"]
  L1 --> T1["☑ Statblock 450"]
  L1 --> T2["◐ Action 1 200<br/>(mitgenommen: 380)"]
  L1 --> T3["☐ Creature 450 · ▸"]
  T3 --> A1["☑ Goblin (einzeln)"]
  T3 --> A2["☐ Owlbear"]
  T1 -. Vorschau .-> V["Wird mitgenommen: 380 Actions, 60 Features<br/>Warnung: 142 Statblocks wirken Zauber aus PHB 2014 (nicht im Spiel)"]
```

- Jede Ebene ist aufklappbar, **auch ausserhalb des Stapels**, für die
  Leitung der laufenden Kampagne und die Verwaltung (wer sie lesen darf wie
  in der Leseansicht vor dem Aufschalten, `vorschauEbenen`).
- Ein Häkchen hat drei Zustände: an, aus, **teils** (einige Arten, einige
  Artikel, oder nur Mitgenommenes). Der Teilzustand sagt in Worten, woher:
  „3 types“, „12 articles“, „taken along“.
- Ein Typ auf einer Ebene, die nicht im Spiel ist, legt die Kante
  `activates` mit `types: [dieser]` an — die Ebene steht dann **teilweise**
  im Spiel, an ihrer Stelle im Stapel. Den letzten Typ abwählen nimmt die
  Kante weg.
- Ein Artikel schreibt `enables`. Ist sein Typ schon an, ist der Artikel
  schon da und das Häkchen grau (wie heute `state: 'layer'`).

## Datenmodell

Keine neue Tabelle, keine neue Artikelart. Alles steht als Kante an der
Kampagne — damit reist es mit der Ausfuhr und der Übernahme, und der
Stapel bleibt eine Abfrage (E2).

| Was | Wo | Neu? |
|---|---|---|
| Ebene ganz | `activates` Kampagne → Ebene | steht |
| Ebene teilweise (Typen, Bereiche) | `activates.props.types` / `areas` | steht |
| Einzelner Artikel | `enables` Kampagne → Artikel | steht |
| **Warum ein Artikel mit ist** | `enables.props.via: EntityId[]` — die Artikel oder Typen (`type:<Ebene>:<Art>`), die ihn mitgenommen haben; ohne `via`: von Hand gewählt | **neu** |
| **Ein Artikel aus einer gebrachten Art ausgenommen** | `activates.props.except: EntityId[]` | **neu, optional** (R3) |
| **Was eine Kante mitbringt** | `RelationDef.dependency: { forward?: 'with' \| 'warn'; backward?: 'with' \| 'warn' }` — `forward`: wer den Anfang aufschaltet, bekommt das Ziel; `backward`: wer das Ziel aufschaltet, bekommt den Anfang | **neu, Registerzeile** (Migration, `register-abgleich`) |

`via` statt eines eigenen Zustands: eine von Hand gewählte Freigabe und eine
mitgenommene unterscheiden sich nur darin, **warum** sie da sind — und genau
das braucht das Entfernen (REQ-426). Ein zweites Feld „mitgenommen: ja“
wüsste nicht, für wen.

### Vorschlag für `dependency` (Startzeilen)

| Kante | Beispiel | forward | backward |
|---|---|---|---|
| `composedOf` | Statblock → Action, Feature | with | – |
| `belongsTo` | Statblock → Kreatur | warn | with (die Kreatur bringt ihren Statblock) |
| `instanceOf` | Instanz → Vorlage | with | – |
| `hasProperty` | Gegenstand → Eigenschaft | with | – |
| `enchantedWith` | Gegenstand → Verzauberung | with | – |
| `grants` | Klasse → Merkmal | with | – |
| `subclassOf`, `subraceOf` | Unterklasse → Klasse | with | – |
| `casts` | Statblock → Zauber | warn | – |
| `needs` | Rezept → Material | warn | – |
| `yields` | Rezept → Gegenstand | warn | – |
| `partOf` | Teil → Kapitel | warn | with (das Kapitel bringt seine Teile) |
| `carries`, `holds` | Inventar, Inhalt | with | – |
| `hasStage`, `buildOption` | Gebäude → Stufe | with | – |
| Verweis im Text (`[[…]]`), Bild im Feld | – | Bild: with; Text: warn | – |
| übrige | – | – | – |

`with` geht **weiter** (Statblock → Action → …, nicht im Kreis); `warn`
geht **einen Schritt** und schreibt nichts von selbst — wie
`withDependencies` heute, nur aus dem Register statt aus dem Code. Die
Übernahme liest danach dieselbe Zeile (REQ-428); ihr fester Satz
(`MIT_DEM_GANZEN`, `TIEF`) fällt weg.

### Typen mitnehmen

Wird ein **ganzer Typ** aufgeschaltet, rechnet die Vorschau dasselbe auf
Ebene der Arten: welche Arten erreichen seine Artikel über `with`, und
liegen diese **in derselben Ebene**? Dann wird die Art mit aufgeschaltet
(`types: [Statblock, Action, Feature]`, `via` braucht es dafür nicht — die
Vorschau sagt es, die Kante hält das Ergebnis). Liegen sie in einer
anderen Ebene, die nicht im Spiel ist, bietet die Vorschau an: „die
Art dort aufschalten“, „nur die 87 gebrauchten Artikel“, „ignorieren“.

## Vorschau „wird mitgenommen“

```mermaid
sequenceDiagram
  participant L as Leitung
  participant W as Kampagnenseite
  participant S as Server
  L->>W: ☑ Goblin
  W->>S: POST /api/campaigns/:c/selection/preview {enable:[Goblin]}
  S-->>W: with: 1 Statblock, 4 Actions · warn: 1 Spell (PHB, nicht im Spiel) · schon da: 2
  W->>L: Dialog: mitgenommen (abwählbar) · Warnungen (anhakbar) · schon da
  L->>W: Bestätigen
  W->>S: PUT /api/campaigns/:c/selection {…}
  S-->>W: ein Protokolleintrag, Undo wie eine Massenänderung
```

- Gerechnet wird **am Server, nur beim Schreiben** (P4: ein Durchlauf je
  Anfrage), nie beim Lesen des Stapels.
- Der Dialog hat drei Listen: **wird mitgenommen** (je Eintrag abwählbar),
  **Warnungen** (je Eintrag anhakbar, mit „ganze Art“ als Abkürzung),
  **schon im Spiel** (nur gezählt).
- Nichts wird mitgenommen, was schon im Spiel ist; eine Herausnahme aus
  dem Stapel (`removes`) schlägt eine Freigabe wie heute.
- Über einer Schwelle (Vorschlag: 200 Artikel einzeln) schlägt der Dialog
  vor, stattdessen die Art aufzuschalten — sonst trägt die Kampagne
  Tausende `enables` (Leistung, Übernahme).

## Entfernen mit Warnung

- Wer einen Artikel abwählt, den andere Freigaben brauchen (er steht in
  deren `via` oder sie reichen ihn über `with`), bekommt: „Needed by 3
  statblocks in play: Goblin, … — remove anyway?“
- Wer einen Artikel abwählt, der anderes mitgenommen hat, wird gefragt, ob
  das Mitgenommene mitgeht. Es geht nur, was **allein** für ihn da war
  (`via` danach leer); was jemand von Hand gewählt hat (ohne `via`),
  bleibt immer.
- Dasselbe für einen Typ und eine ganze Ebene: die Warnung zählt, was im
  Spiel bleibt und nun ins Leere zeigt.
- Weg ist dabei nie etwas: es fällt nur aus dem Stapel (E2). Undo wie
  jede Massenänderung.

## Leistung bei ~47 000 Artikeln

| Stelle | Heute | Vorschlag |
|---|---|---|
| Ebenenliste mit Zahl je Art | `GET /api/campaigns/:c/layers` mit Zählern | bleibt; die Zahl je Art kommt aus dem Listenindex, nicht aus einem Durchlauf je Ebene |
| Artikel einer Art | `contents` liefert **alle** Artikel aller Arten | erst beim Aufklappen, **seitenweise ≤ 200** (P3), Suche am Server ab 40 (`?type=&q=&offset=`) |
| Vorschau | – | eine Anfrage, ein Durchlauf über den Bestand für die Rückkanten (`backward`), Vorwärtskanten aus den Artikeln selbst; Ziel ≤ 0,5 s Serverzeit für einen ganzen Typ Statblock aus dem Monster Manual |
| Schreiben | `PUT …/enabled/:id` je Artikel | **ein** Abruf für die ganze Auswahl (P1), ein Protokolleintrag |
| Stapel lesen | `enabledArticles` als Set | bleibt; `via` liest nur der Dialog |
| Kampagnenartikel | wenige Kanten | wächst mit jeder Freigabe — darum die Schwelle oben und die Werkbankprüfung „enables, deren Ebene schon ganz im Spiel ist“ |

Wer den Ladepfad baut, nimmt Baum und Vorschau in
`apps/web/e2e/abrufe.spec.ts` auf (P8).

## Übernahme dev → prod

- `activates`, `enables` (mit `via`, `except`) sind Kanten **an der
  Kampagne** und reisen mit ihr; Konten, Rollen und gespeicherte
  Ebenenauswahlen (`layerSets`, Kontoeinstellung) bleiben, wo sie sind
  (REQ-199).
- Die Vorschau der Übernahme nennt Kanten der Kampagne, deren **Ziel auf
  der Gegenstelle fehlt** (eine Ebene oder ein Artikel, der dort nie
  eingelesen wurde), und bietet „mitnehmen“ an — einen Schritt weit, wie
  `withDependencies` heute.
- `dev-only`: eine Freigabe auf einen Artikel mit dieser Marke geht nicht
  mit; die Vorschau sagt, welche fehlen.
- Dieselbe Regel `RelationDef.dependency` entscheidet, was „mitnehmen“
  heisst — eine Liste im Code und eine im Register wären zwei Antworten.

## Zusammenspiel mit T-509 (Sichtbarkeit in Stufen)

- **Reihenfolge:** zuerst der Stapel (dieser Vorschlag), dann die Kaskade
  der Sichtbarkeit (Ebene → Typ je Ebene → Tag/Collection → Artikel).
  Ein Artikel, der nicht im Stapel ist, kommt in der Kaskade gar nicht vor.
- **Ein einzeln aufgeschalteter Artikel** aus einer Ebene ausserhalb des
  Stapels: welche Freigabe der Ebene (`loaded`/`released`/`all`) gilt für
  ihn? Vorschlag: die Kampagnenregel `layer:<id>`, wenn es sie gibt, sonst
  `released` (die Typ-Vorgabe der Ebene, `Layer.audienceByType`, sonst die
  der Art). Rückfrage R4.
- **Abhängigkeiten:** T-509 §5 schlägt `RelationDef.reveal` vor, dieser
  Vorschlag `RelationDef.dependency`. Eine Zeile reicht (R1): was zum
  Statblock gehört, gehört zu ihm, ob man ihn in den Stapel holt oder
  freigibt.
- **Teilebenen** (D106) fallen mit Variante A weg; für diesen Vorschlag
  ändert das nichts — eine Teilebene ist eine Ebene wie jede.

## Rückfragen

Siehe Pull Request, Abschnitt „Rückfragen“ (R1–R6).
