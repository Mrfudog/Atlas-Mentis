/**
 * **Das Token steht, der Statblock nicht** (SV-1 b, REQ-405, Leitung
 * 2.12.2026): ein Statblock ist Spielenden verborgen (Vorgabe `gm`), sein
 * Token auf einer freigegebenen Karte aber nicht — Lage, Grösse und Name
 * nach Kartenregel; Werte, Würfe und der Artikel selbst bleiben bei der
 * Leitung. Eine ausdrücklich verborgene Kreatur und ein Marker mit
 * `hidden` verschwinden weiter. Leitung und Spielerin nebeneinander.
 */
import { describe, expect, it } from 'vitest';
import type { Entity, Relation } from '@nw/model';
import { tisch } from './hilfen/tisch.js';

const imLayer = (id: string): Relation => ({ id: `${id}~l`, type: 'inLayer', to: 'ly_k', props: {} });
const art = (id: string, type: string, name: string, extra: Record<string, unknown> = {}, relations: Relation[] = []): Entity => ({
  id,
  interfaces: [type],
  name,
  components: { Identity: { name, id: `${type.toLowerCase()}-${id}`, aliases: [] }, ...extra },
  relations: [imLayer(id), ...relations],
});
const marker = (id: string, to: string, x: number, props: Record<string, unknown> = {}): Relation => ({ id, type: 'marker', to, props: { x, y: 0.5, ...props } });

async function aufbau() {
  return tisch({
    kampagne: 'camp_k',
    artikel: [
      { id: 'ly_k', interfaces: ['Layer'], name: 'K', components: { Identity: { name: 'K', id: 'layer-1', aliases: [] } }, relations: [] },
      art('camp_k', 'Campaign', 'Runde', {}, [{ id: 'a1', type: 'activates', to: 'ly_k', props: { order: 5 } }]),
      art('pc', 'PlayerCharacter', 'Rook'),
      /* Ein eingelesenes Monster: das Token zeigt direkt auf den Statblock (T-390). */
      art('sb_oger', 'Statblock', 'Ogre', { Statblock: { size: 'large', hp: 59 }, Image: { image: 'as_oger' } }),
      /* Eine Kreatur mit eigenem, verborgenem Statblock. */
      art('cr_wolf', 'Creature', 'Wolf'),
      art('sb_wolf', 'Statblock', 'Wolf stats', { Statblock: { size: 'medium', hp: 11, token: 'as_wolf' } }, [{ id: 'bw', type: 'belongsTo', to: 'cr_wolf', props: {} }]),
      art('cr_geheim', 'Creature', 'Lurker', { Visibility: { audience: 'gm' } }),
      art('karte', 'Map', 'Keller', { Image: { image: 'as_keller' } }, [
        marker('m_oger', 'sb_oger', 0.1),
        marker('m_wolf', 'cr_wolf', 0.3),
        marker('m_geheim', 'cr_geheim', 0.5),
        marker('m_versteckt', 'sb_oger', 0.7, { hidden: true }),
        marker('m_pc', 'pc', 0.9, { kind: 'party' }),
      ]),
    ],
    konten: { Mira: { roles: { camp_k: 'gm' } }, Sela: { roles: { camp_k: 'player' }, actorIds: ['pc'] } },
  });
}
type T = Awaited<ReturnType<typeof aufbau>>;
const markerIds = async (t: T, wer: string) =>
  ((await t.json<Entity>(wer, 'GET', '/api/entities/karte')).relations ?? []).filter((r) => r.type === 'marker').map((r) => r.id).sort();

describe('Statblock-Token ohne Statblock (SV-1 b)', () => {
  it('der Statblock ist der Spielerin verborgen, der Leitung nicht', async () => {
    const t = await aufbau();
    expect((await t.als('Sela', 'GET', '/api/entities/sb_oger')).statusCode).toBe(404);
    expect((await t.als('Sela', 'GET', '/api/entities/sb_wolf')).statusCode).toBe(404);
    expect((await t.als('Mira', 'GET', '/api/entities/sb_oger')).statusCode).toBe(200);
  });

  it('auf der Karte steht sein Token; die verborgene Kreatur und der versteckte Marker nicht', async () => {
    const t = await aufbau();
    expect(await markerIds(t, 'Sela')).toEqual(['m_oger', 'm_pc', 'm_wolf']);
    expect(await markerIds(t, 'Mira')).toEqual(['m_geheim', 'm_oger', 'm_pc', 'm_versteckt', 'm_wolf']);
  });

  it('der Kartenkontext bringt Name, Bild und Grösse — keine Werte', async () => {
    const t = await aufbau();
    const k = await t.json<{ targets: Record<string, Record<string, unknown>> }>('Sela', 'GET', '/api/maps/karte/context');
    expect(k.targets['sb_oger']).toMatchObject({ name: 'Ogre', type: 'Statblock', image: 'as_oger', size: 'large' });
    /* Die Kreatur bekommt Tokenbild und Grösse aus ihrem verborgenen Statblock. */
    expect(k.targets['cr_wolf']).toMatchObject({ name: 'Wolf', image: 'as_wolf', size: 'medium' });
    expect(k.targets['cr_geheim']).toBeUndefined();
    const roh = JSON.stringify(k);
    expect(roh).not.toContain('"hp"');
    expect(roh).not.toContain('Wolf stats');
  });
});
