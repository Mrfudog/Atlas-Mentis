/**
 * Gruppenpool als Vorgabe und seine Instanz (T-491): die Instanz liest die
 * Vorgabe darunter, ein am Tisch gewürfelter Pool gilt als Pool, und der
 * Zuschlag je Figur wirkt am Bogen — gerechnet beim Lesen (D8).
 */
import { describe, expect, it } from 'vitest';
import {
  abilityAdjustmentOf,
  abilityMethodOf,
  abilityMethodText,
  assignmentProblem,
  assignScore,
  characterStats,
  fixedPool,
  genericAbilityMethod,
  GENERIC_ABILITY_METHODS,
  methodAdjustment,
  scoredWithOf,
  withScoredWith,
  type Entity,
} from '../src/index.js';

const methode = (k: Record<string, unknown>): Entity => ({
  id: 'm_anw',
  interfaces: ['AbilityMethod'],
  name: 'Session zero pool',
  components: { Identity: { name: 'Session zero pool', id: 'abilitymethod-0001' }, AbilityMethod: k },
  relations: [],
});
const ANW = methode({
  method: 'roll',
  template: 'group-pool',
  scores: [18, 15, 13, 11, 11, 10],
  adjustments: { 'Best rolls': 1, 'Worst rolls': -1, Leer: 0 },
});
const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

describe('the generic methods (T-491)', () => {
  it('offers the two defaults, rolling, and the group pool', () => {
    expect(GENERIC_ABILITY_METHODS.map((m) => m.id)).toEqual(['standard-array', 'point-buy', 'roll', 'group-pool']);
    expect(genericAbilityMethod('group-pool')).toMatchObject({ method: 'roll', dice: '4d6kh3', count: 6, scope: 'party', builtIn: true });
    expect(genericAbilityMethod('nope')).toBeUndefined();
    expect(genericAbilityMethod(7)).toBeUndefined();
  });

  it('describes the group pool as shared', () => {
    expect(abilityMethodText(genericAbilityMethod('group-pool')!)).toBe('Roll 6× 4d6kh3 once for the whole party; every character assigns the same scores.');
  });
});

describe('an instance reads its template underneath (T-491)', () => {
  it('takes dice, count and scope from the template and keeps its own scores', () => {
    const m = abilityMethodOf(ANW)!;
    expect(m).toMatchObject({ id: 'm_anw', method: 'roll', dice: '4d6kh3', count: 6, scope: 'party', template: 'group-pool', scores: [18, 15, 13, 11, 11, 10] });
    expect(m.builtIn).toBeUndefined();
    /* Ein Zuschlag von 0 ist keiner. */
    expect(m.adjustments).toEqual({ 'Best rolls': 1, 'Worst rolls': -1 });
    expect(abilityMethodText(m)).toBe(
      'Everyone assigns the scores 18, 15, 13, 11, 11, 10, rolled at the table once for the whole party. Adjustments per character: Best rolls +1, Worst rolls -1.',
    );
  });

  it('needs no method of its own when the template names one', () => {
    expect(abilityMethodOf(methode({ template: 'point-buy' }))).toMatchObject({ method: 'pointBuy', budget: 27, count: 6, template: 'point-buy' });
  });

  it('lets its own fields win over the template', () => {
    expect(abilityMethodOf(methode({ template: 'group-pool', dice: '3d6', count: 7, scope: 'character' }))).toMatchObject({
      dice: '3d6',
      count: 7,
      scope: 'character',
    });
  });

  it('is no method without one and without a template', () => {
    expect(abilityMethodOf(methode({ template: 'unknown' }))).toBeUndefined();
    expect(abilityMethodOf(methode({ adjustments: [1, 2] }))?.adjustments).toBeUndefined();
  });
});

describe('a pool rolled at the table (T-491)', () => {
  it('counts the scores of a roll method as its pool', () => {
    expect(fixedPool(abilityMethodOf(ANW)!)).toEqual({ values: [18, 15, 13, 11, 11, 10], rolls: [] });
    expect(fixedPool(genericAbilityMethod('group-pool')!)).toBeUndefined();
    expect(fixedPool(genericAbilityMethod('standard-array')!)).toBeUndefined();
  });

  it('checks an assignment against that pool, each score once', () => {
    const m = abilityMethodOf(ANW)!;
    const gut = { str: 18, dex: 15, con: 13, int: 11, wis: 11, cha: 10 };
    expect(assignmentProblem(gut, ABILITIES, m)).toBeNull();
    expect(assignmentProblem({ ...gut, cha: 11 }, ABILITIES, m)).toBe('Use each score exactly once.');
    /* Getauscht statt gedoppelt, auch ohne mitgegebenen Pool. */
    expect(assignScore(gut, ABILITIES, 'cha', 18, m)).toMatchObject({ cha: 18, str: 10 });
  });
});

describe('the adjustment per character (T-491)', () => {
  const figur = (props?: Record<string, unknown>): Entity => ({
    id: 'pc_kynric',
    interfaces: ['PlayerCharacter'],
    name: 'Kynric',
    components: { Identity: { name: 'Kynric', id: 'playercharacter-0001' } },
    relations: props ? [{ id: 'pc_kynric~scoredWith', type: 'scoredWith', to: 'm_anw', props }] : [],
  });
  const sb: Entity = {
    id: 'sb_kynric',
    interfaces: ['Statblock'],
    name: 'Kynric',
    components: { Abilities: { str: 15, dex: 10, con: 13, int: 11, wis: 11, cha: 18 } },
    relations: [{ id: 'b', type: 'belongsTo', to: 'pc_kynric', props: {} }],
  };
  const byId = new Map([[ANW.id, ANW]]);

  it('reads the named adjustment and nothing else', () => {
    const m = abilityMethodOf(ANW);
    expect(methodAdjustment(m, 'Best rolls')).toBe(1);
    expect(methodAdjustment(m, 'Other')).toBeUndefined();
    expect(methodAdjustment(undefined, 'Best rolls')).toBeUndefined();
    expect(methodAdjustment(m, undefined)).toBeUndefined();
  });

  it('sets and replaces the edge, and drops it for a built-in method', () => {
    const e = withScoredWith(figur(), { method: 'm_anw', adjustment: 'Best rolls', ability: 'cha' });
    expect(scoredWithOf(e)).toEqual({ method: 'm_anw', adjustment: 'Best rolls', ability: 'cha' });
    const ohne = withScoredWith(e, { method: 'm_anw' });
    expect(ohne.relations).toHaveLength(1);
    expect(scoredWithOf(ohne)).toEqual({ method: 'm_anw' });
    /* Ein Attribut ohne Zuschlag sagt nichts. */
    expect(withScoredWith(e, { method: 'm_anw', ability: 'str' }).relations?.[0]?.props).toEqual({});
    expect(withScoredWith(e, { method: 'point-buy' }).relations).toEqual([]);
    expect(withScoredWith(e, null).relations).toEqual([]);
  });

  it('adds the adjustment on the sheet with its source', () => {
    const f = figur({ adjustment: 'Best rolls', ability: 'cha' });
    expect(abilityAdjustmentOf(f, byId)).toEqual({ ability: 'cha', value: 1, method: 'm_anw', name: 'Best rolls' });
    const s = characterStats(f, sb, byId);
    expect(s.abilities.cha.value).toBe(19);
    expect(s.abilities.cha.parts).toContainEqual({ kind: 'bonus', value: 1, source: 'm_anw', via: 'scoredWith', note: 'Best rolls' });
    expect(characterStats(figur({ adjustment: 'Worst rolls', ability: 'str' }), sb, byId).abilities.str.value).toBe(14);
  });

  it('adds nothing without an ability, an unknown name, or a missing method', () => {
    expect(abilityAdjustmentOf(figur({ adjustment: 'Best rolls' }), byId)).toBeUndefined();
    expect(abilityAdjustmentOf(figur({ adjustment: 'Gone', ability: 'cha' }), byId)).toBeUndefined();
    expect(abilityAdjustmentOf(figur({ adjustment: 'Best rolls', ability: 'cha' }), new Map())).toBeUndefined();
    expect(characterStats(figur(), sb, byId).abilities.cha.value).toBe(18);
  });
});
