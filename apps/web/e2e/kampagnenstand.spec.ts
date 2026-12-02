/**
 * **Der Stand der Kampagne in Play** (REQ-411, REQ-412): die Leitung
 * sieht die Leiste „Campaign state" mit aktueller Sitzung, Modus und
 * „Boards in Play"; ein weiteres Board steht danach auf ihrer Bühne
 * (Marke GM) und lässt sich zeigen. Die Spielerin bekommt weder die
 * Leiste noch das Board.
 *
 * **Was dieser Spec nicht setzt:** die aktuelle Sitzung und den Modus
 * „Prep" — beide gelten für die ganze Testkampagne, und die übrigen Specs
 * laufen parallel darin. Das prüfen die Integrationstests
 * (`apps/server/test/spieltisch.test.ts`). Boards kommen einzeln dazu und
 * gehen einzeln weg (`addBoard`/`removeBoard`), damit desktop und phone
 * einander nicht überschreiben. Erfundene Artikel.
 */
import { test, expect } from './hilfen';

test('Play: the GM’s campaign state bar adds a board to the stage; the player gets neither bar nor board', async ({ leitung, spielerin, api, lauf, eindeutig }) => {
  const fertig = { 'Status.status': 'ready' };
  const brett = await api.anlegen('leitung', 'Board', eindeutig('Prep wall'), { fields: fertig });
  const gm = await api.als('leitung');

  try {
    await leitung.goto('/play');
    const stand = leitung.getByRole('region', { name: 'Campaign state' });
    await expect(stand).toBeVisible();
    /* Zugeklappt eine Zeile; aufklappen. */
    await stand.locator('summary').first().click();
    await expect(stand.getByRole('combobox', { name: 'Current session' })).toBeVisible();

    /* Der Modus steht zur Wahl; gesetzt wird er hier nicht (siehe oben). */
    await expect(stand.getByRole('group', { name: 'Mode' }).getByRole('button')).toHaveCount(2);

    /* Ein weiteres Board für die Leitung. */
    await stand.getByText('Boards in Play').click();
    await stand.getByRole('searchbox', { name: 'Search a board' }).fill(brett.name);
    await stand.getByRole('button', { name: `+ ${brett.name}` }).click();
    await expect(stand.getByRole('link', { name: brett.name })).toBeVisible();
    const buehne = leitung.getByRole('navigation', { name: 'On the stage' });
    await buehne.getByRole('button', { name: new RegExp(brett.name) }).click();
    await expect(buehne.getByRole('button', { name: new RegExp(brett.name) })).toHaveAttribute('aria-pressed', 'true');

    /* Die Spielerin: kein Stand, kein Board der Leitung. */
    await spielerin.goto('/play');
    await expect(spielerin.getByRole('heading', { name: /Play/, level: 1 })).toBeVisible();
    await expect(spielerin.getByRole('region', { name: 'Campaign state' })).toHaveCount(0);
    await expect(spielerin.getByText(brett.name)).toHaveCount(0);

    /* Wieder herausnehmen. */
    await stand.getByRole('button', { name: `Take ${brett.name} out of Play` }).click();
    await expect(stand.getByRole('link', { name: brett.name })).toHaveCount(0);
  } finally {
    /* Aufräumen: die Testkampagne wie vorher, für die parallelen Specs. */
    await gm.put(`/api/campaigns/${lauf.campaign.id}/state`, { data: { removeBoard: brett.id } });
  }
});
