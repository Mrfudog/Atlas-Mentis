---
id: "F-069"
title: "Filter & Filtergruppen"
typ: "feature"
epic: "[[EP-11 Oberfläche & Navigation]]"
beschreibung: "Filter einer Seite, gespeicherte Filtergruppen."
tags: ["vtt", "feature"]
---
# F-069 Filter & Filtergruppen

Filter einer Seite, gespeicherte Filtergruppen.

Epic: [[EP-11 Oberfläche & Navigation]]

## Stories

<!-- stories:anfang — erzeugt von anforderungen.mjs, nicht von Hand ändern -->
6 Stories · 23 Punkte · 4 steht · 1 teils · 1 offen

| Story | Rolle | Prio | Stand |
|---|---|---|---|
| [[REQ-302]] Der Filter gehört der Seite | Spielleitung | 3 | steht |
| [[REQ-303]] Filtergruppen je Seite | Spielleitung | 2 | steht |
| [[REQ-318]] Ein Ebenenfilter, global und speicherbar | Spielleitung | 2 | steht |
| [[REQ-386]] Suche und Filter in den Modulen | Spielleitung | 2 | offen |
| [[REQ-396]] Globalfilter mit Campaign view und My view | Spieler | 1 | steht |
| [[REQ-404]] Ein Filter-Baukasten für alle Listen, mit Absprung aus jeder Zählung | Spielleitung | 2 | teils |
<!-- stories:ende -->

## Wann und von wem (T-382)

„When & who" in der Seitenleiste jeder Übersicht: **Added** und **Changed** (`today`, `7d`, `30d`, `von..bis`) lesen `created_at`/`updated_at` des Artikels, **Added by** liest `entity_creator` — eine Tabelle neben dem Konto, gesetzt beim Anlegen, Hochladen, bei Fassungen und beim Holen, nachgezogen aus `app_user_article` und `entity.created` (Migration 139). Die Wahl reist als Facette in `f=` (`@added:7d`, `@by:<konto>`), darum gilt sie in Adresse und Filtergruppen ohne eigenes Feld; „heute" rechnet der Server mit der Zeitzone des Browsers (`tz`, `parseTimeWindow`). Siehe [[REQ-303]], D85.

```mermaid
flowchart LR
  A[Seitenleiste: When & who] -->|f=@added:7d, @by:id| B[GET /api/list]
  B --> C[gesiebter Index]
  D[(entity: created_at, updated_at)] --> C
  E[(entity_creator)] --> C
  C -->|Fenster, Konto, Sortierung| F[Zeilen + Facette Added by]
```

## Nach Beziehungen (T-389)

„Relations" in der Seitenleiste jeder Übersicht (Story REQ-395, auf dem Brett; die Notiz bringt der Abgleich Brett → Vault): eine Kante **hat** / **hat keine** / **mindestens n** / **höchstens n**, und an „hat" ein Ziel („member of: Guild"); mit gewählter Art auch ein **Feld** — die Rasterform eines Gegenstands ist `Item.rows`, ein Feld mit `format: 'grid'` und keine Kante. Die Bedingungen reisen als Facette `@has` in `f=` (`@has:out.memberOf=<id>|!Item.rows|out.carries>=3`) und gelten zusammen; gelesen werden sie mit `parseHasTerm`, geprüft mit `matchesHas` (`packages/model/src/relationfilter.ts`). Welche Kanten zur Wahl stehen, sagt das Register (`hasEdgeChoices`: `from`/`to` die `extends`-Kette hoch, `*` für jede Art); ohne Art nur, was in den Treffern vorkommt. **Gesiebt wird vorher:** eine ausgehende Kante zählt nur mit sichtbarem Ziel, eine eingehende nur mit sichtbarer Quelle; Felder mit `many` stehen nicht zur Wahl, weil das Wissen ihre Einträge einzeln zurückhält. Siehe D86.

```mermaid
flowchart LR
  A[Seitenleiste: Relations] -->|f=@has:…| B[GET /api/list]
  B --> C[gesiebter Index]
  C -->|Kanten mit sichtbarem Ende, ein| D[matchesHas]
  D --> E[Zeilen]
  D --> F[facets.has: Wahl mit Zahl, Ziele]
  F --> A
```


## Stand: Kampagne und Sicht je Konto (T-496, REQ-395, REQ-396, D100)

Seit 27.11.2026 wählt jedes Konto seine laufende Kampagne selbst, im
Globalfilter (Popup der Kopfleiste, „Running campaign“) — unter den
Kampagnen, in denen es eine Rolle hat, die Verwaltung unter allen. Die
Einstellung `campaign` der Installation ist nur noch die Vorgabe für Konten
ohne Wahl („Make this the default“, nur die Verwaltung).

Das Popup hat zwei Reiter, und der Reiter ist die Sicht, die gilt:

- **Campaign view** — die Ebenen der Kampagne mit Häkchen; abhaken blendet
  nur für mich aus, „Reset“ stellt die Vorgabe her. Die Leitung schaltet
  darunter, zugeklappt, den Stapel für alle.
- **My view** — jede lesbare Ebene frei gewählt, dazu die gespeicherten
  Auswahlen (T-186).

Gerechnet wird am Server: `alsKonto` liest Kampagne und Sicht des Kontos
(`/api/me/prefs`, Schlüssel `campaign` und `stackView`, nur über
`PUT /api/me/campaign` und `PUT /api/me/view`), `viewedCampaign` macht
daraus eine Kopie der Kampagne mit anderen Aufschaltkanten, und jede
Stapelrechnung nimmt sie. Sichtbarkeit, Wissen, Rollen und Schreibebene
bleiben bei der Kampagne.

```mermaid
flowchart LR
  P[Popup: Running campaign / Campaign view / My view] -->|PUT /api/me/campaign, /api/me/view| E[Einstellungen des Kontos]
  E --> A[alsKonto: Kampagne mit Rolle, sonst Vorgabe]
  V[settings.campaign = Vorgabe] --> A
  A --> S[Anfrage-Speicher: kontoKampagne]
  A --> W[viewedCampaign: Kopie mit eigener Sicht]
  W --> SI[Sieb, Listenindex, Suche, Fassungen]
  S --> R[übrige Routen: Anlegen, Schreibebene, Karten, Handwerk]
  A --> L[Live-Kanal je Empfänger]
```

Offen (im PR genannt): ob ein Co-GM den Stapel der Kampagne für alle
schalten darf — heute nein (403).

## Filter-Baukasten (REQ-404, D109)

Seit 01.12.2026 filtert jede Liste über **eine Form**: Facetten in `f=`
(`Typ.feld:a|b`, `Typ.feld:1..3`, `@layer:…`, `@tag:…`, `@status:…`,
`@added`, `@by`, `@has`), gelesen und geschrieben nur über
`packages/model/src/listfilter.ts`. Eine Seite nimmt die gemeinsamen
Filter (`BASE_FILTERS`) und erweitert sie (`filterDefs`); darüber steht
die **Filterleiste** (`nw-filterleiste`: Zahl, Chips, Reset). Art, Suche,
Sortierung und Facetten stehen in der Adresse — ein Link ist eine Liste.
Jede **Zählung einer Übersicht** führt so in die gefilterte Liste
(`groupKeyLink`): Visibility › Ebene › Art → `/compendium?type=…&f=@layer:…`,
Layers › „N articles“ → die Ebene. Seit Teil 1b (D110) steht
`@layer:<gruppe>` für die Ebenen der Gruppe und `@in:<ort>` für alles an
einem Ort oder darin; „Reset“ nimmt die Filtergruppe mit. Seit Teil 2
stehen auch „Articles and their layers“ (`aq`, `af`), Crafting (`q`/`f`,
Materialien `mq`/`mf`) und Maps mit derselben Leiste in der Adresse —
Listen, die im Browser filtern, über `plainQueryFrom`/`plainQueryParams`.
Teil 1: Kompendium, Medien, Herkünfte,
Suche, Absprung aus Visibility und Layers. Bestandsaufnahme, Konzept und
die übrigen Teile: `docs/vorschlaege/Filter-Baukasten.md`.

```mermaid
flowchart LR
  U[Übersicht: Zählung] -->|groupKeyLink| A[Adresse: type, q, sort, f=]
  A -->|listStateFromParams| Z[Zustand der Liste]
  Z --> L[nw-filterleiste: Zahl, Chips, Reset]
  Z -->|f=| S[GET /api/list: parseFacetTerms]
  S -->|gesiebte Zeilen und Facetten| Z
```
