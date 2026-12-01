/**
 * **Vorgabe je Art und Freigabe je Ebene** (REQ-405) über die Routen: ein
 * Statblock ist für die Spielerin verborgen, der ihrer Figur nicht; die
 * Leitung setzt eine Ebene auf Loaded, Released oder All, und eine
 * genauere Regel geht vor. Leitung und Spielerin nebeneinander.
 */
import { describe, expect, it } from 'vitest';
import type { Entity } from '@nw/model';
import { tisch } from './hilfen/tisch.js';

const kante = (id: string, type: string, to: string) => ({ id, type, to, props: {} });
function artikel(id: string, typ: string, ebene: string, kanten: Entity['relations'] = []): Entity {
  return { id, interfaces: [typ], name: id, components: { Identity: { name: id, id, aliases: [] } }, relations: [kante(`${id}~l`, 'inLayer', ebene), ...(kanten ?? [])] };
}
const ebene = (id: string): Entity => ({ id, interfaces: ['Layer'], name: id, components: { Identity: { name: id, id, aliases: [] } }, relations: [] });
const runde: Entity = {
  id: 'camp_nebel',
  interfaces: ['Campaign'],
  name: 'Nebelwacht',
  components: { Identity: { name: 'Nebelwacht', id: 'campaign-0001', aliases: [] } },
  relations: [
    { id: 'a1', type: 'activates', to: 'ly_kampagne', props: { order: 5 } },
    { id: 'a2', type: 'activates', to: 'ly_mm', props: { order: 1 } },
  ],
};

async function aufbau() {
  const t = await tisch({
    kampagne: 'camp_nebel',
    artikel: [
      ebene('ly_kampagne'),
      ebene('ly_mm'),
      runde,
      artikel('pc', 'PlayerCharacter', 'ly_kampagne'),
      artikel('pc_sb', 'Statblock', 'ly_kampagne', [kante('b1', 'belongsTo', 'pc')]),
      artikel('wolf', 'Creature', 'ly_mm'),
      { ...artikel('wolf_sb', 'Statblock', 'ly_mm', [kante('b2', 'belongsTo', 'wolf')]), components: { Identity: { name: 'wolf_sb', id: 'wolf_sb', aliases: [] }, Image: { image: 'https://bilder.test/wolf.png' } } },
    ],
    konten: { Mira: { roles: { camp_nebel: 'gm' } }, Sela: { roles: { camp_nebel: 'player' }, actorIds: ['pc'] } },
  });
  /* Die Vorgabe des Statblocks entscheidet die Leitung (der Seed setzt nur
     die Ausnahme): hier eingeschaltet, wie sie sie einschalten würde. */
  const reg = await t.repo.getRegistry();
  await t.repo.putRegistryPart('interfaces', { ...reg.interfaces, Statblock: { ...reg.interfaces['Statblock']!, defaultAudience: 'gm' } });
  return t;
}
type T = Awaited<ReturnType<typeof aufbau>>;
const statblocks = async (t: T, wer: string) =>
  (await t.json<{ rows: { id: string }[] }>(wer, 'GET', '/api/list?limit=50&type=Statblock')).rows.map((r) => r.id).sort();
const regel = (t: T, body: object) => t.als('Mira', 'PUT', '/api/campaigns/camp_nebel/visibility/rules', { payload: body });

describe('Vorgabe je Art (REQ-405)', () => {
  it('Statblocks sind für die Spielerin verborgen, der ihrer Figur nicht; die Leitung sieht alle', async () => {
    const t = await aufbau();
    expect(await statblocks(t, 'Sela')).toEqual(['pc_sb']);
    expect(await statblocks(t, 'Mira')).toEqual(['pc_sb', 'wolf_sb']);
    expect((await t.als('Sela', 'GET', '/api/entities/wolf_sb')).statusCode).toBe(404);
    expect((await t.als('Sela', 'GET', '/api/entities/wolf')).statusCode).toBe(200);
  });

  it('das Bild der Kreatur kommt aus ihrem Statblock, auch wenn der verborgen ist', async () => {
    const t = await aufbau();
    const zeilen = (await t.json<{ rows: { id: string; image?: string }[] }>('Sela', 'GET', '/api/list?limit=50&type=Creature')).rows;
    expect(zeilen.find((z) => z.id === 'wolf')?.image).toBe('https://bilder.test/wolf.png');
  });

  it('ein neu angelegter Statblock trägt keine Stufe und bleibt bei der Leitung', async () => {
    const t = await aufbau();
    const neu = await t.json<{ id: string; components: Record<string, Record<string, unknown> | undefined> }>('Mira', 'POST', '/api/entities', {
      type: 'Statblock',
      name: 'Ogre stats',
      fields: { 'Status.status': 'ready' },
    });
    expect(neu.components['Visibility']?.['audience']).toBeUndefined();
    expect((await t.als('Sela', 'GET', `/api/entities/${neu.id}`)).statusCode).toBe(404);
    expect((await t.als('Mira', 'GET', `/api/entities/${neu.id}`)).statusCode).toBe(200);
  });
});

describe('Freigabe je Ebene (REQ-405)', () => {
  it('All gibt auch die Statblocks frei, Loaded nimmt alles, null setzt zurück', async () => {
    const t = await aufbau();
    expect((await regel(t, { id: 'layer:ly_mm', release: 'all' })).statusCode).toBe(200);
    expect(await statblocks(t, 'Sela')).toEqual(['pc_sb', 'wolf_sb']);
    await regel(t, { id: 'layer:ly_mm', release: 'loaded' });
    expect((await t.als('Sela', 'GET', '/api/entities/wolf')).statusCode).toBe(404);
    await regel(t, { id: 'layer:ly_mm', release: null });
    expect((await t.als('Sela', 'GET', '/api/entities/wolf')).statusCode).toBe(200);
    expect(await statblocks(t, 'Sela')).toEqual(['pc_sb']);
  });

  it('eine genauere Regel nach Art geht vor', async () => {
    const t = await aufbau();
    await regel(t, { id: 'layer:ly_mm', release: 'all' });
    await regel(t, { id: 'layer:ly_mm|type:Statblock', audience: 'gm' });
    expect(await statblocks(t, 'Sela')).toEqual(['pc_sb']);
  });

  it('release gilt nur an einer Ebene und nur mit einer der drei Stufen', async () => {
    const t = await aufbau();
    expect((await regel(t, { id: 'type:Statblock', release: 'all' })).statusCode).toBe(400);
    expect((await regel(t, { id: 'layer:ly_mm', release: 'everything' })).statusCode).toBe(400);
  });
});
