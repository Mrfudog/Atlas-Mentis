/**
 * **Die Sitzung als Plan des Abends** (REQ-470, REQ-471, REQ-472; Wunsch
 * der Leitung vom 30.11.2026 zu Session 10).
 *
 * 1. Das Board steht in der Sitzung als Board: lesen mit der Hand, keine
 *    Werkzeugleiste; „Edit" bringt sie an Ort und Stelle, „Done" nimmt sie
 *    weg. Ebenso auf der Artikelseite des Boards. Die Spielerin bekommt
 *    kein „Edit".
 * 2. Notizen an der Sitzung: hinzufügen, bleiben nach dem Neuladen.
 * 3. Der Ablauf: Szenen in der Reihenfolge an der Kante, mit ihren
 *    Notizen; ▼ ordnet um, eine Gruppe mit „optional" fasst
 *    Fraktionsszenen zusammen — gespeichert an der Kante. Die Spielerin
 *    sieht die Reihenfolge, ordnet nicht um und sieht die geheime Szene
 *    nicht.
 * 4. Einklappen: ein zugeklappter Bereich bleibt nach dem Neuladen zu.
 * 5. Die Kurzansicht deckt die Seite dahinter (Hintergrund am Kasten).
 *
 * Bei 1360 und 390 px (Projekte), als Leitung und Spielerin.
 */
import { test, expect } from './hilfen';

const fertig = { Status: { status: 'ready' } };

test('a session shows its board itself, for reading, with Edit for every tool', async ({ leitung, spielerin, api, eindeutig }) => {
  const sitzung = await api.anlegen('leitung', 'Session', eindeutig('Session 10'));
  const brett = await api.anlegen('leitung', 'Board', eindeutig('Session 10: running order'), {
    relations: [{ type: 'partOf', to: sitzung.id }],
  });
  for (const a of [sitzung, brett]) await api.setzen('leitung', a.id, fertig);

  await leitung.goto(`/artikel/${sitzung.id}`);
  const bereich = leitung.getByRole('region', { name: 'Board', exact: true });
  await expect(bereich.getByLabel(/Board canvas/)).toBeVisible();
  await expect(bereich.getByText('Reading — drag to look around')).toBeVisible();
  await expect(bereich.getByRole('toolbar', { name: 'Board tools' })).toHaveCount(0);
  await bereich.getByRole('button', { name: 'Edit', exact: true }).click();
  const leiste = bereich.getByRole('toolbar', { name: 'Board tools' });
  await expect(leiste).toBeVisible();
  for (const w of ['Select', 'Hand', 'Article', 'Text', 'Draw', 'Area']) await expect(leiste.getByRole('button', { name: w, exact: true })).toBeAttached();
  await bereich.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(bereich.getByRole('toolbar', { name: 'Board tools' })).toHaveCount(0);
  await expect(bereich.getByRole('link', { name: 'Open board' })).toHaveAttribute('href', new RegExp(`/boards/${brett.id}`));

  /* Dasselbe auf der Artikelseite des Boards. */
  await leitung.goto(`/artikel/${brett.id}`);
  await expect(leitung.getByLabel(/Board canvas/)).toBeVisible();
  await expect(leitung.getByRole('button', { name: 'Edit', exact: true }).first()).toBeVisible();

  await spielerin.goto(`/artikel/${sitzung.id}`);
  const ihrer = spielerin.getByRole('region', { name: 'Board', exact: true });
  await expect(ihrer.getByLabel(/Board canvas/)).toBeVisible();
  await expect(ihrer.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);
});

test('a session has notes, a running order of scenes with groups, and folds', async ({ leitung, spielerin, api, eindeutig }) => {
  const sitzung = await api.anlegen('leitung', 'Session', eindeutig('Session 10'));
  const ankunft = await api.anlegen('leitung', 'Scene', eindeutig('Arrival'), {
    fields: { 'Notes.note': [{ id: 'n1', value: 'Start at the gate.' }] },
    relations: [{ type: 'partOf', to: sitzung.id, props: { rank: 10 } }],
  });
  const gilde = await api.anlegen('leitung', 'Scene', eindeutig('The guild'), { relations: [{ type: 'partOf', to: sitzung.id, props: { rank: 20 } }] });
  const wacht = await api.anlegen('leitung', 'Scene', eindeutig('The watch'), { relations: [{ type: 'partOf', to: sitzung.id, props: { rank: 30 } }] });
  const geheim = await api.anlegen('leitung', 'Scene', eindeutig('The traitor'), { relations: [{ type: 'partOf', to: sitzung.id, props: { rank: 40 } }] });
  for (const a of [sitzung, ankunft, gilde, wacht, geheim]) await api.setzen('leitung', a.id, fertig);
  await api.setzen('leitung', geheim.id, { Visibility: { audience: 'gm' } });

  await leitung.goto(`/artikel/${sitzung.id}`);

  /* Notizen: erste Gedanken, ohne die Maske. */
  const notizen = leitung.getByRole('region', { name: 'Notes', exact: true });
  await notizen.getByLabel('New note').fill('Open with rain.');
  await notizen.getByRole('button', { name: 'Add note' }).click();
  await expect(notizen).toContainText('Open with rain.');

  /* Der Ablauf, in der Reihenfolge an der Kante, mit der Szenennotiz. */
  const ablauf = leitung.getByRole('region', { name: 'Scenes', exact: true });
  const namen = () => ablauf.locator('.schritt .name').allTextContents();
  await expect.poll(namen).toEqual([ankunft.name, gilde.name, wacht.name, geheim.name]);
  await expect(ablauf.locator('.schritt', { hasText: ankunft.name })).toContainText('Start at the gate.');

  /* ▼ an der Ankunft: sie rückt hinter die Gilde. */
  await ablauf.getByRole('button', { name: `Move ${ankunft.name} down` }).click();
  await expect.poll(namen).toEqual([gilde.name, ankunft.name, wacht.name, geheim.name]);

  /* Gilde und Wacht als optionale Fraktionsszenen. */
  for (const s of [gilde, wacht]) {
    await ablauf.getByLabel(`Group of ${s.name}`).fill('Faction scenes');
    await ablauf.getByLabel(`Group of ${s.name}`).press('Enter');
    await expect(ablauf.locator('details[data-gruppe="Faction scenes"]')).toContainText(s.name);
    await ablauf.locator('.schritt', { hasText: s.name }).getByLabel('optional').check();
  }
  const gruppe = ablauf.locator('details[data-gruppe="Faction scenes"]');
  await expect(gruppe.locator('summary')).toContainText('optional');

  /* Gespeichert an der Kante: nach dem Neuladen noch so. */
  await expect(ablauf.getByText('Saving the order…')).toHaveCount(0);
  const ctx = await api.als('leitung');
  await expect
    .poll(async () => {
      const g = await (await ctx.get(`/api/entities/${gilde.id}`)).json();
      return g.relations.find((r: { type: string; to: string }) => r.type === 'partOf' && r.to === sitzung.id)?.props;
    })
    .toEqual({ rank: 10, group: 'Faction scenes', optional: true });
  await leitung.reload();
  await expect(leitung.getByRole('region', { name: 'Notes', exact: true })).toContainText('Open with rain.');
  await expect(leitung.getByRole('region', { name: 'Scenes', exact: true }).locator('details[data-gruppe="Faction scenes"] .schritt')).toHaveCount(2);

  /* Einklappen: bleibt nach dem Neuladen zu (je Konto). */
  const kopf = leitung.getByRole('button', { name: 'Scenes', exact: true });
  await kopf.click();
  await expect(kopf).toHaveAttribute('aria-expanded', 'false');
  await expect(leitung.getByRole('region', { name: 'Scenes', exact: true })).toBeHidden();
  await leitung.waitForTimeout(300);
  await leitung.reload();
  await expect(leitung.getByRole('button', { name: 'Scenes', exact: true })).toHaveAttribute('aria-expanded', 'false');
  await leitung.getByRole('button', { name: 'Scenes', exact: true }).click();
  await expect(leitung.getByRole('region', { name: 'Scenes', exact: true })).toBeVisible();

  /* Die Spielerin: dieselbe Reihenfolge, ohne Griffe, ohne die geheime Szene. */
  await spielerin.goto(`/artikel/${sitzung.id}`);
  const ihrer = spielerin.getByRole('region', { name: 'Scenes', exact: true });
  await expect.poll(() => ihrer.locator('.schritt .name').allTextContents()).toEqual([gilde.name, wacht.name, ankunft.name]);
  await expect(ihrer.getByRole('button', { name: /^Move / })).toHaveCount(0);
  await expect(ihrer.getByLabel(/^Group of /)).toHaveCount(0);
  const nein = await (await api.als('spielerin')).put(`/api/entities/${sitzung.id}/flow`, { data: { items: [{ id: ankunft.id }, { id: gilde.id }, { id: wacht.id }] } });
  expect(nein.status()).toBe(403);
});

test('drag a scene into a group (desktop)', async ({ leitung, api, eindeutig }, info) => {
  test.skip(info.project.name !== 'desktop', 'Ziehen mit der Maus; am Telefon ▲▼.');
  const sitzung = await api.anlegen('leitung', 'Session', eindeutig('Session 11'));
  const a = await api.anlegen('leitung', 'Scene', eindeutig('Market'), { relations: [{ type: 'partOf', to: sitzung.id, props: { rank: 10 } }] });
  const b = await api.anlegen('leitung', 'Scene', eindeutig('Temple'), { relations: [{ type: 'partOf', to: sitzung.id, props: { rank: 20, group: 'Faction scenes' } }] });
  for (const x of [sitzung, a, b]) await api.setzen('leitung', x.id, fertig);
  await leitung.goto(`/artikel/${sitzung.id}`);
  const ablauf = leitung.getByRole('region', { name: 'Scenes', exact: true });
  /* Mit der Maus wie ein Mensch: Griff fassen, über die Zeile im Ziel ziehen, loslassen. */
  await ablauf.locator('.schritt', { hasText: b.name }).scrollIntoViewIfNeeded();
  const griff = (await ablauf.locator('.schritt', { hasText: a.name }).locator('.griff').boundingBox())!;
  const ziel = (await ablauf.locator('.schritt', { hasText: b.name }).locator('.name').boundingBox())!;
  await leitung.mouse.move(griff.x + 3, griff.y + 3);
  await leitung.mouse.down();
  await leitung.mouse.move(griff.x + 15, griff.y + 15, { steps: 4 });
  await leitung.mouse.move(ziel.x + 5, ziel.y + 5, { steps: 8 });
  await leitung.mouse.up();
  await expect(ablauf.locator('details[data-gruppe="Faction scenes"] .schritt .name')).toHaveText([a.name, b.name]);
});

test('the quick view covers the page behind it, also with a long text', async ({ leitung, api, eindeutig }) => {
  const lang = Array.from({ length: 40 }, (_, i) => `Line ${i + 1} of a long description that goes on and on.`).join('\n\n');
  const ziel = await api.anlegen('leitung', 'Place', eindeutig('Long harbour'), { fields: { 'Description.description': lang } });
  const ort = await api.anlegen('leitung', 'Place', eindeutig('Quay'), {
    fields: { 'Description.description': `Next to [[${ziel.id}|the harbour]].` },
  });
  for (const x of [ziel, ort]) await api.setzen('leitung', x.id, fertig);
  await leitung.goto(`/artikel/${ort.id}`);
  await leitung.getByRole('link', { name: 'the harbour' }).first().click();
  const popup = leitung.getByRole('dialog', { name: 'Quick view' });
  await expect(popup).toContainText('Line 1 of a long description');
  const grund = await popup.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(grund).not.toBe('rgba(0, 0, 0, 0)');
  expect(grund).not.toBe('transparent');
});
