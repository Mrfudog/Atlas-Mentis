/**
 * Der Filter-Baukasten (REQ-404): eine Form für `f=`, Definitionen,
 * Chips, Zustand in der Adresse und Deeplinks aus Gruppenschlüsseln.
 */
import { describe, expect, it } from 'vitest';
import {
  BASE_FILTERS,
  LAYER_REF,
  STATUS_REF,
  TAG_REF,
  activeFilterCount,
  facetTerms,
  facetValues,
  filterChips,
  filterDefs,
  groupKeyLink,
  keyParts,
  listHref,
  listLink,
  listStateFromParams,
  listStateParams,
  plainQueryChips,
  plainQueryFrom,
  plainQueryParams,
  parseFacetTerms,
  splitScopeFacets,
  toggleFacetValue,
  withFacet,
} from '../src/index.js';

describe('parseFacetTerms / facetTerms', () => {
  it('liest Auswahl und Spanne, einzeln oder als Liste', () => {
    expect(parseFacetTerms('Spell.school:evocation|abjuration')).toEqual({ 'Spell.school': { values: ['evocation', 'abjuration'] } });
    expect(parseFacetTerms(['Spell.level:1..3', '@layer:ly_a'])).toEqual({ 'Spell.level': { min: 1, max: 3 }, '@layer': { values: ['ly_a'] } });
  });
  it('eine offene Spanne behält ihre Seite', () => {
    expect(parseFacetTerms('Spell.level:..3')).toEqual({ 'Spell.level': { max: 3 } });
    expect(parseFacetTerms('Spell.level:2..')).toEqual({ 'Spell.level': { min: 2 } });
  });
  it('Unsinn fällt weg: kein Doppelpunkt, leerer Bezug, leere Werte, leere Spanne', () => {
    expect(parseFacetTerms(['ohne', ':x', 'A.b:', 'A.c:..', 'A.d:x..y'])).toEqual({ 'A.d': { values: ['x..y'] } });
    expect(parseFacetTerms(undefined)).toEqual({});
    expect(parseFacetTerms(null)).toEqual({});
    expect(parseFacetTerms('')).toEqual({});
  });
  it('zweimal derselbe Bezug vereinigt, ohne doppelte Werte', () => {
    expect(parseFacetTerms(['@tag:a|b', '@tag:b|c'])).toEqual({ '@tag': { values: ['a', 'b', 'c'] } });
  });
  it('die Adresse ist sortiert und kehrt um', () => {
    const f = { 'Z.z': { values: ['1'] }, 'A.a': { min: 0 } };
    expect(facetTerms(f)).toEqual(['A.a:0..', 'Z.z:1']);
    expect(parseFacetTerms(facetTerms(f))).toEqual(f);
    expect(facetTerms({ leer: {} })).toEqual([]);
  });
});

describe('withFacet / toggleFacetValue', () => {
  it('setzt, ersetzt und nimmt weg', () => {
    const a = withFacet({}, TAG_REF, { values: ['x'] });
    expect(a).toEqual({ '@tag': { values: ['x'] } });
    expect(withFacet(a, TAG_REF, null)).toEqual({});
    expect(withFacet(a, TAG_REF, { values: [] })).toEqual({});
  });
  it('schaltet einen Wert um und nimmt die leere Facette weg', () => {
    let f = toggleFacetValue({}, LAYER_REF, 'ly_a');
    f = toggleFacetValue(f, LAYER_REF, 'ly_b');
    expect(facetValues(f, LAYER_REF)).toEqual(['ly_a', 'ly_b']);
    f = toggleFacetValue(toggleFacetValue(f, LAYER_REF, 'ly_a'), LAYER_REF, 'ly_b');
    expect(f).toEqual({});
  });
});

describe('filterDefs / filterChips', () => {
  it('die gemeinsamen zuerst, eigene ergänzen oder ersetzen', () => {
    const d = filterDefs([{ ref: LAYER_REF, label: 'Book', kind: 'layer' }, { ref: 'Asset.kind', label: 'Class', kind: 'multi' }]);
    expect(d.length).toBe(BASE_FILTERS.length + 1);
    expect(d.find((x) => x.ref === LAYER_REF)?.label).toBe('Book');
    expect(d.find((x) => x.ref === LAYER_REF)?.anyType).toBe(true);
  });
  it('Chips nennen Namen statt Ids, Spannen mit Strich, Unbekanntes nach dem Feld', () => {
    const defs = filterDefs([{ ref: LAYER_REF, label: 'Layer', kind: 'layer', valueLabel: (v) => (v === 'ly_s' ? 'Strixhaven' : v) }]);
    const chips = filterChips({ 'Spell.level': { min: 1 }, '@layer': { values: ['ly_s'] }, 'Item.rarity': { values: ['rare'] } }, defs);
    expect(chips).toEqual([
      { ref: '@layer', text: 'Layer: Strixhaven' },
      { ref: 'Item.rarity', text: 'rarity: rare' },
      { ref: 'Spell.level', text: 'level 1–…' },
    ]);
  });
  it('ein Bezug ohne Punkt und ohne Definition heisst nach sich selbst', () => {
    expect(filterChips({ '@neu': { values: ['x'] } })).toEqual([{ ref: '@neu', text: '@neu: x' }]);
  });
  it('zählt gesetzte Filter', () => {
    expect(activeFilterCount({ facets: {} })).toBe(0);
    expect(activeFilterCount({ type: 'Item', q: ' ', facets: { a: { values: ['b'] } } })).toBe(2);
  });
});

describe('Zustand in der Adresse', () => {
  it('liest Art, Suche, Sortierung und Facetten', () => {
    const s = listStateFromParams({ type: 'Item', q: 'sword', sort: '-name', f: ['@layer:ly_a'] });
    expect(s).toEqual({ type: 'Item', q: 'sword', sort: '-name', facets: { '@layer': { values: ['ly_a'] } } });
    expect(listStateFromParams({ q: '  ' })).toEqual({ type: undefined, q: undefined, sort: undefined, facets: {} });
  });
  it('schreibt Leeres als null, damit merge es entfernt', () => {
    expect(listStateParams({ facets: {} })).toEqual({ type: null, q: null, sort: null, f: null });
    expect(listStateParams({ q: ' a ', facets: { x: { values: ['1'] } } })).toEqual({ type: null, q: 'a', sort: null, f: ['x:1'] });
  });
});

describe('Deeplinks', () => {
  it('listLink und listHref führen ins Kompendium', () => {
    expect(listLink({ type: 'Item', facets: { '@layer': { values: ['ly_s'] } } })).toEqual({
      path: '/compendium',
      queryParams: { type: 'Item', f: ['@layer:ly_s'] },
    });
    expect(listHref({ type: 'Item', facets: { '@layer': { values: ['ly_s'] } } })).toBe('/compendium?type=Item&f=%40layer%3Aly_s');
    expect(listHref({ page: 'images' })).toBe('/images');
  });
  it('Visibility › strixhaven › Items wird Kompendium mit Ebene und Art', () => {
    expect(groupKeyLink(keyParts('layer:ly_strix|type:Item'))).toEqual({
      path: '/compendium',
      queryParams: { type: 'Item', f: ['@layer:ly_strix'] },
    });
  });
  it('Bereich wird Seite, Marke und Stand werden Facetten', () => {
    expect(groupKeyLink(keyParts('area:world|tag:harbour|status:ready'))).toEqual({
      path: '/world',
      queryParams: { f: ['@status:ready', '@tag:harbour'] },
    });
  });
  it('Ebenengruppe wird Ebene, Ort und Region werden @in, Beziehung wird @has', () => {
    expect(groupKeyLink(keyParts('layerGroup:grp_a|type:Spell'))).toEqual({ path: '/compendium', queryParams: { type: 'Spell', f: ['@layer:grp_a'] } });
    expect(groupKeyLink(keyParts('region:pl_kueste|location:pl_hafen'))).toEqual({ path: '/compendium', queryParams: { f: ['@in:pl_kueste|pl_hafen'] } });
    expect(groupKeyLink(keyParts('relation:memberOf>f_kult'))).toEqual({ path: '/compendium', queryParams: { f: ['@has:out.memberOf=f_kult'] } });
    expect(groupKeyLink(keyParts('layer:a|layer:a'))).toEqual({ path: '/compendium', queryParams: { f: ['@layer:a'] } });
  });
  it('ein Artikel oder eine Collection allein führt auf seine Seite, in einer Kette nicht', () => {
    expect(groupKeyLink(keyParts('article:npc_1'))).toEqual({ path: '/artikel/npc_1', queryParams: {} });
    expect(groupKeyLink(keyParts('collection:col_1'))).toEqual({ path: '/artikel/col_1', queryParams: {} });
    expect(groupKeyLink(keyParts('layer:a|article:npc_1'))).toBeNull();
  });
  it('was die Liste nicht filtern kann, gibt keinen Link', () => {
    expect(groupKeyLink(keyParts('relation:ohnePfeil'))).toBeNull();
    expect(groupKeyLink(keyParts('mapKind:dungeon'))).toBeNull();
    expect(groupKeyLink(keyParts('layer:'))).toBeNull();
    expect(groupKeyLink(keyParts('area:registry'))).toBeNull();
    expect(groupKeyLink(keyParts('audience:gm'))).toBeNull();
  });
  it('ein leerer Schlüssel ist die ganze Liste', () => {
    expect(groupKeyLink([])).toEqual({ path: '/compendium', queryParams: {} });
  });
});

describe('splitScopeFacets', () => {
  it('trennt Ebene, Marke und Stand vom Rest', () => {
    const r = splitScopeFacets({ [LAYER_REF]: { values: ['a'] }, [TAG_REF]: { values: ['t'] }, [STATUS_REF]: { values: ['ready'] }, 'X.y': { values: ['1'] } });
    expect(r).toEqual({ layer: ['a'], tag: ['t'], status: ['ready'], rest: { 'X.y': { values: ['1'] } } });
    expect(splitScopeFacets({ '@in': { values: ['pl'] } })).toEqual({ in: ['pl'], rest: {} });
    expect(splitScopeFacets({})).toEqual({ rest: {} });
  });
});

describe('plainQuery (Crafting, REQ-404 Teil 2)', () => {
  const form = { keys: ['text', 'trade', 'rarity'] as const, textKey: 'text' as const };
  it('liest Text aus q und Felder aus @-Facetten', () => {
    expect(plainQueryFrom({ q: 'sword', f: ['@trade:tr_smith', '@colour:red'] }, form)).toEqual({ text: 'sword', trade: 'tr_smith' });
    expect(plainQueryFrom({ q: ' ' }, form)).toEqual({});
  });
  it('schreibt Leeres als null und kehrt um', () => {
    expect(plainQueryParams({}, form)).toEqual({ q: null, f: null });
    const p = plainQueryParams({ text: ' x ', trade: '-', rarity: '' }, form);
    expect(p).toEqual({ q: 'x', f: ['@trade:-'] });
    expect(plainQueryFrom(p, form)).toEqual({ text: 'x', trade: '-' });
  });
  it('eigene Parameter für einen zweiten Reiter', () => {
    const m = { ...form, qParam: 'mq', fParam: 'mf' };
    expect(plainQueryParams({ rarity: 'rare' }, m)).toEqual({ mq: null, mf: ['@rarity:rare'] });
    expect(plainQueryFrom({ mf: '@rarity:rare', f: '@trade:x' }, m)).toEqual({ rarity: 'rare' });
  });
  it('Chips in der Reihenfolge der Felder', () => {
    expect(plainQueryChips({ rarity: 'rare', text: 'x' }, form, (k, v) => `${k}: ${v}`)).toEqual([
      { ref: 'text', text: '“x”' },
      { ref: 'rarity', text: 'rarity: rare' },
    ]);
  });
});
