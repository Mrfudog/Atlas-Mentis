/**
 * **Suchen, während am Tisch geschrieben wird** (#539): nach Trefferpunkten
 * führt der Server den Listenindex nach, statt ihn je Konto neu zu bauen.
 * Geprüft wird, was Leitung und Spielerin danach finden: die Kreatur mit den
 * neuen Trefferpunkten weiter, die verborgene weiterhin nur die Leitung, und
 * nach einem neuen Namen den neuen Namen — gesiebt am Server.
 */
import { test, expect } from './hilfen';
import type { Page } from '@playwright/test';

/** Sucht über die Kopfleiste und sagt, ob `name` unter den Treffern steht. */
async function findet(page: Page, text: string, name: string): Promise<boolean> {
  const feld = page.getByRole('combobox', { name: 'Search articles' });
  await page.getByRole('banner').getByRole('button', { name: 'Search', exact: true }).click();
  await expect(feld).toBeVisible();
  /* Erst auf die Antwort warten, dann tippen — sonst ist sie schon vorbei. */
  const antwort = page.waitForResponse((r) => {
    const u = new URL(r.url());
    return u.pathname === '/api/search' && u.searchParams.get('q') === text;
  });
  await feld.fill(text);
  const rows = ((await (await antwort).json()) as { rows: { name: string }[] }).rows.map((r) => r.name);
  const da = rows.includes(name);
  /* Was der Server schickt, steht auch in der Liste. */
  if (da) await expect(page.getByRole('listbox', { name: 'Results' }).getByRole('link', { name, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close search' }).click();
  return da;
}

test('search keeps finding the right articles while hit points change at the table', async ({ leitung, spielerin, api, eindeutig }) => {
  const offen = await api.anlegen('leitung', 'Creature', eindeutig('Gatekeeper'), { fields: { Vitals: { hp: 12 } } });
  const verborgen = await api.anlegen('leitung', 'Creature', eindeutig('Grey watcher'), { fields: { Vitals: { hp: 30 } } });
  await api.setzen('leitung', offen.id, { Status: { status: 'ready' } });
  await api.setzen('leitung', verborgen.id, { Status: { status: 'ready' }, Visibility: { audience: 'gm' } });

  /* Nicht „/": das leitet seit preprod auf das Board der Kampagne um, und
     das Board fängt Klicks und Tasten für sich ab. Die Suche ist auf jeder
     Seite dieselbe. */
  for (const page of [leitung, spielerin]) await page.goto('/compendium');
  expect(await findet(spielerin, offen.name, offen.name)).toBe(true);
  expect(await findet(spielerin, verborgen.name, verborgen.name)).toBe(false);

  /* Am Tisch: Trefferpunkte, mehrmals hintereinander, an beiden. */
  for (const hp of [9, 6, 3]) {
    await api.setzen('leitung', offen.id, { Vitals: { hp } });
    await api.setzen('leitung', verborgen.id, { Vitals: { hp: hp * 2 } });
  }
  expect(await findet(spielerin, offen.name, offen.name)).toBe(true);
  expect(await findet(spielerin, verborgen.name, verborgen.name)).toBe(false);
  expect(await findet(leitung, verborgen.name, verborgen.name)).toBe(true);

  /* Ein neuer Name ist kein Spielstand: gefunden wird der neue. */
  const neu = `${offen.name} of the north gate`;
  await api.setzen('leitung', offen.id, { Identity: { name: neu } });
  expect(await findet(spielerin, neu, neu)).toBe(true);

  /* Die Seite der Kreatur nennt den neuen Stand. */
  const spielerApi = await api.als('spielerin');
  const e = (await (await spielerApi.get(`/api/entities/${offen.id}`)).json()) as { components?: { Vitals?: { hp?: number } } };
  expect(e.components?.Vitals?.hp).toBe(3);
});
