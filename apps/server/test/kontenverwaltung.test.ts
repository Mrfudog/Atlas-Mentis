/**
 * Verwaltung › Konten (REQ-229): `is_admin` vergeben, sperren, entsperren —
 * nur die Verwaltung, nie sich selbst, nie die letzte Verwaltung.
 */
import { describe, expect, it } from 'vitest';
import { tisch } from './hilfen/tisch.js';
import { kontoAenderungVerboten } from '../src/kontenverwaltung.js';

const camp = { id: 'camp_x', name: 'Runde', interfaces: ['Campaign'], components: {} } as never;

async function aufbau() {
  return tisch({
    artikel: [camp],
    kampagne: 'camp_x',
    konten: {
      Basil: { admin: true },
      Mira: { roles: { camp_x: 'gm' } },
      Sela: { roles: { camp_x: 'player' } },
    },
  });
}

describe('kontoAenderungVerboten (Unit)', () => {
  const a = { id: 'a', isAdmin: true };
  const b = { id: 'b', isAdmin: false };
  it('sich selbst die Verwaltung nehmen geht nicht', () => {
    expect(kontoAenderungVerboten(a, a, { isAdmin: false }, [a, { id: 'c', isAdmin: true }])).toMatch(/own admin/);
  });
  it('sich selbst sperren geht nicht', () => {
    expect(kontoAenderungVerboten(a, a, { disabled: true }, [a])).toMatch(/own account/);
  });
  it('die letzte Verwaltung bleibt', () => {
    const c = { id: 'c', isAdmin: true };
    expect(kontoAenderungVerboten(a, c, { disabled: true }, [a, c])).toBeNull();
    expect(kontoAenderungVerboten(a, c, { disabled: true }, [{ ...a, disabledAt: 'x' }, c])).toMatch(/last active admin/);
  });
  it('erlaubt das Übliche', () => {
    expect(kontoAenderungVerboten(a, b, { isAdmin: true }, [a, b])).toBeNull();
    expect(kontoAenderungVerboten(a, b, { disabled: true }, [a, b])).toBeNull();
    expect(kontoAenderungVerboten(a, a, { isAdmin: true, disabled: false }, [a])).toBeNull();
  });
});

describe('/api/admin/accounts (Integration)', () => {
  it('nur die Verwaltung liest und schreibt', async () => {
    const t = await aufbau();
    for (const wer of ['Mira', 'Sela']) {
      expect((await t.als(wer, 'GET', '/api/admin/accounts')).statusCode).toBe(403);
      expect((await t.als(wer, 'GET', '/api/admin/site')).statusCode).toBe(403);
      const r = await t.als(wer, 'PATCH', `/api/admin/accounts/${t.ids.get(wer)}`, { payload: { isAdmin: true } });
      expect(r.statusCode).toBe(403);
      expect((await t.repo.getUser(t.ids.get(wer)!))?.isAdmin).toBe(false);
    }
    expect((await t.als(null, 'GET', '/api/admin/accounts')).statusCode).toBe(401);
    const liste = await t.json<{ accounts: { name: string; isAdmin: boolean; self: boolean; lastSeen: string | null; roles: unknown[] }[] }>(
      'Basil', 'GET', '/api/admin/accounts');
    expect(liste.accounts.map((k) => k.name)).toEqual(['Basil', 'Mira', 'Sela']);
    expect(liste.accounts[0]).toMatchObject({ isAdmin: true, self: true });
    expect(liste.accounts[1]?.roles).toEqual([{ campaign: 'camp_x', name: 'Runde', role: 'gm' }]);
    expect(liste.accounts[0]?.lastSeen).toBeTruthy();
    expect(JSON.stringify(liste)).not.toMatch(/password/i);
  });

  it('vergibt die Verwaltung, protokolliert und schützt sich selbst', async () => {
    const t = await aufbau();
    const mira = t.ids.get('Mira')!;
    const basil = t.ids.get('Basil')!;
    const z = await t.json<{ isAdmin: boolean }>('Basil', 'PATCH', `/api/admin/accounts/${mira}`, { isAdmin: true });
    expect(z.isAdmin).toBe(true);
    const ev = await t.repo.listEvents({ name: 'account.admin' });
    expect(ev[0]).toMatchObject({ subject: mira, payload: { isAdmin: true, by: basil } });

    // sich selbst entziehen: nein, auch wenn es eine zweite Verwaltung gibt
    const selbst = await t.als('Basil', 'PATCH', `/api/admin/accounts/${basil}`, { payload: { isAdmin: false } });
    expect(selbst.statusCode).toBe(409);
    // Mira (jetzt Verwaltung) nimmt Basil die Verwaltung: geht, es bleibt Mira
    expect((await t.als('Mira', 'PATCH', `/api/admin/accounts/${basil}`, { payload: { isAdmin: false } })).statusCode).toBe(200);
    // jetzt ist Mira die letzte: Basil darf nichts mehr, und Mira sich nicht entziehen
    expect((await t.als('Mira', 'PATCH', `/api/admin/accounts/${mira}`, { payload: { disabled: true } })).statusCode).toBe(409);
    expect((await t.als('Basil', 'PATCH', `/api/admin/accounts/${mira}`, { payload: { isAdmin: false } })).statusCode).toBe(403);
  });

  it('sperrt, wirft aus den Sitzungen und entsperrt', async () => {
    const t = await aufbau();
    const sela = t.ids.get('Sela')!;
    expect((await t.als('Sela', 'GET', '/api/me')).json()).toMatchObject({ user: { name: 'Sela' } });
    const z = await t.json<{ disabled: boolean }>('Basil', 'PATCH', `/api/admin/accounts/${sela}`, { disabled: true });
    expect(z.disabled).toBe(true);
    expect((await t.als('Sela', 'GET', '/api/admin/accounts')).statusCode).toBe(401);
    expect((await t.repo.listEvents({ name: 'account.disabled' }))[0]).toMatchObject({ subject: sela, payload: { disabled: true } });
    const zurueck = await t.json<{ disabled: boolean }>('Basil', 'PATCH', `/api/admin/accounts/${sela}`, { disabled: false });
    expect(zurueck.disabled).toBe(false);
    expect((await t.repo.getUser(sela))?.disabledAt).toBeUndefined();
  });

  it('weist Unsinn mit einem Satz ab', async () => {
    const t = await aufbau();
    const sela = t.ids.get('Sela')!;
    expect((await t.als('Basil', 'PATCH', `/api/admin/accounts/${sela}`, { payload: {} })).statusCode).toBe(400);
    expect((await t.als('Basil', 'PATCH', `/api/admin/accounts/${sela}`, { payload: { isAdmin: 'ja' } })).statusCode).toBe(400);
    expect((await t.als('Basil', 'PATCH', '/api/admin/accounts/u_nix', { payload: { isAdmin: true } })).statusCode).toBe(404);
  });

  it('zeigt die Installation und das Protokoll', async () => {
    const t = await aufbau();
    const site = await t.json<{ currentCampaign: { id: string } | null; accounts: { admins: number }; campaigns: unknown[]; layers: unknown[] }>(
      'Basil', 'GET', '/api/admin/site');
    expect(site.currentCampaign?.id).toBe('camp_x');
    expect(site.accounts.admins).toBe(1);
    expect(site.campaigns).toHaveLength(1);
    await t.json('Basil', 'PATCH', `/api/admin/accounts/${t.ids.get('Sela')}`, { isAdmin: true });
    const log = await t.json<{ events: { name: string }[] }>('Basil', 'GET', '/api/admin/accounts/log');
    expect(log.events.map((e) => e.name)).toEqual(['account.admin']);
  });
});
