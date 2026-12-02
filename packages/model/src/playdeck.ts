/**
 * **Play als Sammlung von Dashboards** (D106, REQ-409 vorgeschlagen).
 *
 * Jede Ebene sagt in ihrem Manifest (`Layer.play`), welche Dashboards sie
 * in Play bringt; Play zeigt die der Ebenen, die die laufende Kampagne
 * aufschaltet. Der Tisch (Karte, Initiative der laufenden Sitzung) ist
 * Play selbst und steht immer da — er ist kein Beitrag einer Ebene,
 * sondern der Schirm, auf dem die Beiträge liegen.
 *
 * **Teilebenen der Kampagne** (`layerOf`): der Aufbau einer Runde (Arcs,
 * Kapitel, Sitzungen, Szenen) und ihre Boards liegen je in einer eigenen
 * Ebene, die zu genau einer Kampagne gehört. Was dort ohne genannte und
 * ohne gewählte Schreibebene angelegt wird, sagt `Layer.takes`.
 *
 * Kein Framework-Import: dasselbe rechnen Server und Oberfläche.
 */

import type { Entity, EntityId } from './types.js';
import { LAYER_COMPONENT, LAYER_OF_RELATION, resolvedStack } from './stack.js';

/** Die Dashboards, die die Seite kennt, in der Reihenfolge der Leiste. */
export const PLAY_DASHBOARDS = ['story', 'maps', 'boards', 'crafting', 'holdings', 'inspiration'] as const;
export type PlayDashboardKey = (typeof PLAY_DASHBOARDS)[number];

/**
 * **Die Teilebenen, die jede Kampagne bekommt** (D106): beim Anlegen der
 * Kampagne und für ältere über Migration 176. Der Schlüssel `part` steht
 * im Namen der Id (`ly_<kampagne>_<part>`), damit Migration, Anlegen und
 * Skript dieselbe Ebene meinen.
 */
export const CAMPAIGN_PART_LAYERS: readonly {
  part: 'structure' | 'boards';
  label: string;
  play: readonly PlayDashboardKey[];
  takes: readonly string[];
  /** Abstand unter der Ebene der Kampagne; die Spielerebenen stehen bei −1. */
  below: number;
  text: string;
}[] = [
  {
    part: 'structure',
    label: 'Structure',
    play: ['story', 'maps'],
    takes: ['Story', 'Chapter', 'Session', 'Scene'],
    below: 2,
    text: 'The structure of the campaign: its arcs, chapters, sessions and scenes. The GM and co-GMs edit what is in it; new arcs, sessions and scenes land here.',
  },
  {
    part: 'boards',
    label: 'Boards',
    play: ['boards'],
    takes: ['Board'],
    below: 3,
    text: 'The boards of the campaign. The GM and co-GMs edit what is in it; new boards land here.',
  },
];

/** Die Id der Teilebene einer Kampagne. */
export function partLayerId(campaign: EntityId, part: string): EntityId {
  return `ly_${campaign}_${part}`;
}

const layerCard = (layer: Entity | undefined): Record<string, unknown> =>
  ((layer?.components?.[LAYER_COMPONENT] ?? {}) as Record<string, unknown>);

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()) : [];

/** Was eine Ebene in Play bringt — nur Dashboards, die die Seite kennt. */
export function playOf(layer: Entity | undefined): PlayDashboardKey[] {
  const known = new Set<string>(PLAY_DASHBOARDS);
  return [...new Set(strings(layerCard(layer)['play']))].filter((k): k is PlayDashboardKey => known.has(k));
}

/** Welche Arten in diese Ebene angelegt werden (`Layer.takes`). */
export function takesOf(layer: Entity | undefined): string[] {
  return [...new Set(strings(layerCard(layer)['takes']))];
}

/** Die Kampagne, zu der eine Teilebene gehört — `null` für jede andere Ebene. */
export function partOfCampaign(layer: Entity | undefined): EntityId | null {
  return (layer?.relations ?? []).find((r) => r.type === LAYER_OF_RELATION)?.to ?? null;
}

/** Die Teilebenen einer Kampagne, ob aufgeschaltet oder nicht. */
export function campaignPartLayers(entities: ReadonlyMap<EntityId, Entity> | Iterable<Entity>, campaign: EntityId): Entity[] {
  const alle = entities instanceof Map ? entities.values() : (entities as Iterable<Entity>);
  const out: Entity[] = [];
  for (const e of alle) if (partOfCampaign(e) === campaign) out.push(e);
  return out;
}

/**
 * **Die Ebene, in die eine Art angelegt wird** (D106): die erste der
 * `candidates` (in deren Reihenfolge), deren `takes` eine Art der Kette
 * nennt. `chain` ist die `extends`-Kette der neuen Art, die eigene zuerst.
 */
export function layerForType(chain: readonly string[], candidates: readonly Entity[]): Entity | null {
  if (!chain.length) return null;
  for (const l of candidates) {
    const t = takesOf(l);
    if (t.length && chain.some((c) => t.includes(c))) return l;
  }
  return null;
}

/** Ein Dashboard in Play und die Ebenen, die es bringen. */
export interface PlayDashboardEntry {
  key: PlayDashboardKey;
  layers: { id: EntityId; name: string }[];
}

/**
 * **Was Play für diese Kampagne zeigt** (D106): je Dashboard, das eine
 * aufgeschaltete Ebene nennt, ein Eintrag mit den Ebenen, die es bringen
 * (oberste zuerst). In der Reihenfolge von `PLAY_DASHBOARDS`. Was keine
 * Ebene der Kampagne bringt, steht nicht da — „Was nicht gilt, steht
 * nicht da".
 *
 * `visible` engt die Ebenen ein (der Server gibt sein Sieb mit): eine
 * Ebene, die jemand nicht sieht, bringt ihm auch nichts.
 */
export function playDashboards(
  entities: ReadonlyMap<EntityId, Entity>,
  campaign: Entity | null,
  visible?: (layer: Entity) => boolean,
  members?: Map<EntityId, EntityId[]>,
): PlayDashboardEntry[] {
  if (!campaign) return [];
  const stapel = resolvedStack(entities, campaign, members);
  const je = new Map<PlayDashboardKey, PlayDashboardEntry['layers']>();
  for (let i = stapel.length - 1; i >= 0; i -= 1) {
    const l = stapel[i]!;
    if (visible && !visible(l)) continue;
    for (const k of playOf(l)) {
      const liste = je.get(k) ?? je.set(k, []).get(k)!;
      if (!liste.some((x) => x.id === l.id)) liste.push({ id: l.id, name: layerName(l) });
    }
  }
  return PLAY_DASHBOARDS.filter((k) => je.has(k)).map((key) => ({ key, layers: je.get(key)! }));
}

function layerName(l: Entity): string {
  const n = (l.components?.['Identity'] as { name?: unknown } | undefined)?.name;
  return typeof n === 'string' && n.trim() ? n : (l.name ?? l.id);
}
