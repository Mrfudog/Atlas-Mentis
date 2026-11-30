/**
 * **Der Ablauf einer Sitzung** (REQ-471).
 *
 * Die Szenen und Begegnungen eines Abends stehen in der Reihenfolge, die
 * an ihrer `partOf`-Kante zur Sitzung steht (`rank`), wahlweise in einer
 * Gruppe (`group`, „Faction scenes") und als `optional`. Die Kante steht
 * beim Teil (nur vorwärts gespeichert), also schreibt ein Umordnen die
 * Szenen, nicht die Sitzung — dieselbe Szene darf im Kapitel an dritter
 * Stelle stehen und am Abend an erster.
 *
 *   PUT /api/entities/:id/flow  { items: [{ id, group?, optional? }] }
 *     — die ganze neue Reihenfolge; je Teil `rank` 10, 20, 30 …
 *       (`flowProps`). Nur, wer die Sitzung **und** jedes geänderte Teil
 *       schreibt; sonst 403 mit den Namen, und nichts wird geschrieben.
 *       Jedes Teil geht durch `validateEntity` (`schreibeGeprueft`) und
 *       gegen seine Revision; ein Teil ohne Kante zur Sitzung ist 400 —
 *       der Ablauf ordnet, er hängt nichts an.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { entityName, flowProps, withFlowProps, type Entity, type FlowItem, type validateEntity } from '@nw/model';
import type { User } from './auth.js';
import { RevisionConflict, type Repository } from './repo.js';

const PART_OF = 'partOf';

export interface SzenenfolgeDeps {
  repo: Repository;
  viewerOf: (request: FastifyRequest) => Promise<User | null>;
  /** Welche dieser Artikel es für diesen Betrachter gibt — gesiebt wie jede Route, in einem Zug. */
  sichtbar: (request: FastifyRequest, ids: readonly string[]) => Promise<Set<string>>;
  darfSchreiben: (request: FastifyRequest, ids: readonly string[]) => Promise<Set<string>>;
  schreibeGeprueft: (
    entity: Entity,
    erwartet?: number | null,
  ) => Promise<{ stored: Entity } | { issues: ReturnType<typeof validateEntity> }>;
}

/** Was der Körper sagt, geprüft: eine Liste ohne Doppel, je Eintrag eine Id. */
export function leseAblauf(body: unknown): FlowItem[] | string {
  const items = (body as { items?: unknown } | null)?.items;
  if (!Array.isArray(items) || !items.length) return 'items fehlt: die ganze Reihenfolge als Liste [{ id, group?, optional? }].';
  if (items.length > 200) return 'Höchstens 200 Teile je Ablauf.';
  const raus: FlowItem[] = [];
  const seen = new Set<string>();
  for (const it of items) {
    const o = it as { id?: unknown; group?: unknown; optional?: unknown };
    if (typeof o?.id !== 'string' || !o.id) return 'Jeder Eintrag braucht eine id.';
    if (seen.has(o.id)) return `${o.id} steht zweimal in der Reihenfolge.`;
    if (o.group !== undefined && o.group !== null && typeof o.group !== 'string') return 'group ist ein Text.';
    if (typeof o.group === 'string' && o.group.length > 80) return 'group ist höchstens 80 Zeichen lang.';
    seen.add(o.id);
    raus.push({ id: o.id, ...(typeof o.group === 'string' ? { group: o.group } : {}), ...(o.optional === true ? { optional: true } : {}) });
  }
  return raus;
}

export function registerSzenenfolge(app: FastifyInstance, deps: SzenenfolgeDeps): void {
  const { repo, viewerOf, sichtbar, darfSchreiben, schreibeGeprueft } = deps;

  app.put<{ Params: { id: string }; Body: unknown }>('/api/entities/:id/flow', async (request, reply) => {
    if (!(await viewerOf(request))) return reply.code(401).send({ error: 'Sign in to change the order.' });
    const sitzung = request.params.id;
    const items = leseAblauf(request.body);
    if (typeof items === 'string') return reply.code(400).send({ error: items });
    const gesehen = await sichtbar(request, [sitzung, ...items.map((x) => x.id)]);
    if (!gesehen.has(sitzung)) return reply.code(404).send({ error: 'This article does not exist — or not for you.' });

    const werte = flowProps(items);
    /* Erst alles rechnen und prüfen, dann schreiben: ein halb umgeordneter Abend wäre schlimmer als keiner. */
    const neu: { vorher: Entity; nachher: Entity }[] = [];
    const ohneKante: string[] = [];
    for (const it of items) {
      const roh = await repo.getEntity(it.id);
      if (!roh || !gesehen.has(it.id)) return reply.code(404).send({ error: `${it.id} does not exist — or not for you.` });
      if (!(roh.relations ?? []).some((r) => r.type === PART_OF && r.to === sitzung)) {
        ohneKante.push(entityName(roh));
        continue;
      }
      const n = withFlowProps(roh, sitzung, werte.get(it.id)!, PART_OF);
      if (n) neu.push({ vorher: roh, nachher: n });
    }
    if (ohneKante.length) {
      return reply.code(400).send({ error: `Not part of this session: ${ohneKante.join(', ')}. Link it with “part of” first.` });
    }
    const darf = await darfSchreiben(request, [sitzung, ...neu.map((x) => x.vorher.id)]);
    const fremd = [sitzung, ...neu.map((x) => x.vorher.id)].filter((x) => !darf.has(x));
    if (fremd.length) {
      const namen = await Promise.all(fremd.map(async (x) => entityName((await repo.getEntity(x))!)));
      return reply.code(403).send({ error: `You do not write ${namen.join(', ')}. Ask the game master to change the order.` });
    }
    const geschrieben: string[] = [];
    for (const { vorher, nachher } of neu) {
      let r: Awaited<ReturnType<typeof schreibeGeprueft>>;
      try {
        r = await schreibeGeprueft(nachher, vorher.revision ?? null);
      } catch (error) {
        if (error instanceof RevisionConflict) {
          return reply.code(409).send({ error: `${entityName(vorher)} was changed meanwhile. Reload and drag again.`, written: geschrieben });
        }
        throw error;
      }
      if ('issues' in r) {
        return reply.code(422).send({ error: `${entityName(vorher)} could not be saved.`, issues: r.issues, written: geschrieben });
      }
      geschrieben.push(vorher.id);
      await repo.appendEvent('entity.written', vorher.id, { interfaces: nachher.interfaces, flow: sitzung });
    }
    return { ok: true, written: geschrieben };
  });
}
