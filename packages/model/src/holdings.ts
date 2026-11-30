/**
 * **Die Besitzübersicht** (REQ-400, D104): die Gebäude einer Strasse,
 * eines Distrikts, einer Siedlung — je eine Zeile mit Stufe, Bonus,
 * Besitzer und dem nächsten Ausbau samt Voraussetzungen und Ressourcen.
 * Und der Abend einer Taverne (`tavernAccount`) nach „Akt 3 - Taverne“.
 *
 * Das ist der Rahmen, auf dem drei Regelsysteme stehen sollen:
 * - **Taverne und Allee**: Gebäude sind Orte (`partOf` die Strasse), ihre
 *   Stufen eigene Artikel (`BuildingStage`, `hasStage`), Besitz eine Kante
 *   (`ownedBy`); die Gasse ist die mittlere Stufe der Gebäude.
 * - **Siedlungsbau**: dieselben Gebäude in einer Siedlung oder einem
 *   Distrikt; die Stufen tragen Goldpreis und Material (`needs`) und
 *   verlangen einander (`requires`).
 * - **Strassenschlacht**: Besitzer kann eine Fraktion sein, wer ein Viertel
 *   hält, sagt `controls`; Boni der Stufen sind die Ausrüstung der Truppen.
 *
 * Hier wird nur **gerechnet**, nie gespeichert (D8). Wer was sieht,
 * entscheidet der Server — `get` liefert nur Sichtbares.
 */

import type { Entity } from './types.js';
import { developmentOf, type BuildingStage, type DevelopmentInfo } from './development.js';
import { baseArticle } from './instance.js';
import { insideOf } from './inventory.js';

export const OWNED_BY_RELATION = 'ownedBy';
export const CONTROLS_RELATION = 'controls';
export const SHOPKEEPER_RELATION = 'shopkeeper';
export const TAVERN_CARD = 'Tavern';

/** Ein Besitzer in der Zeile: wer es besitzt, sonst wer den Laden führt. */
export interface HoldingOwner {
  id: string;
  name: string;
  /** `owner` über `ownedBy`, `keeper` über `shopkeeper`, `control` über `controls`. */
  via: 'owner' | 'keeper' | 'control';
  share?: string;
}

/** Eine Zeile der Besitzübersicht. */
export interface BuildingRow {
  id: string;
  name: string;
  stage: number;
  /** Als was es betrieben wird. */
  business?: string;
  /** Was die erreichte Stufe bringt. */
  bonus?: string;
  /** Die erreichte Stufe als Artikel. */
  current?: { id: string; name: string; yield?: string };
  /** Der nächste Ausbau — mit Kosten, Voraussetzungen und Ressourcen. */
  next?: BuildingStage & { ready: boolean; stocked?: boolean };
  /** Ein leerer Bauplatz: hier wird gewählt. */
  open: boolean;
  options: { id: string; name: string }[];
  owners: HoldingOwner[];
  /** Der Abend, wenn das Gebäude eine Taverne ist. */
  tavern?: TavernAccount;
}

/** Die Eingaben einer Taverne (`components.Tavern`). */
export interface TavernInputs {
  cook?: number;
  kitchen?: number;
  drinks?: number;
  appeal?: number;
  reputation?: number;
  contentment?: number;
  alley?: number;
  seats?: number;
}

/** Der Abend einer Taverne, gerechnet. */
export interface TavernAccount {
  /** Gasse: von Hand oder aus der Strasse. */
  alley: number;
  alleyFrom: 'hand' | 'street' | 'none';
  /** Ansehen = Gasse/10 + Aussehen/100 + Reputation/10. */
  standing: number;
  /** Verpflegung = Koch × Küche + Getränke. */
  fare: number;
  /** Unterhaltung = Aussehen/100 + Zufriedenheit. */
  entertainment: number;
  /** Erfolg eines Abends in Gold = Ansehen × Verpflegung + Unterhaltung. */
  success: number;
  /** Eine Woche zu sieben Abenden — nur der Ertrag, ohne Löhne und Vorräte. */
  week: number;
  seats?: number;
}

/** Eine Zahl auf zwei Stellen — gerechnete Werte mit Brüchen von Gold. */
function rund(n: number): number {
  return Math.round(n * 100) / 100;
}

function zahl(v: unknown, vorgabe: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : vorgabe;
}

/** Die Eingaben einer Taverne, wie sie dastehen; `null`, wenn der Artikel keine Taverne trägt. */
export function tavernInputs(e: Entity): TavernInputs | null {
  const k = e.components?.[TAVERN_CARD] as TavernInputs | undefined;
  return k && typeof k === 'object' ? k : null;
}

/**
 * **Der Abend einer Taverne** (REQ-400, nach „Akt 3 - Taverne“):
 * Ansehen = Gasse/10 + Aussehen/100 + Reputation/10,
 * Verpflegung = Koch × Küchenbonus + Getränke,
 * Unterhaltung = Aussehen/100 + Zufriedenheit,
 * Erfolg = Ansehen × Verpflegung + Unterhaltung (Gold je Abend).
 * Fehlt eine Eingabe, zählt sie 0 — der Küchenbonus 1, denn ohne Küche
 * kocht der Koch trotzdem. Die Gasse von Hand schlägt die der Strasse.
 */
export function tavernAccount(inputs: TavernInputs, streetAlley?: number | null): TavernAccount {
  const hand = typeof inputs.alley === 'number' && Number.isFinite(inputs.alley);
  const strasse = typeof streetAlley === 'number' && Number.isFinite(streetAlley);
  const alley = hand ? (inputs.alley as number) : strasse ? (streetAlley as number) : 0;
  const appeal = zahl(inputs.appeal, 0);
  const standing = alley / 10 + appeal / 100 + zahl(inputs.reputation, 0) / 10;
  const fare = zahl(inputs.cook, 0) * zahl(inputs.kitchen, 1) + zahl(inputs.drinks, 0);
  const entertainment = appeal / 100 + zahl(inputs.contentment, 0);
  const success = standing * fare + entertainment;
  const seats = typeof inputs.seats === 'number' && Number.isFinite(inputs.seats) ? inputs.seats : undefined;
  return {
    alley: rund(alley),
    alleyFrom: hand ? 'hand' : strasse ? 'street' : 'none',
    standing: rund(standing),
    fare: rund(fare),
    entertainment: rund(entertainment),
    success: rund(success),
    week: rund(success * 7),
    ...(seats !== undefined ? { seats } : {}),
  };
}

/**
 * **Die Gasse** (TSA-3): die mittlere Stufe der Gebäude, die betrieben
 * werden (Stufe ≥ 1) — ohne die Taverne selbst. Keines: `null`.
 */
export function alleyOf(infos: readonly { id: string; info: DevelopmentInfo | null }[], ausser?: string): number | null {
  const stufen = infos.filter((x) => x.id !== ausser && x.info && x.info.stage >= 1).map((x) => x.info!.stage);
  if (!stufen.length) return null;
  return rund(stufen.reduce((a, b) => a + b, 0) / stufen.length);
}

/**
 * **Welche Stufen in der Strasse erreicht sind** (für `requires`): je
 * Gebäude die Stufen bis zu seiner, und als was es betrieben wird.
 */
export function reachedStages(infos: readonly (DevelopmentInfo | null)[]): Set<string> {
  const raus = new Set<string>();
  for (const i of infos) {
    if (!i) continue;
    for (const s of i.stages) if (s.level <= i.stage) raus.add(s.rule);
    if (i.business && i.stage >= 1) raus.add(i.business.id);
  }
  return raus;
}

/** Ob die Voraussetzungen einer Stufe erreicht sind; setzt `met` an jeder. */
export function requirementsMet(stage: BuildingStage, reached: ReadonlySet<string>): boolean {
  let alle = true;
  for (const r of stage.requires) {
    r.met = reached.has(r.id);
    if (!r.met) alle = false;
  }
  return alle;
}

/** Wem ein Gebäude gehört: `ownedBy`, sonst wer es führt (`shopkeeper`); dazu, wer es hält (`controls`). */
export function ownersOf(
  e: Entity,
  get: (id: string) => Entity | undefined,
  name: (e: Entity) => string,
  controllers: readonly Entity[] = [],
): HoldingOwner[] {
  const raus: HoldingOwner[] = [];
  const dazu = (id: string, via: HoldingOwner['via'], share?: string) => {
    if (raus.some((o) => o.id === id && o.via === via)) return;
    const z = get(id);
    if (!z) return;
    raus.push({ id, name: name(z), via, ...(share ? { share } : {}) });
  };
  for (const r of e.relations ?? []) {
    if (r.type !== OWNED_BY_RELATION) continue;
    const share = (r.props as { share?: unknown } | undefined)?.share;
    dazu(r.to, 'owner', typeof share === 'string' && share.trim() ? share.trim() : undefined);
  }
  if (!raus.length) for (const r of e.relations ?? []) if (r.type === SHOPKEEPER_RELATION) dazu(r.to, 'keeper');
  for (const c of controllers) dazu(c.id, 'control');
  return raus;
}

/**
 * **Die Zeilen der Besitzübersicht** (REQ-400): je Gebäude, das etwas mit
 * Ausbau zu tun hat oder einen Besitzer nennt, eine Zeile — sortiert nach
 * `partOf.rank` der Strasse, dann nach Name. `controllers` nennt je
 * Gebäude die Fraktionen, die es halten (eine Rückfrage, die der Aufrufer
 * schon gestellt hat).
 */
export function buildingRows(
  street: Entity,
  buildings: readonly Entity[],
  get: (id: string) => Entity | undefined,
  name: (e: Entity) => string,
  controllers: ReadonlyMap<string, Entity[]> = new Map(),
): { rows: BuildingRow[]; alley: number | null } {
  const infos = buildings.map((b) => ({ id: b.id, e: b, info: developmentOf(b, get, name) }));
  const reached = reachedStages(infos.map((x) => x.info));
  const rang = (b: Entity): number => {
    const r = (b.relations ?? []).find((x) => x.type === 'partOf' && x.to === street.id);
    const n = Number((r?.props as { rank?: unknown } | undefined)?.rank);
    return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER;
  };
  const rows: BuildingRow[] = [];
  for (const { e, info } of infos) {
    const owners = ownersOf(e, get, name, controllers.get(e.id) ?? []);
    const taverne = tavernInputs(e);
    if (!info && !owners.length && !taverne) continue;
    const next = info?.next ? { ...info.next, requires: info.next.requires.map((r) => ({ ...r })) } : undefined;
    const row: BuildingRow = {
      id: e.id,
      name: name(e),
      stage: info?.stage ?? 0,
      ...(info?.business?.name ? { business: info.business.name } : {}),
      ...(info?.current?.bonus ? { bonus: info.current.bonus } : {}),
      ...(info?.current ? { current: { id: info.current.rule, name: info.current.name, ...(info.current.yield ? { yield: info.current.yield } : {}) } } : {}),
      ...(next ? { next: { ...next, ready: requirementsMet(next, reached) } } : {}),
      open: !!info?.open,
      options: (info?.options ?? []).map((o) => ({ id: o.rule, name: o.name })),
      owners,
    };
    rows.push(row);
  }
  const alley = alleyOf(infos);
  for (const row of rows) {
    const e = infos.find((x) => x.id === row.id)!;
    const t = tavernInputs(e.e);
    if (t) row.tavern = tavernAccount(t, alleyOf(infos, row.id));
  }
  rows.sort((a, b) => {
    const ea = infos.find((x) => x.id === a.id)!.e;
    const eb = infos.find((x) => x.id === b.id)!.e;
    return rang(ea) - rang(eb) || a.name.localeCompare(b.name);
  });
  return { rows, alley };
}

// ------------------------------------------------------------ Vorrat der Gruppe

/** Ein Gegenstand im Inventar der Gruppe, nach Grundartikel gezählt (Nachtrag REQ-400). */
export interface StockEntry {
  /** Der Grundartikel (`baseArticle`) — dieselbe Id wie an `needs`. */
  id: string;
  name: string;
  qty: number;
  /** In welchen Inventaren er liegt — der Absprung führt dorthin. */
  where: { id: string; name: string }[];
}

/**
 * **Die Inventare eines Trägers**: was er trägt (`carries`) und, rekursiv,
 * die Behälter darin — ein Sack in der Truhe der Gruppe zählt mit, wie
 * beim Handwerk (T-127).
 */
export function inventoriesOf(holder: Entity, byId: ReadonlyMap<string, Entity>): string[] {
  const raus = new Set<string>();
  for (const r of holder.relations ?? []) {
    if (r.type !== 'carries') continue;
    raus.add(r.to);
    for (const h of byId.get(r.to)?.relations ?? []) if (h.type === 'holds') for (const i of insideOf(h.to, byId)) raus.add(i);
  }
  return [...raus];
}

/**
 * **Was die Gruppe hat** (Nachtrag REQ-400): je Grundartikel die Menge aus
 * den gegebenen Inventaren, ohne Reserviertes (ein Fertigungsauftrag hält
 * es fest). `get` liefert nur Sichtbares — ein Stück, das der Betrachter
 * nicht sieht, zählt nicht. Sortiert nach Name.
 */
export function stockOf(
  inventories: readonly string[],
  byId: ReadonlyMap<string, Entity>,
  get: (id: string) => Entity | undefined,
  name: (e: Entity) => string,
): StockEntry[] {
  const raus = new Map<string, StockEntry>();
  for (const inv of inventories) {
    const behaelter = get(inv);
    if (!behaelter) continue;
    for (const r of behaelter.relations ?? []) {
      if (r.type !== 'holds' || (r.props as { reservedFor?: unknown } | undefined)?.reservedFor) continue;
      if (!get(r.to)) continue;
      const basis = baseArticle(byId, r.to);
      const artikel = get(basis) ?? get(r.to)!;
      const roh = Number((r.props as { qty?: unknown } | undefined)?.qty ?? 1);
      const qty = Number.isFinite(roh) && roh > 0 ? roh : 1;
      const x = raus.get(basis) ?? { id: basis, name: name(artikel), qty: 0, where: [] };
      x.qty += qty;
      if (!x.where.some((w) => w.id === inv)) x.where.push({ id: inv, name: name(behaelter) });
      raus.set(basis, x);
    }
  }
  return [...raus.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * **Was davon vorhanden ist** (Nachtrag REQ-400): setzt an jeder Ressource
 * der nächsten Stufe `have` (die Menge im Vorrat, 0 wenn keine) und an der
 * Stufe `stocked`, ob alles da ist.
 */
export function withStock(rows: BuildingRow[], stock: readonly StockEntry[]): BuildingRow[] {
  const menge = new Map(stock.map((s) => [s.id, s]));
  for (const row of rows) {
    const n = row.next;
    if (!n) continue;
    n.resources = n.resources.map((r) => {
      const s = menge.get(r.id);
      return { ...r, have: s?.qty ?? 0, ...(s?.where[0] ? { in: s.where[0].id } : {}) };
    });
    n.stocked = n.resources.length > 0 && n.resources.every((r) => (r.have ?? 0) >= r.qty);
  }
  return rows;
}
