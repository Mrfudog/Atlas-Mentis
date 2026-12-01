/**
 * **Der Spieltisch in Play** (Auftrag der Leitung 01.12.2026, REQ-409
 * vorgeschlagen): unter der Karte die eigene Figur mit Bogen und Zug, die
 * Gruppe mit allen Mitgliedern (einklappbar), das Gruppeninventar und was
 * der Gruppe gehört. Die Leitung sieht alles und wählt, wessen Bogen; die
 * Spielerin sieht ihre Figur und kein verborgenes Mitglied, keinen
 * verborgenen Besitz. Erfundene Artikel, kein Kampagneninhalt.
 */
import { test, expect } from './hilfen';

test('Play is the table: character, party with folding members, party inventory and holdings — sieved for the player', async ({
  leitung,
  spielerin,
  api,
  lauf,
  eindeutig,
}) => {
  const tisch = (await (await (await api.als('leitung')).get('/api/play/table')).json()) as { parties: { id: string; name: string }[] };
  const gruppe = tisch.parties[0]!;
  const fertig = { 'Status.status': 'ready' };
  const verborgen = await api.anlegen('leitung', 'Creature', eindeutig('Silent ally'), {
    fields: { ...fertig, 'Visibility.audience': 'gm' },
    relations: [{ type: 'memberOfParty', to: gruppe.id }],
  });
  /* Die Gruppe trägt eine Truhe (`carries`), falls sie noch keine hat. */
  const leitungApi = await api.als('leitung');
  const g = (await (await leitungApi.get(`/api/entities/${gruppe.id}`)).json()) as { relations?: { type: string; to: string }[]; refs?: unknown };
  if (!(g.relations ?? []).some((r) => r.type === 'carries')) {
    const truhe = await api.anlegen('leitung', 'Inventory', eindeutig('Band chest'), { fields: fertig });
    delete g.refs;
    const r = await leitungApi.put(`/api/entities/${gruppe.id}`, { data: { ...g, relations: [...(g.relations ?? []), { id: `${gruppe.id}~carries-e2e`, type: 'carries', to: truhe.id, props: {} }] } });
    /* Desktop und Telefon laufen parallel: hat der andere Lauf schon angehängt (409), ist es gut. */
    expect(r.ok() || r.status() === 409, await r.text()).toBe(true);
  }
  const haus = await api.anlegen('leitung', 'Place', eindeutig('Lantern house'), {
    fields: { ...fertig, 'Place.stage': 2 },
    relations: [{ type: 'ownedBy', to: gruppe.id }],
  });
  const keller = await api.anlegen('leitung', 'Place', eindeutig('Secret cellar'), {
    fields: { ...fertig, 'Visibility.audience': 'gm' },
    relations: [{ type: 'ownedBy', to: gruppe.id }],
  });

  /* Eine Sitzung mit Szene: die Leitung sieht beide als eigene Panels, die Spielerin nicht. */
  const szene = await api.anlegen('leitung', 'Scene', eindeutig('Harbour scene'), { fields: fertig });
  const sitzung = await api.anlegen('leitung', 'Session', eindeutig('Table session'), {
    fields: { ...fertig, 'Session.activeScene': szene.id },
  });

  /* Die Leitung: die Bühne mit dem Board in der Mitte, Gruppe mit allen, Bogen nach Wahl, Besitz. */
  await leitung.goto(`/play?session=${sitzung.id}`);
  await expect(leitung.getByRole('heading', { name: /Play/, level: 1 })).toContainText('GM');
  const buehne = leitung.getByRole('region', { name: 'Stage' });
  await expect(buehne.locator('nw-board')).toBeVisible();
  await expect(leitung.locator('details.gm h2', { hasText: 'Scene' })).toBeVisible();
  const amTisch = leitung.getByRole('region', { name: 'At the table' });
  await expect(amTisch).toBeVisible();
  const mitglied = amTisch.locator('li', { hasText: lauf.figur.name }).first();
  await expect(mitglied).toBeVisible();
  await expect(amTisch.getByText(verborgen.name)).toBeVisible();
  await mitglied.locator('summary').first().click();
  /* Aufgeklappt: die Kurzansicht des Mitglieds, erst jetzt geholt. */
  await expect(mitglied.locator('nw-vorschau')).toBeVisible();
  await expect(amTisch.getByRole('link', { name: haus.name })).toBeVisible();
  await expect(amTisch.getByRole('link', { name: keller.name })).toBeVisible();

  /* Die Spielerin: dieselbe Bühne, ihre Figur mit Bogen, Zug auf Klick, Inventar; nichts Verborgenes, keine Leitungs-Panels. */
  await spielerin.goto(`/play?session=${sitzung.id}`);
  await expect(spielerin.getByRole('heading', { name: /Play/, level: 1 })).toContainText('Player');
  await expect(spielerin.getByRole('region', { name: 'Stage' }).locator('nw-board')).toBeVisible();
  await expect(spielerin.locator('details.gm')).toHaveCount(0);
  const ihrer = spielerin.getByRole('region', { name: 'At the table' });
  await expect(ihrer.getByRole('heading', { name: 'Your character' })).toBeVisible();
  await expect(ihrer.getByLabel('Character sheet header')).toBeVisible();
  await ihrer.locator('details.figur > details.zug > summary').first().click();
  await expect(ihrer.locator('li', { hasText: lauf.figur.name }).first()).toContainText('you');
  await expect(ihrer.getByText(verborgen.name)).toHaveCount(0);
  await expect(ihrer.getByRole('link', { name: haus.name })).toBeVisible();
  await expect(ihrer.getByRole('link', { name: keller.name })).toHaveCount(0);
  await ihrer.locator('details.gruppe > details.inventar > summary').first().click();
  await expect(ihrer.locator('details.gruppe > details.inventar nw-verlinkt').first()).toBeVisible();
});
