import { describe, expect, it } from 'vitest';
import { arrangeRecipes, hoursLabel, isRawMaterial, recipeHours, yieldDiffers } from '../src/craftboard.js';

/* Handwerk 3 (Leitung 1.12.): nur eigentliche Materialien, der Name nur
   einmal, die Berufsansicht sortiert und gruppiert. Erfundene Namen. */

describe('isRawMaterial', () => {
  it('ein Bestandteil (component) ist kein Material, alles andere schon', () => {
    expect(isRawMaterial('component')).toBe(false);
    expect(isRawMaterial(' Component ')).toBe(false);
    expect(isRawMaterial('reagent')).toBe(true);
    expect(isRawMaterial('')).toBe(true);
    expect(isRawMaterial(undefined)).toBe(true);
    expect(isRawMaterial(null)).toBe(true);
  });
});

describe('yieldDiffers', () => {
  it('derselbe Name, „recipe" oder eine Mehrzahl ist kein Unterschied', () => {
    expect(yieldDiffers('Adamantine Ingot', 'Adamantine Ingot')).toBe(false);
    expect(yieldDiffers('Ball Bearings', 'Ball Bearing')).toBe(false);
    expect(yieldDiffers('Lamp recipe', 'Lamp')).toBe(false);
    expect(yieldDiffers('Healing Draught (Recipe)', 'healing draught')).toBe(false);
  });
  it('ein anderer Name steht da; ohne Ergebnis nichts', () => {
    expect(yieldDiffers('Draught recipe', 'Healing Draught')).toBe(true);
    expect(yieldDiffers('Draught', null)).toBe(false);
    expect(yieldDiffers('Draught', '')).toBe(false);
  });
});

describe('recipeHours', () => {
  it('liest Minuten, Stunden, Tage (zu acht Stunden), Wochen und Summen', () => {
    expect(recipeHours({ time: '2 hours' })).toBe(2);
    expect(recipeHours({ time: '1 hour' })).toBe(1);
    expect(recipeHours({ time: '30 minutes' })).toBe(0.5);
    expect(recipeHours({ time: '1 day and 4 hours' })).toBe(12);
    expect(recipeHours({ time: '1,5 hours' })).toBe(1.5);
    expect(recipeHours({ time: '2 weeks' })).toBe(80);
  });
  it('ohne lesbare Zeit die Arbeitstage, sonst null — nicht 0', () => {
    expect(recipeHours({ time: 'a while', days: 2 })).toBe(16);
    expect(recipeHours({ days: 1 })).toBe(8);
    expect(recipeHours({ time: '', days: 0 })).toBeNull();
    expect(recipeHours({})).toBeNull();
  });
  it('als Wort', () => {
    expect(hoursLabel(null)).toBe('No duration');
    expect(hoursLabel(0.5)).toBe('30 minutes');
    expect(hoursLabel(1)).toBe('1 hour');
    expect(hoursLabel(2)).toBe('2 hours');
    expect(hoursLabel(8)).toBe('1 day');
    expect(hoursLabel(16)).toBe('2 days');
  });
});

describe('arrangeRecipes', () => {
  const r = (id: string, dc: number | null, time: string, needs: string[], kind?: string) => ({
    id,
    name: id,
    dc,
    time,
    needs: needs.map((n) => ({ item: n, name: n.toUpperCase() })),
    yields: kind ? { name: `${id} result`, kind } : null,
  });
  const zeilen = [r('b', 15, '4 hours', ['ore', 'coal'], 'weapon'), r('a', null, '', [], 'potion'), r('c', 10, '2 hours', ['ore'])];

  it('leer: eine leere Gruppe', () => {
    expect(arrangeRecipes([], 'dc', '')).toEqual([{ key: '', label: '', rows: [] }]);
  });
  it('sortiert nach Name, DC, Dauer, Zutaten — Unbekanntes zuletzt', () => {
    const ids = (s: Parameters<typeof arrangeRecipes>[1]) => arrangeRecipes(zeilen, s)[0]!.rows.map((x) => x.id);
    expect(ids('name')).toEqual(['a', 'b', 'c']);
    expect(ids('dc')).toEqual(['c', 'b', 'a']);
    expect(ids('duration')).toEqual(['c', 'b', 'a']);
    expect(ids('ingredients')).toEqual(['a', 'c', 'b']);
  });
  it('gruppiert nach Effekt, Zutat (unter jeder), DC und Dauer', () => {
    const g = (gr: Parameters<typeof arrangeRecipes>[2]) => arrangeRecipes(zeilen, 'name', gr).map((x) => [x.label, x.rows.map((y) => y.id).join('')]);
    expect(g('effect')).toEqual([['potion', 'a'], ['weapon', 'b'], ['No result type', 'c']]);
    expect(g('ingredient')).toEqual([['COAL', 'b'], ['ORE', 'bc'], ['No ingredients', 'a']]);
    expect(g('dc')).toEqual([['DC 10', 'c'], ['DC 15', 'b'], ['No DC', 'a']]);
    expect(g('duration')).toEqual([['2 hours', 'c'], ['4 hours', 'b'], ['No duration', 'a']]);
  });
});

describe('introExcerpt (Handwerk 4)', () => {
  it('leer bleibt leer', async () => {
    const { introExcerpt } = await import('../src/craftboard.js');
    expect(introExcerpt('')).toBe('');
    expect(introExcerpt(null)).toBe('');
    expect(introExcerpt('\n\n  \n')).toBe('');
  });
  it('nimmt ganze Absätze bis zur Grenze, den ersten immer', async () => {
    const { introExcerpt } = await import('../src/craftboard.js');
    expect(introExcerpt('One.\n\nTwo.\n\nThree.', '', 9)).toBe('One.\n\nTwo.');
    expect(introExcerpt('Short.\n\nA much longer second paragraph.', '', 10)).toBe('Short.');
  });
  it('ein zu langer erster Absatz endet am letzten Satzende, sonst am Wort mit …', async () => {
    const { introExcerpt } = await import('../src/craftboard.js');
    expect(introExcerpt('First sentence. Second sentence goes on and on.', '', 25)).toBe('First sentence.');
    expect(introExcerpt('No full stop in this long run of words', '', 20)).toBe('No full stop in …');
  });
  it('der doppelte Titel aus dem PDF fällt weg, ein einfacher nicht', async () => {
    const { introExcerpt } = await import('../src/craftboard.js');
    expect(introExcerpt('Smithing Smithing is hard work.', 'Smithing')).toBe('Smithing is hard work.');
    expect(introExcerpt('Smithing is hard work.', 'Smithing')).toBe('Smithing is hard work.');
  });
  it('eine Überschrift vorn fällt weg — als eigener Absatz oder vor dem ersten Satz', async () => {
    const { introExcerpt } = await import('../src/craftboard.js');
    expect(introExcerpt('Crafting\n\nCrafting is old.\n\nMore.', 'Crafting')).toBe('Crafting is old.\n\nMore.');
    expect(introExcerpt('Related Tool & Ability Score\n\nUse tools.', '')).toBe('Use tools.');
    expect(introExcerpt('Cooking  Adventurers need to eat.', 'Cooking')).toBe('Adventurers need to eat.');
    expect(introExcerpt('Poisoncraft A subdomain of alchemy.', 'Poisoncraft')).toBe('A subdomain of alchemy.');
    /* Ein einzelner kurzer Absatz bleibt, auch ohne Satzende. */
    expect(introExcerpt('Just a heading', '')).toBe('Just a heading');
  });
});
