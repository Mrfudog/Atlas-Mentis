/**
 * **Play › Alley** (REQ-406): die Angestellten einer Taverne (`worksAt`),
 * die Bilanz der Woche und „Roll the week" — gewürfelt am Server, ein
 * Eintrag im Log der Taverne. Leitung und Spielerin nebeneinander: eine
 * verborgene Angestellte zählt für die Spielerin nicht, die Tabelle der
 * Leitung würfelt nur die Leitung. Erfundene Artikel, kein Kampagneninhalt.
 */
import { describe, expect, it } from 'vitest';
import type { BuildingRow, Entity, RollEntry } from '@nw/model';
import type { Tavernenwoche } from '../src/besitz.js';
import { tisch } from './hilfen/tisch.js';

let n = 0;
const art = (id: string, typ: string, name: string, components: Record<string, unknown> = {}, relations: Entity['relations'] = []): Entity => ({
  id,
  interfaces: [typ],
  name,
  components: { Identity: { name, id: `x-${++n}`, aliases: [] }, Status: { status: 'ready' }, ...components },
  relations: [{ id: `${id}~l`, type: 'inLayer', to: 'ly_a', props: {} }, ...relations],
});
const geheim = { Visibility: { audience: 'gm' } };

const artikel: Entity[] = [
  { id: 'ly_a', interfaces: ['Layer'], name: 'A', components: { Identity: { name: 'A', id: 'layer-1', aliases: [] }, Layer: { order: 10 } }, relations: [] },
  {
    id: 'camp_a', interfaces: ['Campaign'], name: 'Run', components: { Identity: { name: 'Run', id: 'campaign-1', aliases: [] } },
    relations: [{ id: 'c~a', type: 'activates', to: 'ly_a', props: { order: 10 } }],
  },
  art('street', 'Place', 'Lantern Row'),
  art('party', 'Party', 'Lantern Band', { Visibility: { audience: 'public' } }, [{ id: 'pa~1', type: 'partyOf', to: 'camp_a', props: {} }, { id: 'pa~2', type: 'carries', to: 'inv_band', props: {} }]),
  art('inv_band', 'Inventory', 'Band chest', { Inventory: { copper: 100 } }),
  art('pc_sela', 'PlayerCharacter', 'Sela', {}, [{ id: 'ps~1', type: 'memberOfParty', to: 'party', props: {} }]),
  art('pc_rook', 'PlayerCharacter', 'Rook', {}, [{ id: 'pr~1', type: 'memberOfParty', to: 'party', props: {} }]),
  art('cond_fest', 'Condition', 'Alley festival', { Condition: { kind: 'status' }, Effects: { effects: [{ id: 'inc', target: 'tavern.income', op: 'add', value: '50' }] } }),
  art('shop', 'Shop', 'Bent Nail', { Place: { stage: 2 } }, [{ id: 's~1', type: 'partOf', to: 'street', props: { rank: 2 } }]),
  art('tavern', 'Tavern', 'The Lantern', { Place: { stage: 1 }, Tavern: { cook: 0, kitchen: 1, drinks: 1, reputation: 10, license: 2 } }, [
    { id: 't~1', type: 'partOf', to: 'street', props: { rank: 1 } },
    { id: 't~2', type: 'tableFor', to: 'events', props: {} },
    { id: 't~3', type: 'ownedBy', to: 'party', props: {} },
  ]),
  art('events', 'Table', 'Week events', { ...geheim, Table: { die: '1d4', columns: ['d4', 'Event'], rows: [{ cells: ['1–4', 'Festival: [[cond_fest|Alley festival]]'] }] } }),
  art('cook', 'Creature', 'Ann', {}, [{ id: 'k~1', type: 'worksAt', to: 'tavern', props: { role: 'cook', level: 2 } }]),
  art('server', 'Creature', 'Bo', {}, [{ id: 'b~1', type: 'worksAt', to: 'tavern', props: { role: 'server', level: 1 } }]),
  art('spy', 'Creature', 'Hidden cook', geheim, [{ id: 'h~1', type: 'worksAt', to: 'tavern', props: { role: 'cook', level: 5 } }]),
];

const konten = {
  Mira: { roles: { camp_a: 'gm' as const } },
  Sela: { roles: { camp_a: 'player' as const }, actorIds: ['pc_sela'] },
  Gast: { roles: {} },
};

interface Uebersicht {
  rows: BuildingRow[];
}

describe('Play › Alley: staff and the weekly balance (REQ-406)', () => {
  it('the GM sees all staff; the best cook sets the recipe level; the week pays wages, supplies and licences', async () => {
    const t = await tisch({ kampagne: 'camp_a', artikel, konten });
    const u = await t.json<Uebersicht>('Mira', 'GET', '/api/places/street/holdings');
    const tav = u.rows.find((r) => r.id === 'tavern')!;
    expect(tav.staff!.map((s) => `${s.name}:${s.role}:${s.level}`)).toEqual(['Hidden cook:cook:5', 'Ann:cook:2', 'Bo:server:1']);
    /* Gasse 2 → Ansehen 0.2 + 0 + 1 = 1.2; Verpflegung 5 × 1 + 1 = 6; Abend 7.2. */
    expect(tav.tavern).toMatchObject({ cook: 5, cookFrom: 'staff', success: 7.2 });
    /* 7 Abende: 50.4; Vorräte 20 % 10.08; Löhne 8 × 0.1 × 7 = 5.6; Lizenzen 2. */
    expect(tav.tavern!.balance).toEqual({ evenings: 7, income: 50.4, supplies: 10.08, wages: 5.6, license: 2, balance: 32.72 });
  });

  it('the player: a hidden member of staff neither shows nor counts — not for the cook, not for the wages', async () => {
    const t = await tisch({ kampagne: 'camp_a', artikel, konten });
    const u = await t.json<Uebersicht>('Sela', 'GET', '/api/places/street/holdings');
    const tav = u.rows.find((r) => r.id === 'tavern')!;
    expect(tav.staff!.map((s) => s.name)).toEqual(['Ann', 'Bo']);
    expect(tav.tavern).toMatchObject({ cook: 2, success: 3.6 });
    expect(tav.tavern!.balance).toMatchObject({ wages: 2.1 });
    expect(JSON.stringify(u)).not.toContain('Hidden cook');
  });
});

describe('POST /api/taverns/:id/week (REQ-406)', () => {
  it('the GM rolls the week: balance and event, one entry in the tavern’s rolls log', async () => {
    const t = await tisch({ kampagne: 'camp_a', artikel, konten });
    const r = await t.als('Mira', 'POST', '/api/taverns/tavern/week', { payload: { hidden: true } });
    expect(r.statusCode, r.body).toBe(200);
    const w = r.json<Tavernenwoche>();
    /* R3: das Ereignis wird Zustand der Woche — +50 % Einnahmen: 75.6 − 15.12 − 5.6 − 2. */
    expect(w.conditions.map((c) => c.name)).toEqual(['Alley festival']);
    expect(w.week).toMatchObject({ income: 75.6, incomePct: 150, balance: 52.88 });
    expect(w.event).toMatchObject({ table: { id: 'events', name: 'Week events' }, die: '1d4', text: 'Festival: [[cond_fest|Alley festival]]' });
    expect(w.event!.total).toBeGreaterThanOrEqual(1);
    expect(w.entry).toMatchObject({ label: 'Tavern week', subject: 'tavern', hidden: true, campaign: 'camp_a' });
    expect(w.entry.note).toMatch(/^Balance \+52\.88 gp · 7 evenings, income \+75\.6 gp \(150 %\).*This week: Alley festival · Booked to Band chest \(not stowed\)$/);
    /* REQ-408: die Bilanz liegt als Münzen nicht verstaut im Gruppeninventar; der Beutel bleibt. */
    expect(w.booked).toEqual({ inventory: { id: 'inv_band', name: 'Band chest' }, copper: 5288, shortfall: 0 });
    expect((await t.repo.getEntity('inv_band'))!.components?.['Inventory']).toMatchObject({ copper: 100, unstowedCopper: 5288 });
    /* Der Zustand steht an der Taverne und gilt beim Lesen weiter. */
    expect((await t.repo.getEntity('tavern'))!.components?.['Tavern']).toMatchObject({ conditions: ['cond_fest'] });
    const u = await t.json<Uebersicht>('Mira', 'GET', '/api/places/street/holdings');
    expect(u.rows.find((x) => x.id === 'tavern')!.tavern).toMatchObject({ conditions: [{ id: 'cond_fest' }], balance: { balance: 52.88 } });
    const log = await t.json<{ entries: RollEntry[] }>('Mira', 'GET', '/api/rolls?subject=tavern');
    expect(log.entries.map((e) => e.label)).toEqual(['Tavern week']);
    /* Verdeckt: die Spielerin sieht den Eintrag der Leitung nicht. */
    expect((await t.json<{ entries: RollEntry[] }>('Sela', 'GET', '/api/rolls?subject=tavern')).entries).toEqual([]);
  });

  it('R5: only the GM rolls the week — the player gets 403 with what to do', async () => {
    const t = await tisch({ kampagne: 'camp_a', artikel, konten });
    const r = await t.als('Sela', 'POST', '/api/taverns/tavern/week', { payload: {} });
    expect(r.statusCode).toBe(403);
    expect(r.json().error).toMatch(/Only the GM rolls/);
    expect((await t.json<{ entries: RollEntry[] }>('Mira', 'GET', '/api/rolls?subject=tavern')).entries).toEqual([]);
  });

  it('refusals say what to do: no role 403, not a tavern 404, signed out 401', async () => {
    const t = await tisch({ kampagne: 'camp_a', artikel, konten });
    const gast = await t.als('Gast', 'POST', '/api/taverns/tavern/week', { payload: {} });
    expect(gast.statusCode).toBe(403);
    expect(gast.json().error).toMatch(/Only the GM rolls/);
    expect((await t.als('Mira', 'POST', '/api/taverns/shop/week', { payload: {} })).statusCode).toBe(404);
    expect((await t.app.inject({ method: 'POST', url: '/api/taverns/tavern/week', payload: {} })).statusCode).toBe(401);
  });
});

describe('Musicians and downtime (REQ-406, D112)', () => {
  it('a musician at level 3 adds +2 to the entertainment', async () => {
    const t = await tisch({ kampagne: 'camp_a', artikel: [...artikel, art('bard', 'Creature', 'Lute', {}, [{ id: 'l~1', type: 'worksAt', to: 'tavern', props: { role: 'musician', level: 3 } }])], konten });
    const u = await t.json<Uebersicht>('Sela', 'GET', '/api/places/street/holdings');
    expect(u.rows.find((x) => x.id === 'tavern')!.tavern).toMatchObject({ staffEntertainment: 2, entertainment: 2 });
  });

  it('the player sets her own downtime; cooking makes her one level better than the best cook, without wage', async () => {
    const t = await tisch({ kampagne: 'camp_a', artikel, konten });
    const r = await t.als('Sela', 'PUT', '/api/characters/pc_sela/downtime', { payload: { activity: 'cook', note: 'Stew' } });
    expect(r.statusCode, r.body).toBe(200);
    const u = await t.json<Uebersicht>('Sela', 'GET', '/api/places/street/holdings');
    const tav = u.rows.find((x) => x.id === 'tavern')!.tavern!;
    expect(tav.downtime).toEqual([
      { id: 'pc_rook', name: 'Rook' },
      { id: 'pc_sela', name: 'Sela', activity: 'cook', note: 'Stew' },
    ]);
    /* Ihr bester sichtbarer Koch ist Ann (2): Sela kocht auf 3, ohne Lohn. */
    expect(tav).toMatchObject({ cook: 3, cookFrom: 'staff' });
    expect(tav.balance!.wages).toBe(2.1);
  });

  it('another character: only the GM; an activity not on the list: 422 with what to do', async () => {
    const t = await tisch({ kampagne: 'camp_a', artikel, konten });
    const fremd = await t.als('Sela', 'PUT', '/api/characters/pc_rook/downtime', { payload: { activity: 'craft' } });
    expect(fremd.statusCode).toBe(403);
    expect(fremd.json().error).toMatch(/own character/);
    expect((await t.als('Mira', 'PUT', '/api/characters/pc_rook/downtime', { payload: { activity: 'craft' } })).statusCode).toBe(200);
    const falsch = await t.als('Sela', 'PUT', '/api/characters/pc_sela/downtime', { payload: { activity: 'nap' } });
    expect(falsch.statusCode).toBe(422);
    expect(falsch.json().error).toMatch(/Choose one from the list/);
    expect((await t.als('Mira', 'PUT', '/api/characters/tavern/downtime', { payload: { activity: 'cook' } })).statusCode).toBe(404);
  });
});
