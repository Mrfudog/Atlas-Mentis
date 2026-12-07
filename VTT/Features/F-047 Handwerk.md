---
id: "F-047"
title: "Handwerk"
typ: "feature"
epic: "[[EP-07 Regeln & Nachschlagen]]"
beschreibung: "Rezepte, Material, Fortschritt, Blaupausen lernen."
tags: ["vtt", "feature"]
---
# F-047 Handwerk

Rezepte, Material, Fortschritt, Blaupausen lernen.

Epic: [[EP-07 Regeln & Nachschlagen]]

## Stories

<!-- stories:anfang — erzeugt von anforderungen.mjs, nicht von Hand ändern -->
8 Stories · 21 Punkte · 5 steht · 1 teils · 2 offen

| Story | Rolle | Prio | Stand |
|---|---|---|---|
| [[REQ-184]] Handwerk mit Rezepten | Spieler | 4 | steht |
| [[REQ-218]] Blaupausen lernen | Spieler | 3 | steht |
| [[REQ-219]] Material beim Start binden | Spieler | 3 | steht |
| [[REQ-347]] Handwerk an der Figur | Spieler | 2 | steht |
| [[REQ-349]] Wie Blaupausen gelernt werden, ist eine Regeloption | Spielleitung | 1 | steht |
| [[REQ-419]] Gruppe und Crafting-Tabellen auf Play › Crafting | Spielleitung | 2 | teils |
| [[REQ-431]] Werkzeug eines Rezepts oder Berufs je Figur abweichend, von der Leitung erteilt | Spieler | 2 | offen |
| [[REQ-432]] Gleichwertige Alternativ-Werkzeuge an Rezept oder Beruf | Spielleitung | 2 | offen |
<!-- stories:ende -->

## Handwerks-Dashboard (`/crafting`)

Stand 30.11.2026, im Pull Request zur Abnahme (Story vorgeschlagen als REQ-401). Eine Seite je laufender Kampagne, seit D106 in Play unter **Crafting**, wenn eine aufgeschaltete Ebene es bringt (`Layer.play`; vorher in der Kopfleiste):

- **Trades** — die `Trade`-Artikel als Kacheln (Werkzeuge, Beschreibung, Zahl der Rezepte); ein Klick öffnet die Seite des Berufs mit der Handwerksübersicht. „+ New trade" legt einen Artikel an — kein Code.
- **Crafting orders** — laufende Aufträge mit Fortschritt (Proben oder Tage), wartende Proben; beendete zugeklappt.
- **Recipes** — Suche nach Text, Beruf, Material, Ergebnis, Seltenheit und Quelle (Veröffentlichung, sonst Ebene); „+ New recipe" aus einem Gegenstand (`yields`) oder einer Vorlage (Karte `Recipe`, `needs`, `yields`), öffnet im Bearbeiten.
- **Materials** (nur Leitung) — freier Bestand von Gruppe und Figuren je Material gegen den Bedarf der Rezepte, Absprung ins Inventar, „Missing to craft once".
- **Werkstätten** der Allee (REQ-400): Gebäude der Gruppe mit Bonus, dem Beruf nach Wort zugeordnet (`workshopTrades`).

Spielende sehen Berufe, nur Rezepte, die ihre Figur kennt (Regel der Kampagne, T-280), ihre Aufträge, kein Material. Ein Abruf: `GET /api/crafting/overview` (`apps/server/src/handwerk.ts`), Rechnung in `packages/model/src/craftboard.ts`, Seite `apps/web/src/app/handwerk/handwerk.ts`.

```mermaid
flowchart LR
  B[Trade-Artikel] --> R[GET /api/crafting/overview]
  Z[Recipe-Artikel] --> R
  A[CraftingOrder] --> R
  I[Inventare Gruppe + Figuren] --> R
  G[Gebäude mit Stufe ownedBy Gruppe] --> R
  R -->|sieve + kenntnis| S[Seite /crafting]
  S -->|nur Leitung| M[Materials: materialBalance]
  S --> N[New recipe: POST /api/entities]
```

## Handwerk 2: Berufe je Rezept, Rezepte lernen, Materialien (D108)

Stand 30.11.2026, im Pull Request zur Abnahme; Story über die Zentrale. Auftrag der Leitung: Berufe übernehmen und den Rezepten zuweisen, das Erlernen als Ebene mit Abhängigkeit, Deeplinks in die Hilfe, eine Übersicht der Materialien.

- **Berufe** — ein Rezept gehört dem Beruf, den es nennt, und jedem, der sein Werkzeug führt (`tradesOfRecipe`); Kacheln, Zeilen und Filter zeigen alle. Fehlende `Trade`-Artikel legt `scripts/berufe-aus-rezepten.mjs` aus den Rezepten an (Name, Werkzeuge, Quelle; kein Buchtext).
- **Rezepte lernen** — Regelsystem **Crafting** mit den Mechaniken **Crafting** (Grundlage) und **Recipe learning** (`extendsMechanic`), angelegt beim Start. Gilt Recipe learning, kennt jede Figur die gewöhnlichen Rezepte ihrer geübten Werkzeuge; den Rest bringt die Leitung bei (Teach… an der Rezeptzeile, × nimmt zurück). Ohne die Ebene wie vorher.
- **Materials** — eigener Reiter (`/crafting?tab=materials`): jedes Material im Stapel und alles, was ein Rezept braucht, mit Seltenheit, Art, Berufen und Rezepten; Suche und Filter; für die Leitung dazu der Bestand.
- **Hilfe** — jede Überschrift im Handbuch hat einen Anker (`page-crafting--materials`, `workflows--teaching-a-recipe`) und einen Knopf # zum Kopieren; „?" an den Abschnitten des Dashboards und die Überschriften im Hilfefenster führen dorthin.

```mermaid
flowchart LR
  RS((Crafting · Regelsystem)) --- C[Crafting · Grundlage]
  RS --- L[Recipe learning]
  L ==>|extendsMechanic| C
  L -->|craftRulesFor: rarity| K[kenntnis je Figur]
  T[Teach…] -->|Information applies.article + knownBy| K
  K --> D[/crafting: Rezepte, Known by/]
  R[Recipe.trade + Recipe.tool] -->|tradesOfRecipe| D
  D --> M[Reiter Materials]
```

## Handwerk 3: nur eigentliche Materialien, Berufsansicht geordnet (1.12.2026)

Auftrag der Leitung vom 1.12. Story über die Zentrale.

- **Materialien** sind die Art `Material` ohne den Typ `component` (`isRawMaterial`, am Server `echtesMaterial`), dazu Materialgruppen. Der Kibbles-Import legte Waffen, Seile und Flaschen, die ein Rezept als Bestandteil verlangt, als `Material` mit `component` an; sie stehen weiter in der Zutatenliste ihres Rezepts, aber nicht mehr im Reiter Materials, im Bestand der Leitung und in der Materialliste eines Berufs.
- **Name nur einmal:** das Ergebnis steht neben dem Rezept nur, wenn es anders heisst (`yieldDiffers`; „recipe" und eine Mehrzahl zählen nicht) — am Beruf und im Dashboard.
- **Sortieren und gruppieren** am Beruf (`arrangeRecipes`): nach Name, DC, Dauer (`recipeHours`, ein Tag zu acht Stunden) oder Zahl der Zutaten; gruppiert nach Effekt (was das Ergebnis ist: Gegenstandstyp oder Art), Zutat (ein Rezept unter jeder), DC oder Dauer. Mit der Filterleiste aus REQ-404.

## Handwerk 3b: Aufbau wie das KCC, Ausbaustufen als Rezepte (1.12.2026)

Ergänzung der Leitung vom 1.12. Story über die Zentrale.

- **Konzept zuerst:** Die Seite Crafting zeigt oben die Einleitung jeder Ebene im Stapel, die Crafting nach Play bringt (`Layer.play`). Das ist die Regel, deren Name „Introduction“ oder „Overview“ sagt, mit Verweisen auf die übrigen Regeln der Ebene. Danach folgen die Kacheln. Der Text kommt aus der Ebene (auf dev das Kibbles-Regelwerk), nie aus dem Repo.
- **Der Beruf erklärt sich:** Die Beschreibung trägt den Flavor. Darunter steht „How it works“: Attribut, DC- und Zeitspanne der Rezepte sowie die Regel, aus der der Beruf stammt (`variantOf`). Danach folgen die Rezepte, sortier- und gruppierbar.
- **Ausbaustufen als Rezepte:** Eine `BuildingStage` mit `partOf` an einem Beruf steht in seiner Rezeptliste, mit Gold und Material, ohne Probe. Die Stufe bleibt die eine Stelle für Kosten und Voraussetzungen (REQ-400). Kampagnenspezifische Stufen und der Beruf liegen in der Kampagnenebene.
- **Gleichnamige Materialien einmal:** Der Katalog fasst Einträge mit gleichem Namen, Typ und gleicher Seltenheit zusammen (`also`).

```mermaid
flowchart LR
  L[Ebene mit Layer.play crafting] --> I[Regel Introduction]
  I --> C[/crafting: Konzept, dann Berufe/]
  T[Trade] -->|variantOf| R[Regel des Berufs]
  S[BuildingStage] -->|partOf| T
  T --> P[/Berufsseite: Flavor, How it works, Rezepte + Stufen/]
```

## Handwerk 4: kurze Einführung, das Buch zum Lesen (2.12.2026)

Die Crafting-Seite zeigt statt des ganzen Einleitungstexts eine kurze Einführung (`introExcerpt`: ganze Absätze bis etwa 600 Zeichen, der doppelte Titel aus dem PDF fällt weg), dazu „Open the book“ in die Leseansicht der Ebene (`/read/:layer`) und die Kapitel zum Aufklappen. Die Berufe tragen auf dev eine kurze Beschreibung; das ganze Kapitel öffnet „How it works“. Den Buchtext wie das PDF zu setzen (Tabellen, Kästen, Bilder), braucht das Paket mit Bildern — Rückfrage im PR. Construction auflösen und die Siedlungsbau-Werte übernehmen: Vorschlag im PR, Umsetzung nach dem Code-Stopp.

## Gruppe und Crafting-Tabellen (REQ-419, 4.12.2026)

Wunsch der Leitung: auf Play › Crafting oben die **Gruppe** — je Figur Berufe, gelernte Rezepte und ein Balken, woraus die Rezepte bestehen (Anteil je Materialart, darin je Unterart; `resourceMix`, die Unterart aus dem Namen, `materialSubkind`) —, darunter die **Tabellen** für Looting, Gathering und Harvesting mit dem Regeltext des Handwerksbuchs als „How it works“. Jede `Table` mit `kind: crafting` (Migration 192) steht als Reiter; die Leitung passt eine an und speichert sie als neue Crafting-Tabelle in der Ebene der Kampagne (`variantOf` auf die Vorlage). Spielende sehen ihre Figur ganz, Mitspielende mit Berufen, die Tabellen ohne Anpassen. Entscheidung D120; Demo-Beispiel in der Demo-Kampagne auf dev.

Die Tabellen von Kibbles stehen auf dev nur als Regeltext (aus dem PDF, Spalten vertauscht), nicht als `Table`-Artikel — sie als Artikel anzulegen ist eine eigene Aufgabe (Rückfrage im PR).

