---
id: "F-057"
title: "Nebel, Licht & Sicht"
typ: "feature"
epic: "[[EP-09 Karten]]"
beschreibung: "Aufdecken, Licht und Sichtlinien."
tags: ["vtt", "feature"]
---
# F-057 Nebel, Licht & Sicht

Aufdecken, Licht und Sichtlinien.

Epic: [[EP-09 Karten]]

## Stories

<!-- stories:anfang — erzeugt von anforderungen.mjs, nicht von Hand ändern -->
3 Stories · 24 Punkte · 3 steht

| Story | Rolle | Prio | Stand |
|---|---|---|---|
| [[REQ-139]] Nebel | Spielleitung | 4 | steht |
| [[REQ-140]] Licht und Sicht mit Wänden | Spielleitung | 5 | steht |
| [[REQ-209]] Aufdecken von Hand oder entlang des Pfads | Spielleitung | 3 | steht |
<!-- stories:ende -->

## Unterwegs bemerken in der Seite (T-350)

Stand 29.10.2026. Beim freien Ziehen und im bestätigten Zugplan bemerkt eine Figur der Spielenden Versteckte und versteckte Zonen entlang des Wegs — dieselbe Prüfung wie überall (`notices`), am Server (`bemerkenUnterwegs`). Ablauf und Diagramm: docs/Karten.md › Unterwegs bemerken.

## Aufdecken bei den Spielenden (#541)

Stand 04.12.2026. Für Spielende trägt das Kartenbild den Nebelstand in der
Adresse (`fog=`, `kartenbild.ts`); er wechselt mit jedem Aufdecken. Die
Karte misst darum nur neu, wenn sich Blatt oder Karte ändern
(`gleichesKartenbild`, `apps/web/src/app/karten/nebel.ts`) — vorher stand
sie nach jedem Aufdecken ganz verdeckt da, bis das neu beschnittene Bild
geladen war. Prüfung: `apps/web/e2e/nebel-live.spec.ts`.

Offen: ändert jemand ausser `gm` eine fertige Karteninstanz, fällt sie nach
D74 auf `prepared`, und Spielende sehen den eingefrorenen fertigen Stand mit
altem Nebel — Entscheidung bei der Verwaltung (PR zu #541, Rückfragen).

