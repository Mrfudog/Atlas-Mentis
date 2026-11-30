/**
 * **Die Allee als Strassenkarte** (T-479, REQ-397): auf einer Karte trägt
 * jedes Gebäude seine Stufe als Abzeichen. Auf einem leeren Bauplatz
 * schlägt die Spielerin eine Option vor, die Leitung bestätigt, und die
 * Spielerin sieht danach in ihrer eigenen Sitzung „Stage 1" mit dem
 * nächsten Ausbau und seinen Kosten — ohne selbst etwas zu setzen.
 * Erfundene Artikel, keine Texte der Kampagne.
 */
import { test, expect } from './hilfen';

test('the group proposes what a lot becomes, the GM confirms, the player sees the stage on the map', async ({
  leitung,
  spielerin,
  api,
  eindeutig,
}) => {
  const fertig = { 'Status.status': 'ready' };
  const erste = await api.anlegen('leitung', 'Rule', eindeutig('Forge I'), {
    fields: { ...fertig, 'Rule.kind': 'upgrade', 'Description.description': '+1 on metal crafting checks' },
  });
  const zweite = await api.anlegen('leitung', 'Rule', eindeutig('Forge II'), {
    fields: { ...fertig, 'Rule.kind': 'upgrade', 'Description.description': '+2 on metal crafting checks' },
  });
  const schmiede = await api.anlegen('leitung', 'Rule', eindeutig('Smithy'), {
    fields: { ...fertig, 'Rule.kind': 'facility', 'Description.description': 'A forge for metal work.' },
    relations: [
      { type: 'hasStage', to: erste.id, props: { level: 1 } },
      { type: 'hasStage', to: zweite.id, props: { level: 2, cost: '725 gp' } },
    ],
  });
  const laden = await api.anlegen('leitung', 'Rule', eindeutig('Corner shop'), {
    fields: { ...fertig, 'Rule.kind': 'facility' },
  });
  const platz = await api.anlegen('leitung', 'Place', eindeutig('Empty warehouse'), {
    fields: fertig,
    relations: [
      { type: 'buildOption', to: schmiede.id, props: { cost: '1450 gp' } },
      { type: 'buildOption', to: laden.id, props: {} },
    ],
  });
  const gasthaus = await api.anlegen('leitung', 'Place', eindeutig('Inn'), {
    fields: { ...fertig, 'Place.stage': 1 },
    relations: [{ type: 'hasStage', to: erste.id, props: { level: 1, yield: '+2 gp an evening' } }],
  });
  const bild = await api.bild('leitung', eindeutig('alley'));
  const karte = await api.anlegen('leitung', 'Map', eindeutig('Alley'), {
    fields: { ...fertig, 'Image.image': bild },
    relations: [
      { type: 'marker', to: platz.id, props: { kind: 'static', x: 0.3, y: 0.4 } },
      { type: 'marker', to: gasthaus.id, props: { kind: 'static', x: 0.7, y: 0.4 } },
    ],
  });

  /* Die Spielerin sieht den Bauplatz auf der Karte und schlägt vor — bestätigen kann sie nicht. */
  await spielerin.goto(`/artikel/${karte.id}`);
  const ihrPlatz = spielerin.getByRole('button', { name: platz.name, exact: true });
  await expect(ihrPlatz.locator('.stufe-abzeichen')).toHaveText('Lot');
  await expect(spielerin.getByRole('button', { name: gasthaus.name, exact: true }).locator('.stufe-abzeichen')).toHaveText('Stage 1');
  await spielerin.goto(`/artikel/${platz.id}`);
  const ihreOptionen = spielerin.getByRole('list', { name: 'Build options' });
  await expect(ihreOptionen.getByRole('link', { name: schmiede.name, exact: true })).toBeVisible();
  await expect(spielerin.getByRole('button', { name: `Confirm ${schmiede.name}` })).toHaveCount(0);
  await spielerin.getByRole('button', { name: `Propose ${schmiede.name}` }).click();
  await expect(spielerin.getByText('Proposed — the GM confirms.')).toBeVisible();

  /* Die Leitung sieht den Vorschlag und bestätigt. */
  await leitung.goto(`/artikel/${platz.id}`);
  const ausbau = leitung.getByRole('region', { name: 'Development' });
  await expect(ausbau.getByText(`Proposed: ${schmiede.name}`)).toBeVisible();
  await leitung.getByRole('button', { name: `Confirm ${schmiede.name}` }).click();
  await expect(ausbau.getByText('Stage 1', { exact: true })).toBeVisible();
  await expect(ausbau.getByText('Cost 725 gp')).toBeVisible();

  /* Die Spielerin, in ihrer eigenen Sitzung: Abzeichen und Kurzansicht mit dem nächsten Ausbau. */
  await spielerin.goto(`/artikel/${karte.id}`);
  const marker = spielerin.getByRole('button', { name: platz.name, exact: true });
  await expect(marker.locator('.stufe-abzeichen')).toHaveText('Stage 1');
  await marker.click();
  const kurz = spielerin.getByRole('dialog', { name: 'Quick view' });
  await expect(kurz.getByText('Stage 1', { exact: true })).toBeVisible();
  await expect(kurz.getByText('+1 on metal crafting checks')).toBeVisible();
  await expect(kurz.getByText('Cost 725 gp')).toBeVisible();
  /* Ausbauen ist Sache der Leitung — in der Kurzansicht steht kein Knopf, auf der Seite für sie keiner. */
  await expect(kurz.getByRole('button', { name: /Develop/ })).toHaveCount(0);
  await spielerin.goto(`/artikel/${platz.id}`);
  await expect(spielerin.getByRole('region', { name: 'Development' }).getByText('Stage 1', { exact: true })).toBeVisible();
  await expect(spielerin.getByRole('button', { name: /Develop to stage/ })).toHaveCount(0);

  /* Das Gasthaus nennt seinen Ertrag. */
  await spielerin.goto(`/artikel/${gasthaus.id}`);
  await expect(spielerin.getByText('+2 gp an evening')).toBeVisible();
});
