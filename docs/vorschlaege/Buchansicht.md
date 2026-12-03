# Buchansicht, Ebene als Buch, PDF

Wunsch der Leitung vom 03.12.2026: „Künftig sollte die Read-Ansicht der
Buchansicht entsprechen. Dabei sollte die Formatierung aus Büchern
übernommen werden und die Möglichkeit geboten werden, einen Layer als Buch
zu gestalten und als PDF zu exportieren, erstelle auch die Werkzeuge
dafür.“

Drei Stories, drei Teil-PRs, in dieser Reihenfolge:

| Teil | Story | Was | Stand |
|---|---|---|---|
| 1 | [REQ-419](../../VTT/Stories/REQ-419.md) | Leseansicht = Buchansicht: Satz wie ein Regelbuch, Formatierung aus 5e.tools 1:1 | **steht** (dieser PR) |
| 2 | [REQ-420](../../VTT/Stories/REQ-420.md) | Eine Ebene als Buch gestalten: Titel, Umschlag, Reihenfolge, Vorwort, Anhang; Editor mit Vorschau | Konzept, offen |
| 3 | [REQ-421](../../VTT/Stories/REQ-421.md) | „As PDF“ für ein Buch und einen Artikel, mit Seitenzahlen und Inhaltsverzeichnis, gesiebt | Konzept, offen |

```mermaid
flowchart LR
  I["5e.tools-Buch<br/>entries"] -->|Importer T-108| T["Teil-Artikel<br/>Heading · Paragraph(kind) ·<br/>ReadAloudText · Embed · Illustration"]
  E["Eigene Artikel"] --> T
  T -->|"bookset.ts<br/>insetOf · quoteOf · bookElementOf"| B["Buchblöcke<br/>(buchtext.ts)"]
  B --> L["Leseansicht<br/>nw-buchblock · nw-buch-einbettung"]
  B --> P["Element parts<br/>(Kapitelseite)"]
  D["Buch-Definition<br/>(REQ-420)"] --> L
  L -->|"Print-CSS (REQ-421)"| F["PDF"]
```

## 1. Der Buchsatz (REQ-419, steht)

**Ein Renderer für beide Wege.** Ein eingelesenes Buch und ein eigener
Artikel bestehen aus denselben Teil-Artikeln (T-108). Gesetzt wird aus
ihnen, nicht aus dem Quellformat: was 5e.tools kennt, schreibt der
Importer schon heute in die Teile — wir nehmen es beim Lesen wieder
auseinander.

| 5e.tools | Teil-Artikel | im Satz |
|---|---|---|
| `entries` mit `name` | `Heading` mit `level` | Überschrift der Stufe; Kapitelkopf über beide Spalten |
| Text | `Paragraph` (`text`) | Fliesstext; der erste nach dem Kapitelkopf mit **Initiale** |
| `inset`, `variant` | `Paragraph` (`sidebar`), `> **Titel**` | **Kasten** mit Kopf (`insetOf`) |
| `quote` | `Paragraph` (`quote`), `> — Wer` | **Zitat** mit Herkunft (`quoteOf`) |
| `insetReadaloud` | `ReadAloudText` | Vorlesekasten mit Goldrand |
| `table` | `Paragraph` (`table`) oder `Embed` einer Tabelle | Tabelle; ab vier Spalten über beide Buchspalten (`spansColumns`) |
| `list` | `Paragraph` (`list`) | Liste |
| `statblock` | `Embed` auf den Statblock | **der Statblock selbst** (`nw-statblock`), im Rahmen |
| Zauber, Gegenstand | `Embed` | **Zauber / Gegenstand selbst** (`nw-zauber`, `nw-gegenstand`) |
| `image`, `gallery` | `Illustration` | Bild mit Bildunterschrift, über beide Spalten |

Was ein eingebetteter Artikel wird, fragt `bookElementOf` nach den Karten
(`Statblock`, `Spell`, `Item`/`Weapon`/`Armor`), nicht nach dem Artnamen —
ein Untertyp steht ebenso da. Alles andere bleibt ein Verweis mit
Kurzansicht.

**Spalten.** Zwei Spalten, sobald der Textbereich ≥ 48rem ist (je Spalte
~23rem, gut 50 Zeichen — die Breite einer Regelbuchspalte), gefragt mit
einer Container-Abfrage am Textbereich, nicht am Fenster: eingebettet auf
der Ebenenseite ist er schmaler als das Fenster. Gesetzt wird **je
Abschnitt mit Kopf** (`gruppen`), nicht über das ganze Kapitel — sonst
müsste man am Ende jeder Spalte das Kapitel hinauf zurückscrollen. „One
column“ schaltet ab (im Browser gemerkt, eine Bequemlichkeit je Gerät).

**Wo.** Leseansicht (`lesen/`) und Element `parts` der Artikelseite
(`artikel/fluss.ts`) zeichnen mit denselben Bausteinen (`nw-buchblock`,
`lesen/buchblock.ts`). Gesiebt hat der Server wie bisher: ein Statblock
ist per Vorgabe der Art Leitungssache (REQ-405) und erscheint der
Spielerin erst, wenn er freigegeben ist.

## 2. Eine Ebene als Buch gestalten (REQ-420, Vorschlag)

**Was heute fehlt.** Eine Ebene mit Kapiteln liest sich als Buch; eine
eigene Ebene ohne Kapitel (Zauber, Gegenstände, NSC) liest sich gar
nicht, und Titelseite, Vorwort, Anhang gibt es nicht.

**Vorschlag:**

- **Die Buch-Definition steht an der Ebene** — ein Obertyp `BookDesign`,
  den `Layer` dazunimmt: `title`, `subtitle`, `cover` (Bild), `foreword`
  und `afterword` (Prosa), `toc` (an/aus, Tiefe), `pageSize` (A4/Letter),
  `columns` (1/2). Keine eigene Artikelart: das Buch *ist* die Ebene.
- **Die Reihenfolge ist eine Kante**, wie bei den Teilen (T-108):
  `Chapter partOf Layer` mit `rank`. Ein Kapitel kann **eine Abfrage**
  statt fester Teile sein — „alle Zauber dieser Ebene nach Grad“ —, als
  `Collection` (T-425) mit Regel, die das Kapitel einbettet. So bleibt
  ein Buch aus Artikeln aktuell, ohne dass jemand nachzieht.
- **Anhang**: Kapitel mit `appendix: true` stehen hinter dem Hauptteil
  und nummerieren A, B, C.
- **Werkzeug „Design book“** an der Ebene (Element `bookDesigner`): links
  die Kapitel als Liste zum Ziehen (wie die Teile-Reihenfolge), Knöpfe
  „Add chapter“, „Add chapter from a query“, „Add article“; rechts die
  Vorschau mit dem Buchsatz aus Teil 1 und der Titelseite. Schreiben darf,
  wer in der Ebene schreibt (`inWritableLayers`).

**Rückfrage (E-neu):** `BookDesign` als Obertyp an `Layer` (Vorschlag)
oder als eigene Artikelart „Book“, die eine Ebene nennt — dann könnte
eine Ebene mehrere Bücher haben (Spielerhandbuch und Leitungsbuch aus
derselben Ebene). Das ist eine Modellentscheidung der Verwaltung.

## 3. PDF (REQ-421, Vorschlag)

- **Ein Weg, zwei Knöpfe:** „As PDF“ am Buch (Ebene) und an jedem
  Artikel. Beide öffnen eine Druckseite (`/artikel/:id/book-print`), die
  mit dem Buchsatz aus Teil 1 und Print-CSS gesetzt ist: `@page` mit
  Rändern, Kopfzeile (Buchtitel, Kapitel über `string-set`), Fusszeile mit
  Seitenzahl (`@page { @bottom-center { content: counter(page) } }`,
  Chromium ≥ 131), Umschlag als erste Seite, Spalten wie am Schirm.
- **Inhaltsverzeichnis mit Seitenzahlen:** Chromium kennt
  `target-counter()` nicht. Zwei Wege: (a) Paged.js nur auf der Druckseite
  nachladen (berechnet Seiten im Browser, Startpaket bleibt gleich);
  (b) serverseitig zweimal rendern und die Seitenzahlen aus dem ersten
  Lauf eintragen. Vorschlag: (a), weil es ohne Server-Chromium auskommt.
- **Serverseitig** (`GET /api/books/:layer/pdf`) mit Playwright/Chromium:
  liefert eine Datei ohne Druckdialog, braucht aber Chromium im
  Produktionsabbild (~ +300 MB) — eine Grenzanhebung (Grundanforderung 5)
  und darum eine Rückfrage. Bis dahin druckt der Browser die Druckseite
  („Save as PDF“), was dasselbe Ergebnis gibt.
- **Sichtbarkeit:** gedruckt wird, was der Server diesem Konto gibt
  (`redactEntity`). Die Leitung wählt „Players’ edition“: dann wird
  gesetzt, als sähe es ein Konto mit Rolle `player` — dieselbe Rechnung
  wie „View as“ (Kopfleiste), kein zweites Sieb.
- **Tests:** E2E erzeugt mit `page.pdf()` das PDF der Druckseite und
  prüft Seitenzahl > 0 und dass der Leitungstext in der Spielerausgabe
  fehlt.
