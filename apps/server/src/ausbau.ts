/**
 * **Ausbau eines Gebäudes** (T-479, REQ-397): die Strassenkarte der Allee.
 *
 * - `refs.development` an einem Ort (`ausbauBezug`): Stufe, Bonus, nächster
 *   Ausbau mit Kosten, die Optionen eines leeren Bauplatzes, der letzte
 *   Vorschlag der Gruppe und was dieses Konto darf. Gerechnet beim Lesen
 *   (`developmentOf`, D8) und nur aus dem, was der Betrachter sieht.
 * - `refs.stages` an einer Karte: je Marker das Abzeichen („Stage 2",
 *   „Lot") — ein Abruf für die ganze Karte, nicht einer je Marker (P1).
 * - `POST /api/places/:id/development/propose {option}` — die Gruppe
 *   schlägt eine Option vor. Ein Ereignis, kein Schreiben am Ort: Spielende
 *   setzen nichts (AM-A005), die Leitung sieht den Vorschlag.
 * - `POST /api/places/:id/development/choose {option}` — die Leitung
 *   bestätigt; der Ort wird als die Option betrieben, Stufe 1.
 * - `POST /api/places/:id/development/upgrade` — die Leitung baut auf die
 *   nächste Stufe aus.
 *
 * **Wer darf:** bestätigen und ausbauen die Leitung der laufenden Kampagne
 * (und die Verwaltung), vorschlagen jedes Konto mit einer Rolle am Tisch,
 * das den Ort sieht. Geschrieben wird über `schreibeGeprueft`, also durch
 * `validateEntity`; der Live-Kanal trägt die Änderung zu den anderen.
 */

import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  BUILD_OPTION_RELATION,
  DEVELOPMENT_REFUSAL_TEXT,
  MARKER_RELATION,
  STAGE_RELATION,
  businessOf,
  chooseBusiness,
  developmentOf,
  entityName,
  primaryInterface,
  stageBadge,
  tableRole,
  typeChain,
  upgradeBuilding,
  type DevelopmentInfo,
  type Entity,
  type validateEntity,
} from '@nw/model';
import type { User } from './auth.js';
import type { Repository } from './repo.js';
import { leitetTisch } from './wuerfe.js';
import { kontoKampagne } from './kampagne.js';

export const PROPOSED_EVENT = 'development.proposed';
export const DECIDED_EVENT = 'development.decided';

const PLACE = 'Place';

interface Stand {
  alle: Entity[];
  map: Map<string, Entity>;
}

type Sieb = (request: FastifyRequest, entities: Entity[], bestand?: Map<string, Entity>) => Promise<Entity[]>;

export interface AusbauBezugDeps {
  repo: Repository;
  viewerOf: (request: FastifyRequest) => Promise<User | null>;
  sieve: Sieb;
}

export interface AusbauDeps extends AusbauBezugDeps {
  roh: () => Promise<Stand>;
  schreibeGeprueft: (entity: Entity) => Promise<{ stored: Entity } | { issues: ReturnType<typeof validateEntity> }>;
}

export interface Vorschlag {
  option: string;
  name: string;
  by: string;
  at: string;
}

/** Was am Ort mitkommt: der Ausbau, der offene Vorschlag, was dieses Konto darf. */
export interface AusbauBezug extends DevelopmentInfo {
  proposal?: Vorschlag;
  may: { decide: boolean; propose: boolean };
}

/** Die Ziele, die ein Ort für seinen Ausbau braucht: Stufen, Betrieb und dessen Stufen, Optionen. */
function ausbauZiele(e: Entity, map: ReadonlyMap<string, Entity>): Entity[] {
  const ids = new Set<string>();
  for (const r of e.relations ?? []) if (r.type === STAGE_RELATION || r.type === BUILD_OPTION_RELATION) ids.add(r.to);
  const b = businessOf(e);
  if (b) {
    ids.add(b);
    for (const r of map.get(b)?.relations ?? []) if (r.type === STAGE_RELATION) ids.add(r.to);
  }
  return [...ids].map((id) => map.get(id)).filter((x): x is Entity => !!x);
}

/** Hat der Ort überhaupt etwas mit Ausbau zu tun? Ohne Gang über den Bestand (P4). */
function betrifftAusbau(e: Entity): boolean {
  const karte = e.components?.[PLACE] as { stage?: unknown } | undefined;
  return karte?.stage !== undefined || !!businessOf(e) || (e.relations ?? []).some((r) => r.type === STAGE_RELATION || r.type === BUILD_OPTION_RELATION);
}

/**
 * `refs.development` (am Ort) und `refs.stages` (an einer Karte). Leer, wo
 * es nichts zu sagen gibt — dann kommt nichts mit.
 */
export async function ausbauBezug(
  deps: AusbauBezugDeps,
  request: FastifyRequest,
  e: Entity,
  map: Map<string, Entity>,
): Promise<{ development?: AusbauBezug; stages?: Record<string, string> }> {
  const registry = await deps.repo.getRegistry();
  const kette = typeChain(registry, primaryInterface(e));
  if (kette.includes('Map')) {
    const orte = [...new Set((e.relations ?? []).filter((r) => r.type === MARKER_RELATION).map((r) => r.to))]
      .map((id) => map.get(id))
      .filter((x): x is Entity => !!x && betrifftAusbau(x) && typeChain(registry, primaryInterface(x)).includes(PLACE));
    if (!orte.length) return {};
    /* Ein Sieb für alle Orte und ihre Ziele zusammen (P1). */
    const ziele = orte.flatMap((o) => ausbauZiele(o, map));
    const sichtbar = new Map((await deps.sieve(request, [...orte, ...ziele], map)).map((x) => [x.id, x]));
    const stages: Record<string, string> = {};
    for (const o of orte) {
      const s = sichtbar.get(o.id);
      if (!s) continue;
      const badge = stageBadge(developmentOf(s, (id) => sichtbar.get(id), entityName));
      if (badge) stages[o.id] = badge;
    }
    return Object.keys(stages).length ? { stages } : {};
  }
  if (!kette.includes(PLACE) || !betrifftAusbau(e)) return {};
  const info = await ausbauFuer(deps, request, e, map);
  return info ? { development: info } : {};
}

async function ausbauFuer(
  deps: AusbauBezugDeps,
  request: FastifyRequest,
  e: Entity,
  map: Map<string, Entity>,
): Promise<AusbauBezug | null> {
  const sichtbar = new Map((await deps.sieve(request, ausbauZiele(e, map), map)).map((x) => [x.id, x]));
  const info = developmentOf(e, (id) => sichtbar.get(id), entityName);
  if (!info) return null;
  const user = await deps.viewerOf(request);
  const kampagne = kontoKampagne(map, (await deps.repo.getRegistry()).settings ?? null);
  const decide = !!user && leitetTisch(user, kampagne?.id ?? null);
  const propose = !!user && !!kampagne && !!tableRole({ roles: user.roles ?? {} }, kampagne.id);
  let proposal: Vorschlag | undefined;
  if (info.open) {
    const [letzter] = await deps.repo.listEvents({ name: PROPOSED_EVENT, subject: e.id, limit: 1 });
    const p = letzter?.payload as { option?: string; by?: string } | undefined;
    const o = p?.option ? info.options.find((x) => x.rule === p.option) : undefined;
    if (letzter && o) proposal = { option: o.rule, name: o.name, by: p?.by ?? '', at: letzter.at };
  }
  return { ...info, ...(proposal ? { proposal } : {}), may: { decide, propose } };
}

export function registerAusbau(app: FastifyInstance, deps: AusbauDeps): void {
  const { repo, viewerOf, roh, sieve, schreibeGeprueft } = deps;

  /** Der Ort, wenn dieses Konto ihn sieht und er ein Ort ist — sonst die Antwort. */
  async function ort(
    request: FastifyRequest,
    id: string,
  ): Promise<{ stand: Stand; place: Entity; info: AusbauBezug; user: User } | { code: number; error: string }> {
    const user = await viewerOf(request);
    if (!user) return { code: 401, error: 'Sign in first.' };
    const stand = await roh();
    const place = stand.map.get(id);
    const [gesehen] = place ? await sieve(request, [place], stand.map) : [];
    const registry = await repo.getRegistry();
    if (!place || !gesehen || !typeChain(registry, primaryInterface(place)).includes(PLACE)) {
      return { code: 404, error: 'There is no such building — or not one you may see.' };
    }
    const info = await ausbauFuer(deps, request, place, stand.map);
    if (!info) return { code: 400, error: 'This place has no stages and no build options. Add them on the place (has stage, can become) first.' };
    return { stand, place, info, user };
  }

  const option = (body: unknown): string => {
    const o = (body as { option?: unknown } | undefined)?.option;
    return typeof o === 'string' ? o : '';
  };

  app.post<{ Params: { id: string }; Body: { option?: unknown } | undefined }>(
    '/api/places/:id/development/propose',
    async (request, reply) => {
      const s = await ort(request, request.params.id);
      if ('code' in s) return reply.code(s.code).send({ error: s.error });
      if (!s.info.may.propose) return reply.code(403).send({ error: 'Only those at the table of this campaign propose — ask the GM to add you.' });
      if (!s.info.open) return reply.code(409).send({ error: DEVELOPMENT_REFUSAL_TEXT.notALot });
      const o = option(request.body);
      /* Nur sichtbare Optionen: `info.options` ist schon gesiebt. */
      const gewaehlt = s.info.options.find((x) => x.rule === o);
      if (!gewaehlt) return reply.code(400).send({ error: DEVELOPMENT_REFUSAL_TEXT.notAnOption });
      await repo.appendEvent(PROPOSED_EVENT, s.place.id, { option: o, by: s.user.name, user: s.user.id });
      return reply.code(201).send({ proposal: { option: o, name: gewaehlt.name, by: s.user.name } });
    },
  );

  app.post<{ Params: { id: string }; Body: { option?: unknown } | undefined }>(
    '/api/places/:id/development/choose',
    async (request, reply) => {
      const s = await ort(request, request.params.id);
      if ('code' in s) return reply.code(s.code).send({ error: s.error });
      if (!s.info.may.decide) return reply.code(403).send({ error: 'The GM confirms what a lot becomes — propose it instead.' });
      const o = option(request.body);
      if (!s.info.options.some((x) => x.rule === o) && s.info.open) return reply.code(400).send({ error: DEVELOPMENT_REFUSAL_TEXT.notAnOption });
      const r = chooseBusiness(s.place, o);
      if ('refusal' in r) return reply.code(r.refusal === 'notALot' ? 409 : 400).send({ error: DEVELOPMENT_REFUSAL_TEXT[r.refusal], refusal: r.refusal });
      const w = await schreibeGeprueft(r.entity);
      if ('issues' in w) return reply.code(422).send({ error: 'Validation failed — check the stage and run-as fields of the place.', issues: w.issues });
      await repo.appendEvent(DECIDED_EVENT, s.place.id, { option: o, stage: 1, by: s.user.name, user: s.user.id });
      return reply.send(w.stored);
    },
  );

  app.post<{ Params: { id: string } }>('/api/places/:id/development/upgrade', async (request, reply) => {
    const s = await ort(request, request.params.id);
    if ('code' in s) return reply.code(s.code).send({ error: s.error });
    if (!s.info.may.decide) return reply.code(403).send({ error: 'The GM confirms an upgrade — tell them at the table.' });
    const r = upgradeBuilding(s.info, s.place);
    if ('refusal' in r) return reply.code(409).send({ error: DEVELOPMENT_REFUSAL_TEXT[r.refusal], refusal: r.refusal });
    const w = await schreibeGeprueft(r.entity);
    if ('issues' in w) return reply.code(422).send({ error: 'Validation failed — check the stage field of the place.', issues: w.issues });
    await repo.appendEvent(DECIDED_EVENT, s.place.id, { stage: r.to.level, by: s.user.name, user: s.user.id });
    return reply.send(w.stored);
  });
}
