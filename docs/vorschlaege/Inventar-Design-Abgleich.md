# Inventaransicht und Design — Abgleich vom 30.11.2026

Auftrag der Leitung (30.11.): die Inventaransicht dem Design annähern und
verbessern, am Telefon und am Laptop. Verglichen wurde die Seite mit
[docs/design/Inventory.dc.html](../design/Inventory.dc.html) („Feature ·
Inventory after Basil’s sheet“) und mit dem, was die Leitung dazu schon
entschieden hat (E-153 V1–V7, [F-026](../../VTT/Features/F-026%20Inventar.md)).
Stories: REQ-064 (Liste), REQ-065 (Raster), REQ-183 (Gruppeninventar),
REQ-319 (Modul, offen). Die Bilder stammen aus dem E2E-Lauf
`apps/web/e2e/inventar-design.spec.ts` mit eigenen Testartikeln
(`INV_BILDER=<ordner>`), nicht aus Kampagnendaten.

## Unterschiede

| Stelle | Design | Seite vorher | Jetzt |
|---|---|---|---|
| Stück im Raster | eine Kachel über ihre Felder, Rand, Name darin | jedes Feld bunt, drei Buchstaben in der ersten Zelle | **Kachel mit Namen** (`kacheln`), maskiert auf die Form, links der Farbstreifen der Liste; ein Spalt breites, langes Stück liest sich längs |
| Zonen | blasse Tönung, Kürzel F/+A/A/T/R | kräftige Tönung, Legende (E-153 V3: keine Kürzel) | **blassere Tönung** (`zonenTon`, mit Papier gemischt), Legende bleibt, keine Kürzel |
| Kopf je Behälter | Titel in Kapitälchen, Anmerkung rechts | kleiner Titel, nichts rechts | grösserer Titel, **Zahl der Stücke** rechts (nach Gewicht mit lb) |
| Regel im Behälter | — | „Grid inventory“ in jedem Behälter noch einmal | nur oben |
| Liste | Zeilen „Shortbow: action“ unter dem Raster | Name, Platz und Ziehzeit brachen Wort für Wort um, ↗ allein auf der Zeile | Name oben, Platz und Ziehzeit klein darunter, ↗ rechts, Trennlinien |
| Verschieben Figur ↔ Gruppe | (nicht im Design) | Auswahlliste „Move to“ | **Knöpfe** „Party: …“, Mitglieder, „Into …“ (bis vier, sonst Liste); das Stück liegt **gleich im Raster** der Truhe oder des Behälters (`moveHeld` mit `spot`) statt „not in the grid“ |
| Leer | — | „Nothing in it yet.“ | Kasten mit Satz, **was zu tun ist** (an der Gruppe: über „Move to“) |
| Laden | — | „Loading…“ | Umriss mit Schimmer und Name des Behälters (`aria-busy`) |
| Münzen am Telefon | — | drei Felder, das vierte allein in der nächsten Zeile | vier gleiche Felder in einer Zeile |
| Raster am Telefon | — | Truhe der Gruppe (10 Spalten) ragte über den Rand | Feldgrösse nach dem Kasten (`100cqw`), nicht nach dem Fenster |
| Körper | Silhouette mit Plätzen ringsum, Figur wählbar | Plätze als Gruppen | **unverändert**: E-153 V5 (Plätze aus `slotDraw`, keine feste Liste) und V6 (Figur entfällt) gelten; eine Silhouette bräuchte eine Lage je Platz, die das Modul nicht kennt — Vorschlag unten |
| Zonen malen, Grösse/Extra wählen | im Bild | im Gear nicht (E-153 V4), an der Kampagne | unverändert |

## Vorher und nachher

Laptop, Gear einer Figur (Small, STR 14) mit Rucksack:

![vorher](../Bilder/inventar-design/vorher-desktop.png)
![nachher](../Bilder/inventar-design/nachher-desktop.png)

Telefon, dieselbe Figur:

![vorher](../Bilder/inventar-design/vorher-telefon.png)
![nachher](../Bilder/inventar-design/nachher-telefon.png)

Die leere Truhe der Gruppe:

![nachher](../Bilder/inventar-design/nachher-gruppe-leer.png)

## Was offen bleibt (Vorschläge)

- **Körper als Silhouette** (Design „On the body“): die Plätze aus
  `slotDraw` um eine Figur legen, wo das Modul eine Lage nennt, sonst
  darunter als Liste. Bräuchte eine Angabe je Platz am Inventarmodul
  (REQ-319, REQ-338) — Entscheid der Leitung.
- **Gürtel und Holster** als eigene Plätze (T-367) und **Kleidung einzeln**
  (T-388) — stehen im Design, sind offen.
- **Hände im Körper** statt darüber, wie im Design — erst mit der
  Silhouette sinnvoll.
