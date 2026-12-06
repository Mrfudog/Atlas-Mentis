import { describe, expect, it } from 'vitest';
import type { Entity } from '@nw/model';
import { tisch } from './hilfen/tisch.js';

/* Die Gruppe im Handwerk (REQ-419): `GET /api/crafting/overview` liefert je
   Figur Berufe, gelernte Rezepte und die Verteilung ihrer Bestandteile,
   dazu die Crafting-Tabellen je Abschnitt mit der Regel, die sie erklärt;
   `POST`/`PUT /api/crafting/tables` speichern eine Tabelle in der Ebene der
   Kampagne. Leitung und Spielerin nebeneinander. Erfundene Artikel. */

const art = (id: string, typ: string, name: string, extra: { components?: Record<string, Record<string, unknown>>; relations?: Entity['relations'] } = {}): Entity => ({
  id,
  interfaces: [typ],
  name,
  components: { Identity: { name, id: `${typ.toLowerCase()}-${id}` }, ...(extra.components ?? {}) },
  relations: extra.relations ?? [],
});
const kante = (von: string, typ: string, zu: string, props: Record<string, unknown> = {}) => ({ id: `${von}~${typ}~${zu}`, type: typ, to: zu, props });

function bestand(): Entity[] {
  return [
    art('regeln', 'Layer', 'Scribe Codex', { components: { Layer: { play: ['crafting'] } } }),
    art('kebene', 'Layer', 'Run layer'),
    art('k', 'Campaign', 'Run', { relations: [kante('k', 'activates', 'regeln'), kante('k', 'activates', 'kebene')] }),
    /* Eine zweite Kampagne schaltet das Regelwerk auch auf: es gehört keiner. */
    art('k2', 'Campaign', 'Other run', { relations: [kante('k2', 'activates', 'regeln')] }),
    art('beruf', 'Trade', 'Scribing', { components: { Trade: { tools: ['Quill Kit'] } }, relations: [kante('beruf', 'inLayer', 'regeln')] }),
    art('essenz', 'Material', 'Common Arcane Essence', { components: { Material: { materialType: 'essence' } }, relations: [kante('essenz', 'inLayer', 'regeln')] }),
    art('tinte', 'Material', 'Ink', { components: { Material: { materialType: 'ink' } }, relations: [kante('tinte', 'inLayer', 'regeln')] }),
    art('papier', 'Material', 'Parchment', { components: { Material: { materialType: 'parchment' } }, relations: [kante('papier', 'inLayer', 'regeln')] }),
    art('dolch', 'Item', 'Dagger', { relations: [kante('dolch', 'inLayer', 'regeln')] }),
    art('feder', 'Item', 'Quill', { relations: [kante('feder', 'inLayer', 'regeln')] }),
    art('rolle', 'Recipe', 'Scroll of sparks', {
      components: { Recipe: { trade: 'Scribing' } },
      relations: [
        kante('rolle', 'needs', 'essenz', { qty: 2 }),
        kante('rolle', 'needs', 'tinte', { qty: 3 }),
        kante('rolle', 'needs', 'papier', { qty: 4 }),
        kante('rolle', 'needs', 'dolch', { qty: 1 }),
        kante('rolle', 'needs', 'feder', { qty: 1, consumed: false }),
        kante('rolle', 'inLayer', 'regeln'),
        kante('rolle', 'knowledge', 'info'),
      ],
    }),
    art('geheim', 'Recipe', 'Scroll of ash', {
      components: { Recipe: { trade: 'Scribing' } },
      relations: [kante('geheim', 'needs', 'tinte', { qty: 1 }), kante('geheim', 'inLayer', 'regeln')],
    }),
    art('info', 'Information', 'How to scribe', { relations: [kante('info', 'knownBy', 'ash')] }),
    art('g', 'Party', 'Band', { relations: [kante('g', 'partyOf', 'k')] }),
    art('ash', 'PlayerCharacter', 'Ash', { relations: [kante('ash', 'memberOfParty', 'g'), kante('ash', 'inLayer', 'kebene')] }),
    art('birch', 'PlayerCharacter', 'Birch', { relations: [kante('birch', 'memberOfParty', 'g'), kante('birch', 'inLayer', 'kebene')] }),
    art('sb-ash', 'Statblock', 'Ash stats', {
      components: { Proficiencies: { proficient: ['Quill Kit'] } },
      relations: [kante('sb-ash', 'belongsTo', 'ash'), kante('sb-ash', 'inLayer', 'kebene')],
    }),
    art('sb-birch', 'Statblock', 'Birch stats', {
      components: { Proficiencies: { proficient: ['Quill Kit'] } },
      relations: [kante('sb-birch', 'belongsTo', 'birch'), kante('sb-birch', 'inLayer', 'kebene')],
    }),
    art('regel', 'Rule', 'Crafting: Harvesting', {
      components: { Description: { description: 'Harvesting\n\nRoll a d100 on the table for the creature type; a Wisdom check keeps the material intact.' } },
      relations: [kante('regel', 'inLayer', 'regeln')],
    }),
    art('tab', 'Table', 'Exotic harvesting', {
      components: { Table: { kind: 'crafting', die: '1d100', columns: ['d100', 'Found'], rows: [{ cells: ['01–50', '—'] }, { cells: ['51–00', 'common essence'] }] } },
      relations: [kante('tab', 'inLayer', 'regeln')],
    }),
    art('wetter', 'Table', 'Weather', { components: { Table: { kind: 'generic', rows: [{ text: 'rain' }] } }, relations: [kante('wetter', 'inLayer', 'regeln')] }),
  ];
}

const konten = {
  Mira: { roles: { k: 'gm' as const } },
  Sela: { roles: { k: 'player' as const }, actorIds: ['ash'] },
};

type Uebersicht = {
  party: {
    characters: { id: string; name: string; own: boolean; trades: { id: string }[]; recipes?: { id: string }[]; mix?: { total: number; categories: { name: string; share: number; subs: { name: string; share: number }[] }[] } }[];
    total: { total: number; recipes: number };
  };
  craftTables: { sections: { key: string; rule?: { id: string; text: string }; tables: { id: string; name: string; rows: { cells: string[] }[]; campaign: boolean }[] }[] };
};

describe('Gruppe im Handwerk (REQ-419)', () => {
  it('die Leitung: jede Figur mit Berufen, gelernten Rezepten und Verteilung', async () => {
    const t = await tisch({ kampagne: 'k', artikel: bestand(), konten });
    const s = await t.json<Uebersicht>('Mira', 'GET', '/api/crafting/overview');
    expect(s.party.characters.map((c) => c.name)).toEqual(['Ash', 'Birch']);
    const ash = s.party.characters.find((c) => c.id === 'ash')!;
    expect(ash.trades.map((x) => x.id)).toEqual(['beruf']);
    expect(ash.recipes!.map((r) => r.id)).toEqual(['rolle']);
    // 2 Essenz + 3 Tinte + 4 Pergament + 1 Dolch = 10; die Feder ist Werkzeug.
    expect(ash.mix!.total).toBe(10);
    expect(ash.mix!.categories.map((c) => [c.name, c.share])).toEqual([
      ['parchment', 40],
      ['ink', 30],
      ['essence', 20],
      ['items', 10],
    ]);
    expect(ash.mix!.categories[2]!.subs).toEqual([{ name: 'arcane', qty: 2, share: 20 }]);
    // Birch kennt nichts (gelernt wird beigebracht), der Beruf kommt aus dem Werkzeug.
    const birch = s.party.characters.find((c) => c.id === 'birch')!;
    expect(birch.recipes).toEqual([]);
    expect(birch.trades.map((x) => x.id)).toEqual(['beruf']);
    expect(s.party.total).toMatchObject({ total: 10, recipes: 1 });
  });

  it('die Spielerin: ihre Figur ganz, die Mitspielerin nur mit Berufen', async () => {
    const t = await tisch({ kampagne: 'k', artikel: bestand(), konten });
    const s = await t.json<Uebersicht>('Sela', 'GET', '/api/crafting/overview');
    const ash = s.party.characters.find((c) => c.id === 'ash')!;
    expect(ash.own).toBe(true);
    expect(ash.recipes!.map((r) => r.id)).toEqual(['rolle']);
    const birch = s.party.characters.find((c) => c.id === 'birch')!;
    expect(birch.own).toBe(false);
    expect(birch.recipes).toBeUndefined();
    expect(birch.mix).toBeUndefined();
    expect(s.party.total.recipes).toBe(1);
  });

  it('Tabellen je Abschnitt, mit der Regel, die sie erklärt; nur Crafting-Tabellen', async () => {
    const t = await tisch({ kampagne: 'k', artikel: bestand(), konten });
    for (const wer of ['Mira', 'Sela']) {
      const s = await t.json<Uebersicht>(wer, 'GET', '/api/crafting/overview');
      expect(s.craftTables.sections.map((x) => x.key)).toEqual(['looting', 'gathering', 'harvesting']);
      const h = s.craftTables.sections.find((x) => x.key === 'harvesting')!;
      expect(h.rule).toMatchObject({ id: 'regel', text: expect.stringContaining('Roll a d100') });
      expect(h.tables).toEqual([
        { id: 'tab', name: 'Exotic harvesting', die: '1d100', columns: ['d100', 'Found'], rows: [{ cells: ['01–50', '—'] }, { cells: ['51–00', 'common essence'] }], campaign: false },
      ]);
    }
  });

  it('als neue Crafting-Tabelle speichern: in der Ebene der Kampagne, mit Marke und Vorlage', async () => {
    const t = await tisch({ kampagne: 'k', artikel: bestand(), konten });
    const body = { name: 'Our harvesting', section: 'harvesting', die: '1d100', columns: ['d100', 'Found'], rows: [{ cells: ['01–80', 'hide'] }, { cells: ['', ''] }, { cells: ['81–00', 'essence'] }], from: 'tab' };
    const r = await t.als('Mira', 'POST', '/api/crafting/tables', { payload: body });
    expect(r.statusCode, r.body).toBe(201);
    const { id } = r.json() as { id: string };
    const neu = (await t.repo.getEntity(id))!;
    expect(neu.components?.['Table']).toMatchObject({ kind: 'crafting', rows: [{ cells: ['01–80', 'hide'] }, { cells: ['81–00', 'essence'] }] });
    expect(neu.components?.['Tags']).toEqual({ tags: ['crafting', 'harvesting'] });
    expect(neu.relations?.map((k) => `${k.type}:${k.to}`).sort()).toEqual(['inLayer:kebene', 'variantOf:tab']);
    // Sie steht als Reiter neben der Vorlage, und die Leitung ändert sie direkt.
    const s = await t.json<Uebersicht>('Sela', 'GET', '/api/crafting/overview');
    const h = s.craftTables.sections.find((x) => x.key === 'harvesting')!;
    expect(h.tables.map((x) => [x.name, x.campaign])).toEqual([
      ['Exotic harvesting', false],
      ['Our harvesting', true],
    ]);
    const p = await t.als('Mira', 'PUT', `/api/crafting/tables/${id}`, { payload: { ...body, name: 'Our harvesting II', section: 'looting' } });
    expect(p.statusCode, p.body).toBe(200);
    const geaendert = (await t.repo.getEntity(id))!;
    expect(geaendert.name).toBe('Our harvesting II');
    expect(geaendert.components?.['Tags']).toEqual({ tags: ['crafting', 'looting'] });
  });

  it('ohne eigene Kampagnenebene: gespeichert in der Schreibebene der Leitung (Demo, eine Kampagne aus einer Gruppe)', async () => {
    /* Die Kampagne schaltet nur das geteilte Regelwerk auf — `campaignLayer` gibt es nicht. */
    const artikel = bestand().map((e) => (e.id === 'k' ? { ...e, relations: [kante('k', 'activates', 'regeln')] } : e));
    const t = await tisch({ kampagne: 'k', artikel, konten });
    await t.repo.grantLayer(t.ids.get('Mira')!, 'regeln');
    const body = { name: 'Shrine looting', section: 'looting', columns: ['d20', 'Found'], rows: [{ cells: ['1–20', 'string'] }] };
    const r = await t.als('Mira', 'POST', '/api/crafting/tables', { payload: body });
    expect(r.statusCode, r.body).toBe(201);
    const { id } = r.json() as { id: string };
    expect((await t.repo.getEntity(id))!.relations?.find((k) => k.type === 'inLayer')?.to).toBe('regeln');
    const s = await t.json<Uebersicht>('Mira', 'GET', '/api/crafting/overview');
    const l = s.craftTables.sections.find((x) => x.key === 'looting')!;
    expect(l.tables.find((x) => x.id === id)?.campaign).toBe(true);
    expect((await t.als('Mira', 'PUT', `/api/crafting/tables/${id}`, { payload: { ...body, name: 'Shrine looting II' } })).statusCode).toBe(200);
  });

  it('abgewiesen: Spielerin, leere Tabelle, ohne Namen, Regelwerkstabelle direkt ändern', async () => {
    const t = await tisch({ kampagne: 'k', artikel: bestand(), konten });
    const body = { name: 'Mine', section: 'gathering', columns: ['d6', 'Found'], rows: [{ cells: ['1', 'moss'] }] };
    const sela = await t.als('Sela', 'POST', '/api/crafting/tables', { payload: body });
    expect(sela.statusCode).toBe(403);
    expect(sela.json().error).toMatch(/Ask your GM/);
    expect((await t.als('Mira', 'POST', '/api/crafting/tables', { payload: { ...body, rows: [{ cells: ['', ''] }] } })).statusCode).toBe(400);
    expect((await t.als('Mira', 'POST', '/api/crafting/tables', { payload: { ...body, name: ' ' } })).statusCode).toBe(400);
    const fremd = await t.als('Mira', 'PUT', '/api/crafting/tables/tab', { payload: body });
    expect(fremd.statusCode).toBe(409);
    expect(fremd.json().error).toMatch(/Save as new/);
    expect((await t.als('Mira', 'PUT', '/api/crafting/tables/gibtsnicht', { payload: body })).statusCode).toBe(404);
  });
});
