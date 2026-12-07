---
id: "F-040"
title: "Läden & Wirtschaft"
typ: "feature"
epic: "[[EP-06 Welt & Lore]]"
beschreibung: "Läden mit Waren und Preisen, Fraktionspreise, andere Währungen."
tags: ["vtt", "feature"]
---
# F-040 Läden & Wirtschaft

Läden mit Waren und Preisen, Fraktionspreise, andere Währungen.

Epic: [[EP-06 Welt & Lore]]

## Stories

<!-- stories:anfang — erzeugt von anforderungen.mjs, nicht von Hand ändern -->
9 Stories · 33 Punkte · 2 steht · 5 teils · 2 offen

| Story | Rolle | Prio | Stand |
|---|---|---|---|
| [[REQ-185]] Andere Währungen und Tausch | Spielleitung | 5 | offen |
| [[REQ-284]] Läden mit Waren und Preisen | Spielleitung | 2 | steht |
| [[REQ-285]] Fraktionspreise | Spielleitung | 3 | teils |
| [[REQ-397]] Strassenkarte: Gebäude mit Stufe wählen und ausbauen | Spieler | 1 | teils |
| [[REQ-400]] Besitzübersicht: Strasse mit Karte, Gebäuden, Ausbaustufen und Besitzern | Spieler | 1 | teils |
| [[REQ-406]] Play › Alley: Taverne mit Werten, Angestellten und Wochenwurf, darunter der Ausbau | Spieler | 1 | teils |
| [[REQ-410]] Play › Alley: Werte der Taverne und Personal direkt im Spiel ändern | Spielleitung | 1 | steht |
| [[REQ-416]] Assets für Plätze und weitere Erweiterungen der Allee | Spielleitung | 2 | offen |
| [[REQ-417]] Kostenmodell für Gebäude: ein Geldniveau je Kampagne, Preise aus einer Formel, Hauptbuch für die Leitung | Spielleitung | 1 | teils |
<!-- stories:ende -->

## Stand: Laden nach Kategorien (T-425, REQ-439, E-175)

Seit 26.10.2026 (Schnitt 10b von T-425): `sells` zeigt auf einen Gegenstand
**oder eine Collection** (REQ-438); deren Mitglieder sind die Waren, mit der
Collection als Herkunft. Die einzelne Kante schlägt die Collection. Neu ist
`buys` (Laden → Gegenstand oder Collection, `rate` in Prozent, `mod`) und
`Shop.buyRate`: ohne `buys` kauft ein Laden alles zu seinem Satz (leer
50 %), mit `buys` nur das Genannte — sonst „not bought here“. Gerechnet in
`packages/model/src/shop.ts` (`shopWares`, `buybackFor`), Migration 150.
Das Element `wares` steht in der Palette des Designers.

Offen: `wares` über einen Pfad (Ansicht `shop` am Ladenhalter) statt
„Linked article“ und Collection.

```mermaid
flowchart LR
  S[Shop · buyRate 20] -- "sells · −10 %" --> C[Collection: Simple weapons]
  S -- "sells · qty 2 · 150 cp" --> D[Dagger]
  S -- "buys · rate 40" --> W[Collection: Weapons]
  C -. Regel .-> D
  W -. Regel .-> D
  D -- "→ Ware: Kante auf den Dagger gilt" --> S
```

## Stand: Geld rechnen (T-357, Teil 1)

Seit 28.10.2026 rechnet das Modell Geld als ganze Zahl in der kleinsten
Sorte und zeigt es in Sorten: „2 gp 5 sp" eingeben, „2.5 gp" oder „25 sp"
anzeigen, Bereiche wie „1–10 gp" für Filter, Wechsel zwischen Währungen
über einen Kurs (`packages/model/src/money.ts`, docs/Datenmodell.md › 9.7).
Noch ohne Oberfläche: wo eine Währung steht (E-130) und wie die Börse
zählt (E-129) sind offen.

```mermaid
flowchart LR
  W[Währung] --> S["Sorten<br/>cp 1 · sp 10 · gp 100"] --> Z[Betrag in kleinster Sorte]
  Z --> A["Anzeige: 2 gp 5 sp"]
  Z -- Kurs --> X[andere Währung]
```

## Stand: Kostenmodell und Hauptbuch (REQ-417, D117)

Ein Parameter je Kampagne (`Campaign.weeklyIncome`, „Money level“ unter
Rules & options) und Grundwerte an der Ausbaustufe; gezeigt wird
Grundwert × Geldniveau ÷ 500 (`packages/model/src/economy.ts`). Die
Besitzübersicht, Play › Alley und die Ausbaustufen im Handwerk lesen
dieselbe Rechnung. Die Leitung klappt in der Ansicht Holdings das
**Hauptbuch** auf: Siedlungswerte der erreichten Stufen, Gold je Woche,
je Gebäude der nächste Ausbau mit Preis, Wochen Einkommen, Material und
Lohn, Bauzeit, Ertrag und Rückfluss. Formel und Balance:
`docs/vorschlaege/Kostenmodell-Gebaeude.md`.

```mermaid
flowchart LR
  K[Kampagne: Geldniveau] --> F[Faktor]
  S[Ausbaustufe: Grundwerte] --> R[Formel]
  F --> R
  R --> B[Besitzübersicht und Play › Alley]
  R --> H[Handwerk]
  R --> L[Hauptbuch der Leitung]
```

Die Stufen einer Strasse werden je Gebäudetyp generisch (Entscheid der
Leitung, 3.12.2026): `scripts/stufen-umhaengen.mjs` legt sie nach einem
Plan an, trägt die Grundwerte ein und hängt die Gebäude um
(`docs/Betrieb.md` › Ausbaustufen generisch machen). Offen: der Lauf auf
dev nach der Übernahme; Zykluswürfe, Händler und Feste des Siedlungsbaus
als Abläufe.

## Stand: Play › Alley (REQ-406, D111)

Seit 1.12.2026: der Reiter „Alley“ in Play (`/play/alley`) zeigt die
Taverne der Strasse mit Werten als Kacheln, Angestellten (`worksAt`,
Rolle und Stufe an der Kante) und der Bilanz der Woche; „Roll the week“
würfelt das Ereignis auf der Tabelle der Taverne und schreibt ins
Würfellog. Darunter der Ausbau als Karten. Migration 181.

Seit 2.12.2026 (D112, Migration 182): Ereignisse der Woche sind Zustände
der Taverne (`Tavern.conditions`, Wirkungen auf `tavern.*`), die Woche
würfelt nur die Leitung, Musikanten heben die Unterhaltung, und jede Figur
wählt ihre Downtime — kochen, bedienen, unterhalten arbeiten in der
Taverne mit.

```mermaid
flowchart LR
  L[Leitung: Roll the week] --> W[W20 auf der Ereignistabelle]
  W -- "[[Zustand]] in der Zeile" --> C[Tavern.conditions]
  D[PlayerCharacter.downtime] --> R[Rechnung der Woche]
  S[worksAt: Koch, Musikant] --> R
  C --> R
  R --> B[Bilanz + Würfellog]
```
