/**
 * Karte auf den Tisch (#542, T-289): die Leitung nimmt eine Karte von ihrer
 * Artikelseite aus ins Spiel und wählt auf der Sitzungsseite unter „On the
 * table" eine andere; die Spielerin sieht dort, was auf dem Tisch liegt,
 * aber keine Steuerung — und die Karte erst nach der Freigabe.
 *
 * Jede Prüfung hat ihre eigene Sitzung: die laufende Kampagne ist eine für
 * alle Specs, eine Sitzung je Test hält die Tische auseinander.
 */
import { test, expect } from './hilfen';

test('take into play from the map page and choose a map on the session page', async ({ leitung, spielerin, api, eindeutig }, info) => {
  const bild = await api.bild('leitung', eindeutig('crypt'));
  const gruft = await api.anlegen('leitung', 'Map', eindeutig('Crypt'), { fields: { 'Status.status': 'ready', 'Image.image': bild } });
  const turm = await api.anlegen('leitung', 'Map', eindeutig('Tower'), { fields: { 'Status.status': 'ready', 'Image.image': bild } });
  const sitzung = await api.anlegen('leitung', 'Session', eindeutig('Session'), { fields: { 'Status.status': 'ready' } });

  /* Die Artikelseite der Vorlage: „Take into play" mit Wahl der Sitzung. */
  await leitung.goto(`/artikel/${gruft.id}`);
  /* Unter „Used in" neben der Karte, nicht in ihrer Werkzeugleiste; am
     Telefon im Reiter „Linked here" (Kapitel, T-277). */
  if (info.project.name === 'phone') await leitung.getByRole('tab', { name: /^Linked here/ }).click();
  const gruppe = leitung.getByRole('group', { name: 'Take into play' });
  await expect(gruppe).toBeVisible();
  await gruppe.getByLabel('Session to put the map on').selectOption(sitzung.id);
  await gruppe.getByRole('button', { name: 'Take into play' }).click();
  await expect(gruppe.getByText(`On the table of ${sitzung.name}`)).toBeVisible();
  await expect(gruppe.getByRole('link', { name: 'Open in Play' })).toBeVisible();

  /* Die Sitzungsseite sagt, was auf dem Tisch liegt: im Spiel, nicht freigegeben. */
  await leitung.goto(`/artikel/${sitzung.id}`);
  const tisch = leitung.getByRole('region', { name: 'On the table' });
  await expect(tisch.getByRole('link', { name: gruft.name })).toBeVisible();
  await expect(tisch.getByText('in play', { exact: true })).toBeVisible();
  await expect(tisch.getByText(/not released/)).toBeVisible();

  /* Eine andere Karte wählen: sie geht als Instanz auf den Tisch. */
  await tisch.getByLabel('Put a map on the table').selectOption(turm.id);
  await expect(tisch.getByText(/The map is on the table, in play/)).toBeVisible();
  await expect(tisch.getByRole('link', { name: turm.name })).toBeVisible();

  /* Die Spielerin: kein Wähler, keine Karte, solange nicht freigegeben. */
  await spielerin.goto(`/artikel/${sitzung.id}`);
  const ihrTisch = spielerin.getByRole('region', { name: 'On the table' });
  await expect(ihrTisch).toBeVisible();
  await expect(ihrTisch.getByLabel('Put a map on the table')).toHaveCount(0);
  await expect(ihrTisch.getByText('No map on the table.')).toBeVisible();

  /* Auf der Kartenseite bekommt sie kein „Take into play". */
  await spielerin.goto(`/artikel/${gruft.id}`);
  await expect(spielerin.getByRole('heading', { name: gruft.name }).first()).toBeVisible();
  await expect(spielerin.getByRole('button', { name: 'Take into play' })).toHaveCount(0);
});

/**
 * **Lange Kartennamen machen die Sitzungsseite nicht breiter** (#542): die
 * Wahl unter „On the table" wuchs mit dem längsten Namen, und am Telefon
 * stand die ganze Seite seitlich verschoben — im CI verdeckten danach Reiter
 * und Werkzeugleiste den Knopf „Done" des Boards (sitzung-ablauf.spec).
 */
test('a long map name does not widen the session page', async ({ leitung, api, eindeutig }) => {
  const bild = await api.bild('leitung', eindeutig('wide'));
  await api.anlegen('leitung', 'Map', eindeutig('A map with a very long name that would not fit on any phone screen at all'), {
    fields: { 'Status.status': 'ready', 'Image.image': bild },
  });
  const sitzung = await api.anlegen('leitung', 'Session', eindeutig('Wide session'), { fields: { 'Status.status': 'ready' } });
  await leitung.goto(`/artikel/${sitzung.id}`);
  await expect(leitung.getByRole('combobox', { name: 'Put a map on the table' })).toBeVisible();
  /* Gegen die Breite des Geräts: am Telefon wächst das Layout-Fenster mit
     dem Inhalt mit (`innerWidth` hiesse dann 723). */
  const geraet = leitung.viewportSize()!.width;
  const seite = await leitung.evaluate(() => document.documentElement.scrollWidth);
  expect(seite, `Seite ${seite} px, Gerät ${geraet} px`).toBeLessThanOrEqual(geraet);
});
