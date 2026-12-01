# Filter-Baukasten: eine Form für jede Liste, und Absprung aus jeder Zählung

↑ [Einstieg](../README.md) · Story [REQ-404](../../VTT/Stories/REQ-404.md) · Feature F-069 Filter & Filtergruppen · Stand 01.12.2026

**Auftrag (Leitung, 01.12.2026):** die Muster wie Filter prüfen, ein
einheitliches Konzept erstellen, das je Filter erweiterbar ist, und es
überall umsetzen. Dazu ein Muster für Übersichten: Aus einer Zählung
(Visibility › strixhaven › Items) springt man ins Kompendium, und dort ist
der Filter schon gesetzt.

Kurz:

- Es gibt **eine Form** für die Abfrage, nämlich die Facetten in `f=`.
  Server und Oberfläche lesen sie mit demselben Code (`packages/model/src/listfilter.ts`).
- Jede Liste hat **dieselbe Leiste** (`nw-filterleiste`): Trefferzahl,
  ein Chip je gesetztem Filter, „Reset“.
- Der **Zustand steht in der Adresse**.
- **Jede Zählung ist ein Link** (`listLink`, `groupKeyLink`).

## 1. Bestandsaufnahme (01.12.2026)

Vor dem Umbau nutzte nur das Kompendium die gemeinsame Maschinerie
(`ListenFilter`, `feldfilterAlsF`/`AusF` in `apps/web/src/app/kern/filter.ts`).
Alle anderen Seiten hielten eigene Signale. „Reset“ gab es nirgends.

| Ansicht | Filter, Sortierung, Gruppe | Zustand | Abfrage | Leiste |
|---|---|---|---|---|
| Kompendium, World, Story, Rules (`artikel/kompendium.ts`) | Suche, Art, Feldfacetten (Auswahl, Spanne), When & who (`@added`, `@changed`, `@by`), Relations (`@has`), Usable by, Teile, Filtergruppen, Spalten, Sortierung per Spaltenkopf | `ListenFilter`; Adresse: `type`, `view`, `f`, `usable`, `cols` — **Suche und Sortierung nicht** | Server `GET /api/list` | Seitenleiste, Chips, Zahl in der Unterzeile, kein Reset |
| Suche (Strg+K, `suche/suche.ts`) | Bereich, Art, Ebene, Herausgeber, Feldfacetten bei einer Art | eigene Signale, letzte Filter in `localStorage` | `GET /api/search` | Chipreihen, Zahl |
| Medien (`bilder/galerie.ts`, `/images`) | Suche, Klasse, Marken, Ebene, Unused | eigene Signale, **nichts in der Adresse** | `GET /api/list?type=Asset&tag&layer&unused` | Seitenleiste, Zahl, keine Chips, kein Reset |
| Karten (`karten/karten.ts`) | Suche, Ebene, Marke; Gruppe und Sortierung über Transformationen | eigene Signale; nur `?steps=` in der Adresse | `GET /api/maps`, gefiltert **im Browser** | Werkzeugleiste |
| Herkünfte, Hintergründe (`klassen/herkuenfte.ts`) | Name, Regelstand, feste Facetten | `f`, `rules` in der Adresse; Name lokal | `/api/list`, Name im Browser | Chipreihen |
| Crafting (`handwerk/handwerk.ts`, `artikel/handwerksuebersicht.ts`) | Text, Beruf, Material, Ergebnis, Seltenheit, Quelle; Materialien: Art, benutzt | eigene Signale, nur `?tab=` | `/api/crafting/overview`, gefiltert im Browser | Selects, „N of M“ |
| Formen (`artikel/formen-uebersicht.ts`) | Suche, Art | lokal | im Browser | Leiste, Zahl |
| Kampagne › Visibility (`verwaltung/sichtbarkeit.ts`) | Gruppierung über Transformationen | `?steps=` | `/api/campaigns/:c/visibility` | Baumtabelle mit **Zählungen ohne Link** |
| Kampagne › Articles and their layers (`verwaltung/artikel-sicht.ts`) | Suche, Ebene, Art, Stufe, Sortierung | eigenes Signal, **nicht in der Adresse** | `/api/campaigns/:c/visibility/articles` | Werkzeugleiste, „N of M“ |
| Kampagne › Layers (`verwaltung/ebenen.ts`) | Gruppieren nach Kategorie oder Verlag | Einstellung | — | „N articles“ **ohne Link** |
| Register, Werkbank, What's new, Handbuch, Leseansicht, Boards, Papierkorb, Wahlfelder | je eine Suche, ein paar Chips oder ein eigenes Auswahlmodell (Werkbank: `select.where`; Board-Abfrage: Transformationsschritte) | lokal | verschieden | verschieden |

**Ohne Filter:** Inventar, Play-Schirm, Besitzübersicht, Konto, Struktur.
Eine eigene Seite „Sessions“ gibt es nicht; Sitzungen sind Artikel im
Kompendium (Bereich Play).

### Was auseinanderlief

1. **Vier Zerleger für `f=`:** der Server (`parseListQuery`), die
   Listenseite, die Herkunftsseite (`gewaehlt`) und die Suche (von Hand
   zusammengesetzt). Jeder Zerleger war eine Gelegenheit, dass die Form
   auseinanderläuft.
2. **Drei Filtersprachen:** Facetten in `f=`, Transformationsschritte
   (`group:`/`filter:`/`sort:`) und das `where` der Werkbank.
3. **Zustand in der Adresse nur stellenweise.** Medien und „Articles and
   their layers“ hielten gar nichts, das Kompendium weder Suche noch
   Sortierung. Ein geteilter Link zeigte darum nicht dieselbe Liste.
4. **Ebene als Filter uneinheitlich.** Medien, Karten, Suche, Herkünfte und
   „Articles and their layers“ filtern nach Ebene, das Kompendium bewusst
   nicht (T-186: die Ebenen gehören dem Stapel).
5. **Chips nur im Kompendium, „Reset“ nirgends,** und die Zahl der Treffer
   stand an jeder Seite anders.
6. **Zählungen waren keine Links.** Der einzige Absprung dieser Art war
   „all N →“ an der Zauberliste (`/rules?type=Spell&usable=…`).

## 2. Konzept

```mermaid
flowchart LR
  D[FilterDef je Seite<br/>BASE_FILTERS + eigene] --> C[filterChips]
  A[Adresse<br/>type, q, sort, f=…] -->|listStateFromParams| Z[ListState]
  Z -->|listStateParams| A
  Z --> C --> L[nw-filterleiste<br/>Zahl · Chips · Reset]
  Z -->|f=, q, type| S[GET /api/list<br/>parseListQuery → parseFacetTerms]
  U[Übersicht: Zählung<br/>layer:…/type:…] -->|groupKeyLink| A
```

### 2.1 Eine Form: die Facette

Jeder Filter ist eine **Facette** `Bezug:Werte` in `f=`. Das ist die Form,
die das Kompendium seit T-174 kennt:

| Form | Bedeutung |
|---|---|
| `Typ.feld:a\|b` | Auswahl, die Werte gelten mit ODER |
| `Typ.feld:1..3`, `..3`, `2..` | Spanne, eine Seite darf fehlen |
| `@layer:<id>\|<id>` | **neu:** Ebene; grenzt innerhalb des Stapels ein |
| `@tag:<marke>` | **neu:** Marke; mehrere gelten zusammen |
| `@status:ready` | **neu:** Vorbereitungsstand |
| `@in:<ort>` | **neu (1b):** steht an diesem Ort oder an einem Ort darin |
| `@added:7d`, `@changed:…`, `@by:<konto>` | Wann und von wem (T-382) |
| `@has:out.memberOf=<id>\|!Item.rows` | Beziehungen und Felder (T-389) |

Gelesen und geschrieben wird nur noch über `parseFacetTerms` und
`facetTerms` aus `@nw/model`. Der Server nimmt `@layer`, `@tag` und
`@status` wie die alten Parameter `layer=`, `tag=` und `status=`. Kommen
beide, gilt die Schnittmenge (`splitScopeFacets`): Eine Facette grenzt
ein und hebt keine Grenze auf.

**Warum keine eigenen Parameter je Filter?** Die Facette reist schon
heute durch Adresse, Filtergruppen (`/api/filters`), Spaltenwahl und
Server. Ein neuer Filter bekommt einen neuen Bezug und keinen neuen
Parameter in sieben Signaturen.

### 2.2 Eine Filterdefinition

```ts
interface FilterDef {
  ref: string;              // 'Item.rarity', '@layer', …
  label: string;            // wie Chip und Leiste ihn nennen
  kind: 'text' | 'choice' | 'multi' | 'range' | 'date' | 'person'
      | 'layer' | 'tag' | 'collection' | 'relation' | 'flag';
  anyType?: boolean;        // bleibt beim Wechsel der Art stehen
  valueLabel?: (v) => string; // Id → Name, für Chip und Link
}
```

- `BASE_FILTERS` hält die gemeinsamen Filter: Ebene, Marke, Stand, Added,
  Changed, Added by, Relations.
- Eine Seite nimmt sie mit `filterDefs(eigene)` und **erweitert** oder
  **ersetzt** einzelne. Zum Beispiel nennt die Galerie `Asset.kind`
  „Class“, und das Kompendium gibt jeder Feldfacette der Antwort ihren
  Namen und die Namen ihrer Werte.
- Die Werte und ihre Zahlen kommen weiter **vom Server** (`facets` der
  Antwort, gesiebt). Die Definition sagt nur, wie man sie nennt und
  zeichnet. So bleibt die Sichtbarkeit an einer Stelle, und eine Zählung
  verrät nichts.
- **Operatoren:** Die Auswahl gilt mit ODER (`a|b`), eine Spanne mit
  `min..max`, ein Datum als Fenster (`7d`, `von..bis`), eine Beziehung mit
  `=`, `!`, `>=` und `<=` (`@has`). Weitere Operatoren kommen als neue
  `kind`, nicht als neue Syntax.

### 2.3 Zustand in der Adresse

`ListState = { type, q, sort, facets }` steht in der Adresse
(`listStateFromParams`/`listStateParams`). Er wird mit `replaceUrl`
geschrieben, also ohne Schritt im Verlauf: Zurück führt zur vorigen Seite
und nicht zum vorigen Häkchen. Blatt und Vorschau bleiben **draussen**:
Ein geteilter Link zeigt die Auswahl und nicht Blatt 37 (wie bisher in
`filter.ts`). Was die Adresse beim schnellen Tippen hinterherträgt, wird
nicht als neue Wahl gelesen.

### 2.4 Eine Leiste

`nw-filterleiste` (`apps/web/src/app/muster/filterleiste.ts`) ist ein
Muster wie die Werkzeugleiste. Sie zeigt:

- die Zahl der Treffer (`role=status`);
- je gesetztem Filter einen Chip mit ×;
- „Reset“, sobald etwas gesetzt ist;
- eigene Knöpfe der Seite dahinter (`ng-content`).

Was die Leiste nicht tut: Sie zeichnet keine Facetten. Die Seitenleiste
mit den Facetten bleibt Sache der Seite, bis Teil 2 sie aus den
Definitionen zeichnet.

### 2.5 Deeplink aus jeder Zählung

- `listLink({ page, type, q, facets })` ergibt Weg und Parameter für
  `routerLink`; `listHref` ergibt denselben Link als Text.
- `groupKeyLink(keyParts(key))` macht aus dem Schlüssel einer gruppierten
  Zeile (`layer:ly_strix|type:Item`) den Link
  `/compendium?type=Item&f=@layer:ly_strix`.
  - Ein Bereich wird zur Seite (`area:world` → `/world`).
  - Marke und Stand werden zu Facetten.
  - Was die Liste nicht filtern kann (Ebenengruppe, Ort, Sichtbarkeit, „ohne
    Wert“), gibt **keinen** Link: Ein Link, der mehr zeigt, als die Zahl
    sagt, wäre falsch.
- Die Liste **siebt am Ziel wie überall**. Über denselben Link sieht die
  Spielerin nur, was sie ohnehin sieht. Eine Ebene ausserhalb des Stapels
  bleibt draussen (T-207), darum verlinkt die Ebenenseite nur
  aufgeschaltete Ebenen.

## 3. Umsetzung in Teilen

| Teil | Inhalt | Stand |
|---|---|---|
| **1** | Baukasten in `packages/model`; der Server liest `f=` über ihn (`@layer`, `@tag`, `@status`); Kompendium mit Suche und Sortierung in der Adresse, Leiste, Reset; Medien ganz in der Adresse mit Leiste; Herkünfte und Suche auf die gemeinsame Form; Absprung aus Visibility (Zählung je Zeile) und aus Layers („N articles“) | dieser Pull Request |
| **1b** | Entscheide der Leitung (Abschnitt 4): Reset mit Filtergruppe, `@layer` mit Ebenengruppe, `@in` nach Ort, Links aus Ebenengruppe, Beziehung, Artikel und Collection in Visibility, ↗ an den Gruppen unter Maps | zweiter Pull Request |
| **2** | Medien: Zeit und Person als `@added`/`@by` (vom Medien-Lauf übernommen, #499). „Articles and their layers“ mit Leiste in der Adresse (`aq`, `af=@layer/@type/@audience`, `asort`). Crafting (Rezepte `q`/`f=@trade…`, Materialien `mq`/`mf`) und Maps (`q`, `f=@layer`, `f=@tag`) mit Leiste in der Adresse, über `plainQueryFrom`/`plainQueryParams`. „N recipes without a trade“ als Absprung | dritter Pull Request |
| 2b | Visibility: Filter der neuen Ansicht (Lauf `sicht-vorgaben`) auf den Baukasten. Absprung aus den Werkbank-Prüfungen | offen |
| 3 | Karten und Crafting auf den Server (`/api/list` oder dieselbe Form an ihrer Route) und die Leiste; Formen, Handwerksübersicht | offen |
| 4 | Seitenleiste aus den Definitionen zeichnen (`nw-facetten`); Transformationsschritte und Werkbank-`where` auf die Facettenform abbilden, wo es geht (REQ-386: Suche und Facetten als Filterschritt der Kette) | offen |

## 4. Entscheide der Leitung (01.12.2026)

1. **Ebene im Kompendium:** Der Ebenenfilter bleibt so, wie er steht,
   also als Facette, die nur eingrenzt, und als Chip.
2. **„Reset“** setzt auch die Filtergruppe auf die Vorgabe der Seite
   zurück. Die Spalten bleiben, weil sie keine Filter sind. Umgesetzt in Teil 1b.
3. **Filter für Ebenengruppe und Ort**, umgesetzt in Teil 1b:
   - `@layer:<gruppe>` steht für jede Ebene, die über `partOf` in der Gruppe
     liegt, auch für eine Gruppe in der Gruppe (`mitGruppenmitgliedern`).
   - `@in:<ort>` nimmt, was an diesem Ort oder an einem Ort darin steht, über
     `mapOf` und `partOf` wie `locationPath` (`orteDarin`). Der Ort selbst
     zählt nicht.
   - `groupKeyLink` macht daraus die Links für „Layer group“, „Location“
     und „Region“. Dazu kommt `relation` als `@has:out.<kante>=<ziel>`. Ein
     einzelner Artikel und eine Collection führen auf ihre Seite.
   - Unter Maps steht neben jeder Gruppe ↗.
   - Die Antwort nennt die gewählten Orte und Gruppen (`facets.named`),
     damit der Chip einen Namen statt einer Id zeigt.
