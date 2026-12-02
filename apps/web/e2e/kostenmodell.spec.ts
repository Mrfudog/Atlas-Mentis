/**
 * **Kostenmodell für Gebäude** (REQ-413, D117): die Leitung öffnet an
 * einer Strasse die Besitzübersicht und klappt das Hauptbuch auf — die
 * Siedlungswerte der erreichten Stufen und je Gebäude, was der nächste
 * Ausbau kostet, wie lange er dauert und was er bringt. Die Spielerin
 * sieht denselben Preis mit Bauzeit, aber kein Hauptbuch.
 *
 * Das Geldniveau der Testkampagne bleibt leer (Faktor 1): es gilt für
 * jeden Spec dieses Laufs, und ein anderer Faktor verschöbe deren Preise.
 * Dass Gold mit dem Geldniveau skaliert, prüft
 * `apps/server/test/kostenmodell.test.ts`. Erfundene Artikel.
 */
import { test, expect } from './hilfen';

test('the GM reads the owner’s ledger of a street; the player sees the price and build time, not the ledger', async ({ leitung, spielerin, api, eindeutig }) => {
  const fertig = { 'Status.status': 'ready' };
  const m1 = await api.anlegen('leitung', 'BuildingStage', eindeutig('Mill I'), {
    fields: { ...fertig, 'BuildingStage.bonus': 'Flour', 'BuildingStage.gold': 1000, 'BuildingStage.workers': 2, 'BuildingStage.days': 4, 'BuildingStage.jobs': 2, 'BuildingStage.morale': 1, 'BuildingStage.wealth': -3 },
  });
  /* Stufe 2 ohne Grundpreis: die Hälfte der ersten; Leute und Tage werden geschätzt. */
  const m2 = await api.anlegen('leitung', 'BuildingStage', eindeutig('Mill II'), { fields: { ...fertig, 'BuildingStage.bonus': 'Fine flour', 'BuildingStage.wealth': 2 } });
  const strasse = await api.anlegen('leitung', 'Place', eindeutig('Weir lane'), { fields: fertig });
  const muehle = await api.anlegen('leitung', 'Place', eindeutig('Weir mill'), {
    fields: { ...fertig, 'Place.stage': 1 },
    relations: [
      { type: 'partOf', to: strasse.id, props: { rank: 1 } },
      { type: 'hasStage', to: m1.id, props: { level: 1 } },
      { type: 'hasStage', to: m2.id, props: { level: 2 } },
    ],
  });

  await leitung.goto(`/artikel/${strasse.id}?view=holdings`);
  const reihe = leitung.getByRole('region', { name: 'Buildings' }).locator(`tr[data-id="${muehle.id}"]`);
  await expect(reihe).toContainText('500 gp');
  await expect(reihe).toContainText('3 d · 2 builders');
  const buch = leitung.locator('[data-test="ledger"]');
  await expect(buch).toContainText('GM only');
  await expect(buch).toContainText('base values as written');
  await buch.locator('summary').click();
  /* Die erreichte Stufe: Arbeit 2, Moral +1, Reichtum −3 → −300 gp je Woche. */
  await expect(buch.locator('.summe')).toContainText('−300 gp');
  await expect(buch.locator('.summe')).toContainText('500 gp');
  const zeile = buch.locator(`tr[data-buch="${muehle.id}"]`);
  await expect(zeile).toContainText('−300 gp');
  await expect(zeile).toContainText('300 · 200 gp');
  await expect(zeile).toContainText('+200 gp');
  await expect(zeile).toContainText('pays back in 2.5 wk');

  await spielerin.goto(`/artikel/${strasse.id}?view=holdings`);
  const ihre = spielerin.getByRole('region', { name: 'Buildings' }).locator(`tr[data-id="${muehle.id}"]`);
  await expect(ihre).toContainText('500 gp');
  await expect(ihre).toContainText('3 d · 2 builders');
  await expect(spielerin.locator('[data-test="ledger"]')).toHaveCount(0);
});
