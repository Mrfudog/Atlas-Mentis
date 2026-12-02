import { describe, expect, it } from 'vitest';
import {
  alleyOf,
  buildingRows,
  applyTavernConditions,
  bookCoins,
  leftOverOf,
  moveUnstowedToParty,
  cooks,
  downtimeStaff,
  entertains,
  serves,
  tavernCondition,
  tavernConditionIds,
  developmentOf,
  entityName,
  inventoriesOf,
  ownersOf,
  reachedStages,
  requirementsMet,
  resourcesOf,
  staffOf,
  stockOf,
  tavernAccount,
  tavernWeek,
  tavernWithStaff,
  withStock,
  type Entity,
} from '../src/index.js';

/* REQ-400: Besitzübersicht, Ausbaustufen als Artikel, Abend der Taverne. */

const stufe = (id: string, name: string, card: Record<string, unknown> = {}, relations: Entity['relations'] = []): Entity => ({
  id,
  interfaces: ['BuildingStage'],
  name,
  components: { BuildingStage: card, Description: { description: `${name} text` } },
  relations,
});

const holz: Entity = { id: 'i-wood', interfaces: ['Item'], name: 'Unit of Lumber', components: {}, relations: [] };
const stein: Entity = { id: 'i-stone', interfaces: ['Item'], name: 'Unit of Stone', components: {}, relations: [] };
const geheim: Entity = { id: 'i-secret', interfaces: ['Item'], name: 'Hidden ore', components: {}, relations: [] };

const s1 = stufe('st-1', 'Smithy I', { bonus: 'Metal +1' });
const s2 = stufe('st-2', 'Smithy II', { bonus: 'Metal +2', gold: 725, requirements: 'Standing friendly with the owners.' }, [
  { id: 'n1', type: 'needs', to: 'i-wood', props: { qty: 10 } },
  { id: 'n2', type: 'needs', to: 'i-stone', props: { qty: 5 } },
  { id: 'n3', type: 'needs', to: 'i-wood', props: { qty: 2 } },
  { id: 'n4', type: 'needs', to: 'i-secret', props: { qty: 1 } },
  { id: 'q1', type: 'requires', to: 'st-mason', props: { note: 'a mason in the street' } },
]);
const mason1 = stufe('st-mason', 'Mason I', { bonus: 'Stone +1' });
const pflaster = stufe('st-pave', 'Paving', { gold: 600 }, [{ id: 'q2', type: 'requires', to: 'st-mason', props: {} }]);

const allee: Entity = { id: 'p-alley', interfaces: ['Place'], name: 'Alley', components: {}, relations: [] };
const schmiede: Entity = {
  id: 'p-smithy',
  interfaces: ['Shop'],
  name: 'Steam and Steel',
  components: { Place: { stage: 1 } },
  relations: [
    { id: 'a1', type: 'partOf', to: 'p-alley', props: { rank: 3 } },
    { id: 'a2', type: 'hasStage', to: 'st-1', props: { level: 1 } },
    { id: 'a3', type: 'hasStage', to: 'st-2', props: { level: 2 } },
    { id: 'a4', type: 'shopkeeper', to: 'c-embric', props: {} },
  ],
};
const schreiner: Entity = {
  id: 'p-carp',
  interfaces: ['Shop'],
  name: 'Bent Nail',
  components: { Place: { stage: 3 } },
  relations: [
    { id: 'b1', type: 'partOf', to: 'p-alley', props: { rank: 2 } },
    { id: 'b2', type: 'hasStage', to: 'st-1', props: { level: 1 } },
    { id: 'b3', type: 'ownedBy', to: 'c-renaer', props: { share: 'the building' } },
    { id: 'b4', type: 'shopkeeper', to: 'c-tally', props: {} },
  ],
};
const taverne: Entity = {
  id: 'p-tavern',
  interfaces: ['Tavern'],
  name: 'Trollskull',
  components: { Place: { stage: 0 }, Tavern: { cook: 0, drinks: 1, appeal: 20, reputation: 1 } },
  relations: [
    { id: 't1', type: 'partOf', to: 'p-alley', props: { rank: 1 } },
    { id: 't2', type: 'ownedBy', to: 'party', props: {} },
  ],
};
const kanal: Entity = { id: 'p-sewer', interfaces: ['Place'], name: 'Sewer access', components: {}, relations: [{ id: 'k1', type: 'partOf', to: 'p-alley', props: { rank: 7 } }] };
const leute: Entity[] = ['c-embric', 'c-renaer', 'c-tally'].map((id) => ({ id, interfaces: ['Creature'], name: id.slice(2), components: {}, relations: [] }));
const gruppe: Entity = { id: 'party', interfaces: ['Party'], name: 'The party', components: {}, relations: [] };
const zhent: Entity = { id: 'f-zhent', interfaces: ['Faction'], name: 'Zhentarim', components: {}, relations: [] };

const alle = new Map([s1, s2, mason1, pflaster, holz, stein, geheim, allee, schmiede, schreiner, taverne, kanal, gruppe, zhent, ...leute].map((e) => [e.id, e]));
const get = (id: string) => alle.get(id);
const sichtbar = (id: string) => (id === 'i-secret' ? undefined : alle.get(id));

describe('tavernAccount (Akt 3 - Taverne)', () => {
  it('rechnet den ersten Abend wie im Rechenbeispiel von TSA-1', () => {
    const a = tavernAccount({ cook: 0, kitchen: 1, drinks: 1, appeal: 20, reputation: 1 }, 1);
    expect(a.standing).toBe(0.4);
    expect(a.fare).toBe(1);
    expect(a.entertainment).toBe(0.2);
    expect(a.success).toBe(0.6);
    expect(a.week).toBe(4.2);
    expect(a.alleyFrom).toBe('street');
  });

  it('rechnet die voll ausgebaute Taverne', () => {
    const a = tavernAccount({ cook: 4, kitchen: 2, drinks: 3, appeal: 500, reputation: 8, contentment: 3, seats: 40 }, 4);
    expect(a.standing).toBe(6.2);
    expect(a.fare).toBe(11);
    expect(a.entertainment).toBe(8);
    expect(a.success).toBe(76.2);
    expect(a.seats).toBe(40);
  });

  it('die Gasse von Hand schlägt die der Strasse', () => {
    const a = tavernAccount({ alley: 2 }, 4);
    expect(a.alley).toBe(2);
    expect(a.alleyFrom).toBe('hand');
  });

  it('leer: alles 0, Küchenbonus 1, ohne Gasse', () => {
    const a = tavernAccount({}, null);
    expect(a).toMatchObject({ alley: 0, alleyFrom: 'none', standing: 0, fare: 0, entertainment: 0, success: 0, week: 0 });
    expect(tavernAccount({ cook: 2 }).fare).toBe(2);
  });

  it('nimmt keine Zahl, die keine ist', () => {
    const a = tavernAccount({ cook: Number.NaN, appeal: 'viel' as unknown as number, reputation: Infinity }, Number.NaN);
    expect(a.success).toBe(0);
    expect(a.alleyFrom).toBe('none');
  });
});

describe('Ausbaustufen als Artikel', () => {
  it('liest Bonus, Gold, Voraussetzungen und Ressourcen der Stufe', () => {
    const i = developmentOf(schmiede, sichtbar, entityName)!;
    expect(i.current?.bonus).toBe('Metal +1');
    expect(i.next).toMatchObject({ level: 2, gold: 725, requirements: 'Standing friendly with the owners.', bonus: 'Metal +2' });
    expect(i.next?.resources).toEqual([
      { id: 'i-wood', name: 'Unit of Lumber', qty: 12 },
      { id: 'i-stone', name: 'Unit of Stone', qty: 5 },
    ]);
    /* Wer das verborgene Erz sieht, sieht es auch als Ressource. */
    expect(developmentOf(schmiede, get, entityName)!.next?.resources.map((r) => r.name)).toContain('Hidden ore');
    expect(i.next?.requires).toEqual([{ id: 'st-mason', name: 'Mason I', note: 'a mason in the street' }]);
  });

  it('ohne Bonusfeld ist der Text der Bonus (T-479)', () => {
    const ohne = stufe('st-x', 'Plain');
    const ort: Entity = { id: 'p-x', interfaces: ['Place'], name: 'X', components: { Place: { stage: 1 } }, relations: [{ id: 'x', type: 'hasStage', to: 'st-x', props: { level: 1 } }] };
    const i = developmentOf(ort, (id) => (id === 'st-x' ? ohne : undefined), entityName)!;
    expect(i.current?.bonus).toBe('Plain text');
  });

  it('Ressourcen: unsichtbare fehlen, Menge fehlt oder ist Unsinn → 1', () => {
    const st = stufe('st-r', 'R', {}, [
      { id: 'r1', type: 'needs', to: 'i-wood', props: {} },
      { id: 'r2', type: 'needs', to: 'i-stone', props: { qty: -3 } },
      { id: 'r3', type: 'needs', to: 'i-secret', props: { qty: 4 } },
    ]);
    expect(resourcesOf(st, sichtbar, entityName)).toEqual([
      { id: 'i-wood', name: 'Unit of Lumber', qty: 1 },
      { id: 'i-stone', name: 'Unit of Stone', qty: 1 },
    ]);
  });

  it('eine Voraussetzung gilt, wenn ein Gebäude der Strasse die Stufe erreicht hat', () => {
    const steinmetz: Entity = { id: 'p-mason', interfaces: ['Place'], name: 'Mason', components: { Place: { stage: 1 } }, relations: [{ id: 'm', type: 'hasStage', to: 'st-mason', props: { level: 1 } }] };
    const ohne = reachedStages([developmentOf(schmiede, get, entityName)]);
    const mit = reachedStages([developmentOf(schmiede, get, entityName), developmentOf(steinmetz, get, entityName)]);
    const naechste = developmentOf(schmiede, get, entityName)!.next!;
    expect(requirementsMet(naechste, ohne)).toBe(false);
    expect(naechste.requires[0]!.met).toBe(false);
    expect(requirementsMet(naechste, mit)).toBe(true);
    expect(naechste.requires[0]!.met).toBe(true);
    /* Keine Voraussetzung: immer bereit. */
    expect(requirementsMet({ ...naechste, requires: [] }, ohne)).toBe(true);
  });

  it('ein betriebener Bauplatz zählt als erreicht (als was er betrieben wird)', () => {
    const r = reachedStages([{ stage: 1, business: { id: 'r-smithy', name: 'Smithy' }, stages: [], options: [], open: false }, null]);
    expect(r.has('r-smithy')).toBe(true);
    expect(reachedStages([{ stage: 0, business: { id: 'r-smithy', name: 'Smithy' }, stages: [], options: [], open: false }]).has('r-smithy')).toBe(false);
  });
});

describe('Besitzer', () => {
  it('ownedBy vor shopkeeper, dazu wer es hält', () => {
    expect(ownersOf(schreiner, get, entityName).map((o) => [o.name, o.via, o.share])).toEqual([['renaer', 'owner', 'the building']]);
    expect(ownersOf(schmiede, get, entityName, [zhent]).map((o) => [o.name, o.via])).toEqual([
      ['embric', 'keeper'],
      ['Zhentarim', 'control'],
    ]);
  });

  it('unsichtbare Besitzer fehlen, doppelte stehen einmal', () => {
    const e: Entity = { ...schreiner, relations: [{ id: 'z', type: 'ownedBy', to: 'c-nobody', props: {} }, { id: 'y', type: 'ownedBy', to: 'party', props: {} }, { id: 'w', type: 'ownedBy', to: 'party', props: {} }] };
    expect(ownersOf(e, get, entityName).map((o) => o.id)).toEqual(['party']);
  });
});

describe('buildingRows', () => {
  const { rows, alley } = buildingRows(allee, [schmiede, schreiner, taverne, kanal], get, entityName, new Map([['p-smithy', [zhent]]]));

  it('eine Zeile je Gebäude mit Ausbau, Besitzer oder Taverne — in der Reihenfolge der Strasse', () => {
    expect(rows.map((r) => r.name)).toEqual(['Trollskull', 'Bent Nail', 'Steam and Steel']);
  });

  it('Gasse: Mittel der betriebenen Gebäude, die Taverne rechnet ohne sich', () => {
    expect(alley).toBe(2);
    const t = rows.find((r) => r.id === 'p-tavern')!.tavern!;
    expect(t.alley).toBe(2);
    expect(t.standing).toBe(0.5);
    expect(t.success).toBe(0.7);
  });

  it('der nächste Ausbau sagt, ob er bereit ist', () => {
    const s = rows.find((r) => r.id === 'p-smithy')!;
    expect(s.bonus).toBe('Metal +1');
    expect(s.next?.ready).toBe(false);
    expect(s.next?.requires[0]?.met).toBe(false);
    expect(s.owners.map((o) => o.via)).toEqual(['keeper', 'control']);
    /* Das Original bleibt unberührt. */
    expect(developmentOf(schmiede, get, entityName)!.next!.requires[0]!.met).toBeUndefined();
  });

  it('ohne Gebäude: keine Zeilen, keine Gasse', () => {
    expect(buildingRows(allee, [], get, entityName)).toEqual({ rows: [], alley: null });
    expect(alleyOf([{ id: 'x', info: null }])).toBeNull();
  });
});

describe('Vorrat der Gruppe (Nachtrag REQ-400)', () => {
  const stueck: Entity = { id: 'pc-wood', interfaces: ['Item'], name: 'Unit of Lumber', components: {}, relations: [{ id: 'io', type: 'instanceOf', to: 'i-wood', props: {} }] };
  const sack: Entity = { id: 'inv-sack', interfaces: ['Inventory'], name: 'Sack', components: {}, relations: [{ id: 'h3', type: 'holds', to: 'i-stone', props: { qty: 2 } }] };
  const sackStueck: Entity = { id: 'it-sack', interfaces: ['Item'], name: 'Sack', components: {}, relations: [{ id: 'c2', type: 'carries', to: 'inv-sack', props: {} }] };
  const truhe: Entity = {
    id: 'inv-party',
    interfaces: ['Inventory'],
    name: 'Group chest',
    components: {},
    relations: [
      { id: 'h1', type: 'holds', to: 'pc-wood', props: { qty: 9 } },
      { id: 'h2', type: 'holds', to: 'i-wood', props: { qty: 1 } },
      { id: 'h4', type: 'holds', to: 'i-stone', props: { qty: 3, reservedFor: 'order-1' } },
      { id: 'h5', type: 'holds', to: 'it-sack', props: {} },
      { id: 'h6', type: 'holds', to: 'i-secret', props: { qty: 4 } },
    ],
  };
  const gruppe2: Entity = { id: 'party2', interfaces: ['Party'], name: 'Party', components: {}, relations: [{ id: 'c1', type: 'carries', to: 'inv-party', props: {} }] };
  const welt = new Map([...alle, ...[stueck, sack, sackStueck, truhe, gruppe2].map((e) => [e.id, e] as const)]);
  const sieht = (id: string) => (id === 'i-secret' ? undefined : welt.get(id));

  it('zählt nach Grundartikel, mit Behältern darin, ohne Reserviertes und Unsichtbares', () => {
    const inv = inventoriesOf(gruppe2, welt);
    expect(inv).toEqual(['inv-party', 'inv-sack']);
    const s = stockOf(inv, welt, sieht, entityName);
    expect(s.map((x) => [x.name, x.qty, x.where.map((w) => w.id)])).toEqual([
      ['Sack', 1, ['inv-party']],
      ['Unit of Lumber', 10, ['inv-party']],
      ['Unit of Stone', 2, ['inv-sack']],
    ]);
  });

  it('setzt an jeder Ressource, wie viel da ist, und ob alles da ist', () => {
    const { rows } = buildingRows(allee, [schmiede], get, entityName);
    const s = stockOf(inventoriesOf(gruppe2, welt), welt, sieht, entityName);
    const n = withStock(rows, s)[0]!.next!;
    expect(n.resources.map((r) => [r.name, r.have, r.qty, r.in])).toEqual([
      ['Unit of Lumber', 10, 12, 'inv-party'],
      ['Unit of Stone', 2, 5, 'inv-sack'],
      ['Hidden ore', 0, 1, undefined],
    ]);
    expect(n.stocked).toBe(false);
    const genug = withStock(buildingRows(allee, [schmiede], get, entityName).rows, [
      { id: 'i-wood', name: 'w', qty: 20, where: [] },
      { id: 'i-stone', name: 's', qty: 5, where: [] },
      { id: 'i-secret', name: 'o', qty: 1, where: [] },
    ]);
    expect(genug[0]!.next!.stocked).toBe(true);
    /* Ohne nächste Stufe bleibt die Zeile, wie sie ist. */
    expect(withStock([{ id: 'x', name: 'x', stage: 1, open: false, options: [], owners: [] }], s)[0]!.next).toBeUndefined();
  });
});

/* REQ-406: Play › Alley — Angestellte und die Bilanz der Woche. Erfundene Namen. */

describe('staffOf (worksAt)', () => {
  const kreatur = (id: string, name: string, rel: Entity['relations']): Entity => ({ id, interfaces: ['Creature'], name, components: {}, relations: rel });
  const leute = [
    kreatur('c-ann', 'Ann', [{ id: 'a', type: 'worksAt', to: 'tav', props: { role: ' cook ', level: 3 } }]),
    kreatur('c-bo', 'Bo', [{ id: 'b', type: 'worksAt', to: 'tav', props: { role: 'server' } }]),
    kreatur('c-cy', 'Cy', [{ id: 'c', type: 'worksAt', to: 'tav', props: { level: 9 } }]),
    kreatur('c-elsewhere', 'Dee', [{ id: 'd', type: 'worksAt', to: 'smithy', props: { role: 'cook', level: 5 } }]),
  ];

  it('reads role and level from the edge, without a level 1, clamped to 0–5, highest level first', () => {
    expect(staffOf('tav', leute, entityName)).toEqual([
      { id: 'c-cy', name: 'Cy', level: 5 },
      { id: 'c-ann', name: 'Ann', role: 'cook', level: 3 },
      { id: 'c-bo', name: 'Bo', role: 'server', level: 1 },
    ]);
  });

  it('nobody works there: an empty list', () => {
    expect(staffOf('nowhere', leute, entityName)).toEqual([]);
    expect(staffOf('tav', [], entityName)).toEqual([]);
  });

  it('recognises the usual words for a cook, and nothing else', () => {
    expect(['cook', 'Chef', 'Koch', 'Köchin', 'cook’s help'].map(cooks)).toEqual([true, true, true, true, true]);
    expect(['server', '', undefined, 'bookkeeper'].map(cooks)).toEqual([false, false, false, false]);
  });
});

describe('tavernWeek and tavernWithStaff', () => {
  const staff = [
    { id: 'a', name: 'Ann', role: 'cook', level: 3 },
    { id: 'b', name: 'Bo', role: 'server', level: 1 },
  ];

  it('the best cook sets the recipe level when better than the hand value', () => {
    const t = tavernWithStaff({ cook: 1, kitchen: 1, drinks: 1, reputation: 10 }, 2, staff);
    expect(t.cook).toBe(3);
    expect(t.cookFrom).toBe('staff');
    /* Ansehen 0.2 + 0 + 1 = 1.2; Verpflegung 3 × 1 + 1 = 4; Unterhaltung 0 → 4.8 */
    expect(t.success).toBe(4.8);
  });

  it('a hand value at least as good wins (a player cooks)', () => {
    const t = tavernWithStaff({ cook: 3, reputation: 10 }, null, staff);
    expect(t).toMatchObject({ cook: 3, cookFrom: 'hand' });
  });

  it('the weekly balance with the defaults: 7 evenings, 20 % supplies, a silver per level and evening, 1 gp licences', () => {
    const w = tavernWeek({}, { success: 10 }, staff);
    expect(w).toEqual({ evenings: 7, income: 70, supplies: 14, wages: 2.8, license: 1, balance: 52.2 });
  });

  it('values on the tavern replace the defaults; out-of-range values are clamped', () => {
    expect(tavernWeek({ evenings: 3, supplies: 50, wage: 1, license: 0 }, { success: 4 }, staff)).toEqual({
      evenings: 3, income: 12, supplies: 6, wages: 12, license: 0, balance: -6,
    });
    expect(tavernWeek({ evenings: 12, supplies: -5 }, { success: 1 }, []).evenings).toBe(7);
    expect(tavernWeek({ evenings: 12, supplies: -5 }, { success: 1 }, []).supplies).toBe(0);
  });

  it('closed all week: no income, but the licence still costs', () => {
    expect(tavernWeek({ evenings: 0 }, { success: 50 }, staff)).toMatchObject({ income: 0, wages: 0, balance: -1 });
  });

  it('buildingRows carries the staff into the row and the balance into the tavern', () => {
    const strasse: Entity = { id: 'st', interfaces: ['Place'], name: 'Row', components: {}, relations: [] };
    const tav: Entity = { id: 'tav', interfaces: ['Tavern'], name: 'Lantern', components: { Tavern: { cook: 0, reputation: 10 } }, relations: [{ id: 'p', type: 'partOf', to: 'st', props: {} }] };
    const { rows } = buildingRows(strasse, [tav], () => undefined, entityName, new Map(), new Map([['tav', staff]]));
    expect(rows[0]!.staff).toEqual(staff);
    expect(rows[0]!.tavern).toMatchObject({ cook: 3, cookFrom: 'staff', balance: { evenings: 7 } });
  });

  it('a building with staff and nothing else still gets a row', () => {
    const strasse: Entity = { id: 'st', interfaces: ['Place'], name: 'Row', components: {}, relations: [] };
    const laden: Entity = { id: 'shop', interfaces: ['Place'], name: 'Stall', components: {}, relations: [] };
    const { rows } = buildingRows(strasse, [laden], () => undefined, entityName, new Map(), new Map([['shop', [staff[1]!]]]));
    expect(rows.map((r) => r.id)).toEqual(['shop']);
  });
});

/* D112: Zustände der Woche, Musikanten, Downtime. */
describe('tavern conditions, musicians and downtime (D112)', () => {
  const fest = { id: 'c1', name: 'Festival', effects: [{ id: 'i', target: 'tavern.income', op: 'add', value: 50 }] };
  const durst = { id: 'c2', name: 'Delivery late', effects: [{ id: 'd', target: 'tavern.drinks', op: 'add', value: '-1' }] };

  it('applyTavernConditions: add, set and limit on fields with defaults; income as percent; entertainment apart', () => {
    const r = applyTavernConditions({ drinks: 2 }, [
      durst,
      { id: 'c3', name: 'Closed', effects: [{ id: 'e', target: 'tavern.evenings', op: 'limit', value: 3 }] },
      { id: 'c4', name: 'Show', effects: [{ id: 's', target: 'tavern.entertainment', op: 'add', value: 2 }, { id: 'k', target: 'tavern.kitchen', op: 'set', value: 2 }] },
      fest,
    ]);
    expect(r).toEqual({ inputs: { drinks: 1, evenings: 3, kitchen: 2 }, incomePct: 150, entertainment: 2 });
  });

  it('ignores unknown targets and values that are no numbers; income never below 0 %', () => {
    const r = applyTavernConditions({}, [
      { id: 'x', name: 'x', effects: [{ id: 'a', target: 'tavern.unknown', op: 'add', value: 1 }, { id: 'b', target: 'tavern.drinks', op: 'add', value: 'lots' }, { id: 'c', target: 'tavern.income', op: 'add', value: -300 }] },
    ]);
    expect(r).toEqual({ inputs: { drinks: 0 }, incomePct: 0, entertainment: 0 });
    expect(applyTavernConditions({ cook: 2 }, [])).toEqual({ inputs: { cook: 2 }, incomePct: 100, entertainment: 0 });
  });

  it('tavernCondition keeps only effects on tavern.*; tavernConditionIds reads the field', () => {
    const c: Entity = { id: 'c', interfaces: ['Condition'], name: 'Mixed', components: { Effects: { effects: [{ id: 'a', target: 'ac', op: 'add', value: 1 }, { id: 'b', target: 'tavern.drinks', op: 'add', value: 1 }] } }, relations: [] };
    expect(tavernCondition(c, entityName).effects.map((e) => e.id)).toEqual(['b']);
    expect(tavernConditionIds({ id: 't', interfaces: ['Tavern'], name: 't', components: { Tavern: { conditions: ['a', '', 3, 'b'] } }, relations: [] })).toEqual(['a', 'b']);
    expect(tavernConditionIds(undefined)).toEqual([]);
  });

  it('recognises entertainers and servers in English and German', () => {
    expect(['musician', 'Bard', 'storyteller', 'Musikant', 'Geschichtenerzählerin', 'cook', ''].map(entertains)).toEqual([true, true, true, true, true, false, false]);
    expect(['server', 'Bedienung', 'barkeep', 'cook', undefined].map(serves)).toEqual([true, true, true, false, false]);
  });

  it('downtimeStaff: one level above the best staff in that role, at least 1, at most 5; other activities do not work here', () => {
    const staff = [{ id: 's', name: 'Ann', role: 'cook', level: 5 }, { id: 'b', name: 'Bo', role: 'musician', level: 1 }];
    expect(downtimeStaff([
      { id: 'p1', name: 'Pia', activity: 'cook' },
      { id: 'p2', name: 'Quin', activity: 'entertain' },
      { id: 'p3', name: 'Ro', activity: 'serve' },
      { id: 'p4', name: 'Sy', activity: 'craft' },
      { id: 'p5', name: 'Ty' },
    ], staff)).toEqual([
      { id: 'p1', name: 'Pia', role: 'cook', level: 5, pc: true },
      { id: 'p2', name: 'Quin', role: 'entertainer', level: 2, pc: true },
      { id: 'p3', name: 'Ro', role: 'server', level: 1, pc: true },
    ]);
  });

  it('tavernWithStaff: musicians add +1 (+2 from level 3), conditions change the week, characters earn no wage', () => {
    const staff = [{ id: 'm', name: 'Lute', role: 'musician', level: 3 }, { id: 'n', name: 'Fife', role: 'bard', level: 1 }];
    const t = tavernWithStaff({ drinks: 2, reputation: 10 }, 0, staff, { conditions: [fest, durst], downtime: [{ id: 'p', name: 'Pia', activity: 'cook' }] });
    /* Ansehen 1; Pia kocht auf 1; Verpflegung 1 × 1 + (2 − 1) = 2; Unterhaltung 0 + 3 → Abend 5. */
    expect(t).toMatchObject({ cook: 1, cookFrom: 'staff', staffEntertainment: 3, entertainment: 3, success: 5 });
    /* 7 Abende × 5 × 150 % = 52.5; Vorräte 10.5; Löhne (3 + 1) × 0.1 × 7 = 2.8 — Pia ohne Lohn; Lizenzen 1. */
    expect(t.balance).toEqual({ evenings: 7, income: 52.5, supplies: 10.5, wages: 2.8, license: 1, balance: 38.2, incomePct: 150 });
    expect(t.conditions!.map((c) => c.name)).toEqual(['Festival', 'Delivery late']);
    expect(t.downtime).toEqual([{ id: 'p', name: 'Pia', activity: 'cook' }]);
  });
});

/* REQ-408, D115: Unverstautes in die Gruppe statt zu Boden; Geld kommt unverstaut an. */
describe('unstowed goes to the party; coins arrive not stowed (REQ-408)', () => {
  const inv = (id: string, relations: Entity['relations'] = [], card: Record<string, unknown> = {}): Entity => ({ id, interfaces: ['Inventory'], name: id, components: { Inventory: card }, relations });

  it('moveUnstowedToParty: unstowed stacks move, stowed and reserved stay; same item grows the party stack', () => {
    const party = inv('pt', [{ id: 'p1', type: 'holds', to: 'rope', props: { qty: 2, unstowed: true } }]);
    const rook = inv('rook', [
      { id: 'r1', type: 'holds', to: 'rope', props: { qty: 1, unstowed: true } },
      { id: 'r2', type: 'holds', to: 'torch', props: { qty: 3, unstowed: true } },
      { id: 'r3', type: 'holds', to: 'sack', props: { qty: 1, gx: 0, gy: 0 } },
      { id: 'r4', type: 'holds', to: 'ore', props: { qty: 1, unstowed: true, reservedFor: 'order' } },
    ]);
    let n = 0;
    const r = moveUnstowedToParty([rook, party], party, () => `neu${++n}`);
    expect(r.moved.map((m) => [m.item, m.qty])).toEqual([['rope', 1], ['torch', 3]]);
    expect(r.party.relations!.map((k) => [k.to, k.props?.['qty'], k.props?.['unstowed']])).toEqual([['rope', 3, true], ['torch', 3, true]]);
    expect(r.inventories.map((i) => i.relations!.map((k) => k.id))).toEqual([['r3', 'r4']]);
  });

  it('nothing unstowed: nothing changes', () => {
    const party = inv('pt');
    expect(moveUnstowedToParty([inv('a', [{ id: 'x', type: 'holds', to: 'i', props: { qty: 1 } }])], party, () => 'n')).toEqual({ party, inventories: [], moved: [] });
  });

  it('bookCoins: a gain lands not stowed; a loss takes from there, then the purse, never below 0', () => {
    expect(bookCoins(inv('a', [], { copper: 50 }), 1234).inventory.components!['Inventory']).toEqual({ copper: 50, unstowedCopper: 1234 });
    const r = bookCoins(inv('a', [], { copper: 50, unstowedCopper: 30 }), -100);
    expect(r.inventory.components!['Inventory']).toEqual({ copper: 0 });
    expect(r.shortfall).toBe(20);
    expect(bookCoins(inv('a'), 0).inventory.components!['Inventory']).toEqual({});
  });

  it('leftOverOf: party by default and without a campaign; floor only when the grid mechanic in play says so', () => {
    expect(leftOverOf(new Map(), null)).toBe('party');
    const grid = (leftOver?: string): Entity => ({ id: 'ly_g', interfaces: ['RuleMechanic'], name: 'Grid', components: { Layer: { kind: 'pack', order: 5 }, RuleMechanic: { method: 'grid', ...(leftOver ? { leftOver } : {}) } }, relations: [] });
    const camp: Entity = { id: 'c', interfaces: ['Campaign'], name: 'c', components: {}, relations: [{ id: 'a', type: 'activates', to: 'ly_g', props: {} }] };
    expect(leftOverOf(new Map([['ly_g', grid('floor')], ['c', camp]]), camp)).toBe('floor');
    expect(leftOverOf(new Map([['ly_g', grid()], ['c', camp]]), camp)).toBe('party');
    const ohne: Entity = { ...camp, relations: [] };
    expect(leftOverOf(new Map([['ly_g', grid('floor')], ['c', ohne]]), ohne)).toBe('party');
  });
});
