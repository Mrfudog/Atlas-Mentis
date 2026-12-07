/**
 * **Die Sichtbarkeit je Gruppe einer Kampagne** (T-252, E-098): ihre
 * Regeln samt den Dimensionen, gegen die deren Schlüssel prüfen. Eine
 * Stelle für Server und Übersicht — prüften beide mit eigenen
 * Dimensionen, träfe dieselbe Regel hier etwas anderes als dort.
 *
 * Eigenes Modul, weil es die Transformationen (T-253) braucht und diese
 * über die Ebenen von der Sichtbarkeit abhängen.
 */

import { entityName, primaryInterface, typeChain } from './entity.js';
import { collectionsOf } from './collection.js';
import { GROUP_RELATION, layerHome, layerHomeLabel } from './stack.js';
import { articleDimensions } from './transform.js';
import type { Dimension } from './transformkeys.js';
import type { Entity, EntityId, Registry } from './types.js';
import {
  ARTICLE_DIMENSION,
  RELATION_DIMENSION,
  relationValue,
  visibilityRulesOf,
  type CampaignVisibility,
} from './visibility.js';
import { LAYER_RELATION, type Audience } from './visibility.js';

/**
 * Die Dimensionen, nach denen die Sichtbarkeit gruppiert: Ebene (mit
 * Namen), Ebenengruppe (`partOf` der Ebene, E-022 b), Art, Bereich,
 * Marke, Status, Sichtbarkeit; dazu der einzelne Artikel und die
 * Beziehung (T-401). Das Regelmodul kommt mit T-222.
 */
/** Das Merkmal Collection (REQ-405): `collection:<id>`. */
export const COLLECTION_DIMENSION = 'collection';

export function visibilityDimensions(
  entities: ReadonlyMap<EntityId, Entity>,
  registry: Pick<Registry, 'interfaces'>,
): Dimension<Entity>[] {
  const gruppen = new Map<EntityId, EntityId[]>();
  const merkmale = articleDimensions(registry, {
    layerName: (id) => entityName(entities.get(id)),
    groupName: (id) => layerHomeLabel(id) ?? entityName(entities.get(id)),
    layerGroups: (l) => {
      let g = gruppen.get(l);
      if (!g) {
        const ebene = entities.get(l);
        g = (ebene?.relations ?? []).filter((r) => r.type === GROUP_RELATION).map((r) => r.to);
        /* Ohne Gruppe steht sie in ihrer gerechneten (LAYER_HOME) — nie unter einem Buch. */
        const heim = g.length ? undefined : layerHome(ebene);
        if (heim) g = [heim.id];
        gruppen.set(l, g);
      }
      return g;
    },
  });
  /* **Gesonderte Artikel und Beziehungen** (T-401, E-162 a): der Eintrag
     je Artikel (`article:<id>`) und das Merkmal Beziehung — eine Kante
     und ihr Ziel, `relation:memberOf>f_kult`. Nur hier, nicht in den
     Gruppierungen der Übersicht: nach einzelnen Artikeln gruppiert man
     nicht, man nennt sie. */
  return [
    ...merkmale,
    { key: ARTICLE_DIMENSION, label: 'Article', values: (e) => [e.id], valueLabel: (id) => entityName(entities.get(id)) || id },
    /* **Collections** (REQ-405): eine Collection freigeben gibt ihre
       Mitglieder frei — nach Regel und von Hand. Einmal je Bestand gesucht. */
    { key: COLLECTION_DIMENSION, label: 'Collection', values: (() => { let f: ((e: Entity) => string[]) | null = null; return (e: Entity) => (f ??= collectionsOf(registry, entities))(e); })(), valueLabel: (id) => entityName(entities.get(id)) || id },
    {
      key: RELATION_DIMENSION,
      label: 'Relation',
      values: (e) => (e.relations ?? []).filter((r) => r.type !== LAYER_RELATION && r.to).map((r) => relationValue(r.type, r.to)),
      valueLabel: (v) => {
        const i = v.indexOf('>');
        return i < 0 ? v : `${v.slice(0, i)} → ${entityName(entities.get(v.slice(i + 1))) || v.slice(i + 1)}`;
      },
    },
  ];
}

/** Die Regeln dieser Kampagne für `Viewer.campaignRules`; ohne Regeln `undefined`. */
export function campaignVisibility(
  entities: ReadonlyMap<EntityId, Entity>,
  registry: Pick<Registry, 'interfaces'>,
  campaign: Entity | null | undefined,
): CampaignVisibility | undefined {
  if (!campaign) return undefined;
  const rules = visibilityRulesOf(campaign);
  const typeAudience = typeAudienceOf(registry, entities);
  if (!rules.length && !typeAudience) return undefined;
  return { campaign: campaign.id, rules, dims: visibilityDimensions(entities, registry), ...(typeAudience ? { typeAudience } : {}) };
}

/**
 * **Die Vorgabe der Sichtbarkeit je Art** (REQ-405): die erste
 * `defaultAudience` die `extends`-Kette hoch. Hängt der Artikel über die
 * Kante aus `defaultAudienceExcept` an einer der genannten Arten (der
 * Statblock an einer Spielerfigur), gilt die Vorgabe der Art dieses
 * Ziels. `undefined`: die Art sagt nichts, es bleibt `public`.
 */
export function typeDefaultAudience(
  registry: Pick<Registry, 'interfaces'>,
  entities: ReadonlyMap<EntityId, Entity>,
  article: Entity,
): Audience | undefined {
  return typeAudienceOf(registry, entities)?.(article);
}

/** Die Rechnung je Art einmal (Kette, Ausnahme); `undefined`, wenn keine Art eine Vorgabe trägt. */
function typeAudienceOf(
  registry: Pick<Registry, 'interfaces'>,
  entities: ReadonlyMap<EntityId, Entity>,
): ((article: Entity) => Audience | undefined) | undefined {
  if (!Object.values(registry.interfaces ?? {}).some((d) => d?.defaultAudience)) return undefined;
  const je = new Map<string, { audience?: Audience; except?: { relation: string; types: string[]; through?: string } }>();
  const vonArt = (typ: string) => {
    let x = je.get(typ);
    if (!x) {
      x = {};
      for (const t of typeChain(registry, typ)) {
        const d = registry.interfaces[t];
        if (!x.audience && d?.defaultAudience) x.audience = d.defaultAudience;
        if (!x.except && d?.defaultAudienceExcept) x.except = d.defaultAudienceExcept;
      }
      je.set(typ, x);
    }
    return x;
  };
  return (article) => {
    const art = vonArt(primaryInterface(article));
    if (!art.audience) return undefined;
    const aus = art.except;
    if (aus) {
      const istArt = (e: Entity | undefined) => !!e && typeChain(registry, primaryInterface(e)).some((t) => aus.types.includes(t));
      for (const r of article.relations ?? []) {
        if (r.type !== aus.relation) continue;
        const ziel = entities.get(r.to);
        if (!ziel) continue;
        if (istArt(ziel)) return vonArt(primaryInterface(ziel)).audience;
        /* Das Gefolge einer Spielerfigur (`follows`): sein Statblock ist so offen wie sie. */
        if (aus.through && (ziel.relations ?? []).some((k) => k.type === aus.through && istArt(entities.get(k.to)))) return vonArt(primaryInterface(ziel)).audience;
      }
    }
    return art.audience;
  };
}
