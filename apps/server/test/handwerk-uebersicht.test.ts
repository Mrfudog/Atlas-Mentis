import { beforeEach, describe, expect, it } from 'vitest';
import { seedRegistry } from '@nw/registry';
import { CAMPAIGN_SETTING, type Entity } from '@nw/model';
import { buildApp } from '../src/app.js';
import { InMemoryRepository } from '../src/repo.js';
import { hashPassword } from '../src/auth.js';

/* Das Handwerks-Dashboard (REQ-401, vorgeschlagen): `GET /api/crafting/overview`.
   Die Leitung sieht Berufe, alle Rezepte, Material von Gruppe und Figuren
   gegen den Bedarf und jeden Auftrag am Tisch; die Spielerin Berufe, die
   Rezepte, die ihre Figur kennt, ihre Aufträge — und kein Material.
   Erfundene Artikel, kein Buchinhalt. */

const PW = 'nebel-wacht-am-tor';
const ident = (name: string, id: string) => ({ Identity: { name, id, aliases: [] as string[] } });
const art = (id: string, typ: string, name: string, nr: string, extra: Partial<Entity> = {}): Entity => ({
  id, interfaces: [typ], name, components: { ...ident(name, nr), ...(extra.components ?? {}) }, relations: extra.relations ?? [],
});
const holds = (id: string, to: string, qty: number, props: Record<string, unknown> = {}) => ({ id, type: 'holds', to, props: { qty, tier: 'pack', ...props } });

function bestand(): Entity[] {
  return [
    art('ebene', 'Layer', 'Herbal Codex', 'layer-0001'),
    art('beruf', 'Trade', 'Herbalism', 'trade-0001', {
      components: { Trade: { tools: ['Herb Kit'] }, Description: { description: 'Brewing draughts and salves from leaves and roots.' } },
    }),
    art('kraut', 'Item', 'Moonleaf', 'item-0001'),
    art('moerser', 'Item', 'Mortar', 'item-0002'),
    art('trank', 'Item', 'Draught', 'item-0003', { components: { Item: { rarity: 'uncommon' } } }),
    art('salbe', 'Recipe', 'Draught recipe', 'recipe-0001', {
      components: { Recipe: { trade: 'Herbalism', dc: 12, checks: 2 } },
      relations: [
        { id: 's~1', type: 'needs', to: 'kraut', props: { qty: 3 } },
        { id: 's~2', type: 'needs', to: 'moerser', props: { qty: 1, consumed: false } },
        { id: 's~3', type: 'yields', to: 'trank', props: {} },
        { id: 's~4', type: 'inLayer', to: 'ebene', props: {} },
        { id: 's~5', type: 'knowledge', to: 'info', props: {} },
      ],
    }),
    art('geheim', 'Recipe', 'Hidden balm', 'recipe-0002', {
      components: { Recipe: { trade: 'Herbalism' } },
      relations: [{ id: 'x~1', type: 'needs', to: 'kraut', props: { qty: 9 } }],
    }),
    art('info', 'Information', 'How to brew', 'information-0001', { relations: [{ id: 'i~1', type: 'knownBy', to: 'f', props: {} }] }),
    art('k', 'Campaign', 'Run', 'campaign-0001', { relations: [{ id: 'k~1', type: 'activates', to: 'ebene', props: {} }] }),
    art('g', 'Party', 'Band', 'party-0001', { relations: [{ id: 'g~1', type: 'partyOf', to: 'k' }, { id: 'g~2', type: 'carries', to: 'inv-g' }] }),
    art('f', 'Creature', 'Ash', 'creature-0001', {
      relations: [{ id: 'f~1', type: 'memberOfParty', to: 'g' }, { id: 'f~2', type: 'carries', to: 'inv-f' }, { id: 'f~3', type: 'crafting', to: 'auftrag' }],
    }),
    art('f2', 'Creature', 'Birch', 'creature-0002', {
      relations: [{ id: 'f2~1', type: 'memberOfParty', to: 'g' }, { id: 'f2~2', type: 'carries', to: 'inv-f2' }, { id: 'f2~3', type: 'crafting', to: 'auftrag2' }],
    }),
    art('inv-f', 'Inventory', 'Ash’s pack', 'inventory-0001', { relations: [holds('h1', 'kraut', 1), holds('h2', 'moerser', 1)] }),
    art('inv-f2', 'Inventory', 'Birch’s pack', 'inventory-0003', { relations: [holds('h4', 'kraut', 1, { reservedFor: 'auftrag2' })] }),
    art('inv-g', 'Inventory', 'Band chest', 'inventory-0002', { relations: [holds('h3', 'kraut', 1)] }),
    art('auftrag', 'CraftingOrder', 'Draught for Ash', 'craftingorder-0001', {
      components: { CraftingOrder: { outcome: 'open', started: '2026-11-29' } },
      relations: [{ id: 'a~1', type: 'instanceOf', to: 'salbe' }],
    }),
    art('auftrag2', 'CraftingOrder', 'Balm for Birch', 'craftingorder-0002', {
      components: { CraftingOrder: { outcome: 'open', started: '2026-11-28' } },
      relations: [{ id: 'a2~1', type: 'instanceOf', to: 'geheim' }],
    }),
    /* Eine Werkstatt der Allee, die der Gruppe gehört (REQ-400). */
    art('stufe', 'BuildingStage', 'Herb garden I', 'buildingstage-0001', {
      components: { BuildingStage: { bonus: 'Herbalism checks +2' } },
    }),
    art('garten', 'Place', 'Herb garden', 'place-0001', {
      components: { Place: { stage: 1 } },
      relations: [{ id: 'p~1', type: 'hasStage', to: 'stufe', props: { level: 1 } }, { id: 'p~2', type: 'ownedBy', to: 'g', props: {} }],
    }),
  ];
}

let app: ReturnType<typeof buildApp>;
let repo: InMemoryRepository;
const cookies: Record<string, string> = {};

async function anmelden(name: string): Promise<string> {
  const res = await app.inject({ method: 'POST', url: '/api/login', payload: { name, password: PW } });
  return `nw_session=${res.cookies.find((c) => c.name === 'nw_session')?.value ?? ''}`;
}

const get = (wer: string, url: string) => app.inject({ method: 'GET', url, headers: { cookie: cookies[wer] ?? '' } });

describe('Handwerks-Dashboard (REQ-401)', () => {
  beforeEach(async () => {
    const registry = { ...seedRegistry, settings: { ...(seedRegistry.settings ?? {}), [CAMPAIGN_SETTING]: 'k' } };
    repo = new InMemoryRepository(registry, bestand());
    app = buildApp({ repo });
    await repo.putUser({ id: 'u_l', name: 'leitung', passwordHash: await hashPassword(PW), isAdmin: false, actorIds: [], roles: { k: 'gm' } });
    await repo.putUser({ id: 'u_s', name: 'spielerin', passwordHash: await hashPassword(PW), isAdmin: false, actorIds: ['f'], roles: { k: 'player' } });
    cookies['l'] = await anmelden('leitung');
    cookies['s'] = await anmelden('spielerin');
  });

  it('ohne Anmeldung 401', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/crafting/overview' })).statusCode).toBe(401);
  });

  it('die Leitung: Berufe, alle Rezepte mit Quelle, Aufträge am Tisch, Material gegen Bedarf', async () => {
    const r = await get('l', '/api/crafting/overview');
    expect(r.statusCode, r.body).toBe(200);
    const s = r.json();
    expect(s.leitet).toBe(true);
    expect(s.campaign).toEqual({ id: 'k', name: 'Run' });
    expect(s.trades).toEqual([
      expect.objectContaining({ id: 'beruf', name: 'Herbalism', tools: ['Herb Kit'], recipes: 2, description: expect.stringContaining('Brewing') }),
    ]);
    expect(s.recipes.map((x: { name: string }) => x.name)).toEqual(['Draught recipe', 'Hidden balm']);
    const salbe = s.recipes.find((x: { id: string }) => x.id === 'salbe');
    expect(salbe).toMatchObject({ tradeId: 'beruf', source: 'Herbal Codex', yields: { id: 'trank', rarity: 'uncommon' } });
    // Beide Aufträge, offene zuerst, der neuere oben.
    expect(s.orders.map((o: { id: string }) => o.id)).toEqual(['auftrag', 'auftrag2']);
    expect(s.orders[0]).toMatchObject({ actor: { id: 'f', name: 'Ash' }, recipe: { id: 'salbe' }, needed: 2, unit: 'checks', outcome: 'open' });
    // Material: frei 1 (Ash) + 1 (Band); das Reservierte zählt nicht.
    const kraut = s.materials.rows.find((m: { item: string }) => m.item === 'kraut');
    expect(kraut).toMatchObject({ stock: 2, recipes: 2, most: 9, total: 12, short: true });
    expect(kraut.holders.map((h: { id: string; qty: number; inventory: string }) => `${h.id}:${h.qty}:${h.inventory}`).sort()).toEqual(['f:1:inv-f', 'g:1:inv-g']);
    expect(s.materials.missing.map((m: { recipe: { id: string } }) => m.recipe.id).sort()).toEqual(['geheim', 'salbe']);
    // Die Werkstatt der Gruppe mit ihrem Bonus, dem Beruf zugeordnet.
    expect(s.workshops).toEqual([expect.objectContaining({ id: 'garten', stage: 1, bonus: 'Herbalism checks +2', trades: ['beruf'] })]);
  });

  it('die Spielerin: nur gekannte Rezepte, ihre Aufträge, kein Material', async () => {
    const r = await get('s', '/api/crafting/overview');
    expect(r.statusCode, r.body).toBe(200);
    const s = r.json();
    expect(s.leitet).toBe(false);
    expect(s.materials).toBeUndefined();
    expect(s.actors).toEqual([{ id: 'f', name: 'Ash' }]);
    expect(s.recipes.map((x: { id: string }) => x.id)).toEqual(['salbe']);
    expect(s.trades[0]).toMatchObject({ id: 'beruf', recipes: 1 });
    expect(s.orders.map((o: { id: string }) => o.id)).toEqual(['auftrag']);
    expect(s.workshops.map((w: { id: string }) => w.id)).toEqual(['garten']);
  });

  it('kennt die Kampagne alle Blaupausen (craftLearning all), sieht die Spielerin alle', async () => {
    const k = (await repo.getEntity('k'))!;
    await repo.putEntity({ ...k, components: { ...k.components, Campaign: { craftLearning: 'all' } } });
    const s = (await get('s', '/api/crafting/overview')).json();
    expect(s.recipes.map((x: { id: string }) => x.id)).toEqual(['salbe', 'geheim']);
  });

  it('was zurückgehalten ist, steht nicht da: ein verborgener Beruf fehlt der Spielerin, nicht der Leitung', async () => {
    const b = (await repo.getEntity('beruf'))!;
    await repo.putEntity({ ...b, components: { ...b.components, Visibility: { audience: 'gm' } } });
    expect((await get('s', '/api/crafting/overview')).json().trades).toEqual([]);
    expect((await get('l', '/api/crafting/overview')).json().trades).toHaveLength(1);
  });

  it('eine Spielerin ohne Figur sieht keine Rezepte und keine Aufträge', async () => {
    await repo.putUser({ id: 'u_z', name: 'zuschauer', passwordHash: await hashPassword(PW), isAdmin: false, actorIds: [], roles: { k: 'player' } });
    cookies['z'] = await anmelden('zuschauer');
    const s = (await get('z', '/api/crafting/overview')).json();
    expect(s.recipes).toEqual([]);
    expect(s.orders).toEqual([]);
    expect(s.trades).toHaveLength(1);
  });
});
