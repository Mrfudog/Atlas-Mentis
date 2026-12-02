import { describe, expect, it } from 'vitest';
import {
  REFERENCE_WEEKLY_INCOME,
  baseCostOf,
  buildingRows,
  economyRulesOf,
  entityName,
  estimatedDays,
  estimatedWorkers,
  hasStageBase,
  ledgerOf,
  roundGold,
  settlementOf,
  stageBaseOf,
  stageEconomy,
  type Entity,
} from '../src/index.js';

/* REQ-413, D117: ein Geldniveau je Kampagne, Grundwerte an der Stufe, gezeigt wird Grundwert × Faktor. */

const kampagne = (weeklyIncome?: unknown): Entity => ({ id: 'c', interfaces: ['Campaign'], name: 'C', components: { Campaign: weeklyIncome === undefined ? {} : { weeklyIncome } }, relations: [] });

describe('Geldniveau der Kampagne', () => {
  it('ohne Angabe, mit 0, negativ oder Unsinn gilt Faktor 1', () => {
    for (const w of [undefined, 0, -50, 'viel', null, Number.NaN]) expect(economyRulesOf(kampagne(w))).toEqual({ weeklyIncome: null, factor: 1 });
    expect(economyRulesOf(null)).toEqual({ weeklyIncome: null, factor: 1 });
  });

  it('der Faktor ist Einkommen ÷ Bezugsniveau', () => {
    expect(economyRulesOf(kampagne(REFERENCE_WEEKLY_INCOME)).factor).toBe(1);
    expect(economyRulesOf(kampagne(50))).toEqual({ weeklyIncome: 50, factor: 0.1 });
    expect(economyRulesOf(kampagne(2000)).factor).toBe(4);
  });
});

describe('Runden', () => {
  it('rundet auf Beträge, die man am Tisch sagt', () => {
    expect(roundGold(0.123)).toBe(0.12);
    expect(roundGold(7.25)).toBe(7.3);
    expect(roundGold(72.5)).toBe(73);
    expect(roundGold(144.9)).toBe(145);
    expect(roundGold(1449)).toBe(1450);
    expect(roundGold(14490)).toBe(14500);
    expect(roundGold(-72.4)).toBe(-72);
    expect(roundGold(0)).toBe(0);
    expect(roundGold(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe('Grundwerte einer Stufe', () => {
  it('liest nur Zahlen, und Preis, Leute, Tage nie negativ', () => {
    expect(stageBaseOf({ gold: 500, workers: 2, days: 3, wealth: -2, morale: '1', food: Number.NaN, housing: -1 })).toEqual({ gold: 500, workers: 2, days: 3, wealth: -2 });
    expect(stageBaseOf(undefined)).toEqual({});
    expect(hasStageBase({})).toBe(false);
    expect(hasStageBase(undefined)).toBe(false);
    expect(hasStageBase({ morale: 0 })).toBe(true);
  });

  it('eine Folgestufe ohne Grundpreis kostet die Hälfte der ersten', () => {
    expect(baseCostOf({ gold: 300 }, 2, { gold: 1000 })).toBe(300);
    expect(baseCostOf({}, 2, { gold: 1000 })).toBe(500);
    expect(baseCostOf({}, 1, { gold: 1000 })).toBeUndefined();
    expect(baseCostOf({}, 3)).toBeUndefined();
  });

  it('schätzt Tage und Leute aus dem Grundpreis', () => {
    expect([estimatedDays(50), estimatedDays(500), estimatedDays(1000), estimatedDays(2500), estimatedDays(0)]).toEqual([1, 3, 4, 6, 1]);
    expect([estimatedWorkers(50), estimatedWorkers(500), estimatedWorkers(1600), estimatedWorkers(20000)]).toEqual([1, 2, 3, 12]);
  });
});

describe('die Formel', () => {
  const bezug = economyRulesOf(kampagne());
  const arm = economyRulesOf(kampagne(50));

  it('am Bezugsniveau gilt der Grundwert, wie er dasteht', () => {
    expect(stageEconomy({ gold: 1450, workers: 3, days: 5, wealth: 2 }, bezug)).toEqual({
      price: 1450, labour: 290, material: 1160, weeks: 2.9, days: 5, workers: 3, yield: 200, payback: 7.3,
    });
  });

  it('skaliert Gold, nicht Zeit und Leute', () => {
    expect(stageEconomy({ gold: 1450, workers: 3, days: 5, wealth: 2 }, arm)).toEqual({
      price: 145, labour: 29, material: 116, weeks: 2.9, days: 5, workers: 3, yield: 20, payback: 7.3,
    });
  });

  it('der Lohn ist mindestens 200 gp am Bezugsniveau und höchstens der Preis', () => {
    expect(stageEconomy({ gold: 500 }, bezug)).toMatchObject({ price: 500, labour: 200, material: 300, estimated: true, days: 3, workers: 2 });
    expect(stageEconomy({ gold: 50 }, bezug)).toMatchObject({ price: 50, labour: 50, material: 0 });
    expect(stageEconomy({ gold: 50 }, arm)).toMatchObject({ price: 5, labour: 5, material: 0 });
  });

  it('negativer Reichtum ist Unterhalt, ohne Rückfluss', () => {
    expect(stageEconomy({ gold: 1000, wealth: -3 }, arm)).toMatchObject({ price: 100, upkeep: 30 });
    expect(stageEconomy({ gold: 1000, wealth: -3 }, arm)).not.toHaveProperty('payback');
    expect(stageEconomy({ wealth: 5 }, bezug)).toEqual({ yield: 500 });
  });

  it('ohne Grundpreis: nur was dasteht; ganz ohne Werte nichts', () => {
    expect(stageEconomy({ days: 2, workers: 1 }, bezug)).toEqual({ days: 2, workers: 1 });
    expect(stageEconomy({}, bezug)).toBeNull();
    expect(stageEconomy({ wealth: 0 }, bezug)).toBeNull();
    expect(stageEconomy({}, arm, 2, { gold: 1300 })).toMatchObject({ price: 65 });
  });
});

describe('Siedlungswerte und Hauptbuch', () => {
  const stufe = (id: string, name: string, card: Record<string, unknown>): Entity => ({ id, interfaces: ['BuildingStage'], name, components: { BuildingStage: card }, relations: [] });
  const s1 = stufe('s1', 'Smithy I', { gold: 1450, workers: 3, days: 5, jobs: 4, wealth: 2 });
  const s2 = stufe('s2', 'Smithy II', {});
  const h1 = stufe('h1', 'House I', { gold: 500, housing: 6, wealth: -2 });
  const strasse: Entity = { id: 'p', interfaces: ['Place'], name: 'Street', components: {}, relations: [] };
  const haus = (id: string, name: string, stage: number, stufen: [string, number][]): Entity => ({
    id, interfaces: ['Place'], name, components: { Place: { stage } },
    relations: [{ id: `${id}p`, type: 'partOf', to: 'p', props: {} }, ...stufen.map(([to, level]) => ({ id: `${id}${to}`, type: 'hasStage', to, props: { level } }))],
  });
  const schmiede = haus('b1', 'Forge', 1, [['s1', 1], ['s2', 2]]);
  const wohnhaus = haus('b2', 'House', 1, [['h1', 1]]);
  const alle = new Map([s1, s2, h1, schmiede, wohnhaus].map((e) => [e.id, e]));
  const get = (id: string) => alle.get(id);

  it('zählt je Gebäude die erreichte Stufe', () => {
    const r = economyRulesOf(kampagne(100));
    expect(settlementOf([{ housing: 6, wealth: -2 }, { jobs: 4, wealth: 2, food: -1, morale: 1 }, undefined, {}], [100, undefined, 45], r)).toEqual({
      buildings: 2, housing: 6, jobs: 4, food: -1, morale: 1, wealth: 0, perWeek: 0, planned: 145,
    });
  });

  it('ohne Geldniveau rechnet buildingRows nichts dazu', () => {
    const { rows } = buildingRows(strasse, [schmiede, wohnhaus], get, entityName);
    expect(rows[0]!.next).not.toHaveProperty('economy');
    expect(rows[0]!.current).toMatchObject({ base: { gold: 1450 } });
  });

  it('mit Geldniveau: Preis der nächsten Stufe aus der Hälfte der ersten, Hauptbuch darüber', () => {
    const r = economyRulesOf(kampagne(100));
    const { rows } = buildingRows(strasse, [schmiede, wohnhaus], get, entityName, new Map(), new Map(), new Map(), r);
    const forge = rows.find((x) => x.id === 'b1')!;
    expect(forge.next!.economy).toMatchObject({ price: 145, labour: 40, material: 105, weeks: 1.5 });
    expect(forge.current!.economy).toMatchObject({ price: 290, yield: 40 });
    const buch = ledgerOf(rows, r);
    expect(buch.totals).toEqual({ buildings: 2, housing: 6, jobs: 4, food: 0, morale: 0, wealth: 0, perWeek: 0, planned: 145 });
    expect(buch.rows.find((x) => x.id === 'b1')).toMatchObject({ perWeek: 40, next: { name: 'Smithy II', level: 2, price: 145 } });
    expect(buch.rows.find((x) => x.id === 'b2')).toEqual({ id: 'b2', name: 'House', stage: 1, perWeek: -40 });
    expect(buch.factor).toBe(0.2);
  });
});
