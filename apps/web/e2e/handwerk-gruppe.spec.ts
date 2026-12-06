/**
 * **Die Gruppe im Handwerk** (REQ-419): die Leitung bringt der Figur der
 * Spielerin ein Rezept bei (Essenz, Tinte, Pergament) und legt eine
 * Crafting-Tabelle für Harvesting an. Auf `/crafting` sieht sie oben die
 * Figur mit Beruf und der Verteilung ihrer Rezepte, darunter die Tabelle
 * als Reiter; sie passt sie an und speichert sie als neue Crafting-Tabelle,
 * die als zweiter Reiter erscheint. Die Spielerin sieht ihre Figur und die
 * Tabellen, aber nichts zum Anpassen. Erfundene Artikel, kein Buchtext.
 */
import { test, expect } from './hilfen';

test('party crafting: GM sees the character’s resource mix and saves an adapted crafting table; the player reads', async ({
  leitung,
  spielerin,
  api,
  lauf,
  eindeutig,
}) => {
  const fertig = { 'Status.status': 'ready' };
  const essenz = await api.anlegen('leitung', 'Material', eindeutig('Common Glimmer Essence'), { fields: { ...fertig, 'Material.materialType': 'essence' } });
  const tinte = await api.anlegen('leitung', 'Material', eindeutig('Glimmer Ink'), { fields: { ...fertig, 'Material.materialType': 'ink' } });
  const papier = await api.anlegen('leitung', 'Material', eindeutig('Glimmer Parchment'), { fields: { ...fertig, 'Material.materialType': 'parchment' } });
  const wissen = await api.anlegen('leitung', 'Information', eindeutig('Glimmer lore'), {
    fields: fertig,
    relations: [{ type: 'knownBy', to: lauf.figur.id, props: {} }],
  });
  const rezept = await api.anlegen('leitung', 'Recipe', eindeutig('Glimmer scroll'), {
    fields: fertig,
    relations: [
      { type: 'needs', to: essenz.id, props: { qty: 2 } },
      { type: 'needs', to: tinte.id, props: { qty: 3 } },
      { type: 'needs', to: papier.id, props: { qty: 5 } },
      { type: 'knowledge', to: wissen.id, props: {} },
    ],
  });
  const tabelle = await api.anlegen('leitung', 'Table', eindeutig('Glimmer harvesting'), {
    fields: {
      ...fertig,
      'Table.kind': 'crafting',
      'Table.die': '1d6',
      'Table.columns': ['d6', 'Found'],
      'Table.rows': [{ cells: ['1–3', 'nothing'] }, { cells: ['4–6', 'glimmer dust'] }],
      'Tags.tags': ['harvesting'],
    },
  });

  /* Die Leitung: die Figur mit ihrem gelernten Rezept und der Verteilung. */
  await leitung.goto('/crafting');
  const gruppe = leitung.getByRole('region', { name: /Party crafting/ });
  const karte = gruppe.getByRole('article', { name: `Crafting of ${lauf.figur.name}`, exact: true });
  await expect(karte).toBeVisible();
  await expect(karte.getByRole('img', { name: /Resources of/ })).toHaveAttribute('aria-label', /Essence \d+ %/);
  await karte.getByText(/^\d+ learned recipes?$/).click();
  await expect(karte.getByRole('link', { name: rezept.name })).toBeVisible();

  /* Die Tabelle als Reiter; anpassen und als neue Crafting-Tabelle speichern. */
  const tabellen = leitung.getByRole('region', { name: /Looting, gathering/ });
  const ernte = tabellen.getByRole('group', { name: 'Harvesting' });
  await ernte.getByRole('button', { name: tabelle.name }).click();
  await expect(ernte.getByRole('table', { name: tabelle.name })).toContainText('glimmer dust');
  await ernte.getByRole('button', { name: /^(Adapt|Edit)$/ }).click();
  const editor = ernte.getByRole('form', { name: 'Edit Harvesting table' });
  const neuName = eindeutig('Our glimmer harvesting');
  await editor.getByRole('textbox', { name: 'Table name' }).fill(neuName);
  await editor.getByRole('textbox', { name: 'Row 2, Found' }).fill('glimmer dust and a shard');
  await editor.getByRole('button', { name: 'Save as new crafting table' }).click();
  const neuerReiter = ernte.getByRole('button', { name: new RegExp(neuName) });
  await expect(neuerReiter).toBeVisible();
  await expect(neuerReiter).toHaveAttribute('aria-pressed', 'true');
  await expect(ernte.getByRole('table', { name: neuName })).toContainText('glimmer dust and a shard');
  await expect(ernte.getByRole('button', { name: tabelle.name })).toBeVisible();
  await expect(ernte.getByRole('button', { name: 'Edit' })).toBeVisible();

  /* Die Spielerin: ihre Figur mit Rezept, die Tabellen, nichts zum Anpassen. */
  await spielerin.goto('/crafting');
  const ihre = spielerin.getByRole('region', { name: /Party crafting/ }).getByRole('article', { name: `Crafting of ${lauf.figur.name}`, exact: true });
  await expect(ihre).toContainText('your character');
  await expect(ihre.getByRole('img', { name: /Resources of/ })).toBeVisible();
  const ihreErnte = spielerin.getByRole('region', { name: /Looting, gathering/ }).getByRole('group', { name: 'Harvesting' });
  await expect(ihreErnte.getByRole('button', { name: new RegExp(neuName) })).toBeVisible();
  await expect(ihreErnte.getByRole('button', { name: /^(Adapt|Edit)$/ })).toHaveCount(0);
  await expect(ihreErnte.getByRole('button', { name: 'Save as new crafting table' })).toHaveCount(0);
});
