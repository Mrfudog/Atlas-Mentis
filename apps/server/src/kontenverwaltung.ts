/**
 * **Verwaltung › Konten und Installation** (REQ-229): die Verwaltung der
 * Installation (`is_admin`) vergibt die Verwaltung, sperrt und entsperrt
 * Konten und sieht, auf welchem Stand die Installation läuft — ohne
 * Kommandozeile auf dem Server.
 *
 * Drei Schutzregeln, am Server und nicht in der Maske:
 *
 *  - **Nur die Verwaltung.** Jede Route fragt `isAdmin` selbst; die Wache in
 *    `app.ts` lässt Schreibwege der Verwaltung ohnehin durch, einem anderen
 *    Konto antwortet die Route mit 403.
 *  - **Das eigene Konto entzieht sich nichts.** Wer sich selbst die
 *    Verwaltung nimmt oder sich sperrt, steht danach vor der Tür und kann
 *    es nicht zurücknehmen.
 *  - **Die letzte Verwaltung bleibt.** Ohne ein ungesperrtes Konto mit
 *    `is_admin` setzt nur noch die Kommandozeile Rechte — genau das, was
 *    diese Seite ablösen soll.
 *
 * Jede Änderung steht im Protokoll (`event_log`, `account.admin` und
 * `account.disabled`: wer, wann, was). Passwörter zeigt und setzt die
 * Seite nicht; dafür bleibt `user passwd` auf dem Server.
 */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { CAMPAIGN_TYPE, currentCampaign, entityName, isLayer, isGroupLayer, type Entity } from '@nw/model';
import type { Repository } from './repo.js';
import type { User } from './auth.js';
import type { AtlasEnv } from './config.js';

interface Deps {
  repo: Repository;
  viewerOf(request: FastifyRequest): Promise<User | null>;
  env: AtlasEnv | null;
  staticRoot?: string | undefined;
}

/** Was eine Kontozeile der Verwaltung zeigt. Kein Hash, kein Passwort. */
export interface KontoZeile {
  id: string;
  name: string;
  isAdmin: boolean;
  disabled: boolean;
  self: boolean;
  /** Zuletzt gesehen (ISO) — aus den offenen Sitzungen; `null`: keine bekannt. */
  lastSeen: string | null;
  createdAt: string | null;
  roles: { campaign: string; name: string; role: string }[];
}

/**
 * **Darf diese Änderung sein?** Rein und ohne Repository, damit die Regeln
 * für sich prüfbar sind. Gibt den Grund zurück, oder `null`.
 */
export function kontoAenderungVerboten(
  wer: { id: string },
  ziel: { id: string; isAdmin: boolean; disabledAt?: string | undefined },
  aenderung: { isAdmin?: boolean | undefined; disabled?: boolean | undefined },
  alle: readonly { id: string; isAdmin: boolean; disabledAt?: string | undefined }[],
): string | null {
  const selbst = wer.id === ziel.id;
  if (selbst && aenderung.isAdmin === false) return 'You cannot remove your own admin right — ask another admin.';
  if (selbst && aenderung.disabled === true) return 'You cannot disable your own account — ask another admin.';
  const bleibtAdmin = (aenderung.isAdmin ?? ziel.isAdmin) && !(aenderung.disabled ?? !!ziel.disabledAt);
  const warAdmin = ziel.isAdmin && !ziel.disabledAt;
  if (warAdmin && !bleibtAdmin) {
    const andere = alle.filter((u) => u.id !== ziel.id && u.isAdmin && !u.disabledAt).length;
    if (andere === 0) return 'This is the last active admin — make another account admin first.';
  }
  return null;
}

export function registerKontenverwaltung(app: FastifyInstance, { repo, viewerOf, env, staticRoot }: Deps): void {
  const nein = (reply: FastifyReply, code: number, error: string) => reply.code(code).send({ error });

  /** Nur die Verwaltung; sonst ist die Antwort schon geschickt. */
  async function verwaltung(request: FastifyRequest, reply: FastifyReply): Promise<User | null> {
    const user = await viewerOf(request);
    if (!user) {
      void nein(reply, 401, 'Not signed in.');
      return null;
    }
    if (!user.isAdmin) {
      void nein(reply, 403, 'Only an admin of this installation manages accounts.');
      return null;
    }
    return user;
  }

  /* Welche Oberfläche ausgeliefert wird — derselbe Hash wie `X-Atlas-Build` (T-086). */
  let bau: string | null = null;
  if (staticRoot) {
    try {
      bau = createHash('sha256').update(readFileSync(join(staticRoot, 'index.html'))).digest('hex').slice(0, 12);
    } catch {
      bau = null;
    }
  }

  const kampagnen = async (): Promise<Map<string, Entity>> =>
    new Map([...(await repo.entityMap()).values()].filter((e) => (e.interfaces ?? [])[0] === CAMPAIGN_TYPE).map((e) => [e.id, e]));

  async function zeilen(wer: User): Promise<KontoZeile[]> {
    const da = await kampagnen();
    const gesehen = (await repo.lastSeen?.()) ?? new Map<string, string>();
    return (await repo.listUsers())
      .map((u) => ({
        id: u.id,
        name: u.name,
        isAdmin: u.isAdmin,
        disabled: !!u.disabledAt,
        self: u.id === wer.id,
        lastSeen: gesehen.get(u.id) ?? null,
        createdAt: u.createdAt ?? null,
        roles: Object.entries(u.roles ?? {}).map(([id, role]) => ({
          campaign: id,
          name: da.has(id) ? entityName(da.get(id)) : id,
          role,
        })),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }

  app.get('/api/admin/accounts', async (request, reply) => {
    const user = await verwaltung(request, reply);
    if (!user) return reply;
    return { accounts: await zeilen(user) };
  });

  /**
   * **Verwaltung vergeben oder nehmen, sperren oder entsperren** (REQ-229).
   * Gesperrt verliert das Konto sofort alle Sitzungen — eine Sperre, die
   * erst nach einer Woche greift, ist keine.
   */
  app.patch<{ Params: { id: string }; Body: { isAdmin?: unknown; disabled?: unknown } | null }>(
    '/api/admin/accounts/:id',
    async (request, reply) => {
      const user = await verwaltung(request, reply);
      if (!user) return reply;
      const b = request.body ?? {};
      if (b.isAdmin !== undefined && typeof b.isAdmin !== 'boolean') return nein(reply, 400, '`isAdmin` is true or false.');
      if (b.disabled !== undefined && typeof b.disabled !== 'boolean') return nein(reply, 400, '`disabled` is true or false.');
      const isAdmin = b.isAdmin as boolean | undefined;
      const disabled = b.disabled as boolean | undefined;
      if (isAdmin === undefined && disabled === undefined) return nein(reply, 400, 'Say what changes: `isAdmin` or `disabled`.');
      const ziel = await repo.getUser(request.params.id);
      if (!ziel) return nein(reply, 404, 'No such account — reload the list.');
      const grund = kontoAenderungVerboten(user, ziel, { isAdmin, disabled }, await repo.listUsers());
      if (grund) return nein(reply, 409, grund);

      const neu = { ...ziel };
      if (isAdmin !== undefined && isAdmin !== ziel.isAdmin) {
        neu.isAdmin = isAdmin;
        await repo.appendEvent('account.admin', ziel.id, { isAdmin, by: user.id, byName: user.name, name: ziel.name });
      }
      if (disabled !== undefined && disabled !== !!ziel.disabledAt) {
        neu.disabledAt = disabled ? new Date().toISOString() : undefined;
        await repo.appendEvent('account.disabled', ziel.id, { disabled, by: user.id, byName: user.name, name: ziel.name });
      }
      await repo.putUser(neu);
      if (disabled) await repo.dropSessionsOf(ziel.id);
      return (await zeilen(user)).find((z) => z.id === ziel.id);
    },
  );

  /** Das Protokoll dieser Seite: die letzten Änderungen an Konten. */
  app.get('/api/admin/accounts/log', async (request, reply) => {
    const user = await verwaltung(request, reply);
    if (!user) return reply;
    const je = await Promise.all(['account.admin', 'account.disabled'].map((name) => repo.listEvents({ name, limit: 50 })));
    return {
      events: je
        .flat()
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, 50)
        .map((e) => ({ id: e.id, name: e.name, subject: e.subject ?? null, at: e.at, payload: e.payload })),
    };
  });

  /**
   * **Die Installation auf einen Blick**: Umgebung, ausgelieferte
   * Oberfläche, Migrationsstand, laufende Kampagne und die Ebenen mit
   * ihren Besitzern. Gesetzt wird hier nichts Neues — die laufende
   * Kampagne setzt `PUT /api/campaigns/current`, Besitzer
   * `POST /api/layers/:layer/editors`.
   */
  app.get('/api/admin/site', async (request, reply) => {
    const user = await verwaltung(request, reply);
    if (!user) return reply;
    const alle = await repo.entityMap();
    const da = await kampagnen();
    const laufend = currentCampaign(alle, (await repo.getRegistry()).settings ?? null);
    const konten = await repo.listUsers();
    const namen = new Map(konten.map((u) => [u.id, u.name]));
    const besitzer = new Map<string, { id: string; name: string }[]>();
    for (const g of await repo.layerGrants()) {
      if (!g.owner) continue;
      const l = besitzer.get(g.layerId) ?? [];
      l.push({ id: g.userId, name: namen.get(g.userId) ?? g.userId });
      besitzer.set(g.layerId, l);
    }
    const ebenen = [...alle.values()]
      .filter((e) => isLayer(e) && !isGroupLayer(e))
      .map((e) => ({ id: e.id, name: entityName(e), owners: besitzer.get(e.id) ?? [] }))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
    return {
      env,
      build: bau,
      migrations: (await repo.migrationState?.()) ?? null,
      accounts: { total: konten.length, admins: konten.filter((u) => u.isAdmin && !u.disabledAt).length, disabled: konten.filter((u) => u.disabledAt).length },
      articles: alle.size,
      currentCampaign: laufend ? { id: laufend.id, name: entityName(laufend) } : null,
      campaigns: [...da.values()].map((c) => ({ id: c.id, name: entityName(c) })).sort((a, b) => a.name.localeCompare(b.name, 'de')),
      layers: ebenen,
    };
  });
}
