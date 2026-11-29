# Konflikte der offenen PRs, 29.11.2026

Auftrag der Leitung (Basil, 29.11.): „Die AM PRs haben alle noch Konflikte, lass diese lösen.“ Werkstatt-Sitzung <https://claude.ai/code/session_01WFvR4N3JUHunSbuijjS1X2>.

Vorgehen je PR:
- Zweig geholt, `origin/preprod` hereingemerged (kein Rebase, kein force push).
- Lokal wie in der CI geprüft: Typecheck, Lint, `pnpm test`, Builds von Server und Web; bei Migrationen dazu Durchstich und Register-Abgleich gegen eine eigene Postgres 16.
- Jede Entscheidung bei einem Konflikt steht als Kommentar am PR.

Geschlossen, gemerged oder auf dev/prod geändert habe ich nichts.

## Übersicht

| PR | Konflikte | Wie gelöst | Tests lokal | CI | Vorschlag |
|---|---|---|---|---|---|
| [#419](https://github.com/Mrfudog/Atlas-Mentis/pull/419) T-443 Übungen einmal | `statblock.ts`, `whats-new.json` | **nicht gelöst.** `preprod` hat T-443 schon: Sammelfrage aus T-398, Regressionstest `da8b5450`, `e2e/schaden-ohne-listen.spec.ts` liegt dort. Übrig bliebe nur `Bestand.nachschlagen`, und damit schlagen 5 Tests von `statblock-abrufe.test.ts` fehl. Zweig unverändert. | – | – | **schliessen?** ganz überholt |
| [#438](https://github.com/Mrfudog/Atlas-Mentis/pull/438) T-449 Kampagnen-Revision | `whats-new.json` | Eintrag oben, Datum 29.11. Geprüft: Keine neue Route auf `preprod` schreibt die Kampagne ohne Revision. | Typecheck, Lint, 3286/3286, Builds grün; Durchstich lokal grün | check, e2e, postgres grün (postgres erst im zweiten Lauf, siehe unten) | **mergen** |
| [#450](https://github.com/Mrfudog/Atlas-Mentis/pull/450) T-151 Sitzung auf einen Blick | 10 Dateien: erzeugte Übersichten, REQ-282, `handbook.json`, `whats-new.json`, `Datenmodell.md`, `Artikeltypen.md` | Erzeugtes von `preprod` genommen und neu erzeugt. REQ-282 und Handbuch behalten beide Seiten. **Migration 166 → 171**, weil 166–170 vergeben sind. T-454 und T-455 als erledigt nachgetragen; das Zusammenlegen der zwei Sammlungen ist T-464 und gehört nicht hierher. | Typecheck, Lint, 3279/3279, Builds grün; Durchstich und Register-Abgleich (frisch und ab 060 bis 171) grün | check, e2e, postgres grün | **mergen** |
| [#386](https://github.com/Mrfudog/Atlas-Mentis/pull/386) T-394 Ein Formmodul | `regelsysteme.ts`, `fieldgroups.ts`, `regelsysteme.test.ts`, `Decision Log.md` | **nicht gelöst.** Das ist ein Widerspruch in der Sache: T-132/E-100 (29.10., nach dem Entscheid vom 26.10.) behält *Default shapes* als Erweiterung von Grid **und Slots** (`extendsMechanic`, Migration 166). Der PR entfernt sie. Dazu sind Migration 151 und D96 vergeben. Zweig unverändert. | – | – | **Basil entscheidet:** a) schliessen, E-100 genügt; b) nach E-100 neu aufsetzen (Migration 172, D101) |
| [#354](https://github.com/Mrfudog/Atlas-Mentis/pull/354) Spieltisch als drei Boards | 19 Dateien | **nicht gelöst.** Der mitgezogene Code von #352/#355/#356 ist inhaltlich schon auf `preprod`, die Commits fehlen dort nur wegen der umgeschriebenen Geschichte. REQ-362 bis 364 sind anders vergeben (T-386: „Basil vergibt die Story-Nummern“). | – | – | **schliessen?** Oder nach neuer Nummernvergabe als reiner Doku-Zweig neu |
| [#357](https://github.com/Mrfudog/Atlas-Mentis/pull/357) Konzepte vom 22.10. | 43 Dateien, davon 17 Stories add/add | **nicht gelöst.** Enthält #354. REQ-365 bis 378 sind anders belegt. E-136 bis E-144 sind weitergeführt (D91–D95, E-141 → E-190, Abgleich 28.10.). Die drei Instanzmuster stehen in CLAUDE.md und Datenmodell. | – | – | **schliessen?** Das Konzeptdokument ggf. als reine Doku neu |

## Beobachtungen

- **Wackelnde Prüfung im Durchstich** (#438, Job postgres). Gemeint ist `durchstich.mjs:226`, „gleichzeitig gegen dieselbe Revision: eines schreibt, eines bekommt 409“, eine Prüfung von `preprod` aus REQ-192. Sie erwartet in der 409-Antwort `revision === pc.revision + 1`. Die Antwort trug aber die alte Revision.
  - Vermutete Ursache: `konflikt()` in `apps/server/src/app.ts` liest den Stand über `roh()` aus dem Index, und der kann beim gleichzeitigen Schreiben noch alt sein.
  - Lokal ist die Prüfung zweimal grün gelaufen, im CI beim neu angestossenen Job ebenfalls; T-449 ändert diesen Pfad nicht.
  - Vorschlag: eine eigene Karte, `konflikt()` aus dem Repository statt aus dem Index lesen lassen.
- **`preprod` wurde umgeschrieben.** Ältere Zweige (#354, #357) tragen Commits, deren Inhalt auf `preprod` steht, die Commits selbst aber nicht. Ein Merge erzeugt dort Scheinkonflikte. Wer einen solchen Zweig wiederbelebt, setzt ihn besser frisch von `preprod` auf.
- **Doppelt vergebene Nummern** sind der häufigste Grund für Konflikte: Migrationen (151, 166), D-Nummern (D96), REQ-362 ff. und E-136 ff. Vor dem Anlegen auf `origin/preprod` nachzusehen, nicht im eigenen Zweig, hätte drei der sechs Fälle vermieden.
