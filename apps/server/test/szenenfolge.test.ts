/**
 * **Der Ablauf einer Sitzung** (REQ-402): `PUT /api/entities/:id/flow`
 * schreibt Rang, Gruppe und „optional" an die `partOf`-Kanten der Szenen —
 * Leitung ja, Spielerin nein, und was die Spielerin nicht sieht, gibt es
 * für sie nicht.
 */
import { describe, expect, it } from 'vitest';
import type { Entity } from '@nw/model';
import { tisch } from './hilfen/tisch.js';
import { leseAblauf } from '../src/szenenfolge.js';

const fertig = { Status: { status: 'ready' } };
const art = (eid: string, typ: string, name: string, nr: string, rel: { type: string; to: string; props?: Record<string, unknown> }[] = [], mehr: Record<string, unknown> = {}): Entity => ({
  id: eid,
  name,
  interfaces: [typ],
  components: { Identity: { name, id: nr, aliases: [] }, ...fertig, ...mehr },
  relations: [{ id: `${eid}~in`, type: 'inLayer', to: 'ly_camp_a', props: {} }, ...rel.map((r, i) => ({ id: `${eid}~${i}`, props: {}, ...r }))],
});

const BESTAND = (): Entity[] => [
  { id: 'ly_camp_a', name: 'Runde A', interfaces: ['Layer'], components: { Identity: { name: 'Runde A', id: 'layer-0001', aliases: [] }, ...fertig, Layer: { kind: 'campaign', order: 50 } }, relations: [] },
  { id: 'camp_a', name: 'Aus Nebel wacht', interfaces: ['Campaign'], components: { Identity: { name: 'Aus Nebel wacht', id: 'campaign-0001', aliases: [] }, ...fertig }, relations: [{ id: 'camp_a~ac', type: 'activates', to: 'ly_camp_a', props: { order: 10 } }, { id: 'camp_a~in', type: 'inLayer', to: 'ly_camp_a', props: {} }] },
  art('arc_1', 'Arc', 'Wasserfest', 'arc-0001'),
  art('ses_10', 'Session', 'Session 10', 'session-0010'),
  /* Szenen sind seit REQ-405 Leitung (SB-3 a); diese zeigt sich der Spielerin ausdrücklich. */
  art('sc_a', 'Scene', 'Ankunft', 'scene-0001', [{ type: 'partOf', to: 'arc_1', props: { rank: 3 } }, { type: 'partOf', to: 'ses_10' }], { Visibility: { audience: 'public' } }),
  art('sc_gilde', 'Scene', 'Gilde', 'scene-0002', [{ type: 'partOf', to: 'ses_10' }], { Visibility: { audience: 'public' } }),
  art('sc_geheim', 'Scene', 'Das Treffen', 'scene-0003', [{ type: 'partOf', to: 'ses_10' }], { Visibility: { audience: 'gm' } }),
  art('sc_lose', 'Scene', 'Lose', 'scene-0004'),
];

const konten = { Basil: { roles: { camp_a: 'gm' as const } }, Sela: { roles: { camp_a: 'player' as const } } };
const kante = (e: Entity | undefined, zu: string) => e?.relations?.find((r) => r.type === 'partOf' && r.to === zu)?.props;

describe('PUT /api/entities/:id/flow (REQ-402)', () => {
  it('die Leitung ordnet um und gruppiert; die übrigen Kanten bleiben', async () => {
    const t = await tisch({ artikel: BESTAND(), kampagne: 'camp_a', konten });
    const r = await t.als('Basil', 'PUT', '/api/entities/ses_10/flow', {
      payload: { items: [{ id: 'sc_gilde', group: 'Faction scenes', optional: true }, { id: 'sc_geheim', group: 'Faction scenes', optional: true }, { id: 'sc_a' }] },
    });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().written).toHaveLength(3);
    expect(kante(await t.repo.getEntity('sc_gilde'), 'ses_10')).toEqual({ rank: 10, group: 'Faction scenes', optional: true });
    expect(kante(await t.repo.getEntity('sc_a'), 'ses_10')).toEqual({ rank: 30 });
    expect(kante(await t.repo.getEntity('sc_a'), 'arc_1')).toEqual({ rank: 3 });
    /* Zweimal dasselbe schreibt nichts. */
    const noch = await t.als('Basil', 'PUT', '/api/entities/ses_10/flow', {
      payload: { items: [{ id: 'sc_gilde', group: 'Faction scenes', optional: true }, { id: 'sc_geheim', group: 'Faction scenes', optional: true }, { id: 'sc_a' }] },
    });
    expect(noch.json().written).toEqual([]);
  });

  it('die Spielerin darf nicht, und die verborgene Szene gibt es für sie nicht', async () => {
    const t = await tisch({ artikel: BESTAND(), kampagne: 'camp_a', konten });
    const verborgen = await t.als('Sela', 'PUT', '/api/entities/ses_10/flow', { payload: { items: [{ id: 'sc_geheim' }, { id: 'sc_a' }] } });
    expect(verborgen.statusCode).toBe(404);
    const r = await t.als('Sela', 'PUT', '/api/entities/ses_10/flow', { payload: { items: [{ id: 'sc_gilde' }, { id: 'sc_a' }] } });
    expect(r.statusCode).toBe(403);
    expect(r.json().error).toMatch(/game master/);
    expect(kante(await t.repo.getEntity('sc_gilde'), 'ses_10')).toEqual({});
  });

  it('ohne Anmeldung 401, ein Teil ohne Kante 400, Unsinn 400', async () => {
    const t = await tisch({ artikel: BESTAND(), kampagne: 'camp_a', konten });
    expect((await t.als(null, 'PUT', '/api/entities/ses_10/flow', { payload: { items: [{ id: 'sc_a' }] } })).statusCode).toBe(401);
    const lose = await t.als('Basil', 'PUT', '/api/entities/ses_10/flow', { payload: { items: [{ id: 'sc_lose' }] } });
    expect(lose.statusCode).toBe(400);
    expect(lose.json().error).toMatch(/Lose/);
    expect((await t.als('Basil', 'PUT', '/api/entities/ses_10/flow', { payload: { items: [] } })).statusCode).toBe(400);
    expect((await t.als('Basil', 'PUT', '/api/entities/nix/flow', { payload: { items: [{ id: 'sc_a' }] } })).statusCode).toBe(404);
  });
});

describe('leseAblauf', () => {
  it('prüft Liste, Ids, Doppel und Gruppe', () => {
    expect(leseAblauf(null)).toMatch(/items/);
    expect(leseAblauf({ items: [{}] })).toMatch(/id/);
    expect(leseAblauf({ items: [{ id: 'a' }, { id: 'a' }] })).toMatch(/zweimal/);
    expect(leseAblauf({ items: [{ id: 'a', group: 3 }] })).toMatch(/Text/);
    expect(leseAblauf({ items: [{ id: 'a', group: 'G', optional: true, x: 1 }] })).toEqual([{ id: 'a', group: 'G', optional: true }]);
  });
});
