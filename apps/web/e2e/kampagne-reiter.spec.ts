/**
 * **Der Reiter Campaign einer Figur** (REQ-346): „People you met" zeigt,
 * wen eine sichtbare Sitzung nennt (`features`), nicht jede sichtbare
 * Kreatur. Vorher stand dort jede Person eines offenen Abenteuerbuchs,
 * alphabetisch und bei sechzig abgeschnitten — die getroffenen fehlten.
 * Leitung und Spielerin sehen die Figur, beide dieselbe Auswahl — die
 * Leitung in der Sicht der Figur, ohne was nur sie sieht (Krentz).
 */
import { test, expect } from './hilfen';

test('People you met lists whom a played session names, not every visible creature', async ({ leitung, spielerin, api, lauf, eindeutig }) => {
  const getroffen = await api.anlegen('leitung', 'Creature', eindeutig('Mara'), { fields: { 'Status.status': 'ready' } });
  const fremd = await api.anlegen('leitung', 'Creature', eindeutig('Quill'), { fields: { 'Status.status': 'ready' } });
  /* Nur für die Leitung, obwohl die Sitzung sie nennt — wie Krentz. */
  const geheim = await api.anlegen('leitung', 'Creature', eindeutig('Krell'), { fields: { 'Status.status': 'ready', 'Visibility.audience': 'gm' } });
  await api.anlegen('leitung', 'Session', eindeutig('Evening'), {
    fields: { 'Status.status': 'ready' },
    relations: [
      { type: 'features', to: getroffen.id },
      { type: 'features', to: geheim.id },
    ],
  });

  for (const seite of [spielerin, leitung]) {
    await seite.goto(`/artikel/${lauf.figur.id}`);
    await seite.getByRole('tab', { name: 'Campaign' }).click();
    const reiter = seite.locator('section[aria-label="Campaign"]');
    await reiter.getByRole('button', { name: /People you met/ }).click();
    await expect(reiter.getByRole('link', { name: getroffen.name })).toBeVisible();
    await expect(reiter.getByRole('link', { name: fremd.name })).toHaveCount(0);
    /* Auch die Leitung sieht im Reiter die Sicht der Figur (REQ-346). */
    await expect(reiter.getByRole('link', { name: geheim.name })).toHaveCount(0);
  }
});
