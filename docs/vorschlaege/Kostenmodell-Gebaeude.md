# Kostenmodell für Gebäude: Formel und Balance

Stand 2.12.2026, zu REQ-417 und D117. Auftrag der Leitung: die Kosten
aller Gebäude und Ausbaustufen (Siedlungsbau, Strasse der Gruppe,
Ausbau-Rezepte) über einen Parameter je Kampagne steuern und aus einer
Formel rechnen, und prüfen, ob sie zum Spiel passen.

Die Grundwerte der Leitung (ihr Siedlungsbau) und die Rechnung für die
laufende Runde stehen als GM-Artikel auf dev, nicht hier: das Repo ist
öffentlich. Diese Seite hält die Formel, die Zielgrössen und den
Vergleich mit den Regelwerken fest.

## Die Formel

Ein Parameter: **Geldniveau** = erwartetes Gold der Gruppe je Woche
(`Campaign.weeklyIncome`). Bezugsniveau ist 500 gp je Woche; der Faktor
ist Geldniveau ÷ 500.

| Grösse | Rechnung | Grund |
|---|---|---|
| Preis | Grundpreis × Faktor, gerundet | ein Hebel für alles |
| Folgestufe ohne Grundpreis | ½ × Grundpreis der Stufe 1 | Regel des Siedlungsbaus: Ausbau zur Hälfte |
| Lohn und Abgaben | max(20 % des Grundpreises, 200 gp) × Faktor, höchstens der Preis | Mindestkosten jedes Baus im Siedlungsbau |
| Material | Preis − Lohn (bei grossen Bauten 80 %) | „Material ≈ 80 %“ der Strasse |
| Bautage | Grundwert, sonst √Grundpreis ÷ 8 | passt auf die Werte der Leitung (500 → 3, 1 000 → 4, 2 500 → 6) |
| Leute am Bau | Grundwert, sonst √Grundpreis ÷ 12 | wie oben (500 → 2, 1 600 → 3) |
| Ertrag, Unterhalt je Woche | Reichtum × 100 gp × Faktor | ein Punkt Reichtum ist 100 gp je Zyklus |
| Wochen Einkommen | Preis ÷ Geldniveau = Grundpreis ÷ 500 | die Grösse, die gleich bleibt |
| Rückfluss | Preis ÷ Ertrag = Grundpreis ÷ (Reichtum × 100) | unabhängig vom Geldniveau |

Zeit und Leute skalieren nicht. Gerechnet wird beim Lesen
(`packages/model/src/economy.ts`), gespeichert wird kein Ergebnis (D8).

## Woran die Balance hängt

Preis und Einkommen gehen mit demselben Faktor. Darum ist **Wochen
Einkommen = Grundpreis ÷ 500** in jeder Runde gleich, und die Balance ist
eine Frage der Grundwerte, nicht des Geldniveaus:

| Vorhaben | Grundpreis | Wochen Einkommen | Einordnung |
|---|---|---|---|
| Kleine Aufwertung (Laterne, Anschlagbrett) | 10–50 | unter 0.1 | nebenbei, ohne zu sparen |
| Ausbau eines Ladens um eine Stufe | 300–750 | 0.6–1.5 | eine Entscheidung je Woche |
| Neues einfaches Gebäude | 500–1 500 | 1–3 | ein Ziel für zwei, drei Sitzungen |
| Grösseres Gebäude (Gasthaus, Kaserne, Bibliothek) | 1 500–3 000 | 3–6 | ein Ziel für einen Abschnitt der Kampagne |
| Grossprojekt (Turm, Akademie) | 10 000–20 000 | 20–40 | Ziel einer ganzen Kampagne |

## Vergleich mit den Regelwerken

Zahlen aus dem Dungeon Master’s Guide (2014) und Waterdeep: Dragon Heist,
**aus dem Gedächtnis notiert — vor dem Festschreiben am Buch prüfen.**

| Quelle | Wert | In Wochen Einkommen |
|---|---|---|
| DMG, Bau: Gildenhaus oder Handelsposten | 5 000 gp, 60 Tage | 10 Wochen bei 500 gp je Woche |
| DMG, Bau: Turm oder Aussenposten | 15 000 gp, 100 Tage | 30 |
| DMG, Bau: Burg, Abtei, Tempel | 50 000 gp, 400 Tage | 100 |
| DMG, Unterhalt: Laden 2 gp, Gasthaus in der Stadt 5 gp, Gildenhaus 5 gp je Tag | 14–35 gp je Woche | 3–7 % des Bezugseinkommens |
| DMG, „Running a Business“ | Gewinn im besten Fall 3W10 × 5 gp je Monat, oft null | unter 10 % des Bezugseinkommens |
| DMG, Lebensstil: bescheiden 1 gp, wohlhabend 4 gp je Tag und Figur | 28–112 gp je Woche für vier Figuren | 6–22 % |
| Dragon Heist, die Taverne instand setzen | rund 1 000 gp Reparatur und 250 gp Gilden | für eine Gruppe der Stufe 2 mehrere Monate |
| Dragon Heist, Betrieb der Taverne | rund 60 gp je Zehntag | deckt sich mit „Running a Business“ |
| Dragon Heist, Einkommen bis Stufe 5 | wenig: Belohnungen von einigen Dutzend bis wenigen hundert gp je Kapitel | 20–100 gp je Woche |

**Was daraus folgt:**

1. **Bauzeit.** Der Siedlungsbau baut viel schneller als der DMG (Tage
   statt Monate). Das ist gewollt: ein Wochenzyklus soll etwas zeigen.
   Darum skaliert die Zeit nicht mit dem Geldniveau.
2. **Preise.** Am Bezugsniveau sind die Gebäude des Siedlungsbaus rund
   ein Drittel so teuer wie vergleichbare im DMG. Zusammen mit der
   kürzeren Bauzeit ist das stimmig: ein Nebenspiel, kein Lebenswerk.
3. **Ertrag.** Ein Punkt Reichtum zu 100 gp je Woche ist gegenüber dem
   DMG sehr viel. Ein Gebäude mit +5 Reichtum und 1 600 gp Grundpreis
   spielt sich in gut drei Wochen ein, der DMG kennt praktisch keinen
   Gewinn. Solange Wohnhäuser Reichtum kosten (−2 bis −5 je Haus), gleicht
   eine Siedlung das aus; eine Strasse ohne Wohnhäuser nicht.
4. **Ausreisser nach Rückfluss** (Grundpreis ÷ Ertrag): als Ziel taugen 8
   bis 20 Wochen. Gebäude mit hohem Reichtum und kleinem Preis liegen
   weit darunter (ein Marktplatz unter einer Woche, eine Mine bei gut
   einer Woche). Sie brauchen entweder ihre Nachteile im Spiel (Moral,
   Voraussetzungen, Vorkommen) oder einen höheren Grundpreis. Welche das
   sind, zeigt das Hauptbuch je Gebäude; die Liste für den Siedlungsbau
   der Leitung steht im GM-Artikel auf dev.

## Geldniveau wählen

| Runde | Einkommen je Woche | Faktor | 1 000 gp Grundpreis kostet |
|---|---|---|---|
| Stufe 1–2, Stadtabenteuer ohne Beute | 25 gp | 0.05 | 50 gp |
| Stufe 3–4, Dragon Heist mit laufender Taverne | 50–100 gp | 0.1–0.2 | 100–200 gp |
| Stufe 5–7, klassische Schatzverteilung | 250 gp | 0.5 | 500 gp |
| Stufe 8–10, oder eine Siedlung mit Steuern | 500 gp | 1 | 1 000 gp |
| Stufe 11+ | 2 000 gp | 4 | 4 000 gp |

Die Leitung zählt, was die Gruppe in einer Woche erwarten darf:
Belohnungen und Beute, geteilt durch die Wochen im Spiel, dazu Betrieb und
Lohn. Steigt das Einkommen deutlich, wird das Geldniveau angehoben — dann
bleibt ein Ausbau gleich schwer.

## Offen

- **Grundwerte nachtragen:** die Stufen auf dev tragen heute nur den
  Goldpreis. Leute, Tage und Siedlungswerte kommen nach dem Merge dazu,
  zusammen mit den generischen Namen (Handwerk 4).
- **Ertrag der Strasse:** ob der Reichtum der Läden der Gruppe Gold
  bringt oder dem Besitzer der Strasse, entscheidet die Leitung; heute
  zeigt ihn nur das Hauptbuch.
- **Material in Stück:** die `needs`-Kanten nennen Mengen, die Formel
  einen Materialwert. Beide abzugleichen braucht Preise an den
  Materialien; noch nicht gebaut.
- **Zykluswürfe, Händler, Feste:** als Tabellen (`Table`) und Zustände wie
  bei der Tavernenwoche; noch nicht gebaut.
