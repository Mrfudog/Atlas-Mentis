/**
 * **Besitzübersicht und Abend der Taverne** (REQ-400): Leitung und
 * Spielerin bekommen dieselbe Übersicht, die Spielerin mit weniger darin
 * (verborgene Stufe, Material, Besitzer); der Erfolg der Taverne wird am
 * Server aus ihren Feldern und der Gasse der Strasse gerechnet.
 */
import { describe, expect, it } from 'vitest';
import type { BuildingRow, Entity, TavernAccount } from '@nw/model';
import { tisch } from './hilfen/tisch.js';

const ebene: Entity = { id: 'ly_a', interfaces: ['Layer'], name: 'A', components: { Identity: { name: 'A', id: 'layer-1', aliases: [] }, Layer: { order: 10 } }, relations: [] };
const kampagne: Entity = {
  id: 'camp_a', interfaces: ['Campaign'], name: 'A', components: { Identity: { name: 'A', id: 'campaign-1', aliases: [] } },
  relations: [{ id: 'camp_a~a', type: 'activates', to: 'ly_a', props: { order: 10 } }],
};
const inA = (id: string) => ({ id: `${id}~l`, type: 'inLayer', to: 'ly_a', props: {} });
let n = 0;
const art = (id: string, typ: string, name: string, components: Record<string, unknown> = {}, relations: Entity['relations'] = []): Entity => ({
  id,
  interfaces: [typ],
  name,
  components: { Identity: { name, id: `x-${++n}`, aliases: [] }, Status: { status: 'ready' }, ...components },
  relations: [inA(id), ...relations],
});

const artikel: Entity[] = [
  ebene,
  kampagne,
  art('i_wood', 'Item', 'Unit of Lumber'),
  art('i_ore', 'Item', 'Starmetal ore', { Visibility: { audience: 'gm' } }),
  art('st_mason', 'BuildingStage', 'Mason I', { BuildingStage: { bonus: 'Stone +1' } }),
  art('st_s1', 'BuildingStage', 'Smithy I', { BuildingStage: { bonus: 'Metal +1' } }),
  art('st_s2', 'BuildingStage', 'Smithy II', { BuildingStage: { bonus: 'Metal +2', gold: 725, requirements: 'Friendly with Embric.' } }, [
    { id: 'n1', type: 'needs', to: 'i_wood', props: { qty: 10 } },
    { id: 'n2', type: 'needs', to: 'i_ore', props: { qty: 2 } },
    { id: 'q1', type: 'requires', to: 'st_mason', props: {} },
  ]),
  art('st_c1', 'BuildingStage', 'Carpentry I', { BuildingStage: { bonus: 'Wood +1' } }),
  art('st_c2', 'BuildingStage', 'Carpentry II', { BuildingStage: { bonus: 'Wood +2' } }),
  art('st_c3', 'BuildingStage', 'Carpentry III', { BuildingStage: { bonus: 'Wood +3' } }),
  art('c_renaer', 'Creature', 'Renaer'),
  art('c_embric', 'Creature', 'Embric'),
  art('c_spy', 'Creature', 'Hidden partner', { Visibility: { audience: 'gm' } }),
  art('f_zhent', 'Faction', 'Zhentarim'),
  art('p_alley', 'Place', 'Trollskull Alley'),
  art('party_a', 'Party', 'The party', {}, [{ id: 'pa1', type: 'carries', to: 'inv_party', props: {} }]),
  art('inv_party', 'Inventory', 'Group chest', {}, [
    { id: 'ip1', type: 'holds', to: 'i_wood', props: { qty: 4 } },
    { id: 'ip2', type: 'holds', to: 'i_ore', props: { qty: 2 } },
  ]),
  art('m_alley', 'Map', 'Alley map', { Map: {} }, [{ id: 'mo', type: 'mapOf', to: 'p_alley', props: {} }]),
  art('p_tavern', 'Tavern', 'Trollskull Manor', { Place: { stage: 0 }, Tavern: { cook: 0, kitchen: 1, drinks: 1, appeal: 20, reputation: 1 } }, [
    { id: 't1', type: 'partOf', to: 'p_alley', props: { rank: 1 } },
    { id: 't2', type: 'ownedBy', to: 'party_a', props: {} },
  ]),
  art('p_carp', 'Shop', 'The Bent Nail', { Place: { stage: 3 } }, [
    { id: 'c1', type: 'partOf', to: 'p_alley', props: { rank: 2 } },
    { id: 'c2', type: 'hasStage', to: 'st_c1', props: { level: 1 } },
    { id: 'c3', type: 'hasStage', to: 'st_c2', props: { level: 2 } },
    { id: 'c4', type: 'hasStage', to: 'st_c3', props: { level: 3 } },
    { id: 'c5', type: 'ownedBy', to: 'c_renaer', props: {} },
    { id: 'c6', type: 'ownedBy', to: 'c_spy', props: {} },
  ]),
  art('p_smithy', 'Shop', 'Steam and Steel', { Place: { stage: 1 } }, [
    { id: 's1', type: 'partOf', to: 'p_alley', props: { rank: 3 } },
    { id: 's2', type: 'hasStage', to: 'st_s1', props: { level: 1 } },
    { id: 's3', type: 'hasStage', to: 'st_s2', props: { level: 2 } },
    { id: 's4', type: 'shopkeeper', to: 'c_embric', props: {} },
  ]),
  art('f_ctl', 'Faction', 'Xanathar Guild', {}, [{ id: 'x1', type: 'controls', to: 'p_smithy', props: {} }]),
  art('p_hidden', 'Place', 'Secret den', { Place: { stage: 2 }, Visibility: { audience: 'gm' } }, [{ id: 'h1', type: 'partOf', to: 'p_alley', props: { rank: 9 } }]),
];

async function aufbau() {
  return tisch({
    kampagne: 'camp_a',
    artikel,
    konten: { Mira: { roles: { camp_a: 'gm' } }, Sela: { roles: { camp_a: 'player' } } },
  });
}

interface Uebersicht {
  place: { id: string; name: string };
  map?: { id: string; name: string };
  alley: number | null;
  rows: BuildingRow[];
}

describe('Besitzübersicht (REQ-400)', () => {
  it('die Leitung: Karte, Gebäude in der Reihenfolge der Strasse, Gasse, alle Besitzer', async () => {
    const t = await aufbau();
    const u = await t.json<Uebersicht>('Mira', 'GET', '/api/places/p_alley/holdings');
    expect(u.map).toEqual({ id: 'm_alley', name: 'Alley map' });
    expect(u.rows.map((r) => r.name)).toEqual(['Trollskull Manor', 'The Bent Nail', 'Steam and Steel', 'Secret den']);
    /* (3 + 1 + 2) / 3 */
    expect(u.alley).toBe(2);
    const carp = u.rows.find((r) => r.id === 'p_carp')!;
    expect(carp.owners.map((o) => o.name)).toEqual(['Renaer', 'Hidden partner']);
    expect(carp.bonus).toBe('Wood +3');
    expect(carp.next).toBeUndefined();
    const smithy = u.rows.find((r) => r.id === 'p_smithy')!;
    expect(smithy.next).toMatchObject({ level: 2, gold: 725, requirements: 'Friendly with Embric.', ready: false });
    expect(smithy.next?.resources.map((x) => [x.name, x.qty])).toEqual([
      ['Unit of Lumber', 10],
      ['Starmetal ore', 2],
    ]);
    expect(smithy.owners.map((o) => [o.name, o.via])).toEqual([
      ['Embric', 'keeper'],
      ['Xanathar Guild', 'control'],
    ]);
  });

  it('die Spielerin: dieselbe Übersicht mit weniger — kein verborgenes Gebäude, Material oder Besitzer', async () => {
    const t = await aufbau();
    const u = await t.json<Uebersicht>('Sela', 'GET', '/api/places/p_alley/holdings');
    expect(u.rows.map((r) => r.name)).toEqual(['Trollskull Manor', 'The Bent Nail', 'Steam and Steel']);
    /* Die Gasse rechnet nur, was sie sieht: (3 + 1) / 2. */
    expect(u.alley).toBe(2);
    expect(u.rows.find((r) => r.id === 'p_carp')!.owners.map((o) => o.name)).toEqual(['Renaer']);
    expect(u.rows.find((r) => r.id === 'p_smithy')!.next?.resources.map((x) => x.name)).toEqual(['Unit of Lumber']);
    expect(JSON.stringify(u)).not.toMatch(/Secret den|Starmetal|Hidden partner/);
  });

  it('die Voraussetzung gilt, sobald ein Gebäude der Strasse die Stufe erreicht', async () => {
    const t = await aufbau();
    const steinmetz = art('p_mason', 'Place', 'Grey Rock', { Place: { stage: 1 } }, [
      { id: 'pm1', type: 'partOf', to: 'p_alley', props: { rank: 4 } },
      { id: 'pm2', type: 'hasStage', to: 'st_mason', props: { level: 1 } },
    ]);
    await t.repo.putEntity(steinmetz);
    const u = await t.json<Uebersicht>('Sela', 'GET', '/api/places/p_alley/holdings');
    const smithy = u.rows.find((r) => r.id === 'p_smithy')!;
    expect(smithy.next?.ready).toBe(true);
    expect(smithy.next?.requires).toEqual([{ id: 'st_mason', name: 'Mason I', met: true }]);
  });

  it('ein Ort, den man nicht sieht, oder kein Ort: 404 mit Hinweis; ohne Anmeldung 401', async () => {
    const t = await aufbau();
    const r = await t.als('Sela', 'GET', '/api/places/p_hidden/holdings');
    expect(r.statusCode).toBe(404);
    expect(r.json().error).toMatch(/street, district or settlement/);
    expect((await t.als('Sela', 'GET', '/api/places/c_renaer/holdings')).statusCode).toBe(404);
    expect((await t.app.inject({ method: 'GET', url: '/api/places/p_alley/holdings' })).statusCode).toBe(401);
  });
});

describe('Vorrat der Gruppe in der Besitzübersicht (Nachtrag REQ-400)', () => {
  it('je Ressource die Menge im Gruppeninventar, mit Absprung; dazu der ganze Vorrat', async () => {
    const t = await aufbau();
    const l = await t.json<Uebersicht & { party?: { id: string; inventory?: string; stock: { name: string; qty: number }[] } }>('Mira', 'GET', '/api/places/p_alley/holdings');
    expect(l.party).toMatchObject({ id: 'party_a', inventory: 'inv_party' });
    expect(l.party!.stock.map((x) => [x.name, x.qty])).toEqual([
      ['Starmetal ore', 2],
      ['Unit of Lumber', 4],
    ]);
    const smithy = l.rows.find((r) => r.id === 'p_smithy')!;
    expect(smithy.next?.resources.map((r) => [r.name, r.have, r.qty, r.in])).toEqual([
      ['Unit of Lumber', 4, 10, 'inv_party'],
      ['Starmetal ore', 2, 2, 'inv_party'],
    ]);
    expect(smithy.next?.stocked).toBe(false);
    /* Die Spielerin: das verborgene Erz weder im Vorrat noch als Ressource. */
    const s = await t.json<Uebersicht & { party?: { stock: { name: string }[] } }>('Sela', 'GET', '/api/places/p_alley/holdings');
    expect(s.party!.stock.map((x) => x.name)).toEqual(['Unit of Lumber']);
    expect(s.rows.find((r) => r.id === 'p_smithy')!.next?.resources.map((r) => [r.name, r.have])).toEqual([['Unit of Lumber', 4]]);
  });
});

describe('Abend der Taverne (REQ-400)', () => {
  it('der Erfolg kommt am Artikel mit, gerechnet aus den Feldern und der Gasse der Strasse', async () => {
    const t = await aufbau();
    const leitung = await t.json<{ refs: { tavern?: TavernAccount } }>('Mira', 'GET', '/api/entities/p_tavern');
    /* Gasse (3 + 1 + 2) / 3 = 2: Ansehen 0.2 + 0.2 + 0.1 = 0.5, Verpflegung 1, Unterhaltung 0.2. */
    expect(leitung.refs.tavern).toMatchObject({ alley: 2, alleyFrom: 'street', standing: 0.5, fare: 1, entertainment: 0.2, success: 0.7 });
    /* Die Spielerin sieht das verborgene Gebäude nicht — und rechnet ohne es. */
    const spielerin = await t.json<{ refs: { tavern?: TavernAccount } }>('Sela', 'GET', '/api/entities/p_tavern');
    expect(spielerin.refs.tavern).toMatchObject({ alley: 2, success: 0.7 });
  });

  it('ändert die Leitung ein Feld, ändert sich der Erfolg — gespeichert wird er nicht', async () => {
    const t = await aufbau();
    const e = (await t.repo.getEntity('p_tavern'))!;
    await t.repo.putEntity({ ...e, components: { ...e.components, Tavern: { cook: 2, kitchen: 1.5, drinks: 1, appeal: 20, reputation: 1, alley: 4 } } });
    const r = await t.json<{ refs: { tavern?: TavernAccount } }>('Sela', 'GET', '/api/entities/p_tavern');
    /* Ansehen 0.4 + 0.2 + 0.1 = 0.7, Verpflegung 2 × 1.5 + 1 = 4, Unterhaltung 0.2 → 3. */
    expect(r.refs.tavern).toMatchObject({ alley: 4, alleyFrom: 'hand', standing: 0.7, fare: 4, success: 3 });
    expect(JSON.stringify((await t.repo.getEntity('p_tavern'))!.components)).not.toMatch(/success/);
  });

  it('D105: die Taverne darf als Fassung den Ort aus dem Buch ersetzen', async () => {
    const t = await aufbau();
    await t.repo.putEntity(art('p_book', 'Place', 'Old manor'));
    const e = (await t.repo.getEntity('p_tavern'))!;
    const r = await t.als('Mira', 'PUT', '/api/entities/p_tavern', { payload: { ...e, relations: [...(e.relations ?? []), { id: 'ov1', type: 'overrides', to: 'p_book', props: {} }] } });
    expect(r.statusCode, r.body).toBe(200);
    /* Umgekehrt nicht: ein Ort ersetzt keine Taverne. */
    const o = (await t.repo.getEntity('p_alley'))!;
    const n = await t.als('Mira', 'PUT', '/api/entities/p_alley', { payload: { ...o, relations: [...(o.relations ?? []), { id: 'ov2', type: 'overrides', to: 'p_tavern', props: {} }] } });
    expect(n.statusCode).toBe(422);
    expect(n.json().issues.map((i: { code: string }) => i.code)).toContain('overrides_other_type');
  });

  it('kein refs.tavern an einem Ort, der keine Taverne ist', async () => {
    const t = await aufbau();
    const r = await t.json<{ refs: { tavern?: TavernAccount } }>('Sela', 'GET', '/api/entities/p_smithy');
    expect(r.refs.tavern).toBeUndefined();
  });
});
