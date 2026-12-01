/**
 * Stapel teilen und zusammenführen (Basil, 01.12.2026): `splitHeld`,
 * `sameKindHeld`, `mergeHeld`.
 */
import { describe, expect, it } from 'vitest';
import { mergeHeld, sameKindHeld, splitHeld } from '../src/inventory';
import type { Entity, Relation } from '../src/types';

const holds = (id: string, to: string, props: Record<string, unknown> = {}): Relation => ({ id, type: 'holds', to, props });
const item = (id: string, extra: Partial<Entity> = {}): Entity => ({ id, interfaces: ['Item'], name: id, components: {}, relations: [], ...extra });
const stueck = (id: string, vorlage: string, components: Entity['components'] = {}): Entity =>
  item(id, { components, relations: [{ id: `${id}~i`, type: 'instanceOf', to: vorlage, props: {} }] });

describe('splitHeld', () => {
  const liste = [holds('a', 'pfeil', { qty: 20, gx: 1, gy: 2, rot: 90, tier: 'pack' }), holds('b', 'seil')];

  it('takes n off onto a new edge without a place, the rest stays where it lay', () => {
    const r = splitHeld(liste, 'a', 5, 'neu');
    expect(Array.isArray(r)).toBe(true);
    const [alt, neu, seil] = r as Relation[];
    expect(alt).toMatchObject({ id: 'a', props: { qty: 15, gx: 1, gy: 2, rot: 90 } });
    expect(neu).toEqual({ id: 'neu', type: 'holds', to: 'pfeil', props: { qty: 5, tier: 'pack' } });
    expect(seil?.id).toBe('b');
  });

  it('keeps a piece unstowed when it was', () => {
    const r = splitHeld([holds('a', 'x', { qty: 3, unstowed: true })], 'a', 1, 'n') as Relation[];
    expect(r[1]?.props).toEqual({ qty: 1, unstowed: true, tier: 'pack' });
  });

  it('refuses nothing to split, too many, reserved, worn and missing', () => {
    expect(splitHeld([holds('a', 'x')], 'a', 1, 'n')).toEqual({ refused: 'qty' });
    expect(splitHeld([holds('a', 'x', { qty: 3 })], 'a', 3, 'n')).toEqual({ refused: 'qty' });
    expect(splitHeld([holds('a', 'x', { qty: 3 })], 'a', 0, 'n')).toEqual({ refused: 'qty' });
    expect(splitHeld([holds('a', 'x', { qty: 3 })], 'a', Number.NaN, 'n')).toEqual({ refused: 'qty' });
    expect(splitHeld([holds('a', 'x', { qty: 3, reservedFor: 'auftrag' })], 'a', 1, 'n')).toEqual({ refused: 'reserved' });
    expect(splitHeld([holds('a', 'x', { qty: 3, slot: 'neck1' })], 'a', 1, 'n')).toEqual({ refused: 'worn' });
    expect(splitHeld([holds('a', 'x', { qty: 3 })], 'b', 1, 'n')).toEqual({ refused: 'missing' });
  });
});

describe('sameKindHeld and mergeHeld', () => {
  const bestand = new Map<string, Entity>([
    ['pfeil', item('pfeil')],
    ['p1', stueck('p1', 'pfeil')],
    ['p2', stueck('p2', 'pfeil')],
    ['magisch', stueck('magisch', 'pfeil', { Item: { rarity: 'rare' } })],
    ['seil', item('seil')],
  ]);

  it('knows the same item, plain pieces of one template, and the template with its plain piece', () => {
    expect(sameKindHeld(holds('a', 'pfeil'), holds('b', 'pfeil'), bestand)).toBe(true);
    expect(sameKindHeld(holds('a', 'p1'), holds('b', 'p2'), bestand)).toBe(true);
    expect(sameKindHeld(holds('a', 'pfeil'), holds('b', 'p1'), bestand)).toBe(true);
  });

  it('does not stack a piece with something of its own, another item, reserved or worn ones, or one edge with itself', () => {
    expect(sameKindHeld(holds('a', 'p1'), holds('b', 'magisch'), bestand)).toBe(false);
    expect(sameKindHeld(holds('a', 'pfeil'), holds('b', 'seil'), bestand)).toBe(false);
    expect(sameKindHeld(holds('a', 'pfeil', { reservedFor: 'x' }), holds('b', 'pfeil'), bestand)).toBe(false);
    expect(sameKindHeld(holds('a', 'pfeil'), holds('b', 'pfeil', { slot: 'neck1' }), bestand)).toBe(false);
    expect(sameKindHeld(holds('a', 'pfeil'), holds('a', 'pfeil'), bestand)).toBe(false);
    expect(sameKindHeld(holds('a', 'fehlt'), holds('b', 'p1'), bestand)).toBe(false);
  });

  it('adds up the counts into the target, which keeps its place', () => {
    const liste = [holds('a', 'pfeil', { qty: 5 }), holds('b', 'pfeil', { qty: 12, gx: 0, gy: 0 })];
    const r = mergeHeld(liste, 'a', 'b', bestand);
    expect(r).toEqual({ relations: [holds('b', 'pfeil', { qty: 17, gx: 0, gy: 0 })], leftover: null });
  });

  it('names the left-over piece when two pieces of one template merge', () => {
    const r = mergeHeld([holds('a', 'p1'), holds('b', 'p2', { qty: 2 })], 'a', 'b', bestand);
    expect(r).toEqual({ relations: [holds('b', 'p2', { qty: 3 })], leftover: 'p1' });
  });

  it('refuses different items and missing edges', () => {
    expect(mergeHeld([holds('a', 'pfeil'), holds('b', 'seil')], 'a', 'b', bestand)).toEqual({ refused: 'different' });
    expect(mergeHeld([holds('a', 'pfeil')], 'a', 'b', bestand)).toEqual({ refused: 'missing' });
  });
});
