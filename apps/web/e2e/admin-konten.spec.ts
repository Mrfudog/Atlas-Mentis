/**
 * **Admin — Konten** (REQ-229): die Verwaltung macht ein Konto zur
 * Verwaltung, nimmt es wieder weg, sperrt und entsperrt es; die Leitung
 * kommt an die Seite nicht heran, und der Server weist sie ab.
 *
 * Ein eigenes Konto über eine Einladung: die festen Konten laufen in den
 * übrigen Specs parallel, und eine gesperrte Spielerin bräche sie alle.
 */
import { test, expect } from './hilfen';
import { PASSWORT } from './stand';

test('admin makes an account admin, disables and enables it', async ({ verwaltung, leitung, api, browser }, info) => {
  const admin = await api.als('verwaltung');
  const name = `e2e-adm-${info.project.name[0]}${Date.now().toString(36)}`;
  const einl = await admin.post('/api/invites', { data: { uses: 1 } });
  expect(einl.ok(), await einl.text()).toBe(true);
  const { code } = (await einl.json()) as { code: string };
  const ctx = await browser.newContext({ baseURL: info.project.use.baseURL });
  const reg = await ctx.request.post('/api/register', { data: { name, password: PASSWORT, invite: code } });
  expect(reg.ok(), await reg.text()).toBe(true);

  /* Die Leitung: kein Eintrag in der Leiste, und der Server sagt nein. */
  await leitung.goto('/compendium');
  await expect(leitung.getByRole('link', { name: 'Admin', exact: true })).toHaveCount(0);
  expect((await (await api.als('leitung')).get('/api/admin/accounts')).status()).toBe(403);

  await verwaltung.goto('/admin');
  await expect(verwaltung.getByRole('heading', { name: 'Admin', level: 1 })).toBeVisible();
  const meldung = verwaltung.locator('nw-admin').getByRole('status');
  const zeile = verwaltung.getByRole('row').filter({ hasText: name });
  await expect(zeile).toBeVisible();

  const schalter = zeile.getByRole('checkbox', { name: `Admin: ${name}` });
  await schalter.check();
  await expect(meldung).toContainText(`${name} is now an admin.`);
  await expect(schalter).toBeChecked();
  await expect(verwaltung.getByRole('region', { name: 'Account changes' })).toContainText(`made ${name} an admin`);
  /* Das neue Konto sieht die Seite jetzt selbst. */
  expect((await ctx.request.get('/api/admin/accounts')).status()).toBe(200);

  await schalter.uncheck();
  await expect(meldung).toContainText(`${name} is no longer an admin.`);

  await zeile.getByRole('button', { name: 'Disable' }).click();
  await expect(meldung).toContainText(`${name} is disabled`);
  expect((await ctx.request.get('/api/me')).ok()).toBe(true);
  expect(((await (await ctx.request.get('/api/me')).json()) as { user: unknown }).user).toBeNull();

  await zeile.getByRole('button', { name: 'Enable' }).click();
  await expect(meldung).toContainText(`${name} is enabled again.`);

  /* Die Installation steht darunter. */
  await expect(verwaltung.getByRole('region', { name: 'Installation' })).toContainText('Migrations');
  await ctx.close();
});
