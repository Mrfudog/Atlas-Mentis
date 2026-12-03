---
id: "F-048"
title: "Regelsysteme & Module"
typ: "feature"
epic: "[[EP-07 Regeln & Nachschlagen]]"
beschreibung: "Regelsysteme und Module als Ebenen, je Sorte ein Modul, gewählt an der Kampagne; Homebrew-Regeln; Rahmen wie Taverne."
tags: ["vtt", "feature"]
---
# F-048 Regelsysteme & Module

Regelsysteme und Module als Ebenen, je Sorte ein Modul, gewählt an der Kampagne; Homebrew-Regeln; Rahmen wie Taverne.

Epic: [[EP-07 Regeln & Nachschlagen]]

## Stories

<!-- stories:anfang — erzeugt von anforderungen.mjs, nicht von Hand ändern -->
9 Stories · 54 Punkte · 2 teils · 7 offen

| Story | Rolle | Prio | Stand |
|---|---|---|---|
| [[REQ-223]] Rahmen für Regelsysteme wie Taverne | Spielleitung | 4 | offen |
| [[REQ-287]] Regelsysteme und Module als Ebenen | Spielleitung | 2 | teils |
| [[REQ-289]] Homebrew-Regeln erfassen | Spielleitung | 3 | offen |
| [[REQ-319]] Inventarregeln als wählbares Modul | Spielleitung | 2 | offen |
| [[REQ-369]] Module als Baum mit selbst gesetzten Transformationen | Spielleitung | 2 | offen |
| [[REQ-375]] Register als Module | Verwaltung | 2 | offen |
| [[REQ-407]] Inspiration nach Arcadia: Punkte und Potenz je Figur, Einsatz, Weitergabe und Sitzungsbeginn | Spielleitung | 1 | teils |
| [[REQ-428]] Regelmodul Ressourcenwürfel: Pool je Figur nach Stufe, volle und halbe Kampfklassen, Erholung | Spielleitung | 2 | offen |
| [[REQ-429]] Manöver als Artikel: Kampfstil mit Manöverliste, bekannte Manöver nach Stufe, Einsatz in Play | Spieler | 2 | offen |
<!-- stories:ende -->

## Regelsystem und Mechaniken als Ebenen (E-166, T-394)

Inventory ist ein Regelsystem (Ebene der Art `RuleSystem`, als Gruppe);
seine Optionen sind Regelmechaniken (Ebenen der Art `RuleMechanic`), die
sagen, mit welchen anderen sie zusammen gelten. Angelegt beim Start
(`RULE_SYSTEM_LAYERS`), wo sie fehlen.

```mermaid
flowchart LR
  K["Kampagne"] -- activates --> I["Inventory (RuleSystem, Gruppe)"]
  W["Weight"] -- partOf --> I
  S["Slots"] -- partOf --> I
  G["Grid"] -- partOf --> I
  D["Default shapes (ShapeDefaults)"] -- partOf --> I
  G -. compatibleWith .- W
  D -. compatibleWith .- G
  D -. compatibleWith .- S
```

Was am Tisch zählt, sagt vorerst `Campaign.inventory`. Regel: Datenmodell
§ 10.1a; Entscheid D88.


## Inspiration nach Arcadia (REQ-407)

Ein Homebrew-Regelsystem nach demselben Muster wie Crafting: die Gruppe
`ly_rs_inspiration` (Sorte `character`, bringt das Dashboard
`inspiration` nach Play) mit der Mechanik `ly_rm_inspiration`
(`method: 'inspiration'`). Ob sie gilt, fragt `inspirationApplies` über
`mechanicSelection` — kein Sonderfall. Der Stand steht an der Figur
(`Vitals`), was geschah im Protokoll (`event_log`, `inspiration`); die
Grenze ist der Übungsbonus und wird gerechnet (D8). Der Regeltext steht
als Regelartikel (`Rule.key` = Schlüssel der Option) in der Kampagne.

```mermaid
flowchart TD
  K[Kampagne] -- activates --> RS[Regelsystem Inspiration]
  RS -- partOf --- M["Mechanik Inspiration (Arcadia)"]
  RS -- "Layer.play: inspiration" --> P[Play › Inspiration]
  P -- "GET /api/inspiration" --> SV[Server: Gruppe, Vorschläge, Protokoll]
  P -- "POST spend · offer · decide · nat1 · award · session-start" --> SV
  SV -- validateEntity --> V[Vitals der Figur]
  SV --> L[event_log: inspiration]
  V --> B[Bogen: Punkte und Potenz]
```

**Einstellungen und Widget** (D116, 2.12. nachmittags): der Sitzungsbeginn
geschieht per Knopf oder von selbst — der Server hört auf den Live-Kanal
und bucht ihn einmal je Sitzung, sobald an einer Sitzung der Kampagne
etwas läuft. Das Maximum steht an der Kampagne (leer: Übungsbonus, 0:
keins). Dieselbe Kachel liegt als Widget auf einem Board
(`placed.props.widget: inspiration`) und für die Leitung unter der Karte
in Play.

```mermaid
flowchart LR
  S[Sitzung: Karte/Szene/Kampf gesetzt] -->|Live-Kanal| A{inspirationAuto = session?}
  A -->|ja, noch kein Beginn für diese Sitzung| B[Sitzungsbeginn: Punkte 1, Potenz 1]
  K[Knopf Start session] --> B
  B --> P[Protokoll mit Sitzung]
  W[Board-Widget ✦] --> K
```
