/**
 * **Wie viele Abrufe eine Seite stellt** (T-398, REQ-397, Leistungsregeln
 * in docs/Performance.md): ein Statblock mit vielen Übungen fragt sie in
 * einem Abruf, ein Board holt seine Karten in einem, und keine Seite fragt
 * dasselbe zweimal gleichzeitig. Auf dev stellte die Artikelseite einer
 * Figur über hundert Abrufe — dieser Spec hält die Zahl, damit sie nicht
 * wieder wächst.
 */
import type { Page, Request } from '@playwright/test';
import { test, expect, type Angelegt } from './hilfen';

/** Die API-Abrufe einer Seite, bis das Netz ruhig ist; der Live-Kanal zählt nicht. */
async function abrufe(seite: Page, weg: string): Promise<string[]> {
  const gesehen: string[] = [];
  const mitschreiben = (r: Request) => {
    const u = new URL(r.url());
    if (u.pathname.startsWith('/api/') && u.pathname !== '/api/live') gesehen.push(`${r.method()} ${u.pathname}${u.search}`);
  };
  seite.on('request', mitschreiben);
  await seite.goto(weg);
  await seite.waitForLoadState('networkidle');
  seite.off('request', mitschreiben);
  return gesehen;
}

/** Was zweimal mit genau derselben Adresse gefragt wurde. */
const doppelt = (l: string[]) => [...new Set(l.filter((x, i) => l.indexOf(x) !== i))];

test('a statblock asks for all its proficiencies in one request', async ({ leitung, spielerin, api, eindeutig }) => {
  const fertig = { Status: { status: 'ready' } };
  const namen: string[] = [];
  for (let i = 0; i < 8; i++) {
    const s = await api.anlegen('leitung', 'Language', eindeutig(`Tongue ${i}`));
    await api.setzen('leitung', s.id, fertig);
    namen.push(s.name);
  }
  const sb = await api.anlegen('leitung', 'Statblock', eindeutig('Polyglot'), {
    /* Statblocks sind Spielenden verborgen (REQ-405, SV-1 b); dieser ist freigegeben, damit beide dieselbe Seite laden. */
    fields: { 'Proficiencies.proficient': namen, 'Status.status': 'ready', 'Visibility.audience': 'public' },
  });

  for (const seite of [leitung, spielerin]) {
    const l = await abrufe(seite, `/artikel/${sb.id}`);
    await expect(seite.getByRole('heading', { name: sb.name })).toBeVisible();
    const listen = l.filter((x) => x.startsWith('GET /api/list?') && x.includes('name='));
    expect(listen, l.join('\n')).toHaveLength(1);
    /* Früher je Name eine Suche (`of=…&q=…`). */
    expect(l.filter((x) => x.startsWith('GET /api/list?') && /[?&]q=/.test(x))).toHaveLength(0);
    expect(doppelt(l.filter((x) => x.startsWith('GET /api/list') || x.startsWith('GET /api/entities'))), l.join('\n')).toEqual([]);
    /* Bogen, Kopf und Abschnitte fragen gesammelt (`Bestand.holen`), nicht je für sich. */
    expect(l.filter((x) => x.startsWith('GET /api/entities?ids=')).length, l.join('\n')).toBeLessThanOrEqual(1);
    /* Auf dev dreimal nacheinander (29.10.): die Antwort gilt jetzt einen Seitenaufbau lang. */
    expect(l.filter((x) => x === 'GET /api/me/prefs'), l.join('\n')).toHaveLength(1);
    expect(l.length, l.join('\n')).toBeLessThanOrEqual(25);
  }
});

/**
 * **Ein Schaden fragt die Übungen nicht neu** (T-443): auf dev folgten nach
 * „− Damage" Dutzende `GET /api/list?of=Skill…` — je Übung eine, nach jedem
 * Neuholen des Artikels von vorn —, und der PUT stand hinter ihnen an.
 */
test('damage on the sheet does not look the proficiencies up again', async ({ leitung, api, eindeutig }) => {
  const bereit = { 'Status.status': 'ready' };
  const namen: string[] = [];
  for (let i = 0; i < 4; i++) {
    const s = await api.anlegen('leitung', 'Language', eindeutig(`Speech ${i}`));
    await api.setzen('leitung', s.id, { Status: { status: 'ready' } });
    namen.push(s.name);
  }
  const figur = await api.anlegen('leitung', 'PlayerCharacter', eindeutig('Brakka'), { fields: { ...bereit, 'Vitals.hp': 31 } });
  await api.anlegen('leitung', 'Statblock', eindeutig('Brakka stats'), {
    fields: { ...bereit, 'Statblock.ac': 14, 'Statblock.hp': 31, 'Statblock.speed': '30 ft.', 'Proficiencies.proficient': namen },
    relations: [{ type: 'belongsTo', to: figur.id }],
  });
  await leitung.goto(`/artikel/${figur.id}`);
  const hp = leitung.locator('nw-bogen').locator('.hpwert b, .khp b').first();
  await expect(hp).toHaveText('31');
  await leitung.waitForLoadState('networkidle');

  const danach: string[] = [];
  leitung.on('request', (r) => {
    const u = new URL(r.url());
    if (u.pathname.startsWith('/api/') && u.pathname !== '/api/live') danach.push(`${r.method()} ${u.pathname}${u.search}`);
  });
  await leitung.locator('nw-bogen').getByLabel('Amount').first().fill('3');
  await leitung.locator('nw-bogen button.dmg').first().click();
  await expect(hp).toHaveText('28');
  await leitung.waitForLoadState('networkidle');
  expect(danach.some((x) => x.startsWith('PUT /api/entities/')), danach.join('\n')).toBe(true);
  expect(danach.filter((x) => x.startsWith('GET /api/list?')), danach.join('\n')).toEqual([]);
});

test('a character page collects the articles its parts need into one request', async ({ leitung, spielerin, api, eindeutig }) => {
  /* Auf dev stellte die Artikelseite einer Figur acht `entities?ids` (29.10.):
     Bogen, Kopf, Abschnitte und Kennzahlen fragten je für sich. */
  const fertig = { 'Status.status': 'ready' };
  const klasse = await api.anlegen('leitung', 'Class', eindeutig('Warden'), { fields: { ...fertig, 'Class.hitDie': 10 } });
  const herkunft = await api.anlegen('leitung', 'Ancestry', eindeutig('Marshfolk'), { fields: fertig });
  const hintergrund = await api.anlegen('leitung', 'Background', eindeutig('Lamplighter'), { fields: fertig });
  const figur = await api.anlegen('spielerin', 'PlayerCharacter', eindeutig('Isolde'), {
    fields: fertig,
    relations: [
      { type: 'hasAncestry', to: herkunft.id },
      { type: 'hasBackground', to: hintergrund.id },
      { type: 'hasClass', to: klasse.id, props: { level: 2 } },
    ],
  });
  await api.anlegen('spielerin', 'Statblock', eindeutig('Isolde stats'), {
    fields: { ...fertig, 'Statblock.hp': 18, 'Statblock.ac': 15 },
    relations: [{ type: 'belongsTo', to: figur.id }],
  });

  for (const seite of [leitung, spielerin]) {
    const l = await abrufe(seite, `/artikel/${figur.id}`);
    await expect(seite.getByRole('heading', { name: figur.name }).first()).toBeVisible();
    expect(l.filter((x) => x.startsWith('GET /api/entities?ids=')).length, l.join('\n')).toBeLessThanOrEqual(2);
    expect(doppelt(l.filter((x) => x.startsWith('GET /api/entities'))), l.join('\n')).toEqual([]);
  }
});

test('a board fetches its cards in one request, not one per card', async ({ leitung, spielerin, api, eindeutig }) => {
  const fertig = { Status: { status: 'ready' } };
  const karten: Angelegt[] = [];
  for (let i = 0; i < 6; i++) {
    const k = await api.anlegen('leitung', 'Scene', eindeutig(`Card ${i}`));
    await api.setzen('leitung', k.id, fertig);
    karten.push(k);
  }
  const brett = await api.anlegen('leitung', 'Board', eindeutig('Many cards'), {
    relations: karten.map((k, i) => ({ type: 'placed', to: k.id, props: { x: 60 + 220 * (i % 3), y: 60 + 220 * Math.floor(i / 3) } })),
  });
  await api.setzen('leitung', brett.id, fertig);

  for (const seite of [leitung, spielerin]) {
    const l = await abrufe(seite, `/boards/${brett.id}`);
    await expect(seite.getByLabel('Board canvas').getByText(karten[5]!.name)).toBeVisible();
    const einzeln = l.filter((x) => karten.some((k) => x.includes(`/api/entities/${k.id}`)));
    expect(einzeln, l.join('\n')).toEqual([]);
    expect(l.filter((x) => x.startsWith('GET /api/entities/batch')), l.join('\n')).toHaveLength(1);
    /* Die Kurzfassung zuerst (REQ-399): Name und Art aller Karten in einer
       Listenfrage, während der Sammelabruf noch läuft — nicht je Karte.
       Eine zweite fragt danach, was an den Karten hängt (ihre Ebene). */
    const listen = l.filter((x) => x.startsWith('GET /api/list?'));
    expect(listen.length, l.join('\n')).toBeLessThanOrEqual(2);
    for (const k of karten) expect(listen.filter((x) => x.includes(k.id)), l.join('\n')).toHaveLength(1);
    expect(doppelt(l), l.join('\n')).toEqual([]);
  }
});

test('the help for a page loads only when asked for (T-348)', async ({ leitung }) => {
  await leitung.goto('/compendium');
  await leitung.waitForLoadState('networkidle');
  const knopf = leitung.getByRole('button', { name: 'Help for this page' }).filter({ visible: true });
  /* Am Telefon steht das „?“ womöglich nicht in der Kopfleiste. */
  test.skip((await knopf.count()) === 0, 'no help button at this width');
  await knopf.first().click();
  await expect(leitung.getByRole('dialog', { name: 'Help for this page' })).toBeVisible();
  await expect(leitung.getByRole('dialog', { name: 'Help for this page' }).locator('p').first()).not.toBeEmpty();
});

/**
 * **Das Popup der Kopfleiste** (T-496): die eigene Sicht kommt erst beim
 * Öffnen (`GET /api/me/view`, einmal), die Kopfleiste fragt beim
 * Seitenaufbau nur die Kampagne (`GET /api/campaigns`, einmal) — vorher und
 * nachher gleich viele Abrufe beim Laden. Ein Häkchen schreibt einmal und
 * fragt Kampagne und Schreibebene je einmal neu.
 */
test('the layers popup asks for the own view once, only when it opens', async ({ spielerin }) => {
  const l = await abrufe(spielerin, '/compendium');
  expect(l.filter((x) => x === 'GET /api/campaigns'), l.join('\n')).toHaveLength(1);
  expect(l.filter((x) => x.startsWith('GET /api/me/view')), l.join('\n')).toHaveLength(0);

  const offen: string[] = [];
  const mit = (r: Request) => {
    const u = new URL(r.url());
    if (u.pathname.startsWith('/api/') && u.pathname !== '/api/live') offen.push(`${r.method()} ${u.pathname}`);
  };
  spielerin.on('request', mit);
  await spielerin.locator('nw-stapel button.knopf').click();
  await expect(spielerin.getByRole('dialog', { name: 'Campaign & layers' }).locator('nw-meine-sicht fieldset')).toBeVisible();
  await spielerin.waitForLoadState('networkidle');
  spielerin.off('request', mit);
  expect(offen.filter((x) => x === 'GET /api/me/view'), offen.join('\n')).toHaveLength(1);
  expect(offen.length, offen.join('\n')).toBeLessThanOrEqual(2);
});

/**
 * **Die Besitzübersicht fragt einmal** (REQ-400): alle Gebäudezeilen einer
 * Strasse kommen in einem Abruf, nicht je Gebäude; ohne die Ansicht
 * „Holdings" wird sie gar nicht gefragt.
 */
test('the holdings of a street ask for all buildings in one request', async ({ spielerin, api, eindeutig }) => {
  const fertig = { 'Status.status': 'ready' };
  const strasse = await api.anlegen('leitung', 'Place', eindeutig('Counted alley'), { fields: fertig });
  for (let i = 0; i < 5; i++) {
    await api.anlegen('leitung', 'Place', eindeutig(`House ${i}`), { fields: { ...fertig, 'Place.stage': 1 }, relations: [{ type: 'partOf', to: strasse.id, props: { rank: i } }] });
  }
  const bild = await api.bild('leitung', eindeutig('counted'));
  await api.anlegen('leitung', 'Map', eindeutig('Counted map'), { fields: { ...fertig, 'Image.image': bild }, relations: [{ type: 'mapOf', to: strasse.id, props: {} }] });

  const ohne = await abrufe(spielerin, `/artikel/${strasse.id}`);
  expect(ohne.filter((x) => x.includes('/holdings')), ohne.join('\n')).toHaveLength(0);
  const mit = await abrufe(spielerin, `/artikel/${strasse.id}?view=holdings`);
  await expect(spielerin.getByRole('region', { name: 'Buildings' }).locator('tbody tr')).toHaveCount(5);
  expect(mit.filter((x) => x.startsWith(`GET /api/places/${strasse.id}/holdings`)), mit.join('\n')).toHaveLength(1);
  expect(doppelt(mit.filter((x) => x.includes('/holdings') || x.startsWith('GET /api/entities'))), mit.join('\n')).toEqual([]);
});

/**
 * **Play › Alley fragt einmal je Sache** (REQ-406): die Strasse samt
 * Taverne, Angestellten und Ausbau in einem Abruf, das Wochenbuch in
 * einem, die Dashboards einmal — kein Abruf je Gebäude oder Angestellter.
 */
test('Play › Alley asks once for the street, once for the week log', async ({ leitung, api, eindeutig }) => {
  /* Die Ebene, die Alley bringt, schaltet der Aufbau auf (`aufbau.ts`). */
  const fertig = { 'Status.status': 'ready' };
  const strasse = await api.anlegen('leitung', 'Place', eindeutig('Counted row'), { fields: fertig });
  const taverne = await api.anlegen('leitung', 'Tavern', eindeutig('Counted inn'), { fields: fertig, relations: [{ type: 'partOf', to: strasse.id, props: { rank: 0 } }] });
  for (let i = 0; i < 4; i++) {
    await api.anlegen('leitung', 'Place', eindeutig(`Counted shop ${i}`), { fields: { ...fertig, 'Place.stage': 1 }, relations: [{ type: 'partOf', to: strasse.id, props: { rank: i + 1 } }] });
    await api.anlegen('leitung', 'Creature', eindeutig(`Counted hand ${i}`), { fields: fertig, relations: [{ type: 'worksAt', to: taverne.id, props: { role: 'server', level: 1 } }] });
  }
  const l2 = await abrufe(leitung, `/play/alley?place=${strasse.id}`);
  await expect(leitung.getByRole('region', { name: 'Staff' }).getByRole('listitem')).toHaveCount(4);
  expect(l2.filter((x) => x.startsWith(`GET /api/places/${strasse.id}/holdings`)), l2.join('\n')).toHaveLength(1);
  expect(l2.filter((x) => x.startsWith('GET /api/rolls')), l2.join('\n')).toHaveLength(1);
  expect(l2.filter((x) => x.startsWith('GET /api/play/dashboards')), l2.join('\n')).toHaveLength(1);
  expect(l2.filter((x) => x.startsWith('GET /api/entities')), l2.join('\n')).toEqual([]);
  expect(doppelt(l2), l2.join('\n')).toEqual([]);
});

test('the crafting dashboard asks once for trades, recipes, orders and materials (REQ-401)', async ({ leitung, api, eindeutig }) => {
  const fertig = { 'Status.status': 'ready' };
  const beruf = await api.anlegen('leitung', 'Trade', eindeutig('Counted craft'), { fields: fertig });
  for (let i = 0; i < 4; i++) {
    await api.anlegen('leitung', 'Recipe', eindeutig(`Counted recipe ${i}`), { fields: { ...fertig, 'Recipe.trade': beruf.name } });
  }
  const l = await abrufe(leitung, '/crafting');
  await expect(leitung.getByRole('link', { name: `Trade ${beruf.name}` })).toContainText('4 recipes');
  expect(l.filter((x) => x.startsWith('GET /api/crafting')), l.join('\n')).toEqual(['GET /api/crafting/overview']);
  expect(l.filter((x) => x.startsWith('GET /api/entities')), l.join('\n')).toEqual([]);
  expect(doppelt(l), l.join('\n')).toEqual([]);
});

test('a session page with its board and scenes asks once per thing (REQ-401, REQ-402)', async ({ leitung, api, eindeutig }) => {
  const fertig = { Status: { status: 'ready' } };
  const sitzung = await api.anlegen('leitung', 'Session', eindeutig('Session with board'));
  const szenen: Angelegt[] = [];
  for (let i = 0; i < 4; i++) {
    const s = await api.anlegen('leitung', 'Scene', eindeutig(`Scene ${i}`), { relations: [{ type: 'partOf', to: sitzung.id, props: { rank: (i + 1) * 10 } }] });
    await api.setzen('leitung', s.id, fertig);
    szenen.push(s);
  }
  const brett = await api.anlegen('leitung', 'Board', eindeutig('Running order'), {
    relations: [{ type: 'partOf', to: sitzung.id }, ...szenen.map((k, i) => ({ type: 'placed', to: k.id, props: { x: 60 + 220 * i, y: 60 } }))],
  });
  for (const a of [sitzung, brett]) await api.setzen('leitung', a.id, fertig);

  const l = await abrufe(leitung, `/artikel/${sitzung.id}`);
  await expect(leitung.getByRole('region', { name: 'Scenes', exact: true }).locator('.schritt')).toHaveCount(4);
  await expect(leitung.getByLabel(/Board canvas/).getByText(szenen[3]!.name)).toBeVisible();
  /* Keine Szene einzeln: die Karten des Boards kommen im Sammelabruf. */
  const einzeln = l.filter((x) => szenen.some((k) => x.startsWith(`GET /api/entities/${k.id}`)));
  expect(einzeln, l.join('\n')).toEqual([]);
  expect(doppelt(l), l.join('\n')).toEqual([]);
  expect(l.length, l.join('\n')).toBeLessThanOrEqual(30);
  console.log(`Abrufe Sitzungsseite: ${l.length}\n${l.join('\n')}`);
});

/**
 * **Die Leiste von Play fragt einmal** (D106): `GET /api/play/dashboards`
 * je Seitenaufbau einmal, und ein Wechsel zwischen den Reitern (Play →
 * Boards → Play) fragt nicht neu — die Leiste steht auf jeder dieser Seiten.
 */
test('the Play bar asks once for the dashboards and not again between its tabs (D106)', async ({ leitung }) => {
  const l = await abrufe(leitung, '/play');
  await expect(leitung.getByRole('navigation', { name: 'Play dashboards' }).getByRole('link', { name: 'Boards', exact: true })).toBeVisible();
  /* Nur die eigene Frage: `GET /api/play` holt der Tisch neu, wenn der
     Live-Kanal geschriebene Artikel meldet — parallele Specs schreiben. */
  expect(l.filter((x) => x === 'GET /api/play/dashboards'), l.join('\n')).toHaveLength(1);
  /* Die Aufnahme (REQ-196) fragt höchstens einmal (ein paralleler Spec kann über den Live-Kanal
     eine Aufnahme melden); Sitzungen und Mikrofone fragt sie erst beim Aufklappen. */
  expect(l.filter((x) => x === 'GET /api/recording').length, l.join('\n')).toBeLessThanOrEqual(1);

  const danach: string[] = [];
  const mit = (r: Request) => {
    const u = new URL(r.url());
    if (u.pathname === '/api/play/dashboards') danach.push(u.pathname);
  };
  leitung.on('request', mit);
  await leitung.getByRole('navigation', { name: 'Play dashboards' }).getByRole('link', { name: 'Boards', exact: true }).click();
  await expect(leitung.getByRole('heading', { name: 'Boards', level: 1 })).toBeVisible();
  await leitung.getByRole('navigation', { name: 'Play dashboards' }).getByRole('link', { name: 'Table', exact: true }).click();
  await expect(leitung.getByRole('heading', { name: 'Play', level: 1 })).toBeVisible();
  await leitung.waitForLoadState('networkidle');
  leitung.off('request', mit);
  expect(danach).toEqual([]);
});

/**
 * **„On the table" und „Take into play" fragen einmal** (#542, P1, P2):
 * Sitzungs- und Kartenseite holen den Tisch (`GET /api/play`) genau einmal
 * und nur für die Leitung; die Spielerin fragt ihn gar nicht.
 */
test('session and map page ask for the table once, and only for the GM (#542)', async ({ leitung, spielerin, api, eindeutig }) => {
  const fertig = { Status: { status: 'ready' } };
  const bild = await api.bild('leitung', eindeutig('counted table'));
  const karte = await api.anlegen('leitung', 'Map', eindeutig('Counted table map'), { fields: { 'Image.image': bild } });
  const sitzung = await api.anlegen('leitung', 'Session', eindeutig('Counted table session'));
  for (const a of [karte, sitzung]) await api.setzen('leitung', a.id, fertig);
  const tisch = (l: string[]) => l.filter((x) => x === 'GET /api/play' || x.startsWith('GET /api/play?'));

  const gmSitzung = await abrufe(leitung, `/artikel/${sitzung.id}`);
  await expect(leitung.getByRole('region', { name: 'On the table' })).toBeVisible();
  expect(tisch(gmSitzung), gmSitzung.join('\n')).toHaveLength(1);
  expect(doppelt(gmSitzung), gmSitzung.join('\n')).toEqual([]);
  console.log(`Abrufe Sitzungsseite (Leitung, mit On the table): ${gmSitzung.length}`);

  const gmKarte = await abrufe(leitung, `/artikel/${karte.id}`);
  expect(tisch(gmKarte), gmKarte.join('\n')).toHaveLength(1);
  expect(doppelt(gmKarte), gmKarte.join('\n')).toEqual([]);
  console.log(`Abrufe Kartenseite (Leitung, mit Take into play): ${gmKarte.length}`);

  for (const weg of [`/artikel/${sitzung.id}`, `/artikel/${karte.id}`]) {
    const l = await abrufe(spielerin, weg);
    expect(tisch(l), l.join('\n')).toEqual([]);
    console.log(`Abrufe ${weg.includes(karte.id) ? 'Kartenseite' : 'Sitzungsseite'} (Spielerin): ${l.length}`);
  }
});
