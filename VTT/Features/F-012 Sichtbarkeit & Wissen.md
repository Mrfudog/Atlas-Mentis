---
id: "F-012"
title: "Sichtbarkeit & Wissen"
typ: "feature"
epic: "[[EP-02 Zugang & Betrieb]]"
beschreibung: "Wer einen Artikel sieht (audience, revealedTo, hiddenFrom) und welche Felder darin (Information, Wissen, Deckname)."
tags: ["vtt", "feature"]
---
# F-012 Sichtbarkeit & Wissen

Wer einen Artikel sieht (audience, revealedTo, hiddenFrom) und welche Felder darin (Information, Wissen, Deckname).

Epic: [[EP-02 Zugang & Betrieb]]

## Stories

<!-- stories:anfang — erzeugt von anforderungen.mjs, nicht von Hand ändern -->
18 Stories · 58 Punkte · 11 steht · 2 teils · 3 offen · 1 ersetzt · 1 verworfen

| Story | Rolle | Prio | Stand |
|---|---|---|---|
| [[REQ-038]] Wer einen Artikel sieht | Spielleitung | 1 | steht |
| [[REQ-039]] Sichtbarkeit mit Rollenlisten und Freigabemarken | – | 3 | ersetzt |
| [[REQ-040]] Wissen zuteilen | Spielleitung | 2 | steht |
| [[REQ-059]] Wissen über Arten von Kreaturen | Spielleitung | 3 | steht |
| [[REQ-156]] Sichtbarkeit vererben | – | 2 | verworfen |
| [[REQ-177]] Einzelne Felder freigeben | Spielleitung | 2 | steht |
| [[REQ-178]] Decknamen | Spielleitung | 3 | steht |
| [[REQ-179]] Zeigen, dass es mehr gibt | Spieler | 4 | steht |
| [[REQ-203]] Wissen nach Rang in einer Fraktion | Spielleitung | 2 | steht |
| [[REQ-350]] Eine Information gilt für eine Gruppe von Artikeln | Spielleitung | 1 | steht |
| [[REQ-351]] Wissen über Herkunft, Hintergrund, Klasse und Talent | Spielleitung | 1 | steht |
| [[REQ-352]] Reiter Knowledge am Artikel | Spielleitung | 1 | steht |
| [[REQ-353]] Die Seite eines Wissens zeigt alles, was es vereint | Spieler | 1 | steht |
| [[REQ-354]] Wissenspunkte bei eigener Herkunft und eigenem Hintergrund | Spieler | 2 | offen |
| [[REQ-368]] Artikel mit ihrer Ebene in Layers und Visibility der Kampagne, einzeln und mehrfach entscheiden | Spielleitung | 2 | teils |
| [[REQ-371]] Informationen selbst definieren: benannte Auswahl aus Feldern, Textteilen und Beziehungen | Spielleitung | 2 | offen |
| [[REQ-372]] Regeln lernen, wenn sie vorkommen | Spieler | 3 | offen |
| [[REQ-405]] Sichtbarkeit je Art, Freigabe je Ebene und über Collections | Spielleitung | 1 | teils |
<!-- stories:ende -->

## Stand

- **2026-12-03 (Rückmeldung der Leitung):** „Aus Nebel wacht liegt in Astral Adventurer's Guide“ — die Kampagnenebenen haben keine Ebenengruppe (`groups: []`) und standen in der Sichtbarkeit unter „(none)“, in den flachen Listen alphabetisch gleich hinter AAG. Jetzt rechnet `layerHome` (`packages/model/src/stack.ts`) eine Gruppe: „Campaign & player layers“, „Other books“, „Homebrew“; Regeln darauf greifen, die Zählung führt nicht ins Kompendium.
