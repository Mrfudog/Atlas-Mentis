import { describe, expect, it } from 'vitest';
import {
  INSPIRATION_USES,
  atCap,
  boardWidgetOf,
  capFor,
  isWidgetPlacement,
  atSessionStart,
  gainPoints,
  inspirationApplies,
  inspirationCap,
  inspirationEventText,
  inspirationRulesOf,
  inspirationStateOf,
  inspirationUsesFor,
  isNat1Candidate,
  offerPotency,
  settleOffer,
  spendInspiration,
  type Entity,
  type InspirationState,
} from '../src/index.js';

/* Inspiration nach Arcadia (REQ-407): die Mechanik ohne Server. */

const e = (id: string, iface: string, components: Record<string, unknown> = {}, relations: Entity['relations'] = []): Entity => ({
  id,
  interfaces: [iface],
  name: id,
  components: { Identity: { name: id }, ...components } as Entity['components'],
  relations,
});
const kante = (type: string, to: string, props: Record<string, unknown> = {}) => ({ id: `${type}-${to}`, type, to, props });
const st = (x: Partial<InspirationState> = {}): InspirationState => ({ points: 0, potency: 0, cap: 2, offerTo: null, legendaryUsed: false, ...x });
const use = (k: string) => INSPIRATION_USES.find((u) => u.key === k)!;

describe('Grenze und Stand', () => {
  it('die Grenze ist der Übungsbonus: am Statblock, sonst aus der Stufe, sonst 2', () => {
    expect(inspirationCap(e('f', 'PlayerCharacter'), e('sb', 'Statblock', { Statblock: { prof: 4 } }))).toBe(4);
    expect(inspirationCap(e('f', 'PlayerCharacter', {}, [kante('hasClass', 'kl', { level: 5 })]))).toBe(3);
    expect(inspirationCap(e('f', 'PlayerCharacter'))).toBe(2);
    expect(inspirationCap(undefined)).toBe(2);
  });

  it('liest Vitals; Unsinn und Negatives zählen als 0', () => {
    const f = e('f', 'PlayerCharacter', { Vitals: { inspirationPoints: 2, inspirationPotency: '1', potencyOffer: 'g', legendaryActionUsed: true } });
    expect(inspirationStateOf(f, 3)).toEqual({ points: 2, potency: 1, cap: 3, offerTo: 'g', legendaryUsed: true });
    expect(inspirationStateOf(e('x', 'PlayerCharacter', { Vitals: { inspirationPoints: -3, inspirationPotency: 'viel' } }), 2)).toMatchObject({ points: 0, potency: 0, offerTo: null });
    expect(inspirationStateOf(undefined, 2).points).toBe(0);
  });
});

describe('Regeln der Kampagne', () => {
  it('Vorgabe: auf einen setzen, Legendäre Aktion gesperrt', () => {
    expect(inspirationRulesOf(null)).toEqual({ start: 'reset', legendaryAction: false, auto: false, max: null });
    expect(inspirationRulesOf(e('k', 'Campaign', { Campaign: { inspirationStart: 'carry', inspirationLegendary: 'on', inspirationAuto: 'session', inspirationMax: 3 } }))).toEqual({ start: 'carry', legendaryAction: true, auto: true, max: 3 });
    expect(inspirationRulesOf(e('k', 'Campaign', { Campaign: { inspirationMax: 0 } })).max).toBe(0);
    expect(inspirationRulesOf(e('k', 'Campaign', { Campaign: { inspirationMax: -2 } })).max).toBeNull();
    expect(inspirationRulesOf(e('k', 'Campaign', { Campaign: { inspirationMax: '4' } })).max).toBe(4);
  });

  it('die Legendäre Aktion steht nur freigeschaltet zur Wahl', () => {
    expect(inspirationUsesFor({ start: 'reset', legendaryAction: false, auto: false, max: null }).map((u) => u.key)).not.toContain('legendaryAction');
    expect(inspirationUsesFor({ start: 'reset', legendaryAction: true }).map((u) => u.key)).toContain('legendaryAction');
  });

  it('gilt nur mit der aufgeschalteten Mechanik', () => {
    const rs = e('rs', 'RuleSystem', { Layer: { kind: 'group' }, RuleSystem: { sort: 'character' } });
    const m = e('m', 'RuleMechanic', { Layer: { kind: 'pack' }, RuleMechanic: { method: 'inspiration' } }, [kante('partOf', 'rs')]);
    const aus = e('k', 'Campaign', { Campaign: {} });
    const an = e('k', 'Campaign', { Campaign: {} }, [kante('activates', 'rs')]);
    const bestand = (k: Entity) => new Map([rs, m, k].map((x) => [x.id, x]));
    expect(inspirationApplies(bestand(aus), aus)).toBe(false);
    expect(inspirationApplies(bestand(an), an)).toBe(true);
    expect(inspirationApplies(bestand(an), null)).toBe(false);
  });
});

describe('Grenze nach der Kampagne (REQ-410)', () => {
  const f = e('f', 'PlayerCharacter', {}, [kante('hasClass', 'kl', { level: 5 })]);
  it('leer: Übungsbonus, 0: keine, sonst die Zahl', () => {
    expect(capFor({ max: null }, f)).toBe(3);
    expect(capFor({ max: 0 }, f)).toBeNull();
    expect(capFor({ max: 4 }, f)).toBe(4);
  });
  it('ohne Grenze ist niemand voll, Punkte wachsen frei', () => {
    expect(atCap(st({ points: 9, cap: null }))).toBe(false);
    expect(gainPoints(st({ points: 9, cap: null }), 2).patch.inspirationPoints).toBe(11);
    expect(atSessionStart(st({ points: 5, cap: null }), { start: 'carry', legendaryAction: false, auto: false, max: 0 }).inspirationPoints).toBe(6);
    expect(atSessionStart(st({ points: 5, cap: null }), { start: 'reset', legendaryAction: false, auto: false, max: 0 }).inspirationPoints).toBe(1);
    expect(offerPotency({ id: 'a', state: st({ potency: 1 }) }, { id: 'b', state: st({ points: 99, cap: null }) })).toEqual({ patch: { potencyOffer: 'b' } });
  });
});

describe('Widget auf dem Board (REQ-410)', () => {
  it('erkennt die Kante mit widget, sonst nicht', () => {
    expect(boardWidgetOf({ type: 'placed', props: { widget: 'inspiration' } })).toBe('inspiration');
    expect(isWidgetPlacement({ type: 'placed', props: { widget: 'inspiration' } })).toBe(true);
    expect(boardWidgetOf({ type: 'placed', props: { widget: 'dice' } })).toBeNull();
    expect(boardWidgetOf({ type: 'holds', props: { widget: 'inspiration' } })).toBeNull();
    expect(isWidgetPlacement({ type: 'placed', props: {} })).toBe(false);
  });
});

describe('Sitzungsbeginn', () => {
  it('reset: ein Punkt, eine Potenz, offenes Angebot weg', () => {
    expect(atSessionStart(st({ points: 2, potency: 0, offerTo: 'g' }), { start: 'reset', legendaryAction: false, auto: false, max: null })).toEqual({ inspirationPoints: 1, inspirationPotency: 1, potencyOffer: undefined });
  });
  it('carry: einer dazu, aber nicht über die Grenze', () => {
    expect(atSessionStart(st({ points: 1 }), { start: 'carry', legendaryAction: false, auto: false, max: null }).inspirationPoints).toBe(2);
    expect(atSessionStart(st({ points: 2, cap: 2 }), { start: 'carry', legendaryAction: false, auto: false, max: null }).inspirationPoints).toBe(2);
  });
});

describe('Einsetzen', () => {
  const r = { start: 'reset' as const, legendaryAction: false, auto: false, max: null };
  it('kostet einen Punkt', () => {
    expect(spendInspiration(st({ points: 2 }), use('secondChance'), r)).toEqual({ patch: { inspirationPoints: 1 } });
  });
  it('ohne Punkt keine Inspiration', () => {
    expect(spendInspiration(st({ points: 0 }), use('secondChance'), r)).toEqual({ refused: 'no_points' });
  });
  it('Legendäre Aktion: nur freigeschaltet, einmal je langer Rast', () => {
    expect(spendInspiration(st({ points: 1 }), use('legendaryAction'), r)).toEqual({ refused: 'not_allowed' });
    const frei = { ...r, legendaryAction: true };
    expect(spendInspiration(st({ points: 1 }), use('legendaryAction'), frei)).toEqual({ patch: { inspirationPoints: 0, legendaryActionUsed: true } });
    expect(spendInspiration(st({ points: 1, legendaryUsed: true }), use('legendaryAction'), frei)).toEqual({ refused: 'used' });
  });
});

describe('Potenz geben', () => {
  it('angeboten steht sie am Gebenden', () => {
    expect(offerPotency({ id: 'a', state: st({ potency: 1 }) }, { id: 'b', state: st() })).toEqual({ patch: { potencyOffer: 'b' } });
  });
  it('nicht an sich selbst, nicht ohne Potenz, nicht zweimal, nicht über die Grenze', () => {
    expect(offerPotency({ id: 'a', state: st({ potency: 1 }) }, { id: 'a', state: st() })).toEqual({ refused: 'self' });
    expect(offerPotency({ id: 'a', state: st() }, { id: 'b', state: st() })).toEqual({ refused: 'no_potency' });
    expect(offerPotency({ id: 'a', state: st({ potency: 1, offerTo: 'c' }) }, { id: 'b', state: st() })).toEqual({ refused: 'offer_open' });
    expect(offerPotency({ id: 'a', state: st({ potency: 1 }) }, { id: 'b', state: st({ points: 2, cap: 2 }) })).toEqual({ refused: 'at_cap' });
  });
  it('bestätigt: Potenz weg, beim Ziel ein Punkt', () => {
    expect(settleOffer(st({ potency: 1, offerTo: 'b' }), st({ points: 0 }), true)).toEqual({
      giver: { inspirationPotency: 0, potencyOffer: undefined },
      receiver: { inspirationPoints: 1 },
    });
  });
  it('Veto oder zurückgezogen: die Potenz bleibt', () => {
    expect(settleOffer(st({ potency: 1, offerTo: 'b' }), st(), false)).toEqual({ giver: { potencyOffer: undefined } });
    expect(settleOffer(st({ potency: 1, offerTo: 'b' }), null, true)).toEqual({ giver: { potencyOffer: undefined } });
  });
  it('ohne Angebot nichts zu entscheiden; an der Grenze bleibt es stehen', () => {
    expect(settleOffer(st({ potency: 1 }), st(), true)).toEqual({ refused: 'no_offer' });
    expect(settleOffer(st({ potency: 1, offerTo: 'b' }), st({ points: 2, cap: 2 }), true)).toEqual({ refused: 'at_cap' });
    expect(settleOffer(st({ potency: 0, offerTo: 'b' }), st(), true)).toEqual({ refused: 'no_potency' });
  });
});

describe('Punkte dazu und natürliche 1', () => {
  it('bis zur Grenze; was nicht passt, zählt nicht', () => {
    expect(gainPoints(st({ points: 1, cap: 2 }))).toEqual({ patch: { inspirationPoints: 2 }, gained: 1 });
    expect(gainPoints(st({ points: 2, cap: 2 }))).toEqual({ patch: { inspirationPoints: 2 }, gained: 0 });
    expect(gainPoints(st({ points: 1 }), -5)).toEqual({ patch: { inspirationPoints: 0 }, gained: -1 });
  });
  it('eine 1 auf dem W20 einer Figur schlägt vor — sonst nicht', () => {
    expect(isNat1Candidate({ nat: 1, expr: '1d20+3', actor: { id: 'a' } })).toBe(true);
    expect(isNat1Candidate({ nat: 20, expr: '1d20', actor: { id: 'a' } })).toBe(false);
    expect(isNat1Candidate({ nat: 1, expr: '1d20' })).toBe(false);
    expect(isNat1Candidate({ nat: 1, expr: '1d6', actor: { id: 'a' } })).toBe(false);
  });
});

describe('Protokoll', () => {
  it('jeder Eintrag hat einen Satz', () => {
    const by = { id: 'u', name: 'GM' };
    const actor = { id: 'a', name: 'Ada' };
    const to = { id: 'b', name: 'Bo' };
    expect(inspirationEventText({ kind: 'spend', campaign: 'k', by, actor, use: 'secondChance' })).toBe('Ada spends inspiration: Second chance.');
    expect(inspirationEventText({ kind: 'offer', campaign: 'k', by, actor, to })).toContain('waiting for the GM');
    expect(inspirationEventText({ kind: 'accept', campaign: 'k', by, actor, to })).toContain('Bo');
    expect(inspirationEventText({ kind: 'award', campaign: 'k', by, actor, points: 1, potency: -1 })).toBe('GM gives Ada +1 inspiration and -1 potency.');
    expect(inspirationEventText({ kind: 'sessionStart', campaign: 'k', by, changes: [] })).toContain('0 characters');
    for (const k of ['veto', 'withdraw', 'nat1', 'nat1Declined', 'rest'] as const) expect(inspirationEventText({ kind: k, campaign: 'k', by, actor, to })).toContain('Ada');
  });
});
