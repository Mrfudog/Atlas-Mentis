---
id: "F-019"
title: "Leistung & Laden"
typ: "feature"
epic: "[[EP-02 Zugang & Betrieb]]"
beschreibung: "Listen am Server, schnelle Navigation, Ladeanzeige."
tags: ["vtt", "feature"]
---
# F-019 Leistung & Laden

Listen am Server, schnelle Navigation, Ladeanzeige.

Epic: [[EP-02 Zugang & Betrieb]]

**Regeln für jede Änderung** (D96, 29.10.2026): P1–P8 und die Budgets je Seite in `docs/Performance.md`. Gemessen wird mit `apps/web/e2e/abrufe.spec.ts` (Abrufe je Seite, in der CI) und `scripts/laden-messen.mjs` (gegen dev, ohne Inhalte); der Prüflauf T-322 vergleicht nach jedem Release mit der Grundlinie.

```mermaid
flowchart LR
  U[Umsetzung] -->|P1–P8| R[Review: PR-Vorlage › Leistung]
  R --> E[abrufe.spec.ts in der CI]
  E --> D[dev]
  D --> M[laden-messen.mjs nach dem Release, T-322]
  M -->|Rückschritt| A[Aufgabe im Bereich Performance]
  M -->|gut| G[Grundlinie in docs/Performance.md]
```

## Nachführen nach Spielstand (#539, 4.12.2026)

In der Sitzung vom 3.12. baute nach jedem Schreiben am Tisch (TP, Nebel, Tokenzug) jedes Konto seinen Listenindex über den ganzen Bestand neu; der Server beantwortete in dieser Zeit nichts, auch `/api/health` nicht (4,5 s). Jetzt prüft der Server, ob ein Schreiben **nur Spielstand** ändert (Erlaubnisliste in `apps/server/src/nachfuehren.ts`), und siebt dann nur die geänderten Artikel neu. Messung und Liste: `docs/Performance.md` › Nachführen. Entscheid: D119.

```mermaid
flowchart LR
  W[Schreiben am Tisch] --> S{nur Spielstand?}
  S -->|ja| N[geänderte Artikel neu sieben, Zeilen ersetzen]
  S -->|nein, oder Einfuhr| B[Index je Konto neu bauen]
  N --> L[Liste, Suche]
  B --> L
```

## Stories

<!-- stories:anfang — erzeugt von anforderungen.mjs, nicht von Hand ändern -->
2 Stories · 10 Punkte · 2 steht

| Story | Rolle | Prio | Stand |
|---|---|---|---|
| [[REQ-232]] Listen rechnet der Server | Spieler | 2 | steht |
| [[REQ-246]] Navigation ohne Einfrieren | Spieler | 1 | steht |
<!-- stories:ende -->
