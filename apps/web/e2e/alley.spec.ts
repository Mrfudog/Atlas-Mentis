/**
 * **Play › Alley** (REQ-406, D111): die Taverne der Strasse mit Werten,
 * Angestellten und der Bilanz der Woche; „Roll the week" würfelt am Server
 * und schreibt ins Wochenbuch. Darunter der Ausbau als Karten. Die Leitung
 * würfelt auf Wunsch verdeckt und sieht eine verborgene Angestellte, die
 * Spielerin nicht — und ihre Bilanz rechnet ohne sie. Erfundene Artikel,
 * keine Texte der Kampagne.
 */
import { test, expect } from './hilfen';

test('Alley: the tavern with values, staff and the week, rolled into the week log; development below — GM and player', async ({
  leitung,
  spielerin,
  api,
  eindeutig,
}) => {
  /* Die Ebene, die Alley bringt, schaltet der Aufbau auf (`aufbau.ts`). */
  const fertig = { 'Status.status': 'ready' };
  const strasse = await api.anlegen('leitung', 'Place', eindeutig('Lamp Row'), { fields: fertig });
  const taverne = await api.anlegen('leitung', 'Tavern', eindeutig('The Copper Kettle'), {
    fields: { ...fertig, 'Tavern.drinks': 1, 'Tavern.reputation': 10 },
    relations: [{ type: 'partOf', to: strasse.id, props: { rank: 1 } }],
  });
  const stufe = await api.anlegen('leitung', 'BuildingStage', eindeutig('Forge II'), { fields: { ...fertig, 'BuildingStage.gold': 120 } });
  const eins = await api.anlegen('leitung', 'BuildingStage', eindeutig('Forge I'), { fields: { ...fertig, 'BuildingStage.bonus': 'Metal +1' } });
  const schmiede = await api.anlegen('leitung', 'Place', eindeutig('Forge'), {
    fields: { ...fertig, 'Place.stage': 1 },
    relations: [
      { type: 'partOf', to: strasse.id, props: { rank: 2 } },
      { type: 'hasStage', to: eins.id, props: { level: 1 } },
      { type: 'hasStage', to: stufe.id, props: { level: 2 } },
    ],
  });
  const koch = await api.anlegen('leitung', 'Creature', eindeutig('Ann Ladle'), {
    fields: fertig,
    relations: [{ type: 'worksAt', to: taverne.id, props: { role: 'cook', level: 2 } }],
  });
  const verborgen = await api.anlegen('leitung', 'Creature', eindeutig('Secret cook'), {
    fields: { ...fertig, 'Visibility.audience': 'gm' },
    relations: [{ type: 'worksAt', to: taverne.id, props: { role: 'cook', level: 4 } }],
  });

  const oeffne = async (seite: typeof leitung) => {
    await seite.goto(`/play/alley?place=${strasse.id}`);
    await expect(seite.getByRole('heading', { name: 'Alley', level: 1 })).toBeVisible();
    await expect(seite.getByRole('region', { name: 'Tavern' })).toContainText(taverne.name);
  };

  /* Die Leitung: alle Angestellten, der beste Koch (Stufe 4) setzt die Rezeptstufe. */
  await oeffne(leitung);
  const personal = leitung.getByRole('region', { name: 'Staff' });
  await expect(personal).toContainText(koch.name);
  await expect(personal).toContainText(verborgen.name);
  /* Gasse 1 → Ansehen 0.1 + 0 + 1 = 1.1; Verpflegung 4 × 1 + 1 = 5; Abend 5.5. */
  await expect(leitung.getByRole('definition').filter({ hasText: '5.5' }).first()).toBeVisible();
  const woche = leitung.getByRole('region', { name: 'The week' });
  await expect(woche).toContainText('Balance');
  await expect(woche.getByRole('checkbox', { name: 'hidden from players' })).toBeChecked();
  await woche.getByRole('button', { name: /Roll the week/ }).click();
  await expect(woche.getByRole('status', { name: 'This week' })).toContainText('into the till');
  await expect(leitung.getByRole('region', { name: 'Week log' })).toContainText('Balance');

  /* Der Ausbau: die Schmiede als Karte mit dem nächsten Ausbau. */
  const ausbau = leitung.getByRole('region', { name: 'Development' });
  const karte = ausbau.locator(`[data-id="${schmiede.id}"]`);
  await expect(karte).toContainText('Metal +1');
  await expect(karte).toContainText(stufe.name);
  await expect(karte).toContainText('120 gp');

  /* Die Spielerin: dieselbe Taverne ohne die verborgene Köchin; offen würfeln. */
  await oeffne(spielerin);
  const ihr = spielerin.getByRole('region', { name: 'Staff' });
  await expect(ihr).toContainText(koch.name);
  await expect(ihr).not.toContainText(verborgen.name);
  const ihre = spielerin.getByRole('region', { name: 'The week' });
  await expect(ihre.getByRole('checkbox', { name: 'hidden from players' })).toHaveCount(0);
  await ihre.getByRole('button', { name: /Roll the week/ }).click();
  await expect(ihre.getByRole('status', { name: 'This week' })).toContainText('into the till');
  /* Den verdeckten Wurf der Leitung sieht sie nicht — nur ihren eigenen. */
  await expect(spielerin.getByRole('region', { name: 'Week log' }).getByRole('listitem')).toHaveCount(1);
  await expect(spielerin.getByRole('region', { name: 'Development' }).locator(`[data-id="${schmiede.id}"]`)).toBeVisible();
});
