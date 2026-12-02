---
id: "F-063"
title: "Bildverwaltung"
typ: "feature"
epic: "[[EP-10 Medien & Assets]]"
beschreibung: "Hochladen, Übersicht, Bildklassen, Ersetzen, Import der Bilder."
tags: ["vtt", "feature"]
---
# F-063 Bildverwaltung

Hochladen, Übersicht, Bildklassen, Ersetzen, Import der Bilder.

Epic: [[EP-10 Medien & Assets]]

## Stories

<!-- stories:anfang — erzeugt von anforderungen.mjs, nicht von Hand ändern -->
5 Stories · 13 Punkte · 2 teils · 3 offen

| Story | Rolle | Prio | Stand |
|---|---|---|---|
| [[REQ-147]] Bilder hochladen | Spielleitung | 2 | teils |
| [[REQ-295]] Bild ersetzen als Fassung oder neue Quelle | Spielleitung | 3 | offen |
| [[REQ-296]] Bildklassen | Spielleitung | 3 | teils |
| [[REQ-297]] Bilder aus 5e.tools einlesen und verknüpfen | Spielleitung | 3 | offen |
| [[REQ-329]] Bilder im Inventar | Spieler | 3 | offen |
<!-- stories:ende -->

## Bildwähler auf dem Telefon (T-369)

Alle drei Bildwähler — das Bildfeld eines Artikels (`nw-bildwahl`, auch
Figur, Karte, Board, Inventar), die Bildübersicht (`/images`) und
„Replace image" — sind **allgemeine Dateiwähler ohne `accept` und ohne
`capture`**; geprüft wird nach der Wahl mit `imageFileProblem` aus
`packages/model/src/assets.ts` (Formate in `IMAGE_FORMATS`). Nur „Take
photo" fragt ausdrücklich nach der Kamera (`accept="image/*"
capture="environment"`).

**Warum ohne `accept`:** der erste Versuch (22.10., PR #360) nannte die
Bildtypen einzeln statt `image/*`. Chrome auf Android öffnet aber die
Fotoauswahl des Systems, sobald `accept` *nur* Bild- oder Videotypen
nennt — gleich in welcher Schreibweise —, und OneDrive war weiter nicht
erreichbar. Ohne `accept` kommt das Datei-Menü (26.10.).

HEIC und SVG liest der Server nicht; `imageFileProblem` sagt, was zu tun
ist, bevor etwas hochgeht. Eine Datei ohne Medientyp (manche
Cloud-Anbieter) gilt nach ihrer Endung.

```mermaid
flowchart LR
  W[Dateiwähler<br/>ohne accept] --> S{System-Menü}
  S --> F[Fotos / Kamera]
  S --> D[Dateien · OneDrive]
  F --> P[imageFileProblem]
  D --> P
  P -- ok --> A[POST /api/assets]
  P -- HEIC, SVG … --> M[Meldung mit Ausweg]
```

## Viele Bilder auf einmal, in eine gewählte Ebene (01.12.2026)

Basil lud alle Gegenstandsbilder auf einmal hoch und fand danach nur das
erste. Auf dev lag auch nur das erste: die Galerie schickte die Dateien
nacheinander und **brach beim ersten Fehler ab** — alles danach ging nie
hinaus. Der Server nimmt mehrere hintereinander an (Integrationstest).
Wahrscheinlicher Grund für den ersten Fehler: eine Datei, die in OneDrive
nur online liegt, kann der Browser nicht lesen (`fetch` scheitert ohne
Antwort des Servers).

- **Je Datei ein Stand** (`Hochladung` in `bilder/galerie.ts`): wartet,
  läuft, oben, gescheitert mit einem Satz, was zu tun ist
  (`hochladeFehler`). Eine gescheiterte hält die übrigen nicht auf;
  „Retry failed“ schickt nur sie.
- **Ebene wählen** („Into layer“): die Schreibziele aus dem Schreibstand
  der Kopfleiste (`Stapel.schreib`, kein eigener Abruf), vorgewählt die
  Schreibebene. Der Server nimmt `layer` im Formular von `POST
  /api/assets` und prüft ihn gegen `schreibZiele` wie beim Anlegen mit
  genannter Ebene; eine fremde Ebene gibt 403 `layer_not_writable`,
  bevor eine Datei abgelegt wird.
- **When & who** in der Seitenleiste: dieselbe Komponente wie im
  Kompendium (`nw-zeitfilter`, T-382) — hochgeladen am, von wem,
  Sortierung nach dem Hinzufügen. Ein einheitliches Filterkonzept nimmt
  sie mit, weil sie nur die Facetten `@added`/`@by` in `f=` setzt.

```mermaid
flowchart TD
  W[Dateien wählen] --> P{imageFileProblem}
  P -- nein --> X[failed: Format]
  P -- ok --> Q[waiting]
  Q --> U[uploading: POST /api/assets mit layer]
  U -- 201 --> D[done]
  U -- Fehler --> F[failed: Grund und Ausweg]
  F -- Retry failed --> Q
  D --> N[nächste Datei]
  F --> N
```

