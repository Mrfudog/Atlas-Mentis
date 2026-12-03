# 3.12.2026: 5e.tools-Import prüfen — Ebenen ohne Namen, unvollständige Abenteuer

Auftrag: Zentrale-Chat 4, Rückmeldung von Basil (3.12.): „viele Layer ohne
richtigen Namen (DoD, AL …), viele Bücher mit Encounters oder Geschichte
nicht komplett — vor allem auf prod". Sitzung:
https://claude.ai/code/session_01WFvR4NoEAzrfj4jkEKfj8F

**Nur gelesen.** Während der Übernahme dev → prod (Lauf
session_01WFvR4MuzvhrPVV9oTFzXhD) wurde weder auf dev noch auf prod
geschrieben und nichts geladen. Hier stehen nur Kürzel, Titel aus
`books.json`/`adventures.json`, Zahlen und Abläufe — kein Text aus 5e.tools,
kein Kampagneninhalt.

## Wie gezählt wurde

| Stand | Woher |
|---|---|
| **dev** | `GET /api/campaigns/:c/layers` (Verwaltungskonto, alle 248 Ebenen mit `content` je Art), Stichproben über `GET /api/entities/:id` |
| **prod** | ohne Konto nicht lesbar. Gelesen: 21 602 Artikel (über `GET /api/transfer` auf dev, `peerState`). Rekonstruiert: der Importer vom 13.10. (`37f2500e`, Stand von prod) über das heutige 5etools-src ergibt 21 465 Artikel — passt; darauf die Logik von Migration 026 (Ebene je Quelle, Titel aus ihrer Tabelle) |
| **Soll** | der Importer von `preprod` (`db6f214f`) über `5etools-mirror-3/5etools-src` (neuester Stand, mit `js/`), lokal, alle Quellen: 204 168 Artikel |
| **Quelle** | je Abenteuer aus `adventures.json` die Kapitel (`contents`), aus `adventure/*.json` die Abschnitte (`section`) und Karten (`imageType: map/mapPlayer`) |

## 1. Ebenen ohne richtigen Namen

**Ursache:** Migration `026_ebene_je_buch.sql` (T-081) legte beim Umzug in
Buchebenen je Quelle eine Ebene an und kannte die Titel nur aus einer
festen Tabelle (56 Bücher) — jede andere Quelle heisst seither wie ihr
Kürzel („ein anderes heisst wie sein Kürzel, bis jemand die Ebene
umbenennt"). 034 schrieb das Kürzel gross („DOD"), und ein Abenteuer ohne
Marke `adventure` blieb `kind: 'book'`. Danach hat sie niemand mehr
angefasst: `only-new` überspringt bestehende Ebenen, `layers` füllte nur
leere Felder, und der Name ist nie leer.

Der Importer selbst kennt jeden dieser Namen: 52 aus `books.json`/
`adventures.json`, 13 aus `js/parser.js` (T-420; seither hat die Pipeline
`js/` im Checkout). **Keine** Ebene bleibt ohne Namen.

- **dev:** 65 Ebenen (Tabelle unten), davon 36 Abenteuer mit `kind: book`.
- **prod:** 64 Ebenen, dieselben ohne „UATheMysticClass" (die kam auf dev
  erst mit den Nachträgen von T-087). Auf prod liefen 024–181 mit dem
  neuen Abbild, also auch 026 — daher dasselbe Bild. Die Übernahme
  (E-219 a) bringt den Stand von dev, also **dieselben 65 Platzhalter**.

**Behoben** (PR unten): `mode` = `layers` holt Name, `kind: adventure` und
die Schreibweise des Kürzels aus der Datei, wo die Ebene noch den
Platzhalter trägt (`ebenePlatzhalter`). Probelauf mit der Funktion gegen die
Ebenen von dev: **65 benannt, 36 → adventure, 32 Kürzel** („DOD" → „DoD");
gegen die rekonstruierten von prod: 64 benannt.

| Ebene heute (dev) | richtiger Name | Name aus | Art | auch auf prod | Artikel dev |
|---|---|---|---|---|---|
| Screen | Dungeon Master's Screen | books.json | book | ja | 23 |
| ScreenDungeonKit | Dungeon Master's Screen: Dungeon Kit | books.json | book | ja | 241 |
| AATM | Adventure Atlas: The Mortuary | books.json | book | ja | 191 |
| AitFR-AVT | Adventures in the Forgotten Realms: A Verdant Tomb | adventures.json | book → **adventure** | ja | 177 |
| AitFR-DN | Adventures in the Forgotten Realms: Deepest Night | adventures.json | book → **adventure** | ja | 215 |
| AitFR-FCD | Adventures in the Forgotten Realms: From Cyan Depths | adventures.json | book → **adventure** | ja | 208 |
| AitFR-ISF | Adventures in the Forgotten Realms: In Scarlet Flames | adventures.json | book → **adventure** | ja | 253 |
| AitFR-THP | Adventures in the Forgotten Realms: The Hidden Page | adventures.json | book → **adventure** | ja | 273 |
| AL | Adventurers League | books.json | book | ja | 96 |
| AWM | Adventure with Muk | books.json | book | ja | 41 |
| AZfyT | A Zib for Your Thoughts | adventures.json | book → **adventure** | ja | 154 |
| CoA | Chains of Asmodeus | adventures.json | book → **adventure** | ja | 2921 |
| DC | Essentials Kit: Divine Contention | adventures.json | book → **adventure** | ja | 954 |
| DitLCoT | Descent into the Lost Caverns of Tsojcanth | adventures.json | book → **adventure** | ja | 264 |
| DMTCRG | The Deck of Many Things: Card Reference Guide | books.json | book | ja | 683 |
| DoD | Domains of Delight | books.json | book | ja | 196 |
| DoSI | Dragons of Stormwreck Isle | adventures.json | book → **adventure** | ja | 746 |
| DrDe | Dragon Delves | js/parser.js | book | ja | 2 |
| EEPC | Elemental Evil Player's Companion | js/parser.js | book | ja | 19 |
| EET | Elemental Evil: Trinkets | js/parser.js | book | ja | 1 |
| ESK | Essentials Kit | js/parser.js | book | ja | 38 |
| GotSF | Giants of the Star Forge | adventures.json | book → **adventure** | ja | 158 |
| HAT-LMI | Honor Among Thieves: Legendary Magic Items | js/parser.js | book | ja | 5 |
| HAT-TG | Thieves' Gallery | books.json | book | ja | 76 |
| HFStCM | Heroes' Feast: Saving the Children's Menu | adventures.json | book → **adventure** | ja | 164 |
| HftT | Hunt for the Thessalhydra | adventures.json | book → **adventure** | ja | 180 |
| HoL | Ravenloft: The House of Lament | adventures.json | book → **adventure** | ja | 470 |
| IMR | Infernal Machine Rebuild | adventures.json | book → **adventure** | ja | 1328 |
| KKW | Krenko's Way | adventures.json | book → **adventure** | ja | 192 |
| LoX | Light of Xaryxis | adventures.json | book → **adventure** | ja | 1042 |
| LR | Locathah Rising | adventures.json | book → **adventure** | ja | 333 |
| LRDT | Red Dragon's Tale: A LEGO Adventure | adventures.json | book → **adventure** | ja | 328 |
| MaBJoV | Minsc and Boo's Journal of Villainy | books.json | book | ja | 1180 |
| MCV1SC | Monstrous Compendium Volume 1: Spelljammer Creatures | books.json | book | ja | 79 |
| MCV2DC | Monstrous Compendium Volume 2: Dragonlance Creatures | js/parser.js | book | ja | 102 |
| MCV3MC | Monstrous Compendium Volume 3: Minecraft Creatures | js/parser.js | book | ja | 27 |
| MCV4EC | Monstrous Compendium Volume 4: Eldraine Creatures | books.json | book | ja | 196 |
| MFF | Mordenkainen's Fiendish Folio | js/parser.js | book | ja | 74 |
| MGELFT | Muk's Guide to Everything He Learned From Tasha | books.json | book | ja | 20 |
| MisMV1 | Misplaced Monsters: Volume 1 | js/parser.js | book | ja | 43 |
| NRH-ASS | NERDS Restoring Harmony: A Sticky Situation | adventures.json | book → **adventure** | ja | 108 |
| NRH-AT | NERDS Restoring Harmony: Adventure Together | adventures.json | book → **adventure** | ja | 181 |
| NRH-AVitW | NERDS Restoring Harmony: A Voice in the Wilderness | adventures.json | book → **adventure** | ja | 124 |
| NRH-AWoL | NERDS Restoring Harmony: A Web of Lies | adventures.json | book → **adventure** | ja | 84 |
| NRH-CoI | NERDS Restoring Harmony: Circus of Illusion | adventures.json | book → **adventure** | ja | 126 |
| NRH-TCMC | NERDS Restoring Harmony: The Candy Mountain Caper | adventures.json | book → **adventure** | ja | 143 |
| NRH-TLT | NERDS Restoring Harmony: The Lost Tomb | adventures.json | book → **adventure** | ja | 134 |
| OoW | The Orrery of the Wanderer | adventures.json | book → **adventure** | ja | 2221 |
| RMBRE | The Lost Dungeon of Rickedness: Big Rick Energy | adventures.json | book → **adventure** | ja | 968 |
| RMR | Dungeons & Dragons vs. Rick and Morty: Basic Rules | books.json | book | ja | 1003 |
| RoTOS | The Rise of Tiamat Online Supplement | js/parser.js | book | ja | 4 |
| RtG | Return to the Glory | adventures.json | book → **adventure** | ja | 780 |
| SAC | Sage Advice Compendium (2014) | books.json | book | ja | 465 |
| SADS | Sapphire Anniversary Dice Set | js/parser.js | book | ja | 15 |
| ScreenSpelljammer | Dungeon Master's Screen: Spelljammer | books.json | book | ja | 9 |
| ScreenWildernessKit | Dungeon Master's Screen: Wilderness Kit | books.json | book | ja | 55 |
| SDW | Essentials Kit: Sleeping Dragon's Wake | adventures.json | book → **adventure** | ja | 817 |
| SLW | Essentials Kit: Storm Lord's Wrath | adventures.json | book → **adventure** | ja | 912 |
| ToR | Wildemount: Tide of Retribution | adventures.json | book → **adventure** | ja | 269 |
| TTP | The Tortle Package | adventures.json | book → **adventure** | ja | 460 |
| UATheMysticClass | Unearthed Arcana: The Mystic Class | js/parser.js | book | – | 61 |
| VD | Vecna Dossier | js/parser.js | book | ja | 14 |
| VEoR | Vecna: Eve of Ruin | adventures.json | book → **adventure** | ja | 4062 |
| VNotEE | Vecna: Nest of the Eldritch Eye | adventures.json | book → **adventure** | ja | 155 |
| XMtS | X Marks the Spot | adventures.json | book → **adventure** | ja | 230 |
## 2. Vollständigkeit je Abenteuer

Zellen: eine Zahl = dev und Soll gleich; **fett dev / Soll** = Lücke.
„Kapitel" zählt ohne „Credits" (die lässt der Importer bewusst weg — darum
ist die Quelle fast immer um eins höher). Szenen und Vorlesetexte stimmen
überall, wo die Ebene steht.

**prod vor der Übernahme:** in **keinem** Abenteuer Kapitel, Szenen,
Begegnungen, Orte oder Karten — der Importer vom 13.10. kannte nur Regeln,
Kreaturen und Gegenstände (Abenteuertext kam mit T-082/T-097 am 13./14.10.,
nach dem Abbild von prod). Darum sieht man es „vor allem auf prod". Nach
der Übernahme steht prod wie dev (Spalte dev).

### Ursachen der Lücken auf dev

| Lücke | Umfang | Ursache | was hilft |
|---|---|---|---|
| **Begegnungen** in WDMM, WDH, GoS | 402 | Lauf ohne Bestiarium | **E-220** (entschieden, wartet auf die Übernahme) |
| **Begegnungen** in 67 weiteren Ebenen | 1 252 | Abenteuer wurden mit `sources=<Abenteuer>` geladen. Eine Begegnung entsteht nur, wenn der Statblock ihrer Kreatur im Lauf ist; die meisten stehen im MM. Probe: `--sources CoS` → 27 (= dev), `CoS,MM` → 115, alle → 118 | Lauf `only-new`, `types=Encounter`, die Abenteuer **mit** MM, VGM, MTF, MPMM … — wie E-220, nur breiter. Der Importer warnt jetzt davor |
| **Orte** in 26 neueren Abenteuern (AUD, BQ*, DrDe-*, FFotR, FRAiF, HBTD, RWG, SCoEE, UtHftLH, WttHC) | 477 | Der Orte-Lauf T-182 nahm „die 119 Quellen aus T-296 und HotB, XDMG, NF" — diese kamen danach | Lauf `only-new`, `types=Place`, diese Quellen |
| **Ebene fehlt** ganz: DDE, ICC, SoS (Abenteuer), WoW, PL, XScreenWoW, HF, HFFotM, PaF | 6 120 Artikel | in 5e.tools neu (Mai–Nov. 2026) bzw. nie geladen (T-284 nennt HF, HFFotM, PaF, PL „ohne Text") | `only-new` mit diesen `sources` (+ Bestiarien) |
| **Illustrationen** in 36 Ebenen | 1 723 | Der Bildfork hat die neueren Bücher nicht (T-284) | kein Importerfehler; offen bei T-284 |
| Embed statt Absatz (TftYP-*, je 82) | — | gemeinsamer Einleitungstext ist heute ein `Embed`; auf dev noch als Absatz | kein Verlust |
| Merkmale/Aktionen mehr auf dev | +1 621 / +1 048 | ältere Läufe teilten Statblock-Merkmale anders | kein Verlust; Aufräumen eigenes Thema |

### Tabelle

| Abenteuer | Quelle: Kapitel / Abschnitte / Karten | Kapitel | Szenen | Begegnungen | Orte | Karten | Vorlesetexte | Lücke und Ursache |
|---|---|---|---|---|---|---|---|---|
| AitFR-AVT | 7 / 11 / 1 | 6 | 17 | **0 / 1** | 11 | 1 | 13 | Begegnungen: Lauf ohne Bestiarium |
| AitFR-DN | 8 / 15 / 1 | 7 | 22 | 2 | 13 | 1 | 16 | vollständig |
| AitFR-FCD | 6 / 11 / 1 | 5 | 22 | 1 | 13 | 1 | 13 | vollständig |
| AitFR-ISF | 6 / 10 / 3 | 5 | 28 | 0 | 17 | 3 | 17 | vollständig |
| AitFR-THP | 5 / 15 / 3 | 4 | 26 | 1 | 18 | 3 | 19 | vollständig |
| AUD | 11 / 98 / 36 | 10 | 85 | 17 | **0 / 128** | 18 | 140 | Orte: Lauf T-182 ohne diese Quelle |
| AZfyT | 3 / 13 / 1 | 2 | 10 | **0 / 3** | 1 | 1 | 15 | Begegnungen: Lauf ohne Bestiarium |
| BGDIA | 18 / 122 / 45 | 17 | 110 | **10 / 49** | 109 | 23 | 157 | Begegnungen: Lauf ohne Bestiarium |
| BQDD | 1 / 10 / 2 | 1 | 9 | 1 | **0 / 6** | 2 | 9 | Orte: Lauf T-182 ohne diese Quelle |
| BQGT | 2 / 13 / 2 | 1 | 11 | 1 | **0 / 1** | 1 | 10 | Orte: Lauf T-182 ohne diese Quelle |
| CM | 20 / 127 / 60 | 19 | 127 | **21 / 53** | 239 | 31 | 274 | Begegnungen: Lauf ohne Bestiarium |
| CoA | 20 / 141 / 54 | 19 | 121 | **12 / 21** | **74 / 71** | 30 | 156 | Begegnungen: Lauf ohne Bestiarium; Orte: 3 mehr auf dev (älterer Lauf) |
| CoS | 26 / 98 / 83 | 25 | 528 | **27 / 118** | 477 | 42 | 600 | Begegnungen: Lauf ohne Bestiarium |
| CRCotN | 15 / 102 / 29 | 14 | 77 | **6 / 11** | 102 | 15 | 188 | Begegnungen: Lauf ohne Bestiarium |
| DC | 12 / 46 / 14 | 11 | 35 | **2 / 10** | 66 | 7 | 38 | Begegnungen: Lauf ohne Bestiarium |
| DD | 2 / 10 / 10 | 1 | 34 | **0 / 9** | 38 | 5 | 38 | Begegnungen: Lauf ohne Bestiarium |
| DDE | 7 / 34 / 12 | – / 6 | – / 32 | – / 10 | – / 8 | – / 6 | – / 18 | Ebene fehlt auf dev: neu in 5e.tools → `only-new` mit `sources` |
| DIP | 20 / 69 / 32 | 19 | 49 | **6 / 18** | 197 | 16 | 39 | Begegnungen: Lauf ohne Bestiarium |
| DitLCoT | 1 / 12 / 2 | 1 | 11 | 1 | 23 | 1 | 24 | vollständig |
| DoSI | 8 / 51 / 10 | 7 | 43 | **2 / 8** | 31 | 5 | 52 | Begegnungen: Lauf ohne Bestiarium |
| DrDe-ACfaS | 3 / 18 / 4 | 2 | 15 | 2 | **0 / 21** | 2 | 20 | Orte: Lauf T-182 ohne diese Quelle |
| DrDe-BD | 3 / 17 / 6 | 2 | 14 | 2 | **0 / 18** | 3 | 23 | Orte: Lauf T-182 ohne diese Quelle |
| DrDe-BtS | 3 / 16 / 4 | 2 | 13 | 1 | **0 / 18** | 2 | 19 | Orte: Lauf T-182 ohne diese Quelle |
| DrDe-DaS | 3 / 17 / 4 | 2 | 14 | 2 | **0 / 10** | 2 | 17 | Orte: Lauf T-182 ohne diese Quelle |
| DrDe-DotSC | 3 / 17 / 2 | 2 | 14 | 2 | **0 / 24** | 1 | 25 | Orte: Lauf T-182 ohne diese Quelle |
| DrDe-FWtVC | 3 / 15 / 4 | 2 | 12 | 1 | **0 / 25** | 2 | 23 | Orte: Lauf T-182 ohne diese Quelle |
| DrDe-SD | 3 / 15 / 2 | 2 | 12 | 1 | **0 / 17** | 1 | 19 | Orte: Lauf T-182 ohne diese Quelle |
| DrDe-TDoN | 3 / 17 / 4 | 2 | 14 | 1 | **0 / 40** | 2 | 32 | Orte: Lauf T-182 ohne diese Quelle |
| DrDe-TFV | 3 / 17 / 10 | 2 | 14 | 2 | **0 / 26** | 5 | 34 | Orte: Lauf T-182 ohne diese Quelle |
| DrDe-TWoO | 3 / 16 / 2 | 2 | 14 | 3 | **0 / 15** | 1 | 15 | Orte: Lauf T-182 ohne diese Quelle |
| DSotDQ | 14 / 117 / 55 | 13 | 106 | **20 / 25** | 121 | 28 | 207 | Begegnungen: Lauf ohne Bestiarium |
| EFR | 2 / 14 / 2 | 1 | 29 | **0 / 4** | 18 | 1 | 22 | Begegnungen: Lauf ohne Bestiarium |
| FFotR | 1 / 6 / 2 | 1 | 5 | 1 | **0 / 1** | 1 | 6 | Orte: Lauf T-182 ohne diese Quelle |
| FRAiF-TLLoL | 1 / 12 / 4 | – / 0 | – / 0 | – / 0 | – / 0 | – / 0 | – / 0 | Ebene fehlt auf dev: neu in 5e.tools → `only-new` mit `sources` |
| FS | 2 / 13 / 4 | 1 | 35 | **0 / 13** | 26 | 2 | 42 | Begegnungen: Lauf ohne Bestiarium |
| GoS | 13 / 76 / 50 | 12 | 120 | **20 / 35** | 335 | 25 | 266 | Begegnungen: E-220 |
| GotSF | 2 / 13 / 2 | 1 | 11 | **0 / 1** | 7 | 2 | 8 | Begegnungen: Lauf ohne Bestiarium |
| HBTD | 5 / 15 / 7 | 5 | 15 | 4 | **0 / 1** | 6 | 7 | Orte: Lauf T-182 ohne diese Quelle |
| HFStCM | 2 / 10 / 2 | 1 | 8 | **0 / 4** | **1 / 0** | 2 | 1 | Begegnungen: Lauf ohne Bestiarium; Orte: 3 mehr auf dev (älterer Lauf) |
| HftT | 2 / 11 / 2 | 1 | 9 | **1 / 3** | 2 | 2 | 2 | Begegnungen: Lauf ohne Bestiarium |
| HoL | 2 / 14 / 2 | 1 | 44 | **0 / 10** | 33 | 1 | 28 | Begegnungen: Lauf ohne Bestiarium |
| HotB | 9 / 97 / 51 | 8 | 88 | 16 | 103 | 37 | 116 | vollständig |
| HotDQ | 15 / 84 / 25 | 14 | 157 | **16 / 52** | 126 | 13 | 80 | Begegnungen: Lauf ohne Bestiarium |
| ICC | 9 / 57 / 14 | – / 8 | – / 46 | – / 4 | – / 39 | – / 7 | – / 48 | Ebene fehlt auf dev: neu in 5e.tools → `only-new` mit `sources` |
| IDRotF | 27 / 192 / 81 | 26 | 172 | **26 / 58** | 373 | 42 | 395 | Begegnungen: Lauf ohne Bestiarium |
| IMR | 11 / 68 / 5 | 10 | 115 | **2 / 27** | 61 | 3 | 39 | Begegnungen: Lauf ohne Bestiarium |
| JttRC | 17 / 149 / 64 | 16 | 132 | **14 / 44** | 97 | 32 | 163 | Begegnungen: Lauf ohne Bestiarium |
| KftGV | 15 / 118 / 39 | 14 | 103 | **4 / 25** | 280 | 13 | 300 | Begegnungen: Lauf ohne Bestiarium |
| KKW | 2 / 11 / 1 | 1 | 9 | 3 | 1 | 1 | 13 | vollständig |
| LK | 2 / 7 / 2 | 1 | 5 | **0 / 2** | 22 | 1 | 22 | Begegnungen: Lauf ohne Bestiarium |
| LLK | 12 / 78 / 6 | 11 | 84 | **1 / 10** | 24 | 3 | 20 | Begegnungen: Lauf ohne Bestiarium |
| LMoP | 8 / 42 / 16 | 7 | 136 | **7 / 43** | 75 | 8 | 88 | Begegnungen: Lauf ohne Bestiarium |
| LoX | 6 / 24 / 20 | 5 | 18 | **2 / 13** | 27 | 10 | 99 | Begegnungen: Lauf ohne Bestiarium |
| LR | 5 / 25 / 2 | 4 | 33 | **1 / 8** | 14 | 1 | 19 | Begegnungen: Lauf ohne Bestiarium |
| LRDT | 12 / 18 / 0 | 11 | 27 | **0 / 7** | 0 | 0 | 0 | Begegnungen: Lauf ohne Bestiarium |
| MOT-NSS | 2 / 10 / 2 | – / 0 | – / 0 | – / 0 | – / 0 | – / 0 | – / 0 | Ebene fehlt auf dev: neu in 5e.tools → `only-new` mit `sources` |
| NRH-ASS | 2 / 5 / 1 | 1 | 9 | **1 / 3** | 2 | 1 | 5 | Begegnungen: Lauf ohne Bestiarium |
| NRH-AT | 2 / 4 / 1 | 1 | 12 | **1 / 6** | 6 | 1 | 2 | Begegnungen: Lauf ohne Bestiarium |
| NRH-AVitW | 2 / 4 / 1 | 1 | 14 | **1 / 2** | 3 | 1 | 6 | Begegnungen: Lauf ohne Bestiarium |
| NRH-AWoL | 2 / 5 / 1 | 1 | 9 | 0 | 2 | 1 | 5 | vollständig |
| NRH-CoI | 2 / 5 / 1 | 1 | 7 | **0 / 1** | 0 | 1 | 3 | Begegnungen: Lauf ohne Bestiarium |
| NRH-TCMC | 2 / 5 / 1 | 1 | 7 | **0 / 1** | 0 | 1 | 11 | Begegnungen: Lauf ohne Bestiarium |
| NRH-TLT | 2 / 5 / 1 | 1 | 11 | 0 | 11 | 1 | 6 | vollständig |
| OotA | 23 / 160 / 36 | 22 | 293 | **19 / 113** | 156 | 24 | 115 | Begegnungen: Lauf ohne Bestiarium |
| OoW | 8 / 80 / 20 | 7 | 72 | **3 / 28** | 53 | 14 | 111 | Begegnungen: Lauf ohne Bestiarium |
| PaBTSO | 13 / 104 / 65 | 12 | 90 | **16 / 23** | 256 | 37 | 293 | Begegnungen: Lauf ohne Bestiarium |
| PiP | 2 / 18 / 0 | 1 | 16 | 0 | 0 | 0 | 23 | vollständig |
| PotA | 12 / 131 / 49 | 11 | 376 | **85 / 190** | 348 | 25 | 391 | Begegnungen: Lauf ohne Bestiarium |
| QftIS | 11 / 94 / 58 | 10 | 82 | **9 / 17** | 409 | 29 | 329 | Begegnungen: Lauf ohne Bestiarium |
| RMBRE | 5 / 49 / 2 | 4 | 83 | **3 / 20** | 40 | 1 | 76 | Begegnungen: Lauf ohne Bestiarium |
| RoT | 15 / 85 / 13 | 14 | 149 | **16 / 46** | 97 | 7 | 47 | Begegnungen: Lauf ohne Bestiarium |
| RtG | 4 / 27 / 15 | 3 | 32 | **1 / 12** | 91 | 15 | 25 | Begegnungen: Lauf ohne Bestiarium |
| RWG | 7 / 39 / 12 | 6 | 32 | 9 | **0 / 6** | 6 | 34 | Orte: Lauf T-182 ohne diese Quelle |
| SCC-ARiR | 2 / 22 / 10 | 1 | 26 | **0 / 4** | 37 | 5 | 37 | Begegnungen: Lauf ohne Bestiarium |
| SCC-CK | 2 / 18 / 12 | 1 | 16 | **0 / 8** | 71 | 6 | 39 | Begegnungen: Lauf ohne Bestiarium |
| SCC-HfMT | 2 / 19 / 8 | 1 | 17 | **0 / 6** | 25 | 4 | 41 | Begegnungen: Lauf ohne Bestiarium |
| SCC-TMM | 2 / 24 / 8 | 1 | 22 | **0 / 3** | 19 | 4 | 22 | Begegnungen: Lauf ohne Bestiarium |
| ScoEE | 5 / 25 / 3 | 5 | 20 | 2 | **0 / 12** | 2 | 19 | Orte: Lauf T-182 ohne diese Quelle |
| SDW | 12 / 50 / 14 | 11 | 38 | **2 / 6** | 52 | 7 | 16 | Begegnungen: Lauf ohne Bestiarium |
| SjA | 5 / 51 / 10 | 4 | 45 | **0 / 10** | 7 | 7 | 36 | Begegnungen: Lauf ohne Bestiarium |
| SKT | 18 / 98 / 68 | 17 | 326 | **17 / 115** | 405 | 37 | 26 | Begegnungen: Lauf ohne Bestiarium |
| SLW | 13 / 59 / 16 | 12 | 53 | **1 / 14** | 26 | 8 | 15 | Begegnungen: Lauf ohne Bestiarium |
| SoS | 7 / 35 / 7 | – / 6 | – / 28 | – / 10 | – / 5 | – / 5 | – / 31 | Ebene fehlt auf dev: neu in 5e.tools → `only-new` mit `sources` |
| TftYP-AtG | 5 / 64 / 14 | 4 | 211 | **0 / 85** | 154 | 7 | 0 | Begegnungen: Lauf ohne Bestiarium |
| TftYP-DiT | 5 / 58 / 13 | 4 | 60 | **0 / 11** | 119 | 12 | 121 | Begegnungen: Lauf ohne Bestiarium |
| TftYP-TFoF | 5 / 54 / 12 | 4 | 111 | **0 / 27** | 61 | 6 | 65 | Begegnungen: Lauf ohne Bestiarium |
| TftYP-THSoT | 5 / 50 / 2 | 4 | 107 | **0 / 19** | 56 | 1 | 71 | Begegnungen: Lauf ohne Bestiarium |
| TftYP-ToH | 5 / 49 / 2 | 4 | 77 | **0 / 9** | 37 | 1 | 32 | Begegnungen: Lauf ohne Bestiarium |
| TftYP-TSC | 5 / 51 / 4 | 4 | 109 | **0 / 31** | 58 | 2 | 59 | Begegnungen: Lauf ohne Bestiarium |
| TftYP-WPM | 5 / 47 / 6 | 4 | 76 | **0 / 8** | 29 | 5 | 15 | Begegnungen: Lauf ohne Bestiarium |
| TLK | 2 / 12 / 0 | 1 | 10 | 0 | 0 | 0 | 0 | vollständig |
| ToA | 14 / 111 / 50 | 13 | 224 | **19 / 76** | 370 | 27 | 286 | Begegnungen: Lauf ohne Bestiarium |
| ToFW | 5 / 24 / 21 | 4 | 19 | **2 / 14** | 63 | 11 | 102 | Begegnungen: Lauf ohne Bestiarium |
| ToR | 2 / 11 / 5 | 1 | 13 | **0 / 5** | 9 | 3 | 15 | Begegnungen: Lauf ohne Bestiarium |
| TTP | 7 / 16 / 6 | 6 | 54 | **5 / 16** | 37 | 3 | 26 | Begegnungen: Lauf ohne Bestiarium |
| US | 2 / 11 / 4 | 1 | 29 | **0 / 8** | 22 | 2 | 22 | Begegnungen: Lauf ohne Bestiarium |
| UtHftLH | 6 / 19 / 6 | 6 | 13 | 2 | **0 / 7** | 4 | 12 | Orte: Lauf T-182 ohne diese Quelle |
| VEoR | 16 / 152 / 60 | 15 | 136 | **12 / 30** | 276 | 32 | 295 | Begegnungen: Lauf ohne Bestiarium |
| VNotEE | 1 / 7 / 2 | 1 | 6 | **0 / 1** | 16 | 2 | 17 | Begegnungen: Lauf ohne Bestiarium |
| WBtW | 13 / 90 / 20 | 12 | 135 | **17 / 40** | 139 | 11 | 230 | Begegnungen: Lauf ohne Bestiarium |
| WDH | 16 / 80 / 50 | 15 | 140 | **19 / 51** | 288 | 26 | 45 | Begegnungen: E-220 |
| WDMM | 30 / 120 / 52 | 29 | 1591 | **48 / 403** | 1517 | 26 | 0 | Begegnungen: E-220 |
| WttHC | 10 / 77 / 9 | 9 | 67 | 8 | **0 / 45** | 5 | 69 | Orte: Lauf T-182 ohne diese Quelle |
| XMtS | 11 / 33 / 1 | 10 | 31 | **0 / 3** | 0 | 1 | 13 | Begegnungen: Lauf ohne Bestiarium |
## 3. Was nach der Übernahme zu laden ist

Alles auf **dev** zuerst, über die Pipeline „5e.tools einlesen" vom Zweig
`preprod` (nach dem Merge des PR), je Schritt erst `dry-run`; nach prod
dann mit der nächsten Übernahme, nicht mit einem zweiten Import (D114).

1. **E-220** wie entschieden (Enhancements, 401 Begegnungen WDMM/WDH/GoS).
2. **Ebenennamen:** `mode` = `layers` (ohne `sources`). Probelauf:
   65 benannt, 36 → adventure. Schreibt nur Ebenen.
3. **Begegnungen der übrigen Abenteuer:** `only-new`, `types` =
   `Encounter`, `sources` = alle Abenteuer + MM, VGM, MTF, MPMM, VRGR, MOT,
   FTD, BGG, BMT … (die Warnung „Achtung: … Begegnungen fehlen" muss leer
   sein). Erwartet: ~1 250 neu. Prüfen wie E-220 (Doppel, Kanten).
4. **Orte der neueren Abenteuer:** `only-new`, `types` = `Place`,
   `sources` = AUD, BQDD, BQGT, DrDe-*, FFotR, FRAiF, HBTD, RWG, SCoEE,
   UtHftLH, WttHC. Erwartet: 477 neu.
5. **Neue Bücher und Abenteuer** (DDE, ICC, SoS, WoW, PL, XScreenWoW, HF,
   HFFotM, PaF): erst auf Nachfrage — sie sind nicht aufgeschaltet und
   ändern am Tisch nichts.

Offen bleibt `Scene.mode: encounter` an den Szenen, deren Begegnung erst
jetzt kommt: `only-new` ändert bestehende Szenen nicht. Das ist eine
Beschreibung und keine Regel; nachziehen ginge mit einer Massenänderung.
