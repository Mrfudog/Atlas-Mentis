/**
 * **Die Sitzung zeigt ihr Board und ihr Kapitel; Board-Karten laden
 * sichtbar** (REQ-399, Wunsch der Leitung vom 30.11. zu Session 10).
 *
 * 1. Die Session zeigt ganz oben das Board, das zu ihr gehört (seit
 *    REQ-470 das Board selbst, sein Name öffnet es), und das Kapitel, zu dem sie gehört,
 *    aufklappbar — aufgeklappt mit seinem Inhalt. Die Spielerin sieht ein
 *    Kapitel nicht, das die Leitung verbirgt.
 * 2. Auf dem Board steht eine Karte, deren Artikel noch lädt, mit ihrem
 *    Titel und einer Ladeanzeige, nicht als „Not here"; „Not here" nur,
 *    wo der Server sagt, dass es sie für diesen Betrachter nicht gibt.
 *
 * Bei 1360 und 390 px (Projekte), als Leitung und Spielerin.
 */
import { test, expect } from './hilfen';

test('a session shows its board and its chapter, expandable', async ({ leitung, spielerin, api, eindeutig }) => {
  const fertig = { Status: { status: 'ready' } };
  const kapitel = await api.anlegen('leitung', 'Arc', eindeutig('Waterfest'), {
    fields: { 'Description.description': 'The city celebrates on the harbour.' },
  });
  const geheim = await api.anlegen('leitung', 'Arc', eindeutig('Hidden plot'), {
    fields: { 'Description.description': 'Only the GM knows.' },
  });
  const sitzung = await api.anlegen('leitung', 'Session', eindeutig('Session 10'), {
    relations: [
      { type: 'partOf', to: kapitel.id },
      { type: 'partOf', to: geheim.id },
    ],
  });
  const brett = await api.anlegen('leitung', 'Board', eindeutig('Session 10: running order'), {
    relations: [{ type: 'partOf', to: sitzung.id }],
  });
  for (const a of [kapitel, geheim, sitzung, brett]) await api.setzen('leitung', a.id, fertig);
  await api.setzen('leitung', geheim.id, { Visibility: { audience: 'gm' } });

  await leitung.goto(`/artikel/${sitzung.id}`);
  const boards = leitung.getByRole('region', { name: 'Board', exact: true });
  await expect(boards.getByRole('link', { name: brett.name, exact: true })).toBeVisible();
  const kapitelListe = leitung.getByRole('region', { name: 'Chapters' });
  /* Seit REQ-471 trägt der einklappbare Bereich den Titel; beide Kapitel stehen da. */
  await expect(kapitelListe.locator('details')).toHaveCount(2);
  const zeile = kapitelListe.locator('details', { hasText: kapitel.name });
  /* Zu: der Inhalt ist noch nicht gezeichnet. */
  await expect(zeile).not.toHaveAttribute('open', '');
  await expect(zeile).not.toContainText('The city celebrates on the harbour.');
  await zeile.locator('summary').click();
  await expect(zeile).toContainText('The city celebrates on the harbour.');
  /* „Open" führt zum Kapitel. */
  await zeile.getByRole('link', { name: 'Open' }).click();
  await expect(leitung).toHaveURL(new RegExp(`/artikel/${kapitel.id}`));

  /* Das Board öffnen: der Name in der Kachel führt hin. */
  await leitung.goto(`/artikel/${sitzung.id}`);
  await leitung.getByRole('region', { name: 'Board', exact: true }).getByRole('link', { name: brett.name, exact: true }).click();
  await expect(leitung).toHaveURL(new RegExp(`/(artikel|boards)/${brett.id}`));

  await spielerin.goto(`/artikel/${sitzung.id}`);
  const ihre = spielerin.getByRole('region', { name: 'Chapters' });
  await expect(ihre.locator('details', { hasText: kapitel.name })).toBeVisible();
  await expect(ihre.locator('details', { hasText: geheim.name })).toHaveCount(0);
  await expect(spielerin.getByRole('region', { name: 'Board', exact: true }).getByRole('link', { name: brett.name, exact: true })).toBeVisible();
});

test('a board card shows its title and a spinner while it loads, "Not here" only when it is gone', async ({ leitung, spielerin, api, eindeutig }) => {
  const fertig = { 'Status.status': 'ready' };
  const ort = await api.anlegen('leitung', 'Place', eindeutig('Yawning Portal'), {
    fields: { ...fertig, 'Description.description': 'A tavern around a well.' },
  });
  const verborgen = await api.anlegen('leitung', 'Place', eindeutig('Secret cellar'), {
    fields: fertig,
  });
  await api.setzen('leitung', verborgen.id, { Visibility: { audience: 'gm' } });
  const brett = await api.anlegen('leitung', 'Board', eindeutig('Running order'), { fields: fertig });
  const ctx = await api.als('leitung');
  const b = await (await ctx.get(`/api/entities/${brett.id}`)).json();
  const kacheln = [
    { id: `r-ort-${brett.id}`, type: 'placed', to: ort.id, props: { x: 20, y: 20, w: 290, h: 135, z: 1, view: 'quick' } },
    { id: `r-weg-${brett.id}`, type: 'placed', to: verborgen.id, props: { x: 340, y: 20, w: 290, h: 135, z: 1, view: 'quick' } },
  ];
  const res = await ctx.put(`/api/entities/${brett.id}`, { data: { ...b, relations: [...(b.relations ?? []), ...kacheln] } });
  expect(res.ok(), await res.text()).toBe(true);

  for (const [seite, sieht] of [
    [leitung, true],
    [spielerin, false],
  ] as const) {
    /* Den Sammelabruf und die Liste anhalten, bis die Ladeanzeige geprüft ist. */
    let los!: () => void;
    const halt = new Promise<void>((r) => (los = r));
    await seite.route(/\/api\/(entities\/batch|list)\?/, async (route) => {
      await halt;
      await route.continue();
    });
    await seite.goto(`/boards/${brett.id}`);
    const leinwand = seite.getByLabel('Board canvas');
    const karte = leinwand.locator('article', { hasText: ort.name });
    /* Der Titel steht schon (aus den Namen des Boards), dazu die Ladeanzeige. */
    await expect(karte).toBeVisible();
    await expect(karte.getByRole('status')).toBeVisible();
    await expect(leinwand).not.toContainText('Not here');
    los();
    await expect(karte).toContainText('A tavern around a well.');
    await expect(karte.getByRole('status')).toHaveCount(0);
    if (sieht) {
      await expect(leinwand.locator('article', { hasText: verborgen.name })).toBeVisible();
      await expect(leinwand).not.toContainText('Not here');
    } else {
      await expect(leinwand).toContainText('Not here');
      await expect(leinwand).not.toContainText(verborgen.name);
    }
  }
});
