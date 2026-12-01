import { describe, expect, it } from 'vitest';
import {
  craftRulesFor,
  recipeInformations,
  recipeLearned,
  recipeLearningApplies,
  tradesOfRecipe,
} from '../src/crafting.js';
import { materialMatches, recipeMatches, type CatalogMaterial } from '../src/craftboard.js';
import type { Entity } from '../src/types.js';

/* Handwerk 2 (Leitung 30.11.): Berufe je Rezept, Lernen über Informationen
   mit Geltung, die Ebene „Recipe learning" als Erweiterung der Grundlage,
   Materialsuche. Erfundene Namen. */

const e = (id: string, typ: string, components: Record<string, Record<string, unknown>> = {}, relations: Entity['relations'] = []): Entity => ({
  id,
  interfaces: [typ],
  name: id,
  components: { Identity: { name: id }, ...components },
  relations,
});
const kante = (type: string, to: string, props: Record<string, unknown> = {}) => ({ id: `${type}-${to}`, type, to, props });

describe('tradesOfRecipe', () => {
  const schmied = e('Smithing', 'Trade', { Trade: { tools: ["Smith's Tools"] } });
  const ruestung = e('Armoring', 'Trade', { Trade: { tools: ["Smith's Tools"] } });
  const holz = e('Woodcarving', 'Trade', { Trade: { tools: ["Woodcarver's Tools"] } });
  const berufe = [schmied, ruestung, holz];

  it('der genannte Beruf zuerst, dann jeder mit dem Werkzeug des Rezepts, ohne Doppel', () => {
    const r = e('r', 'Recipe', { Recipe: { trade: 'Smithing', tool: "smith's tools" } });
    expect(tradesOfRecipe(berufe, r).map((t) => t.id)).toEqual(['Smithing', 'Armoring']);
  });
  it('nur der Name, nur das Werkzeug, oder keiner', () => {
    expect(tradesOfRecipe(berufe, e('r', 'Recipe', { Recipe: { trade: 'Woodcarving' } })).map((t) => t.id)).toEqual(['Woodcarving']);
    expect(tradesOfRecipe(berufe, e('r', 'Recipe', { Recipe: { tool: "Woodcarver's Tools" } })).map((t) => t.id)).toEqual(['Woodcarving']);
    expect(tradesOfRecipe(berufe, e('r', 'Recipe'))).toEqual([]);
    expect(tradesOfRecipe([], e('r', 'Recipe', { Recipe: { trade: 'Smithing' } }))).toEqual([]);
  });
});

describe('recipeLearned mit Geltung', () => {
  const rezept = e('r', 'Recipe');
  const info = e('i', 'Information', { Information: { fields: ['Recipe'], applies: { article: 'r' } } }, [kante('knownBy', 'f')]);
  const teil = e('j', 'Information', { Information: { fields: ['Recipe.dc'], applies: { article: 'r' } } }, [kante('knownBy', 'f')]);
  const fremd = e('x', 'Information', { Information: { fields: ['Recipe'], applies: { article: 'anderes' } } }, [kante('knownBy', 'f')]);

  it('eine Information für genau dieses Rezept zählt, eine für ein anderes nicht', () => {
    const map = new Map([rezept, info, fremd].map((x) => [x.id, x]));
    expect(recipeInformations(map, rezept).map((x) => x.id)).toEqual(['i']);
    expect(recipeLearned(map, rezept, () => true)).toBe(true);
    expect(recipeLearned(map, rezept, () => false)).toBe(false);
  });
  it('Teilwissen ist nicht gelernt; ohne Information auch nicht', () => {
    expect(recipeLearned(new Map([rezept, teil].map((x) => [x.id, x])), rezept, () => true)).toBe(false);
    expect(recipeLearned(new Map([[rezept.id, rezept]]), rezept, () => true)).toBe(false);
  });
});

describe('Recipe learning als Ebene', () => {
  const system = e('rs', 'RuleSystem', { Layer: { kind: 'group' }, RuleSystem: { sort: 'crafting' } });
  const basis = e('base', 'RuleMechanic', { Layer: { kind: 'pack' }, RuleMechanic: { method: 'crafting' } }, [kante('partOf', 'rs')]);
  const lernen = e('learn', 'RuleMechanic', { Layer: { kind: 'pack' }, RuleMechanic: { method: 'recipeLearning' } }, [kante('partOf', 'rs'), kante('extendsMechanic', 'base')]);
  const kampagne = (...an: string[]) => e('k', 'Campaign', { Campaign: { craftLearning: 'all', craftLearnRarity: 'uncommon' } }, an.map((x) => kante('activates', x)));
  const bestand = (k: Entity) => new Map([system, basis, lernen, k].map((x) => [x.id, x]));

  it('ohne Kampagne oder ohne Ebene: die Kampagnenregel', () => {
    expect(recipeLearningApplies(bestand(kampagne()), null)).toBe(false);
    const k = kampagne();
    expect(craftRulesFor(bestand(k), k)).toMatchObject({ learning: 'all', learnRarity: 'uncommon' });
  });
  it('mit Grundlage und Erweiterung: nach Seltenheit, bis zur Seltenheit der Kampagne', () => {
    const k = kampagne('rs');
    expect(recipeLearningApplies(bestand(k), k)).toBe(true);
    expect(craftRulesFor(bestand(k), k)).toMatchObject({ learning: 'rarity', learnRarity: 'uncommon' });
    const k2 = kampagne('base', 'learn');
    expect(craftRulesFor(bestand(k2), k2).learning).toBe('rarity');
  });
  it('die Erweiterung allein gilt nicht, die Grundlage allein ändert nichts', () => {
    const k = kampagne('learn');
    expect(recipeLearningApplies(bestand(k), k)).toBe(false);
    const k2 = kampagne('base');
    expect(craftRulesFor(bestand(k2), k2).learning).toBe('all');
  });
});

describe('materialMatches und Berufe in der Rezeptsuche', () => {
  const m: CatalogMaterial = { item: 'ore', name: 'Moon ore', rarity: 'rare', kind: 'metal', recipes: ['r1'], trades: ['smith'] };

  it('Text in Name oder Art, Seltenheit, Beruf, Art und Gebrauch', () => {
    expect(materialMatches(m, {})).toBe(true);
    expect(materialMatches(m, { text: 'moon metal' })).toBe(true);
    expect(materialMatches(m, { text: 'wood' })).toBe(false);
    expect(materialMatches(m, { rarity: 'RARE' })).toBe(true);
    expect(materialMatches(m, { rarity: 'common' })).toBe(false);
    expect(materialMatches(m, { trade: 'smith' })).toBe(true);
    expect(materialMatches(m, { trade: 'herb' })).toBe(false);
    expect(materialMatches(m, { kind: 'metal' })).toBe(true);
    expect(materialMatches(m, { use: 'used' })).toBe(true);
    expect(materialMatches(m, { use: 'unused' })).toBe(false);
    expect(materialMatches({ ...m, recipes: [], rarity: undefined }, { use: 'unused' })).toBe(true);
    expect(materialMatches({ ...m, rarity: undefined }, { rarity: 'rare' })).toBe(false);
  });

  it('die Rezeptsuche trifft jeden Beruf eines Rezepts', () => {
    const r = { name: 'Blade', trade: 'Smithing', tradeId: 'smith', tradeIds: ['smith', 'armor'], needs: [] };
    expect(recipeMatches(r, { trade: 'armor' })).toBe(true);
    expect(recipeMatches(r, { trade: 'herb' })).toBe(false);
    expect(recipeMatches({ ...r, tradeIds: undefined }, { trade: 'armor' })).toBe(false);
  });
});

describe('bundleIndex und knows mit Index (1.12., P4)', () => {
  it('findet Bündel je Information in einem Durchlauf; knows gibt dasselbe wie ohne Index', async () => {
    const { bundleIndex, knows } = await import('../src/knowledge.js');
    const info = e('i', 'Information');
    const fremd = e('j', 'Information');
    const buendel = e('b', 'Knowledge', {}, [kante('includes', 'i'), kante('includes', 'i'), kante('knownBy', 'f')]);
    const figur = e('f', 'Creature');
    const map = new Map([info, fremd, buendel, figur].map((x) => [x.id, x]));
    const idx = bundleIndex(map.values());
    expect(idx.get('i')?.map((x) => x.id)).toEqual(['b']);
    expect(idx.get('j')).toBeUndefined();
    expect(bundleIndex([])).toEqual(new Map());
    for (const [i, wer] of [[info, 'f'], [fremd, 'f'], [info, 'andere']] as const) {
      expect(knows(map, i, wer, idx)).toBe(knows(map, i, wer));
    }
    expect(knows(map, info, 'f', idx)).toBe(true);
    expect(knows(map, fremd, 'f', idx)).toBe(false);
  });
});
