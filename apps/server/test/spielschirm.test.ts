/**
 * **Play als Sammlung der Dashboards** (D106, REQ-409 vorgeschlagen):
 * `GET /api/play/dashboards` nennt, was die aufgeschalteten Ebenen der
 * laufenden Kampagne bringen — Leitung und Spielerin nebeneinander; eine
 * Ebene, die jemand nicht sieht, bringt ihm nichts. Dazu die Teilebenen:
 * die Leitung schreibt darin, eine neue Sitzung landet im Aufbau, ein
 * neues Board in den Boards, und eine neue Kampagne bekommt beide.
 */
import { describe, expect, it } from 'vitest';
import type { Entity, PlayDashboardEntry } from '@nw/model';
import { tisch } from './hilfen/tisch.js';

let n = 0;
const ebene = (id: string, layer: Record<string, unknown>, extra: Partial<Entity> = {}): Entity => ({
  id,
  interfaces: ['Layer'],
  name: id,
  components: { Identity: { name: id, id: `layer-${++n}`, aliases: [] }, Status: { status: 'ready' }, Layer: { kind: 'pack', ...layer }, ...(extra.components ?? {}) },
  relations: extra.relations ?? [],
});
const teil = (part: string, layer: Record<string, unknown>) =>
  ebene(`ly_camp_a_${part}`, { kind: 'campaign', ...layer }, { relations: [{ id: `ly_camp_a_${part}~layerOf`, type: 'layerOf', to: 'camp_a', props: {} }] });

const kampagnenEbene = ebene('ly_camp_a', { kind: 'campaign', order: 100 });
const buch = ebene('ly_book', { kind: 'book', play: ['crafting'] });
const allee = ebene('ly_alley', { play: ['holdings'] });
const geheim = ebene('ly_secret', { play: ['holdings', 'crafting'] }, { components: { Visibility: { audience: 'gm' } } });
const aussen = ebene('ly_off', { play: ['boards'] });
const aufbau = teil('structure', { order: 98, play: ['story', 'maps'], takes: ['Story', 'Chapter', 'Session', 'Scene'] });
const boards = teil('boards', { order: 97, play: ['boards'], takes: ['Board'] });

const kampagne: Entity = {
  id: 'camp_a',
  interfaces: ['Campaign'],
  name: 'A',
  components: { Identity: { name: 'A', id: 'campaign-1', aliases: [] } },
  relations: [
    ['ly_book', 10],
    ['ly_alley', 20],
    ['ly_secret', 30],
    ['ly_camp_a_boards', 97],
    ['ly_camp_a_structure', 98],
    ['ly_camp_a', 100],
  ].map(([to, order]) => ({ id: `camp_a~${to}`, type: 'activates', to: String(to), props: { order } })),
};
const inL = (id: string, l: string) => ({ id: `${id}~l`, type: 'inLayer', to: l, props: {} });
const art = (id: string, typ: string, name: string, l: string, relations: Entity['relations'] = [], components: Record<string, unknown> = {}): Entity => ({
  id,
  interfaces: [typ],
  name,
  components: { Identity: { name, id: `x-${++n}`, aliases: [] }, Status: { status: 'ready' }, ...components },
  relations: [inL(id, l), ...relations],
});

const artikel: Entity[] = [
  kampagnenEbene, buch, allee, geheim, aussen, aufbau, boards, kampagne,
  art('st_1', 'BuildingStage', 'Smithy I', 'ly_alley'),
  art('p_alley', 'Place', 'Trollskull Alley', 'ly_camp_a'),
  art('p_hidden_street', 'Place', 'Hidden street', 'ly_camp_a', [], { Visibility: { audience: 'gm' } }),
  art('p_smithy', 'Place', 'Smithy', 'ly_camp_a', [
    { id: 's1', type: 'partOf', to: 'p_alley', props: {} },
    { id: 's2', type: 'hasStage', to: 'st_1', props: { level: 1 } },
  ]),
  art('p_den', 'Place', 'Den', 'ly_camp_a', [
    { id: 'd1', type: 'partOf', to: 'p_hidden_street', props: {} },
    { id: 'd2', type: 'hasStage', to: 'st_1', props: { level: 1 } },
  ]),
  /* Ein Ort ohne Gebäude ist keine Strasse für die Übersicht. */
  art('p_empty', 'Place', 'Empty square', 'ly_camp_a'),
];

const konten = {
  Mira: { roles: { camp_a: 'gm' as const } },
  Sela: { roles: { camp_a: 'player' as const } },
  Vera: { admin: true },
};

interface Antwort {
  campaign: { id: string; name: string } | null;
  dashboards: PlayDashboardEntry[];
  holdings?: { id: string; name: string; buildings: number }[];
}

describe('GET /api/play/dashboards', () => {
  it('the GM sees every dashboard the layers in play bring, with the streets for holdings', async () => {
    const t = await tisch({ kampagne: 'camp_a', artikel, konten });
    const a = await t.json<Antwort>('Mira', 'GET', '/api/play/dashboards');
    expect(a.campaign?.id).toBe('camp_a');
    expect(a.dashboards.map((d) => d.key)).toEqual(['story', 'maps', 'boards', 'crafting', 'holdings']);
    expect(a.dashboards.find((d) => d.key === 'holdings')!.layers.map((l) => l.id)).toEqual(['ly_secret', 'ly_alley']);
    /* `ly_off` ist nicht aufgeschaltet: sein Board-Beitrag zählt nicht, die Boards bringt nur die Teilebene. */
    expect(a.dashboards.find((d) => d.key === 'boards')!.layers.map((l) => l.id)).toEqual(['ly_camp_a_boards']);
    expect(a.holdings?.map((h) => h.name)).toEqual(['Hidden street', 'Trollskull Alley']);
  });

  it('a player gets the same Play with less in it: no hidden layer, no hidden street', async () => {
    const t = await tisch({ kampagne: 'camp_a', artikel, konten });
    const a = await t.json<Antwort>('Sela', 'GET', '/api/play/dashboards');
    expect(a.dashboards.map((d) => d.key)).toEqual(['story', 'maps', 'boards', 'crafting', 'holdings']);
    expect(a.dashboards.find((d) => d.key === 'holdings')!.layers.map((l) => l.id)).toEqual(['ly_alley']);
    expect(JSON.stringify(a)).not.toContain('ly_secret');
    expect(a.holdings?.map((h) => h.name)).toEqual(['Trollskull Alley']);
  });

  it('without holdings in play there is no street list, and without sign-in no answer', async () => {
    const ohne = artikel.filter((e) => e.id !== 'ly_alley' && e.id !== 'ly_secret');
    const t = await tisch({ kampagne: 'camp_a', artikel: ohne, konten });
    const a = await t.json<Antwort>('Sela', 'GET', '/api/play/dashboards');
    expect(a.dashboards.map((d) => d.key)).not.toContain('holdings');
    expect(a.holdings).toBeUndefined();
    expect((await t.als(null, 'GET', '/api/play/dashboards')).statusCode).toBe(401);
  });
});

describe('part layers of a campaign', () => {
  it('the GM writes in them; a new session lands in the structure, a new board in the boards', async () => {
    const t = await tisch({ kampagne: 'camp_a', artikel, konten });
    const s = await t.json<{ id: string }>('Mira', 'POST', '/api/entities', { type: 'Session', name: 'Session 12' });
    const sitzung = await t.json<Entity>('Mira', 'GET', `/api/entities/${s.id}`);
    expect(sitzung.relations?.filter((r) => r.type === 'inLayer').map((r) => r.to)).toEqual(['ly_camp_a_structure']);
    const b = await t.json<{ id: string }>('Mira', 'POST', '/api/entities', { type: 'Board', name: 'Clues' });
    const board = await t.json<Entity>('Mira', 'GET', `/api/entities/${b.id}`);
    expect(board.relations?.filter((r) => r.type === 'inLayer').map((r) => r.to)).toEqual(['ly_camp_a_boards']);
    /* Was keine Teilebene nimmt, bleibt in der Ebene der Kampagne. */
    const o = await t.json<{ id: string }>('Mira', 'POST', '/api/entities', { type: 'Place', name: 'Harbour' });
    const ort = await t.json<Entity>('Mira', 'GET', `/api/entities/${o.id}`);
    expect(ort.relations?.filter((r) => r.type === 'inLayer').map((r) => r.to)).toEqual(['ly_camp_a']);
  });

  it('a named layer still wins over the kind', async () => {
    const t = await tisch({ kampagne: 'camp_a', artikel, konten });
    const s = await t.json<{ id: string }>('Mira', 'POST', '/api/entities', {
      type: 'Session',
      name: 'Session 13',
      relations: [{ type: 'inLayer', to: 'ly_camp_a' }],
    });
    const sitzung = await t.json<Entity>('Mira', 'GET', `/api/entities/${s.id}`);
    expect(sitzung.relations?.filter((r) => r.type === 'inLayer').map((r) => r.to)).toEqual(['ly_camp_a']);
  });

  it('a player does not write the part layers', async () => {
    const t = await tisch({ kampagne: 'camp_a', artikel, konten });
    const s = await t.json<{ id: string }>('Sela', 'POST', '/api/entities', { type: 'Session', name: 'My notes' });
    const sitzung = await t.json<Entity>('Mira', 'GET', `/api/entities/${s.id}`);
    expect(sitzung.relations?.filter((r) => r.type === 'inLayer').map((r) => r.to)).not.toContain('ly_camp_a_structure');
  });

  it('a new campaign gets its structure and boards layers, in play and with a manifest', async () => {
    const t = await tisch({ kampagne: 'camp_a', artikel, konten });
    const c = await t.json<{ id: string }>('Vera', 'POST', '/api/campaigns', { name: 'Neue Runde' });
    const neu = await t.json<Entity>('Vera', 'GET', `/api/entities/${c.id}`);
    const auf = (neu.relations ?? []).filter((r) => r.type === 'activates').map((r) => r.to);
    expect(auf).toEqual(expect.arrayContaining([`ly_${c.id}`, `ly_${c.id}_structure`, `ly_${c.id}_boards`]));
    const s = await t.json<Entity>('Vera', 'GET', `/api/entities/ly_${c.id}_structure`);
    expect(s.relations?.find((r) => r.type === 'layerOf')?.to).toBe(c.id);
    expect((s.components?.['Layer'] as { play?: string[] }).play).toEqual(['story', 'maps']);
  });
});
