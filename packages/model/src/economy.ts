/**
 * **Das Kostenmodell für Gebäude** (REQ-417, D117): ein Parameter je
 * Kampagne, eine Formel für alles, was gebaut wird — Siedlungsbau,
 * Strasse (Allee) und, sobald sie Gold tragen, die Ausbau-Rezepte.
 *
 * **Daten sind Grundwerte, gezeigt wird Formel × Parameter.** Eine
 * Ausbaustufe (`BuildingStage`) hält, was sie *am Bezugsniveau* kostet
 * (`gold`), wie viele Leute wie lange bauen und was sie der Siedlung
 * bringt (Wohnraum, Arbeit, Nahrung, Moral, Reichtum). Die Kampagne sagt,
 * wie viel Gold ihre Gruppe in einer Woche erwarten darf
 * (`Campaign.weeklyIncome`, das Geldniveau). Der Faktor ist
 * `weeklyIncome / REFERENCE_WEEKLY_INCOME`; ohne Angabe 1 — dann gilt jeder
 * Grundwert, wie er dasteht.
 *
 * Gerechnet wird beim Lesen, nie gespeichert (D8). Skaliert wird, was
 * Gold ist (Preis, Material, Lohn, Ertrag, Unterhalt). **Nicht** skaliert
 * wird, was Zeit oder Leute ist: ein Haus steht nicht schneller, weil die
 * Runde ärmer ist.
 */

/**
 * Das Bezugsniveau: so viel Gold je Woche erwartet eine Gruppe, für die
 * die Grundwerte unverändert gelten. Gewählt nach dem Siedlungsbau der
 * Leitung — ein Punkt Reichtum bringt dort 100 gp je Zyklus, eine junge
 * Siedlung fünf Punkte.
 */
export const REFERENCE_WEEKLY_INCOME = 500;
/** Was ein Punkt Reichtum je Zyklus (Woche) in Gold bringt, am Bezugsniveau. */
export const WEALTH_POINT_GP = 100;
/** Welcher Teil eines Preises Material ist; der Rest ist Lohn und Abgaben. */
export const MATERIAL_SHARE = 0.8;
/** Was ein Bau am Bezugsniveau mindestens an Lohn und Abgaben kostet. */
export const MIN_LABOUR_GP = 200;
/** Eine Folgestufe ohne eigenen Grundpreis kostet diesen Teil der ersten Stufe. */
export const NEXT_STAGE_SHARE = 0.5;

/** Die Grundwerte einer Ausbaustufe, wie sie in ihrer Karte stehen. */
export interface StageBase {
  /** Der Grundpreis in gp am Bezugsniveau (`BuildingStage.gold`). */
  gold?: number;
  /** Wie viele Leute während des Baus gebunden sind. */
  workers?: number;
  /** Wie viele Tage der Bau dauert. */
  days?: number;
  /** Schlafplätze, die die Stufe bringt. */
  housing?: number;
  /** Arbeitskraft, die der Betrieb braucht. */
  jobs?: number;
  /** Nahrung je Zyklus, mit Vorzeichen. */
  food?: number;
  /** Moral, mit Vorzeichen. */
  morale?: number;
  /** Reichtum je Zyklus, mit Vorzeichen: positiv ist Ertrag, negativ Unterhalt. */
  wealth?: number;
}

export const STAGE_BASE_FIELDS = ['gold', 'workers', 'days', 'housing', 'jobs', 'food', 'morale', 'wealth'] as const;

/** Das Geldniveau einer Kampagne. */
export interface EconomyRules {
  /** Erwartetes Gold der Gruppe je Woche; `null`, wenn die Kampagne nichts sagt. */
  weeklyIncome: number | null;
  /** Womit jeder Grundwert in Gold malgenommen wird. */
  factor: number;
}

/** Was aus einer Stufe wird, wenn man sie mit dem Geldniveau liest. */
export interface StageEconomy {
  /** Der Preis in gp, gerundet auf eine Zahl, die man am Tisch sagen kann. */
  price?: number;
  /** Davon Material (wer in Material zahlt, bringt diesen Wert). */
  material?: number;
  /** Davon Lohn und Abgaben. */
  labour?: number;
  /** Wie viele Wochen des erwarteten Einkommens der Preis ist. */
  weeks?: number;
  /** Bautage: der Grundwert, sonst aus dem Grundpreis geschätzt. */
  days?: number;
  /** Leute am Bau: der Grundwert, sonst aus dem Grundpreis geschätzt. */
  workers?: number;
  /** `true`, wenn Tage oder Leute geschätzt sind und nicht dastehen. */
  estimated?: true;
  /** Gold je Woche, das die Stufe einbringt. */
  yield?: number;
  /** Gold je Woche, das die Stufe kostet. */
  upkeep?: number;
  /** Nach wie vielen Wochen der Ertrag den Preis eingespielt hat. */
  payback?: number;
}

function zahl(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

/** Die Grundwerte aus einer Karte lesen; was keine Zahl ist, steht nicht da. */
export function stageBaseOf(card: unknown): StageBase {
  const k = (card && typeof card === 'object' ? card : {}) as Record<string, unknown>;
  const raus: StageBase = {};
  for (const f of STAGE_BASE_FIELDS) {
    const n = zahl(k[f]);
    if (n === undefined) continue;
    /* Preis, Leute und Tage sind nie negativ; die Siedlungswerte dürfen es sein. */
    if ((f === 'gold' || f === 'workers' || f === 'days' || f === 'housing' || f === 'jobs') && n < 0) continue;
    raus[f] = n;
  }
  return raus;
}

/** Hat die Stufe überhaupt Grundwerte? */
export function hasStageBase(b: StageBase | undefined): boolean {
  return !!b && STAGE_BASE_FIELDS.some((f) => b[f] !== undefined);
}

/**
 * Das Geldniveau einer Kampagne (`Campaign.weeklyIncome`). Ohne Angabe,
 * mit 0 oder Unsinn gilt der Faktor 1: die Grundwerte, wie sie dastehen.
 */
export function economyRulesOf(campaign: { components?: Record<string, unknown> } | null | undefined): EconomyRules {
  const roh = zahl((campaign?.components?.['Campaign'] as { weeklyIncome?: unknown } | undefined)?.weeklyIncome);
  if (roh === undefined || roh <= 0) return { weeklyIncome: null, factor: 1 };
  return { weeklyIncome: roh, factor: roh / REFERENCE_WEEKLY_INCOME };
}

/**
 * Einen Goldbetrag so runden, dass man ihn am Tisch sagen kann: unter
 * 1 gp auf Kupfer, unter 10 auf Silber, unter 100 auf ganze, unter 1000
 * auf fünf, unter 10 000 auf fünfzig, darüber auf fünfhundert.
 */
export function roundGold(gp: number): number {
  if (!Number.isFinite(gp)) return 0;
  const a = Math.abs(gp);
  const schritt = a < 1 ? 0.01 : a < 10 ? 0.1 : a < 100 ? 1 : a < 1000 ? 5 : a < 10000 ? 50 : 500;
  const r = Math.round(a / schritt) * schritt;
  /* Gleitkommareste (0.30000000000000004) wegnehmen. */
  return Math.sign(gp) * (Math.round(r * 100) / 100);
}

/**
 * Der Grundpreis einer Stufe: ihr eigener, sonst — für eine Folgestufe —
 * die Hälfte der ersten Stufe desselben Gebäudes („Gebäude können für die
 * Hälfte der Baukosten auf die nächste Stufe ausgebaut werden“).
 */
export function baseCostOf(stage: StageBase, level: number, first?: StageBase): number | undefined {
  if (stage.gold !== undefined) return stage.gold;
  if (level > 1 && first?.gold !== undefined) return first.gold * NEXT_STAGE_SHARE;
  return undefined;
}

/** Bautage, geschätzt aus dem Grundpreis: √Preis ÷ 8, mindestens ein Tag. */
export function estimatedDays(baseCost: number): number {
  return Math.max(1, Math.round(Math.sqrt(Math.max(0, baseCost)) / 8));
}

/** Leute am Bau, geschätzt aus dem Grundpreis: √Preis ÷ 12, mindestens einer. */
export function estimatedWorkers(baseCost: number): number {
  return Math.max(1, Math.round(Math.sqrt(Math.max(0, baseCost)) / 12));
}

/**
 * **Die Formel.** Aus den Grundwerten einer Stufe und dem Geldniveau:
 *
 * - Preis = Grundpreis × Faktor, gerundet
 * - Lohn = max(Grundpreis × 20 %, 200 gp) × Faktor, höchstens der Preis;
 *   Material = Preis − Lohn
 * - Tage und Leute: der Grundwert, sonst √Grundpreis ÷ 8 bzw. ÷ 12
 * - Ertrag oder Unterhalt je Woche = Reichtum × 100 gp × Faktor
 * - Wochen = Preis ÷ Einkommen je Woche; Rückfluss = Preis ÷ Ertrag
 *
 * Ohne Grundpreis und ohne Reichtum kommt `null` — dann zeichnet niemand
 * etwas, statt Nullen zu zeigen, die wie Werte aussehen.
 */
export function stageEconomy(stage: StageBase, rules: EconomyRules, level = 1, first?: StageBase): StageEconomy | null {
  const basis = baseCostOf(stage, level, first);
  const raus: StageEconomy = {};
  if (basis !== undefined) {
    const price = roundGold(basis * rules.factor);
    const lohnRoh = Math.max(basis * (1 - MATERIAL_SHARE), MIN_LABOUR_GP) * rules.factor;
    const labour = Math.min(price, roundGold(lohnRoh));
    raus.price = price;
    raus.labour = labour;
    raus.material = Math.round((price - labour) * 100) / 100;
    const einkommen = rules.weeklyIncome ?? REFERENCE_WEEKLY_INCOME;
    raus.weeks = Math.round((price / einkommen) * 10) / 10;
    raus.days = stage.days ?? estimatedDays(basis);
    raus.workers = stage.workers ?? estimatedWorkers(basis);
    if (stage.days === undefined || stage.workers === undefined) raus.estimated = true;
  } else {
    if (stage.days !== undefined) raus.days = stage.days;
    if (stage.workers !== undefined) raus.workers = stage.workers;
  }
  if (stage.wealth !== undefined && stage.wealth !== 0) {
    const jeWoche = roundGold(Math.abs(stage.wealth) * WEALTH_POINT_GP * rules.factor);
    if (stage.wealth > 0) {
      raus.yield = jeWoche;
      if (raus.price !== undefined && jeWoche > 0) raus.payback = Math.round((raus.price / jeWoche) * 10) / 10;
    } else raus.upkeep = jeWoche;
  }
  return Object.keys(raus).length ? raus : null;
}

/** Die Summe einer Siedlung, Strasse oder eines Distrikts. */
export interface SettlementTotals {
  /** Wie viele Gebäude mit Grundwerten mitgezählt sind. */
  buildings: number;
  housing: number;
  jobs: number;
  food: number;
  morale: number;
  wealth: number;
  /** Gold je Woche aus dem Reichtum (Steuern), mit Vorzeichen. */
  perWeek: number;
  /** Was die nächsten Ausbauten zusammen kosten. */
  planned: number;
}

/**
 * **Die Siedlungswerte** einer Strasse: die Summe der erreichten Stufen.
 * Eine Stufe nennt, was das Gebäude *auf ihr* bringt (Bauernhaus II +16
 * Nahrung, nicht +8 dazu) — gezählt wird je Gebäude nur die erreichte.
 */
export function settlementOf(reached: readonly (StageBase | undefined)[], nextPrices: readonly (number | undefined)[], rules: EconomyRules): SettlementTotals {
  const t: SettlementTotals = { buildings: 0, housing: 0, jobs: 0, food: 0, morale: 0, wealth: 0, perWeek: 0, planned: 0 };
  for (const b of reached) {
    if (!b || !hasStageBase(b)) continue;
    t.buildings += 1;
    t.housing += b.housing ?? 0;
    t.jobs += b.jobs ?? 0;
    t.food += b.food ?? 0;
    t.morale += b.morale ?? 0;
    t.wealth += b.wealth ?? 0;
  }
  t.perWeek = roundGold(t.wealth * WEALTH_POINT_GP * rules.factor);
  t.planned = Math.round(nextPrices.reduce<number>((s, p) => s + (p ?? 0), 0) * 100) / 100;
  return t;
}
