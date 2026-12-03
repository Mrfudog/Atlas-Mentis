/**
 * **Kostenmodell für Gebäude** (REQ-417, D117): die Besitzübersicht rechnet
 * jeden Preis aus Grundwert × Geldniveau der laufenden Kampagne; das
 * Hauptbuch (Siedlungswerte, Rechnung je Ausbau) bekommt nur die Leitung.
 */
import { describe, expect, it } from 'vitest';
import type { BuildingRow, Entity, Ledger } from '@nw/model';
import { tisch } from './hilfen/tisch.js';

const ebene: Entity = { id: 'ly_a', interfaces: ['Layer'], name: 'A', components: { Identity: { name: 'A', id: 'layer-1', aliases: [] }, Layer: { order: 10 } }, relations: [] };
const kampagne = (weeklyIncome?: number): Entity => ({
  id: 'camp_a', interfaces: ['Campaign'], name: 'A',
  components: { Identity: { name: 'A', id: 'campaign-1', aliases: [] }, ...(weeklyIncome === undefined ? {} : { Campaign: { weeklyIncome } }) },
  relations: [{ id: 'camp_a~a', type: 'activates', to: 'ly_a', props: { order: 10 } }],
});
let n = 0;
const art = (id: string, typ: string, name: string, components: Record<string, unknown> = {}, relations: Entity['relations'] = []): Entity => ({
  id, interfaces: [typ], name,
  components: { Identity: { name, id: `k-${++n}`, aliases: [] }, Status: { status: 'ready' }, ...components },
  relations: [{ id: `${id}~l`, type: 'inLayer', to: 'ly_a', props: {} }, ...relations],
});

const artikel = (weeklyIncome?: number): Entity[] => [
  ebene,
  kampagne(weeklyIncome),
  art('st_s1', 'BuildingStage', 'Smithy I', { BuildingStage: { bonus: 'Metal +1', gold: 1450, workers: 3, days: 5, jobs: 4, wealth: 2 } }),
  art('st_s2', 'BuildingStage', 'Smithy II', { BuildingStage: { bonus: 'Metal +2' } }),
  art('st_h1', 'BuildingStage', 'House I', { BuildingStage: { gold: 500, housing: 6, wealth: -2 } }),
  art('st_h2', 'BuildingStage', 'House II', { BuildingStage: { gold: 400, housing: 10, wealth: -3 }, Visibility: { audience: 'gm' } }),
  art('p_street', 'Place', 'Mill Street'),
  art('p_smithy', 'Shop', 'The Anvil', { Place: { stage: 1 } }, [
    { id: 's1', type: 'partOf', to: 'p_street', props: { rank: 1 } },
    { id: 's2', type: 'hasStage', to: 'st_s1', props: { level: 1 } },
    { id: 's3', type: 'hasStage', to: 'st_s2', props: { level: 2 } },
  ]),
  art('p_house', 'Place', 'Row house', { Place: { stage: 1 } }, [
    { id: 'h1', type: 'partOf', to: 'p_street', props: { rank: 2 } },
    { id: 'h2', type: 'hasStage', to: 'st_h1', props: { level: 1 } },
    { id: 'h3', type: 'hasStage', to: 'st_h2', props: { level: 2 } },
  ]),
];

const aufbau = (weeklyIncome?: number) =>
  tisch({ kampagne: 'camp_a', artikel: artikel(weeklyIncome), konten: { Mira: { roles: { camp_a: 'gm' } }, Sela: { roles: { camp_a: 'player' } } } });

interface Uebersicht {
  rows: BuildingRow[];
  economy: { weeklyIncome: number | null; factor: number };
  ledger?: Ledger;
}

describe('Kostenmodell in der Besitzübersicht (REQ-417)', () => {
  it('ohne Geldniveau: die Grundwerte, wie sie dastehen', async () => {
    const t = await aufbau();
    const u = await t.json<Uebersicht>('Mira', 'GET', '/api/places/p_street/holdings');
    expect(u.economy).toEqual({ weeklyIncome: null, factor: 1 });
    const schmiede = u.rows.find((r) => r.id === 'p_smithy')!;
    /* Stufe 2 ohne eigenen Grundpreis: die Hälfte der ersten. */
    expect(schmiede.next!.economy).toMatchObject({ price: 725, labour: 200, material: 525 });
    expect(u.rows.find((r) => r.id === 'p_house')!.next!.economy).toMatchObject({ price: 400, upkeep: 300 });
  });

  it('mit Geldniveau: Gold skaliert, Tage und Leute nicht; die Leitung liest das Hauptbuch', async () => {
    const t = await aufbau(50);
    const u = await t.json<Uebersicht>('Mira', 'GET', '/api/places/p_street/holdings');
    expect(u.economy).toEqual({ weeklyIncome: 50, factor: 0.1 });
    const schmiede = u.rows.find((r) => r.id === 'p_smithy')!;
    expect(schmiede.next!.economy).toMatchObject({ price: 73, weeks: 1.5 });
    expect(schmiede.current!.economy).toMatchObject({ price: 145, days: 5, workers: 3, yield: 20 });
    expect(u.ledger!.totals).toEqual({ buildings: 2, housing: 6, jobs: 4, food: 0, morale: 0, wealth: 0, perWeek: 0, planned: 113 });
    expect(u.ledger!.rows.map((r) => [r.name, r.perWeek, r.next?.price])).toEqual([
      ['The Anvil', 20, 73],
      ['Row house', -20, 40],
    ]);
  });

  it('die Spielerin: dieselben Preise, kein Hauptbuch, und keine Stufe, die sie nicht sieht', async () => {
    const t = await aufbau(50);
    const u = await t.json<Uebersicht>('Sela', 'GET', '/api/places/p_street/holdings');
    expect(u.ledger).toBeUndefined();
    expect(u.economy.factor).toBe(0.1);
    expect(u.rows.find((r) => r.id === 'p_smithy')!.next!.economy).toMatchObject({ price: 73 });
    /* House II ist nur für die Leitung: für die Spielerin ist das Haus fertig ausgebaut. */
    expect(u.rows.find((r) => r.id === 'p_house')!.next).toBeUndefined();
  });
});
