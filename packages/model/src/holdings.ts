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
import { effectsOf, type Effect } from './effects.js';
import { settlementOf, stageEconomy, type EconomyRules, type SettlementTotals, type StageBase, type StageEconomy } from './economy.js';

export const OWNED_BY_RELATION = 'ownedBy';
export const CONTROLS_RELATION = 'controls';
export const SHOPKEEPER_RELATION = 'shopkeeper';
export const TAVERN_CARD = 'Tavern';
/** Wer in einem Gebäude arbeitet (Kreatur → Ort, `role`/`level` an der Kante; Play › Alley). */
export const WORKS_AT_RELATION = 'worksAt';

/** Eine Angestellte, wie die Zeile sie zeigt: Rolle und Stufe stehen an der Kante `worksAt`. */
export interface StaffMember {
  id: string;
  name: string;
  /** Die Funktion — frei, vorgeschlagen werden cook, server, entertainer, sommelier, butcher, guard. */
  role?: string;
  /** Die Stufe, 0 bis 5; fehlt sie, zählt sie 1. */
  level: number;
  /** Eine Figur, die diese Woche in der Taverne arbeitet (Downtime): kein Lohn. */
  pc?: true;
}

/** Die Downtime-Aktivitäten einer Woche (REQ-406 Nachtrag, D112); drei davon arbeiten in der Taverne. */
export const DOWNTIME_ACTIVITIES = ['cook', 'serve', 'entertain', 'craft', 'build', 'suppliers', 'rumours', 'reputation', 'training', 'other'] as const;
export type DowntimeActivity = (typeof DOWNTIME_ACTIVITIES)[number];

/** Was eine Figur diese Woche tut (`PlayerCharacter.downtime`). */
export interface DowntimeEntry {
  id: string;
  name: string;
  activity?: DowntimeActivity | string;
  note?: string;
}

/** Ein Zustand der Taverne für diese Woche (`Tavern.conditions` → `Condition`) mit seinen Wirkungen. */
export interface TavernCondition {
  id: string;
  name: string;
  effects: Effect[];
}

/** Die Ziele, die ein Zustand an der Taverne kennt (`tavern.<feld>`); `tavern.income` ist Prozent der Einnahmen. */
export const TAVERN_EFFECT_TARGETS: Record<string, string> = {
  'tavern.cook': 'recipe level',
  'tavern.kitchen': 'kitchen bonus',
  'tavern.drinks': 'drinks',
  'tavern.appeal': 'appeal',
  'tavern.reputation': 'reputation',
  'tavern.contentment': 'contentment',
  'tavern.entertainment': 'entertainment',
  'tavern.evenings': 'evenings open',
  'tavern.supplies': 'supplies (%)',
  'tavern.wage': 'wage per level',
  'tavern.license': 'licences',
  'tavern.income': 'income (%)',
};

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
  current?: { id: string; name: string; yield?: string; base?: StageBase; economy?: StageEconomy };
  /** Der nächste Ausbau — mit Kosten, Voraussetzungen und Ressourcen. */
  next?: BuildingStage & { ready: boolean; stocked?: boolean };
  /** Ein leerer Bauplatz: hier wird gewählt. */
  open: boolean;
  options: { id: string; name: string }[];
  owners: HoldingOwner[];
  /** Wer hier arbeitet (`worksAt`), sortiert nach Stufe, dann Name. */
  staff?: StaffMember[];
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
  /** Offene Abende je Woche, 0 bis 7 (Vorgabe 7). */
  evenings?: number;
  /** Vorräte in Prozent der Einnahmen (Vorgabe 20). */
  supplies?: number;
  /** Lohn je Stufe einer Angestellten und Abend, in Gold (Vorgabe 0.1 — ein Silber). */
  wage?: number;
  /** Lizenzen je Woche in Gold (Vorgabe 1). */
  license?: number;
}

/** Die Bilanz einer Woche (Play › Alley): Einnahmen − Vorräte − Löhne − Lizenzen. */
export interface TavernWeek {
  evenings: number;
  /** Erfolg × offene Abende. */
  income: number;
  supplies: number;
  wages: number;
  license: number;
  /** Was in die Kasse geht — darf negativ sein. */
  balance: number;
  /** Die Einnahmen in Prozent durch Zustände (100 ohne). */
  incomePct?: number;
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
  /** Die Rezeptstufe, mit der gerechnet wurde, und woher: von Hand oder der beste Koch (`worksAt`). */
  cook?: number;
  cookFrom?: 'hand' | 'staff';
  /** Die Bilanz der Woche mit Löhnen, Vorräten und Lizenzen (Play › Alley). */
  balance?: TavernWeek;
  /** Die Eingaben, wie sie an der Taverne stehen — die Werte, die Play › Alley zeigt. */
  inputs?: TavernInputs;
  /** Was Musikanten und Erzähler zur Unterhaltung beitragen (+1, ab Stufe 3 +2 je Person). */
  staffEntertainment?: number;
  /** Die Zustände dieser Woche, die gerechnet wurden. */
  conditions?: TavernCondition[];
  /** Wer diese Woche was tut (Downtime der Figuren der Gruppe). */
  downtime?: DowntimeEntry[];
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

/** Ob eine Rolle kocht — das Wort ist Kampagneninhalt, erkannt werden die üblichen (Play › Alley). */
export function cooks(role: string | undefined): boolean {
  return !!role && /^(cook|chef|koch|köchin)/i.test(role.trim());
}

/** Eine Zahl in Grenzen, sonst die Vorgabe. */
function zwischen(v: unknown, lo: number, hi: number, vorgabe: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : vorgabe;
}

/**
 * **Die Angestellten eines Gebäudes** (Play › Alley): jede Kreatur mit
 * `worksAt` auf das Gebäude, Rolle und Stufe von der Kante. `creatures`
 * sind die, die der Betrachter sieht — der Aufrufer hat schon gesiebt.
 * Sortiert nach Stufe absteigend, dann nach Name.
 */
export function staffOf(buildingId: string, creatures: readonly Entity[], name: (e: Entity) => string): StaffMember[] {
  const raus: StaffMember[] = [];
  for (const c of creatures) {
    for (const r of c.relations ?? []) {
      if (r.type !== WORKS_AT_RELATION || r.to !== buildingId) continue;
      const p = (r.props ?? {}) as { role?: unknown; level?: unknown };
      const role = typeof p.role === 'string' && p.role.trim() ? p.role.trim() : undefined;
      raus.push({ id: c.id, name: name(c), ...(role ? { role } : {}), level: zwischen(p.level, 0, 5, 1) });
    }
  }
  return raus.sort((a, b) => b.level - a.level || a.name.localeCompare(b.name));
}

/** Ob eine Rolle unterhält (Musikant, Erzähler, Barde …) — die üblichen Wörter, englisch und deutsch. */
export function entertains(role: string | undefined): boolean {
  return !!role && /^(musician|bard|storyteller|story-teller|entertainer|performer|singer|minstrel|musikant|geschichtenerz|barde|sänger|unterhalter)/i.test(role.trim());
}

/** Ob eine Rolle bedient. */
export function serves(role: string | undefined): boolean {
  return !!role && /^(server|waiter|waitress|barkeep|bartender|bedienung|kellner|schankmaid|wirt)/i.test(role.trim());
}

/**
 * **Die Zustände einer Taverne** (`Tavern.conditions`, D112): die Ids der
 * `Condition`-Artikel, die diese Woche gelten — wie `Vitals.conditions`
 * an einer Kreatur.
 */
export function tavernConditionIds(e: Entity | undefined): string[] {
  const roh = (e?.components?.[TAVERN_CARD] as { conditions?: unknown } | undefined)?.conditions;
  return Array.isArray(roh) ? roh.filter((x): x is string => typeof x === 'string' && !!x) : [];
}

/** Ein Zustand als Zeile für die Rechnung: nur seine Wirkungen auf `tavern.*`. */
export function tavernCondition(c: Entity, name: (e: Entity) => string): TavernCondition {
  return { id: c.id, name: name(c), effects: effectsOf(c).filter((x) => typeof x.target === 'string' && x.target.startsWith('tavern.')) };
}

/** Eine Wirkung auf einen Wert: `add` zählt dazu, `set` setzt, `limit` deckelt. */
function wirke(wert: number, e: Effect): number {
  const v = Number(e.value);
  if (!Number.isFinite(v)) return wert;
  if (e.op === 'add') return wert + v;
  if (e.op === 'set') return v;
  if (e.op === 'limit') return Math.min(wert, v);
  return wert;
}

const EINGABEN = ['cook', 'kitchen', 'drinks', 'appeal', 'reputation', 'contentment', 'evenings', 'supplies', 'wage', 'license'] as const;
const VORGABE: Record<(typeof EINGABEN)[number], number> = { cook: 0, kitchen: 1, drinks: 0, appeal: 0, reputation: 0, contentment: 0, evenings: 7, supplies: 20, wage: 0.1, license: 1 };

/**
 * **Die Zustände wirken auf die Eingaben** (D112): je Wirkung auf
 * `tavern.<feld>` der Wert des Feldes (mit Vorgabe), in der Reihenfolge der
 * Zustände; dazu, was nicht in ein Feld geht — `tavern.income` (Prozent der
 * Einnahmen, 100 ohne) und `tavern.entertainment` (zur Unterhaltung).
 */
export function applyTavernConditions(
  inputs: TavernInputs,
  conditions: readonly TavernCondition[],
): { inputs: TavernInputs; incomePct: number; entertainment: number } {
  const raus: TavernInputs = { ...inputs };
  let incomePct = 100;
  let entertainment = 0;
  for (const c of conditions) {
    for (const e of c.effects) {
      const feld = e.target.slice('tavern.'.length);
      if (feld === 'income') {
        const v = Number(e.value);
        if (Number.isFinite(v)) incomePct = e.op === 'set' ? v : e.op === 'limit' ? Math.min(incomePct, v) : incomePct + v;
      } else if (feld === 'entertainment') entertainment = wirke(entertainment, e);
      else if ((EINGABEN as readonly string[]).includes(feld)) {
        const k = feld as (typeof EINGABEN)[number];
        const da = typeof raus[k] === 'number' && Number.isFinite(raus[k]) ? (raus[k] as number) : VORGABE[k];
        raus[k] = wirke(da, e);
      }
    }
  }
  return { inputs: raus, incomePct: Math.max(0, incomePct), entertainment };
}

/**
 * **Wer diese Woche in der Taverne arbeitet** (Downtime, Tavernenwoche):
 * eine Figur, die kocht, bedient oder unterhält, zählt eine Stufe besser
 * als die beste Angestellte in dieser Funktion, mindestens Stufe 1,
 * höchstens 5 — und bekommt keinen Lohn.
 */
export function downtimeStaff(downtime: readonly DowntimeEntry[], staff: readonly StaffMember[]): StaffMember[] {
  const best = (f: (r: string | undefined) => boolean) => staff.filter((s) => !s.pc && f(s.role)).reduce((m, s) => Math.max(m, s.level), 0);
  const rolle: Record<string, [string, (r: string | undefined) => boolean]> = { cook: ['cook', cooks], serve: ['server', serves], entertain: ['entertainer', entertains] };
  const raus: StaffMember[] = [];
  for (const d of downtime) {
    const r = d.activity ? rolle[d.activity] : undefined;
    if (!r) continue;
    raus.push({ id: d.id, name: d.name, role: r[0], level: Math.min(5, Math.max(1, best(r[1]) + 1)), pc: true });
  }
  return raus;
}

/**
 * **Die Taverne mit ihren Leuten und Zuständen** (Play › Alley; D111,
 * D112): erst wirken die Zustände dieser Woche auf die Eingaben; die
 * Rezeptstufe ist die des besten Kochs am Abend — von Hand gesetzt oder
 * die höchste Stufe der Angestellten und Figuren, die kochen; Musikanten
 * und Erzähler geben der Unterhaltung +1, ab Stufe 3 +2. Dazu die Bilanz
 * der Woche (`tavernWeek`), Einnahmen nach Prozent der Zustände.
 */
export function tavernWithStaff(
  inputs: TavernInputs,
  streetAlley: number | null | undefined,
  staff: readonly StaffMember[],
  extra: { conditions?: readonly TavernCondition[]; downtime?: readonly DowntimeEntry[] } = {},
): TavernAccount {
  const conditions = extra.conditions ?? [];
  const wirkt = applyTavernConditions(inputs, conditions);
  const leute = [...staff, ...downtimeStaff(extra.downtime ?? [], staff)];
  const hand = zwischen(wirkt.inputs.cook, 0, 5, 0);
  const koch = leute.filter((s) => cooks(s.role)).reduce((m, s) => Math.max(m, s.level), 0);
  const cook = Math.max(hand, koch);
  const cookFrom: 'hand' | 'staff' = koch > hand ? 'staff' : 'hand';
  const buehne = leute.filter((s) => entertains(s.role)).reduce((a, s) => a + (s.level >= 3 ? 2 : 1), 0);
  const zufrieden = zahl(wirkt.inputs.contentment, 0) + buehne + wirkt.entertainment;
  const konto = tavernAccount({ ...wirkt.inputs, cook, contentment: zufrieden }, streetAlley);
  return {
    ...konto,
    cook,
    cookFrom,
    ...(buehne ? { staffEntertainment: buehne } : {}),
    balance: tavernWeek(wirkt.inputs, konto, leute, wirkt.incomePct),
    inputs: { ...inputs },
    ...(conditions.length ? { conditions: conditions.map((c) => ({ ...c, effects: [...c.effects] })) } : {}),
    ...(extra.downtime?.length ? { downtime: extra.downtime.map((d) => ({ ...d })) } : {}),
  };
}

/**
 * **Die Bilanz einer Woche** (Play › Alley, nach der Tavernenwoche):
 * Einnahmen = Erfolg × offene Abende; Vorräte = Prozent der Einnahmen;
 * Löhne = Summe der Stufen × Lohn je Stufe × Abende; Lizenzen je Woche.
 * Die Zahlen stehen an der Taverne, die Vorgaben (7 Abende, 20 %, ein
 * Silber, 1 Gold) gelten, solange dort nichts steht.
 */
export function tavernWeek(inputs: TavernInputs, account: Pick<TavernAccount, 'success'>, staff: readonly StaffMember[], incomePct = 100): TavernWeek {
  const evenings = Math.round(zwischen(inputs.evenings, 0, 7, 7));
  const income = (account.success * evenings * Math.max(0, incomePct)) / 100;
  const supplies = (income * zwischen(inputs.supplies, 0, 100, 20)) / 100;
  /* Figuren, die in der Woche mitarbeiten, bekommen keinen Lohn. */
  const wages = staff.filter((s) => !s.pc).reduce((a, s) => a + s.level, 0) * zwischen(inputs.wage, 0, 1000, 0.1) * evenings;
  const license = zwischen(inputs.license, 0, 1_000_000, 1);
  return {
    evenings,
    income: rund(income),
    supplies: rund(supplies),
    wages: rund(wages),
    license: rund(license),
    balance: rund(income - supplies - wages - license),
    ...(incomePct !== 100 ? { incomePct: rund(incomePct) } : {}),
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
  staff: ReadonlyMap<string, StaffMember[]> = new Map(),
  /** Je Taverne die Zustände dieser Woche und die Downtime der Gruppe (D112). */
  tavernExtras: ReadonlyMap<string, { conditions?: readonly TavernCondition[]; downtime?: readonly DowntimeEntry[] }> = new Map(),
  /** Das Geldniveau der Kampagne (REQ-413): damit bekommt jede Stufe mit Grundwerten ihren Preis. */
  economy?: EconomyRules,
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
    const leute = staff.get(e.id) ?? [];
    if (!info && !owners.length && !taverne && !leute.length) continue;
    const next = info?.next ? { ...info.next, requires: info.next.requires.map((r) => ({ ...r })) } : undefined;
    /* Preis, Bau und Ertrag aus Grundwert × Geldniveau (REQ-413); die erste Stufe gibt Folgestufen ohne Grundpreis die Hälfte. */
    const erste = info?.stages.find((x) => x.level === 1)?.base;
    const rechne = (st: BuildingStage | undefined): StageEconomy | undefined =>
      economy && st ? (stageEconomy(st.base ?? {}, economy, st.level, erste) ?? undefined) : undefined;
    const nextEco = rechne(next);
    if (next && nextEco) next.economy = nextEco;
    const curEco = rechne(info?.current);
    const row: BuildingRow = {
      id: e.id,
      name: name(e),
      stage: info?.stage ?? 0,
      ...(info?.business?.name ? { business: info.business.name } : {}),
      ...(info?.current?.bonus ? { bonus: info.current.bonus } : {}),
      ...(info?.current
        ? {
            current: {
              id: info.current.rule,
              name: info.current.name,
              ...(info.current.yield ? { yield: info.current.yield } : {}),
              ...(info.current.base ? { base: info.current.base } : {}),
              ...(curEco ? { economy: curEco } : {}),
            },
          }
        : {}),
      ...(next ? { next: { ...next, ready: requirementsMet(next, reached) } } : {}),
      open: !!info?.open,
      options: (info?.options ?? []).map((o) => ({ id: o.rule, name: o.name })),
      owners,
      ...(leute.length ? { staff: leute } : {}),
    };
    rows.push(row);
  }
  const alley = alleyOf(infos);
  for (const row of rows) {
    const e = infos.find((x) => x.id === row.id)!;
    const t = tavernInputs(e.e);
    if (t) row.tavern = tavernWithStaff(t, alleyOf(infos, row.id), row.staff ?? [], tavernExtras.get(row.id) ?? {});
  }
  rows.sort((a, b) => {
    const ea = infos.find((x) => x.id === a.id)!.e;
    const eb = infos.find((x) => x.id === b.id)!.e;
    return rang(ea) - rang(eb) || a.name.localeCompare(b.name);
  });
  return { rows, alley };
}

// ------------------------------------------------------------ Hauptbuch der Besitzerin

/** Eine Zeile im Hauptbuch (REQ-413): was ein Gebäude heute bringt und was sein nächster Ausbau kostet. */
export interface LedgerRow {
  id: string;
  name: string;
  stage: number;
  /** Gold je Woche heute, mit Vorzeichen (Ertrag − Unterhalt der erreichten Stufe). */
  perWeek: number;
  /** Der nächste Ausbau, gerechnet. */
  next?: { name: string; level: number } & StageEconomy;
}

/** Das Hauptbuch einer Strasse: die Summe der Siedlungswerte und je Gebäude eine Zeile. */
export interface Ledger {
  weeklyIncome: number | null;
  factor: number;
  totals: SettlementTotals;
  rows: LedgerRow[];
}

/**
 * **Das Hauptbuch** (REQ-413): die Strasse, wie ihre Besitzerin sie liest —
 * Siedlungswerte der erreichten Stufen, Gold je Woche, und je Gebäude,
 * was der nächste Ausbau kostet, wie lange er dauert und wann er sich
 * trägt. Gerechnet aus den Zeilen der Besitzübersicht; wer es bekommt
 * (nur die Leitung), entscheidet der Server.
 */
export function ledgerOf(rows: readonly BuildingRow[], economy: EconomyRules): Ledger {
  const zeilen: LedgerRow[] = rows.map((r) => {
    const e = r.current?.economy;
    const n = r.next;
    return {
      id: r.id,
      name: r.name,
      stage: r.stage,
      perWeek: Math.round(((e?.yield ?? 0) - (e?.upkeep ?? 0)) * 100) / 100,
      ...(n?.economy ? { next: { name: n.name, level: n.level, ...n.economy } } : {}),
    };
  });
  return {
    weeklyIncome: economy.weeklyIncome,
    factor: economy.factor,
    totals: settlementOf(rows.map((r) => r.current?.base), rows.map((r) => r.next?.economy?.price), economy),
    rows: zeilen,
  };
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
