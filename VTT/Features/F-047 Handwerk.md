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
