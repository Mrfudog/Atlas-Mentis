/**
 * **Die Aufnahme einer Sitzung** (REQ-196): die Leitung nimmt in
 * Play auf, der Browser schickt alle paar Sekunden ein Stück Ton, und der
 * Server hängt es an die Datei seines Abschnitts. Die Rechnung (Reihenfolge,
 * Doppel, Lücke) steht in `@nw/model` (`chunkDecision`).
 *
 * - `GET    /api/recording` — die laufende Aufnahme der Kampagne des Kontos:
 *   jede Rolle am Tisch erfährt, **dass** aufgenommen wird (der Hinweis in
 *   Play), nur die Leitung bekommt die Einzelheiten.
 * - `POST   /api/recording` `{session}` — anfangen; läuft schon eine in der
 *   Kampagne, kommt sie zurück (nach einem Neuladen geht es dort weiter).
 * - `PUT    /api/recording/:id` `{state}` — pausieren, weiter, beenden.
 * - `PUT    /api/recording/:id/chunks/:seg/:seq` (Körper `audio/*`, Kopf
 *   `x-recording-ms`: Zeit des Abschnitts bis hier) — ein Stück.
 * - `GET    /api/recordings?session=` — die Aufnahmen einer Sitzung.
 * - `GET    /api/recording/:id/segments/:seg` — ein Abschnitt als WebM.
 * - `DELETE /api/recording/:id` — weg, samt Dateien.
 *
 * **Nur die Leitung** (`gm`, `co-gm` der Kampagne, die Verwaltung) liest und
 * schreibt; Spielende bekommen nie eine Datei. Die Aufnahme ist kein
 * Artikel: sie steht in keiner Liste, keiner Ausfuhr und keiner Übernahme,
 * und sie liegt in einem eigenen Verzeichnis neben den Bildern
 * (`RECORDING_DIR`, Vorgabe `<ASSET_DIR>/recordings`), je Aufnahme ein
 * Ordner mit `manifest.json` und `seg-<n>.webm`.
 */

import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { appendFile, mkdir, readFile, readdir, rename, rm, stat, statfs, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  chunkDecision,
  entityName,
  primaryInterface,
  stateChangeAllowed,
  tableRole,
  type Entity,
  type Recording,
  type RecordingState,
} from '@nw/model';
import type { User } from './auth.js';
import type { ChangeFeed } from './live.js';
import type { Repository } from './repo.js';
import { kontoKampagne } from './kampagne.js';

/** So gross darf ein Stück sein: 10 s Opus sind ~80 KB, auch eine Minute bei hoher Rate bleibt weit darunter. */
export const CHUNK_MAX_BYTES = 16 * 1024 * 1024;
/** Unter so viel freiem Platz fängt keine Aufnahme an (4 h Opus ≈ 100–200 MB). */
export const MIN_FREE_BYTES = 400 * 1024 * 1024;

const ID = /^rec_[a-z0-9-]{8,64}$/;

/** Die Ablage der Aufnahmen: je Aufnahme ein Ordner. */
export class AufnahmeAblage {
  /* Je Aufnahme eine Kette: zwei Stücke derselben Aufnahme schreiben nie
     gleichzeitig, sonst hinge das spätere vor dem früheren. */
  private readonly ketten = new Map<string, Promise<unknown>>();

  constructor(readonly dir: string) {}

  private ordner(id: string): string {
    if (!ID.test(id)) throw new Error(`Keine gültige Aufnahme-Id: ${id}`);
    return join(this.dir, id);
  }

  datei(id: string, seg: number): string {
    return join(this.ordner(id), `seg-${seg}.webm`);
  }

  /** Nacheinander je Aufnahme. */
  der<T>(id: string, fn: () => Promise<T>): Promise<T> {
    const vorher = this.ketten.get(id) ?? Promise.resolve();
    const jetzt = vorher.then(fn, fn);
    const ende = jetzt.catch(() => undefined);
    this.ketten.set(id, ende);
    void ende.then(() => {
      if (this.ketten.get(id) === ende) this.ketten.delete(id);
    });
    return jetzt;
  }

  async lies(id: string): Promise<Recording | null> {
    if (!ID.test(id)) return null;
    try {
      return JSON.parse(await readFile(join(this.ordner(id), 'manifest.json'), 'utf8')) as Recording;
    } catch {
      return null;
    }
  }

  async schreib(rec: Recording): Promise<void> {
    const o = this.ordner(rec.id);
    await mkdir(o, { recursive: true });
    /* Erst ganz, dann umbenennen: ein halbes Manifest wäre eine verlorene Aufnahme. */
    const tmp = join(o, `manifest.${randomUUID()}.tmp`);
    await writeFile(tmp, JSON.stringify(rec, null, 1));
    await rename(tmp, join(o, 'manifest.json'));
  }

  async anhaengen(id: string, seg: number, daten: Buffer): Promise<void> {
    await mkdir(this.ordner(id), { recursive: true });
    await appendFile(this.datei(id, seg), daten);
  }

  async alle(): Promise<Recording[]> {
    let namen: string[];
    try {
      namen = await readdir(this.dir);
    } catch {
      return [];
    }
    const raus: Recording[] = [];
    for (const n of namen) {
      const r = ID.test(n) ? await this.lies(n) : null;
      if (r) raus.push(r);
    }
    return raus.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }

  async loesche(id: string): Promise<void> {
    await rm(this.ordner(id), { recursive: true, force: true });
  }

  async frei(): Promise<number | null> {
    try {
      await mkdir(this.dir, { recursive: true });
      const fs = await statfs(this.dir);
      return fs.bavail * fs.bsize;
    } catch {
      return null;
    }
  }

  async groesse(id: string, seg: number): Promise<number | null> {
    try {
      return (await stat(this.datei(id, seg))).size;
    } catch {
      return null;
    }
  }
}

export interface AufnahmeDeps {
  repo: Repository;
  feed: ChangeFeed;
  ablage: AufnahmeAblage;
  viewerOf: (request: FastifyRequest) => Promise<User | null>;
  /** Freier Platz; ungesetzt fragt die Ablage den Datenträger (Tests setzen ihn). */
  frei?: () => Promise<number | null>;
}

/** Leitet dieses Konto den Tisch dieser Kampagne? Die Verwaltung immer. */
function leitet(user: User, kampagne: string | null): boolean {
  if (user.isAdmin) return true;
  const rolle = kampagne ? tableRole({ roles: user.roles ?? {} }, kampagne) : null;
  return rolle === 'gm' || rolle === 'co-gm';
}

/** Sitzt dieses Konto mit irgendeiner Rolle an diesem Tisch? */
function amTisch(user: User, kampagne: string | null): boolean {
  if (user.isAdmin) return true;
  return !!kampagne && !!tableRole({ roles: user.roles ?? {} }, kampagne);
}

/** Die Kampagne einer Sitzung: ihr `partOf`-Ziel, wenn es eine Kampagne ist. */
function kampagneDer(sitzung: Entity, alle: ReadonlyMap<string, Entity>): string | null {
  for (const r of sitzung.relations ?? []) {
    if (r.type !== 'partOf') continue;
    const z = alle.get(r.to);
    if (z && primaryInterface(z) === 'Campaign') return z.id;
  }
  return null;
}

/** Was Spielende erfahren: dass aufgenommen wird, und seit wann. */
export function oeffentlich(rec: Recording): Pick<Recording, 'id' | 'state' | 'startedAt' | 'sessionName'> {
  return { id: rec.id, state: rec.state, startedAt: rec.startedAt, sessionName: rec.sessionName };
}

export function registerAufnahme(app: FastifyInstance, deps: AufnahmeDeps): void {
  const { repo, feed, ablage, viewerOf } = deps;
  const frei = deps.frei ?? (() => ablage.frei());

  /* Ton kommt roh: ein Körper `audio/webm` ist ein Buffer, bis zur Grenze. */
  app.addContentTypeParser(/^audio\//, { parseAs: 'buffer', bodyLimit: CHUNK_MAX_BYTES }, (_req, body, done) => done(null, body));

  async function kampagneDesKontos(): Promise<string | null> {
    const alle = await repo.entityMap();
    return kontoKampagne(alle, (await repo.getRegistry()).settings ?? null)?.id ?? null;
  }

  async function laufende(kampagne: string | null): Promise<Recording | null> {
    return (await ablage.alle()).find((r) => r.campaign === kampagne && r.state !== 'ended') ?? null;
  }

  function melde(rec: Recording): void {
    feed.publish({ kind: 'recording', id: rec.campaign ?? '', state: rec.state, recording: rec.id });
  }

  /** Die Aufnahme, wenn dieses Konto sie leitet — sonst die Antwort. */
  async function eigene(request: FastifyRequest, id: string): Promise<{ user: User; rec: Recording } | { code: number; error: string }> {
    const user = await viewerOf(request);
    if (!user) return { code: 401, error: 'Not signed in.' };
    const rec = await ablage.lies(id);
    if (!rec || !leitet(user, rec.campaign)) return { code: 404, error: 'No such recording. Reload Play to see the current one.' };
    return { user, rec };
  }

  app.get('/api/recording', async (request, reply) => {
    const user = await viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Not signed in.' });
    const kampagne = await kampagneDesKontos();
    const leads = leitet(user, kampagne);
    if (!amTisch(user, kampagne)) return { active: null, leads: false };
    const rec = await laufende(kampagne);
    if (!leads) return { active: rec ? oeffentlich(rec) : null, leads: false };
    return { active: rec, leads: true, free: await frei(), campaign: kampagne };
  });

  app.post<{ Body: { session?: unknown } | null }>('/api/recording', async (request, reply) => {
    const user = await viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Not signed in.' });
    const sid = typeof request.body?.session === 'string' ? request.body.session : '';
    const alle = await repo.entityMap();
    const sitzung = sid ? alle.get(sid) : undefined;
    if (!sitzung || primaryInterface(sitzung) !== 'Session') {
      return reply.code(400).send({ error: 'Choose the session to record in Play first.' });
    }
    const kampagne = kampagneDer(sitzung, alle) ?? (await kampagneDesKontos());
    if (!leitet(user, kampagne)) return reply.code(403).send({ error: 'Only the GM of this campaign can record the session.' });
    const schon = await laufende(kampagne);
    if (schon) return schon;
    const platz = await frei();
    if (platz !== null && platz < MIN_FREE_BYTES) {
      return reply.code(507).send({
        error: `Only ${Math.round(platz / 1024 / 1024)} MB free on the server — a 4-hour recording needs about 200 MB. Delete old recordings or record locally.`,
      });
    }
    const jetzt = new Date().toISOString();
    const rec: Recording = {
      id: `rec_${randomUUID()}`,
      campaign: kampagne,
      session: sitzung.id,
      sessionName: entityName(sitzung),
      state: 'recording',
      startedAt: jetzt,
      startedBy: user.id,
      endedAt: null,
      updatedAt: jetzt,
      segments: [],
    };
    await ablage.schreib(rec);
    await repo.appendEvent('recording', sitzung.id, { recording: rec.id, state: 'recording', by: user.id });
    melde(rec);
    return reply.code(201).send(rec);
  });

  app.put<{ Params: { id: string }; Body: { state?: unknown } | null }>('/api/recording/:id', async (request, reply) => {
    const ziel = request.body?.state;
    if (ziel !== 'recording' && ziel !== 'paused' && ziel !== 'ended') {
      return reply.code(400).send({ error: 'State must be recording, paused or ended.' });
    }
    const e = await eigene(request, request.params.id);
    if ('code' in e) return reply.code(e.code).send({ error: e.error });
    return ablage.der(e.rec.id, async () => {
      const rec = (await ablage.lies(e.rec.id))!;
      if (rec.state === ziel) return rec;
      if (!stateChangeAllowed(rec.state, ziel as RecordingState)) {
        return reply.code(409).send({ error: 'This recording has ended. Start a new one.' });
      }
      const jetzt = new Date().toISOString();
      const neu: Recording = { ...rec, state: ziel as RecordingState, updatedAt: jetzt, ...(ziel === 'ended' ? { endedAt: jetzt } : {}) };
      await ablage.schreib(neu);
      await repo.appendEvent('recording', rec.session, { recording: rec.id, state: ziel, by: e.user.id });
      melde(neu);
      return neu;
    });
  });

  app.put<{ Params: { id: string; seg: string; seq: string } }>('/api/recording/:id/chunks/:seg/:seq', async (request, reply) => {
    const e = await eigene(request, request.params.id);
    if ('code' in e) return reply.code(e.code).send({ error: e.error });
    const daten = request.body;
    if (!Buffer.isBuffer(daten) || daten.length === 0) {
      return reply.code(415).send({ error: 'Send the audio as the request body (Content-Type audio/webm).' });
    }
    const seg = Number(request.params.seg);
    const seq = Number(request.params.seq);
    const ms = Number(request.headers['x-recording-ms']);
    const mime = String(request.headers['content-type'] ?? 'audio/webm').split(';')[0]!.trim();
    return ablage.der(e.rec.id, async () => {
      const rec = (await ablage.lies(e.rec.id))!;
      const d = chunkDecision(rec, seg, seq);
      if (d.kind === 'duplicate') return { ok: true, duplicate: true, next: rec.segments.find((s) => s.n === seg)!.chunks };
      if (d.kind === 'gap') return reply.code(409).send({ error: `Chunk ${seq} came before chunk ${d.expected}.`, expected: d.expected });
      if (d.kind === 'no-segment') return reply.code(409).send({ error: `Segment ${seg} does not exist; the next one is ${d.next}.`, nextSegment: d.next });
      if (d.kind === 'ended') return reply.code(409).send({ error: 'This recording has ended. Start a new one.' });
      await ablage.anhaengen(rec.id, seg, daten);
      const jetzt = new Date().toISOString();
      const alt = rec.segments.find((s) => s.n === seg);
      const abschnitt = alt
        ? { ...alt, chunks: alt.chunks + 1, bytes: alt.bytes + daten.length, ms: Number.isFinite(ms) && ms > alt.ms ? ms : alt.ms }
        : { n: seg, chunks: 1, bytes: daten.length, ms: Number.isFinite(ms) && ms > 0 ? ms : 0, mime, startedAt: jetzt };
      const neu: Recording = { ...rec, updatedAt: jetzt, segments: [...rec.segments.filter((s) => s.n !== seg), abschnitt].sort((a, b) => a.n - b.n) };
      await ablage.schreib(neu);
      return { ok: true, next: abschnitt.chunks };
    });
  });

  app.get<{ Querystring: { session?: string } }>('/api/recordings', async (request, reply) => {
    const user = await viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Not signed in.' });
    const s = request.query.session;
    const liste = (await ablage.alle()).filter((r) => leitet(user, r.campaign) && (!s || r.session === s));
    return { recordings: liste };
  });

  app.get<{ Params: { id: string; seg: string } }>('/api/recording/:id/segments/:seg', async (request, reply) => {
    const e = await eigene(request, request.params.id);
    if ('code' in e) return reply.code(e.code).send({ error: e.error });
    const seg = Number(request.params.seg);
    const abschnitt = e.rec.segments.find((s) => s.n === seg);
    const bytes = abschnitt ? await ablage.groesse(e.rec.id, seg) : null;
    if (!abschnitt || bytes === null) return reply.code(404).send({ error: 'No such segment.' });
    const datum = e.rec.startedAt.slice(0, 10);
    return reply
      .header('Content-Type', abschnitt.mime || 'audio/webm')
      .header('Content-Length', String(bytes))
      .header('Cache-Control', 'private, no-store')
      .header('Content-Disposition', `attachment; filename="recording-${datum}-${e.rec.id.slice(4, 12)}-${seg}.webm"`)
      .send(createReadStream(ablage.datei(e.rec.id, seg)));
  });

  app.delete<{ Params: { id: string } }>('/api/recording/:id', async (request, reply) => {
    const e = await eigene(request, request.params.id);
    if ('code' in e) return reply.code(e.code).send({ error: e.error });
    await ablage.der(e.rec.id, () => ablage.loesche(e.rec.id));
    await repo.appendEvent('recording', e.rec.session, { recording: e.rec.id, state: 'deleted', by: e.user.id });
    if (e.rec.state !== 'ended') melde({ ...e.rec, state: 'ended' });
    return { ok: true };
  });
}
