/**
 * **Die Übernahme in der Seite einrichten** (REQ-417, Auftrag der
 * Verwaltung 03.12.2026): Gegenstelle (Adresse und API-Token) und „nimmt
 * Übernahmen an" setzt die Verwaltung unter Admin › Transfer, ohne `.env`
 * und ohne Neustart.
 *
 * **Das Token steht nie im Klartext** — nicht in der Datenbank, nicht in
 * einer Antwort, nicht im Protokoll. Gespeichert wird es mit AES-256-GCM;
 * der Schlüssel kommt aus einem Geheimnis des Servers (`ATLAS_SECRET`,
 * sonst das Passwort in `DATABASE_URL`) und steht damit nie in derselben
 * Datenbank wie das, was er schützt. Eine Sicherung der Datenbank allein
 * gibt das Token nicht her. Zurück kommt nur „gesetzt, endet auf …abcd".
 *
 * **`.env` gilt weiter, wo die Seite nichts sagt:** steht in der Datenbank
 * eine Gegenstelle bzw. ein Schalter, gilt er; sonst `ATLAS_PEER_URL` /
 * `ATLAS_PEER_TOKEN` / `ATLAS_TRANSFER_ACCEPT` wie bisher. Die Seite zeigt,
 * woher der geltende Wert kommt.
 *
 * Jede Änderung steht im Protokoll (`transfer.config`: wer, wann, was —
 * ohne Token).
 */

import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Repository } from './repo.js';
import type { AtlasEnv } from './config.js';
import type { User } from './auth.js';
import { gegenstelleAus, type Gegenstelle } from './uebernahme.js';

export const PEER_SETTING = 'transfer.peer';
export const ACCEPT_SETTING = 'transfer.accept';

/** Wie das Token in der Datenbank steht. */
interface Verschluesselt {
  v: 1;
  iv: string;
  tag: string;
  data: string;
}

interface PeerZeile {
  url: string;
  token: Verschluesselt;
  /** Die letzten vier Zeichen — das Einzige, was vom Token gezeigt wird. */
  last4: string;
  by: string | null;
}

/** Der Schlüssel aus dem Geheimnis des Servers; ohne Geheimnis keiner. */
export function schluesselAus(geheimnis: string | null | undefined): Buffer | null {
  const g = geheimnis?.trim();
  if (!g) return null;
  return scryptSync(g, 'atlas-mentis/install-setting/v1', 32);
}

/** Woher das Geheimnis kommt, steht in `config.ts` (`geheimnisAus`). */

export function verschluesseln(schluessel: Buffer, klar: string): Verschluesselt {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', schluessel, iv);
  const data = Buffer.concat([c.update(klar, 'utf8'), c.final()]);
  return { v: 1, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') };
}

/** `null`, wenn der Schlüssel nicht passt (anderes Geheimnis) oder die Zeile kaputt ist. */
export function entschluesseln(schluessel: Buffer, v: Verschluesselt): string | null {
  try {
    const d = createDecipheriv('aes-256-gcm', schluessel, Buffer.from(v.iv, 'base64'));
    d.setAuthTag(Buffer.from(v.tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(v.data, 'base64')), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}

/** Eine Adresse der Gegenstelle: http(s), ohne Zugangsdaten, ohne Abfrage. */
export function peerUrlFehler(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return 'This is not an address — write it like https://atlas.example.org.';
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return 'The address starts with https:// (or http:// for a local test).';
  if (u.username || u.password) return 'Leave the user name and password out of the address — the token goes in its own field.';
  if (u.search || u.hash) return 'Leave ?… and #… out of the address — just the start page of the other installation.';
  return null;
}

const endung = (t: string) => t.slice(-4);

export interface UebernahmeEinstellung {
  /** Die geltende Gegenstelle: aus der Seite, sonst aus `.env`. */
  peer(): Promise<Gegenstelle | null>;
  /** Nimmt diese Installation Übernahmen an? Aus der Seite, sonst aus `.env`. */
  accept(): Promise<boolean>;
}

interface Optionen {
  repo: Repository;
  env: AtlasEnv | null;
  /** Aus `.env` (bzw. in Tests gesetzt) — gilt, wo die Seite nichts sagt. */
  envPeer: Gegenstelle | null;
  envAccept: boolean;
  schluessel: Buffer | null;
  holen: typeof fetch;
  /** Nur die Verwaltung der Installation (`is_admin`), nie in einer Sicht. */
  verwaltung: (request: FastifyRequest) => Promise<{ user: User } | string>;
}

export function uebernahmeEinstellung(app: FastifyInstance, o: Optionen): UebernahmeEinstellung {
  const { repo } = o;

  async function peerZeile(): Promise<{ zeile: PeerZeile; updatedAt: string } | null> {
    const s = await repo.installSetting(PEER_SETTING);
    const z = s?.value as PeerZeile | undefined;
    return z && typeof z.url === 'string' && z.token ? { zeile: z, updatedAt: s!.updatedAt } : null;
  }

  async function peer(): Promise<Gegenstelle | null> {
    const p = await peerZeile();
    if (!p) return o.envPeer;
    if (!o.schluessel) return null;
    const token = entschluesseln(o.schluessel, p.zeile.token);
    return token ? gegenstelleAus(p.zeile.url, token, o.holen) : null;
  }

  async function accept(): Promise<boolean> {
    const s = await repo.installSetting(ACCEPT_SETTING);
    const v = (s?.value as { on?: unknown } | undefined)?.on;
    return typeof v === 'boolean' ? v : o.envAccept;
  }

  async function namenVon(id: string | null): Promise<string | null> {
    if (!id) return null;
    return (await repo.getUser(id))?.name ?? id;
  }

  /** Was die Seite zeigt. Kein Token, nur seine Endung. */
  async function stand() {
    const p = await peerZeile();
    const a = await repo.installSetting(ACCEPT_SETTING);
    const aOn = (a?.value as { on?: unknown; by?: string } | undefined) ?? undefined;
    let peerStand: Record<string, unknown> | null = null;
    if (p) {
      const lesbar = o.schluessel ? entschluesseln(o.schluessel, p.zeile.token) !== null : false;
      peerStand = {
        url: p.zeile.url,
        source: 'page',
        tokenSet: true,
        tokenEnds: p.zeile.last4,
        readable: lesbar,
        updatedAt: p.updatedAt,
        by: await namenVon(p.zeile.by),
      };
    } else if (o.envPeer) {
      peerStand = { url: o.envPeer.url, source: 'env', tokenSet: true, tokenEnds: null, readable: true, updatedAt: null, by: null };
    }
    return {
      env: o.env,
      canTrigger: o.env !== 'prod',
      keyAvailable: Boolean(o.schluessel),
      peer: peerStand,
      accept: {
        on: typeof aOn?.on === 'boolean' ? aOn.on : o.envAccept,
        source: typeof aOn?.on === 'boolean' ? 'page' : o.envAccept ? 'env' : 'default',
        updatedAt: a?.updatedAt ?? null,
        by: await namenVon(typeof aOn?.by === 'string' ? aOn.by : null),
      },
    };
  }

  async function wer(request: FastifyRequest): Promise<User | { code: number; error: string }> {
    const w = await o.verwaltung(request);
    if (typeof w === 'string') return { code: 403, error: w };
    return w.user;
  }
  const fehler = (x: User | { code: number; error: string }): x is { code: number; error: string } => 'code' in x && 'error' in x;

  app.get('/api/admin/transfer', async (request, reply) => {
    const w = await wer(request);
    if (fehler(w)) return reply.code(w.code).send({ error: w.error });
    return stand();
  });

  /**
   * Gegenstelle setzen. Ohne `token` bleibt das gespeicherte (nur die
   * Adresse ändert sich); ein neues ersetzt es.
   */
  app.put<{ Body: { url?: unknown; token?: unknown } | null }>('/api/admin/transfer/peer', async (request, reply) => {
    const w = await wer(request);
    if (fehler(w)) return reply.code(w.code).send({ error: w.error });
    if (o.env === 'prod') return reply.code(409).send({ error: 'This is prod — transfers are started on dev. Set the other installation there.' });
    if (!o.schluessel) {
      return reply.code(409).send({ error: 'The server has no secret to encrypt the token with. Set ATLAS_SECRET (or a password in DATABASE_URL) on the server, then try again.' });
    }
    const b = request.body ?? {};
    const url = typeof b.url === 'string' ? b.url.trim().replace(/\/+$/, '') : '';
    if (!url) return reply.code(400).send({ error: 'Enter the address of the other installation, e.g. https://atlas.example.org.' });
    const urlFehler = peerUrlFehler(url);
    if (urlFehler) return reply.code(400).send({ error: urlFehler });
    if (b.token !== undefined && typeof b.token !== 'string') return reply.code(400).send({ error: 'The token is text.' });
    const neuesToken = typeof b.token === 'string' ? b.token.trim() : '';
    const vorher = await peerZeile();
    let token: Verschluesselt;
    let last4: string;
    if (neuesToken) {
      if (/\s/.test(neuesToken)) return reply.code(400).send({ error: 'The token has no spaces — copy it again from Account › API tokens on the other installation.' });
      token = verschluesseln(o.schluessel, neuesToken);
      last4 = endung(neuesToken);
    } else if (vorher && entschluesseln(o.schluessel, vorher.zeile.token) !== null) {
      token = vorher.zeile.token;
      last4 = vorher.zeile.last4;
    } else {
      return reply.code(400).send({ error: 'Enter the API token from the other installation (Account › API tokens, scope write).' });
    }
    await repo.putInstallSetting(PEER_SETTING, { url, token, last4, by: w.id } satisfies PeerZeile);
    await repo.appendEvent('transfer.config', PEER_SETTING, {
      what: 'peer',
      url,
      previousUrl: vorher?.zeile.url ?? null,
      tokenChanged: Boolean(neuesToken),
      by: w.id,
      byName: w.name,
    });
    return stand();
  });

  app.delete('/api/admin/transfer/peer', async (request, reply) => {
    const w = await wer(request);
    if (fehler(w)) return reply.code(w.code).send({ error: w.error });
    const vorher = await peerZeile();
    if (vorher) {
      await repo.putInstallSetting(PEER_SETTING, null);
      await repo.appendEvent('transfer.config', PEER_SETTING, { what: 'peer.removed', url: vorher.zeile.url, by: w.id, byName: w.name });
    }
    return stand();
  });

  /**
   * **Verbindung prüfen**: fragt die Gegenstelle `GET /api/transfer/peer`
   * — mit dem gespeicherten Token, oder mit Adresse und Token aus dem
   * Formular, bevor gespeichert wird. Die Antwort sagt, was zu tun ist.
   */
  app.post<{ Body: { url?: unknown; token?: unknown } | null }>('/api/admin/transfer/peer/check', async (request, reply) => {
    const w = await wer(request);
    if (fehler(w)) return reply.code(w.code).send({ error: w.error });
    const b = request.body ?? {};
    const url = typeof b.url === 'string' ? b.url.trim().replace(/\/+$/, '') : '';
    const token = typeof b.token === 'string' ? b.token.trim() : '';
    let gs: Gegenstelle | null;
    if (url || token) {
      if (url && peerUrlFehler(url)) return reply.code(400).send({ ok: false, error: peerUrlFehler(url) });
      /* Nur die Adresse geändert: mit dem gespeicherten Token prüfen. */
      let t = token;
      if (!t) {
        const p = await peerZeile();
        t = p && o.schluessel ? (entschluesseln(o.schluessel, p.zeile.token) ?? '') : '';
      }
      const u = url || (await peerZeile())?.zeile.url || '';
      gs = gegenstelleAus(u, t, o.holen);
      if (!gs) return reply.code(400).send({ ok: false, error: 'Enter both the address and the token of the other installation.' });
    } else {
      gs = await peer();
      if (!gs) return reply.code(409).send({ ok: false, error: 'No other installation is set up yet — enter its address and token first.' });
    }
    let r: { status: number; body: { env?: string; accept?: boolean; articles?: number; error?: string } | null };
    try {
      r = await gs.json('GET', '/api/transfer/peer');
    } catch (error) {
      const grund = error instanceof Error ? error.message : String(error);
      return { ok: false, peer: gs.name, error: `${gs.name} does not answer (${grund}). Check the address and that the other installation is running.` };
    }
    if (r.status === 401) return { ok: false, peer: gs.name, status: 401, error: `${gs.name} does not accept this token. Create a new one there under Account › API tokens (scope write) and enter it here.` };
    if (r.status === 403) {
      return { ok: false, peer: gs.name, status: 403, error: `${gs.name} knows the token, but its account is not an admin there. Create the token with an admin account.` };
    }
    if (r.status !== 200 || !r.body || typeof r.body !== 'object') {
      return { ok: false, peer: gs.name, status: r.status, error: `${gs.name} answered ${r.status}. Is this the address of an Atlas Mentis installation?` };
    }
    return {
      ok: true,
      peer: gs.name,
      remote: { env: r.body.env ?? null, accept: Boolean(r.body.accept), articles: r.body.articles ?? null },
      hint: r.body.accept ? null : `${gs.name} does not accept transfers yet: switch on “Accept transfers” under Admin › Transfer there. Pulling works without it.`,
    };
  });

  app.put<{ Body: { on?: unknown } | null }>('/api/admin/transfer/accept', async (request, reply) => {
    const w = await wer(request);
    if (fehler(w)) return reply.code(w.code).send({ error: w.error });
    const on = request.body?.on;
    if (typeof on !== 'boolean') return reply.code(400).send({ error: '`on` is true or false.' });
    const vorher = await accept();
    await repo.putInstallSetting(ACCEPT_SETTING, { on, by: w.id });
    await repo.appendEvent('transfer.config', ACCEPT_SETTING, { what: 'accept', on, before: vorher, by: w.id, byName: w.name });
    return stand();
  });

  /** Das Protokoll des Abschnitts. */
  app.get('/api/admin/transfer/log', async (request, reply) => {
    const w = await wer(request);
    if (fehler(w)) return reply.code(w.code).send({ error: w.error });
    const ev = await repo.listEvents({ name: 'transfer.config', limit: 30 });
    return { events: ev.map((e) => ({ id: e.id, at: e.at, payload: e.payload })) };
  });

  return { peer, accept };
}
