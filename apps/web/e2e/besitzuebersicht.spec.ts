/**
 * **Die Besitzübersicht einer Strasse** (REQ-400): die Leitung legt eine
 * Strasse mit Karte, eine Taverne und zwei Gebäude mit Ausbaustufen als
 * eigenen Artikeln an. Die Spielerin wählt an der Strasse die Ansicht
 * „Holdings": die Karte in der Mitte, darunter je Gebäude Stufe, Bonus,
 * Besitzer und der nächste Ausbau mit Gold, Ressourcen und Voraussetzung —
 * ein verborgener Besitzer und ein verborgenes Material fehlen. Der Erfolg
 * der Taverne steht in ihrer Zeile und auf ihrer Seite, gerechnet am Server.
 * Erfundene Artikel, keine Texte der Kampagne.
 */
import { test, expect } from './hilfen';

test('the player opens the holdings of a street: map in the middle, one row per building with stage, bonus, owner and the next stage', async ({
  leitung,
  spielerin,
  api,
  eindeutig,
}) => {
  const fertig = { 'Status.status': 'ready' };
  const holz = await api.anlegen('leitung', 'Item', eindeutig('Beam of oak'), { fields: fertig });
  const erz = await api.anlegen('leitung', 'Item', eindeutig('Moon ore'), { fields: { ...fertig, 'Visibility.audience': 'gm' } });
  const steinmetz = await api.anlegen('leitung', 'BuildingStage', eindeutig('Mason I'), { fields: { ...fertig, 'BuildingStage.bonus': 'Stone +1' } });
  const s1 = await api.anlegen('leitung', 'BuildingStage', eindeutig('Forge I'), { fields: { ...fertig, 'BuildingStage.bonus': 'Metal +1' } });
  const s2 = await api.anlegen('leitung', 'BuildingStage', eindeutig('Forge II'), {
    fields: { ...fertig, 'BuildingStage.bonus': 'Metal +2', 'BuildingStage.gold': 725, 'BuildingStage.requirements': 'Friendly with the smiths.' },
    relations: [
      { type: 'needs', to: holz.id, props: { qty: 10 } },
      { type: 'needs', to: erz.id, props: { qty: 2 } },
      { type: 'requires', to: steinmetz.id, props: {} },
    ],
  });
  const besitzer = await api.anlegen('leitung', 'Creature', eindeutig('Lord of the alley'), { fields: fertig });
  const stiller = await api.anlegen('leitung', 'Creature', eindeutig('Silent partner'), { fields: { ...fertig, 'Visibility.audience': 'gm' } });
  /* Der Vorrat der Gruppe (Nachtrag): ihr Inventar mit vier Balken. */
  const truhe = await api.anlegen('leitung', 'Inventory', eindeutig('Group chest'), { fields: fertig, relations: [{ type: 'holds', to: holz.id, props: { qty: 4 } }] });
  const gruppe = await api.anlegen('leitung', 'Party', eindeutig('Alley party'), { fields: fertig, relations: [{ type: 'carries', to: truhe.id, props: {} }] });
  const strasse = await api.anlegen('leitung', 'Place', eindeutig('Crooked alley'), {
    fields: { ...fertig, 'Description.description': 'A narrow street of shops.' },
  });
  await api.anlegen('leitung', 'Tavern', eindeutig('Laughing skull'), {
    fields: { ...fertig, 'Place.stage': 0, 'Tavern.drinks': 1, 'Tavern.appeal': 20, 'Tavern.reputation': 1 },
    relations: [
      { type: 'partOf', to: strasse.id, props: { rank: 1 } },
      { type: 'ownedBy', to: gruppe.id, props: {} },
    ],
  });
  const schmiede = await api.anlegen('leitung', 'Place', eindeutig('Steam smithy'), {
    fields: { ...fertig, 'Place.stage': 1 },
    relations: [
      { type: 'partOf', to: strasse.id, props: { rank: 2 } },
      { type: 'hasStage', to: s1.id, props: { level: 1 } },
      { type: 'hasStage', to: s2.id, props: { level: 2 } },
      { type: 'ownedBy', to: besitzer.id, props: {} },
      { type: 'ownedBy', to: stiller.id, props: {} },
    ],
  });
  const bild = await api.bild('leitung', eindeutig('alley'));
  const karte = await api.anlegen('leitung', 'Map', eindeutig('Alley map'), {
    fields: { ...fertig, 'Image.image': bild },
    relations: [
      { type: 'mapOf', to: strasse.id, props: {} },
      { type: 'marker', to: schmiede.id, props: { kind: 'static', x: 0.5, y: 0.5 } },
    ],
  });

  /* Die Spielerin wählt die Besitzübersicht an der Strasse. */
  await spielerin.goto(`/artikel/${strasse.id}?view=holdings`);
  await expect(spielerin.locator('[data-el="hold-map"]')).toBeVisible();
  await expect(spielerin.locator('[data-el="hold-map"] nw-karte')).toHaveCount(1);
  const zeilen = spielerin.getByRole('region', { name: 'Buildings' });
  const reihe = zeilen.locator(`tr[data-id="${schmiede.id}"]`);
  await expect(reihe).toContainText('Metal +1');
  await expect(reihe).toContainText(besitzer.name);
  await expect(reihe).toContainText('725 gp');
  /* Je Material: vorhanden im Gruppeninventar / gebraucht, mit Absprung ins Inventar. */
  await expect(reihe).toContainText(`4 / 10 ${holz.name}`);
  await expect(reihe.getByRole('link', { name: '4 / 10' })).toHaveAttribute('href', `/artikel/${truhe.id}`);
  const vorrat = spielerin.getByRole('region', { name: 'Party resources' });
  await expect(vorrat.getByRole('link', { name: `4 × ${holz.name}` })).toHaveAttribute('href', `/artikel/${truhe.id}`);
  await expect(reihe).toContainText(steinmetz.name);
  await expect(reihe).toContainText('Friendly with the smiths.');
  /* Was die Spielerin nicht sehen darf, steht nicht da. */
  await expect(reihe).not.toContainText(stiller.name);
  await expect(reihe).not.toContainText(erz.name);
  /* Die Taverne: Erfolg aus ihren Feldern und der Gasse (Schmiede Stufe 1): 0.4 × 1 + 0.2 = 0.6 gp. */
  await expect(zeilen.getByText('0.6 gp')).toBeVisible();
  /* Die Reihenfolge der Strasse: Taverne vor Schmiede. */
  await expect(zeilen.locator('tbody tr').first()).toContainText('Laughing skull');

  /* Die Leitung sieht dieselbe Zeile mit dem verborgenen Besitzer und Material. */
  await leitung.goto(`/artikel/${strasse.id}?view=holdings`);
  const ihreReihe = leitung.getByRole('region', { name: 'Buildings' }).locator(`tr[data-id="${schmiede.id}"]`);
  await expect(ihreReihe).toContainText(stiller.name);
  await expect(ihreReihe).toContainText(`0 / 2 ${erz.name}`);
  await expect(leitung.locator('[data-el="hold-map"]')).toBeVisible();
  void karte;
});

test('a tavern shows its evening on its own page, worked out from its fields', async ({ spielerin, api, eindeutig }) => {
  /* D105: die Taverne darf als Fassung einen Ort ersetzen (eine Taverne ist ein Ort). */
  const ort = await api.anlegen('leitung', 'Place', eindeutig('Old manor'), { fields: { 'Status.status': 'ready' } });
  const taverne = await api.anlegen('leitung', 'Tavern', eindeutig('Lone inn'), {
    relations: [{ type: 'overrides', to: ort.id, props: {} }],
    fields: { 'Status.status': 'ready', 'Tavern.cook': 4, 'Tavern.kitchen': 2, 'Tavern.drinks': 3, 'Tavern.appeal': 500, 'Tavern.reputation': 8, 'Tavern.contentment': 3, 'Tavern.alley': 4 },
  });
  await spielerin.goto(`/artikel/${taverne.id}`);
  const abend = spielerin.getByRole('region', { name: 'Tavern evening' });
  /* 6.2 × 11 + 8 = 76.2 gp. */
  await expect(abend).toContainText('76.2 gp');
  await expect(abend).toContainText('Standing');
  await expect(abend).toContainText('by hand');
});
