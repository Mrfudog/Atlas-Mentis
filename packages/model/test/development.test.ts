import { describe, expect, it } from 'vitest';
import {
  chooseBusiness,
  developmentOf,
  stageBadge,
  stageOf,
  upgradeBuilding,
  type Entity,
} from '../src/index.js';

/* T-479: Stufen, Optionen und Wahl eines Gebäudes. */

const regel = (id: string, name: string, text?: string): Entity => ({
  id,
  interfaces: ['Rule'],
  name,
  components: { Rule: { kind: 'upgrade' }, ...(text ? { Description: { description: text } } : {}) },
  relations: [],
});

const schmiede: Entity = {
  ...regel('r-smithy', 'Smithy', 'A forge for metal work.'),
  relations: [
    { id: 's1', type: 'hasStage', to: 'r-s1', props: { level: 1, cost: '' } },
    { id: 's2', type: 'hasStage', to: 'r-s2', props: { level: 2, cost: '725 gp' } },
  ],
};
const stufe1 = regel('r-s1', 'Smithy I', '+1 on metal crafting checks');
const stufe2 = regel('r-s2', 'Smithy II', '+2 on metal crafting checks');
const laden = regel('r-shop', 'General store', 'Sells everyday goods.');
const versteckt = regel('r-secret', 'Thieves den');

const platz: Entity = {
  id: 'p-lot',
  interfaces: ['Place'],
  name: 'Empty warehouse',
  components: {},
  relations: [
    { id: 'o1', type: 'buildOption', to: 'r-smithy', props: { cost: '1450 gp' } },
    { id: 'o2', type: 'buildOption', to: 'r-shop', props: {} },
    { id: 'o3', type: 'buildOption', to: 'r-secret', props: {} },
  ],
};

const gasthaus: Entity = {
  id: 'p-inn',
  interfaces: ['Place'],
  name: 'Inn',
  components: { Place: { stage: 1 } },
  relations: [
    { id: 'g1', type: 'hasStage', to: 'r-s1', props: { level: 1, yield: '+2 gp an evening' } },
    { id: 'g2', type: 'hasStage', to: 'r-s2', props: { level: 2, cost: '500 gp', yield: '+5 gp an evening, rumours' } },
    /* Ungültig: ohne Nummer, ausserhalb der Spanne, doppelt. */
    { id: 'g3', type: 'hasStage', to: 'r-shop', props: {} },
    { id: 'g4', type: 'hasStage', to: 'r-shop', props: { level: 11 } },
    { id: 'g5', type: 'hasStage', to: 'r-shop', props: { level: 2 } },
  ],
};

const alle = new Map([schmiede, stufe1, stufe2, laden, versteckt, platz, gasthaus].map((e) => [e.id, e]));
/* Der Betrachter sieht die Diebeshöhle nicht. */
const sichtbar = (id: string) => (id === 'r-secret' ? undefined : alle.get(id));
const name = (e: Entity) => e.name ?? e.id;

describe('developmentOf', () => {
  it('ist null für einen Ort ohne Ausbau', () => {
    expect(developmentOf({ id: 'x', interfaces: ['Place'], components: {}, relations: [] }, sichtbar, name)).toBeNull();
  });

  it('zeigt am leeren Bauplatz die sichtbaren Optionen', () => {
    const d = developmentOf(platz, sichtbar, name)!;
    expect(d.open).toBe(true);
    expect(d.stage).toBe(0);
    expect(d.options.map((o) => o.name)).toEqual(['Smithy', 'General store']);
    expect(d.options[0]).toMatchObject({ cost: '1450 gp', bonus: 'A forge for metal work.' });
  });

  it('liest Stufen am Ort, aufsteigend, mit Ertrag, ungültige Kanten zählen nicht', () => {
    const d = developmentOf(gasthaus, sichtbar, name)!;
    expect(d.stages.map((s) => s.level)).toEqual([1, 2]);
    expect(d.stages[1]!.rule).toBe('r-s2');
    expect(d.current).toMatchObject({ level: 1, yield: '+2 gp an evening', bonus: '+1 on metal crafting checks' });
    expect(d.next).toMatchObject({ level: 2, cost: '500 gp', yield: '+5 gp an evening, rumours' });
    expect(d.open).toBe(false);
  });

  it('nimmt die Stufen des Betriebs, wenn der Ort keine eigenen hat', () => {
    const betrieben: Entity = { ...platz, components: { Place: { stage: 1, business: 'r-smithy' } } };
    const d = developmentOf(betrieben, sichtbar, name)!;
    expect(d.business).toEqual({ id: 'r-smithy', name: 'Smithy' });
    expect(d.options).toEqual([]);
    expect(d.current?.name).toBe('Smithy I');
    expect(d.next).toMatchObject({ name: 'Smithy II', cost: '725 gp' });
  });

  it('hat auf der letzten Stufe keinen nächsten Ausbau', () => {
    const d = developmentOf({ ...gasthaus, components: { Place: { stage: 2 } } }, sichtbar, name)!;
    expect(d.current?.level).toBe(2);
    expect(d.next).toBeUndefined();
  });

  it('begrenzt eine unsinnige Stufe', () => {
    expect(stageOf({ ...gasthaus, components: { Place: { stage: 99 } } })).toBe(10);
    expect(stageOf({ ...gasthaus, components: { Place: { stage: -3 } } })).toBe(0);
    expect(stageOf({ ...gasthaus, components: { Place: { stage: 'drei' } } })).toBe(0);
  });
});

describe('chooseBusiness', () => {
  it('macht aus dem Bauplatz einen Betrieb auf Stufe 1', () => {
    const r = chooseBusiness(platz, 'r-smithy');
    expect('entity' in r && r.entity.components.Place).toEqual({ business: 'r-smithy', stage: 1 });
    /* Die Optionen bleiben als Kanten stehen. */
    expect('entity' in r && r.entity.relations.length).toBe(3);
  });

  it('lehnt ab, was keine Option ist', () => {
    expect(chooseBusiness(platz, 'r-s1')).toEqual({ refusal: 'notAnOption' });
  });

  it('lehnt einen schon betriebenen Ort ab', () => {
    expect(chooseBusiness({ ...platz, components: { Place: { business: 'r-shop' } } }, 'r-smithy')).toEqual({ refusal: 'notALot' });
    expect(chooseBusiness(gasthaus, 'r-smithy')).toEqual({ refusal: 'notALot' });
  });
});

describe('upgradeBuilding', () => {
  it('baut auf die nächste Stufe aus', () => {
    const d = developmentOf(gasthaus, sichtbar, name)!;
    const r = upgradeBuilding(d, gasthaus);
    expect('entity' in r && (r.entity.components.Place as { stage: number }).stage).toBe(2);
    expect('to' in r && r.to.cost).toBe('500 gp');
  });

  it('lehnt ab, wenn keine Stufe folgt oder der Platz noch leer ist', () => {
    const oben = { ...gasthaus, components: { Place: { stage: 2 } } };
    expect(upgradeBuilding(developmentOf(oben, sichtbar, name)!, oben)).toEqual({ refusal: 'noNextStage' });
    expect(upgradeBuilding(developmentOf(platz, sichtbar, name)!, platz)).toEqual({ refusal: 'notRun' });
  });
});

describe('stageBadge', () => {
  it('sagt Stufe oder Bauplatz', () => {
    expect(stageBadge(developmentOf(gasthaus, sichtbar, name))).toBe('Stage 1');
    expect(stageBadge(developmentOf(platz, sichtbar, name))).toBe('Lot');
    expect(stageBadge(null)).toBeUndefined();
  });
});
