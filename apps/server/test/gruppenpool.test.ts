/**
 * Gruppenpool für jede Kampagne (T-491): die Leitung wählt eine Vorgabe
 * unter Rules & options, der Server legt die Instanz in der Kampagnenebene
 * an und nennt sie; ein am Tisch festgelegter Pool wird nicht neu
 * gewürfelt, und die Figur trägt ihren Zuschlag über `scoredWith`.
 */
import { describe, expect, it } from 'vitest';
import type { Entity } from '@nw/model';
import { tisch } from './hilfen/tisch.js';

const ebene: Entity = {
  id: 'ly_a',
  interfaces: ['Layer'],
  name: 'A',
  components: { Identity: { name: 'A', id: 'layer-1', aliases: [] }, Layer: { order: 10 } },
  relations: [],
};
const runde: Entity = {
  id: 'camp_a',
  interfaces: ['Campaign'],
  name: 'A',
  components: { Identity: { name: 'A', id: 'campaign-1', aliases: [] } },
  relations: [{ id: 'camp_a~a', type: 'activates', to: 'ly_a', props: { order: 10 } }],
};
const gruppe: Entity = {
  id: 'party_a',
  interfaces: ['Party'],
  name: 'Die Wache',
  components: { Identity: { name: 'Die Wache', id: 'party-1', aliases: [] }, Status: { status: 'ready' } },
  relations: [
    { id: 'po', type: 'partyOf', to: 'camp_a', props: {} },
    { id: 'pl', type: 'inLayer', to: 'ly_a', props: {} },
  ],
};

const aufbau = () =>
  tisch({
    kampagne: 'camp_a',
    artikel: [ebene, runde, gruppe],
    konten: { Mira: { roles: { camp_a: 'gm' } }, Sela: { roles: { camp_a: 'player' } } },
  });

interface Wahl {
  choices: Record<string, { id: string; name: string; generic?: string }[]>;
}

describe('the group pool as a choice for every campaign (T-491)', () => {
  it('lists the built-in methods as choices for the GM and the player alike', async () => {
    const t = await aufbau();
    for (const wer of ['Mira', 'Sela']) {
      const r = await t.json<Wahl>(wer, 'GET', '/api/campaigns/camp_a/rules');
      expect(r.choices['allowsMethod']!.map((c) => c.id)).toEqual([
        'generic:standard-array',
        'generic:point-buy',
        'generic:roll',
        'generic:group-pool',
      ]);
    }
  });

  it('adds an instance in the campaign layer for the GM, not for a player', async () => {
    const t = await aufbau();
    const sela = await t.als('Sela', 'POST', '/api/campaigns/camp_a/ability-methods', { payload: { template: 'group-pool' } });
    expect(sela.statusCode).toBe(403);
    const falsch = await t.als('Mira', 'POST', '/api/campaigns/camp_a/ability-methods', { payload: { template: 'nope' } });
    expect(falsch.statusCode).toBe(400);
    expect(falsch.json().error).toMatch(/Rules & options/);

    const r = await t.als('Mira', 'POST', '/api/campaigns/camp_a/ability-methods', { payload: { template: 'group-pool' } });
    expect(r.statusCode).toBe(201);
    const neu = r.json() as Entity;
    expect(neu.components?.['AbilityMethod']).toEqual({ method: 'roll', template: 'group-pool' });
    expect(neu.relations).toContainEqual(expect.objectContaining({ type: 'inLayer', to: 'ly_a' }));
    const kampagne = (await t.repo.getEntity('camp_a'))!;
    expect(kampagne.relations).toContainEqual(expect.objectContaining({ type: 'allowsMethod', to: neu.id }));
    expect(await t.repo.listEvents({ name: 'abilities.method_added' })).toHaveLength(1);

    /* Danach steht die Vorgabe nicht noch einmal zur Wahl — die Instanz vertritt sie. */
    const wahl = await t.json<Wahl>('Mira', 'GET', '/api/campaigns/camp_a/rules');
    expect(wahl.choices['allowsMethod']!.map((c) => c.id)).not.toContain('generic:group-pool');

    /* Der Assistent bietet sie an, mit dem Würfel der Vorgabe. */
    const ab = await t.json<{ methods: { id: string; dice?: string; scope: string }[] }>('Sela', 'GET', '/api/abilities');
    expect(ab.methods).toEqual([expect.objectContaining({ id: neu.id, dice: '4d6kh3', scope: 'party', template: 'group-pool' })]);
  });

  it('shares a pool fixed at the table and refuses to roll it again, even for the GM', async () => {
    const t = await aufbau();
    const neu = (await t.als('Mira', 'POST', '/api/campaigns/camp_a/ability-methods', { payload: { template: 'group-pool' } })).json() as Entity;
    const m = (await t.repo.getEntity(neu.id))!;
    await t.repo.putEntity({
      ...m,
      components: {
        ...m.components,
        AbilityMethod: { ...m.components!['AbilityMethod'], scores: [18, 15, 13, 11, 11, 10], adjustments: { 'Best rolls': 1, 'Worst rolls': -1 } },
      },
    });
    const ab = await t.json<{ parties: { id: string; pools: Record<string, { values: number[] }> }[] }>('Sela', 'GET', '/api/abilities');
    expect(ab.parties[0]!.pools[neu.id]!.values).toEqual([18, 15, 13, 11, 11, 10]);
    for (const wer of ['Sela', 'Mira']) {
      const r = await t.als(wer, 'POST', '/api/abilities/roll', { payload: { method: neu.id, party: 'party_a' } });
      expect(r.statusCode).toBe(409);
      expect(r.json().pool.values).toEqual([18, 15, 13, 11, 11, 10]);
    }

    /* Die Spielerin legt ihre Figur mit Zuschlag an; der Bogen rechnet ihn. */
    const pc = await t.als('Sela', 'POST', '/api/entities', {
      payload: {
        type: 'PlayerCharacter',
        name: 'Kynric',
        relations: [
          { type: 'memberOfParty', to: 'party_a' },
          { type: 'scoredWith', to: neu.id, props: { adjustment: 'Best rolls', ability: 'cha' } },
        ],
      },
    });
    expect(pc.statusCode).toBe(201);
    const k = (pc.json() as Entity).relations?.find((r) => r.type === 'scoredWith');
    expect(k?.props).toEqual({ adjustment: 'Best rolls', ability: 'cha' });
  });
});
