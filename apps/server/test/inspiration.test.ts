import { beforeEach, describe, expect, it } from 'vitest';
import { START_LAYERS } from '@nw/registry';
import type { Entity } from '@nw/model';
import { tisch, type Tisch } from './hilfen/tisch.js';

/* Inspiration nach Arcadia (REQ-407): die Routen unter `/api/inspiration`,
   Leitung und Spielerin nebeneinander. Erfundene Figuren, kein Regeltext. */

const ident = (name: string, id: string) => ({ Identity: { name, id, aliases: [] as string[] } });
const art = (id: string, typ: string, name: string, nr: string, extra: Partial<Entity> = {}): Entity => ({
  id,
  interfaces: [typ],
  name,
  components: { ...ident(name, nr), Status: { status: 'ready' }, ...(extra.components ?? {}) },
  relations: extra.relations ?? [],
});

function bestand(an = true): Entity[] {
  return [
    ...START_LAYERS,
    art('k', 'Campaign', 'Run', 'campaign-0001', {
      relations: an ? [{ id: 'k~insp', type: 'activates', to: 'ly_rs_inspiration', props: {} }] : [],
    }),
    art('g', 'Party', 'Band', 'party-0001', { relations: [{ id: 'g~1', type: 'partyOf', to: 'k', props: {} }] }),
    art('ada', 'Creature', 'Ada', 'creature-0001', {
      components: { Vitals: { inspirationPoints: 0, inspirationPotency: 1 } },
      relations: [{ id: 'ada~1', type: 'memberOfParty', to: 'g', props: {} }],
    }),
    art('bo', 'Creature', 'Bo', 'creature-0002', {
      components: { Vitals: { inspirationPoints: 1 } },
      relations: [{ id: 'bo~1', type: 'memberOfParty', to: 'g', props: {} }],
    }),
    art('fremd', 'Creature', 'Stranger', 'creature-0003'),
  ];
}

const konten = {
  Mira: { roles: { k: 'gm' as const } },
  Sela: { roles: { k: 'player' as const }, actorIds: ['ada'] },
};

type Stand = {
  applies: boolean;
  lead: boolean;
  characters: { id: string; points: number; potency: number; cap: number; offerTo: string | null; mine: boolean }[];
  uses: { key: string; rule?: { text: string } }[];
  nat1: { roll: string; actor: { id: string } }[];
  log: { kind: string; text: string }[];
};

describe('Inspiration nach Arcadia', () => {
  let t: Tisch;
  const figur = async (wer: string, id: string) => (await t.json<Stand>(wer, 'GET', '/api/inspiration')).characters.find((c) => c.id === id)!;

  beforeEach(async () => {
    t = await tisch({ kampagne: 'k', artikel: bestand(), konten });
  });

  it('ohne das Regelsystem gilt nichts, und die Routen sagen, was zu tun ist', async () => {
    const aus = await tisch({ kampagne: 'k', artikel: bestand(false), konten });
    expect((await aus.json<Stand>('Mira', 'GET', '/api/inspiration')).applies).toBe(false);
    const r = await aus.als('Mira', 'POST', '/api/inspiration/session-start');
    expect(r.statusCode).toBe(409);
    expect(r.json().error).toContain('Turn on the rule system Inspiration');
  });

  it('die Gruppe sieht, wer wie viel hat — die Fremde nicht', async () => {
    const s = await t.json<Stand>('Sela', 'GET', '/api/inspiration');
    expect(s.applies).toBe(true);
    expect(s.lead).toBe(false);
    expect(s.characters.map((c) => c.id)).toEqual(['ada', 'bo']);
    expect(s.characters.find((c) => c.id === 'ada')).toMatchObject({ points: 0, potency: 1, cap: 2, mine: true });
    expect(s.uses.map((u) => u.key)).not.toContain('legendaryAction');
    expect((await t.als(null, 'GET', '/api/inspiration')).statusCode).toBe(401);
  });

  it('Sitzungsbeginn: nur die Leitung, je Figur ein Punkt und eine Potenz, mit Protokoll', async () => {
    expect((await t.als('Sela', 'POST', '/api/inspiration/session-start')).statusCode).toBe(403);
    const r = await t.json<{ changes: { id: string; before: { points: number }; after: { points: number; potency: number } }[] }>('Mira', 'POST', '/api/inspiration/session-start');
    expect(r.changes.map((c) => [c.id, c.after.points, c.after.potency])).toEqual([['ada', 1, 1], ['bo', 1, 1]]);
    const s = await t.json<Stand>('Sela', 'GET', '/api/inspiration');
    expect(s.log[0]!.kind).toBe('sessionStart');
  });

  it('einsetzen: eigene Figur ja, fremde nein; ohne Punkt sagt es, woher einer kommt', async () => {
    expect((await t.als('Sela', 'POST', '/api/inspiration/spend', { payload: { actor: 'bo', use: 'secondChance' } })).statusCode).toBe(403);
    const leer = await t.als('Sela', 'POST', '/api/inspiration/spend', { payload: { actor: 'ada', use: 'secondChance' } });
    expect(leer.statusCode).toBe(409);
    expect(leer.json().error).toContain('natural 1');
    await t.json('Mira', 'POST', '/api/inspiration/award', { actor: 'ada', points: 1 });
    await t.json('Sela', 'POST', '/api/inspiration/spend', { actor: 'ada', use: 'fullPockets', note: 'a rope' });
    expect((await figur('Sela', 'ada')).points).toBe(0);
    const log = (await t.json<Stand>('Mira', 'GET', '/api/inspiration')).log;
    expect(log[0]!.text).toBe('Ada spends inspiration: Full pockets. a rope');
  });

  it('Legendäre Aktion: gesperrt, bis die Leitung sie freischaltet', async () => {
    await t.json('Mira', 'POST', '/api/inspiration/award', { actor: 'ada', points: 2 });
    expect((await t.als('Sela', 'POST', '/api/inspiration/spend', { payload: { actor: 'ada', use: 'legendaryAction' } })).statusCode).toBe(403);
    const k = (await t.repo.getEntity('k'))!;
    await t.repo.putEntity({ ...k, components: { ...k.components, Campaign: { inspirationLegendary: 'on' } } });
    await t.json('Sela', 'POST', '/api/inspiration/spend', { actor: 'ada', use: 'legendaryAction' });
    expect((await t.als('Sela', 'POST', '/api/inspiration/spend', { payload: { actor: 'ada', use: 'legendaryAction' } })).statusCode).toBe(409);
    await t.json('Mira', 'POST', '/api/inspiration/award', { actor: 'ada', rest: true });
    await t.json('Sela', 'POST', '/api/inspiration/spend', { actor: 'ada', use: 'legendaryAction' });
  });

  it('Potenz geben: die Spielerin bietet an, die Leitung bestätigt — beim Ziel wird sie ein Punkt', async () => {
    const r = await t.json<{ settled: boolean }>('Sela', 'POST', '/api/inspiration/offer', { from: 'ada', to: 'bo' });
    expect(r.settled).toBe(false);
    expect((await figur('Mira', 'ada')).offerTo).toBe('bo');
    /* Bestätigen darf nur die Leitung. */
    expect((await t.als('Sela', 'POST', '/api/inspiration/decide', { payload: { from: 'ada', accept: true } })).statusCode).toBe(403);
    await t.json('Mira', 'POST', '/api/inspiration/decide', { from: 'ada', accept: true });
    expect(await figur('Mira', 'ada')).toMatchObject({ potency: 0, offerTo: null });
    expect((await figur('Mira', 'bo')).points).toBe(2);
  });

  it('Veto und Zurückziehen lassen die Potenz beim Gebenden', async () => {
    await t.json('Sela', 'POST', '/api/inspiration/offer', { from: 'ada', to: 'bo' });
    await t.json('Mira', 'POST', '/api/inspiration/decide', { from: 'ada', accept: false });
    expect(await figur('Sela', 'ada')).toMatchObject({ potency: 1, offerTo: null });
    await t.json('Sela', 'POST', '/api/inspiration/offer', { from: 'ada', to: 'bo' });
    await t.json('Sela', 'POST', '/api/inspiration/decide', { from: 'ada', accept: false });
    const s = await t.json<Stand>('Sela', 'GET', '/api/inspiration');
    expect(s.log.slice(0, 2).map((l) => l.kind)).toEqual(['withdraw', 'offer']);
  });

  it('nicht an sich selbst und nicht an jemanden ausserhalb der Gruppe', async () => {
    expect((await t.als('Sela', 'POST', '/api/inspiration/offer', { payload: { from: 'ada', to: 'ada' } })).statusCode).toBe(409);
    expect((await t.als('Sela', 'POST', '/api/inspiration/offer', { payload: { from: 'ada', to: 'fremd' } })).statusCode).toBe(422);
  });

  it('eine natürliche 1 schlägt einen Punkt vor; einmal entschieden ist sie weg', async () => {
    const ev = await t.repo.appendEvent('roll', 'ada', { expr: '1d20+2', total: 3, rolls: [1], nat: 1, by: { id: 'x', name: 'Sela' }, actor: { id: 'ada', name: 'Ada' }, campaign: 'k', session: null });
    await t.repo.appendEvent('roll', 'bo', { expr: '1d20', total: 12, rolls: [12], nat: 12, actor: { id: 'bo', name: 'Bo' }, campaign: 'k', session: null });
    const s = await t.json<Stand>('Sela', 'GET', '/api/inspiration');
    expect(s.nat1.map((n) => n.roll)).toEqual([ev]);
    /* Die Figur eines anderen entscheidet die Spielerin nicht. */
    const fremd = await t.repo.appendEvent('roll', 'bo', { expr: '1d20', total: 1, rolls: [1], nat: 1, actor: { id: 'bo', name: 'Bo' }, campaign: 'k', session: null });
    expect((await t.als('Sela', 'POST', '/api/inspiration/nat1', { payload: { roll: fremd, accept: true } })).statusCode).toBe(403);
    expect((await t.json<{ gained: number }>('Sela', 'POST', '/api/inspiration/nat1', { roll: ev, accept: true })).gained).toBe(1);
    expect((await t.als('Sela', 'POST', '/api/inspiration/nat1', { payload: { roll: ev, accept: true } })).statusCode).toBe(409);
    expect((await figur('Sela', 'ada')).points).toBe(1);
    await t.json('Mira', 'POST', '/api/inspiration/nat1', { roll: fremd, accept: false });
    expect((await t.json<Stand>('Mira', 'GET', '/api/inspiration')).nat1).toEqual([]);
  });

  it('Vergabe nur durch die Leitung, und nie über die Grenze', async () => {
    expect((await t.als('Sela', 'POST', '/api/inspiration/award', { payload: { actor: 'ada', points: 1 } })).statusCode).toBe(403);
    const r = await t.json<{ points: number }>('Mira', 'POST', '/api/inspiration/award', { actor: 'bo', points: 5 });
    expect(r.points).toBe(1);
    expect((await figur('Mira', 'bo')).points).toBe(2);
    await t.json('Mira', 'POST', '/api/inspiration/award', { actor: 'bo', potency: 1, note: 'held the gate' });
    expect((await figur('Mira', 'bo')).potency).toBe(1);
    expect((await t.als('Mira', 'POST', '/api/inspiration/award', { payload: { actor: 'bo' } })).statusCode).toBe(422);
  });

  it('der Regeltext kommt aus dem Regelartikel der Kampagne', async () => {
    await t.repo.putEntity(art('r2', 'Rule', 'Zweite Chance', 'rule-0002', { components: { Rule: { key: 'secondChance', kind: 'option' }, Description: { description: 'Text der Leitung.' } } }));
    const s = await t.json<Stand>('Sela', 'GET', '/api/inspiration');
    expect(s.uses.find((u) => u.key === 'secondChance')!.rule!.text).toBe('Text der Leitung.');
    await t.repo.putEntity(art('r3', 'Rule', 'Volle Taschen', 'rule-0003', { components: { Rule: { key: 'fullPockets', kind: 'option' }, Prose: { paragraph: [{ id: 'a', value: 'Erster.' }, { id: 'b', value: 'Zweiter.' }] } } }));
    const p = await t.json<Stand>('Sela', 'GET', '/api/inspiration');
    expect(p.uses.find((u) => u.key === 'fullPockets')!.rule!.text).toBe('Erster.\n\nZweiter.');
  });

  it('eine Grenze der Kampagne gilt für alle, 0 heisst keine (REQ-410)', async () => {
    const k = (await t.repo.getEntity('k'))!;
    await t.repo.putEntity({ ...k, components: { ...k.components, Campaign: { inspirationMax: 1 } } });
    expect((await figur('Mira', 'bo')).cap).toBe(1);
    expect((await t.als('Sela', 'POST', '/api/inspiration/offer', { payload: { from: 'ada', to: 'bo' } })).statusCode).toBe(409);
    await t.repo.putEntity({ ...k, components: { ...k.components, Campaign: { inspirationMax: 0 } } });
    expect((await figur('Mira', 'bo')).cap).toBeNull();
    await t.json('Mira', 'POST', '/api/inspiration/award', { actor: 'bo', points: 5 });
    expect((await figur('Mira', 'bo')).points).toBe(6);
  });
});

/* Sitzungsbeginn von selbst (REQ-410): läuft eine Sitzung der Kampagne an, bucht der Server ihn einmal. */
describe('Inspiration: Sitzungsbeginn von selbst', () => {
  const mitSitzung = (auto: boolean): Entity[] => {
    const basis = bestand().map((e) =>
      e.id === 'k'
        ? { ...e, components: { ...e.components, Campaign: auto ? { inspirationAuto: 'session' } : {} }, relations: [...(e.relations ?? []), { id: 'k~ly', type: 'activates', to: 'ly_k', props: {} }] }
        : e,
    );
    return [
      ...basis,
      art('ly_k', 'Layer', 'Run layer', 'layer-0101', { components: { Layer: { kind: 'campaign' } } }),
      art('sz', 'Scene', 'Gate', 'scene-0001', { relations: [{ id: 'sz~ly', type: 'inLayer', to: 'ly_k', props: {} }] }),
      art('s1', 'Session', 'Session 1', 'session-0001', { relations: [{ id: 's1~ly', type: 'inLayer', to: 'ly_k', props: {} }] }),
    ];
  };
  const warte = async (t: Tisch, bis: () => Promise<boolean>) => {
    for (let i = 0; i < 40 && !(await bis()); i += 1) await new Promise((r) => setTimeout(r, 25));
  };
  const starts = async (t: Tisch) => (await t.json<Stand>('Mira', 'GET', '/api/inspiration')).log.filter((l) => l.kind === 'sessionStart').length;
  const anspielen = async (t: Tisch) => {
    const s = (await t.json<{ entity?: Entity } & Entity>('Mira', 'GET', '/api/entities/s1'));
    const e = (s.entity ?? s) as Entity;
    const r = await t.als('Mira', 'PUT', '/api/entities/s1', { payload: { ...e, components: { ...e.components, Session: { ...(e.components?.['Session'] ?? {}), activeScene: 'sz' } } } });
    expect(r.statusCode, r.body).toBeLessThan(300);
  };

  it('mit „session“: einmal je Sitzung, von Atlas, Punkte und Potenz auf eins', async () => {
    const t = await tisch({ kampagne: 'k', artikel: mitSitzung(true), konten });
    await anspielen(t);
    await warte(t, async () => (await starts(t)) > 0);
    const s = await t.json<Stand>('Sela', 'GET', '/api/inspiration');
    expect(s.characters.map((c) => [c.id, c.points, c.potency])).toEqual([['ada', 1, 1], ['bo', 1, 1]]);
    expect(s.log[0]!.text).toContain('Session start');
    /* Ein zweites Schreiben an derselben Sitzung bucht nicht noch einmal. */
    await t.json('Mira', 'POST', '/api/inspiration/award', { actor: 'bo', points: 1 });
    await anspielen(t);
    await new Promise((r) => setTimeout(r, 150));
    expect(await starts(t)).toBe(1);
    expect((await t.json<Stand>('Mira', 'GET', '/api/inspiration')).characters.find((c) => c.id === 'bo')!.points).toBe(2);
  });

  it('ohne „session“ (Vorgabe): nur per Knopf', async () => {
    const t = await tisch({ kampagne: 'k', artikel: mitSitzung(false), konten });
    await anspielen(t);
    await new Promise((r) => setTimeout(r, 150));
    expect(await starts(t)).toBe(0);
  });
});
