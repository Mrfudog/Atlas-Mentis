# Rückfragen Sichtbarkeit (Lauf 1.12.2026)

Übergabe an die Zentrale: Rückfragen nach `80 KI/Abläufe/rückfragen-beantworten.md` im Vault mindlab, für den Chat-Ordner `20 Arbeit/Chats/01WFvR4JXEtE/`. Der Vault war diesem Lauf nicht schreibbar. **Ohne Kampagneninhalt** (das Repo ist öffentlich); die vollständige Fassung mit Namen liegt beim Lauf. Diese Datei wird nicht gemergt.

Projekt: AM - Atlas Mentis (SV-4: ANW - Aus Nebel wacht) · Karten: T-481, ANW-014 · Sitzung: https://claude.ai/code/session_01WFvR4JXEtEaHb9ByaygoMY · Status aller: offen

### SV-1: Sollen Statblocks standardmässig nur für die Leitung sichtbar sein, obwohl ein verborgener Statblock auch sein Token auf der Karte verbirgt?

**Grundlage.** Wunsch der Leitung (1.12.): Statblocks per Vorgabe nur für die Leitung, ausser bei Spielerfiguren. Gebaut ist die Vorgabe je Art (`InterfaceDef.defaultAudience`) mit Ausnahme für den Statblock einer Spielerfigur und ihres Gefolges (PR #501, Migration 179). Eingeschaltet brachen Abläufe für Spielende: Ein Token ist ein Statblock auf der Karte, und ein verborgener Artikel verbirgt sein Token (E2E `live-abgleich`, `token-groesse`, `gefolge`, `statblock-wuerfe`).

**Optionen**

- a) einschalten wie gebaut: Monster auf Kampfkarten sehen Spielende erst nach Freigabe
- b) einschalten und Tokens auf freigegebenen Karten immer zeigen (eigener PR: Token-Sichtbarkeit vom Artikel lösen)
- c) nicht einschalten; Statblocks je Buch über die Freigabestufe der Ebene (Loaded/Released) oder eine Regel Ebene › Statblock

**Empfehlung:** c), weil es heute schon geht, sich unter Visibility umstellen lässt und Kampfkarten, Grössen, Würfe und Gefolgsbögen nicht bricht.

**So habe ich es gemacht:** Mechanik und Ausnahme gebaut, die Vorgabe `gm` am Statblock nicht eingeschaltet; Einschalten ist ein Wert (`default_audience = 'gm'`).

**Links:** ANW-N007 (Sichtbarkeitskonzept), Rückfrage SB-1, PR #501

### SV-2: Sollen Szenen über eine Regel der Kampagne (umstellbar) oder als Vorgabe im Register für alle Kampagnen nur für die Leitung sein?

**Grundlage.** Konzept ANW-N007 und Empfehlung SB-3 a: Szenen bleiben bei der Leitung, erlebt wird über die Session. Als Registervorgabe brachen sechs Abläufe, die für Spielende gebaut sind (E2E `sitzung-ablauf`, `sitzung-blick`, `sitzung-sammlung`, `geschichte-enthaelt`, `klappleiste`, `ansicht-schicht`).

**Optionen**

- a) Regel `type:Scene` → gm an der Kampagne (so gesetzt, unter Visibility umstellbar)
- b) Vorgabe `gm` im Register für alle Kampagnen; Sitzungsablauf, Szenen-Kacheln und Abschnitte der Leseansicht verschwinden für Spielende überall
- c) Szenen offen lassen, vorbereitete einzeln auf gm

**Empfehlung:** a), weil SB-3 noch offen ist, die Regel nur diese Kampagne betrifft und sich ohne Code zurücknehmen lässt.

**So habe ich es gemacht:** Auf dev an der Kampagne die Regel `type:Scene` → gm gesetzt; im Register keine Vorgabe für Szenen.

**Links:** ANW-N007, Rückfrage SB-3, PR #501

### SV-3: Soll auf dev bei allen Artikeln der Kampagnenebene das alte, ausdrückliche „public“ entfernt werden, damit sie den Regeln der Kampagne folgen?

**Grundlage.** Bis 1.12. schrieb das Anlegen jedem neuen Artikel `audience: public` aus der Feldvorgabe; ein so markierter Artikel schlägt jede Regel und Vorgabe (Ursache von Befund B11). Seit PR #501 sagt ein neuer Artikel nichts; der Bestand trägt das public weiter.

**Optionen**

- a) ja, für die ganze Kampagnenebene (Massenänderung mit Rückgängig)
- b) nur je Gruppe, wo eine Regel greifen soll (Visibility › Follow the group)
- c) nein, so lassen

**Empfehlung:** b), weil ein ausdrückliches public bei manchen Artikeln gewollt sein kann und je Gruppe sichtbar ist, was sich ändert.

**So habe ich es gemacht:** Nichts am Bestand geändert.

**Links:** ANW-N007, PR #501

### SV-4: Sollen Angaben aus der Hintergrundgeschichte zweier Spielerfiguren, die im Konzept nur eine Figur bzw. die Leitung kennt, in den Figurenbeschreibungen für die anderen Spielenden ein Geheimnis sein?

**Grundlage.** Zwei Spielerfiguren nennen in ihrer offenen Beschreibung je eine Angabe, die im Konzept ANW-N007 nur der eigenen Figur bzw. der Leitung bekannt ist (Namen im Bericht des Laufs, nicht hier: das Repo ist öffentlich).

**Optionen**

- a) ja, in ein Geheimnis der Figur verschieben (nur die Figur und die Leitung sehen es)
- b) nein, es ist Hintergrund, den die Spielenden am Tisch erzählt haben
- c) die Spielenden selbst entscheiden lassen

**Empfehlung:** c), weil es ihre Figuren sind (D74) und SB-5 a sagt, dass die Figur selbst entscheidet, was sie teilt.

**So habe ich es gemacht:** Stehen gelassen; der zugehörige Artikel ist nur für die eine Figur freigegeben.

**Links:** ANW-N007, Rückfrage SB-5

### SV-5: Soll die Vorgabe der Sichtbarkeit je Art im Register (Registry › Type) bearbeitbar werden?

**Grundlage.** Wunsch der Leitung (1.12.): je Typ den Default der Sichtbarkeit definieren. PR #501 bringt das Feld `defaultAudience` am Typ; die Oberfläche des Registers kennt es noch nicht.

**Optionen**

- a) ja, als Feld an der Typseite (eigener PR)
- b) nein, Änderungen nur über Migration und Seed

**Empfehlung:** a), weil die Vorgaben je Typ sonst nur per Code änderbar sind.

**So habe ich es gemacht:** Im Seed gesetzt: Hazard gm; Statblock nur die Ausnahme (SV-1).

**Links:** REQ-405, PR #501

### SV-6: Soll die zeitabhängige Prüfung „gleichzeitig gegen dieselbe Revision“ im Durchstich als eigene Aufgabe untersucht werden?

**Grundlage.** CI von PR #501, Zwischenstand 6cc0a3f0: Job postgres rot, weil `body.revision === pc.revision + 1` nicht erfüllt war (409 mit Revision 1). Lokal dreimal grün, auf dem letzten Stand und nach dem Merge grün.

**Optionen**

- a) ja, Karte im Bereich Qualität: Ursache finden (409 meldet die alte Revision, bevor das andere Schreiben bestätigt ist)
- b) nein, beobachten

**Empfehlung:** a), weil die Prüfung ohne Bezug zur Änderung fehlschlug und rote Checks sonst Vertrauen kosten.

**So habe ich es gemacht:** Nichts am Durchstich geändert; keine Prüfung abgeschaltet.

**Links:** apps/server/scripts/durchstich.mjs, PR #501
