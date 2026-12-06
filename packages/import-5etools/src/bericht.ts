/**
 * **Der Bericht eines Laufs** als Markdown: je Art, wie viele Einträge
 * gelesen und wie viele Artikel daraus wurden, was ausgeschlossen wurde,
 * welche 5e.tools-Schlüssel kein Feld trägt, und welche Verweise ins Leere
 * gehen. Ein stiller Verlust sähe später aus wie ein leeres Feld
 * (CLAUDE.md) — hier steht er mit Zähler.
 */

import type { Bericht } from './werkbank.js';

const zahl = (n: number) => n.toLocaleString('de-CH');

function sortiert<K>(m: Map<K, number>): [K, number][] {
  return [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
}

function kurz(m: Map<string, number>, max = 12): string {
  const s = sortiert(m);
  const teil = s.slice(0, max).map(([k, n]) => `\`${k}\` ${zahl(n)}`).join(', ');
  return s.length > max ? `${teil}, … (${s.length - max} weitere)` : teil;
}

export interface BerichtKopf {
  /** Stand des Datenbestands (Commit oder Datum). */
  stand?: string;
  /** Wie der Lauf aufgerufen wurde. */
  aufruf?: string;
  artikel: number;
}

export function berichtMarkdown(b: Bericht, kopf: BerichtKopf): string {
  const z: string[] = [];
  z.push('# 5e.tools-Übernahme — Bericht');
  z.push('');
  z.push('Erzeugt von `packages/import-5etools` (Paket P5, [5etools-Arbeitsplan.md](5etools-Arbeitsplan.md)). **Nicht von Hand ändern** — ein neuer Lauf schreibt die Datei neu.');
  z.push('');
  if (kopf.stand) z.push(`- Datenstand: ${kopf.stand}`);
  if (kopf.aufruf) z.push(`- Aufruf: \`${kopf.aufruf}\``);
  z.push(`- **${zahl(kopf.artikel)} Artikel**, alle durch \`validateEntity\` mit \`knownTypes\``);
  z.push(`- Gleichlautende Merkmale der Statblöcke (Arbeitsplan §2.5): ${zahl(b.geteilt.merkmale)} Aktionen und Merkmale stehen an mehr als einem Statblock; ${zahl(b.geteilt.verwendungen)} Doppel wurden dadurch nicht angelegt`);
  const summe = (m: Map<string, number>) => [...m.values()].reduce((s, n) => s + n, 0);
  const jeArt = (m: Map<string, number>) => [...m.entries()].sort((a, c) => c[1] - a[1]).map(([t, n]) => `${zahl(n)} ${t}`).join(', ');
  if (b.vereint.size) z.push(`- Gleiche Merkmale an verschiedenen Trägern (\`doppel.ts\`): ${zahl(summe(b.vereint))} Artikel mit einem gleichen vereint (${jeArt(b.vereint)})`);
  if (b.fassungen.size) z.push(`- Fassungen aus mehreren Büchern (\`doppel.ts\`): ${zahl(summe(b.fassungen))} Artikel sind Variante der geltenden Fassung und tragen ihr Buch im Namen (${jeArt(b.fassungen)})`);
  if (b.herkunft) z.push(`- Monstermerkmale mit Herkunft (\`doppel.ts\`): ${zahl(b.herkunft)} zeigen mit \`variantOf\` auf das Volksmerkmal ihres Volks`);
  const an = b.angriffe;
  if (an.artikel) {
    const oft = [...an.jeName.entries()].sort((a, c) => c[1] - a[1]).slice(0, 8).map(([n, k]) => `${n} ${zahl(k)}`).join(', ');
    z.push(`- Angriffe der Statblöcke, einer für alle (D51, \`arten/angriff.ts\`): ${zahl(an.verwendungen)} Verwendungen auf ${zahl(an.artikel)} Angriffe (${oft} …); die Buchzahl steht an der Kante, wo sie nicht aus der Rechnung folgt — Treffer ${zahl(an.buchTreffer)}-mal, Schaden ${zahl(an.buchSchaden)}-mal; ${zahl(an.alsText)} Angriffe anders gebaut und als Text belassen`);
  }
  z.push('');

  z.push('## Artikel je Art (unsere)');
  z.push('');
  z.push('| Art | Artikel |');
  z.push('| --- | ---: |');
  for (const [t, n] of [...b.typen.entries()].sort((a, c) => a[0].localeCompare(c[0]))) z.push(`| \`${t}\` | ${zahl(n)} |`);
  z.push('');

  if (b.ebenen.length) {
    z.push('## Artikel je Ebene');
    z.push('');
    z.push('Jede Quelle ihre Ebene (T-081), nach Regelstand (T-087). *Neu* sind die Artikel, die nicht zum Grundstand gehören — 2024, Unearthed Arcana, Fahrzeuge, Decks, Bastionen, Waffenmeisterschaften; auf einem Server mit dem Grundstand legt `--only-new` sie an. Keine neue Ebene ist aufgeschaltet; in der Gruppe „D&D 5e (2014)" stehen nur die Ebenen des Grundstands.');
    z.push('');
    const jeStand = new Map<string, { ebenen: number; artikel: number; neu: number }>();
    for (const e of b.ebenen) {
      const x = jeStand.get(e.stand || '—') ?? { ebenen: 0, artikel: 0, neu: 0 };
      x.ebenen += 1;
      x.artikel += e.artikel;
      x.neu += e.neu;
      jeStand.set(e.stand || '—', x);
    }
    z.push('| Regelstand | Ebenen | Artikel | davon neu |');
    z.push('| --- | ---: | ---: | ---: |');
    for (const [st, x] of jeStand) z.push(`| ${st} | ${zahl(x.ebenen)} | ${zahl(x.artikel)} | ${zahl(x.neu)} |`);
    z.push('');
    z.push('| Ebene | Kürzel | Art | Regelstand | Artikel | davon neu |');
    z.push('| --- | --- | --- | --- | ---: | ---: |');
    for (const e of b.ebenen) z.push(`| ${e.name.replace(/\|/g, '\\|')} | ${e.kuerzel ? `\`${e.kuerzel}\`` : '—'} | ${e.art} | ${e.stand || '—'} | ${zahl(e.artikel)} | ${e.neu ? zahl(e.neu) : '—'} |`);
    z.push('');
  }

  z.push('## Je 5e.tools-Art');
  z.push('');
  z.push('*Gelesen* ist jeder Eintrag der Liste, *Artikel* die daraus angelegten Hauptartikel (ohne die Aktionen und Merkmale, die ein Statblock oder eine Klasse dazu anlegt). Die Differenz steht unter *ausgeschlossen* und *Notizen*.');
  z.push('');
  z.push('| 5e.tools | gelesen | Artikel | ausgeschlossen | Notizen |');
  z.push('| --- | ---: | ---: | ---: | --- |');
  const arten = [...b.arten.entries()].filter(([, a]) => a.gelesen > 0).sort((a, c) => a[0].localeCompare(c[0]));
  for (const [art, a] of arten) {
    const artikel = [...a.artikel.entries()].map(([t, n]) => `${zahl(n)} ${t}`).join(', ') || '—';
    let weg = 0;
    for (const m of a.ausgeschlossen.values()) for (const n of m.values()) weg += n;
    z.push(`| \`${art}\` | ${zahl(a.gelesen)} | ${artikel} | ${weg ? zahl(weg) : '—'} | ${a.notizen.size ? kurz(a.notizen, 6).replace(/\|/g, '\\|') : '—'} |`);
  }
  z.push('');

  z.push('## Ausgeschlossene Quellen');
  z.push('');
  z.push('Seit T-087 siebt nicht mehr der Regelstand, nur noch die Auswahl des Laufs (`--sources`, `--srd`, `--only-2014`) und was keine Art ist: Kochbücher und Häkelmuster. Je Grund die Quellen mit Anzahl Einträgen, über alle Arten.');
  z.push('');
  const gruende = new Map<string, Map<string, number>>();
  for (const a of b.arten.values()) {
    for (const [g, m] of a.ausgeschlossen) {
      const ziel = gruende.get(g) ?? new Map<string, number>();
      for (const [q, n] of m) ziel.set(q, (ziel.get(q) ?? 0) + n);
      gruende.set(g, ziel);
    }
  }
  for (const [g, m] of [...gruende.entries()].sort()) {
    let summe = 0;
    for (const n of m.values()) summe += n;
    z.push(`- **${g}** (${zahl(summe)}): ${sortiert(m).map(([q, n]) => `${q} ${zahl(n)}`).join(', ')}`);
  }
  if (!gruende.size) z.push('- keine');
  z.push('');
  if (b.fremdeQuellen.size) {
    z.push('Quellen, die in keiner Bücher- oder Abenteuerliste stehen und hereinkamen (nicht nach Datum geprüft):');
    z.push('');
    z.push(`- ${sortiert(b.fremdeQuellen).map(([q, n]) => `${q} ${zahl(n)}`).join(', ')}`);
    z.push('');
  }

  z.push('## Schlüssel, die kein Feld trägt');
  z.push('');
  z.push('Je Art die 5e.tools-Schlüssel, die keine Zuordnung liest, mit der Zahl der Einträge, in denen sie stehen. Bewusst überall weggelassen und hier nicht aufgeführt: Fundstellen (`page`, `otherSources`, `referenceSources`, `reprintedAs`), Lizenzflaggen (in `Source.srd`), Bildflaggen (`hasToken`, `hasFluffImages`, E5) und die vorgerechneten Filterschlüssel (`*Tags`, Abgleich §3).');
  z.push('');
  for (const [art, a] of arten) {
    if (!a.liegen.size) continue;
    z.push(`- **${art}:** ${kurz(a.liegen, 30)}`);
  }
  z.push('');

  z.push('## Verweise ins Leere');
  z.push('');
  z.push('Marken, deren Ziel nicht hereinkam — meist ein Eintrag aus einer ausgeschlossenen Quelle. Sie stehen als Text da. Artikel des Grundstands (ausser Buch- und Abenteuertext) finden nur den Grundstand (T-087): ihr Text bleibt, wie er ohne 2024 war — darum stehen ihre Verweise auf Fahrzeuge und Karten weiter hier.');
  z.push('');
  z.push('| Marke | Verweise | verschiedene Ziele | häufigste |');
  z.push('| --- | ---: | ---: | --- |');
  for (const [tag, m] of [...b.insLeere.entries()].sort((a, c) => a[0].localeCompare(c[0]))) {
    let summe = 0;
    for (const n of m.values()) summe += n;
    z.push(`| \`@${tag}\` | ${zahl(summe)} | ${zahl(m.size)} | ${kurz(m, 5).replace(/\|/g, '\\|')} |`);
  }
  z.push('');

  if (b.begegnungAusserhalb.size) {
    z.push('## Begegnungen mit Kreaturen ausserhalb des Laufs');
    z.push('');
    z.push(`Der Abenteuertext nennt Kreaturen mit Anzahl, deren Quelle nicht in \`--sources\` steht. Ohne ihren Statblock entsteht keine Begegnung: **${zahl(b.begegnungenFehlen)} Begegnungen fehlen ganz**, andere haben weniger Teilnehmer. Die Quellen mit in den Lauf nehmen (mit \`--types Encounter\` nur die Begegnungen).`);
    z.push('');
    z.push(`- ${kurz(b.begegnungAusserhalb, 40)}`);
    z.push('');
  }
  z.push('## Unbekannte Eintragsarten und Marken');
  z.push('');
  if (b.unbekannt.size) z.push(`- ${kurz(b.unbekannt, 40)}`);
  else z.push('- keine');
  z.push('');
  return z.join('\n');
}
