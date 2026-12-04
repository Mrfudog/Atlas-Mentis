/**
 * **Die Gruppe im Handwerk** (REQ-419, F-047): was Play › Crafting über
 * den Berufen zeigt — je Figur, woraus ihre gelernten Rezepte bestehen,
 * und darunter die Tabellen für Looting, Gathering und Harvesting.
 *
 * - `materialSubkind`: die Unterart eines Materials aus seinem Namen —
 *   „Rare Arcane Essence" ist eine Essenz, und zwar eine arkane. Ein Feld
 *   dafür gibt es nicht: das Regelwerk nennt die Unterart im Namen, und ein
 *   Feld hiesse, jedes Material nachzupflegen (D8: gerechnet beim Lesen).
 * - `resourceMix`: die Verteilung der Bestandteile über eine Menge Rezepte,
 *   als Anteil je Materialart und darin je Unterart.
 * - `craftTableSection`: in welchen Abschnitt eine Crafting-Tabelle gehört.
 *
 * Rein, ohne Bestand und ohne Rechte — der Server siebt vorher.
 */

/** Die Wörter der Seltenheit, die vor einem Materialnamen stehen dürfen. */
const SELTENHEIT = ['very rare', 'legendary', 'uncommon', 'common', 'rare', 'artifact', 'trivial', 'mundane'];

/** Die Art „Gegenstand" — was ein Rezept verlangt und kein eigentliches Material ist. */
export const ITEMS_CATEGORY = 'items';

/**
 * **Die Unterart eines Materials** aus seinem Namen: Seltenheit vorn und
 * die Materialart hinten fallen weg, was bleibt, ist die Unterart, klein
 * geschrieben. „Common Arcane Essence" (essence) → „arcane"; „Ink" (ink)
 * → „" (keine). Ein Zusatz nach „from"/„of" gehört zur Herkunft, nicht zur
 * Unterart: „Legendary Divine Essence from a Good-aligned Source" → „divine".
 */
export function materialSubkind(name: string, kind?: string | null): string {
  let t = ` ${name.toLowerCase().replace(/\s+/g, ' ').trim()} `;
  t = t.replace(/\s(from|of|harvested)\s.*$/, ' ');
  for (const w of SELTENHEIT) t = t.replace(new RegExp(`^ ${w}(?= )`), '');
  const k = (kind ?? '').toLowerCase().trim();
  if (k) {
    /* Die Art hinten, auch in der Mehrzahl: „Parts", „Scraps". */
    const stamm = k.replace(/s$/, '');
    t = t.replace(new RegExp(` ${escape(stamm)}s?(?= $)`), '');
  }
  return t.trim();
}

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Ein Bestandteil, schon eingeordnet: Materialart, Unterart, Menge. */
export interface MixNeed {
  category: string;
  sub?: string;
  qty: number;
}

/** Ein Anteil: Menge und Prozent (gerundet, ganze Zahl). */
export interface MixShare {
  name: string;
  qty: number;
  /** Anteil in Prozent, 0–100, gerundet. */
  share: number;
}

/** Je Materialart ihr Anteil, darin je Unterart. */
export interface MixCategory extends MixShare {
  subs: MixShare[];
}

/** Die Verteilung über eine Menge Rezepte. */
export interface ResourceMix {
  /** Alle Mengen zusammen. */
  total: number;
  /** Wie viele Rezepte gezählt wurden. */
  recipes: number;
  /** Absteigend nach Menge, bei gleicher Menge nach Name. */
  categories: MixCategory[];
}

const prozent = (teil: number, ganz: number) => (ganz > 0 ? Math.round((100 * teil) / ganz) : 0);
const ordnen = <T extends MixShare>(a: T, b: T) => b.qty - a.qty || a.name.localeCompare(b.name);

/**
 * **Die Verteilung der Bestandteile** über die Rezepte: je Rezept seine
 * Bestandteile mit Menge (fehlt sie oder ist sie unsinnig, zählt 1), je
 * Materialart summiert, darin je Unterart. Prozent vom Ganzen — auch die
 * Unterarten: „Essenzen 20 % (arkan 10 %, göttlich 10 %)". Ein Bestandteil
 * ohne Unterart zählt zur Art, aber in keiner Unterart.
 */
export function resourceMix(recipes: readonly (readonly MixNeed[])[]): ResourceMix {
  const arten = new Map<string, { qty: number; subs: Map<string, number> }>();
  let total = 0;
  for (const needs of recipes) {
    for (const n of needs) {
      const q = Number.isFinite(n.qty) && n.qty > 0 ? n.qty : 1;
      const name = n.category.trim() || ITEMS_CATEGORY;
      const a = arten.get(name) ?? { qty: 0, subs: new Map<string, number>() };
      a.qty += q;
      const sub = n.sub?.trim();
      if (sub) a.subs.set(sub, (a.subs.get(sub) ?? 0) + q);
      arten.set(name, a);
      total += q;
    }
  }
  const categories = [...arten].map(([name, a]) => ({
    name,
    qty: a.qty,
    share: prozent(a.qty, total),
    subs: [...a.subs].map(([s, q]) => ({ name: s, qty: q, share: prozent(q, total) })).sort(ordnen),
  }));
  return { total, recipes: recipes.length, categories: categories.sort(ordnen) };
}

/** Die drei Abschnitte der Tabellen, in dieser Reihenfolge, und der Rest. */
export const CRAFT_TABLE_SECTIONS = ['looting', 'gathering', 'harvesting', 'other'] as const;
export type CraftTableSection = (typeof CRAFT_TABLE_SECTIONS)[number];

/** Der Wert von `Table.kind`, der eine Tabelle zur Crafting-Tabelle macht. */
export const CRAFTING_TABLE_KIND = 'crafting';

/** Die Marke, die eine Tabelle ins Handwerk holt, auch ohne `kind: crafting`. */
export const CRAFTING_TAG = 'crafting';

const WORTE: [CraftTableSection, RegExp][] = [
  ['looting', /\b(loot|looting|treasure|hoard)/i],
  ['gathering', /\b(gather|gathering|forag|biome)/i],
  ['harvesting', /\b(harvest|harvesting|remnant|salvag)/i],
];

/**
 * **In welchen Abschnitt eine Crafting-Tabelle gehört:** zuerst ihre
 * Marke (`looting`, `gathering`, `harvesting` — gesagt schlägt geraten),
 * sonst ihr Name, sonst „other".
 */
export function craftTableSection(name: string, tags: readonly string[] = []): CraftTableSection {
  const marken = tags.map((t) => t.toLowerCase().trim());
  for (const s of CRAFT_TABLE_SECTIONS) if (s !== 'other' && marken.includes(s)) return s;
  for (const [s, re] of WORTE) if (re.test(name)) return s;
  return 'other';
}

/** Ist das eine Crafting-Tabelle? `Table.kind === 'crafting'` oder die Marke `crafting`. */
export function isCraftingTable(kind: unknown, tags: readonly string[] = []): boolean {
  return kind === CRAFTING_TABLE_KIND || tags.some((t) => t.toLowerCase().trim() === CRAFTING_TAG);
}

/** Eine Zeile, wie der Editor sie speichert: Zellen, die erste ist die Spanne. */
export interface EditableTableRow {
  cells: string[];
}

/**
 * **Zeilen aufräumen, bevor sie gespeichert werden:** jede Zeile so viele
 * Zellen wie Spalten (fehlende leer, überzählige weg), Zeilen ganz ohne
 * Inhalt fallen weg. Ohne Spalten bleibt eine Zelle je Zeile.
 */
export function tidyTableRows(columns: readonly string[], rows: readonly EditableTableRow[]): EditableTableRow[] {
  const breite = Math.max(1, columns.length);
  return rows
    .map((r) => ({ cells: Array.from({ length: breite }, (_, i) => String(r.cells?.[i] ?? '').trim()) }))
    .filter((r) => r.cells.some((c) => c !== ''));
}
