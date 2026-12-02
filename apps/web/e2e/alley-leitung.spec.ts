/**
 * **Die Taverne im Spiel ändern** (REQ-410): die
 * Leitung setzt Werte der Taverne direkt in Play › Alley und verwaltet
 * das Personal — einen bestehenden NSC suchen und zuweisen, einen neuen
 * anlegen, Stufe ändern, entfernen. Die Spielerin sieht dieselbe Taverne
 * ohne Eingaben. Erfundene Artikel, keine Texte der Kampagne.
 */
import { test, expect } from './hilfen';

test('Alley: the GM changes the tavern values and the staff in play; the player only reads', async ({ leitung, spielerin, api, eindeutig }) => {
  const fertig = { 'Status.status': 'ready' };
  const strasse = await api.anlegen('leitung', 'Place', eindeutig('Brass Row'), { fields: fertig });
  const taverne = await api.anlegen('leitung', 'Tavern', eindeutig('The Brass Cup'), {
    fields: { ...fertig, 'Tavern.drinks': 1, 'Tavern.cook': 1, 'Tavern.reputation': 10 },
    relations: [{ type: 'partOf', to: strasse.id, props: { rank: 1 } }],
  });
  const bekannt = await api.anlegen('leitung', 'Creature', eindeutig('Wenna Quill'), { fields: { ...fertig, 'Creature.kind': 'npc' } });
  const neuName = eindeutig('Tobin Ale');

  await leitung.goto(`/play/alley?place=${strasse.id}`);
  await expect(leitung.getByRole('region', { name: 'Tavern' })).toContainText(taverne.name);

  /* Werte: Getränke von 1 auf 3 — der Abend rechnet am Server neu. Gasse 0 → Ansehen 1; Verpflegung 1 + 3 = 4. */
  const werte = leitung.getByRole('form', { name: 'Set the tavern values' });
  const abend = leitung.locator('.wert.gold dd');
  await expect(abend).toHaveText(/^\s*2\s*gp\s*$/);
  await werte.getByRole('spinbutton', { name: /Drinks/ }).fill('3');
  await werte.getByRole('spinbutton', { name: /Drinks/ }).press('Tab');
  await expect(leitung.getByRole('status').filter({ hasText: 'Drinks saved' })).toBeVisible();
  await expect(abend).toHaveText(/^\s*4\s*gp\s*$/);

  /* Ein Wert ausserhalb der Spanne: abgewiesen mit dem, was zu tun ist. */
  await werte.getByRole('spinbutton', { name: /Cook/ }).fill('9');
  await werte.getByRole('spinbutton', { name: /Cook/ }).press('Tab');
  await expect(leitung.getByRole('alert')).toContainText('within its range');

  /* Personal: einen bestehenden NSC suchen und zuweisen. */
  const personal = leitung.getByRole('region', { name: 'Staff' });
  await personal.getByText('+ Add staff').click();
  await personal.getByRole('searchbox').fill(bekannt.name.slice(0, 8));
  await personal.getByRole('button', { name: new RegExp(bekannt.name) }).click();
  await personal.getByLabel('Role', { exact: true }).fill('cook');
  await personal.getByLabel('Level', { exact: true }).selectOption('3');
  await personal.getByRole('button', { name: 'Add to staff' }).click();
  await expect(personal.getByRole('link', { name: bekannt.name })).toBeVisible();
  /* Der beste Koch (3) hebt die Rezeptstufe über die von Hand (1). Die genaue
     Zahl prüft der Integrationstest: eine Figur in der Downtime „cook" aus
     einem parallelen Lauf kocht hier eine Stufe besser mit. */
  await expect(abend).not.toHaveText(/^\s*4\s*gp\s*$/);

  /* Einen neuen NSC anlegen und zuweisen. */
  await personal.getByText('+ Add staff').click();
  await personal.getByRole('radio', { name: 'New NPC' }).check();
  await personal.getByLabel('Name', { exact: true }).fill(neuName);
  await personal.getByLabel('Role', { exact: true }).fill('server');
  await personal.getByRole('button', { name: 'Create and add' }).click();
  await expect(personal.getByRole('link', { name: neuName })).toBeVisible();

  /* Stufe ändern und entfernen. */
  await personal.getByRole('combobox', { name: `Level of ${bekannt.name}` }).selectOption('1');
  await expect(personal.locator(`[data-id="${bekannt.id}"]`)).toContainText('gp');
  await expect(personal.getByRole('combobox', { name: `Level of ${bekannt.name}` })).toHaveValue('1');
  await personal.getByRole('button', { name: `Remove ${neuName} from the staff` }).click();
  await expect(personal.getByRole('link', { name: neuName })).toHaveCount(0);

  /* Die Spielerin: dieselbe Taverne, ohne Eingaben. */
  await spielerin.goto(`/play/alley?place=${strasse.id}`);
  await expect(spielerin.getByRole('region', { name: 'Staff' })).toContainText(bekannt.name);
  await expect(spielerin.getByRole('form', { name: 'Set the tavern values' })).toHaveCount(0);
  await expect(spielerin.getByRole('button', { name: /Remove .* from the staff/ })).toHaveCount(0);
  await expect(spielerin.getByText('+ Add staff')).toHaveCount(0);
});
