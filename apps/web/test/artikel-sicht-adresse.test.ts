/** „Articles and their layers“ in der Adresse (REQ-404, Teil 2). */
import { describe, expect, it } from 'vitest';
import { sichtChips, sichtFrageAus, sichtFrageParams } from '../src/app/verwaltung/artikel-sicht-adresse';

describe('sichtFrageAus / sichtFrageParams', () => {
  it('liest Suche, Facetten und Sortierung', () => {
    expect(sichtFrageAus({ aq: 'tower', af: ['@layer:ly_a', '@type:Place', '@audience:gm'], asort: '-type' })).toEqual({
      sort: 'type',
      dir: 'desc',
      q: 'tower',
      layer: 'ly_a',
      type: 'Place',
      level: 'gm',
    });
  });
  it('leer gibt die Vorgabe des Orts; Unsinn fällt weg', () => {
    expect(sichtFrageAus({}, 'layer')).toEqual({ sort: 'layer' });
    expect(sichtFrageAus({ asort: 'colour', af: '@audience:everyone', aq: '  ' })).toEqual({ sort: 'name' });
  });
  it('schreibt Leeres und die Vorgabe als null und kehrt um', () => {
    expect(sichtFrageParams({ sort: 'layer' }, 'layer')).toEqual({ aq: null, af: null, asort: null });
    const fr = { sort: 'name' as const, dir: 'desc' as const, q: 'x', layer: 'ly_a', level: 'players' as const };
    const p = sichtFrageParams(fr);
    expect(p).toEqual({ aq: 'x', af: ['@audience:players', '@layer:ly_a'], asort: '-name' });
    expect(sichtFrageAus(p)).toEqual(fr);
  });
});

describe('sichtChips', () => {
  it('nennt Namen statt Ids, in fester Reihenfolge', () => {
    const namen = { layer: (id: string) => (id === 'ly_a' ? 'Book A' : id), type: (k: string) => k, level: () => 'GM' };
    expect(sichtChips({ q: 'x', level: 'gm', layer: 'ly_a' }, namen).map((c) => c.text)).toEqual(['“x”', 'Layer: Book A', 'Visibility: GM']);
    expect(sichtChips({}, namen)).toEqual([]);
  });
});
