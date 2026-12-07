/**
 * **Kein Klick geht still verloren** (#540): am Tisch brauchte der Server
 * Sekunden, und solange das Inventar schrieb, warf es jeden weiteren Klick
 * ohne Wort weg — „Ablegen und Ausrüsten gehen nicht mehr“. Hier wird das
 * Speichern künstlich verlangsamt: das Inventar zeigt „Saving…“, ein
 * zweiter Klick sagt, dass er warten muss, und danach geht er. Die
 * Gegenstände sind eigene kleine Testartikel der Spielerin.
 */
import { test, expect } from './hilfen';
import type { Page } from '@playwright/test';

const keinSeitwaertsScroll = async (seite: Page) =>
  expect(await seite.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

test('a click while the inventory saves is announced, not dropped', async ({ spielerin, api, eindeutig }) => {
  const rapier = await api.anlegen('spielerin', 'Weapon', eindeutig('Rapier'), {
    fields: { 'Item.itemType': 'melee weapon', 'Weapon.damage': '1d8' },
  });
  const dolch = await api.anlegen('spielerin', 'Weapon', eindeutig('Dagger'), {
    fields: { 'Item.itemType': 'melee weapon', 'Weapon.damage': '1d4' },
  });
  const inventar = await api.anlegen('spielerin', 'Inventory', eindeutig('Pack'), {
    relations: [
      { type: 'holds', to: rapier.id, props: { gx: 0, gy: 0, tier: 'pack' } },
      { type: 'holds', to: dolch.id, props: { gx: 2, gy: 0, tier: 'pack' } },
    ],
  });
  const figur = await api.anlegen('spielerin', 'PlayerCharacter', eindeutig('Rook'), {
    relations: [{ type: 'carries', to: inventar.id }],
  });

  const s = spielerin;
  const haupt = s.locator('[data-hand="mainHand"]');
  const neben = s.locator('[data-hand="offHand"]');
  const zelle = (x: number) => s.locator(`.raster .zelle[data-x="${x}"][data-y="0"]`);

  await s.goto(`/artikel/${figur.id}?tab=gear`);
  await expect(s.getByRole('region', { name: 'Hands' })).toBeVisible();

  /* Ein langsamer Server: das Schreiben des Inventars dauert. */
  let lass!: () => void;
  const gehalten = new Promise<void>((r) => (lass = r));
  await s.route(`**/api/entities/${inventar.id}`, async (route) => {
    if (route.request().method() === 'PUT') await gehalten;
    await route.continue();
  });

  /* Die Waffe in die Haupthand — das Speichern hängt. */
  await zelle(0).click();
  await haupt.locator('.hstueck').click();
  await expect(s.getByRole('status').filter({ hasText: 'Saving…' })).toBeVisible();

  /* Ein zweiter Klick dazwischen: gesagt, nicht verworfen. */
  await zelle(2).click();
  await neben.locator('.hstueck').click();
  await expect(s.getByRole('alert').filter({ hasText: 'Still saving the last change' })).toBeVisible();

  /* Der Server antwortet: die erste Änderung steht, „Saving…“ geht weg. */
  lass();
  await expect(haupt).toContainText(rapier.name);
  await expect(s.getByRole('status').filter({ hasText: 'Saving…' })).toHaveCount(0);
  await s.unroute(`**/api/entities/${inventar.id}`);

  /* Jetzt geht der zweite Klick. Der Dolch ist vielleicht noch gewählt;
     ein zweites Antippen nähme die Wahl zurück. */
  const stueck = s.getByRole('region', { name: 'Item' });
  if (!(await stueck.getByText(dolch.name).first().isVisible().catch(() => false))) await zelle(2).click();
  await expect(stueck).toContainText('Where it can go');
  await neben.locator('.hstueck').click();
  await expect(neben).toContainText(dolch.name);
  await keinSeitwaertsScroll(s);
});
