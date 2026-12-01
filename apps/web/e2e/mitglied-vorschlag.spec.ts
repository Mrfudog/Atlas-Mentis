/**
 * **Vorschläge beim Dazunehmen eines Mitglieds** (REQ-241): die Leitung
 * tippt zwei Buchstaben eines Kontos und bekommt es vorgeschlagen — vorher
 * blieb das Feld stumm, und wer den Namen nicht genau wusste, fand nichts.
 */
import { test, expect } from './hilfen';
import { KONTEN } from './stand';

test('adding a member suggests existing accounts', async ({ leitung }) => {
  await leitung.goto('/campaign?tab=members');
  const feld = leitung.getByRole('combobox', { name: 'Add an existing account' });
  await feld.fill('verw');
  /* Die Vorschläge stehen in der Datalist am Feld; der Browser zeigt sie beim Tippen. */
  await expect(leitung.locator('#konto-vorschlaege option')).toHaveAttribute('value', KONTEN.verwaltung);
});
