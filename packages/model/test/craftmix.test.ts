import { describe, expect, it } from 'vitest';
import { craftTableSection, isCraftingTable, materialSubkind, resourceMix, tidyTableRows } from '../src/craftmix.js';

/* Die Gruppe im Handwerk (REQ-419): Unterart, Verteilung, Abschnitt. Erfundene Namen. */

describe('materialSubkind', () => {
  it('Seltenheit vorn und Art hinten fallen weg', () => {
    expect(materialSubkind('Common Arcane Essence', 'essence')).toBe('arcane');
    expect(materialSubkind('Very Rare Divine Essence', 'essence')).toBe('divine');
    expect(materialSubkind('Uncommon Magical Ink', 'ink')).toBe('magical');
  });
  it('ohne Unterart bleibt nichts', () => {
    expect(materialSubkind('Ink', 'ink')).toBe('');
    expect(materialSubkind('Rare Parchment', 'parchment')).toBe('');
  });
  it('Mehrzahl der Art', () => {
    expect(materialSubkind('Hide Scraps', 'scraps')).toBe('hide');
    expect(materialSubkind('Fancy Parts', 'parts')).toBe('fancy');
  });
  it('Herkunft nach „from" gehört nicht zur Unterart', () => {
    expect(materialSubkind('Legendary Divine Essence from a Good-aligned Source', 'essence')).toBe('divine');
  });
  it('ohne Art: nur die Seltenheit fällt weg', () => {
    expect(materialSubkind('Rare Glowcap', null)).toBe('glowcap');
    expect(materialSubkind('', 'ink')).toBe('');
  });
});

describe('resourceMix', () => {
  it('leer: nichts', () => {
    expect(resourceMix([])).toEqual({ total: 0, recipes: 0, categories: [] });
  });
  it('Anteile je Art und Unterart, vom Ganzen', () => {
    const m = resourceMix([
      [
        { category: 'essence', sub: 'arcane', qty: 1 },
        { category: 'ink', qty: 3 },
      ],
      [
        { category: 'essence', sub: 'divine', qty: 1 },
        { category: 'parchment', qty: 4 },
        { category: 'items', qty: 1 },
      ],
    ]);
    expect(m.total).toBe(10);
    expect(m.recipes).toBe(2);
    expect(m.categories.map((c) => [c.name, c.share])).toEqual([
      ['parchment', 40],
      ['ink', 30],
      ['essence', 20],
      ['items', 10],
    ]);
    expect(m.categories[2]!.subs).toEqual([
      { name: 'arcane', qty: 1, share: 10 },
      { name: 'divine', qty: 1, share: 10 },
    ]);
  });
  it('unsinnige Menge zählt 1, leere Art ist ein Gegenstand', () => {
    const m = resourceMix([[{ category: '', qty: Number.NaN }, { category: 'ink', qty: -2 }]]);
    expect(m.categories.map((c) => [c.name, c.qty])).toEqual([
      ['ink', 1],
      ['items', 1],
    ]);
  });
});

describe('craftTableSection', () => {
  it('die Marke schlägt den Namen', () => {
    expect(craftTableSection('Forest loot', ['Gathering'])).toBe('gathering');
  });
  it('sonst der Name', () => {
    expect(craftTableSection('Individual Treasure CR 0–4')).toBe('looting');
    expect(craftTableSection('Swamp gathering')).toBe('gathering');
    expect(craftTableSection('Exotic Remnants')).toBe('harvesting');
    expect(craftTableSection('Weather')).toBe('other');
  });
});

describe('isCraftingTable', () => {
  it('Art oder Marke', () => {
    expect(isCraftingTable('crafting')).toBe(true);
    expect(isCraftingTable('loot', ['Crafting'])).toBe(true);
    expect(isCraftingTable('loot', ['looting'])).toBe(false);
    expect(isCraftingTable(undefined)).toBe(false);
  });
});

describe('tidyTableRows', () => {
  it('so viele Zellen wie Spalten, leere Zeilen fallen weg', () => {
    expect(tidyTableRows(['d6', 'Found'], [{ cells: ['1–3', ' moss ', 'extra'] }, { cells: ['', ''] }, { cells: ['4'] }])).toEqual([
      { cells: ['1–3', 'moss'] },
      { cells: ['4', ''] },
    ]);
  });
  it('ohne Spalten eine Zelle', () => {
    expect(tidyTableRows([], [{ cells: ['a', 'b'] }])).toEqual([{ cells: ['a'] }]);
  });
});
