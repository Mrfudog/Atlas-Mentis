/**
 * **Handwerk 2** (Leitung 30.11.): ein Rezept gehört jedem Beruf mit seinem
 * Werkzeug; die Leitung bringt der Figur der Spielerin ein Rezept bei und
 * nimmt es wieder; der Reiter Materials listet jedes Material mit seinen
 * Rezepten, für beide Rollen; „?" am Abschnitt führt in genau diesen
 * Abschnitt des Handbuchs, und dort kopiert # den Link.
 * Erfundene Artikel, keine Texte der Kampagne.
 */
import { test, expect } from './hilfen';

test('crafting 2: trades by tool, teaching a recipe, the materials tab and links into the handbook', async ({ leitung, spielerin, api, lauf, eindeutig }) => {
  const fertig = { 'Status.status': 'ready' };
  const werkzeug = eindeutig('Spark kit');
  const beruf = await api.anlegen('leitung', 'Trade', eindeutig('Sparkcraft'), { fields: { ...fertig, 'Trade.tools': [werkzeug] } });
  const zweiter = await api.anlegen('leitung', 'Trade', eindeutig('Lampwright'), { fields: { ...fertig, 'Trade.tools': [werkzeug] } });
  const funke = await api.anlegen('leitung', 'Material', eindeutig('Spark dust'), { fields: { ...fertig, 'Item.rarity': 'rare', 'Material.materialType': 'dust' } });
  const unbenutzt = await api.anlegen('leitung', 'Material', eindeutig('Spare dust'), { fields: { ...fertig, 'Material.materialType': 'dust' } });
  const ziel = await api.anlegen('leitung', 'Item', eindeutig('Spark lamp'), { fields: { ...fertig, 'Item.rarity': 'very rare' } });
  const rezept = await api.anlegen('leitung', 'Recipe', eindeutig('Spark lamp recipe'), {
    fields: { ...fertig, 'Recipe.trade': beruf.name, 'Recipe.tool': werkzeug },
    relations: [{ type: 'needs', to: funke.id, props: { qty: 2 } }, { type: 'yields', to: ziel.id, props: {} }],
  });

  /* Die Leitung: das Rezept steht unter beiden Berufen, niemand kennt es. */
  await leitung.goto('/crafting');
  await leitung.getByRole('searchbox', { name: 'Search recipes' }).fill(rezept.name);
  const liste = leitung.getByRole('region', { name: /Recipes/ });
  const zeile = liste.getByRole('listitem').filter({ hasText: rezept.name });
  await expect(zeile.getByRole('link', { name: beruf.name })).toBeVisible();
  await expect(zeile.getByRole('link', { name: zweiter.name })).toBeVisible();
  await leitung.getByRole('combobox', { name: 'Trade', exact: true }).selectOption(zweiter.id);
  await expect(zeile).toBeVisible();

  /* Beibringen: die Figur der Spielerin kennt es danach. */
  await zeile.getByRole('combobox', { name: `Teach ${rezept.name} to` }).selectOption(lauf.figur.id);
  await expect(zeile).toContainText(`Known by: ${lauf.figur.name}`);
  await spielerin.goto('/crafting');
  await spielerin.getByRole('searchbox', { name: 'Search recipes' }).fill(rezept.name);
  await expect(spielerin.getByRole('region', { name: /Recipes/ }).getByRole('link', { name: rezept.name })).toBeVisible();

  /* Wieder nehmen: für die Spielerin weg. */
  await zeile.getByRole('button', { name: `Take ${rezept.name} back from ${lauf.figur.name}` }).click();
  await expect(zeile).toContainText('Known by: nobody');
  await spielerin.reload();
  await spielerin.getByRole('searchbox', { name: 'Search recipes' }).fill(rezept.name);
  await expect(spielerin.getByRole('region', { name: /Recipes/ }).getByRole('link', { name: rezept.name })).toHaveCount(0);

  /* Der Reiter Materials: Suche, Filter, Rezepte des Materials — auch für die Spielerin. */
  await leitung.getByRole('link', { name: /^Materials/ }).click();
  await expect(leitung).toHaveURL(/tab=materials/);
  await leitung.getByRole('searchbox', { name: 'Search materials' }).fill(funke.name);
  const tabelle = leitung.getByRole('region', { name: /^Materials/ });
  const stoff = tabelle.getByRole('row').filter({ hasText: funke.name });
  await expect(stoff).toContainText('rare');
  await expect(stoff).toContainText(funke.name);
  await expect(stoff.getByRole('link', { name: beruf.name })).toBeVisible();
  await expect(tabelle.getByRole('row').filter({ hasText: unbenutzt.name })).toHaveCount(0);
  await leitung.getByRole('combobox', { name: 'Used in recipes' }).selectOption('unused');
  await leitung.getByRole('searchbox', { name: 'Search materials' }).fill(unbenutzt.name);
  await expect(tabelle.getByRole('row').filter({ hasText: unbenutzt.name })).toHaveCount(1);
  await leitung.getByRole('combobox', { name: 'Used in recipes' }).selectOption('');
  await leitung.getByRole('searchbox', { name: 'Search materials' }).fill(funke.name);
  await stoff.getByRole('button', { name: `Show the recipes that use ${funke.name}` }).click();
  await expect(leitung).not.toHaveURL(/tab=materials/);
  await expect(liste.getByRole('link', { name: rezept.name })).toBeVisible();

  await spielerin.goto('/crafting?tab=materials');
  await spielerin.getByRole('searchbox', { name: 'Search materials' }).fill(funke.name);
  await expect(spielerin.getByRole('region', { name: /^Materials/ }).getByRole('row').filter({ hasText: funke.name })).toBeVisible();

  /* „?" am Abschnitt: genau dieser Abschnitt im Handbuch, und # kopiert seinen Link. */
  await spielerin.getByRole('link', { name: 'Help on materials' }).click();
  await expect(spielerin).toHaveURL(/\/handbook#page-crafting--materials$/);
  const abschnitt = spielerin.locator('#page-crafting--materials');
  await expect(abschnitt).toBeInViewport();
  await abschnitt.getByRole('button', { name: 'Copy link to Materials' }).click();
  await expect(abschnitt.getByRole('button', { name: 'Copy link to Materials' })).toHaveText('✓');
});
