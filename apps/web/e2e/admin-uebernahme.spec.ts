/**
 * **Admin › Transfer** (REQ-490): die Verwaltung trägt Gegenstelle und
 * Token in der Seite ein, prüft die Verbindung und schaltet „Accept
 * transfers" — ohne Neustart. Das Token erscheint danach nirgends mehr,
 * nur seine Endung.
 *
 * Gegenstelle ist der E2E-Server selbst: er spricht sich über seine eigene
 * Adresse an, mit einem Token der Verwaltung. Die Einstellung gilt für die
 * ganze Installation, also läuft der Ablauf nur auf `desktop`; `phone`
 * prüft, dass der Abschnitt bei 390 px bedienbar ist, ohne etwas zu setzen.
 */
import { test, expect } from './hilfen';

test('admin sets up the other installation, checks it and accepts transfers', async ({ verwaltung, leitung, api }, info) => {
  /* Die Leitung kommt nicht heran — weder Seite noch Route. */
  expect((await (await api.als('leitung')).get('/api/admin/transfer')).status()).toBe(403);
  await leitung.goto('/admin');
  await expect(leitung.getByRole('region', { name: 'Transfer' })).toHaveCount(0);

  await verwaltung.goto('/admin');
  const abschnitt = verwaltung.getByRole('region', { name: 'Transfer' });
  await expect(abschnitt).toBeVisible();
  const adresse = abschnitt.getByLabel('Address of the other installation');
  const tokenFeld = abschnitt.getByLabel('API token');
  await expect(adresse).toBeVisible();
  await expect(tokenFeld).toHaveAttribute('type', 'password');
  await expect(abschnitt.getByRole('button', { name: 'Check connection' })).toBeVisible();
  await expect(abschnitt.getByRole('checkbox', { name: 'Accept transfers' })).toBeVisible();

  if (info.project.name === 'phone') {
    /* Bedienbar bei 390 px: keine Seite, die seitwärts scrollt. */
    const breit = await verwaltung.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(breit).toBeLessThanOrEqual(1);
    return;
  }

  const admin = await api.als('verwaltung');
  const t = await admin.post('/api/tokens', { data: { name: `e2e-transfer-${Date.now().toString(36)}`, scope: 'write' } });
  expect(t.ok(), await t.text()).toBe(true);
  const token = ((await t.json()) as { token: string }).token;
  const selbst = String(info.project.use.baseURL);

  try {
    await adresse.fill(selbst);
    await tokenFeld.fill(token);
    await abschnitt.getByRole('button', { name: 'Save' }).click();
    const meldung = verwaltung.locator('nw-admin').getByRole('status').first();
    await expect(meldung).toContainText('Saved.');
    await expect(abschnitt).toContainText(`ends in …${token.slice(-4)}`);
    await expect(tokenFeld).toHaveValue('');
    /* Das Token steht nirgends auf der Seite und in keiner Antwort. */
    expect(await verwaltung.content()).not.toContain(token);
    expect(await (await admin.get('/api/admin/transfer')).text()).not.toContain(token);

    await abschnitt.getByRole('button', { name: 'Check connection' }).click();
    await expect(abschnitt.locator('.pruefung')).toContainText('Connected to');

    const schalter = abschnitt.getByRole('checkbox', { name: 'Accept transfers' });
    await schalter.check();
    await expect(meldung).toContainText('now accepts transfers');
    await expect(schalter).toBeChecked();
    await abschnitt.getByRole('button', { name: 'Check connection' }).click();
    await expect(abschnitt.locator('.pruefung')).toContainText('accepts transfers');

    /* Die Werkbank sieht die Gegenstelle sofort. */
    const stand = (await (await admin.get('/api/transfer')).json()) as { peer: { url: string } | null };
    expect(stand.peer?.url).toBe(selbst.replace(/\/+$/, ''));

    await schalter.uncheck();
    await expect(meldung).toContainText('no longer accepts transfers');
    await expect(abschnitt).toContainText('switched accepting transfers off');

    await abschnitt.getByRole('button', { name: 'Remove' }).click();
    await expect(meldung).toContainText('removed');
    await expect(abschnitt).toContainText('No other installation is set up yet.');
  } finally {
    /* Aufräumen, auch wenn etwas fehlschlug: die Einstellung gilt für die ganze Installation. */
    await admin.delete('/api/admin/transfer/peer');
    await admin.put('/api/admin/transfer/accept', { data: { on: false } });
  }
});
