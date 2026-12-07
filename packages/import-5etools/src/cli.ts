/**
 * Der Importer von der Kommandozeile.
 *
 *   node dist/cli.js <5etools-src/data> [--out datei.json] [--bericht bericht.md]
 *                    [--srd] [--sources PHB,MM] [--types Place] [--only-2014] [--sample [verzeichnis]]
 *                    [--images plan.json] [--spell-lists plan.json]
 *
 * `--types Place` gibt nur Artikel dieser Arten (und die Ebenen) aus — zum
 * Nachtragen einer neuen Art mit `only-new` (T-175, `auswahl.ts`).
 *
 * `--only-2014` nimmt nur den Grundstand, wie vor T-087: ohne 2024, UA,
 * Fahrzeuge, Decks, Bastionen und Waffenmeisterschaften.
 *
 * `--images plan.json` schreibt den Bildplan (T-144, `bilder.ts`): welches
 * Bild aus `5etools-img` an welchen Artikel gehört. Hochgeladen und
 * verknüpft wird mit `scripts/bilder-5etools.mjs`.
 *
 * `--spell-lists plan.json` schreibt die Zauberlisten je Klasse (T-212,
 * `arten/zauberlisten.ts`) — auf einen Server, der die Klassen schon hat,
 * bringt sie `scripts/zauberlisten-5etools.mjs` als Massenänderung.
 *
 * Ohne `--out` schreibt er nur den Bericht. `--sample` schreibt einen
 * kleinen Ausschnitt als `<verzeichnis>/<id>.json` — Vorgabe ist der
 * Prüfbestand `prototype/test/dbdump/entities` (M14). Das Register dazu
 * schreibt `pnpm --filter @nw/registry emit-seed`.
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nurArten } from './auswahl.js';
import { berichtMarkdown } from './bericht.js';
import { planZahlen } from './bilder.js';
import { ausschnitt, lauf, PROBE, Prueffehler } from './lauf.js';
import { lies } from './lesen.js';

const HIER = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const wert = (flag: string): string | undefined => {
  const i = args.indexOf(flag);
  if (i < 0) return undefined;
  const v = args[i + 1];
  return v && !v.startsWith('--') ? v : '';
};
const pfad = args[0] && !args[0].startsWith('--') ? args[0] : undefined;
if (!pfad) {
  console.error('node dist/cli.js <5etools-src/data> [--out datei.json] [--bericht bericht.md] [--srd] [--sources PHB,MM] [--types Place] [--only-2014] [--sample [verzeichnis]] [--images plan.json] [--spell-lists plan.json]');
  process.exit(2);
}

/** Der Commit des Datenstands, wenn es ein Checkout ist. */
function stand(daten: string): string | undefined {
  try {
    const commit = execFileSync('git', ['-C', daten, 'log', '-1', '--format=%h %cs'], { encoding: 'utf8' }).trim();
    return commit ? `5etools-src ${commit}` : undefined;
  } catch {
    return undefined;
  }
}

const daten = resolve(pfad);
console.log(`Lese ${daten} …`);
const datenstand = lies(daten);
const quellen = wert('--sources');
const arten = wert('--types');
try {
  const gelaufen = lauf(datenstand, {
    nurSrd: args.includes('--srd'),
    nurGrundstand: args.includes('--only-2014'),
    quellen: quellen ? quellen.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
  });
  const { bericht } = gelaufen;
  const datei = arten ? nurArten(gelaufen.datei, arten.split(',').map((s) => s.trim()).filter(Boolean)) : gelaufen.datei;
  console.log(`${gelaufen.datei.entities.length} Artikel, alle geprüft${arten ? `; ausgegeben ${datei.entities.length} (${arten} und Ebenen)` : ''}.`);
  /* Ein Abenteuer allein findet die Kreaturen des Bestiariums nicht (Rückmeldung 3.12.). */
  if (bericht.begegnungAusserhalb.size) {
    const quellen_ = [...bericht.begegnungAusserhalb.entries()].sort((a, b) => b[1] - a[1]);
    console.error(
      `Achtung: ${bericht.begegnungenFehlen} Begegnungen fehlen, weil ihre Kreaturen aus Quellen ausserhalb von --sources kommen: ${quellen_.slice(0, 12).map(([q, n]) => `${q} ${n}`).join(', ')}. Diese Quellen mit in --sources nehmen.`,
    );
  }

  const out = wert('--out');
  if (out) {
    mkdirSync(dirname(resolve(out)), { recursive: true });
    writeFileSync(resolve(out), JSON.stringify(datei));
    console.log(`Ausfuhrdatei: ${resolve(out)}`);
  }
  const berichtPfad = wert('--bericht');
  if (berichtPfad !== undefined) {
    const ziel = resolve(berichtPfad || 'bericht-5etools.md');
    /* Die Pfade gehören dem, der den Lauf macht; im Bericht stehen Platzhalter. */
    const aufruf = ['node packages/import-5etools/dist/cli.js', '<data>', ...args.slice(1).map((a, i, alle) => (i > 0 && ['--out', '--bericht', '--sample', '--images', '--spell-lists'].includes(alle[i - 1]!) && !a.startsWith('--') ? '<datei>' : a))].join(' ');
    writeFileSync(ziel, berichtMarkdown(bericht, { stand: stand(daten), aufruf, artikel: datei.entities.length }));
    console.log(`Bericht: ${ziel}`);
  }
  const bilderPfad = wert('--images');
  if (bilderPfad && gelaufen.bilder) {
    const z = planZahlen(gelaufen.bilder);
    mkdirSync(dirname(resolve(bilderPfad)), { recursive: true });
    writeFileSync(resolve(bilderPfad), JSON.stringify(gelaufen.bilder));
    console.log(`Bildplan: ${z.eintraege} Bilder (${z.dateien} Dateien; ${Object.entries(z.jeKlasse).map(([k, n]) => `${k} ${n}`).join(', ')}), ${z.verknuepft} verknüpft → ${resolve(bilderPfad)}`);
  }
  const listenPfad = wert('--spell-lists');
  if (listenPfad && gelaufen.zauberlisten) {
    const p = gelaufen.zauberlisten;
    mkdirSync(dirname(resolve(listenPfad)), { recursive: true });
    writeFileSync(resolve(listenPfad), JSON.stringify(p));
    const kanten = p.listen.reduce((n, l) => n + l.zauber.length, 0);
    console.log(`Zauberlisten: ${p.listen.length} Klassen und Unterklassen, ${kanten} Kanten → ${resolve(listenPfad)}`);
  }
  const sample = wert('--sample');
  if (sample !== undefined) {
    const ziel = resolve(sample || join(HIER, '..', '..', '..', 'prototype', 'test', 'dbdump', 'entities'));
    const teil = ausschnitt(datei.entities, PROBE);
    mkdirSync(ziel, { recursive: true });
    for (const e of teil) writeFileSync(join(ziel, `${e.id}.json`), `${JSON.stringify(e, null, 1)}\n`);
    console.log(`Ausschnitt: ${teil.length} Artikel nach ${ziel}`);
    if (teil.fehlt.length) {
      console.error(`Im Ausschnitt nicht gefunden: ${teil.fehlt.join(', ')}`);
      process.exitCode = 1;
    }
  }
} catch (x) {
  if (x instanceof Prueffehler) {
    console.error(x.message);
    process.exit(1);
  }
  throw x;
}
