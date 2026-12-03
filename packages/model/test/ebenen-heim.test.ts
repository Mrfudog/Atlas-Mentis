/**
 * Ebenen ohne Gruppe (Rückmeldung der Leitung 3.12.2026): wer nach
 * Ebenengruppe ordnet, findet die Ebene einer Kampagne unter ihrer
 * gerechneten Gruppe — nie unter einem Buch und nicht unter „(none)".
 */
import { describe, expect, it } from 'vitest';
import { seedRegistry } from '@nw/registry';
import type { Entity } from '../src/types.js';
import { LAYER_HOME, layerHome, layerHomeLabel } from '../src/stack.js';
import { visibilityDimensions } from '../src/groupvisibility.js';
import { groupKeyLink } from '../src/listfilter.js';

const ebene = (id: string, kind?: string, partOf?: string): Entity => ({
  id,
  interfaces: ['Layer'],
  name: id,
  components: { Identity: { name: id, id: `layer-${id}` }, ...(kind ? { Layer: { kind } } : {}) },
  relations: partOf ? [{ id: `${id}~p`, type: 'partOf', to: partOf }] : [],
});
const ort = (id: string, layer: string): Entity => ({
  id,
  interfaces: ['Place'],
  name: id,
  components: { Identity: { name: id, id: `place-${id}` } },
  relations: [{ id: `${id}~l`, type: 'inLayer', to: layer }],
});

describe('layerHome', () => {
  it('ordnet Kampagnen-, Spieler- und Testebenen der Kampagne zu', () => {
    for (const k of ['campaign', 'player', 'test']) expect(layerHome(ebene('ly_x', k))).toBe(LAYER_HOME.campaign);
  });
  it('ein Buch aus 5e.tools ohne Gruppe ist ein anderes Buch, ein eigenes Buch Homebrew', () => {
    expect(layerHome(ebene('e5_book_x', 'book'))).toBe(LAYER_HOME.books);
    expect(layerHome(ebene('e5_book_y', 'adventure'))).toBe(LAYER_HOME.books);
    expect(layerHome(ebene('ly_buch', 'book'))).toBe(LAYER_HOME.homebrew);
    expect(layerHome(ebene('ly_pack', 'pack'))).toBe(LAYER_HOME.homebrew);
    expect(layerHome(ebene('ly_ohne'))).toBe(LAYER_HOME.homebrew);
  });
  it('eine Gruppe hat keine, und ohne Ebene gibt es keine', () => {
    expect(layerHome(ebene('ly_g', 'group'))).toBeUndefined();
    expect(layerHome(undefined)).toBeUndefined();
  });
  it('nennt die gerechneten Gruppen, sonst nichts', () => {
    expect(layerHomeLabel('@campaign')).toBe('Campaign & player layers');
    expect(layerHomeLabel('@homebrew')).toBe('Homebrew');
    expect(layerHomeLabel('e5_group_setting')).toBeUndefined();
  });
});

describe('Ebenengruppe in der Sichtbarkeit', () => {
  const welt = new Map(
    [
      ebene('e5_group_setting', 'group'),
      ebene('e5_book_aag', 'book', 'e5_group_setting'),
      ebene('ly_kampagne', 'campaign'),
      ebene('ly_spielerin', 'player'),
      ebene('ly_brew', 'pack'),
      ort('p_astral', 'e5_book_aag'),
      ort('p_hafen', 'ly_kampagne'),
      ort('p_notiz', 'ly_spielerin'),
      ort('p_werk', 'ly_brew'),
    ].map((e) => [e.id, e] as const),
  );
  const gruppe = visibilityDimensions(welt, seedRegistry).find((d) => d.key === 'layerGroup')!;
  it('stellt die Ebene einer Kampagne nicht unter ein Buch', () => {
    expect(gruppe.values(welt.get('p_astral')!)).toEqual(['e5_group_setting']);
    expect(gruppe.values(welt.get('p_hafen')!)).toEqual(['@campaign']);
    expect(gruppe.values(welt.get('p_notiz')!)).toEqual(['@campaign']);
    expect(gruppe.values(welt.get('p_werk')!)).toEqual(['@homebrew']);
    expect(gruppe.valueLabel?.('@campaign')).toBe('Campaign & player layers');
    expect(gruppe.valueLabel?.('e5_group_setting')).toBe('e5_group_setting');
  });
});

describe('Link einer gerechneten Gruppe', () => {
  it('führt nicht in eine Liste, die die Gruppe nicht kennt', () => {
    expect(groupKeyLink([['layerGroup', '@campaign']])).toBeNull();
    expect(groupKeyLink([['layerGroup', '@homebrew'], ['type', 'Place']])).toBeNull();
    expect(groupKeyLink([['layerGroup', 'grp_a']])).not.toBeNull();
  });
});
