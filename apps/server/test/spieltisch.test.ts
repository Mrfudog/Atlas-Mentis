/**
 * **Der Spieltisch** (Auftrag der Leitung 01.12.2026, REQ-409):
 * `GET /api/play/table` — Sitzung mit Karte, Szene und Boards, eigene
 * Figuren, die Gruppe mit allen Mitgliedern und ihrem Inventar, was der
 * Gruppe gehört. Leitung und Spielerin nebeneinander; was verborgen ist,
 * steht für die Spielerin nicht da, auch nicht als Name.
 * Erfundene Artikel, kein Kampagneninhalt.
 */
import { describe, expect, it } from 'vitest';
import type { Entity } from '@nw/model';
import type { PlayTable } from '../src/spielschirm.js';
import { tisch } from './hilfen/tisch.js';

let n = 0;
const art = (id: string, typ: string, name: string, extra: { components?: Record<string, unknown>; relations?: Entity['relations'] } = {}): Entity => ({
  id,
  interfaces: [typ],
  name,
  components: { Identity: { name, id: `x-${++n}`, aliases: [] }, Status: { status: 'ready' }, ...(extra.components ?? {}) },
  relations: [{ id: `${id}~l`, type: 'inLayer', to: 'ly_a', props: {} }, ...(extra.relations ?? [])],
});
const geheim = { Visibility: { audience: 'gm' } };

const artikel: Entity[] = [
  { id: 'ly_a', interfaces: ['Layer'], name: 'A', components: { Identity: { name: 'A', id: 'layer-1', aliases: [] }, Layer: { order: 10 } }, relations: [] },
  {
    id: 'camp_a', interfaces: ['Campaign'], name: 'Run', components: { Identity: { name: 'Run', id: 'campaign-1', aliases: [] } },
    relations: [{ id: 'c~a', type: 'activates', to: 'ly_a', props: { order: 10 } }],
  },
  art('party', 'Party', 'Lantern Band', { relations: [{ id: 'p~1', type: 'partyOf', to: 'camp_a', props: {} }, { id: 'p~2', type: 'carries', to: 'inv', props: {} }] }),
  art('inv', 'Inventory', 'Band chest'),
  art('pc_sela', 'PlayerCharacter', 'Sela', { relations: [{ id: 's~1', type: 'memberOfParty', to: 'party', props: {} }] }),
  art('pc_rook', 'PlayerCharacter', 'Rook', { relations: [{ id: 'r~1', type: 'memberOfParty', to: 'party', props: {} }] }),
  art('npc_spy', 'Creature', 'Hidden ally', { components: geheim, relations: [{ id: 'h~1', type: 'memberOfParty', to: 'party', props: {} }] }),
  art('map_a', 'Map', 'Harbour map', { components: { Map: {} } }),
  art('scene_a', 'Scene', 'At the docks'),
  art('sess_old', 'Session', 'Session 1', { components: { Time: { sort: 1 } } }),
  art('sess_now', 'Session', 'Session 2', { components: { Time: { sort: 2 }, Session: { activeMap: 'map_a', activeScene: 'scene_a' } } }),
  art('board_a', 'Board', 'Clues', { relations: [{ id: 'b~1', type: 'partOf', to: 'sess_now', props: {} }] }),
  art('board_gm', 'Board', 'GM notes', { components: geheim, relations: [{ id: 'bg~1', type: 'partOf', to: 'sess_now', props: {} }] }),
  art('board_camp', 'Board', 'Alpha campaign board', { relations: [{ id: 'bc~1', type: 'partOf', to: 'camp_a', props: {} }] }),
  art('street', 'Place', 'Lantern Row'),
  art('tavern', 'Place', 'The Lantern', { components: { Place: { stage: 2 } }, relations: [{ id: 't~1', type: 'ownedBy', to: 'party', props: {} }, { id: 't~2', type: 'partOf', to: 'street', props: {} }] }),
  art('cellar', 'Place', 'Hidden cellar', { components: geheim, relations: [{ id: 'ce~1', type: 'ownedBy', to: 'pc_rook', props: {} }] }),
];

const konten = {
  Mira: { roles: { camp_a: 'gm' as const } },
  Sela: { roles: { camp_a: 'player' as const }, actorIds: ['pc_sela'] },
};

describe('GET /api/play/table', () => {
  it('the GM sees the running session, its boards, the whole party, its chest and what it owns', async () => {
    const t = await tisch({ kampagne: 'camp_a', artikel, konten });
    const a = await t.json<PlayTable>('Mira', 'GET', '/api/play/table');
    expect(a.leads).toBe(true);
    expect(a.session).toEqual({
      id: 'sess_now', name: 'Session 2',
      map: { id: 'map_a', name: 'Harbour map' }, encounter: null, scene: { id: 'scene_a', name: 'At the docks' },
    });
    /* Die der Sitzung zuerst, dann das der Kampagne — die Bühne nimmt das erste. */
    expect(a.boards.map((b) => `${b.name}:${b.of}`)).toEqual(['Clues:session', 'GM notes:session', 'Alpha campaign board:campaign']);
    expect(a.characters).toEqual([]);
    expect(a.parties).toHaveLength(1);
    expect(a.parties[0]).toMatchObject({ id: 'party', name: 'Lantern Band', inventory: { id: 'inv', name: 'Band chest' } });
    expect(a.parties[0]!.members.map((m) => m.name)).toEqual(['Hidden ally', 'Rook', 'Sela']);
    expect(a.holdings).toEqual([
      expect.objectContaining({ id: 'cellar', owner: 'Rook', street: null }),
      expect.objectContaining({ id: 'tavern', stage: 2, owner: 'Lantern Band', street: { id: 'street', name: 'Lantern Row' } }),
    ]);
  });

  it('a player gets the same table with less in it: her character first, nothing hidden, not even a name', async () => {
    const t = await tisch({ kampagne: 'camp_a', artikel, konten });
    const a = await t.json<PlayTable>('Sela', 'GET', '/api/play/table');
    expect(a.leads).toBe(false);
    expect(a.characters).toEqual([{ id: 'pc_sela', name: 'Sela' }]);
    expect(a.parties[0]!.members.map((m) => `${m.name}${m.own ? '*' : ''}`)).toEqual(['Sela*', 'Rook']);
    expect(a.boards.map((b) => b.name)).toEqual(['Clues', 'Alpha campaign board']);
    expect(a.holdings.map((h) => h.id)).toEqual(['tavern']);
    const text = JSON.stringify(a);
    for (const nie of ['Hidden ally', 'GM notes', 'Hidden cellar']) expect(text).not.toContain(nie);
  });

  it('?session= picks another session; without sign-in 401', async () => {
    const t = await tisch({ kampagne: 'camp_a', artikel, konten });
    const a = await t.json<PlayTable>('Mira', 'GET', '/api/play/table?session=sess_old');
    expect(a.session).toMatchObject({ id: 'sess_old', map: null, scene: null });
    expect(a.boards.map((b) => b.of)).toEqual(['campaign']);
    expect((await t.als(null, 'GET', '/api/play/table')).statusCode).toBe(401);
  });
});

describe('The campaign state in Play (REQ-411, REQ-412)', () => {
  const mehr = [
    ...artikel,
    art('board_prep', 'Board', 'Prep wall'),
    art('board_secret', 'Board', 'Villain plans', { components: geheim }),
  ];

  it('the GM sets the current session and the mode; Play opens that session for everyone', async () => {
    const t = await tisch({ kampagne: 'camp_a', artikel: mehr, konten });
    expect((await t.json<PlayTable>('Sela', 'GET', '/api/play/table')).state).toEqual({ session: null, mode: null });
    const r = await t.als('Mira', 'PUT', '/api/campaigns/camp_a/state', { payload: { session: 'sess_old', mode: 'play' } });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toEqual({ session: 'sess_old', mode: 'play', boards: [] });
    /* Ohne ?session= nimmt Play die aktuelle — vor „jüngste mit Karte". */
    const sela = await t.json<PlayTable>('Sela', 'GET', '/api/play/table');
    expect(sela.session).toMatchObject({ id: 'sess_old' });
    expect(sela.state).toEqual({ session: { id: 'sess_old', name: 'Session 1' }, mode: 'play' });
    expect((await t.json<{ session: string }>('Sela', 'GET', '/api/play')).session).toBe('sess_old');
    /* Die Leitung bekommt die Sitzungen zur Wahl. */
    const mira = await t.json<PlayTable>('Mira', 'GET', '/api/play/table');
    expect(mira.state.sessions!.map((s) => s.id)).toEqual(['sess_now', 'sess_old']);
    /* Leeren: wieder die Regel von vorher. */
    await t.json('Mira', 'PUT', '/api/campaigns/camp_a/state', { session: null });
    expect((await t.json<PlayTable>('Sela', 'GET', '/api/play/table')).session).toMatchObject({ id: 'sess_now' });
  });

  it('more boards for the GM in Play; the player’s Play stays as it is', async () => {
    const t = await tisch({ kampagne: 'camp_a', artikel: mehr, konten });
    await t.json('Mira', 'PUT', '/api/campaigns/camp_a/state', { boards: ['board_prep', 'board_secret'] });
    const mira = await t.json<PlayTable>('Mira', 'GET', '/api/play/table');
    expect(mira.boards.map((b) => `${b.name}:${b.of}`)).toEqual([
      'Clues:session', 'GM notes:session', 'Alpha campaign board:campaign', 'Prep wall:extra', 'Villain plans:extra',
    ]);
    const sela = await t.json<PlayTable>('Sela', 'GET', '/api/play/table');
    expect(sela.boards.map((b) => b.name)).toEqual(['Clues', 'Alpha campaign board']);
    expect(sela.state).not.toHaveProperty('playBoards');
    expect(JSON.stringify(sela)).not.toContain('Prep wall');
    /* Einzeln dazu und weg — zwei Schirme der Leitung überschreiben einander nicht. */
    expect(await t.json('Mira', 'PUT', '/api/campaigns/camp_a/state', { removeBoard: 'board_prep' })).toMatchObject({ boards: ['board_secret'] });
    expect(await t.json('Mira', 'PUT', '/api/campaigns/camp_a/state', { addBoard: 'board_prep' })).toMatchObject({ boards: ['board_secret', 'board_prep'] });
    expect(await t.json('Mira', 'PUT', '/api/campaigns/camp_a/state', { addBoard: 'board_prep' })).toMatchObject({ boards: ['board_secret', 'board_prep'] });
    expect((await t.als('Mira', 'PUT', '/api/campaigns/camp_a/state', { payload: { addBoard: 'party' } })).statusCode).toBe(400);
    /* Modus leeren: Play wie vorher. */
    expect(await t.json('Mira', 'PUT', '/api/campaigns/camp_a/state', { mode: 'play' })).toMatchObject({ mode: 'play' });
    expect(await t.json('Mira', 'PUT', '/api/campaigns/camp_a/state', { mode: null })).toMatchObject({ mode: null });
  });

  it('without a session the GM still has the campaign board on the stage; the player has none', async () => {
    const ohne = artikel.filter((e) => !e.id.startsWith('sess_') && e.id !== 'board_a' && e.id !== 'board_gm');
    const t = await tisch({ kampagne: 'camp_a', artikel: ohne, konten });
    expect((await t.json<PlayTable>('Mira', 'GET', '/api/play/table')).boards).toEqual([{ id: 'board_camp', name: 'Alpha campaign board', of: 'campaign' }]);
    expect((await t.json<PlayTable>('Sela', 'GET', '/api/play/table')).boards).toEqual([]);
  });

  it('refusals say what to do: the player 403, a wrong session or board 400, a bad mode 400', async () => {
    const t = await tisch({ kampagne: 'camp_a', artikel: mehr, konten });
    const sela = await t.als('Sela', 'PUT', '/api/campaigns/camp_a/state', { payload: { mode: 'play' } });
    expect(sela.statusCode).toBe(403);
    expect(sela.json().error).toMatch(/Only the GM/);
    expect((await t.als('Mira', 'PUT', '/api/campaigns/camp_a/state', { payload: { session: 'board_a' } })).statusCode).toBe(400);
    expect((await t.als('Mira', 'PUT', '/api/campaigns/camp_a/state', { payload: { boards: ['sess_now'] } })).statusCode).toBe(400);
    expect((await t.als('Mira', 'PUT', '/api/campaigns/camp_a/state', { payload: { mode: 'fight' } })).statusCode).toBe(400);
    expect((await t.als('Mira', 'PUT', '/api/campaigns/party/state', { payload: { mode: 'play' } })).statusCode).toBe(404);
    expect((await t.repo.getEntity('camp_a'))!.components?.['CampaignState']).toBeUndefined();
  });
});
