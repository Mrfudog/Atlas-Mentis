/**
 * Die Inventaransicht nach dem Design (docs/design/Inventory.dc.html,
 * REQ-064, REQ-065, REQ-183): Figur mit Tragraster und Rucksack, Gruppe mit
 * eigener Truhe. Die Stücke stehen im Raster als Kachel mit Namen, jeder
 * Bereich ist eine Karte mit Kopf, leere Bereiche sagen, was zu tun ist,
 * und ein Stück wandert mit einem Knopf von der Figur zur Gruppe.
 * Eigene kleine Testartikel, keine Regelwerksdaten.
 *
 * Mit `INV_BILDER=<ordner>` legt der Lauf Bildschirmfotos dort ab (Bericht
 * im Pull Request).
 */
import { test, expect } from './hilfen';
import type { Locator, Page } from '@playwright/test';

const keinSeitwaertsScroll = async (seite: Page) =>
  expect(await seite.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

const klick = async (l: Locator) => {
  await l.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await l.click();
};

const bild = async (seite: Page, name: string, projekt: string) => {
  const ordner = process.env['INV_BILDER'];
  if (ordner) await seite.screenshot({ path: `${ordner}/${projekt}-${name}.png`, fullPage: true });
};
/* Nur die Bereiche (Carried und Behälter) — für den Vergleich vorher/nachher. */
const bereiche = async (seite: Page, name: string, projekt: string) => {
  const ordner = process.env['INV_BILDER'];
  if (!ordner) return;
  /* Klebende Leisten (Kopf der Figur, Tischleiste) lägen sonst über dem Ausschnitt. */
  await seite.evaluate(() => {
    document.querySelectorAll<HTMLElement>('body *').forEach((e) => {
      if (['sticky', 'fixed'].includes(getComputedStyle(e).position)) e.style.position = 'static';
    });
  });
  await seite.locator('.bereiche.an').first().screenshot({ path: `${ordner}/${projekt}-${name}-bereiche.png` });
};

test('the inventory reads like the design and moves a piece from figure to party', async ({ leitung, spielerin, api, eindeutig, lauf }, info) => {
  const projekt = info.project.name;
  /* Was die Leitung anlegt, sieht die Spielerin erst fertig (D72). */
  const fertig = { 'Status.status': 'ready' };
  const item = (name: string, rows: string[], typ = 'adventuring gear', mehr: Record<string, unknown> = {}) =>
    api.anlegen('spielerin', 'Item', eindeutig(name), { fields: { 'Item.itemType': typ, 'Item.rows': rows, ...mehr } });

  const bogen = await item('Shortbow', ['###'], 'ranged weapon');
  const seil = await item('Rope', ['#', '#']);
  const rationen = await item('Rations', ['##', '##']);
  const kerzen = await item('Candles', ['##']);
  const ruestung = await item('Leather Armor', ['##', '##'], 'light armor');

  const rucksackInnen = await api.anlegen('spielerin', 'Inventory', eindeutig('Backpack inside'), {
    relations: [{ type: 'holds', to: kerzen.id, props: { gx: 0, gy: 0, tier: 'pack' } }],
  });
  const rucksack = await api.anlegen('spielerin', 'Item', eindeutig('Backpack'), {
    fields: { 'Item.itemType': 'adventuring gear', 'Item.rows': ['##', '##'] },
    relations: [{ type: 'carries', to: rucksackInnen.id }],
  });

  const getragen = await api.anlegen('spielerin', 'Inventory', eindeutig('Carried'), {
    relations: [
      { type: 'holds', to: bogen.id, props: { gx: 0, gy: 0, tier: 'pack' } },
      { type: 'holds', to: rationen.id, props: { gx: 0, gy: 1, tier: 'pack' } },
      { type: 'holds', to: seil.id, props: { gx: 2, gy: 1, tier: 'pack' } },
      { type: 'holds', to: rucksack.id, props: { gx: 0, gy: 3, tier: 'pack' } },
      { type: 'holds', to: ruestung.id, props: { tier: 'worn', slot: 'armor' } },
    ],
  });

  /* Die Gruppe mit leerer Truhe — der leere Zustand steht im Bericht. */
  const truhe = await api.anlegen('leitung', 'Inventory', eindeutig('Party chest'), { fields: fertig });
  const gruppe = await api.anlegen('leitung', 'Party', eindeutig('Mistfingers'), {
    fields: fertig,
    relations: [
      { type: 'partyOf', to: lauf.campaign.id },
      { type: 'carries', to: truhe.id },
    ],
  });
  const figur = await api.anlegen('spielerin', 'PlayerCharacter', eindeutig('Rook'), {
    relations: [
      { type: 'carries', to: getragen.id },
      { type: 'memberOfParty', to: gruppe.id },
    ],
  });
  await api.anlegen('spielerin', 'Statblock', eindeutig('Rook stats'), {
    fields: { 'Statblock.size': 'small', 'Abilities.str': 14 },
    relations: [{ type: 'belongsTo', to: figur.id }],
  });

  const s = spielerin;
  await s.goto(`/artikel/${figur.id}?tab=gear`);
  const carried = s.getByRole('region', { name: 'Carried' });
  await expect(carried).toContainText(bogen.name);
  await expect(s.getByRole('region', { name: rucksack.name })).toContainText(kerzen.name);
  await bereiche(s, 'figur', projekt);

  /* Ein Stück ist eine Kachel mit seinem Namen, keine Kürzel in Feldern. */
  await expect(carried.locator('.kachel', { hasText: bogen.name })).toHaveCount(1);
  await expect(carried.locator('.kachel', { hasText: rationen.name })).toHaveCount(1);
  await expect(carried.locator('.kurz')).toHaveCount(0);
  /* Der Kopf zählt; im Behälter steht die Regel nicht noch einmal. */
  await expect(carried.locator('.bkopf .zahl')).toHaveText('5 items');
  await expect(s.getByRole('region', { name: rucksack.name }).locator('.regel')).toHaveCount(0);
  await bild(s, 'figur', projekt);

  /* Die Truhe der Gruppe ist leer und sagt, wie etwas hineinkommt. */
  await s.goto(`/artikel/${gruppe.id}`);
  const truheBereich = s.getByRole('region', { name: 'Carried' }).first();
  await expect(truheBereich).toBeVisible();
  await bereiche(s, 'gruppe-leer', projekt);
  await expect(truheBereich.getByRole('note', { name: 'Empty' })).toContainText('Move to');
  await bild(s, 'gruppe-leer', projekt);
  await keinSeitwaertsScroll(s);

  /* Das Seil wandert mit einem Knopf von der Figur zur Gruppe (REQ-183). */
  await s.goto(`/artikel/${figur.id}?tab=gear`);
  await klick(carried.getByRole('button', { name: seil.name, exact: true }));
  const wohin = carried.getByRole('group', { name: `Move ${seil.name} to` });
  await bild(s, 'figur-gewaehlt', projekt);
  await klick(wohin.getByRole('button', { name: `Party: ${gruppe.name}` }));
  await expect(carried.locator('.kachel', { hasText: seil.name })).toHaveCount(0);
  await expect(carried.locator('.bkopf .zahl')).toHaveText('4 items');
  await keinSeitwaertsScroll(s);

  /* Beide Rollen sehen es jetzt in der Truhe, und zwar gleich im Raster —
     nicht „not in the grid" (moveHeld mit freiem Platz). */
  for (const seite of [s, leitung]) {
    await seite.goto(`/artikel/${gruppe.id}`);
    const t = seite.getByRole('region', { name: 'Carried' }).first();
    await expect(t.locator('.kachel', { hasText: seil.name })).toHaveCount(1);
    await expect(t).not.toContainText('not in the grid');
    await expect(t.getByRole('note', { name: 'Empty' })).toHaveCount(0);
  }
  await bild(s, 'gruppe-voll', projekt);
});

/**
 * **Vorsehen und Verschieben** (Basil, 01.12.): seit #487 legte „Party: …"
 * ein Stück gleich in die Truhe; vorher stand es in der Liste der Gruppe,
 * und die Gruppe räumte es ein. Beides gibt es jetzt: „Party: …" legt an
 * den ersten freien Platz, „Set aside" gibt es der Gruppe ohne Platz.
 */
test('a piece can be set aside for the party without a place, or moved into its chest', async ({ leitung, spielerin, api, eindeutig, lauf }) => {
  const fertig = { 'Status.status': 'ready' };
  const item = (name: string, rows: string[]) =>
    api.anlegen('spielerin', 'Item', eindeutig(name), { fields: { 'Item.itemType': 'adventuring gear', 'Item.rows': rows } });
  const fackel = await item('Torch', ['#']);
  const seil = await item('Rope', ['#', '#']);
  const getragen = await api.anlegen('spielerin', 'Inventory', eindeutig('Carried'), {
    relations: [
      { type: 'holds', to: fackel.id, props: { gx: 0, gy: 0, tier: 'pack' } },
      { type: 'holds', to: seil.id, props: { gx: 1, gy: 0, tier: 'pack' } },
    ],
  });
  const truhe = await api.anlegen('leitung', 'Inventory', eindeutig('Party chest'), { fields: fertig });
  const gruppe = await api.anlegen('leitung', 'Party', eindeutig('Lanterns'), {
    fields: fertig,
    relations: [
      { type: 'partyOf', to: lauf.campaign.id },
      { type: 'carries', to: truhe.id },
    ],
  });
  const figur = await api.anlegen('spielerin', 'PlayerCharacter', eindeutig('Wren'), {
    relations: [
      { type: 'carries', to: getragen.id },
      { type: 'memberOfParty', to: gruppe.id },
    ],
  });
  await api.anlegen('spielerin', 'Statblock', eindeutig('Wren stats'), {
    fields: { 'Statblock.size': 'medium', 'Abilities.str': 12 },
    relations: [{ type: 'belongsTo', to: figur.id }],
  });

  const s = spielerin;
  await s.goto(`/artikel/${figur.id}?tab=gear`);
  const carried = s.getByRole('region', { name: 'Carried' });
  await expect(carried).toContainText(fackel.name);

  /* Die Fackel nur vorsehen: sie geht der Gruppe ohne Platz. */
  await klick(carried.getByRole('button', { name: fackel.name, exact: true }));
  const wohin = carried.getByRole('group', { name: `Move ${fackel.name} to` });
  await expect(wohin.getByRole('button', { name: `Party: ${gruppe.name}` })).toBeVisible();
  await klick(wohin.getByRole('button', { name: `Set aside for ${gruppe.name}` }));
  await expect(carried.locator('.kachel', { hasText: fackel.name })).toHaveCount(0);

  /* Das Seil verschieben: es liegt in der Truhe. */
  await klick(carried.getByRole('button', { name: seil.name, exact: true }));
  await klick(carried.getByRole('group', { name: `Move ${seil.name} to` }).getByRole('button', { name: `Party: ${gruppe.name}` }));
  await expect(carried.locator('.kachel', { hasText: seil.name })).toHaveCount(0);

  /* Beide Rollen sehen an der Gruppe: das Seil im Raster, die Fackel in der Liste, nicht im Raster. */
  for (const seite of [s, leitung]) {
    await seite.goto(`/artikel/${gruppe.id}`);
    const t = seite.getByRole('region', { name: 'Carried' }).first();
    await expect(t.locator('.kachel', { hasText: seil.name })).toHaveCount(1);
    await expect(t.locator('.kachel', { hasText: fackel.name })).toHaveCount(0);
    const zeile = t.locator('.posten > li', { hasText: fackel.name });
    await expect(zeile).toContainText('not in the grid');
    await keinSeitwaertsScroll(seite);
  }
});
