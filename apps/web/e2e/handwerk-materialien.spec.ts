/**
 * **Handwerk 3** (Leitung 1.12.): der Reiter Materials zeigt nur
 * eigentliche Materialien — ein Schwert, das ein Rezept als Bestandteil
 * verlangt, nicht; an einem Beruf steht der Name eines Rezepts einmal,
 * und die Rezepte lassen sich nach Zutat gruppieren und nach DC sortieren.
 * Leitung und Spielerin, erfundene Artikel.
 */
import { test, expect } from './hilfen';

test('crafting 3: only real materials, one name per recipe, recipes grouped and sorted on a trade', async ({ leitung, spielerin, api, eindeutig }) => {
  const fertig = { 'Status.status': 'ready' };
  const beruf = await api.anlegen('leitung', 'Trade', eindeutig('Inkcraft'), { fields: fertig });
  const tinte = await api.anlegen('leitung', 'Material', eindeutig('Night ink'), { fields: { ...fertig, 'Material.materialType': 'ink', 'Item.rarity': 'common' } });
  const schwert = await api.anlegen('leitung', 'Material', eindeutig('Old sword'), { fields: { ...fertig, 'Material.materialType': 'component' } });
  const rolle = await api.anlegen('leitung', 'Item', eindeutig('Night scroll'), { fields: fertig });
  /* Das Rezept heisst wie sein Ergebnis — der Name soll nur einmal stehen.
     `anlegen` hängt die Laufkennung an, also bekommt das Ergebnis danach den Namen des Rezepts. */
  const erstes = await api.anlegen('leitung', 'Recipe', eindeutig('Night scroll'), {
    fields: { ...fertig, 'Recipe.trade': beruf.name, 'Recipe.dc': 14, 'Recipe.time': '4 hours' },
    relations: [{ type: 'needs', to: tinte.id, props: { qty: 1 } }, { type: 'yields', to: rolle.id, props: {} }],
  });
  await api.setzen('leitung', rolle.id, { Identity: { name: erstes.name } });
  const zweites = await api.anlegen('leitung', 'Recipe', eindeutig('Inked blade'), {
    fields: { ...fertig, 'Recipe.trade': beruf.name, 'Recipe.dc': 9, 'Recipe.time': '2 hours' },
    relations: [{ type: 'needs', to: tinte.id, props: { qty: 2 } }, { type: 'needs', to: schwert.id, props: { qty: 1 } }],
  });

  /* Der Reiter Materials: die Tinte ja, das Schwert nein — für beide Rollen. */
  for (const seite of [leitung, spielerin]) {
    await seite.goto('/crafting?tab=materials');
    const tabelle = seite.getByRole('region', { name: /^Materials/ });
    await seite.getByRole('searchbox', { name: 'Search materials' }).fill(tinte.name);
    await expect(tabelle.getByRole('row').filter({ hasText: tinte.name })).toHaveCount(1);
    await seite.getByRole('searchbox', { name: 'Search materials' }).fill(schwert.name);
    await expect(tabelle.getByRole('row').filter({ hasText: schwert.name })).toHaveCount(0);
  }

  /* Am Beruf: der Name einmal, die Materialliste ohne Schwert, Gruppen nach Zutat, Sortierung nach DC. */
  await leitung.goto(`/artikel/${beruf.id}`);
  const uebersicht = leitung.getByRole('region', { name: 'Trade overview' });
  const zeile = uebersicht.getByRole('listitem').filter({ hasText: erstes.name });
  await expect(zeile.getByRole('link', { name: erstes.name })).toHaveCount(1);
  await expect(zeile).not.toContainText('→');
  await expect(uebersicht.locator('.stoffe')).toContainText(tinte.name);
  await expect(uebersicht.locator('.stoffe')).not.toContainText(schwert.name);

  await uebersicht.getByRole('combobox', { name: 'Sort recipes by' }).selectOption('dc');
  await expect(uebersicht.locator('.rezepte .name').first()).toContainText(zweites.name);
  await uebersicht.getByRole('combobox', { name: 'Group recipes by' }).selectOption('ingredient');
  await expect(uebersicht.getByRole('heading', { name: new RegExp(`^${tinte.name} 2$`) })).toBeVisible();
  await expect(uebersicht.getByRole('heading', { name: new RegExp(`^${schwert.name} 1$`) })).toBeVisible();
  await uebersicht.getByRole('combobox', { name: 'Group recipes by' }).selectOption('duration');
  await expect(uebersicht.getByRole('heading', { name: /^2 hours 1$/ })).toBeVisible();
  await expect(uebersicht.getByRole('heading', { name: /^4 hours 1$/ })).toBeVisible();
});
