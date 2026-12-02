/**
 * **Inspiration nach Arcadia** (REQ-407): die Verwaltung schaltet das
 * Regelsystem Inspiration auf; Play bekommt den Reiter Inspiration. Die
 * Leitung sieht „Start session" und vergibt einen Punkt, die Spielerin
 * sieht ihre Figur als „yours", setzt den Punkt über „Use inspiration"
 * ein, und ihr Bogen zeigt Punkte und Potenz statt des Häkchens — auf dem
 * Desktop wie am Telefon. Erfundene Abläufe, kein Regeltext.
 *
 * Beide Projekte laufen auf derselben Figur: geprüft wird darum, was in
 * jeder Reihenfolge gilt (vergeben vor einsetzen), nicht eine feste Zahl.
 */
import { test, expect } from './hilfen';

test('inspiration after Arcadia: the tab in Play, a point from the GM, spent by the player, dots on the sheet', async ({ leitung, spielerin, api, lauf }) => {
  const verwaltung = await api.als('verwaltung');
  const auf = await verwaltung.post(`/api/campaigns/${lauf.campaign.id}/layers/ly_rs_inspiration`);
  expect(auf.ok(), await auf.text()).toBeTruthy();

  /* Die Leitung: Reiter in Play, „Start session", die Figur der Spielerin. */
  await leitung.goto('/play/inspiration');
  await expect(leitung.getByRole('navigation', { name: 'Play dashboards' }).getByRole('link', { name: 'Inspiration' })).toBeVisible();
  await expect(leitung.getByRole('heading', { name: 'Inspiration', exact: true })).toBeVisible();
  await expect(leitung.getByRole('button', { name: 'Start session' })).toBeVisible();
  const karteL = leitung.locator(`[data-figur="${lauf.figur.id}"]`);
  await expect(karteL).toBeVisible();
  await karteL.getByRole('button', { name: '+1 pt' }).click();
  await expect(leitung.getByRole('alert')).toHaveCount(0);

  /* Die Spielerin: kein Sitzungsbeginn, ihre Figur, einsetzen mit Kurzregel. */
  await spielerin.goto('/play/inspiration');
  await expect(spielerin.getByRole('heading', { name: 'Inspiration', exact: true })).toBeVisible();
  await expect(spielerin.getByRole('button', { name: 'Start session' })).toHaveCount(0);
  const karte = spielerin.locator(`[data-figur="${lauf.figur.id}"]`);
  await expect(karte.getByText('yours')).toBeVisible();
  await expect(karte.getByRole('button', { name: '+1 pt' })).toHaveCount(0);
  /* Bis zur Grenze auffüllen: zwei Projekte, je ein Einsatz — reicht in jeder Reihenfolge. */
  const gm = await api.als('leitung');
  expect((await gm.post('/api/inspiration/award', { data: { actor: lauf.figur.id, points: 2 } })).ok()).toBeTruthy();
  await spielerin.reload();
  await karte.getByRole('button', { name: 'Use inspiration' }).click();
  await karte.getByRole('button', { name: /Second chance/ }).click();
  await expect(karte.getByText('Reroll one roll.')).toBeVisible();
  await karte.getByRole('button', { name: 'Spend 1 inspiration' }).click();
  await expect(karte.getByRole('button', { name: 'Spend 1 inspiration' })).toHaveCount(0);
  await expect(spielerin.getByRole('alert')).toHaveCount(0);

  /* Das Protokoll nennt den Einsatz. */
  await leitung.reload();
  await leitung.getByText(/^Log \(/).click();
  await expect(leitung.getByText(`${lauf.figur.name} spends inspiration: Second chance.`).first()).toBeVisible();

  /* Der Bogen: Punkte und Potenz, ein Link nach Play › Inspiration. */
  await spielerin.goto(`/artikel/${lauf.figur.id}`);
  /* Am Telefon steht der Kopf eingeklappt; „More" zeigt die Ressourcen. */
  const mehr = spielerin.getByRole('button', { name: '▾ More' });
  const punkte = spielerin.getByRole('link', { name: /inspiration, \d+ potency — open Play › Inspiration/ });
  await expect(punkte.or(mehr).first()).toBeVisible();
  if (await mehr.isVisible()) await mehr.click();
  await expect(punkte).toBeVisible();
});

/*
 * Das Inspiration-Widget auf einem Board (REQ-410, D116): die Leitung legt es
 * hin (Werkzeug ✦ Inspiration), sieht jede Figur mit Punkten und Potenz und
 * vergibt eine Potenz; die Spielerin sieht dieselbe Karte ohne die Knöpfe
 * der Leitung.
 */
test('the inspiration card on a board: the GM hands out potency, the player only looks', async ({ leitung, spielerin, api, lauf, eindeutig }) => {
  const verwaltung = await api.als('verwaltung');
  expect((await verwaltung.post(`/api/campaigns/${lauf.campaign.id}/layers/ly_rs_inspiration`)).ok()).toBeTruthy();
  const brett = await api.anlegen('leitung', 'Board', eindeutig('Inspiration board'), { fields: { 'Status.status': 'ready' } });
  const ctx = await api.als('leitung');
  const b = await (await ctx.get(`/api/entities/${brett.id}`)).json();
  const kante = { id: `r-insp-${brett.id}`, type: 'placed', to: brett.id, props: { x: 20, y: 20, w: 460, h: 420, z: 1, title: 'Inspiration', widget: 'inspiration' } };
  const res = await ctx.put(`/api/entities/${brett.id}`, { data: { ...b, relations: [...(b.relations ?? []), kante] } });
  expect(res.ok(), await res.text()).toBe(true);

  await leitung.goto(`/boards/${brett.id}`);
  const leinwand = leitung.getByLabel('Board canvas');
  const karte = leinwand.getByRole('region', { name: 'Inspiration' });
  await expect(karte).toBeVisible();
  await expect(karte.getByRole('button', { name: 'Start session' })).toBeVisible();
  const figur = karte.locator(`[data-figur="${lauf.figur.id}"]`);
  await expect(figur).toBeVisible();
  await figur.getByRole('button', { name: '+1 ✦' }).click();
  await expect(leitung.getByRole('alert')).toHaveCount(0);
  if (test.info().project.name === 'desktop') await expect(leitung.getByRole('button', { name: 'Inspiration', exact: true })).toBeVisible();

  await spielerin.goto(`/boards/${brett.id}`);
  const sicht = spielerin.getByLabel('Board canvas').getByRole('region', { name: 'Inspiration' });
  await expect(sicht.locator(`[data-figur="${lauf.figur.id}"]`)).toBeVisible();
  await expect(sicht.getByRole('button', { name: 'Start session' })).toHaveCount(0);
  await expect(sicht.getByRole('button', { name: '+1 ✦' })).toHaveCount(0);
});
