/**
 * Ebenengruppe und Ort als Filter der Liste (REQ-404): `@layer:<gruppe>`
 * nimmt die Ebenen der Gruppe, `@in:<ort>` was an diesem Ort oder an einem
 * Ort darin steht — damit die Zählungen „Layer group“, „Location“ und
 * „Region“ in die Liste springen können. Gesiebt wie jede Liste.
 */
import { describe, expect, it } from 'vitest';
import type { Entity } from '@nw/model';
import { tisch } from './hilfen/tisch.js';

const id = (n: string, i: number) => ({ Identity: { name: n, id: `x-${String(i).padStart(4, '0')}`, aliases: [] } });
const ebene = (eid: string, name: string, i: number, mehr: Partial<Entity> = {}): Entity => ({
  id: eid,
  interfaces: ['Layer'],
  name,
  components: id(name, i),
  relations: [],
  ...mehr,
});
const inEbene = (eid: string, l: string) => ({ id: `${eid}~l`, type: 'inLayer', to: l, props: {} });
const ort = (eid: string, name: string, i: number, teilVon?: string, mehr: Record<string, unknown> = {}): Entity => ({
  id: eid,
  interfaces: ['Place'],
  name,
  components: { ...id(name, i), ...mehr },
  relations: [inEbene(eid, 'ly_a'), ...(teilVon ? [{ id: `${eid}~p`, type: 'partOf', to: teilVon, props: {} }] : [])],
});

const artikel: Entity[] = [
  ebene('ly_gruppe', 'Books', 1, { components: { ...id('Books', 1), Layer: { kind: 'group' } } }),
  ebene('ly_a', 'Book A', 2, { relations: [{ id: 'ly_a~g', type: 'partOf', to: 'ly_gruppe', props: {} }] }),
  ebene('ly_b', 'Book B', 3),
  {
    id: 'camp',
    interfaces: ['Campaign'],
    name: 'Table',
    components: id('Table', 4),
    relations: [
      { id: 'c1', type: 'activates', to: 'ly_a', props: { order: 5 } },
      { id: 'c2', type: 'activates', to: 'ly_b', props: { order: 6 } },
    ],
  },
  ort('pl_kueste', 'Coast', 5),
  ort('pl_stadt', 'Town', 6, 'pl_kueste'),
  ort('pl_hafen', 'Harbour', 7, 'pl_stadt'),
  ort('pl_wald', 'Forest', 8),
  ort('pl_gruft', 'Crypt', 9, 'pl_stadt', { Visibility: { audience: 'gm' } }),
  { id: 'it_b', interfaces: ['Item'], name: 'Rope', components: id('Rope', 10), relations: [inEbene('it_b', 'ly_b')] },
];

async function aufbau() {
  return tisch({ kampagne: 'camp', artikel, konten: { Mira: { roles: { camp: 'gm' } }, Sela: { roles: { camp: 'player' } } } });
}
const ids = async (t: Awaited<ReturnType<typeof aufbau>>, wer: string, f: string, mehr = '') =>
  (await t.json<{ rows: { id: string }[]; facets: { named?: Record<string, string> } }>(wer, 'GET', `/api/list?limit=100&f=${encodeURIComponent(f)}${mehr}`)).rows.map((r) => r.id);

describe('/api/list: Ebenengruppe und Ort (REQ-404)', () => {
  it('@layer mit einer Gruppe nimmt ihre Ebenen', async () => {
    const t = await aufbau();
    const mit = await ids(t, 'Mira', '@layer:ly_gruppe', '&type=Place');
    expect(mit).toContain('pl_hafen');
    expect(await ids(t, 'Mira', '@layer:ly_gruppe', '&type=Item')).toEqual([]);
    expect(await ids(t, 'Mira', '@layer:ly_b', '&type=Item')).toEqual(['it_b']);
  });
  it('@in nimmt den Ort darin, transitiv, nicht den Ort selbst', async () => {
    const t = await aufbau();
    const kueste = await ids(t, 'Mira', '@in:pl_kueste');
    expect(kueste.sort()).toEqual(['pl_gruft', 'pl_hafen', 'pl_stadt']);
    expect(await ids(t, 'Mira', '@in:pl_hafen')).toEqual([]);
    expect(await ids(t, 'Mira', '@in:pl_wald')).toEqual([]);
  });
  it('die Spielerin sieht über @in nur, was sie ohnehin sieht', async () => {
    const t = await aufbau();
    const sela = await ids(t, 'Sela', '@in:pl_kueste');
    expect(sela).not.toContain('pl_gruft');
  });
  it('nennt die gewählten Orte für den Chip, nur Sichtbares', async () => {
    const t = await aufbau();
    const r = await t.json<{ facets: { named?: Record<string, string> } }>('Mira', 'GET', `/api/list?f=${encodeURIComponent('@in:pl_kueste|pl_gibtsnicht')}`);
    expect(r.facets.named).toEqual({ pl_kueste: 'Coast' });
  });
});
