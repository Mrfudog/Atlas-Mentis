/**
 * Bildwähler auf dem Telefon (T-369): der Knopf öffnet das ganze
 * Datei-Menü des Systems — **ohne `accept` und ohne `capture`**, denn
 * jedes `accept` aus Bildtypen lässt Android nur die Fotoauswahl zeigen —,
 * ein Bild aus den Dateien geht hoch, und was kein Bild ist, sagt nach der
 * Wahl, was zu tun ist.
 */
import { test, expect } from './hilfen';

/** Ein PNG mit einem Pixel — genug, damit der Server es als Bild liest. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test('the image picker opens the whole file menu and checks after the choice', async ({ leitung, eindeutig }) => {
  await leitung.goto('/images');
  const eingabe = leitung.locator('input[type=file][multiple]');
  await expect(eingabe).toHaveCount(1);
  expect(await eingabe.getAttribute('capture')).toBeNull();
  expect(await eingabe.getAttribute('accept')).toBeNull();

  /* Der Knopf öffnet den Dateiwähler des Systems … */
  const [wahl] = await Promise.all([leitung.waitForEvent('filechooser'), leitung.getByText('Upload images').click()]);
  expect(wahl.isMultiple()).toBe(true);

  /* … eine Datei, die kein Bild ist, und eine HEIC gehen nicht hoch und sagen, was zu tun ist … */
  await wahl.setFiles({ name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') });
  await expect(leitung.getByRole('alert')).toContainText('not a supported image');
  await eingabe.setInputFiles({ name: 'IMG_0001.HEIC', mimeType: 'image/heic', buffer: Buffer.from([0]) });
  await expect(leitung.getByRole('alert')).toContainText('HEIC');

  /* … ein Bild aus den Dateien schon. */
  await eingabe.setInputFiles({ name: `${eindeutig('onedrive')}.png`, mimeType: 'image/png', buffer: PNG });
  await expect(leitung.getByText(/Uploaded 1 image/)).toBeVisible();
});

/**
 * **Mehrere Bilder in eine gewählte Ebene** (Basil, 01.12.): von vielen
 * Dateien kam nur die erste an. Jetzt steht je Datei ihr Stand, eine
 * gescheiterte hält die übrigen nicht auf, und die Ebene wählt man vor
 * dem Hochladen. Danach findet „When & who" sie nach Zeit und Person.
 */
test('several images go up into the chosen layer, file by file, and the filter finds them', async ({ leitung, eindeutig, api }) => {
  await leitung.goto('/images');
  const wahl = leitung.getByRole('combobox', { name: 'Layer for the new images' });
  await expect(wahl).toBeVisible();
  const ziel = await wahl.locator('option').first().getAttribute('value');
  expect(ziel).toBeTruthy();
  await wahl.selectOption(ziel!);

  const a = eindeutig('Salz-Basis');
  const b = eindeutig('Lehm-Basis');
  await leitung.locator('input[type=file][multiple]').setInputFiles([
    { name: `${a}.png`, mimeType: 'image/png', buffer: PNG },
    { name: 'kaputt.png', mimeType: 'image/png', buffer: Buffer.from('kein bild') },
    { name: `${b}.png`, mimeType: 'image/png', buffer: PNG },
  ]);
  const stand = leitung.getByRole('status', { name: 'Upload progress' });
  await expect(stand).toContainText('2 of 3 uploaded, 1 failed');
  await expect(stand.locator('li.failed')).toContainText('kaputt.png');
  await expect(stand.locator('li.done')).toHaveCount(2);
  await expect(leitung.getByRole('button', { name: 'Retry 1 failed' })).toBeVisible();

  /* Beide liegen in der gewählten Ebene. */
  const leser = await api.als('leitung');
  for (const n of [a, b].map((x) => x.replace(/[_-]+/g, ' '))) {
    const r = await leser.get(`/api/list?type=Asset&q=${encodeURIComponent(n)}&limit=5`);
    const z = (await r.json()) as { rows: { name: string; id: string }[] };
    const row = z.rows.find((x) => x.name === n)!;
    expect(row).toBeTruthy();
    const e = (await (await leser.get(`/api/entities/${row.id}`)).json()) as { relations: { type: string; to: string }[] };
    expect(e.relations.filter((r2) => r2.type === 'inLayer').map((r2) => r2.to)).toEqual([ziel]);
  }

  /* When & who: heute hochgeladen, von mir. */
  const filter = leitung.getByRole('complementary', { name: 'Filter images' });
  const faltbar = filter.locator('details.faltbar');
  if (!(await faltbar.evaluate((d) => (d as HTMLDetailsElement).open))) await faltbar.locator('> summary').click();
  const wann = filter.locator('details.facette');
  if (!(await wann.evaluate((d) => (d as HTMLDetailsElement).open))) await wann.locator('> summary').click();
  await wann.getByRole('combobox', { name: 'Added', exact: true }).selectOption({ index: 1 });
  await expect(wann.locator('label.haken').first()).toBeVisible();
  await filter.getByRole('searchbox').fill(a.replace(/[_-]+/g, ' '));
  await expect(leitung.getByRole('list', { name: 'Images' }).locator('li')).toHaveCount(1);
  await wann.locator('label.haken').first().locator('input').check();
  await expect(leitung.getByRole('list', { name: 'Images' }).locator('li')).toHaveCount(1);
});
