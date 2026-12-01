/**
 * **Vorgabe je Art und Freigabe je Ebene** (REQ-405): ein Statblock der
 * Leitung ist für die Spielerin nicht da — weder als Seite noch in der
 * Liste —, die Leitung sieht ihn; und in Campaign › Visibility steht an
 * der Zeile der Kampagnenebene die Wahl Loaded · Released · All.
 * Geklickt wird sie hier nicht: die Testkampagne teilen alle Specs.
 */
import { test, expect } from './hilfen';

test('a GM statblock stays with the GM; layers offer Loaded, Released, All', async ({ leitung, spielerin, api, eindeutig }) => {
  const sb = await api.anlegen('leitung', 'Statblock', eindeutig('Ogre stats'), { fields: { 'Status.status': 'ready' } });

  await spielerin.goto(`/artikel/${sb.id}`);
  await expect(spielerin.getByRole('heading', { name: sb.name })).toHaveCount(0);
  const liste = await (await api.als('spielerin')).get(`/api/list?type=Statblock&q=${encodeURIComponent(sb.name)}`);
  expect(((await liste.json()) as { rows: unknown[] }).rows).toHaveLength(0);

  await leitung.goto(`/artikel/${sb.id}`);
  await expect(leitung.getByRole('heading', { name: sb.name }).first()).toBeVisible();

  await leitung.goto('/campaign?tab=visibility');
  const wahl = leitung.getByRole('group', { name: /^Release of / }).first();
  await expect(wahl).toBeVisible();
  for (const stufe of ['Loaded', 'Released', 'All']) await expect(wahl.getByRole('button', { name: stufe, exact: true })).toBeVisible();
});
