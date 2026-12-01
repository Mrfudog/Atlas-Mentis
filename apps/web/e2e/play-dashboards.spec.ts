/**
 * **Play als Sammlung der Dashboards** (D106, REQ-409 vorgeschlagen): was
 * in der Leiste von Play steht, sagen die aufgeschalteten Ebenen
 * (`Layer.play`). Die Kampagne des Laufs hat ihre Teilebenen Aufbau und
 * Boards (Story, Maps, Boards); dazu schaltet die Verwaltung eine Ebene
 * mit Handwerk (für alle) und eine mit der Besitzübersicht (nur Leitung)
 * auf. Die Leitung sieht beide und öffnet die Besitzübersicht einer
 * Strasse in Play; die Spielerin bekommt dieselbe Leiste ohne das, was
 * die verborgene Ebene bringt. Eine neue Sitzung landet im Aufbau.
 * Crafting steht nicht mehr in der Kopfleiste.
 * Erfundene Artikel, keine Texte der Kampagne.
 */
import { test, expect } from './hilfen';

test('Play shows the dashboards the layers in play bring — the GM all, the player without a hidden layer', async ({
  leitung,
  spielerin,
  api,
  lauf,
  eindeutig,
}) => {
  const verwaltung = await api.als('verwaltung');
  const ok = async <R extends { ok(): boolean; status(): number; text(): Promise<string> }>(r: R) => {
    expect(r.ok(), `${r.status()} ${await r.text()}`).toBe(true);
    return r;
  };
  const ebene = async (name: string, play: string[], audience?: string) => {
    const l = (await (await ok(await verwaltung.post('/api/layers', { data: { name } }))).json()) as { id: string };
    await api.setzen('verwaltung', l.id, { Layer: { play }, ...(audience ? { Visibility: { audience } } : {}) });
    await ok(await verwaltung.post(`/api/campaigns/${lauf.campaign.id}/layers/${l.id}`));
    return l;
  };
  await ebene(eindeutig('Crafting book'), ['crafting']);
  await ebene(eindeutig('Street rules'), ['holdings'], 'gm');

  /* Eine Strasse mit einem Gebäude, das eine Stufe hat — in der Ebene der Kampagne. */
  const fertig = { 'Status.status': 'ready' };
  const stufe = await api.anlegen('leitung', 'BuildingStage', eindeutig('Forge I'), { fields: { ...fertig, 'BuildingStage.bonus': 'Metal +1' } });
  const strasse = await api.anlegen('leitung', 'Place', eindeutig('Lantern Row'), { fields: fertig });
  const schmiede = await api.anlegen('leitung', 'Place', eindeutig('Forge'), {
    fields: fertig,
    relations: [
      { type: 'partOf', to: strasse.id, props: { rank: 1 } },
      { type: 'hasStage', to: stufe.id, props: { level: 1 } },
    ],
  });

  /* Die Leitung: der Tisch und alles, was die Ebenen bringen. */
  await leitung.goto('/play');
  const leiste = leitung.getByRole('navigation', { name: 'Play dashboards' });
  for (const name of ['Table', 'Story', 'Maps', 'Boards', 'Crafting', 'Holdings']) {
    await expect(leiste.getByRole('link', { name, exact: true })).toBeVisible();
  }
  /* Crafting steht nicht mehr in der Kopfleiste, sondern in Play. */
  await expect(leitung.getByRole('navigation', { name: 'Areas' }).getByRole('link', { name: 'Crafting', exact: true })).toHaveCount(0);

  /* Bug 01.12.2026: Crafting aus Play lud endlos. Es muss fertig laden. */
  await leiste.getByRole('link', { name: 'Crafting', exact: true }).click();
  await expect(leitung).toHaveURL(/\/crafting/);
  await expect(leitung.getByRole('heading', { name: 'Crafting', level: 1 })).toBeVisible();
  await expect(leitung.getByText('Loading…')).toHaveCount(0, { timeout: 15_000 });
  await leitung.getByRole('navigation', { name: 'Play dashboards' }).getByRole('link', { name: 'Table', exact: true }).click();

  await leitung.getByRole('navigation', { name: 'Play dashboards' }).getByRole('link', { name: 'Holdings', exact: true }).click();
  await expect(leitung).toHaveURL(/\/play\/holdings/);
  await expect(leitung.getByRole('heading', { name: 'Holdings', level: 1 })).toBeVisible();
  /* Mehrere Strassen (parallele Läufe): die eigene wählen. */
  const wahl = leitung.getByRole('combobox', { name: 'Place' });
  if (await wahl.count()) await wahl.selectOption(strasse.id);
  await expect(leitung.getByRole('region', { name: 'Buildings' })).toContainText(schmiede.name);
  await expect(leitung.getByRole('link', { name: 'Open with map' })).toHaveAttribute('href', new RegExp(`/artikel/${strasse.id}\\?view=holdings`));

  /* Die Spielerin: dieselbe Leiste ohne die verborgene Ebene. */
  await spielerin.goto('/play');
  const ihre = spielerin.getByRole('navigation', { name: 'Play dashboards' });
  await expect(ihre.getByRole('link', { name: 'Crafting', exact: true })).toBeVisible();
  await expect(ihre.getByRole('link', { name: 'Boards', exact: true })).toBeVisible();
  await expect(ihre.getByRole('link', { name: 'Holdings', exact: true })).toHaveCount(0);
  await spielerin.goto('/play/holdings');
  await expect(spielerin.getByText('No layer of this campaign brings holdings to Play.')).toBeVisible();

  /* Eine neue Sitzung landet im Aufbau der Kampagne. */
  const sitzung = await api.anlegen('leitung', 'Session', eindeutig('Session'));
  const s = (await (await (await api.als('leitung')).get(`/api/entities/${sitzung.id}`)).json()) as { relations?: { type: string; to: string }[] };
  expect(s.relations?.filter((r) => r.type === 'inLayer').map((r) => r.to)).toEqual([`ly_${lauf.campaign.id}_structure`]);
});
