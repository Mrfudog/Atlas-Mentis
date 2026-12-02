/**
 * **Ausbau eines Gebäudes** (T-479): die Gruppe schlägt vor, die Leitung
 * bestätigt und baut aus, die Spielerin sieht Stufe, Bonus und Kosten und
 * setzt nichts. Die Karte trägt je Marker ein Abzeichen.
 */
import { describe, expect, it } from 'vitest';
import type { Entity } from '@nw/model';
import { tisch } from './hilfen/tisch.js';

const ebene: Entity = { id: 'ly_a', interfaces: ['Layer'], name: 'A', components: { Identity: { name: 'A', id: 'layer-1', aliases: [] }, Layer: { order: 10 } }, relations: [] };
const kampagne: Entity = {
  id: 'camp_a', interfaces: ['Campaign'], name: 'A', components: { Identity: { name: 'A', id: 'campaign-1', aliases: [] } },
  relations: [{ id: 'camp_a~a', type: 'activates', to: 'ly_a', props: { order: 10 } }],
};
const inA = (id: string) => ({ id: `${id}~l`, type: 'inLayer', to: 'ly_a', props: {} });
const regel = (id: string, name: string, text: string, extra: Partial<Entity> = {}): Entity => ({
  id, interfaces: ['Rule'], name,
  components: { Identity: { name, id: `rule-${id}`, aliases: [] }, Status: { status: 'ready' }, Rule: { kind: 'upgrade' }, Description: { description: text }, ...(extra.components ?? {}) },
  relations: [inA(id), ...(extra.relations ?? [])],
});

const artikel: Entity[] = [
  ebene,
  kampagne,
  regel('r_s1', 'Smithy I', '+1 on metal crafting checks'),
  regel('r_s2', 'Smithy II', '+2 on metal crafting checks'),
  regel('r_smithy', 'Smithy', 'A forge.', {
    relations: [
      { id: 'sm~1', type: 'hasStage', to: 'r_s1', props: { level: 1 } },
      { id: 'sm~2', type: 'hasStage', to: 'r_s2', props: { level: 2, cost: '725 gp' } },
    ],
  }),
  regel('r_shop', 'General store', 'Everyday goods.'),
  regel('r_den', 'Thieves den', 'Secret.', { components: { Visibility: { audience: 'gm' } } }),
  {
    id: 'p_lot', interfaces: ['Place'], name: 'Empty warehouse',
    components: { Identity: { name: 'Empty warehouse', id: 'place-1', aliases: [] }, Status: { status: 'ready' } },
    relations: [
      inA('p_lot'),
      { id: 'lot~1', type: 'buildOption', to: 'r_smithy', props: { cost: '1450 gp' } },
      { id: 'lot~2', type: 'buildOption', to: 'r_shop', props: {} },
      { id: 'lot~3', type: 'buildOption', to: 'r_den', props: {} },
    ],
  },
  {
    id: 'p_inn', interfaces: ['Place'], name: 'Inn',
    components: { Identity: { name: 'Inn', id: 'place-2', aliases: [] }, Status: { status: 'ready' }, Place: { stage: 1 } },
    relations: [
      inA('p_inn'),
      { id: 'inn~1', type: 'hasStage', to: 'r_s1', props: { level: 1, yield: '+2 gp an evening' } },
      { id: 'inn~2', type: 'hasStage', to: 'r_s2', props: { level: 2, cost: '500 gp', yield: '+5 gp an evening' } },
    ],
  },
  {
    id: 'm_alley', interfaces: ['Map'], name: 'Alley',
    components: { Identity: { name: 'Alley', id: 'map-1', aliases: [] }, Status: { status: 'ready' }, Map: {} },
    relations: [
      inA('m_alley'),
      { id: 'mk1', type: 'marker', to: 'p_lot', props: { x: 0.2, y: 0.2, kind: 'static' } },
      { id: 'mk2', type: 'marker', to: 'p_inn', props: { x: 0.5, y: 0.5, kind: 'static' } },
    ],
  },
];

async function aufbau() {
  return tisch({
    kampagne: 'camp_a',
    artikel,
    konten: { Mira: { roles: { camp_a: 'gm' } }, Sela: { roles: { camp_a: 'player' } }, Fremd: { roles: {} } },
  });
}

interface Dev {
  stage: number;
  open: boolean;
  options: { rule: string; name: string; cost?: string }[];
  current?: { level: number; bonus?: string; yield?: string };
  next?: { level: number; cost?: string };
  business?: { id: string; name: string };
  proposal?: { option: string; by: string };
  may: { decide: boolean; propose: boolean };
}
const dev = async (t: Awaited<ReturnType<typeof aufbau>>, wer: string, id: string) =>
  (await t.json<{ refs: { development?: Dev } }>(wer, 'GET', `/api/entities/${id}`)).refs.development;

describe('Ausbau eines Gebäudes (T-479)', () => {
  it('die Spielerin sieht die sichtbaren Optionen und darf vorschlagen, nicht bestätigen', async () => {
    const t = await aufbau();
    const d = (await dev(t, 'Sela', 'p_lot'))!;
    expect(d.open).toBe(true);
    expect(d.options.map((o) => o.name)).toEqual(['Smithy', 'General store']);
    expect(d.may).toEqual({ decide: false, propose: true });
    const l = (await dev(t, 'Mira', 'p_lot'))!;
    expect(l.options.map((o) => o.name)).toContain('Thieves den');
    expect(l.may.decide).toBe(true);
  });

  it('Vorschlag der Gruppe, Bestätigung der Leitung, danach Stufe 1 mit den Stufen des Betriebs', async () => {
    const t = await aufbau();
    const v = await t.als('Sela', 'POST', '/api/places/p_lot/development/propose', { payload: { option: 'r_smithy' } });
    expect(v.statusCode).toBe(201);
    /* Vorschlagen schreibt nichts am Ort. */
    expect((await t.repo.getEntity('p_lot'))!.components['Place']).toBeUndefined();
    expect((await dev(t, 'Mira', 'p_lot'))!.proposal).toMatchObject({ option: 'r_smithy', by: 'Sela' });

    expect((await t.als('Sela', 'POST', '/api/places/p_lot/development/choose', { payload: { option: 'r_smithy' } })).statusCode).toBe(403);
    const c = await t.als('Mira', 'POST', '/api/places/p_lot/development/choose', { payload: { option: 'r_smithy' } });
    expect(c.statusCode).toBe(200);
    const d = (await dev(t, 'Sela', 'p_lot'))!;
    expect(d).toMatchObject({ stage: 1, open: false, business: { id: 'r_smithy', name: 'Smithy' } });
    expect(d.current?.bonus).toBe('+1 on metal crafting checks');
    expect(d.next).toMatchObject({ level: 2, cost: '725 gp' });
    expect(d.options).toEqual([]);
    /* Noch einmal wählen geht nicht. */
    expect((await t.als('Mira', 'POST', '/api/places/p_lot/development/choose', { payload: { option: 'r_shop' } })).statusCode).toBe(409);
  });

  it('eine verborgene Option schlägt die Spielerin nicht vor; eine fremde Option lehnt der Server ab', async () => {
    const t = await aufbau();
    expect((await t.als('Sela', 'POST', '/api/places/p_lot/development/propose', { payload: { option: 'r_den' } })).statusCode).toBe(400);
    const r = await t.als('Mira', 'POST', '/api/places/p_lot/development/choose', { payload: { option: 'r_s1' } });
    expect(r.statusCode).toBe(400);
    expect(r.json().error).toMatch(/build option/);
  });

  it('ohne Rolle am Tisch kein Vorschlag', async () => {
    const t = await aufbau();
    const r = await t.als('Fremd', 'POST', '/api/places/p_lot/development/propose', { payload: { option: 'r_shop' } });
    expect([403, 404]).toContain(r.statusCode);
  });

  it('das Gasthaus: Ertrag je Stufe, Ausbau nur durch die Leitung, dann keine Stufe mehr', async () => {
    const t = await aufbau();
    const d = (await dev(t, 'Sela', 'p_inn'))!;
    expect(d.current).toMatchObject({ level: 1, yield: '+2 gp an evening' });
    expect(d.next).toMatchObject({ level: 2, cost: '500 gp' });
    expect((await t.als('Sela', 'POST', '/api/places/p_inn/development/upgrade')).statusCode).toBe(403);
    expect((await t.als('Mira', 'POST', '/api/places/p_inn/development/upgrade')).statusCode).toBe(200);
    expect((await dev(t, 'Sela', 'p_inn'))!.current).toMatchObject({ level: 2, yield: '+5 gp an evening' });
    const r = await t.als('Mira', 'POST', '/api/places/p_inn/development/upgrade');
    expect(r.statusCode).toBe(409);
    expect(r.json().error).toMatch(/no further stage/);
  });

  it('die Karte trägt je Marker ein Abzeichen', async () => {
    const t = await aufbau();
    const m = await t.json<{ refs: { stages?: Record<string, string> } }>('Sela', 'GET', '/api/entities/m_alley');
    expect(m.refs.stages).toEqual({ p_lot: 'Lot', p_inn: 'Stage 1' });
  });

  it('ein Ort ohne Ausbau bekommt nichts mit', async () => {
    const t = await aufbau();
    expect(await dev(t, 'Sela', 'r_shop')).toBeUndefined();
  });
});
