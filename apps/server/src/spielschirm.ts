/**
 * **Was Play zeigt** (D106, REQ-409 vorgeschlagen).
 *
 * `GET /api/play/dashboards` — je Dashboard, das eine aufgeschaltete Ebene
 * der laufenden Kampagne in ihrem Manifest nennt (`Layer.play`), ein
 * Eintrag mit den Ebenen, die es bringen. Der Tisch (Karte, Initiative)
 * ist Play selbst und steht nicht in der Liste.
 *
 * Bringt eine Ebene die Besitzübersicht (`holdings`), kommen die Orte mit,
 * an denen Gebäude mit Ausbau oder Besitzer hängen — die Strassen,
 * Distrikte und Siedlungen, die die Übersicht zeigen kann. So braucht
 * Play keinen zweiten Abruf, um zu sagen, wohin es geht (P1).
 *
 * **Gesiebt wie jede Route:** eine Ebene, die jemand nicht sieht, bringt
 * ihm nichts, und ein Ort, den er nicht sieht, steht nicht da. Ein Sieb
 * für die Ebenen, eines für die Orte (P4).
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { User } from './auth.js';
import type { Repository } from './repo.js';
import {
  OWNED_BY_RELATION,
  STAGE_RELATION,
  entityName,
  isLayer,
  playDashboards,
  primaryInterface,
  typeChain,
  type Entity,
  type PlayDashboardEntry,
} from '@nw/model';
import { kontoKampagne } from './kampagne.js';

interface Stand {
  alle: Entity[];
  map: Map<string, Entity>;
}

type Sieb = (request: FastifyRequest, entities: Entity[], bestand?: Map<string, Entity>) => Promise<Entity[]>;

export interface SpielschirmDeps {
  repo: Repository;
  viewerOf: (request: FastifyRequest) => Promise<User | null>;
  roh: () => Promise<Stand>;
  sieve: Sieb;
}

export interface PlayDashboards {
  campaign: { id: string; name: string } | null;
  dashboards: PlayDashboardEntry[];
  /** Nur, wenn eine Ebene `holdings` bringt: die Orte mit Gebäuden. */
  holdings?: { id: string; name: string; buildings: number }[];
}

export function registerSpielschirm(app: FastifyInstance, deps: SpielschirmDeps): void {
  const { repo, viewerOf, roh, sieve } = deps;

  app.get('/api/play/dashboards', async (request, reply) => {
    const user = await viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Sign in first.' });
    const stand = await roh();
    const registry = await repo.getRegistry();
    const kampagne = kontoKampagne(stand.map, registry.settings ?? null);
    if (!kampagne) return reply.send({ campaign: null, dashboards: [] } satisfies PlayDashboards);

    const ebenen = stand.alle.filter((e) => isLayer(e));
    const sicht = new Set((await sieve(request, ebenen, stand.map)).map((e) => e.id));
    const dashboards = playDashboards(stand.map, kampagne, (l) => sicht.has(l.id));
    const out: PlayDashboards = { campaign: { id: kampagne.id, name: entityName(kampagne) }, dashboards };

    if (dashboards.some((d) => d.key === 'holdings')) {
      const ort = (e: Entity) => typeChain(registry, primaryInterface(e)).includes('Place');
      /* Ein Gebäude zählt, wenn es eine Stufe, einen Ausbau oder einen
         Besitzer nennt — dieselbe Frage wie die Zeilen der Übersicht. */
      const gebaeude = stand.alle.filter(
        (e) => ort(e) && (e.relations ?? []).some((r) => r.type === STAGE_RELATION || r.type === OWNED_BY_RELATION),
      );
      const je = new Map<string, Entity[]>();
      for (const g of gebaeude) {
        for (const r of g.relations ?? []) {
          if (r.type !== 'partOf') continue;
          const ziel = stand.map.get(r.to);
          if (ziel && ort(ziel)) (je.get(ziel.id) ?? je.set(ziel.id, []).get(ziel.id)!).push(g);
        }
      }
      const kandidaten = [...je.keys()].map((id) => stand.map.get(id)!);
      const gesiebt = await sieve(request, [...kandidaten, ...gebaeude], stand.map);
      const sieht = new Set(gesiebt.map((e) => e.id));
      out.holdings = kandidaten
        .filter((o) => sieht.has(o.id))
        .map((o) => ({ id: o.id, name: entityName(o), buildings: je.get(o.id)!.filter((g) => sieht.has(g.id)).length }))
        .filter((o) => o.buildings > 0)
        .sort((a, b) => a.name.localeCompare(b.name, 'de'));
    }
    return reply.send(out);
  });
}
