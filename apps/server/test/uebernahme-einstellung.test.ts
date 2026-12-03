import { beforeEach, describe, expect, it } from 'vitest';
import { seedRegistry } from '@nw/registry';
import { buildApp } from '../src/app.js';
import { InMemoryRepository } from '../src/repo.js';
import { hashPassword } from '../src/auth.js';
import { geheimnisAus } from '../src/config.js';
import { entschluesseln, peerUrlFehler, schluesselAus, verschluesseln, ACCEPT_SETTING, PEER_SETTING } from '../src/uebernahme-einstellung.js';

/* Die Übernahme in der Seite einrichten (REQ-490): Gegenstelle und Token
   unter Admin › Transfer, das Token verschlüsselt, „Accept transfers" als
   Schalter — ohne `.env` und ohne Neustart. */

const PW = 'nebel-wacht-am-tor';
type App = ReturnType<typeof buildApp>;

async function anmelden(app: App, repo: InMemoryRepository, name: string, isAdmin = true) {
  await repo.putUser({ id: `u_${name}`, name, passwordHash: await hashPassword(PW), isAdmin, actorIds: [], roles: {} });
  const res = await app.inject({ method: 'POST', url: '/api/login', payload: { name, password: PW } });
  return { cookie: `nw_session=${res.cookies.find((c) => c.name === 'nw_session')?.value ?? ''}` };
}

/** Ein fetch in eine App statt ins Netz — mit Mitschrift der Anfragen. */
function fetchIn(apps: Record<string, App>, mitschrift: { url: string; auth: string }[] = []): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const headers = (init?.headers ?? {}) as Record<string, string>;
    mitschrift.push({ url: url.href, auth: headers['authorization'] ?? '' });
    const app = apps[url.host];
    if (!app) throw new Error(`getaddrinfo ENOTFOUND ${url.host}`);
    const r = await app.inject({
      method: (init?.method ?? 'GET') as 'GET' | 'POST',
      url: url.pathname + url.search,
      headers,
      ...(init?.body ? { payload: String(init.body) } : {}),
    });
    return new Response(r.statusCode === 204 ? null : r.rawPayload, { status: r.statusCode });
  }) as typeof fetch;
}

let prodRepo: InMemoryRepository;
let devRepo: InMemoryRepository;
let prod: App;
let dev: App;
let prodAdmin: Record<string, string>;
let admin: Record<string, string>;
let token: string;
let mitschrift: { url: string; auth: string }[];

beforeEach(async () => {
  prodRepo = new InMemoryRepository(seedRegistry, []);
  devRepo = new InMemoryRepository(seedRegistry, []);
  prod = buildApp({ repo: prodRepo, env: 'prod', transferSecret: 'prod-geheimnis' });
  prodAdmin = await anmelden(prod, prodRepo, 'basil');
  token = (await prod.inject({ method: 'POST', url: '/api/tokens', headers: prodAdmin, payload: { name: 'dev', scope: 'write' } })).json().token as string;
  mitschrift = [];
  dev = buildApp({ repo: devRepo, env: 'dev', transferSecret: 'dev-geheimnis', transferFetch: fetchIn({ 'prod.test': prod }, mitschrift) });
  admin = await anmelden(dev, devRepo, 'basil');
});

const setzen = (payload: object, headers = admin) => dev.inject({ method: 'PUT', url: '/api/admin/transfer/peer', headers, payload });

describe('Admin › Transfer (REQ-490)', () => {
  it('only an admin reads or changes it', async () => {
    const mira = await anmelden(dev, devRepo, 'mira', false);
    expect((await dev.inject({ method: 'GET', url: '/api/admin/transfer', headers: mira })).statusCode).toBe(403);
    expect((await setzen({ url: 'https://prod.test', token }, mira)).statusCode).toBe(403);
    expect((await dev.inject({ method: 'PUT', url: '/api/admin/transfer/accept', headers: mira, payload: { on: true } })).statusCode).toBe(403);
    expect((await dev.inject({ method: 'POST', url: '/api/admin/transfer/peer/check', headers: mira, payload: {} })).statusCode).toBe(403);
    expect((await dev.inject({ method: 'DELETE', url: '/api/admin/transfer/peer', headers: mira })).statusCode).toBe(403);
    expect([401, 403]).toContain((await dev.inject({ method: 'GET', url: '/api/admin/transfer' })).statusCode);
    expect(await devRepo.installSetting(PEER_SETTING)).toBeUndefined();
  });

  it('stores the token encrypted and never sends it back', async () => {
    const r = await setzen({ url: 'https://prod.test/', token });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.body).not.toContain(token);
    expect(r.json().peer).toMatchObject({ url: 'https://prod.test', source: 'page', tokenSet: true, tokenEnds: token.slice(-4), readable: true, by: 'basil' });
    const gespeichert = JSON.stringify(await devRepo.installSetting(PEER_SETTING));
    expect(gespeichert).not.toContain(token);
    const g = await dev.inject({ method: 'GET', url: '/api/admin/transfer', headers: admin });
    expect(g.body).not.toContain(token);
    const log = await dev.inject({ method: 'GET', url: '/api/admin/transfer/log', headers: admin });
    expect(log.body).not.toContain(token);
    expect(log.json().events[0].payload).toMatchObject({ what: 'peer', url: 'https://prod.test', tokenChanged: true, byName: 'basil' });
    const alle = JSON.stringify(await devRepo.listEvents({ limit: 1000 }));
    expect(alle).not.toContain(token);
  });

  it('works at once: the transfer page sees the peer without a restart', async () => {
    expect((await dev.inject({ method: 'POST', url: '/api/transfer/preview', headers: admin, payload: { direction: 'pull', select: { ids: ['x'] } } })).json().error).toMatch(/Admin › Transfer/);
    await setzen({ url: 'https://prod.test', token });
    const t = await dev.inject({ method: 'GET', url: '/api/transfer', headers: admin });
    expect(t.json().peer).toEqual({ name: 'prod.test', url: 'https://prod.test' });
    expect(t.json().peerState).toMatchObject({ env: 'prod', accept: false });
    /* Das Token ging nur als Kopf an die Gegenstelle. */
    expect(mitschrift.every((m) => m.auth === `Bearer ${token}` && !m.url.includes(token))).toBe(true);
  });

  it('checks the connection against the peer and says what to do', async () => {
    /* Vor dem Speichern, mit Formularwerten. */
    let c = await dev.inject({ method: 'POST', url: '/api/admin/transfer/peer/check', headers: admin, payload: { url: 'https://prod.test', token } });
    expect(c.json()).toMatchObject({ ok: true, peer: 'prod.test', remote: { env: 'prod', accept: false } });
    expect(c.json().hint).toMatch(/Accept transfers/);
    expect(c.body).not.toContain(token);
    /* Falsches Token. */
    c = await dev.inject({ method: 'POST', url: '/api/admin/transfer/peer/check', headers: admin, payload: { url: 'https://prod.test', token: 'atm_falsch' } });
    expect(c.json()).toMatchObject({ ok: false, status: 401 });
    expect(c.json().error).toMatch(/API tokens/);
    /* Niemand antwortet. */
    c = await dev.inject({ method: 'POST', url: '/api/admin/transfer/peer/check', headers: admin, payload: { url: 'https://nirgends.test', token } });
    expect(c.json()).toMatchObject({ ok: false });
    expect(c.json().error).toMatch(/does not answer/);
    /* Nichts gespeichert: 409 mit Satz. */
    c = await dev.inject({ method: 'POST', url: '/api/admin/transfer/peer/check', headers: admin, payload: {} });
    expect(c.statusCode).toBe(409);
    /* Gespeichert: ohne Formularwerte. */
    await setzen({ url: 'https://prod.test', token });
    c = await dev.inject({ method: 'POST', url: '/api/admin/transfer/peer/check', headers: admin, payload: {} });
    expect(c.json().ok).toBe(true);
  });

  it('a token of a non-admin account is refused with a reason', async () => {
    const lisa = await anmelden(prod, prodRepo, 'lisa', false);
    const t = (await prod.inject({ method: 'POST', url: '/api/tokens', headers: lisa, payload: { name: 'x', scope: 'write' } })).json().token as string;
    const c = await dev.inject({ method: 'POST', url: '/api/admin/transfer/peer/check', headers: admin, payload: { url: 'https://prod.test', token: t } });
    expect(c.json()).toMatchObject({ ok: false, status: 403 });
    expect(c.json().error).toMatch(/admin/);
  });

  it('keeps the token when only the address changes; removing takes it away', async () => {
    await setzen({ url: 'https://prod.test', token });
    const r = await setzen({ url: 'https://prod.test/' });
    expect(r.statusCode).toBe(200);
    expect(r.json().peer.tokenEnds).toBe(token.slice(-4));
    const d = await dev.inject({ method: 'DELETE', url: '/api/admin/transfer/peer', headers: admin });
    expect(d.json().peer).toBeNull();
    expect(await devRepo.installSetting(PEER_SETTING)).toBeUndefined();
    /* Ohne gespeichertes Token braucht es eins. */
    expect((await setzen({ url: 'https://prod.test' })).statusCode).toBe(400);
    const ev = (await devRepo.listEvents({ name: 'transfer.config', limit: 10 })).map((e) => (e.payload as { what: string }).what);
    expect(ev).toEqual(['peer.removed', 'peer', 'peer']);
  });

  it('refuses bad input with a sentence', async () => {
    for (const p of [{ url: '', token }, { url: 'ftp://x.test', token }, { url: 'https://a:b@x.test', token }, { url: 'nichts', token }, { url: 'https://x.test', token: 'a b' }]) {
      const r = await setzen(p);
      expect(r.statusCode, JSON.stringify(p)).toBe(400);
      expect(r.json().error.length).toBeGreaterThan(10);
    }
    /* Auf prod setzt man keine Gegenstelle. */
    expect((await prod.inject({ method: 'PUT', url: '/api/admin/transfer/peer', headers: prodAdmin, payload: { url: 'https://dev.test', token } })).statusCode).toBe(409);
  });

  it('without a server secret nothing is stored', async () => {
    const ohne = buildApp({ repo: devRepo, env: 'dev' });
    const r = await ohne.inject({ method: 'PUT', url: '/api/admin/transfer/peer', headers: admin, payload: { url: 'https://prod.test', token } });
    expect(r.statusCode).toBe(409);
    expect(r.json().error).toMatch(/ATLAS_SECRET/);
    expect(await devRepo.installSetting(PEER_SETTING)).toBeUndefined();
  });

  it('“Accept transfers” switches the peer side at once', async () => {
    await setzen({ url: 'https://prod.test', token });
    const auftrag = { direction: 'push', select: { ids: ['r_neu'] } };
    await devRepo.putEntity({
      id: 'r_neu',
      interfaces: ['Rule'],
      name: 'Earth',
      components: { Identity: { name: 'Earth', id: 'rule-0001', aliases: [] }, Description: { description: 'Solid.' } },
      relations: [],
    });
    const lauf = async () => {
      const v = (await dev.inject({ method: 'POST', url: '/api/transfer/preview', headers: admin, payload: auftrag })).json();
      return dev.inject({
        method: 'POST',
        url: '/api/transfer/run',
        headers: admin,
        payload: { ...auftrag, apply: v.items.map((i: { id: string }) => i.id), expect: Object.fromEntries(v.items.map((i: { id: string; sourceKey: string; targetKey: string }) => [i.id, [i.sourceKey, i.targetKey]])) },
      });
    };
    let r = await lauf();
    expect(r.statusCode).toBe(403);
    expect(r.json().error).toMatch(/Accept transfers/);
    const a = await prod.inject({ method: 'PUT', url: '/api/admin/transfer/accept', headers: prodAdmin, payload: { on: true } });
    expect(a.json().accept).toMatchObject({ on: true, source: 'page', by: 'basil' });
    r = await lauf();
    expect(r.statusCode, r.body).toBe(200);
    expect(await prodRepo.getEntity('r_neu')).toBeTruthy();
    /* Aus: wieder zu. */
    await prod.inject({ method: 'PUT', url: '/api/admin/transfer/accept', headers: prodAdmin, payload: { on: false } });
    expect((await prod.inject({ method: 'GET', url: '/api/transfer/peer', headers: { authorization: `Bearer ${token}` } })).json().accept).toBe(false);
    const ev = await prodRepo.listEvents({ name: 'transfer.config', limit: 10 });
    expect(ev.map((e) => (e.payload as { on: boolean }).on)).toEqual([false, true]);
    expect((await prod.inject({ method: 'PUT', url: '/api/admin/transfer/accept', headers: prodAdmin, payload: { on: 'ja' } })).statusCode).toBe(400);
  });

  it('.env still applies where the page says nothing, and the page wins', async () => {
    const mitEnv = buildApp({ repo: prodRepo, env: 'prod', transferAccept: true, transferSecret: 'x' });
    let s = (await mitEnv.inject({ method: 'GET', url: '/api/admin/transfer', headers: prodAdmin })).json();
    expect(s.accept).toMatchObject({ on: true, source: 'env' });
    await prodRepo.putInstallSetting(ACCEPT_SETTING, { on: false, by: 'u_basil' });
    s = (await mitEnv.inject({ method: 'GET', url: '/api/admin/transfer', headers: prodAdmin })).json();
    expect(s.accept).toMatchObject({ on: false, source: 'page' });
  });
});

describe('Verschlüsselung (REQ-490)', () => {
  it('round-trips with the same secret and fails with another', () => {
    const k = schluesselAus('geheim')!;
    const v = verschluesseln(k, 'atm_abc123');
    expect(JSON.stringify(v)).not.toContain('atm_abc123');
    expect(entschluesseln(k, v)).toBe('atm_abc123');
    expect(entschluesseln(schluesselAus('anderes')!, v)).toBeNull();
    expect(entschluesseln(k, { ...v, data: 'kaputt' })).toBeNull();
    expect(schluesselAus('')).toBeNull();
    expect(schluesselAus(null)).toBeNull();
  });

  it('takes ATLAS_SECRET, else the database password', () => {
    expect(geheimnisAus({ ATLAS_SECRET: ' s1 ', DATABASE_URL: 'postgres://u:pw@h/db' })).toBe('s1');
    expect(geheimnisAus({ DATABASE_URL: 'postgres://u:p%40w@h/db' })).toBe('p@w');
    expect(geheimnisAus({ DATABASE_URL: 'postgres://u@h/db' })).toBeNull();
    expect(geheimnisAus({})).toBeNull();
  });

  it('checks addresses', () => {
    expect(peerUrlFehler('https://ttrpg.fuchsbau.io')).toBeNull();
    expect(peerUrlFehler('http://localhost:8080')).toBeNull();
    expect(peerUrlFehler('https://x.test/?a=1')).toMatch(/\?/);
  });
});
