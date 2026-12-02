import { beforeEach, describe, expect, it } from 'vitest';
import { seedRegistry } from '@nw/registry';
import { CAMPAIGN_SETTING, type Entity } from '@nw/model';
import { START_LAYERS } from '@nw/registry';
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
    art('kraut', 'Material', 'Moonleaf', 'item-0001', { components: { Material: { materialType: 'herb' } } }),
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

/* Handwerk 2 (Leitung 30.11.): Berufe je Rezept, die Ebene „Recipe
   learning" als Erweiterung der Grundlage Crafting, Beibringen durch die
   Leitung und die Materialübersicht. */
describe('Handwerk 2: Berufe, Rezepte lernen, Materialien', () => {
  beforeEach(async () => {
    const registry = { ...seedRegistry, settings: { ...(seedRegistry.settings ?? {}), [CAMPAIGN_SETTING]: 'k' } };
    const zusatz: Entity[] = [
      ...START_LAYERS,
      art('beruf2', 'Trade', 'Apothecary', 'trade-0002', { components: { Trade: { tools: ['Herb Kit'] } } }),
      art('kit', 'Item', 'Herb Kit', 'item-0010', { components: { Item: { itemType: 'tool' } } }),
      art('brei', 'Item', 'Porridge', 'item-0011', { components: { Item: { rarity: 'common' } } }),
      art('grundrezept', 'Recipe', 'Porridge recipe', 'recipe-0003', {
        components: { Recipe: { trade: 'Herbalism' } },
        relations: [{ id: 'gr~1', type: 'needs', to: 'kraut', props: { qty: 1 } }, { id: 'gr~2', type: 'yields', to: 'brei', props: {} }],
      }),
      art('sb', 'Statblock', 'Ash', 'statblock-0001', {
        components: { Proficiencies: { proficient: ['Herb Kit'] } },
        relations: [{ id: 'sb~1', type: 'belongsTo', to: 'f' }],
      }),
      art('erz', 'Material', 'Moon ore', 'material-0001', { components: { Item: { rarity: 'rare' }, Material: { materialType: 'metal', trades: ['Apothecary'] } } }),
    ];
    repo = new InMemoryRepository(registry, [...bestand(), ...zusatz]);
    app = buildApp({ repo });
    /* Das Rezept nennt selbst das Werkzeug: es gehört beiden Berufen, die damit arbeiten. */
    const s = (await repo.getEntity('salbe'))!;
    await repo.putEntity({ ...s, components: { ...s.components, Recipe: { ...(s.components['Recipe'] ?? {}), tool: 'Herb Kit' } } });
    /* Das geheime Rezept liefert etwas Seltenes — gewöhnlich wäre es mit der Ebene schon bekannt. */
    const g = (await repo.getEntity('geheim'))!;
    await repo.putEntity({ ...g, relations: [...(g.relations ?? []), { id: 'x~2', type: 'yields', to: 'erz', props: {} }] });
    await repo.putUser({ id: 'u_l', name: 'leitung', passwordHash: await hashPassword(PW), isAdmin: false, actorIds: [], roles: { k: 'gm' } });
    await repo.putUser({ id: 'u_s', name: 'spielerin', passwordHash: await hashPassword(PW), isAdmin: false, actorIds: ['f'], roles: { k: 'player' } });
    cookies['l'] = await anmelden('leitung');
    cookies['s'] = await anmelden('spielerin');
  });

  const aufschalten = async (...ebenen: string[]) => {
    const k = (await repo.getEntity('k'))!;
    await repo.putEntity({ ...k, relations: [...(k.relations ?? []), ...ebenen.map((to, i) => ({ id: `k~on-${i}`, type: 'activates', to, props: {} }))] });
  };
  const post = (wer: string, url: string, payload: unknown) => app.inject({ method: 'POST', url, payload: payload as object, headers: { cookie: cookies[wer] ?? '' } });

  it('ein Rezept gehört dem genannten Beruf und jedem mit seinem Werkzeug', async () => {
    const s = (await get('l', '/api/crafting/overview')).json();
    expect(s.recipes.find((r: { id: string }) => r.id === 'salbe').tradeIds).toEqual(['beruf', 'beruf2']);
    expect(s.recipes.find((r: { id: string }) => r.id === 'geheim').tradeIds).toEqual(['beruf']);
    expect(s.trades.find((t: { id: string }) => t.id === 'beruf2').recipes).toBe(1);
  });

  it('ohne die Ebene lernt man wie bisher; mit ihr kennt die Figur gewöhnliche Rezepte ihres Werkzeugs', async () => {
    let s = (await get('s', '/api/crafting/overview')).json();
    expect(s).toMatchObject({ learning: 'taught', learningLayer: false });
    expect(s.recipes.map((r: { id: string }) => r.id)).toEqual(['salbe']);
    await aufschalten('ly_rs_crafting');
    s = (await get('s', '/api/crafting/overview')).json();
    expect(s).toMatchObject({ learning: 'rarity', learningLayer: true });
    expect(s.recipes.map((r: { id: string }) => r.id).sort()).toEqual(['grundrezept', 'salbe']);
  });

  it('die Erweiterung ohne Grundlage gilt nicht (missingBase)', async () => {
    await aufschalten('ly_rm_recipe_learning');
    const s = (await get('s', '/api/crafting/overview')).json();
    expect(s).toMatchObject({ learning: 'taught', learningLayer: false });
  });

  it('die Leitung bringt ein Rezept bei und nimmt es wieder; die Spielerin darf es nicht', async () => {
    expect((await post('s', '/api/crafting/geheim/teach', { actor: 'f' })).statusCode).toBe(403);
    expect((await post('l', '/api/crafting/geheim/teach', {})).statusCode).toBe(400);
    expect((await post('l', '/api/crafting/nichts/teach', { actor: 'f' })).statusCode).toBe(404);
    const r = await post('l', '/api/crafting/geheim/teach', { actor: 'f' });
    expect(r.statusCode, r.body).toBe(200);
    // Das Rezept bleibt, wie es war; die Information liegt bei der Kampagne.
    expect((await repo.getEntity('geheim'))?.relations?.some((k) => k.type === 'knowledge')).toBe(false);
    expect((await get('s', '/api/crafting/overview')).json().recipes.map((x: { id: string }) => x.id).sort()).toEqual(['geheim', 'salbe']);
    const l = (await get('l', '/api/crafting/overview')).json();
    expect(l.recipes.find((x: { id: string }) => x.id === 'geheim').knownBy).toEqual(['f']);
    expect(l.table.map((t: { id: string }) => t.id)).toEqual(['f', 'f2']);
    // Zweimal beibringen legt keine zweite Information an.
    await post('l', '/api/crafting/geheim/teach', { actor: 'f2' });
    const infos = (await repo.listEntities()).filter((e) => e.interfaces?.[0] === 'Information' && (e.components?.['Information'] as { applies?: { article?: string } })?.applies?.article === 'geheim');
    expect(infos).toHaveLength(1);
    expect((await post('l', '/api/crafting/geheim/teach', { actor: 'f', learned: false })).json()).toMatchObject({ learned: false });
    expect((await get('s', '/api/crafting/overview')).json().recipes.map((x: { id: string }) => x.id)).toEqual(['salbe']);
  });

  it('die Materialübersicht: jedes Material und was ein Rezept braucht, mit Rezepten und Berufen — auch für die Spielerin', async () => {
    const l = (await get('l', '/api/crafting/overview')).json();
    const kraut = l.catalog.find((m: { item: string }) => m.item === 'kraut');
    expect(kraut.recipes.sort()).toEqual(['geheim', 'grundrezept', 'salbe']);
    expect(kraut.trades.sort()).toEqual(['beruf', 'beruf2']);
    expect(l.catalog.find((m: { item: string }) => m.item === 'erz')).toEqual({ item: 'erz', name: 'Moon ore', rarity: 'rare', kind: 'metal', recipes: [], trades: ['beruf2'] });
    const s = (await get('s', '/api/crafting/overview')).json();
    // Die Spielerin sieht nur, wofür ihre bekannten Rezepte es brauchen.
    expect(s.catalog.find((m: { item: string }) => m.item === 'kraut').recipes).toEqual(['salbe']);
    expect(s.recipes[0].knownBy).toBeUndefined();
    expect(s.table).toBeUndefined();
  });
});

/* Handwerk 3 (Leitung 1.12.): die Materialübersicht zeigt nur eigentliche
   Materialien, kein Schwert, das ein Rezept als Bestandteil verlangt; das
   Ergebnis eines Rezepts sagt, was es ist (Gruppe „Effect"). */
describe('Handwerk 3: nur eigentliche Materialien, Ergebnisart', () => {
  beforeEach(async () => {
    const registry = { ...seedRegistry, settings: { ...(seedRegistry.settings ?? {}), [CAMPAIGN_SETTING]: 'k' } };
    const zusatz: Entity[] = [
      art('schwert', 'Material', '+1 Sword', 'material-0010', { components: { Material: { materialType: 'component' } } }),
      art('seil', 'Item', 'Rope', 'item-0020'),
      art('tinte', 'Material', 'Ink', 'material-0011', { components: { Material: { materialType: 'ink' } } }),
      art('trankart', 'Item', 'Potion of Mist', 'item-0021', { components: { Item: { itemType: 'potion' } } }),
      art('veredeln', 'Recipe', 'Ennobling', 'recipe-0010', {
        components: { Recipe: { trade: 'Herbalism' } },
        relations: [
          { id: 've~1', type: 'needs', to: 'schwert', props: { qty: 1 } },
          { id: 've~2', type: 'needs', to: 'seil', props: { qty: 1 } },
          { id: 've~3', type: 'needs', to: 'tinte', props: { qty: 2 } },
          { id: 've~4', type: 'yields', to: 'trankart', props: {} },
        ],
      }),
    ];
    repo = new InMemoryRepository(registry, [...bestand(), ...zusatz]);
    app = buildApp({ repo });
    await repo.putUser({ id: 'u_l', name: 'leitung', passwordHash: await hashPassword(PW), isAdmin: false, actorIds: [], roles: { k: 'gm' } });
    await repo.putUser({ id: 'u_s', name: 'spielerin', passwordHash: await hashPassword(PW), isAdmin: false, actorIds: ['f'], roles: { k: 'player' } });
    cookies['l'] = await anmelden('leitung');
    cookies['s'] = await anmelden('spielerin');
  });

  it('der Katalog und der Bestand nennen keine Bestandteile und keine gewöhnlichen Gegenstände', async () => {
    const l = (await get('l', '/api/crafting/overview')).json();
    const ids = l.catalog.map((m: { item: string }) => m.item).sort();
    expect(ids).toEqual(['kraut', 'tinte']);
    expect(l.catalog.find((m: { item: string }) => m.item === 'tinte').recipes).toEqual(['veredeln']);
    const bestand = l.materials.rows.map((m: { item: string }) => m.item);
    expect(bestand).toContain('tinte');
    expect(bestand).not.toContain('schwert');
    expect(bestand).not.toContain('seil');
    expect(bestand).not.toContain('moerser');
    // Die Zutatenliste des Rezepts behält alles, was es verlangt.
    const r = l.recipes.find((x: { id: string }) => x.id === 'veredeln');
    expect(r.needs.map((n: { item: string }) => n.item).sort()).toEqual(['schwert', 'seil', 'tinte']);
    expect(r.yields).toMatchObject({ id: 'trankart', kind: 'potion' });
    // Die Spielerin sieht denselben Katalog ohne Bestand.
    const s = (await get('s', '/api/crafting/overview')).json();
    expect(s.catalog.map((m: { item: string }) => m.item).sort()).toEqual(['kraut', 'tinte']);
    expect(s.materials).toBeUndefined();
  });

  it('an der Berufsseite trägt das Ergebnis seine Art (für die Gruppe „Effect")', async () => {
    await repo.putEntity(art('beruf9', 'Trade', 'Herbalism', 'trade-0009', { components: { Trade: { tools: ['Herb Kit'] } } }));
    const r = await get('s', '/api/crafting/beruf9');
    expect(r.statusCode, r.body).toBe(200);
    const z = r.json().recipes.find((x: { id: string }) => x.id === 'veredeln');
    expect(z.yields).toMatchObject({ name: 'Potion of Mist', kind: 'potion' });
    expect(z.needs.map((n: { name: string }) => n.name).sort()).toEqual(['+1 Sword', 'Ink', 'Rope']);
    // Die Materialliste des Berufs nennt nur eigentliche Materialien.
    expect(r.json().materials.map((m: { item: string }) => m.item).sort()).toEqual(['kraut', 'tinte']);
  });
});


/* Handwerk 3b (Leitung 1.12.): Aufbau wie das KCC — Konzept aus der
   Ebene, Anleitung am Beruf aus seiner Regel, Ausbaustufen als Rezepte
   eines Berufs, gleichnamige Materialien einmal. Erfundene Texte. */
describe('Handwerk 3b: Konzept, Anleitung, Ausbaustufen, Dubletten', () => {
  beforeEach(async () => {
    const registry = { ...seedRegistry, settings: { ...(seedRegistry.settings ?? {}), [CAMPAIGN_SETTING]: 'k' } };
    const inEbene = (id: string) => [{ id: `${id}~l`, type: 'inLayer', to: 'buch', props: {} }];
    const zusatz: Entity[] = [
      { ...art('buch', 'Layer', 'Herb Book', 'layer-0009'), components: { Identity: { name: 'Herb Book', id: 'layer-0009' }, Layer: { kind: 'book', play: ['crafting'] } } },
      art('intro', 'Rule', 'Crafting: Introduction', 'rule-0001', { components: { Description: { description: `Introduction Introduction: gather, then brew.\n\n${'Long rules text. '.repeat(60)}` } }, relations: inEbene('intro') }),
      art('kap', 'Rule', 'Crafting: Herbalism', 'rule-0002', { components: { Description: { description: 'Herbalists brew.' } }, relations: inEbene('kap') }),
      art('beruf', 'Trade', 'Herbalism', 'trade-0001', {
        components: { Trade: { tools: ['Herb Kit'] }, Description: { description: 'Herbalists brew.' } },
        relations: [{ id: 'b~v', type: 'variantOf', to: 'kap', props: {} }],
      }),
      art('stufe', 'BuildingStage', 'Herb garden II', 'buildingstage-0001', {
        components: { BuildingStage: { bonus: 'Herbs +1', gold: 120 } },
        relations: [{ id: 'st~p', type: 'partOf', to: 'beruf', props: {} }, { id: 'st~n', type: 'needs', to: 'kraut', props: { qty: 4 } }],
      }),
      art('p1', 'Material', 'Parts', 'material-0101', { components: { Material: { materialType: 'parts' } } }),
      art('p2', 'Material', 'Parts', 'material-0102', { components: { Material: { materialType: 'parts' } } }),
    ];
    repo = new InMemoryRepository(registry, [...bestand(), ...zusatz]);
    app = buildApp({ repo });
    const k = (await repo.getEntity('k'))!;
    await repo.putEntity({ ...k, relations: [...(k.relations ?? []), { id: 'k~buch', type: 'activates', to: 'buch', props: {} }] });
    for (const id of ['salbe', 'geheim']) {
      const r = (await repo.getEntity(id))!;
      await repo.putEntity({ ...r, components: { ...r.components, Recipe: { ...(r.components['Recipe'] ?? {}), trade: 'Herbalism', ability: 'int', time: id === 'salbe' ? '2 hours' : '1 day' } } });
    }
    await repo.putUser({ id: 'u_l', name: 'leitung', passwordHash: await hashPassword(PW), isAdmin: false, actorIds: [], roles: { k: 'gm' } });
    await repo.putUser({ id: 'u_s', name: 'spielerin', passwordHash: await hashPassword(PW), isAdmin: false, actorIds: ['f'], roles: { k: 'player' } });
    cookies['l'] = await anmelden('leitung');
    cookies['s'] = await anmelden('spielerin');
  });

  it('die Crafting-Seite bringt zuerst das Konzept der Ebene, die Crafting bringt', async () => {
    for (const wer of ['l', 's']) {
      const s = (await get(wer, '/api/crafting/overview')).json();
      expect(s.concept).toEqual([
        { layer: { id: 'buch', name: 'Herb Book' }, text: 'Introduction: gather, then brew.', intro: { id: 'intro', name: 'Crafting: Introduction' }, rules: [{ id: 'kap', name: 'Crafting: Herbalism' }] },
      ]);
    }
  });

  it('der Beruf erklärt sich: Regel, Attribut, DC- und Zeitspanne; die Ausbaustufe steht unter seinen Rezepten', async () => {
    const r = await get('s', '/api/crafting/beruf');
    expect(r.statusCode, r.body).toBe(200);
    const b = r.json();
    expect(b.guide).toEqual({ rule: { id: 'kap', name: 'Crafting: Herbalism' }, abilities: ['int'], dc: { min: 12, max: 12 }, hours: { min: 2, max: 8 } });
    const stufe = b.recipes.find((x: { id: string }) => x.id === 'stufe');
    expect(stufe).toMatchObject({ stage: true, gold: 120, tradeId: 'beruf', dc: null, needs: [{ item: 'kraut', qty: 4 }] });
    expect(b.materials.find((m: { item: string }) => m.item === 'kraut').recipes).toBe(3);
  });

  it('im Dashboard zählt die Stufe für ihren Beruf; gleichnamige Materialien stehen einmal', async () => {
    const s = (await get('l', '/api/crafting/overview')).json();
    expect(s.trades.find((t: { id: string }) => t.id === 'beruf').recipes).toBe(3);
    const stufe = s.recipes.find((x: { id: string }) => x.id === 'stufe');
    expect(stufe).toMatchObject({ stage: true, tradeIds: ['beruf'], source: '' });
    expect(stufe.knownBy).toBeUndefined();
    const parts = s.catalog.filter((m: { name: string }) => m.name === 'Parts');
    expect(parts).toHaveLength(1);
    expect(parts[0].also).toEqual(['p2']);
  });
});
