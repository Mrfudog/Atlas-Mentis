import { describe, expect, it } from 'vitest';
import { seedRegistry } from '@nw/registry';
import { collectionGroups, collectionHits, collectionView, edgeGroups, flowProps, withFlowProps } from '../src/collection.js';
import { incomingIndex } from '../src/viewScope.js';
import { RegistrySchema, validateEntity } from '../src/validate.js';
import type { Entity, LayoutElement } from '../src/types.js';

/**
 * **Der Ablauf einer Sitzung** (REQ-402): die Szenen in der Reihenfolge an
 * der `partOf`-Kante, in Gruppen („Faction scenes", optional), und eine
 * reine Rechnung für die neue Reihenfolge nach dem Ziehen.
 */
const id = (name: string, nr: string) => ({ Identity: { name, id: nr, aliases: [] } });
const teil = (to: string, props?: Record<string, unknown>) => ({ id: `r-${Math.random()}`, type: 'partOf', to, ...(props ? { props } : {}) });
const sz = (key: string, name: string, props?: Record<string, unknown>): Entity => ({
  id: key,
  interfaces: ['Scene'],
  components: id(name, `scene-${key}`),
  relations: [teil('ses', props)],
});
const ses: Entity = { id: 'ses', interfaces: ['Session'], components: id('Session 10', 'session-0010') };
const a = sz('a', 'Ankunft', { rank: 10 });
const b = sz('b', 'Bote', { rank: 30 });
const f1 = sz('f1', 'Gilde', { rank: 20, group: 'Faction scenes', optional: true });
const f2 = sz('f2', 'Wacht', { rank: 25, group: 'Faction scenes', optional: true });
const ohne = sz('z', 'Ohne Rang');
const alle = [ses, a, b, f1, f2, ohne];
const rueck = incomingIndex(alle);
const m = new Map(alle.map((e) => [e.id, e]));
const ctx = { get: (x: string) => m.get(x), incoming: (x: string) => rueck.get(x) ?? [] };
const el: LayoutElement = { id: 'se-contains', el: 'collection', path: [{ relation: 'partOf', dir: 'in' }], show: 'flow', sort: { by: 'rank' }, groupBy: 'group' };

describe('Ablauf: Ordnung nach Rang an der Kante', () => {
  it('ordnet nach rank, ohne Rang hinten', () => {
    const hits = collectionHits(seedRegistry, ses, el, ctx);
    expect(hits.map((h) => h.entity.id)).toEqual(['a', 'f1', 'f2', 'b', 'z']);
  });
  it('liest einen Rang auch als Text, und Unsinn als keinen', () => {
    const x = sz('x', 'X', { rank: '5' });
    const y = sz('y', 'Y', { rank: 'abc' });
    const r = incomingIndex([ses, x, y]);
    const mm = new Map([ses, x, y].map((e) => [e.id, e]));
    const hits = collectionHits(seedRegistry, ses, el, { get: (k) => mm.get(k), incoming: (k) => r.get(k) ?? [] });
    expect(hits.map((h) => h.entity.id)).toEqual(['x', 'y']);
  });
});

describe('Ablauf: Gruppen an der Kante', () => {
  it('Gruppe an der Stelle ihres ersten Treffers, optional nur wenn alle es sagen', () => {
    const hits = collectionHits(seedRegistry, ses, el, ctx);
    const g = collectionGroups(seedRegistry, hits, el);
    expect(g.map((x) => [x.label, x.hits.map((h) => h.entity.id), !!x.optional])).toEqual([
      ['', ['a'], false],
      ['Faction scenes', ['f1', 'f2'], true],
      ['', ['b', 'z'], false],
    ]);
  });
  it('eine Gruppe mit einem festen Mitglied ist nicht optional', () => {
    const g = edgeGroups([
      { entity: a, props: { group: 'G', optional: true } },
      { entity: b, props: { group: ' G ' } },
    ]);
    expect(g).toHaveLength(1);
    expect(g[0]!.optional).toBe(false);
  });
  it('leer gibt keine Gruppe', () => {
    expect(edgeGroups([])).toEqual([]);
  });
  it('ein Ablauf zeigt Zeilen (overview)', () => {
    expect(collectionView(seedRegistry, el, 'Scene')).toBe('overview');
  });
});

describe('Ablauf: neue Reihenfolge', () => {
  it('rank in Zehnerschritten, Gruppe und optional nur wo gesetzt', () => {
    const p = flowProps([{ id: 'b' }, { id: 'a', group: ' Faction scenes ', optional: true }, { id: 'z', group: '' }]);
    expect([...p.entries()]).toEqual([
      ['b', { rank: 10 }],
      ['a', { rank: 20, group: 'Faction scenes', optional: true }],
      ['z', { rank: 30 }],
    ]);
  });
  it('ändert nur die Kante zur Sitzung und behält ihre übrigen Eigenschaften', () => {
    const e: Entity = { ...a, relations: [{ id: 'k1', type: 'partOf', to: 'arc', props: { rank: 3 } }, { id: 'k2', type: 'partOf', to: 'ses', props: { rank: 10, note: 'x', group: 'alt' } }] };
    const neu = withFlowProps(e, 'ses', { rank: 40 })!;
    expect(neu.relations![0]).toEqual(e.relations![0]);
    expect(neu.relations![1]!.props).toEqual({ rank: 40, note: 'x' });
  });
  it('ohne Kante oder ohne Änderung: null', () => {
    expect(withFlowProps(a, 'anders', { rank: 10 })).toBeNull();
    expect(withFlowProps(a, 'ses', { rank: 10 })).toBeNull();
  });
});

describe('Ablauf: Schema', () => {
  it('Register nimmt show flow/board, groupBy group und fold', () => {
    const r = structuredClone(seedRegistry);
    r.interfaces['Session']!.views = { full: [{ ...el, fold: true, text: 'Scenes' }, { id: 'b', el: 'collection', show: 'board', path: [{ relation: 'partOf', dir: 'in' }] }] };
    expect(RegistrySchema.safeParse(r).success).toBe(true);
  });
  it('die partOf-Kante trägt Gruppe und optional', () => {
    const e: Entity = { ...f1, interfaces: ['Scene'] };
    const fehler = validateEntity(seedRegistry, e).filter((i) => /relation|prop/i.test(i.code));
    expect(fehler).toEqual([]);
  });
});
