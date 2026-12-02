/**
 * **Die Regelsysteme, die jede Installation hat** (E-166, T-394): das
 * Regelsystem Inventory mit seinen Mechaniken Weight, Slots, Grid und
 * Default shapes. Ebenen, also Artikel — aber Startzeilen wie das
 * Register: der Start legt an, was fehlt (`regelsystemeNachziehen` am
 * Server), und lässt stehen, was da ist; was die Leitung daran ändert,
 * bleibt. Die Nummer (`Identity.id`) vergibt der Server beim Anlegen.
 *
 * Grid gilt mit Weight (Leitung, 22.10.); Default shapes **erweitert**
 * Grid und Slots (`extendsMechanic`, E-100) — die Formen und Stapel
 * braucht nur, wer im Raster oder nach Slots zählt, und ohne eines von
 * beiden gelten sie nicht. Weight und Slots verbindet nichts: im Modul
 * Inventory gilt von beiden das höhere (`mechanicSelection`).
 */

import type { Entity } from '@nw/model';

const ebene = (
  id: string,
  art: 'RuleSystem' | 'RuleMechanic',
  name: string,
  layer: Record<string, unknown>,
  eigen: Record<string, unknown>,
  text: string,
  relations: { type: string; to: string }[] = [],
): Entity => ({
  id,
  name,
  interfaces: [art],
  components: {
    Identity: { name, aliases: [] },
    Status: { status: 'ready' },
    Description: { description: text },
    Layer: layer,
    [art]: eigen,
  },
  relations: relations.map((r) => ({ id: `${id}~${r.type}-${r.to}`, type: r.type, to: r.to, props: {} })),
});

const INV = 'ly_rs_inventory';
const CRAFT = 'ly_rs_crafting';
const INSP = 'ly_rs_inspiration';

export const RULE_SYSTEM_LAYERS: readonly Entity[] = [
  ebene(INV, 'RuleSystem', 'Inventory', { kind: 'group', order: 5 }, { sort: 'inventory' },
    'How a table counts what characters carry. Turned on in a campaign it brings its mechanics; single mechanics can be taken out or moved up.'),
  ebene('ly_rm_weight', 'RuleMechanic', 'Weight', { kind: 'pack', order: 5 }, { method: 'weight' },
    'Carrying by weight, with the encumbrance stages of the Player’s Handbook variant.', [{ type: 'partOf', to: INV }]),
  ebene('ly_rm_slots', 'RuleMechanic', 'Slots', { kind: 'pack', order: 5 }, { method: 'slots' },
    'Carrying by slots: one slot per stack, and a stack holds the item’s stack size.', [{ type: 'partOf', to: INV }]),
  ebene('ly_rm_grid', 'RuleMechanic', 'Grid', { kind: 'pack', order: 5 }, { method: 'grid' },
    'Carrying in a grid: every item takes its shape, and containers have zones that set how long drawing takes.',
    [{ type: 'partOf', to: INV }, { type: 'compatibleWith', to: 'ly_rm_weight' }]),
  ebene('ly_rm_shapes', 'RuleMechanic', 'Default shapes', { kind: 'pack', order: 6 }, { method: 'shapes' },
    'Shapes and stack sizes for items, from groups and reference items, worked out when an item is read.',
    [{ type: 'partOf', to: INV }, { type: 'extendsMechanic', to: 'ly_rm_grid' }, { type: 'extendsMechanic', to: 'ly_rm_slots' }]),
  /* **Handwerk** (Leitung 30.11., „Handwerk 2"): die Grundlage — Rezepte,
     Aufträge, Material, die Regeln an der Kampagne — und „Recipe learning",
     das sie erweitert und nur mit ihr gilt: gewöhnliche Rezepte kennt jede
     Figur von Beginn an, alles Weitere bringt die Leitung bei
     (`craftRulesFor`). Ohne die Ebene lernt man wie bisher nach der
     Kampagnenregel. */
  ebene(CRAFT, 'RuleSystem', 'Crafting', { kind: 'group', order: 5, play: ['crafting'] }, { sort: 'crafting' },
    'How a table makes things: trades, recipes, crafting orders and materials. Turned on in a campaign it brings its mechanics; single mechanics can be taken out or moved up.'),
  ebene('ly_rm_crafting', 'RuleMechanic', 'Crafting', { kind: 'pack', order: 5 }, { method: 'crafting' },
    'Crafting with recipes: a recipe names its trade, tool, check and materials; an order reserves the materials and counts the checks.', [{ type: 'partOf', to: CRAFT }]),
  ebene('ly_rm_recipe_learning', 'RuleMechanic', 'Recipe learning', { kind: 'pack', order: 6 }, { method: 'recipeLearning' },
    'Characters know every common recipe of a tool they are proficient with from the start; other recipes are learned when the GM teaches them.',
    [{ type: 'partOf', to: CRAFT }, { type: 'extendsMechanic', to: 'ly_rm_crafting' }]),
  /* **Inspiration nach Arcadia** (REQ-407, Leitung 2.12.): Homebrew,
     abschaltbar wie jedes Regelsystem. Aufgeschaltet ersetzt es das
     Häkchen der Grundregeln durch Punkte und Potenz und bringt das
     Dashboard Inspiration in Play. Der Regeltext steht als Regelartikel
     in der Kampagne, nicht hier. */
  ebene(INSP, 'RuleSystem', 'Inspiration', { kind: 'group', order: 5, play: ['inspiration'] }, { sort: 'character' },
    'How a table hands out and spends inspiration. Turned on in a campaign it replaces the yes/no inspiration of the basic rules with its mechanic.'),
  ebene('ly_rm_inspiration', 'RuleMechanic', 'Inspiration (Arcadia)', { kind: 'pack', order: 5 }, { method: 'inspiration' },
    'Inspiration points and potency: one of each per session, potency given to another character becomes a point there (the GM may veto), a natural 1 brings a point, at most the proficiency bonus.',
    [{ type: 'partOf', to: INSP }]),
];
