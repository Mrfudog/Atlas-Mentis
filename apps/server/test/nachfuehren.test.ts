/**
 * **Was ist reiner Spielstand?** (#539) — die Erlaubnisliste, nach der der
 * Server nach einem Schreiben nachführt statt neu zu bauen, und das
 * Nachführen einer Zeile im Listenindex.
 */
import { describe, expect, it } from 'vitest';
import { seedRegistry } from '@nw/registry';
import type { Entity } from '@nw/model';
import { NACHFUEHREN_HOECHSTENS, nurSpielstand, spielstandAenderung } from '../src/nachfuehren.js';
import { buildListIndex, patchListIndex } from '../src/liste.js';

const figur = (): Entity => ({
  id: 'pc',
  interfaces: ['Creature'],
  name: 'Rook',
  revision: 3,
  updatedAt: '2026-12-03T20:00:00.000Z',
  components: { Identity: { name: 'Rook' }, Status: { status: 'ready' }, Vitals: { hp: 10 } },
  relations: [
    { id: 'pc~l', type: 'inLayer', to: 'ly', props: {} },
    { id: 'pc~m', type: 'marker', to: 'map', props: { x: 1, y: 1 } },
  ],
} as Entity);
const mit = (e: Entity, k: string, v: unknown): Entity => ({ ...e, components: { ...e.components, [k]: v as Record<string, unknown> } });

describe('nurSpielstand (#539)', () => {
  it('hit points, revision and time are play state', () => {
    const a = figur();
    expect(nurSpielstand(a, { ...mit(a, 'Vitals', { hp: 3, hpTemp: 2 }), revision: 4, updatedAt: '2026-12-03T21:00:00.000Z' } as Entity)).toBe(true);
  });
  it('fog, a session and an encounter card are play state', () => {
    for (const k of ['Map', 'Session', 'SessionState', 'Encounter', 'Party']) {
      expect(nurSpielstand(figur(), mit(figur(), k, { round: 2 })), k).toBe(true);
    }
  });
  it('name, status, visibility, any other card are not', () => {
    const a = figur();
    expect(nurSpielstand(a, mit(a, 'Identity', { name: 'Rook der Zweite' }))).toBe(false);
    expect(nurSpielstand(a, mit(a, 'Status', { status: 'prepared' }))).toBe(false);
    expect(nurSpielstand(a, mit(a, 'Visibility', { audience: 'gm' }))).toBe(false);
    expect(nurSpielstand(a, mit(a, 'Secrets', { secret: ['x'] }))).toBe(false);
    expect(nurSpielstand(a, { ...a, interfaces: ['PlayerCharacter'] })).toBe(false);
    expect(nurSpielstand(a, { ...a, name: 'Anders' })).toBe(false);
  });
  it('a token move (marker props) is play state, a layer mode is not', () => {
    const a = figur();
    const zug = { ...a, relations: a.relations!.map((r) => (r.type === 'marker' ? { ...r, props: { x: 4, y: 2 } } : r)) };
    expect(nurSpielstand(a, zug)).toBe(true);
    const modus = { ...a, relations: a.relations!.map((r) => (r.type === 'inLayer' ? { ...r, props: { mode: 'removes' } } : r)) };
    expect(nurSpielstand(a, modus)).toBe(false);
  });
  it('an edge added, removed or pointed elsewhere is not', () => {
    const a = figur();
    expect(nurSpielstand(a, { ...a, relations: [...a.relations!, { id: 'pc~k', type: 'knownBy', to: 'x', props: {} }] })).toBe(false);
    expect(nurSpielstand(a, { ...a, relations: a.relations!.slice(1) })).toBe(false);
    expect(nurSpielstand(a, { ...a, relations: a.relations!.map((r) => (r.type === 'marker' ? { ...r, to: 'andere' } : r)) })).toBe(false);
  });
  it('another article is never play state of this one', () => {
    expect(nurSpielstand(figur(), { ...figur(), id: 'npc' })).toBe(false);
  });
});

describe('spielstandAenderung (#539)', () => {
  const stand = (n: number) => Array.from({ length: n }, (_, i) => ({ ...figur(), id: `e${i}` }) as Entity);
  it('compares by object: what the repository kept is unchanged', () => {
    const alle = stand(5);
    const vorher = new Map(alle.map((e) => [e.id, e]));
    const nachher = alle.slice();
    nachher[2] = mit(alle[2]!, 'Vitals', { hp: 1 });
    expect([...spielstandAenderung(vorher, nachher)!]).toEqual(['e2']);
    expect(spielstandAenderung(vorher, alle)!.size).toBe(0);
  });
  it('null when an article came or went, or anything else changed', () => {
    const alle = stand(5);
    const vorher = new Map(alle.map((e) => [e.id, e]));
    expect(spielstandAenderung(vorher, alle.slice(1))).toBeNull();
    expect(spielstandAenderung(vorher, [...alle.slice(1), { ...figur(), id: 'neu' }])).toBeNull();
    const umbenannt = alle.slice();
    umbenannt[0] = mit(alle[0]!, 'Identity', { name: 'X' });
    expect(spielstandAenderung(vorher, umbenannt)).toBeNull();
  });
  it('null when a reload made every article new (another process wrote)', () => {
    const alle = stand(NACHFUEHREN_HOECHSTENS + 1);
    const vorher = new Map(alle.map((e) => [e.id, e]));
    expect(spielstandAenderung(vorher, alle.map((e) => structuredClone(e)))).toBeNull();
  });
});

describe('patchListIndex (#539)', () => {
  const ort = (id: string, name: string, extra: Entity['components'] = {}): Entity => ({
    id,
    interfaces: ['Place'],
    name,
    updatedAt: '2026-12-01T00:00:00.000Z',
    components: { Identity: { name }, Status: { status: 'ready' }, ...extra },
    relations: [{ id: `${id}~l`, type: 'inLayer', to: 'ly', props: {} }],
  } as Entity);
  const alle = [ort('a', 'Alpha'), ort('b', 'Beta'), ort('c', 'Gamma')];
  const idx = buildListIndex(seedRegistry, alle);

  it('replaces only the changed row and keeps the order', () => {
    const neu = { ...alle[1]!, components: { ...alle[1]!.components, Status: { status: 'prepared' } } };
    const p = patchListIndex(idx, [neu], new Set(['b']))!;
    expect(p.rows.map((z) => z.id)).toEqual(['a', 'b', 'c']);
    expect(p.rows[1]!.status).toBe('prepared');
    expect(p.rows[0]).toBe(idx.rows[0]);
    /* Der alte Index bleibt, wie er war: wer ihn gerade liest, liest weiter. */
    expect(idx.rows[1]!.status).toBe('ready');
  });
  it('refuses a new name, a row that appears or vanishes, and different edges', () => {
    expect(patchListIndex(idx, [ort('b', 'Bravo')], new Set(['b']))).toBeNull();
    expect(patchListIndex(idx, [], new Set(['b']))).toBeNull();
    expect(patchListIndex(idx, [ort('x', 'Neu')], new Set(['x']))).toBeNull();
    expect(patchListIndex(idx, [{ ...alle[1]!, relations: [] }], new Set(['b']))).toBeNull();
  });
  it('a change the viewer does not see before or after leaves the index as it is', () => {
    const p = patchListIndex(idx, [], new Set(['unsichtbar']))!;
    expect(p.rows).toEqual(idx.rows);
  });
  it('without the builder (an older index) it refuses', () => {
    expect(patchListIndex({ ...idx, bau: undefined }, [alle[0]!], new Set(['a']))).toBeNull();
  });
});
