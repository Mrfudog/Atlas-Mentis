/**
 * **Die Hand** (REQ-398, Auftrag der Leitung vom 30.11.2026): ein
 * Werkzeug ohne Wirkung. Auf dem Board und auf der Karte schiebt Ziehen nur
 * die Ansicht, das Rad zoomt — gewählt, verschoben oder geschrieben wird
 * nichts. Leertaste gedrückt: die Hand für einen Moment. Für Leitung und
 * Spielerin.
 */
import type { Page } from '@playwright/test';
import { test, expect } from './hilfen';

/** Zählt, was die Seite schreiben will — jede Anfrage an die API ausser GET. */
function schreibzaehler(seite: Page): { anzahl: () => number; urls: string[] } {
  const urls: string[] = [];
  seite.on('request', (r) => {
    if (r.method() === 'GET' || !r.url().includes('/api/')) return;
    /* Gesehen-Stand und Einstellungen des Kontos sind keine Änderung am Board. */
    if (/\/api\/me\b|\/api\/live/.test(r.url())) return;
    urls.push(`${r.method()} ${r.url()}`);
  });
  return { anzahl: () => urls.length, urls };
}

async function ziehen(seite: Page, von: { x: number; y: number }, dx: number, dy: number): Promise<void> {
  await seite.mouse.move(von.x, von.y);
  await seite.mouse.down();
  await seite.mouse.move(von.x + dx / 2, von.y + dy / 2, { steps: 6 });
  await seite.mouse.move(von.x + dx, von.y + dy, { steps: 6 });
  await seite.mouse.up();
}

test('the hand on a board: pans and zooms, selects and writes nothing — for GM and player', async ({ leitung, spielerin, api, eindeutig }) => {
  const notiz = eindeutig('Look here');
  const brett = await api.anlegen('leitung', 'Board', eindeutig('Board'), {
    fields: {
      'Status.status': 'ready',
      'Board.shapes': [{ id: 'sh-hand-1', kind: 'text', x: 240, y: 240, w: 320, h: 120, z: 1, text: notiz }],
    },
  });

  for (const seite of [leitung, spielerin]) {
    const schreibt = schreibzaehler(seite);
    await seite.goto(`/boards/${brett.id}`);
    const buehne = seite.locator('.buehne').first();
    const text = buehne.getByText(notiz);
    await expect(text).toBeVisible();

    const hand = seite.getByRole('button', { name: 'Hand', exact: true });
    await hand.click();
    await expect(hand).toHaveAttribute('aria-pressed', 'true');
    await expect(buehne).toHaveClass(/\bhand\b/);

    /* Ziehen auf dem Text schiebt die Ansicht — der Text bleibt, wo er liegt, und ist nicht gewählt. */
    const lageVorher = await text.evaluate((el) => (el.closest('.form') as HTMLElement).style.left);
    const box = await text.boundingBox();
    if (!box) throw new Error('Der Text hat keine Lage.');
    await ziehen(seite, { x: box.x + 40, y: box.y + 20 }, -120, -80);
    await expect.poll(() => buehne.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    expect(await text.evaluate((el) => (el.closest('.form') as HTMLElement).style.left)).toBe(lageVorher);
    await expect(seite.getByRole('group', { name: 'Selected element' })).toHaveCount(0);

    /* Das Rad zoomt mit der Hand auch ohne Strg. */
    const zoom = seite.getByRole('group', { name: 'Zoom' });
    const vorher = await zoom.innerText();
    const mitte = await buehne.boundingBox();
    await seite.mouse.move(mitte!.x + mitte!.width / 2, mitte!.y + mitte!.height / 2);
    await seite.mouse.wheel(0, -120);
    await expect.poll(() => zoom.innerText()).not.toBe(vorher);

    expect(schreibt.urls).toEqual([]);
  }
});

test('Space holds the hand for a moment and gives the tool back', async ({ leitung, api, eindeutig }) => {
  const brett = await api.anlegen('leitung', 'Board', eindeutig('Board'), {
    fields: { 'Status.status': 'ready' },
  });
  const schreibt = schreibzaehler(leitung);
  await leitung.goto(`/boards/${brett.id}`);
  const buehne = leitung.locator('.buehne').first();
  await expect(buehne).toBeVisible();

  const textWerkzeug = leitung.getByRole('button', { name: 'Text', exact: true });
  await textWerkzeug.click();
  /* Der Fokus auf der Leinwand, nicht auf dem Knopf — dort drückte die Leertaste ihn. */
  await buehne.focus();
  await leitung.keyboard.down(' ');
  await expect(buehne).toHaveClass(/\bhand\b/);
  const box = await buehne.boundingBox();
  await ziehen(leitung, { x: box!.x + 200, y: box!.y + 200 }, -100, -60);
  await leitung.keyboard.up(' ');
  await expect(buehne).not.toHaveClass(/\bhand\b/);
  await expect(textWerkzeug).toHaveAttribute('aria-pressed', 'true');
  /* Der Zug mit gehaltener Leertaste legte keinen Text an. */
  await expect(buehne.locator('.form')).toHaveCount(0);
  expect(schreibt.urls).toEqual([]);

  /* H wählt die Hand, Esc gibt Select zurück. */
  await buehne.focus();
  await leitung.keyboard.press('h');
  await expect(leitung.getByRole('button', { name: 'Hand', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await leitung.keyboard.press('Escape');
  await expect(leitung.getByRole('button', { name: 'Select', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('the hand on a map: dragging over a token pans, the token stays and nothing is saved', async ({ leitung, api, eindeutig }) => {
  const wache = await api.anlegen('leitung', 'Creature', eindeutig('Guard'), {
    fields: { 'Status.status': 'ready' },
  });
  const bild = await api.bild('leitung', eindeutig('yard'));
  const vorlage = await api.anlegen('leitung', 'Map', eindeutig('Yard'), {
    fields: { 'Status.status': 'ready', 'Image.image': bild, 'Map.gridSize': 40 },
    relations: [{ type: 'marker', to: wache.id, props: { x: 0.3, y: 0.3 } }],
  });
  const sitzung = await api.anlegen('leitung', 'Session', eindeutig('Session'), {
    fields: { 'Status.status': 'ready' },
  });
  const genommen = await (await api.als('leitung')).post('/api/play/take', { data: { session: sitzung.id, map: vorlage.id } });
  expect(genommen.ok()).toBe(true);

  await leitung.goto(`/play?session=${sitzung.id}`);
  const marke = leitung.getByRole('button', { name: wache.name, exact: true });
  await expect(marke).toBeVisible();
  /* Hineinzoomen, damit es etwas zu schieben gibt. */
  await leitung.getByRole('button', { name: 'Zoom in' }).first().click();
  await leitung.getByRole('button', { name: 'Zoom in' }).first().click();

  const hand = leitung.getByRole('button', { name: 'Hand', exact: true });
  await hand.click();
  await expect(hand).toHaveAttribute('aria-pressed', 'true');

  const schreibt = schreibzaehler(leitung);
  const lageVorher = await marke.getAttribute('style');
  const buehne = leitung.locator('.buehne').first();
  const scrollVorher = await buehne.evaluate((el) => el.scrollLeft + el.scrollTop);
  const box = await marke.boundingBox();
  if (!box) throw new Error('Der Token hat keine Lage.');
  await ziehen(leitung, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, 90, 70);
  /* Auch ein Antippen tut nichts: keine Kurzansicht. */
  await leitung.mouse.click(box.x + box.width / 2 + 90, box.y + box.height / 2 + 70);

  await expect.poll(() => buehne.evaluate((el) => el.scrollLeft + el.scrollTop)).not.toBe(scrollVorher);
  expect(await marke.getAttribute('style')).toBe(lageVorher);
  await expect(leitung.getByRole('link', { name: 'Open article' })).toHaveCount(0);
  expect(schreibt.urls).toEqual([]);
});
