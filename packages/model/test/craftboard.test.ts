import { describe, expect, it } from 'vitest';
import { materialBalance, recipeMatches, workshopTrades, type SearchableRecipe } from '../src/craftboard.js';

/* Das Handwerks-Dashboard (REQ-401, vorgeschlagen): Bestand gegen Bedarf,
   Rezeptsuche, Werkstatt zu Beruf. Erfundene Namen. */

const ash = { id: 'f', name: 'Ash' };
const band = { id: 'g', name: 'Band' };

describe('materialBalance', () => {
  it('leer: keine Zeilen, nichts fehlt', () => {
    expect(materialBalance([], [])).toEqual({ rows: [], missing: [] });
  });

  it('ein Rezept ohne Bestandteile fehlt nie', () => {
    expect(materialBalance([{ id: 'r', name: 'Nothing', needs: [] }], [{ item: 'x', owner: ash, qty: 3 }])).toEqual({ rows: [], missing: [] });
  });

  it('zählt je Träger zusammen und sortiert die Träger nach Menge', () => {
    const { rows, missing } = materialBalance(
      [{ id: 'r', name: 'Salve', needs: [{ item: 'leaf', name: 'Moonleaf', qty: 3 }] }],
      [
        { item: 'leaf', owner: ash, qty: 1 },
        { item: 'leaf', owner: band, qty: 2, inventory: 'chest' },
        { item: 'leaf', owner: band, qty: 1, inventory: 'sack' },
      ],
    );
    expect(rows).toEqual([
      { item: 'leaf', name: 'Moonleaf', stock: 4, holders: [{ id: 'g', name: 'Band', qty: 3, inventory: 'chest' }, { id: 'f', name: 'Ash', qty: 1 }], recipes: 1, most: 3, total: 3, short: false },
    ]);
    expect(missing).toEqual([]);
  });

  it('knapp und fehlend: je Rezept gegen den ganzen Bestand, Knappes zuerst', () => {
    const { rows, missing } = materialBalance(
      [
        { id: 'a', name: 'Big', needs: [{ item: 'leaf', name: 'Moonleaf', qty: 5 }, { item: 'pot', name: 'Pot', qty: 1 }] },
        { id: 'b', name: 'Small', needs: [{ item: 'leaf', name: 'Moonleaf', qty: 1 }] },
      ],
      [{ item: 'leaf', owner: ash, qty: 2 }, { item: 'pot', owner: ash, qty: 1 }],
    );
    expect(rows.map((r) => [r.item, r.short, r.recipes, r.most, r.total])).toEqual([
      ['leaf', true, 2, 5, 6],
      ['pot', false, 1, 1, 1],
    ]);
    expect(missing).toEqual([{ recipe: { id: 'a', name: 'Big' }, lacks: [{ item: 'leaf', name: 'Moonleaf', need: 5, have: 2 }] }]);
  });

  it('dasselbe Material zweimal in einem Rezept zählt zusammen; ungültige Mengen zählen 1 bzw. 0', () => {
    const { rows, missing } = materialBalance(
      [{ id: 'a', name: 'Twice', needs: [{ item: 'x', name: 'X', qty: 2 }, { item: 'x', name: 'X', qty: Number.NaN }] }],
      [{ item: 'x', owner: ash, qty: 2 }, { item: 'x', owner: band, qty: -4 }],
    );
    expect(rows[0]).toMatchObject({ most: 3, stock: 2, short: true, holders: [{ id: 'f', qty: 2 }] });
    expect(missing[0]?.lacks).toEqual([{ item: 'x', name: 'X', need: 3, have: 2 }]);
  });
});

describe('recipeMatches', () => {
  const r: SearchableRecipe = {
    name: 'Draught recipe',
    trade: 'Herbalism',
    tradeId: 'beruf',
    yields: { id: 'trank', name: 'Healing Draught', rarity: 'uncommon' },
    needs: [{ item: 'leaf', name: 'Moonleaf' }],
    source: 'Herbal Codex',
  };

  it('ohne Frage passt alles', () => {
    expect(recipeMatches(r, {})).toBe(true);
  });

  it('Text sucht in Name, Beruf, Ergebnis und Material; jedes Wort muss treffen', () => {
    expect(recipeMatches(r, { text: 'moon heal' })).toBe(true);
    expect(recipeMatches(r, { text: 'moon iron' })).toBe(false);
    expect(recipeMatches(r, { text: '  HERBAL ' })).toBe(true);
  });

  it('Beruf nach Id oder Name, Material nach Id, Ergebnis, Seltenheit und Quelle', () => {
    expect(recipeMatches(r, { trade: 'beruf' })).toBe(true);
    expect(recipeMatches(r, { trade: 'herbalism' })).toBe(true);
    expect(recipeMatches(r, { trade: 'smithing' })).toBe(false);
    expect(recipeMatches(r, { material: 'leaf' })).toBe(true);
    expect(recipeMatches(r, { material: 'iron' })).toBe(false);
    expect(recipeMatches(r, { result: 'healing' })).toBe(true);
    expect(recipeMatches(r, { result: 'sword' })).toBe(false);
    expect(recipeMatches(r, { rarity: 'Uncommon' })).toBe(true);
    expect(recipeMatches(r, { rarity: 'rare' })).toBe(false);
    expect(recipeMatches(r, { source: 'herbal codex' })).toBe(true);
    expect(recipeMatches(r, { source: 'Homebrew' })).toBe(false);
  });

  it('ohne Ergebnis trifft keine Frage nach dem Ergebnis', () => {
    expect(recipeMatches({ ...r, yields: null }, { result: 'x' })).toBe(false);
    expect(recipeMatches({ ...r, yields: null }, { rarity: 'common' })).toBe(false);
  });
});

describe('workshopTrades', () => {
  const trades = [
    { id: 'smith', name: 'Smithing', tools: ["Smith's Tools"] },
    { id: 'herb', name: 'Herbalism', tools: ['Herbalism Kit'] },
    { id: 'kit', name: 'Kit', tools: ['Kit'] },
  ];

  it('erkennt den Beruf am Namen, am Werkzeug oder an dessen erstem Wort', () => {
    expect(workshopTrades({ id: 'w', name: 'Smithy', bonus: 'workshop metal +2' }, trades)).toEqual(['smith']);
    expect(workshopTrades({ id: 'w', name: 'Stables', bonus: 'mounts rest' }, trades)).toEqual([]);
    expect(workshopTrades({ id: 'w', name: 'Forge', business: 'Smith' }, trades)).toEqual(['smith']);
    expect(workshopTrades({ id: 'w', name: 'Garden', bonus: 'Herbalism checks +2' }, trades)).toEqual(['herb']);
  });

  it('kurze Wörter zählen nicht, leeres Gebäude trifft nichts', () => {
    expect(workshopTrades({ id: 'w', name: 'Kit shop' }, trades)).toEqual([]);
    expect(workshopTrades({ id: 'w', name: '' }, trades)).toEqual([]);
  });
});
