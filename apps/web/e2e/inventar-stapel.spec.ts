/**
 * **Stapel, Körperplätze, Raster am Telefon** (Basil, 01.12.2026): einen
 * Stapel teilen und gleiche Stapel zusammenführen — mit Knopf und durch
 * Ziehen —, Schultern, Rüstung und Beine in einer Zeile, eine Halskette
 * (`slotLimits`), und das Raster am Telefon gross genug zum Tippen.
 * Eigene kleine Testartikel, keine Regelwerksdaten.
 */
import { test, expect } from './hilfen';
import type { Locator, Page } from '@playwright/test';

const klick = async (l: Locator) => {
  await l.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await l.click();
};
const keinSeitwaertsScroll = async (seite: Page) =>
  expect(await seite.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

async function figurMitPfeilen(api: Parameters<Parameters<typeof test>[1]>[0]['api'], eindeutig: (n: string) => string, lauf: { campaign: { id: string } }) {
  const pfeil = await api.anlegen('spielerin', 'Item', eindeutig('Arrow'), { fields: { 'Item.itemType': 'ammunition', 'Item.rows': ['#'] } });
  const kette = await api.anlegen('spielerin', 'Item', eindeutig('Amulet'), { fields: { 'Item.itemType': 'wondrous item', 'Item.rows': ['#'] } });
  const getragen = await api.anlegen('spielerin', 'Inventory', eindeutig('Carried'), {
    relations: [
      { type: 'holds', to: pfeil.id, props: { gx: 0, gy: 0, tier: 'pack', qty: 20 } },
      { type: 'holds', to: pfeil.id, props: { tier: 'pack', qty: 4, unstowed: true } },
      { type: 'holds', to: kette.id, props: { gx: 2, gy: 0, tier: 'pack' } },
    ],
  });
  const figur = await api.anlegen('spielerin', 'PlayerCharacter', eindeutig('Finch'), { relations: [{ type: 'carries', to: getragen.id }] });
  await api.anlegen('spielerin', 'Statblock', eindeutig('Finch stats'), {
    fields: { 'Statblock.size': 'medium', 'Abilities.str': 12 },
    relations: [{ type: 'belongsTo', to: figur.id }],
  });
  void lauf;
  return { pfeil, kette, figur };
}

test('a stack splits off a number and equal stacks merge, by button and by dragging', async ({ spielerin, api, eindeutig, lauf }, info) => {
  const { pfeil, figur } = await figurMitPfeilen(api, eindeutig, lauf);
  const s = spielerin;
  await s.goto(`/artikel/${figur.id}?tab=gear`);
  const carried = s.getByRole('region', { name: 'Carried' });
  const kachel = carried.locator('.kachel', { hasText: pfeil.name });
  await expect(kachel).toContainText('×20');

  /* Teilen: 5 vom Stapel im Raster ab — sie stehen danach unplatziert in der Liste. */
  await klick(carried.getByRole('button', { name: pfeil.name, exact: true }).first());
  const stapel = carried.getByRole('group', { name: `Stack of ${pfeil.name}` });
  await stapel.getByRole('spinbutton', { name: `How many of ${pfeil.name} to split off` }).fill('5');
  await stapel.getByRole('spinbutton', { name: `How many of ${pfeil.name} to split off` }).blur();
  await klick(stapel.getByRole('button', { name: 'Split' }));
  await expect(kachel).toContainText('×15');
  await expect(carried.locator('.posten > li:has(.nennen)', { hasText: pfeil.name })).toHaveCount(2);

  /* Zusammenführen mit Knopf: die 5 gehen zurück in den Stapel im Raster. */
  const liste = carried.locator('.posten > li:has(.nennen)', { hasText: 'not in the grid' }).filter({ hasText: pfeil.name });
  await klick(liste.getByRole('button', { name: pfeil.name, exact: true }));
  await klick(carried.getByRole('button', { name: new RegExp(`^Merge with ${pfeil.name} ×15 \\(in the grid\\)`) }));
  await expect(kachel).toContainText('×20');
  await expect(carried.locator('.posten > li:has(.nennen)', { hasText: pfeil.name })).toHaveCount(1);

  /* Ziehen: die 4 unverstauten Pfeile auf den Stapel im Raster ziehen. */
  const offen = s.getByRole('region', { name: 'Not stowed' }).locator(`[data-stueck]`, { hasText: pfeil.name });
  await offen.scrollIntoViewIfNeeded();
  const von = (await offen.boundingBox())!;
  await kachel.scrollIntoViewIfNeeded();
  const zu = (await carried.locator('.zelle[data-x="0"][data-y="0"]').boundingBox())!;
  if (info.project.name === 'desktop') {
    await s.mouse.move(von.x + von.width / 2, von.y + von.height / 2);
    await s.mouse.down();
    await s.mouse.move(von.x + 30, von.y + 30, { steps: 4 });
    await s.mouse.move(zu.x + zu.width / 2, zu.y + zu.height / 2, { steps: 8 });
    await s.mouse.up();
    await expect(kachel).toContainText('×24');
    await expect(s.getByRole('region', { name: 'Not stowed' })).toHaveCount(0);
  }
  await keinSeitwaertsScroll(s);
});

test('shoulders, armor and legs share one row, one necklace by default, and the grid is big enough on a phone', async ({ spielerin, api, eindeutig, lauf }, info) => {
  const { figur } = await figurMitPfeilen(api, eindeutig, lauf);
  const s = spielerin;
  await s.goto(`/artikel/${figur.id}?tab=gear`);
  const koerper = s.getByRole('region', { name: 'Body' });
  await expect(koerper).toBeVisible();
  const zeile = koerper.locator('[data-zeile="shoulders"]');
  await expect(zeile.locator('[data-gruppe]')).toHaveCount(3);
  const ys = await Promise.all(['shoulders', 'armor', 'legs'].map(async (k) => Math.round((await zeile.locator(`[data-gruppe="${k}"]`).boundingBox())!.y)));
  expect(new Set(ys).size).toBe(1);
  await expect(koerper.locator('[data-gruppe="neck"] .kplatz')).toHaveCount(1);

  /* Am Telefon misst eine Zelle mindestens 34 px — vorher rund 30. */
  const zelle = (await s.getByRole('region', { name: 'Carried' }).locator('.zelle').first().boundingBox())!;
  console.log(`${info.project.name}: cell ${zelle.width.toFixed(1)} px`);
  if (info.project.name === 'phone') expect(zelle.width).toBeGreaterThanOrEqual(34);
  await keinSeitwaertsScroll(s);
});

/* Ein PNG mit einem Pixel — genug, damit der Server es als Bild liest. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

/**
 * **Bilder per Name zuweisen** (Basil, 01.12.2026): das Bild kommt als
 * Beitrag des Inventar-Layers an den Gegenstand — der Gegenstand selbst
 * bleibt, wie er ist — und die Spielerin sieht es im Raster.
 */
test('uploaded images go to the items of the same name as inventory images', async ({ verwaltung, spielerin, api, eindeutig, lauf }) => {
  const admin = await api.als('verwaltung');
  expect((await admin.post(`/api/campaigns/${lauf.campaign.id}/layers/ly_rs_inventory`)).ok()).toBeTruthy();
  const name = eindeutig('Salt');
  const salz = await api.anlegen('verwaltung', 'Item', name, { fields: { 'Item.rows': ['#'], 'Status.status': 'ready' } });
  const getragen = await api.anlegen('spielerin', 'Inventory', eindeutig('Carried'), {
    relations: [{ type: 'holds', to: salz.id, props: { gx: 0, gy: 0, tier: 'pack' } }],
  });
  const figur = await api.anlegen('spielerin', 'PlayerCharacter', eindeutig('Wick'), { relations: [{ type: 'carries', to: getragen.id }] });

  await verwaltung.goto('/images');
  await verwaltung.locator('input[type=file][multiple]').setInputFiles([{ name: `${name.replace(/ /g, '-')}-Basis.png`, mimeType: 'image/png', buffer: PNG }]);
  const stand = verwaltung.getByRole('status', { name: 'Upload progress' });
  await expect(stand).toContainText('1 of 1 uploaded');
  await klick(stand.getByRole('button', { name: 'Assign 1 to items…' }));
  const dialog = verwaltung.getByRole('dialog', { name: 'Assign images to items' });
  await expect(dialog).toContainText('1 of 1 have an item');
  await klick(dialog.getByRole('button', { name: 'Assign 1' }));
  await expect(verwaltung.getByText(/Assigned 1 image in /)).toBeVisible();

  /* Der Gegenstand liest das Bild, gespeichert ist es an ihm nicht. */
  const leser = await api.als('spielerin');
  const e = (await (await leser.get(`/api/entities/${salz.id}`)).json()) as { components: { Item?: { inventoryImage?: string } } };
  expect(e.components.Item?.inventoryImage).toBeTruthy();
  await spielerin.goto(`/artikel/${figur.id}?tab=gear`);
  await expect(spielerin.getByRole('region', { name: 'Carried' }).locator('.stueckbild img')).toHaveCount(1);
});
