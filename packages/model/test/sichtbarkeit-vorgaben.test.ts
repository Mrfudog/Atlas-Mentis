/**
 * **Vorgabe je Art, Freigabe je Ebene, Collections** (REQ-405): Feld am
 * Artikel > Regel der Kampagne (auch die Stufe einer Ebene: geladen,
 * freigegeben, alles) > Vorgabe der Ebene > Vorgabe der Art > public. Der
 * Statblock einer Spielerfigur folgt der Figur, Eigenes sieht man immer.
 */
import { describe, expect, it } from 'vitest';
import { campaignVisibility, typeDefaultAudience } from '../src/groupvisibility.js';
import { collectionsOf } from '../src/collection.js';
import { articleVisible, effectiveAudience, type Viewer, type VisibilityRule } from '../src/visibility.js';
import type { Entity, EntityId, Registry } from '../src/types.js';

const reg = {
  interfaces: {
    Creature: { name: 'Creature', label: 'Creature', area: 'world' },
    PlayerCharacter: { name: 'PlayerCharacter', label: 'Player character', extends: ['Creature'] },
    Statblock: {
      name: 'Statblock',
      label: 'Statblock',
      defaultAudience: 'gm',
      defaultAudienceExcept: { relation: 'belongsTo', types: ['PlayerCharacter'], through: 'follows' },
    },
    Scene: { name: 'Scene', label: 'Scene', defaultAudience: 'gm' },
    Collection: { name: 'Collection', label: 'Collection' },
  },
} as unknown as Registry;

const inLayer = (to: string, n = 'l') => ({ id: `${n}-${to}`, type: 'inLayer', to });
const welt = (extra: Entity[] = []): Map<EntityId, Entity> =>
  new Map<EntityId, Entity>(
    [
      { id: 'ly_mm', name: 'Monster Manual', interfaces: ['Layer'] },
      { id: 'ly_book', name: 'Abenteuer', interfaces: ['Layer'], components: { Layer: { defaultAudience: 'gm' } } },
      { id: 'camp', name: 'Runde', interfaces: ['Campaign'], relations: [{ id: 'a', type: 'activates', to: 'ly_mm' }, { id: 'b', type: 'activates', to: 'ly_book' }] },
      { id: 'wolf', name: 'Wolf', interfaces: ['Statblock'], components: { Tags: { tags: ['beast'] } }, relations: [inLayer('ly_mm')] },
      { id: 'ork', name: 'Ork', interfaces: ['Statblock'], relations: [inLayer('ly_mm')] },
      { id: 'pc', name: 'Sela', interfaces: ['PlayerCharacter'], relations: [inLayer('ly_mm')] },
      { id: 'pc_sb', name: 'Sela', interfaces: ['Statblock'], relations: [inLayer('ly_mm'), { id: 'b', type: 'belongsTo', to: 'pc' }] },
      { id: 'npc', name: 'Baron', interfaces: ['Creature'], relations: [inLayer('ly_mm')] },
      { id: 'npc_sb', name: 'Baron', interfaces: ['Statblock'], relations: [inLayer('ly_mm'), { id: 'b', type: 'belongsTo', to: 'npc' }] },
      { id: 'szene', name: 'Überfall', interfaces: ['Scene'], relations: [inLayer('ly_book')] },
      { id: 'druide', name: 'Druid: wild shapes', interfaces: ['Collection'], components: { Collection: { tags: ['beast'] } } },
      ...extra,
    ].map((e) => [e.id, e as Entity]),
  );

const kampagne = (rules: VisibilityRule[]): Entity => ({ id: 'camp', name: 'Runde', interfaces: ['Campaign'], components: { VisibilityRules: { visibilityRules: rules } } });
const sicht = (w: Map<EntityId, Entity>, rules: VisibilityRule[] = [], own: string[] = []): Viewer => ({
  actors: ['pc'],
  roles: { camp: 'player' },
  own,
  campaignRules: campaignVisibility(w, reg, kampagne(rules)),
});
const sieht = (w: Map<EntityId, Entity>, id: string, rules: VisibilityRule[] = [], own: string[] = []) => articleVisible(w, w.get(id)!, sicht(w, rules, own));

describe('typeDefaultAudience', () => {
  it('Statblocks sind gm, ausser an einer Spielerfigur; Arten ohne Vorgabe sagen nichts', () => {
    const w = welt();
    expect(typeDefaultAudience(reg, w, w.get('ork')!)).toBe('gm');
    expect(typeDefaultAudience(reg, w, w.get('npc_sb')!)).toBe('gm');
    expect(typeDefaultAudience(reg, w, w.get('pc_sb')!)).toBeUndefined();
    expect(typeDefaultAudience(reg, w, w.get('npc')!)).toBeUndefined();
  });

  it('der Statblock eines Gefolgsmanns einer Spielerfigur folgt ihr', () => {
    const w = welt([
      { id: 'knappe', name: 'Knappe', interfaces: ['Creature'], relations: [{ id: 'f', type: 'follows', to: 'pc' }] },
      { id: 'knappe_sb', name: 'Knappe', interfaces: ['Statblock'], relations: [{ id: 'b', type: 'belongsTo', to: 'knappe' }] },
    ]);
    expect(typeDefaultAudience(reg, w, w.get('knappe_sb')!)).toBeUndefined();
  });

  it('ohne Vorgabe in keinem Typ gibt es keinen Kontext', () => {
    expect(campaignVisibility(welt(), { interfaces: { Creature: { name: 'Creature' } } } as unknown as Registry, kampagne([]))).toBeUndefined();
  });
});

describe('articleVisible mit Vorgaben (REQ-405)', () => {
  it('die Spielerin sieht Kreaturen und den Statblock ihrer Figur, nicht die anderen Statblocks', () => {
    const w = welt();
    expect(sieht(w, 'npc')).toBe(true);
    expect(sieht(w, 'pc_sb')).toBe(true);
    expect(sieht(w, 'ork')).toBe(false);
    expect(sieht(w, 'npc_sb')).toBe(false);
  });

  it('Eigenes sieht sie trotz Vorgabe', () => {
    expect(sieht(welt(), 'ork', [], ['ork'])).toBe(true);
  });

  it('die Vorgabe der Ebene geht vor der Art', () => {
    const w = welt();
    expect(effectiveAudience(w, w.get('szene')!, sicht(w).campaignRules)).toEqual({ audience: 'gm', source: 'layer' });
    expect(effectiveAudience(w, w.get('ork')!, sicht(w).campaignRules)).toEqual({ audience: 'gm', source: 'type' });
  });

  it('Ebene geladen: alles gm; freigegeben: die Art entscheidet, auch über eine Vorgabe der Ebene; alles: auch Statblocks', () => {
    const w = welt();
    expect(sieht(w, 'npc', [{ id: 'layer:ly_mm', release: 'loaded' }])).toBe(false);
    expect(sieht(w, 'npc', [{ id: 'layer:ly_mm', release: 'released' }])).toBe(true);
    expect(sieht(w, 'ork', [{ id: 'layer:ly_mm', release: 'released' }])).toBe(false);
    expect(sieht(w, 'ork', [{ id: 'layer:ly_mm', release: 'all' }])).toBe(true);
    /* Das Abenteuer hat Vorgabe gm; freigegeben zeigt es, was die Art erlaubt — die Szene bleibt bei der Leitung. */
    expect(sieht(w, 'szene', [{ id: 'layer:ly_book', release: 'released' }])).toBe(false);
    expect(sieht(w, 'szene', [{ id: 'layer:ly_book', release: 'all' }])).toBe(true);
  });

  it('eine genauere Regel geht der Freigabe der Ebene vor (Statblocks aus einem Buch gm)', () => {
    const w = welt();
    expect(sieht(w, 'npc', [{ id: 'layer:ly_mm', release: 'all' }, { id: 'layer:ly_mm|type:Statblock', audience: 'gm' }])).toBe(true);
    expect(sieht(w, 'ork', [{ id: 'layer:ly_mm', release: 'all' }, { id: 'layer:ly_mm|type:Statblock', audience: 'gm' }])).toBe(false);
  });

  it('eine Marke oder eine regelbasierte Collection gibt frei', () => {
    const w = welt();
    expect(sieht(w, 'wolf', [{ id: 'tag:beast', audience: 'players' }])).toBe(true);
    expect(sieht(w, 'wolf', [{ id: 'collection:druide', show: ['pc'] }])).toBe(true);
    expect(sieht(w, 'ork', [{ id: 'collection:druide', show: ['pc'] }])).toBe(false);
  });
});

describe('collectionsOf', () => {
  it('nach Regel und von Hand, ohne ausgenommene', () => {
    const w = welt([
      { id: 'baer', name: 'Bär', interfaces: ['Statblock'], relations: [{ id: 'c', type: 'inCollection', to: 'druide' }] },
      { id: 'eule', name: 'Eule', interfaces: ['Statblock'], components: { Tags: { tags: ['beast'] } }, relations: [{ id: 'c', type: 'inCollection', to: 'druide', props: { exclude: true } }] },
    ]);
    const von = collectionsOf(reg, w);
    expect(von(w.get('wolf')!)).toEqual(['druide']);
    expect(von(w.get('baer')!)).toEqual(['druide']);
    expect(von(w.get('eule')!)).toEqual([]);
    expect(von(w.get('ork')!)).toEqual([]);
  });
});
