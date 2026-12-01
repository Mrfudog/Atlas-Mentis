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
5 Stories · 14 Punkte · 5 steht

| Story | Rolle | Prio | Stand |
|---|---|---|---|
| [[REQ-184]] Handwerk mit Rezepten | Spieler | 4 | steht |
| [[REQ-218]] Blaupausen lernen | Spieler | 3 | steht |
| [[REQ-219]] Material beim Start binden | Spieler | 3 | steht |
| [[REQ-347]] Handwerk an der Figur | Spieler | 2 | steht |
| [[REQ-349]] Wie Blaupausen gelernt werden, ist eine Regeloption | Spielleitung | 1 | steht |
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

## Rückfragen zu Handwerk 2 (offen, 1.12.2026)

Gestellt nach #496; die Antworten gehören hierher oder in die Stories, die die Zentrale anlegt. Testlink für alle: <https://dev.ttrpg.fuchsbau.io/crafting>.

1. **Zählt ein Rezept für jeden Beruf mit demselben Werkzeug?** Heute ja (`tradesOfRecipe`): Rezepte mit Calligrapher's Supplies zählen für Scrollscribing *und* Runecarving, solche mit Woodcarver's Tools für Woodcarving *und* Wand Whittling.
   - a) So lassen — ein Werkzeug öffnet alle Berufe, die es führen. *(Empfehlung: entspricht „die nötigen Trades zuweisen" ohne zweite Liste am Rezept.)*
   - b) Nur der genannte Beruf zählt; das Werkzeug zählt nur für die Probe.
   - c) Eine Liste von Berufen am Rezept, von Hand gepflegt.
2. **Wie entstehen die 13 Berufe auf dev?** Das Skript `scripts/berufe-aus-rezepten.mjs --write` wurde mit 403 abgewiesen: `ready` setzt nur die Leitung, das Konto `claude` ist es nicht. Nichts wurde angelegt.
   - a) `claude` bekommt in „Aus Nebel wacht…" die Rolle GM, dann läuft das Skript erneut. *(Empfehlung: ein Lauf, danach sofort sichtbar.)*
   - b) Anlegen im Stand `idea`; die Leitung hebt sie in der Werkbank auf `ready`.
   - c) Die Leitung lässt das Skript selbst laufen.
3. **Braucht „gewöhnlich ab Beginn" eine Werkzeug-Übung?** Heute ja, wie die bisherige Seltenheitsregel; Rezepte ohne Werkzeug (Enchanting) kennt man ohne Übung.
   - a) Mit Übung. *(Empfehlung: nur wer das Werkzeug führt, kennt seine Grundrezepte.)*
   - b) Ohne Übung — jedes gewöhnliche Rezept ist bekannt.
4. **Kommt Recipe learning mit dem ganzen Regelsystem Crafting?** Heute ja: wer Crafting aufschaltet, bekommt beide Mechaniken; Recipe learning lässt sich ausnehmen.
   - a) So lassen. *(Empfehlung: ein Klick für die Runde, die Kibbles spielt.)*
   - b) Recipe learning einzeln einschalten.
5. **Beschreibungen der Berufe aus dem Buch?** Das Skript bringt nur Namen und Werkzeuge. Text aus dem Buch geht nur über das Paket ausserhalb des Repos (`scripts/regelwerk.mjs`).
   - a) Mit dem Paket nachziehen (wer das Paket hat). *(Empfehlung.)*
   - b) Ohne Beschreibung lassen.
