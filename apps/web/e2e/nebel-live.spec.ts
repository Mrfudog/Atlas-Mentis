/**
 * **Aufdecken, während die Spielerin zuschaut** (#541): die Leitung deckt
 * auf der Karte im Spiel eine Fläche auf. Bei der Spielerin kommt das über
 * den Live-Kanal an — und die Karte darf dabei nicht ganz verdeckt werden.
 * Bis #541 trug der neue Nebelstand (`fog=`) eine neue Bildadresse, die
 * Karte mass neu und stand bis zum Laden des neuen Bildes ganz im Nebel.
 * Erfundene Artikel.
 */
import { test, expect } from './hilfen';

test('a reveal reaches the player without covering the whole map', async ({ leitung, spielerin, api, eindeutig }) => {
  const bild = await api.bild('leitung', eindeutig('crypt'));
  const vorlage = await api.anlegen('leitung', 'Map', eindeutig('Crypt'), {
    fields: { 'Status.status': 'ready', 'Image.image': bild, 'Map.kind': 'battle', 'Map.fog': true },
  });
  const sitzung = await api.anlegen('leitung', 'Session', eindeutig('Session'), { fields: { 'Status.status': 'ready' } });
  const gm = await api.als('leitung');
  const genommen = await gm.post('/api/play/take', { data: { session: sitzung.id, map: vorlage.id } });
  expect(genommen.ok(), await genommen.text()).toBe(true);
  const instanz = ((await genommen.json()) as { map: string }).map;
  await api.setzen('leitung', instanz, { Map: { released: true } });

  /* Die Leitung schaut mit: so ist sie auch am Tisch. */
  await leitung.goto(`/play?session=${sitzung.id}`);
  await expect(leitung.locator('.innen.gemessen').first()).toBeVisible();

  await spielerin.goto(`/play?session=${sitzung.id}`);
  const grund = spielerin.locator('img.blatt.grund');
  await expect(grund).toHaveAttribute('src', /\/api\/maps\/.+\/image\?sheet=__base&fog=/);
  await expect(spielerin.locator('.innen.gemessen').first()).toBeVisible();
  const vorher = await grund.getAttribute('src');

  /* Ab jetzt merken, ob die Karte je ganz verdeckt oder ungemessen dasteht. */
  await spielerin.evaluate(() => {
    const w = window as unknown as { __ganz: boolean };
    w.__ganz = false;
    const pruefe = () => {
      if (document.querySelector('.nebel.ganz') || !document.querySelector('.innen.gemessen')) w.__ganz = true;
    };
    new MutationObserver(pruefe).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  });

  /* Die Leitung deckt die linke Hälfte auf — wie ein Zug mit dem Werkzeug, nur über die Route. */
  await api.setzen('leitung', instanz, { Map: { reveal: [{ id: 'r1', kind: 'rect', x: 0, y: 0, w: 0.5, h: 1 }] } });

  /* Der Live-Kanal bringt den neuen Stand: ein neuer Nebelstempel im Bild. */
  await expect.poll(() => grund.getAttribute('src'), { timeout: 15_000 }).not.toBe(vorher);
  await expect
    .poll(() => grund.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth))
    .toBeGreaterThan(0);
  expect(await spielerin.evaluate(() => (window as unknown as { __ganz: boolean }).__ganz)).toBe(false);
});
