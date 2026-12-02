/**
 * **Play › Alley** (REQ-406, D111): die Taverne der Strasse mit Werten,
 * Angestellten und der Bilanz der Woche; „Roll the week" würfelt die Leitung am Server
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
  lauf,
  eindeutig,
}) => {
  /* Die Ebene, die Alley bringt, schaltet der Aufbau auf (`aufbau.ts`). */
  const fertig = { 'Status.status': 'ready' };
  const strasse = await api.anlegen('leitung', 'Place', eindeutig('Lamp Row'), { fields: fertig });
  /* D112: ein Zustand mit Wirkung auf die Taverne, verlinkt aus der Zeile der Ereignistabelle. */
  const fest = await api.anlegen('leitung', 'Condition', eindeutig('Alley festival'), {
    fields: { ...fertig, 'Visibility.audience': 'public', 'Condition.kind': 'status', 'Effects.effects': [{ id: 'inc', target: 'tavern.income', op: 'add', value: '50' }] },
  });
  const tabelle = await api.anlegen('leitung', 'Table', eindeutig('Week events'), {
    fields: { ...fertig, 'Table.die': '1d4', 'Table.columns': ['d4', 'Event'], 'Table.rows': [{ cells: ['1–4', `Festival: [[${fest.id}|Alley festival]]`] }] },
  });
  const taverne = await api.anlegen('leitung', 'Tavern', eindeutig('The Copper Kettle'), {
    fields: { ...fertig, 'Tavern.drinks': 1, 'Tavern.reputation': 10 },
    relations: [
      { type: 'partOf', to: strasse.id, props: { rank: 1 } },
      { type: 'tableFor', to: tabelle.id, props: {} },
    ],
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
  /* Der beste Koch kommt aus dem Personal. Die genaue Zahl prüft der
     Integrationstest: die Figur der Spielerin teilen desktop und phone,
     und ihre Downtime ändert den Abend der Leitung mitten im Lauf. */
  /* Die Leitung setzt die Werte im Spiel (REQ-410) — die Eingaben stehen statt der Liste. */
  await expect(leitung.getByRole('form', { name: 'Set the tavern values' }).getByRole('spinbutton', { name: /Drinks/ })).toHaveValue('1');
  const woche = leitung.getByRole('region', { name: 'The week' });
  await expect(woche).toContainText('Balance');
  await expect(woche.getByRole('checkbox', { name: 'hidden from players' })).toBeChecked();
  /* Hidden ausschalten: die Spielerin soll den Eintrag im Wochenbuch sehen. */
  await woche.getByRole('checkbox', { name: 'hidden from players' }).uncheck();
  await woche.getByRole('button', { name: /Roll the week/ }).click();
  await expect(woche.getByRole('status', { name: 'This week' })).toContainText('into the till');
  await expect(woche.getByRole('status', { name: 'This week' })).toContainText(fest.name);
  await expect(leitung.getByRole('region', { name: 'Week log' })).toContainText('Balance');
  /* R3: das Ereignis gilt als Zustand der Woche — nach dem Neuladen an der Taverne. */
  await oeffne(leitung);
  await expect(leitung.getByRole('region', { name: 'Conditions this week' })).toContainText(fest.name);
  await expect(leitung.getByRole('region', { name: 'The week' })).toContainText('150 %');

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
  /* R5: die Woche würfelt nur die Leitung. */
  const ihre = spielerin.getByRole('region', { name: 'The week' });
  await expect(ihre.getByRole('button', { name: /Roll the week/ })).toHaveCount(0);
  await expect(ihre).toContainText('The GM rolls the week');
  await expect(spielerin.getByRole('region', { name: 'Conditions this week' })).toContainText(fest.name);
  await expect(spielerin.getByRole('region', { name: 'Week log' })).toContainText('Balance');
  /* R6: ihre Figur kocht diese Woche — eine Stufe über Ann (2), ohne Lohn. */
  const downtime = spielerin.getByRole('region', { name: 'Downtime this week' });
  await downtime.getByRole('combobox', { name: `Downtime of ${lauf.figur.name}` }).selectOption('cook');
  await expect(downtime.locator(`[data-id="${lauf.figur.id}"]`)).toContainText('cook · level 3');
  await expect(spielerin.getByRole('region', { name: 'Development' }).locator(`[data-id="${schmiede.id}"]`)).toBeVisible();
});

/**
 * **Die Bilanz fällt ins Gruppeninventar** (REQ-408, D115): der Wochenwurf
 * der Leitung legt die Bilanz als Münzen nicht verstaut in die Truhe der
 * Gruppe, der die Taverne gehört; dort steht sie unter „Not stowed", und
 * „Stow" legt sie in den Beutel. Eine eigene Gruppe, damit parallele Läufe
 * nicht dieselbe Truhe zählen.
 */
test('Alley: the GM’s roll puts the balance into the party chest, not stowed; Stow moves it into the purse', async ({ leitung, api, eindeutig }) => {
  const fertig = { 'Status.status': 'ready' };
  const truhe = await api.anlegen('leitung', 'Inventory', eindeutig('Till chest'), { fields: fertig });
  const gruppe = await api.anlegen('leitung', 'Party', eindeutig('Till band'), { fields: fertig, relations: [{ type: 'carries', to: truhe.id, props: {} }] });
  const strasse = await api.anlegen('leitung', 'Place', eindeutig('Till Row'), { fields: fertig });
  await api.anlegen('leitung', 'Tavern', eindeutig('The Till'), {
    fields: { ...fertig, 'Tavern.drinks': 1, 'Tavern.reputation': 10, 'Tavern.cook': 1 },
    relations: [
      { type: 'partOf', to: strasse.id, props: { rank: 1 } },
      { type: 'ownedBy', to: gruppe.id, props: {} },
    ],
  });

  await leitung.goto(`/play/alley?place=${strasse.id}`);
  const woche = leitung.getByRole('region', { name: 'The week' });
  await woche.getByRole('button', { name: /Roll the week/ }).click();
  const ergebnis = woche.getByRole('status', { name: 'This week' });
  await expect(ergebnis).toContainText('Put into');
  await expect(ergebnis).toContainText(truhe.name);

  /* Gasse 0 → Ansehen 1; Verpflegung 1 × 1 + 1 = 2; Abend 2 gp; Woche 14 − 2.8 − 1 = 10.2 gp. */
  await leitung.goto(`/artikel/${truhe.id}`);
  const vor = leitung.getByRole('region', { name: 'Not stowed' }).first();
  /* 1020 Kupfer, wie der Beutel sie zeigt: 1 pp 2 sp. */
  await expect(vor).toContainText('Coins: 1 pp 2 sp');
  await vor.locator('[data-muenzen-vor]').getByRole('button', { name: 'Stow' }).click();
  await expect(leitung.locator('[data-muenzen-vor]')).toHaveCount(0);
  await expect(leitung.getByRole('spinbutton', { name: 'pp' }).first()).toHaveValue('1');
  await expect(leitung.getByRole('spinbutton', { name: 'sp' }).first()).toHaveValue('2');
});
