/**
 * **Das Handwerks-Dashboard** (REQ-401, vorgeschlagen; F-047): die Rechnungen hinter der
 * Seite „Crafting" — rein, ohne Bestand und ohne Rechte. Der Server
 * siebt vorher und gibt hier nur, was der Betrachter sehen darf.
 *
 * - `materialBalance`: je Material, das ein Rezept nennt, was Gruppe und
 *   Figuren haben, wer es hat und wie viele Rezepte es brauchen; dazu je
 *   Rezept, was fehlt. Gezählt nach Grundartikel (T-150) — das tut der
 *   Aufrufer, bevor er den Bestand übergibt.
 * - `recipeMatches`: die Rezeptsuche (Text, Beruf, Material, Ergebnis,
 *   Seltenheit, Quelle) als eine Frage, für Seite und Test.
 * - `workshopTrades`: welche Werkstatt der Allee (REQ-400, Gebäude mit
 *   Stufe und Bonus) zu welchem Beruf passt — nach Wort, nicht nach
 *   Kante: ein Gebäude „Smithy" mit „workshop metal +2" nennt keinen
 *   Beruf, und eine Kante dafür hiesse, jede Allee nachzupflegen.
 *
 * Gerechnet wird beim Lesen, gespeichert nichts (D8).
 */

/** Ein Bestandteil eines Rezepts, wie die Übersicht ihn braucht. */
export interface BoardNeed {
  item: string;
  name: string;
  qty: number;
  /** Wird beim Fertigen verbraucht; ein Werkzeug (`consumed: false`) nicht. */
  consumed?: boolean;
}

/** Ein Rezept, wie die Übersicht es braucht. */
export interface BoardRecipe {
  id: string;
  name: string;
  needs: BoardNeed[];
}

/** Ein Haufen eines Materials in einem Inventar — wem es gehört, wie viel. */
export interface BoardHolding {
  item: string;
  /** Der Träger (Figur oder Gruppe), zu dessen Inventar man springt. */
  owner: { id: string; name: string };
  qty: number;
  /** Das Inventar, in dem es liegt — der Absprung der Übersicht. */
  inventory?: string;
}

/** Je Material: Bestand, Träger, Bedarf. */
export interface MaterialRow {
  item: string;
  name: string;
  /** Alles freie Material zusammen, in Gruppe und bei den Figuren. */
  stock: number;
  /** Je Träger, absteigend nach Menge; `inventory` ist das erste, in dem es liegt. */
  holders: { id: string; name: string; qty: number; inventory?: string }[];
  /** Wie viele Rezepte es nennen. */
  recipes: number;
  /** Die grösste Menge, die ein einzelnes Rezept davon verlangt. */
  most: number;
  /** Alle Mengen zusammen, wenn jedes Rezept einmal gefertigt würde. */
  total: number;
  /** Reicht nicht einmal für das Rezept, das am meisten verlangt. */
  short: boolean;
}

/** Ein Rezept, für das der gemeinsame Bestand nicht reicht. */
export interface MissingRow {
  recipe: { id: string; name: string };
  lacks: { item: string; name: string; need: number; have: number }[];
}

/**
 * **Bestand gegen Bedarf.** Jedes Rezept wird für sich gegen den ganzen
 * Bestand gerechnet (einmal fertigen) — wer zwei gleichzeitig plant, sieht
 * es in der Spalte „all recipes". Ein Rezept ohne Bestandteile fehlt nie.
 */
export function materialBalance(
  recipes: readonly BoardRecipe[],
  holdings: readonly BoardHolding[],
): { rows: MaterialRow[]; missing: MissingRow[] } {
  const bestand = new Map<string, { qty: number; holders: Map<string, MaterialRow['holders'][number]> }>();
  for (const h of holdings) {
    const qty = Number.isFinite(h.qty) && h.qty > 0 ? h.qty : 0;
    if (!qty) continue;
    const x = bestand.get(h.item) ?? { qty: 0, holders: new Map() };
    x.qty += qty;
    const t = x.holders.get(h.owner.id) ?? { id: h.owner.id, name: h.owner.name, qty: 0, ...(h.inventory ? { inventory: h.inventory } : {}) };
    t.qty += qty;
    x.holders.set(h.owner.id, t);
    bestand.set(h.item, x);
  }
  const zeilen = new Map<string, MaterialRow>();
  const missing: MissingRow[] = [];
  for (const r of recipes) {
    /* Zweimal dasselbe Material in einem Rezept zählt zusammen. */
    const jeRezept = new Map<string, { name: string; qty: number }>();
    for (const n of r.needs) {
      const q = Number.isFinite(n.qty) && n.qty > 0 ? n.qty : 1;
      const x = jeRezept.get(n.item) ?? { name: n.name, qty: 0 };
      x.qty += q;
      jeRezept.set(n.item, x);
    }
    const lacks: MissingRow['lacks'] = [];
    for (const [item, n] of jeRezept) {
      const have = bestand.get(item)?.qty ?? 0;
      const z = zeilen.get(item) ?? {
        item,
        name: n.name,
        stock: have,
        holders: [...(bestand.get(item)?.holders.values() ?? [])].sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name)),
        recipes: 0,
        most: 0,
        total: 0,
        short: false,
      };
      z.recipes += 1;
      z.most = Math.max(z.most, n.qty);
      z.total += n.qty;
      z.short = z.stock < z.most;
      zeilen.set(item, z);
      if (have < n.qty) lacks.push({ item, name: n.name, need: n.qty, have });
    }
    if (lacks.length) missing.push({ recipe: { id: r.id, name: r.name }, lacks });
  }
  const rows = [...zeilen.values()].sort((a, b) => Number(b.short) - Number(a.short) || a.name.localeCompare(b.name));
  missing.sort((a, b) => a.lacks.length - b.lacks.length || a.recipe.name.localeCompare(b.recipe.name));
  return { rows, missing };
}

/** Eine Zeile der Rezeptsuche — das, wonach gesucht wird. */
export interface SearchableRecipe {
  name: string;
  trade?: string;
  tradeId?: string;
  /** Alle Berufe des Rezepts (`tradesOfRecipe`): der genannte und die mit seinem Werkzeug. */
  tradeIds?: string[];
  yields?: { id: string; name: string; rarity?: string } | null;
  needs: { item: string; name: string }[];
  source?: string;
  /** Ist der Betrachterin bekannt (nur, wo es gefragt wird). */
  known?: boolean;
}

/** Die Fragen der Rezeptsuche; leer heisst „egal". */
export interface RecipeQuery {
  text?: string;
  /** Beruf nach Id oder Name. */
  trade?: string;
  /** Ein Material nach Id. */
  material?: string;
  /** Teil des Namens des Ergebnisses. */
  result?: string;
  rarity?: string;
  source?: string;
}

const klein = (s: string | undefined | null) => (s ?? '').trim().toLowerCase();

/** Passt das Rezept zu allen gestellten Fragen? */
export function recipeMatches(r: SearchableRecipe, q: RecipeQuery): boolean {
  const text = klein(q.text);
  if (text) {
    const heu = [r.name, r.trade, r.yields?.name, ...r.needs.map((n) => n.name)].map(klein);
    if (!text.split(/\s+/).every((wort) => heu.some((h) => h.includes(wort)))) return false;
  }
  if (q.trade && r.tradeId !== q.trade && !(r.tradeIds ?? []).includes(q.trade) && klein(r.trade) !== klein(q.trade)) return false;
  if (q.material && !r.needs.some((n) => n.item === q.material)) return false;
  if (klein(q.result) && !klein(r.yields?.name).includes(klein(q.result))) return false;
  if (q.rarity && klein(r.yields?.rarity) !== klein(q.rarity)) return false;
  if (q.source && klein(r.source) !== klein(q.source)) return false;
  return true;
}

/** Ein Material in der Übersicht der Materialien (Handwerk 2). */
export interface CatalogMaterial {
  item: string;
  name: string;
  rarity?: string;
  /** Die Materialart (`Material.materialType`), wo sie dasteht. */
  kind?: string;
  /** Die Rezepte, die es brauchen (Ids). */
  recipes: string[];
  /** Die Berufe dieser Rezepte (Ids). */
  trades: string[];
}

/** Die Fragen der Materialübersicht; leer heisst „egal". */
export interface MaterialQuery {
  text?: string;
  rarity?: string;
  trade?: string;
  kind?: string;
  /** `used`: nur, was ein Rezept braucht; `unused`: nur, was keines braucht. */
  use?: '' | 'used' | 'unused';
}

/** Passt das Material zu allen gestellten Fragen? */
export function materialMatches(m: CatalogMaterial, q: MaterialQuery): boolean {
  const text = klein(q.text);
  if (text && !text.split(/\s+/).every((w) => klein(m.name).includes(w) || klein(m.kind).includes(w))) return false;
  if (q.rarity && klein(m.rarity) !== klein(q.rarity)) return false;
  if (q.trade && !m.trades.includes(q.trade)) return false;
  if (q.kind && klein(m.kind) !== klein(q.kind)) return false;
  if (q.use === 'used' && !m.recipes.length) return false;
  if (q.use === 'unused' && m.recipes.length) return false;
  return true;
}

/** Ein Gebäude der Allee mit Bonus, wie die Übersicht es zeigt. */
export interface WorkshopInput {
  id: string;
  name: string;
  business?: string;
  bonus?: string;
}

/** Ein Beruf mit den Wörtern, an denen man ihn erkennt. */
export interface TradeWords {
  id: string;
  name: string;
  tools: readonly string[];
}

/**
 * **Welche Berufe eine Werkstatt meint:** steht der Name des Berufs, eines
 * seiner Werkzeuge oder dessen erstes Wort („Smith" aus „Smith's Tools")
 * in Name, Betrieb oder Bonus des Gebäudes, gehört sie dazu. Ein Wort
 * unter vier Buchstaben zählt nicht — „Kit" stünde sonst überall.
 */
export function workshopTrades(w: WorkshopInput, trades: readonly TradeWords[]): string[] {
  const heu = klein([w.name, w.business, w.bonus].filter(Boolean).join(' '));
  if (!heu) return [];
  const woerter = (t: TradeWords) => {
    const raus = new Set<string>([klein(t.name)]);
    for (const tool of t.tools) {
      raus.add(klein(tool));
      const erstes = klein(tool).split(/[\s']/)[0] ?? '';
      if (erstes) raus.add(erstes);
    }
    const stamm = klein(t.name).replace(/(ing|ery|ry|y)$/, '');
    if (stamm) raus.add(stamm);
    return [...raus].filter((x) => x.length >= 4);
  };
  return trades.filter((t) => woerter(t).some((x) => heu.includes(x))).map((t) => t.id);
}
