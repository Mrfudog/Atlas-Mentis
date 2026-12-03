/**
 * **Der Buchsatz** (REQ-419): wie ein Stück Buchtext in der Leseansicht
 * gesetzt wird — dieselben Bausteine für ein eingelesenes Regelbuch und
 * für eigene Artikel.
 *
 * Der Importer schreibt die Formatierung eines 5e.tools-Buchs in die
 * Teil-Artikel (T-108): ein Kasten (`inset`, `variant`) wird ein
 * `Paragraph` mit `kind: 'sidebar'`, ein Zitat einer mit `kind: 'quote'`,
 * beide als Markdown-Zitat (`> **Titel**`, `> — Wer`). Hier wird das
 * wieder auseinandergenommen: Titel und Rumpf des Kastens, Rumpf und
 * Herkunft des Zitats. Ohne Framework — Oberfläche, Druck und Prüfungen
 * rechnen gleich.
 *
 * **Was über beide Spalten geht** sagt `spansColumns`: im Buch stehen
 * Kapitelköpfe, breite Tabellen und Karten über die ganze Seite, alles
 * andere läuft in zwei Spalten.
 */

import { parseMarkdown } from './markdown.js';
import type { Entity } from './types.js';

/** Ein Kasten des Buchs: der fette Kopf, wenn er einen hat, und der Rumpf. */
export interface Inset {
  title?: string;
  text: string;
}

/** Ein Zitat: der Rumpf und wer es sagt („— Elminster, *Ed. Notes*"). */
export interface Quote {
  text: string;
  by?: string;
}

const QUOTE_LINE = /^\s{0,3}>\s?/;
const BOLD_HEAD = /^\*\*(.+?)\*\*\s*$/;
const BY_LINE = /^\s*(?:—|--|–)\s*(.+)$/;

/**
 * Das Markdown-Zitat abstreifen, wenn **jede** nicht leere Zeile eines ist
 * — so schreibt der Importer einen Kasten. Steht etwas daneben, bleibt
 * der Text, wie er ist: ein Kasten mit einem Zitat darin ist kein Zitat.
 */
export function unquote(text: string): string {
  const zeilen = text.split('\n');
  const voll = zeilen.filter((z) => z.trim());
  if (!voll.length || !voll.every((z) => QUOTE_LINE.test(z))) return text;
  return zeilen
    .map((z) => z.replace(QUOTE_LINE, ''))
    .join('\n')
    .trim();
}

/**
 * Titel und Rumpf eines Kastens (`Paragraph.kind: 'sidebar'`). Der Titel
 * ist die erste Zeile, wenn sie ganz fett ist (`**Variant: Skill Feats**`)
 * — so steht er im Buch über dem Kasten.
 */
export function insetOf(text: string): Inset {
  const rumpf = unquote(text);
  const [erste, ...rest] = rumpf.split('\n');
  const kopf = erste?.match(BOLD_HEAD);
  if (!kopf) return { text: rumpf };
  return { title: kopf[1]!.trim(), text: rest.join('\n').trim() };
}

/**
 * Rumpf und Herkunft eines Zitats (`Paragraph.kind: 'quote'`): die letzte
 * Zeile, die mit einem Gedankenstrich beginnt, ist die Herkunft.
 */
export function quoteOf(text: string): Quote {
  const rumpf = unquote(text);
  const zeilen = rumpf.split('\n');
  let i = zeilen.length - 1;
  while (i >= 0 && !zeilen[i]!.trim()) i--;
  const by = i > 0 ? zeilen[i]!.match(BY_LINE) : null;
  if (!by) return { text: rumpf };
  return { text: zeilen.slice(0, i).join('\n').trim(), by: by[1]!.trim() };
}

/** Die Buch-Elemente, die ein eingebetteter Artikel im Satz bekommt. */
export type BookElement = 'statblock' | 'spell' | 'item';

/**
 * **Wie ein eingebetteter Artikel im Buch steht** (`Embed`, T-108): ein
 * Statblock als Statblock, ein Zauber als Zauber, ein Gegenstand als
 * Gegenstand — gesetzt wie auf seiner Seite (`book.ts`). Gefragt wird
 * nach den Karten, nicht nach dem Artnamen: ein Untertyp, der sie trägt,
 * steht ebenso da. Alles andere bleibt ein Verweis.
 */
export function bookElementOf(e: Entity | undefined): BookElement | null {
  const c = e?.components ?? {};
  if (c['Statblock']) return 'statblock';
  if (c['Spell']) return 'spell';
  if (c['Item'] || c['Weapon'] || c['Armor']) return 'item';
  return null;
}

/** Ab so vielen Spalten ist eine Tabelle zu breit für eine Buchspalte. */
export const WIDE_TABLE_COLUMNS = 4;

/**
 * **Geht dieser Text über beide Spalten?** Eine Tabelle mit vielen Spalten
 * (`WIDE_TABLE_COLUMNS`) ja — im Regelbuch steht sie über die Seite, in
 * einer Spalte würde sie unlesbar schmal. Fliesstext nie.
 */
export function spansColumns(text: string): boolean {
  return parseMarkdown(text).some((b) => b.kind === 'table' && b.head.length >= WIDE_TABLE_COLUMNS);
}

/**
 * **Bekommt dieser Absatz eine Initiale?** Der erste Fliesstext nach einem
 * Kapitelkopf, wie im Buch — und nur, wenn er mit einem Buchstaben
 * beginnt: vor einer Liste, einer Tabelle oder einem Verweis stünde sie
 * falsch.
 */
export function dropCapFits(text: string): boolean {
  const erster = parseMarkdown(text)[0];
  return erster?.kind === 'paragraph' && /^\p{L}/u.test(erster.text);
}
