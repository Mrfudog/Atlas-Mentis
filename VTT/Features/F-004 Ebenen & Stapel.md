---
id: "F-004"
title: "Ebenen & Stapel"
typ: "feature"
epic: "[[EP-01 Inhaltsgerüst]]"
beschreibung: "Ebenen, Gruppen von Ebenen, Herausgeber, Aufschalten (auch teilweise) und was im Stapel einer Kampagne steht."
tags: ["vtt", "feature"]
---
# F-004 Ebenen & Stapel

Ebenen, Gruppen von Ebenen, Herausgeber, Aufschalten (auch teilweise) und was im Stapel einer Kampagne steht.

Epic: [[EP-01 Inhaltsgerüst]]

## Stories

<!-- stories:anfang — erzeugt von anforderungen.mjs, nicht von Hand ändern -->
20 Stories · 72 Punkte · 7 steht · 4 teils · 9 offen

| Story | Rolle | Prio | Stand |
|---|---|---|---|
| [[REQ-004]] Ebenen als Pakete von Inhalt | Spielleitung | 1 | steht |
| [[REQ-005]] Zugehörigkeit eines Artikels zu einer Ebene | Spielleitung | 1 | steht |
| [[REQ-006]] Stapel: was in der Kampagne gilt | Spielleitung | 1 | teils |
| [[REQ-007]] Stapel für Fortgeschrittene | Spielleitung | 3 | offen |
| [[REQ-044]] Herkunft am Artikel sehen | Spielleitung | 2 | steht |
| [[REQ-045]] Ebenen-Aktionen am Artikel | Spielleitung | 3 | offen |
| [[REQ-100]] Welt als Ebene | Spielleitung | 1 | teils |
| [[REQ-102]] Artikel je Stapel und Wissen zeichnen | Spieler | 2 | teils |
| [[REQ-244]] Ebenen gruppieren | Spielleitung | 2 | steht |
| [[REQ-245]] Ebenen beschreiben sich selbst | Spielleitung | 2 | steht |
| [[REQ-249]] Ebenen nach Herausgeber | Spielleitung | 2 | teils |
| [[REQ-253]] Ebenen und Artikel kopieren | Spielleitung | 3 | offen |
| [[REQ-255]] Ebenen teilweise aufschalten | Spielleitung | 2 | steht |
| [[REQ-348]] Ebene am Artikel immer sichtbar | Spielleitung | 1 | steht |
| [[REQ-370]] Neuere Fassung zum Vergleich anfragen | Spieler | 2 | offen |
| [[REQ-423]] Ebene aufklappen und Typen aufnehmen, auch ausserhalb der Kampagne | Spielleitung | 2 | offen |
| [[REQ-424]] Typ aufklappen und einzelne Artikel aufschalten | Spielleitung | 2 | offen |
| [[REQ-425]] Abhängigkeiten beim Aufschalten mitnehmen | Spielleitung | 2 | offen |
| [[REQ-426]] Abschalten mit Warnung, Mitgenommenes aufräumen | Spielleitung | 2 | offen |
| [[REQ-427]] Baum und Vorschau bei 47 000 Artikeln schnell | Spielleitung | 2 | offen |
<!-- stories:ende -->

## Stand: jeder Artikel hat eine Ebene (T-425, E-182, E-183, E-186)

Seit 28.10.2026 (Schnitt 9b): jeder Artikel ausser Ebenen liegt in einer
Ebene und trägt einen Stand. Was keine andere Ebene hat, liegt in der
**Parkplatz-Ebene „Unassigned“** — eine gewöhnliche Ebene, von Hand
aufschaltbar; die Werkbank führt ihren Inhalt (Prüfung „Unassigned“).
Kampagnen liegen in ihrer eigenen Ebene, der Stapel nimmt sie aus. Der
Herausgeber einer eingelesenen Ebene ohne Gruppe heisst „Unknown“ (vorher
„Unassigned“). Migration 152 zog den Bestand nach (dev: 6 Bilder nach
Unassigned, 2 Kampagnen in ihre Ebene, Stand `ready` für Artikel ohne).

```mermaid
flowchart TD
  N[Neuer Artikel] --> W{Schreibebene gewählt?}
  W -- ja --> G[gewählte Ebene]
  W -- nein --> K{laufende Kampagne?}
  K -- ja --> KE[Kampagnenebene]
  K -- nein --> U[Unassigned]
  R[Verwaltung nimmt aus jeder Ebene] --> U
  U --> WB[Werkbank: Unassigned]
  U -. von Hand aufschalten .-> S[im Stapel einer Kampagne]
```

## Stand: Ebenen bringen Dashboards in Play, Aufbau und Boards als Teilebenen (D106, D107)

Stand 30.11.2026, im Pull Request zur Abnahme (Story vorgeschlagen als REQ-409). Auftrag der Leitung: „Ich möchte den Play Bereich mehr zur Sammlung dieser Dashboards nutzen. Jeder Layer soll definieren, was er in Play bringt. Das Kampagnenkonstrukt sollte ein eigener Layer sein, ebenso die Boards.“

- **Manifest an der Ebene:** `Layer.play` (story, maps, boards, crafting, holdings) und `Layer.takes` (Arten, die ohne Wahl in diese Ebene angelegt werden). Play zeigt eine Leiste mit dem Tisch und den Dashboards der aufgeschalteten Ebenen, gesiebt (`GET /api/play/dashboards`).
- **Teilebenen:** jede Kampagne hat `… · Structure` (Arcs, Kapitel, Sitzungen, Szenen) und `… · Boards`, mit `layerOf` an der Kampagne, dicht unter der Kampagnenebene; die Leitung schreibt darin. Neu angelegte Sitzungen und Boards landen dort.
- **Crafting** steht nicht mehr in der Kopfleiste, sondern in Play, wenn eine Ebene es bringt; die **Besitzübersicht** steht als Play › Holdings.
- **Vorbelegt** (Migration 176): Ebenen mit Rezepten bringen crafting, mit Ausbaustufen holdings.

```mermaid
flowchart LR
  K[Kampagne] -- activates --> E1[Handwerksbuch<br/>play: crafting]
  K -- activates --> E2[Regelwerk Strasse<br/>play: holdings]
  K -- activates --> S[Structure<br/>play: story, maps<br/>takes: Session …]
  K -- activates --> B[Boards<br/>play: boards<br/>takes: Board]
  S -- layerOf --> K
  B -- layerOf --> K
  E1 & E2 & S & B --> P[Play-Leiste<br/>Table + Dashboards]
  P -. gesiebt .- V[Betrachter]
```

## Vorschlag: Teilaufschaltung mit Abhängigkeiten (4.12.2026, REQ-423–428)

Wunsch der Leitung vom 3.12.: Ebenen auch ausserhalb der Kampagne aufklappen
und nach Typen aufnehmen, Typen aufklappen und einzelne Artikel aufschalten,
Abhängigkeiten (Aktionen eines Statblocks) mitnehmen. Das Modell steht
schon (`activates.props.types`, `enables`, Baum T-189); es fehlen der Baum
auf der Kampagnenseite für Ebenen ausserhalb des Stapels, die
Abhängigkeitsregel an der Kantenart (`RelationDef.dependency`), der Grund
einer Freigabe (`enables.props.via`) und ein seitenweiser Baum.
Konzept: [Teilaufschaltung](../../docs/vorschlaege/Teilaufschaltung.md).

```mermaid
flowchart LR
  E[Ebene ▸] --> T[Typ ▸<br/>activates.types]
  T --> A[Artikel<br/>enables]
  A --> D{RelationDef.dependency}
  D -- with --> M[mitgenommen<br/>enables.via]
  D -- warn --> W[Warnung im Dialog]
  M -. Abwählen .-> R[Warnung, Aufräumen nach via]
```

