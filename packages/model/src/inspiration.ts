/**
 * **Inspiration nach Arcadia** (REQ-407, Hausregel der Leitung, nach MCDM
 * Arcadia): je Figur **Inspirationspunkte** und eine **Inspirationspotenz**.
 * Die Potenz nutzt man nicht selbst: man gibt sie einer anderen Figur, und
 * dort wird sie zu einem Punkt — die Leitung bestätigt oder legt ein Veto
 * ein. Mehr Punkte als der Übungsbonus hält niemand.
 *
 * Gilt nur, wenn die Kampagne die Mechanik aufschaltet (Regelsystem
 * „Inspiration", Mechanik `inspiration`, E-166) — sonst bleibt die
 * Inspiration der Grundregeln (`Vitals.inspiration`, ein Häkchen). Was
 * gilt, steht an der Figur (`Vitals`), was geschah, im Protokoll
 * (`event_log`, `name: 'inspiration'`) — Stand und Ereignis sind zwei
 * Dinge, und keines wird aus dem anderen gerechnet.
 *
 * Hier steht nur die **Mechanik**: Wert, Kosten, Grenze. Der Regeltext der
 * Optionen ist Kampagneninhalt und steht als Regelartikel in der Ebene der
 * Kampagne (`Rule.key` = Schlüssel der Option, `partOf` die Regel
 * `inspiration`) — nie im Repository.
 *
 * Kein Framework-Import: dasselbe rechnen Server und Oberfläche.
 */

import { proficiencyBonus } from './calc.js';
import { characterLevel } from './choices.js';
import { mechanicSelection } from './mechanics.js';
import type { Entity, EntityId } from './types.js';

/** Das Wort der Mechanik (`RuleMechanic.method`). */
export const INSPIRATION_METHOD = 'inspiration';
/** Das Dashboard in Play, das das Regelsystem bringt (`Layer.play`). */
export const INSPIRATION_DASHBOARD = 'inspiration';
/** Der Schlüssel des Regelartikels, an dem die Optionen hängen (`Rule.key`). */
export const INSPIRATION_RULE_KEY = 'inspiration';
/** Der Name im Protokoll (`event_log.name`). */
export const INSPIRATION_EVENT = 'inspiration';

export type InspirationUseKey =
  | 'secondChance'
  | 'legendaryRegeneration'
  | 'legendaryTalent'
  | 'oldAcquaintance'
  | 'fullPockets'
  | 'legendaryAction';

/** Eine Einsatzmöglichkeit: was sie kostet und wann — der Regeltext steht am Artikel. */
export interface InspirationUseDef {
  key: InspirationUseKey;
  label: string;
  /** Was es neben dem Punkt braucht. */
  takes: 'none' | 'action' | 'bonus action' | 'reaction';
  /** Ein Satz Mechanik, wenn der Regelartikel fehlt. */
  short: string;
  /** Die Leitung hat das letzte Wort (Bekanntschaft, Gegenstand). */
  gmDecides?: boolean;
  /** Nur, wenn die Kampagne es freischaltet (`Campaign.inspirationLegendary`). */
  optIn?: boolean;
  /** Danach erst nach einer langen Rast wieder (`Vitals.legendaryActionUsed`). */
  perLongRest?: boolean;
}

/** Die Optionen in der Reihenfolge der Hausregel. */
export const INSPIRATION_USES: readonly InspirationUseDef[] = [
  { key: 'secondChance', label: 'Second chance', takes: 'none', short: 'Reroll one roll.' },
  {
    key: 'legendaryRegeneration',
    label: 'Legendary regeneration',
    takes: 'bonus action',
    short: 'Spend hit dice, up to your proficiency bonus; add your CON modifier (at least 0) to each.',
  },
  {
    key: 'legendaryTalent',
    label: 'Legendary talent',
    takes: 'bonus action',
    short: 'Repeat a failed saving throw that left you with a condition.',
  },
  { key: 'oldAcquaintance', label: 'Old acquaintance', takes: 'none', gmDecides: true, short: 'Call on someone you know. The GM decides.' },
  { key: 'fullPockets', label: 'Full pockets', takes: 'action', gmDecides: true, short: 'Produce a generic object worth up to 25 gp. The GM may veto.' },
  {
    key: 'legendaryAction',
    label: 'Legendary action',
    takes: 'reaction',
    optIn: true,
    perLongRest: true,
    short: 'At the end of a turn in combat, take one extra action. Once per long rest.',
  },
];

export interface InspirationRules {
  /** Was der Sitzungsbeginn mit den Punkten tut: auf einen setzen oder einen dazugeben. */
  start: 'reset' | 'carry';
  /** Ist die Legendäre Aktion in diesem Spiel frei? */
  legendaryAction: boolean;
  /**
   * **Sitzungsbeginn von selbst** (REQ-410): sobald eine Sitzung der
   * Kampagne am Tisch läuft (Karte, Szene oder Kampf gesetzt) und für sie
   * noch kein Sitzungsbeginn im Protokoll steht. Sonst nur per Knopf.
   */
  auto: boolean;
  /**
   * **Die Grenze der Punkte** (REQ-410): `null` heisst Übungsbonus (die
   * Hausregel), `0` heisst keine Grenze, eine Zahl darüber gilt für alle.
   */
  max: number | null;
}

/** Die Regeln der Kampagne (`Campaign.inspirationStart`, `Campaign.inspirationLegendary`). */
export function inspirationRulesOf(campaign: Entity | null | undefined): InspirationRules {
  const c = (campaign?.components?.['Campaign'] ?? {}) as Record<string, unknown>;
  const max = typeof c['inspirationMax'] === 'number' ? c['inspirationMax'] : typeof c['inspirationMax'] === 'string' && c['inspirationMax'].trim() ? Number(c['inspirationMax']) : NaN;
  return {
    start: c['inspirationStart'] === 'carry' ? 'carry' : 'reset',
    legendaryAction: c['inspirationLegendary'] === 'on' || c['inspirationLegendary'] === true,
    auto: c['inspirationAuto'] === 'session',
    max: Number.isFinite(max) && max >= 0 ? Math.floor(max) : null,
  };
}

/** Die Optionen, die in dieser Kampagne gelten — die Legendäre Aktion nur freigeschaltet. */
export function inspirationUsesFor(rules: InspirationRules): InspirationUseDef[] {
  return INSPIRATION_USES.filter((u) => !u.optIn || rules.legendaryAction);
}

/**
 * **Gilt Inspiration nach Arcadia in dieser Kampagne?** Eine Mechanik im
 * Regelsystem „Inspiration", aufgeschaltet wie jede Ebene
 * (`mechanicSelection`) — kein Sonderfall.
 */
export function inspirationApplies(entities: Map<EntityId, Entity>, campaign: Entity | null | undefined): boolean {
  if (!campaign) return false;
  return mechanicSelection(entities, campaign).mechanics.some(
    (m) => m.status === 'applies' && (m.mechanic.components?.['RuleMechanic'] as { method?: unknown } | undefined)?.method === INSPIRATION_METHOD,
  );
}

/** Der Stand einer Figur. */
export interface InspirationState {
  points: number;
  potency: number;
  /** Die Grenze der Punkte; `null` heisst keine. */
  cap: number | null;
  /** Wem die Potenz angeboten ist, bis die Leitung entscheidet. */
  offerTo: EntityId | null;
  legendaryUsed: boolean;
}

const zahl = (v: unknown): number => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
};

/**
 * **Die Grenze: der Übungsbonus** — am Statblock gegeben, sonst aus der
 * Stufe der Figur, ohne beides 2 (Stufe 1). Gerechnet, nie gespeichert (D8).
 */
export function inspirationCap(character: Entity | undefined, statblock?: Entity | undefined): number {
  const sb = Number((statblock?.components?.['Statblock'] as { prof?: unknown } | undefined)?.prof);
  if (Number.isFinite(sb) && sb > 0) return Math.floor(sb);
  return proficiencyBonus(characterLevel(character)) ?? 2;
}

/**
 * **Die Grenze nach der Regel der Kampagne** (REQ-410): `max` 0 — keine
 * (`null`), eine Zahl darüber — diese, sonst der Übungsbonus.
 */
export function capFor(rules: Pick<InspirationRules, 'max'>, character: Entity | undefined, statblock?: Entity | undefined): number | null {
  if (rules.max === 0) return null;
  if (rules.max !== null && rules.max > 0) return rules.max;
  return inspirationCap(character, statblock);
}

/** Ist die Figur an ihrer Grenze? Ohne Grenze nie. */
export function atCap(s: Pick<InspirationState, 'points' | 'cap'>): boolean {
  return s.cap !== null && s.points >= s.cap;
}

const deckel = (cap: number | null, n: number): number => (cap === null ? n : Math.min(cap, n));

/** Der Stand an der Figur (`Vitals`). */
export function inspirationStateOf(character: Entity | undefined, cap: number | null): InspirationState {
  const v = (character?.components?.['Vitals'] ?? {}) as Record<string, unknown>;
  const offer = v['potencyOffer'];
  return {
    points: zahl(v['inspirationPoints']),
    potency: zahl(v['inspirationPotency']),
    cap,
    offerTo: typeof offer === 'string' && offer ? offer : null,
    legendaryUsed: v['legendaryActionUsed'] === true,
  };
}

/** Was sich an `Vitals` ändert — `undefined` heisst: Feld leeren. */
export interface InspirationPatch {
  inspirationPoints?: number;
  inspirationPotency?: number;
  potencyOffer?: EntityId | undefined;
  legendaryActionUsed?: boolean | undefined;
}

export type InspirationRefusal =
  | 'no_points'
  | 'no_potency'
  | 'not_allowed'
  | 'used'
  | 'self'
  | 'at_cap'
  | 'no_offer'
  | 'offer_open';

/** Was eine Absage sagt — was zu tun ist, nicht nur, was schiefging. */
export const INSPIRATION_REFUSALS: Record<InspirationRefusal, string> = {
  no_points: 'No inspiration left. A natural 1, a heroic deed or a potency from someone else brings one.',
  no_potency: 'No potency left to give. It comes back at the start of the next session.',
  not_allowed: 'The GM has not unlocked this option for this game.',
  used: 'Already used. It is available again after a long rest.',
  self: 'A potency cannot be used on yourself — give it to another character.',
  at_cap: 'That character already holds as much inspiration as the campaign allows (by default their proficiency bonus).',
  no_offer: 'There is no open offer to decide.',
  offer_open: 'An offer is already waiting for the GM. Withdraw it first.',
};

/** Ein Punkt dazu (oder `n`), höchstens bis zur Grenze. Wie viele tatsächlich dazukamen, sagt `gained`. */
export function gainPoints(s: InspirationState, n = 1): { patch: InspirationPatch; gained: number } {
  const neu = Math.max(0, deckel(s.cap, s.points + n));
  return { patch: { inspirationPoints: neu }, gained: neu - s.points };
}

/**
 * **Sitzungsbeginn**: ein Punkt und eine Potenz. `reset` setzt die Punkte
 * auf einen (wie die Hausregel: „starten jede Spielrunde mit einem"),
 * `carry` gibt einen dazu, bis zur Grenze. Die Potenz ist immer eine — eine
 * nicht gegebene verfällt, ein offenes Angebot mit ihr.
 */
export function atSessionStart(s: InspirationState, rules: InspirationRules): InspirationPatch {
  const points = rules.start === 'carry' ? deckel(s.cap, s.points + 1) : deckel(s.cap, 1);
  return { inspirationPoints: points, inspirationPotency: 1, potencyOffer: undefined };
}

/** **Einsetzen**: ein Punkt weg, bei der Legendären Aktion bis zur langen Rast gesperrt. */
export function spendInspiration(
  s: InspirationState,
  use: InspirationUseDef,
  rules: InspirationRules,
): { patch: InspirationPatch } | { refused: InspirationRefusal } {
  if (use.optIn && !rules.legendaryAction) return { refused: 'not_allowed' };
  if (use.perLongRest && s.legendaryUsed) return { refused: 'used' };
  if (s.points < 1) return { refused: 'no_points' };
  return { patch: { inspirationPoints: s.points - 1, ...(use.perLongRest ? { legendaryActionUsed: true } : {}) } };
}

/** **Potenz anbieten**: steht am Gebenden, bis die Leitung entscheidet. */
export function offerPotency(
  giver: { id: EntityId; state: InspirationState },
  to: { id: EntityId; state: InspirationState },
): { patch: InspirationPatch } | { refused: InspirationRefusal } {
  if (giver.id === to.id) return { refused: 'self' };
  if (giver.state.potency < 1) return { refused: 'no_potency' };
  if (giver.state.offerTo) return { refused: 'offer_open' };
  if (atCap(to.state)) return { refused: 'at_cap' };
  return { patch: { potencyOffer: to.id } };
}

/**
 * **Entscheiden**: bestätigt geht die Potenz weg und wird beim Ziel zu
 * einem Punkt; abgelehnt (Veto oder zurückgezogen) bleibt sie beim Gebenden.
 * Ist das Ziel inzwischen an der Grenze, bleibt das Angebot stehen — die
 * Leitung lehnt dann ab, statt eine Potenz still zu verbrennen.
 */
export function settleOffer(
  giver: InspirationState,
  receiver: InspirationState | null,
  accept: boolean,
): { giver: InspirationPatch; receiver?: InspirationPatch } | { refused: InspirationRefusal } {
  if (!giver.offerTo) return { refused: 'no_offer' };
  if (!accept || !receiver) return { giver: { potencyOffer: undefined } };
  if (giver.potency < 1) return { refused: 'no_potency' };
  if (atCap(receiver)) return { refused: 'at_cap' };
  return {
    giver: { inspirationPotency: giver.potency - 1, potencyOffer: undefined },
    receiver: { inspirationPoints: receiver.points + 1 },
  };
}

/** Ein Wurf, wie er im Protokoll steht — nur, was die Frage braucht. */
export interface Nat1Roll {
  nat?: number;
  hidden?: boolean;
  actor?: { id: string; name?: string };
  expr?: string;
}

/**
 * **Ein kritischer Fehlschlag schlägt einen Punkt vor**: eine natürliche 1
 * auf dem W20, für eine Figur gewürfelt. Ob sie allein handelte (keine
 * Gruppenprobe), weiss nur der Tisch — darum ein Vorschlag, den Spielerin
 * oder Leitung bestätigt, und keine Buchung.
 */
export function isNat1Candidate(roll: Nat1Roll): boolean {
  return roll.nat === 1 && !!roll.actor?.id && /d20/i.test(roll.expr ?? '');
}

/** Ein Protokolleintrag der Inspiration (`event_log.payload`). */
export type InspirationEventKind = 'sessionStart' | 'spend' | 'offer' | 'accept' | 'veto' | 'withdraw' | 'nat1' | 'nat1Declined' | 'award' | 'rest';

export interface InspirationEvent {
  kind: InspirationEventKind;
  campaign: EntityId | null;
  session?: EntityId | null;
  by: { id: string; name: string };
  /** Die Figur, um die es geht. */
  actor?: { id: EntityId; name: string };
  /** Das Ziel einer Potenz. */
  to?: { id: EntityId; name: string };
  use?: InspirationUseKey;
  /** Der Wurf, auf den eine natürliche 1 antwortet. */
  roll?: string;
  /** Punkte und Potenz: `+1`, `-1` … */
  points?: number;
  potency?: number;
  note?: string;
  /** Beim Sitzungsbeginn: je Figur vorher und nachher. */
  changes?: { id: EntityId; name: string; before: { points: number; potency: number }; after: { points: number; potency: number } }[];
}

/** Ein Satz für das Protokoll, englisch wie die Oberfläche. */
export function inspirationEventText(e: InspirationEvent): string {
  const wer = e.actor?.name ?? '';
  const use = e.use ? INSPIRATION_USES.find((u) => u.key === e.use)?.label ?? e.use : '';
  const n = (x: number | undefined, eins: string, viele: string): string =>
    x === undefined ? '' : `${x > 0 ? '+' : ''}${x} ${Math.abs(x) === 1 ? eins : viele}`;
  switch (e.kind) {
    case 'sessionStart':
      return `Session start: ${(e.changes ?? []).length} characters get their inspiration and potency.`;
    case 'spend':
      return `${wer} spends inspiration: ${use}.${e.note ? ` ${e.note}` : ''}`;
    case 'offer':
      return `${wer} offers their potency to ${e.to?.name ?? '?'} — waiting for the GM.`;
    case 'accept':
      return `${wer}’s potency becomes inspiration for ${e.to?.name ?? '?'}.`;
    case 'veto':
      return `The GM vetoes ${wer}’s potency for ${e.to?.name ?? '?'}.`;
    case 'withdraw':
      return `${wer} withdraws their potency offer.`;
    case 'nat1':
      return `${wer} rolled a natural 1 and gains inspiration.`;
    case 'nat1Declined':
      return `${wer}’s natural 1 brings no inspiration (group check or declined).`;
    case 'award':
      return `${e.by.name} gives ${wer} ${[n(e.points, 'inspiration', 'inspiration'), n(e.potency, 'potency', 'potency')].filter(Boolean).join(' and ')}.${e.note ? ` ${e.note}` : ''}`;
    case 'rest':
      return `${wer} has the legendary action again after a long rest.`;
  }
}
