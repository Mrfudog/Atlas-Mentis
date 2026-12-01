/**
 * **Das Handwerks-Dashboard** (REQ-401, vorgeschlagen): die Leitung legt
 * einen Beruf, ein Material, ein Ergebnis und zwei Rezepte an — eines
 * ist der Figur der Spielerin beigebracht (Information `knownBy`), das
 * andere nicht. Die Leitung sieht auf `/crafting` die Kachel des Berufs,
 * beide Rezepte, findet sie über die Suche und sieht das Material als
 * knapp; aus einer Vorlage legt sie ein neues Rezept an. Die Spielerin
 * sieht den Beruf, nur das gelernte Rezept und kein Material.
 * Erfundene Artikel, keine Texte der Kampagne.
 */
import { test, expect } from './hilfen';

test('crafting dashboard: GM sees trades, all recipes and materials; the player only what her character knows', async ({
  leitung,
  spielerin,
  api,
  lauf,
  eindeutig,
}) => {
  const fertig = { 'Status.status': 'ready' };
  const beruf = await api.anlegen('leitung', 'Trade', eindeutig('Glowcraft'), {
    fields: { ...fertig, 'Trade.tools': ['Glow kit'], 'Description.description': 'Making light from moss.' },
  });
  const moos = await api.anlegen('leitung', 'Material', eindeutig('Glow moss'), { fields: { ...fertig, 'Material.materialType': 'reagent' } });
  const lampe = await api.anlegen('leitung', 'Item', eindeutig('Moss lamp'), { fields: { ...fertig, 'Item.rarity': 'uncommon' } });
  const wissen = await api.anlegen('leitung', 'Information', eindeutig('Lamp lore'), {
    fields: fertig,
    relations: [{ type: 'knownBy', to: lauf.figur.id, props: {} }],
  });
  const gelernt = await api.anlegen('leitung', 'Recipe', eindeutig('Lamp recipe'), {
    fields: { ...fertig, 'Recipe.trade': beruf.name, 'Recipe.dc': 13, 'Recipe.checks': 2 },
    relations: [
      { type: 'needs', to: moos.id, props: { qty: 3 } },
      { type: 'yields', to: lampe.id, props: {} },
      { type: 'knowledge', to: wissen.id, props: {} },
    ],
  });
  const fremd = await api.anlegen('leitung', 'Recipe', eindeutig('Secret glow'), {
    fields: { ...fertig, 'Recipe.trade': beruf.name },
    relations: [{ type: 'needs', to: moos.id, props: { qty: 1 } }],
  });

  /* Die Leitung: Kachel, beide Rezepte, Material knapp. */
  await leitung.goto('/crafting');
  await expect(leitung.getByRole('heading', { name: 'Crafting', level: 1 })).toBeVisible();
  const kachel = leitung.getByRole('link', { name: `Trade ${beruf.name}` });
  await expect(kachel).toContainText('2 recipes');
  await expect(kachel).toContainText('Glow kit');
  const suche = leitung.getByRole('searchbox', { name: 'Search recipes' });
  await suche.fill(moos.name);
  const liste = leitung.getByRole('region', { name: 'Recipes' });
  await expect(liste.getByRole('link', { name: gelernt.name })).toBeVisible();
  await expect(liste.getByRole('link', { name: fremd.name })).toBeVisible();
  await leitung.getByRole('combobox', { name: 'Rarity' }).selectOption('uncommon');
  await expect(liste.getByRole('link', { name: fremd.name })).toHaveCount(0);
  await expect(liste.getByRole('link', { name: gelernt.name })).toBeVisible();

  /* Der Bestand steht seit Handwerk 2 im Reiter Materials. */
  await leitung.getByRole('link', { name: /^Materials/ }).click();
  const material = leitung.getByRole('region', { name: /Material stock/ });
  const zeile = material.getByRole('row').filter({ hasText: moos.name });
  await expect(zeile).toContainText('short');
  await expect(material.getByRole('listitem').filter({ hasText: gelernt.name })).toContainText(`${moos.name} 0/3`);

  /* Ein neues Rezept aus der Vorlage — öffnet sich im Bearbeiten. */
  await leitung.getByRole('link', { name: 'Overview' }).click();
  await leitung.getByRole('searchbox', { name: 'Search recipes' }).fill(moos.name);
  await liste.getByRole('button', { name: `Use ${gelernt.name} as template` }).click();
  const form = leitung.getByRole('form', { name: 'New recipe' });
  await expect(form.getByRole('combobox', { name: 'Template recipe' })).toHaveValue(gelernt.id);
  await form.getByRole('button', { name: 'Create and edit' }).click();
  await expect(leitung).toHaveURL(/\/artikel\/[^/?]+\?edit=1/);
  await expect(leitung.getByRole('heading', { name: `${gelernt.name} (copy)` }).first()).toBeVisible();

  /* Die Spielerin: der Beruf, nur das gelernte Rezept, kein Material. */
  await spielerin.goto('/crafting');
  await expect(spielerin.getByRole('link', { name: `Trade ${beruf.name}` })).toBeVisible();
  await spielerin.getByRole('searchbox', { name: 'Search recipes' }).fill(moos.name);
  const ihre = spielerin.getByRole('region', { name: 'Recipes' });
  await expect(ihre.getByRole('link', { name: gelernt.name })).toBeVisible();
  await expect(ihre.getByRole('link', { name: fremd.name })).toHaveCount(0);
  await spielerin.getByRole('link', { name: /^Materials/ }).click();
  await expect(spielerin.getByRole('heading', { name: /Material stock/ })).toHaveCount(0);
});
