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
  art('shop', 'Shop', 'Bent Nail', { Place: { stage: 2 } }, [{ id: 's~1', type: 'partOf', to: 'street', props: { rank: 2 } }]),
  art('tavern', 'Tavern', 'The Lantern', { Place: { stage: 1 }, Tavern: { cook: 0, kitchen: 1, drinks: 1, reputation: 10, license: 2 } }, [
    { id: 't~1', type: 'partOf', to: 'street', props: { rank: 1 } },
    { id: 't~2', type: 'tableFor', to: 'events', props: {} },
  ]),
  art('events', 'Table', 'Week events', { ...geheim, Table: { die: '1d4', columns: ['d4', 'Event'], rows: [{ cells: ['1–4', 'Quiet week'] }] } }),
  art('cook', 'Creature', 'Ann', {}, [{ id: 'k~1', type: 'worksAt', to: 'tavern', props: { role: 'cook', level: 2 } }]),
  art('server', 'Creature', 'Bo', {}, [{ id: 'b~1', type: 'worksAt', to: 'tavern', props: { role: 'server', level: 1 } }]),
  art('spy', 'Creature', 'Hidden cook', geheim, [{ id: 'h~1', type: 'worksAt', to: 'tavern', props: { role: 'cook', level: 5 } }]),
];

const konten = {
  Mira: { roles: { camp_a: 'gm' as const } },
  Sela: { roles: { camp_a: 'player' as const } },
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
    expect(w.week.balance).toBe(32.72);
    expect(w.event).toMatchObject({ table: { id: 'events', name: 'Week events' }, die: '1d4', text: 'Quiet week' });
    expect(w.event!.total).toBeGreaterThanOrEqual(1);
    expect(w.entry).toMatchObject({ label: 'Tavern week', subject: 'tavern', hidden: true, campaign: 'camp_a' });
    expect(w.entry.note).toMatch(/^Balance \+32\.72 gp · 7 evenings.*Event \d: Quiet week$/);
    const log = await t.json<{ entries: RollEntry[] }>('Mira', 'GET', '/api/rolls?subject=tavern');
    expect(log.entries.map((e) => e.label)).toEqual(['Tavern week']);
    /* Verdeckt: die Spielerin sieht den Eintrag der Leitung nicht. */
    expect((await t.json<{ entries: RollEntry[] }>('Sela', 'GET', '/api/rolls?subject=tavern')).entries).toEqual([]);
  });

  it('the player rolls her week: her balance, no event from the GM’s table, an open entry the GM sees', async () => {
    const t = await tisch({ kampagne: 'camp_a', artikel, konten });
    const r = await t.als('Sela', 'POST', '/api/taverns/tavern/week', { payload: {} });
    expect(r.statusCode, r.body).toBe(200);
    const w = r.json<Tavernenwoche>();
    expect(w.event).toBeUndefined();
    expect(w.week.wages).toBe(2.1);
    expect(w.entry).toMatchObject({ expr: '', total: w.week.balance, label: 'Tavern week' });
    expect(JSON.stringify(w)).not.toMatch(/Week events|Hidden cook/);
    const log = await t.json<{ entries: RollEntry[] }>('Mira', 'GET', '/api/rolls?subject=tavern');
    expect(log.entries.map((e) => e.by.name)).toEqual(['Sela']);
  });

  it('refusals say what to do: hidden only for the GM, no role 403, not a tavern 404, signed out 401', async () => {
    const t = await tisch({ kampagne: 'camp_a', artikel, konten });
    const verdeckt = await t.als('Sela', 'POST', '/api/taverns/tavern/week', { payload: { hidden: true } });
    expect(verdeckt.statusCode).toBe(403);
    expect(verdeckt.json().error).toMatch(/Roll openly/);
    const gast = await t.als('Gast', 'POST', '/api/taverns/tavern/week', { payload: {} });
    expect(gast.statusCode).toBe(403);
    expect(gast.json().error).toMatch(/Ask the GM/);
    expect((await t.als('Mira', 'POST', '/api/taverns/shop/week', { payload: {} })).statusCode).toBe(404);
    expect((await t.app.inject({ method: 'POST', url: '/api/taverns/tavern/week', payload: {} })).statusCode).toBe(401);
  });
});
