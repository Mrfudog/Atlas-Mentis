/**
 * **Attributsverfahren als Daten** (REQ-238, E-016 a): wie Spielende zu
 * ihren sechs Werten kommen, steht in Artikeln der Art `AbilityMethod`,
 * die die Leitung selbst anlegt — eine feste Reihe, ein Punktekauf mit
 * Kostentabelle oder ein Würfelausdruck, je Figur oder **einmal für die
 * Gruppe** (der Gruppenpool). Die Kampagne nennt die erlaubten über
 * `allowsMethod`; nennt sie keines, gelten Standardreihe und Punktekauf.
 *
 * Gewürfelt wird am Server, damit jeder Wurf im Protokoll steht; hier
 * liegt nur, was beide Seiten gleich rechnen müssen.
 */

import { rollDice, rollText } from './dice.js';
import { entityName } from './entity.js';
import type { Entity, EntityId } from './types.js';

export type AbilityMethodKind = 'array' | 'pointBuy' | 'roll';

export interface AbilityMethod {
  /** Die Artikel-Id, bei den Vorgaben ein fester Schlüssel. */
  id: string;
  name: string;
  method: AbilityMethodKind;
  /** Die feste Reihe (`array`). */
  scores?: number[];
  /** Das Budget (`pointBuy`). */
  budget?: number;
  /** Was ein Wert kostet (`pointBuy`); welche Werte es gibt, sagen die Schlüssel. */
  costs?: Record<string, number>;
  /** Der Ausdruck je Wert (`roll`), etwa `4d6kh3`. */
  dice?: string;
  /** Wie viele Werte gewürfelt werden. */
  count: number;
  /** Für wen gewürfelt wird: je Figur oder einmal für die Gruppe. */
  scope: 'character' | 'party';
  /** Eine Vorgabe aus dem Code, kein Artikel. */
  builtIn?: true;
  /**
   * **Die Vorgabe, deren Instanz dieser Artikel ist** (T-491): ein
   * Schlüssel aus `GENERIC_ABILITY_METHODS`. Was der Artikel nicht selbst
   * sagt, liest er aus ihr — wie ein Statblock aus seiner Vorlage.
   */
  template?: string;
  /**
   * **Zuschläge je Figur** (T-491): Name → Zahl, etwa
   * `{"Best rolls": 1, "Worst rolls": -1}`. Eine Figur nimmt höchstens
   * einen (Kante `scoredWith`, `props.adjustment`) auf ein Attribut ihrer
   * Wahl; gerechnet wird beim Lesen (D8).
   */
  adjustments?: Record<string, number>;
}

/**
 * **Die Vorgabe, wenn die Kampagne nichts nennt** (E-016 a): Standardreihe
 * und Punktekauf nach den Grundregeln. Wer anderes will, legt einen
 * Artikel an und nennt ihn an der Kampagne.
 */
export const DEFAULT_ABILITY_METHODS: readonly AbilityMethod[] = [
  { id: 'standard-array', name: 'Standard array', method: 'array', scores: [15, 14, 13, 12, 10, 8], count: 6, scope: 'character', builtIn: true },
  {
    id: 'point-buy',
    name: 'Point buy',
    method: 'pointBuy',
    budget: 27,
    costs: { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 },
    count: 6,
    scope: 'character',
    builtIn: true,
  },
];

/**
 * **Die Vorgaben, die jede Kampagne wählen kann** (T-491): die beiden
 * Grundverfahren, das Würfeln je Figur und der **Gruppenpool** — alle
 * Figuren einer Gruppe verteilen dieselbe Reihe, gewürfelt oder am Tisch
 * festgelegt, je Figur auf Wunsch mit Zuschlag oder Abzug. Gewählt wird
 * eine Vorgabe, indem die Kampagne eine **Instanz** davon anlegt (ein
 * Artikel `AbilityMethod` mit `template`) und über `allowsMethod` nennt;
 * die Instanz sagt nur, was abweicht — etwa die Werte aus Session 0.
 */
export const GENERIC_ABILITY_METHODS: readonly AbilityMethod[] = [
  ...DEFAULT_ABILITY_METHODS,
  { id: 'roll', name: 'Roll 4d6, drop lowest', method: 'roll', dice: '4d6kh3', count: 6, scope: 'character', builtIn: true },
  { id: 'group-pool', name: 'Group pool', method: 'roll', dice: '4d6kh3', count: 6, scope: 'party', builtIn: true },
];

/** Die Vorgabe zu einem Schlüssel, oder `undefined`. */
export function genericAbilityMethod(key: unknown): AbilityMethod | undefined {
  return typeof key === 'string' ? GENERIC_ABILITY_METHODS.find((m) => m.id === key) : undefined;
}

const zahlen = (v: unknown): number[] =>
  Array.isArray(v) ? v.map(Number).filter((n) => Number.isFinite(n)) : [];

/**
 * Ein Artikel `AbilityMethod`, gelesen — `undefined`, wenn er keiner ist.
 * **Eine Instanz liest ihre Vorgabe darunter** (T-491): jedes Feld, das
 * der Artikel nicht selbst trägt, kommt aus `template`.
 */
export function abilityMethodOf(e: Entity | undefined): AbilityMethod | undefined {
  const k = e?.components?.['AbilityMethod'];
  if (!e || !k) return undefined;
  const vorlage = genericAbilityMethod(k['template']);
  const eigen = (f: string) => k[f] !== undefined && k[f] !== null && k[f] !== '';
  const method = eigen('method') ? k['method'] : vorlage?.method;
  if (method !== 'array' && method !== 'pointBuy' && method !== 'roll') return undefined;
  const costs: Record<string, number> = {};
  if (k['costs'] && typeof k['costs'] === 'object') {
    for (const [w, c] of Object.entries(k['costs'] as Record<string, unknown>)) {
      if (Number.isFinite(Number(w)) && Number.isFinite(Number(c))) costs[String(Number(w))] = Number(c);
    }
  }
  const adjustments: Record<string, number> = {};
  if (k['adjustments'] && typeof k['adjustments'] === 'object' && !Array.isArray(k['adjustments'])) {
    for (const [name, n] of Object.entries(k['adjustments'] as Record<string, unknown>)) {
      if (name.trim() && Number.isFinite(Number(n)) && Number(n) !== 0) adjustments[name.trim()] = Number(n);
    }
  }
  const eigeneWerte = zahlen(k['scores']);
  const scores = eigeneWerte.length ? eigeneWerte : (vorlage?.scores ?? []);
  const budget = eigen('budget') && Number.isFinite(Number(k['budget'])) ? Number(k['budget']) : vorlage?.budget;
  const kosten = Object.keys(costs).length ? costs : vorlage?.costs;
  const dice = typeof k['dice'] === 'string' && k['dice'] ? k['dice'] : vorlage?.dice;
  const count = Number(k['count']);
  const scope = k['scope'] === 'party' || k['scope'] === 'character' ? k['scope'] : (vorlage?.scope ?? 'character');
  return {
    id: e.id,
    /* Ein leerer Name oben fällt auf `Identity.name` zurück (T-096: sonst stand das Verfahren ohne Namen da). */
    name: entityName(e),
    method,
    ...(scores.length ? { scores: [...scores] } : {}),
    ...(budget !== undefined ? { budget } : {}),
    ...(kosten ? { costs: { ...kosten } } : {}),
    ...(dice ? { dice } : {}),
    count:
      Number.isFinite(count) && count >= 1
        ? Math.floor(count)
        : (vorlage?.count ?? (method === 'array' ? scores.length || 6 : 6)),
    scope,
    ...(vorlage ? { template: vorlage.id } : {}),
    ...(Object.keys(adjustments).length ? { adjustments } : {}),
  };
}

/**
 * **Ist der Pool schon festgelegt?** (T-491): ein Würfelverfahren, das
 * selbst Werte trägt, ist am Tisch gewürfelt worden — die Werte gelten
 * als Pool, und niemand würfelt neu. So steht das Ergebnis einer Session 0
 * an der Instanz und nicht an einer Gruppe, die es damals noch nicht gab.
 */
export function fixedPool(m: AbilityMethod): RolledScores | undefined {
  return m.method === 'roll' && m.scores?.length ? { values: [...m.scores], rolls: [] } : undefined;
}

/** Ein Zuschlag dieses Verfahrens nach Namen; `undefined`, wenn es ihn nicht gibt. */
export function methodAdjustment(m: AbilityMethod | undefined, name: unknown): number | undefined {
  return typeof name === 'string' ? m?.adjustments?.[name] : undefined;
}

/** Die Kante `scoredWith` einer Figur: Verfahren, gewählter Zuschlag und das Attribut dafür. */
export interface ScoredWith {
  method: EntityId;
  adjustment?: string;
  ability?: string;
}

export function scoredWithOf(character: Entity | undefined): ScoredWith | undefined {
  const r = (character?.relations ?? []).find((x) => x.type === 'scoredWith');
  if (!r) return undefined;
  const adj = r.props?.['adjustment'];
  const ab = r.props?.['ability'];
  return {
    method: r.to,
    ...(typeof adj === 'string' && adj ? { adjustment: adj } : {}),
    ...(typeof ab === 'string' && ab ? { ability: ab } : {}),
  };
}

/**
 * **Die Kante `scoredWith` setzen oder wegnehmen** (T-491): eine Figur
 * nennt das Verfahren, mit dem sie ihre Werte bekam, und — beim
 * Gruppenpool — den Zuschlag, der ihr gilt, samt Attribut. Eine Vorgabe
 * aus dem Code ist kein Artikel und bekommt keine Kante.
 */
export function withScoredWith(character: Entity, s: ScoredWith | null): Entity {
  const rest = (character.relations ?? []).filter((r) => r.type !== 'scoredWith');
  if (!s || genericAbilityMethod(s.method)) return { ...character, relations: rest };
  const props: Record<string, unknown> = {};
  if (s.adjustment) props['adjustment'] = s.adjustment;
  if (s.adjustment && s.ability) props['ability'] = s.ability;
  return { ...character, relations: [...rest, { id: `${character.id}~scoredWith`, type: 'scoredWith', to: s.method, props }] };
}

/**
 * **Der Zuschlag einer Figur, gerechnet** (T-491, D8): Attribut, Zahl und
 * woher — oder `undefined`, wenn sie keinen hat oder ihr Verfahren ihn
 * nicht (mehr) kennt.
 */
export function abilityAdjustmentOf(
  character: Entity | undefined,
  byId: ReadonlyMap<EntityId, Entity>,
): { ability: string; value: number; method: EntityId; name: string } | undefined {
  const s = scoredWithOf(character);
  if (!s?.adjustment || !s.ability) return undefined;
  const value = methodAdjustment(abilityMethodOf(byId.get(s.method)), s.adjustment);
  return value === undefined ? undefined : { ability: s.ability, value, method: s.method, name: s.adjustment };
}

/**
 * **Was die Kampagne erlaubt**: die Ziele ihrer Kanten `allowsMethod`, die
 * es gibt und die ein Verfahren sind. Ohne eine einzige: die Vorgabe.
 */
export function allowedMethods(campaign: Entity | undefined, byId: ReadonlyMap<EntityId, Entity>): AbilityMethod[] {
  const raus: AbilityMethod[] = [];
  for (const r of campaign?.relations ?? []) {
    if (r.type !== 'allowsMethod') continue;
    const m = abilityMethodOf(byId.get(r.to));
    if (m && !raus.some((x) => x.id === m.id)) raus.push(m);
  }
  return raus.length ? raus : DEFAULT_ABILITY_METHODS.map((m) => ({ ...m }));
}

/** Was eine Verteilung im Punktekauf kostet; `null`, wenn ein Wert keinen Preis hat. */
export function pointBuySpent(scores: readonly number[], m: AbilityMethod): number | null {
  let summe = 0;
  for (const s of scores) {
    const c = m.costs?.[String(s)];
    if (c === undefined) return null;
    summe += c;
  }
  return summe;
}

/** Die Werte, die ein Punktekauf zulässt, aufsteigend. */
export function pointBuyRange(m: AbilityMethod): number[] {
  return Object.keys(m.costs ?? {})
    .map(Number)
    .sort((a, z) => a - z);
}

/** Ein Satz gewürfelter Werte samt den Würfen, wie das Protokoll sie nennt. */
export interface RolledScores {
  values: number[];
  rolls: string[];
}

/** `count` Mal den Ausdruck würfeln; `null`, wenn er keiner ist. */
export function rollAbilityScores(m: AbilityMethod, random: () => number = Math.random): RolledScores | null {
  if (m.method !== 'roll' || !m.dice) return null;
  const values: number[] = [];
  const rolls: string[] = [];
  for (let i = 0; i < m.count; i++) {
    const r = rollDice(m.dice, random);
    if (!r) return null;
    values.push(r.total);
    rolls.push(rollText(r));
  }
  return { values, rolls };
}

/** Der gewürfelte Pool einer Gruppe für dieses Verfahren (die Kante `abilityPool`). */
export function partyPool(party: Entity | undefined, methodId: string): (RolledScores & { at?: string }) | undefined {
  const r = (party?.relations ?? []).find((x) => x.type === 'abilityPool' && x.to === methodId);
  if (!r) return undefined;
  const values = zahlen(r.props?.['values']);
  if (!values.length) return undefined;
  const rolls = Array.isArray(r.props?.['rolls']) ? (r.props['rolls'] as unknown[]).map(String) : [];
  const at = typeof r.props?.['at'] === 'string' ? (r.props['at'] as string) : undefined;
  return { values, rolls, ...(at ? { at } : {}) };
}

/**
 * **Was an einer Verteilung nicht stimmt**, oder `null`. `scores` hält je
 * Attribut einen Wert; `pool` sind die Werte, die zu verteilen sind (die
 * feste Reihe, der eigene Wurf oder der Gruppenpool) — jeder genau einmal.
 */
export function assignmentProblem(
  scores: Readonly<Record<string, number | undefined>>,
  abilities: readonly string[],
  m: AbilityMethod,
  pool?: readonly number[],
): string | null {
  const werte = abilities.map((a) => scores[a]);
  if (werte.some((w) => w === undefined || !Number.isFinite(w))) return 'Give every ability a score.';
  const gesetzt = werte as number[];
  if (m.method === 'pointBuy') {
    const kosten = pointBuySpent(gesetzt, m);
    if (kosten === null) return 'A score is outside the point-buy table.';
    if (m.budget !== undefined && kosten > m.budget) return `That costs ${kosten} of ${m.budget} points.`;
    return null;
  }
  const vorrat = [...(m.method === 'array' ? (m.scores ?? []) : (pool ?? fixedPool(m)?.values ?? []))];
  if (!vorrat.length) return m.method === 'roll' ? 'Roll first.' : 'This method names no scores.';
  for (const w of gesetzt) {
    const i = vorrat.indexOf(w);
    if (i < 0) return 'Use each score exactly once.';
    vorrat.splice(i, 1);
  }
  return null;
}

/**
 * **Einen Wert vergeben, ohne zu doppeln** (T-095). Bei einer festen Reihe,
 * einem eigenen Wurf und dem Gruppenpool steht jeder Wert genau einmal zur
 * Verfügung. Ist der gewählte schon vergeben, **tauschen** die beiden
 * Attribute: das andere bekommt den bisherigen Wert dieses (oder keinen).
 * Eine Verteilung kann so nie doppelt werden, und niemand muss erst einen
 * Wert freiräumen. Der Punktekauf tauscht nicht — dort darf ein Wert
 * mehrfach stehen, es zählt nur das Budget.
 */
export function assignScore(
  scores: Readonly<Record<string, number | undefined>>,
  abilities: readonly string[],
  ability: string,
  value: number | undefined,
  m: AbilityMethod,
  pool?: readonly number[],
): Record<string, number | undefined> {
  const neu: Record<string, number | undefined> = { ...scores, [ability]: value };
  if (value === undefined || m.method === 'pointBuy') return neu;
  const vorrat = m.method === 'array' ? (m.scores ?? []) : (pool ?? fixedPool(m)?.values ?? []);
  const verfuegbar = vorrat.filter((w) => w === value).length;
  const andere = abilities.filter((a) => a !== ability && scores[a] === value);
  if (andere.length < verfuegbar || !andere.length) return neu;
  /* Ausgeschöpft: das erste Attribut, das den Wert hält, bekommt den alten. */
  neu[andere[0]!] = scores[ability];
  return neu;
}
