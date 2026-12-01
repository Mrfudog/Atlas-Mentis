/**
 * Der Filter-Baukasten (REQ-404): der Filter steht in der Adresse, also
 * ist ein Link eine Liste — aus Visibility springt die Zählung einer Ebene
 * ins Kompendium, eine Adresse mit `f=@layer:…` filtert dort, die Leiste
 * zeigt Chips und „Reset“. Gerechnet wird am Server: über denselben Link
 * sieht die Spielerin nur, was sie ohnehin sieht.
 *
 * Am Desktop schaut die Leitung, am Telefon die Spielerin.
 */
import { test, expect } from './hilfen';

test('a link with filters opens the filtered list, and Reset clears it', async ({ leitung, spielerin, api, lauf, eindeutig }, info) => {
  const telefon = info.project.name === 'phone';
  const seite = telefon ? spielerin : leitung;
  const wort = eindeutig('Fb').replace(/\s+/g, '-');
  const ebene = [{ type: 'inLayer', to: lauf.campaign.layer }];
  const offen = await api.anlegen('leitung', 'Item', `${wort} Lantern`, { fields: { 'Status.status': 'ready' }, relations: ebene });
  const geheim = await api.anlegen('leitung', 'Item', `${wort} Key`, { fields: { 'Status.status': 'ready', 'Visibility.audience': 'gm' }, relations: ebene });

  const f = encodeURIComponent(`@layer:${lauf.campaign.layer}`);
  await seite.goto(`/compendium?type=Item&q=${encodeURIComponent(wort)}&f=${f}`);
  const leiste = seite.locator('nw-filterleiste');
  await expect(leiste.getByText(/^Layer: /)).toBeVisible();
  await expect(leiste.getByText(`“${wort}”`)).toBeVisible();
  const tabelle = seite.getByRole('table');
  await expect(tabelle.getByText(offen.name)).toBeVisible();
  if (telefon) await expect(tabelle.getByText(geheim.name)).toHaveCount(0);
  else await expect(tabelle.getByText(geheim.name)).toBeVisible();

  /* Ein Chip geht mit ×, die Adresse folgt. */
  await leiste.getByRole('button', { name: /^Remove filter Layer: / }).click();
  await expect(seite).not.toHaveURL(/f=/);
  await expect(seite).toHaveURL(/q=/);

  /* Reset nimmt alles: Art, Suche, Facetten. */
  await leiste.getByRole('button', { name: 'Reset' }).click();
  await expect(seite).not.toHaveURL(/q=|type=|f=/);
  await expect(leiste.getByRole('button', { name: 'Reset' })).toHaveCount(0);
});

test('a count in Visibility jumps into the Compendium with that layer', async ({ leitung, api, lauf, eindeutig }, info) => {
  test.skip(info.project.name === 'phone', 'Visibility is the GM’s page; the jump is the same link on the phone');
  const wort = eindeutig('Fv').replace(/\s+/g, '-');
  await api.anlegen('leitung', 'Item', `${wort} Lamp`, { fields: { 'Status.status': 'ready' }, relations: [{ type: 'inLayer', to: lauf.campaign.layer }] });
  await leitung.goto(`/campaign?c=${lauf.campaign.id}&tab=visibility`);
  const zahl = leitung.locator(`td.zahl a`).first();
  await expect(zahl).toBeVisible();
  await zahl.click();
  await expect(leitung).toHaveURL(/\/compendium\?.*f=%40layer%3A|\/compendium\?.*f=@layer:/);
  await expect(leitung.locator('nw-filterleiste').getByText(/^Layer: /)).toBeVisible();
});

test('the image filter lives in the address', async ({ leitung, spielerin, api, eindeutig }, info) => {
  const telefon = info.project.name === 'phone';
  const seite = telefon ? spielerin : leitung;
  const wort = eindeutig('Fi').replace(/[\s_-]+/g, '');
  await api.bild('leitung', `${wort} gate`);
  await seite.goto(`/images?q=${wort}`);
  const raster = seite.getByRole('list', { name: 'Images' });
  await expect(raster.getByText(`${wort} gate`, { exact: true })).toBeVisible();
  const leiste = seite.locator('nw-filterleiste');
  await expect(leiste.getByText(`“${wort}”`)).toBeVisible();
  await expect(leiste.locator('.anzahl')).toHaveText('1 image');
  await leiste.getByRole('button', { name: 'Reset' }).click();
  await expect(seite).not.toHaveURL(/q=/);
});

test('a place filter lists what stands there, and Reset goes back to the default group', async ({ leitung, spielerin, api, lauf, eindeutig }, info) => {
  const telefon = info.project.name === 'phone';
  const seite = telefon ? spielerin : leitung;
  const wort = eindeutig('Fo').replace(/\s+/g, '-');
  const ebene = [{ type: 'inLayer', to: lauf.campaign.layer }];
  const fertig = { 'Status.status': 'ready' };
  const kueste = await api.anlegen('leitung', 'Place', `${wort} Coast`, { fields: fertig, relations: ebene });
  const stadt = await api.anlegen('leitung', 'Place', `${wort} Town`, { fields: fertig, relations: [...ebene, { type: 'partOf', to: kueste.id }] });
  const hafen = await api.anlegen('leitung', 'Place', `${wort} Harbour`, { fields: fertig, relations: [...ebene, { type: 'partOf', to: stadt.id }] });
  const gruft = await api.anlegen('leitung', 'Place', `${wort} Crypt`, { fields: { ...fertig, 'Visibility.audience': 'gm' }, relations: [...ebene, { type: 'partOf', to: stadt.id }] });

  await seite.goto(`/compendium?f=${encodeURIComponent(`@in:${kueste.id}`)}`);
  const leiste = seite.locator('nw-filterleiste');
  await expect(leiste.getByText(`In: ${kueste.name}`)).toBeVisible();
  const tabelle = seite.getByRole('table');
  await expect(tabelle.getByText(stadt.name)).toBeVisible();
  await expect(tabelle.getByText(hafen.name)).toBeVisible();
  await expect(tabelle.getByText(kueste.name, { exact: true })).toHaveCount(0);
  if (telefon) await expect(tabelle.getByText(gruft.name)).toHaveCount(0);
  else await expect(tabelle.getByText(gruft.name)).toBeVisible();

  /* Reset nimmt auch eine gewählte Filtergruppe weg (Leitung, 01.12.2026). */
  await seite.goto(`/compendium?view=all&f=${encodeURIComponent(`@in:${kueste.id}`)}`);
  await leiste.getByRole('button', { name: 'Reset' }).click();
  await expect(seite).not.toHaveURL(/view=|f=/);
});

test('crafting, maps and the article list of a campaign keep their filter in the address', async ({ leitung, spielerin, api, lauf, eindeutig }, info) => {
  const telefon = info.project.name === 'phone';
  const seite = telefon ? spielerin : leitung;
  const wort = eindeutig('Fc').replace(/\s+/g, '-');
  const ebene = [{ type: 'inLayer', to: lauf.campaign.layer }];
  await api.anlegen('leitung', 'Place', `${wort} Mill`, { fields: { 'Status.status': 'ready' }, relations: ebene });

  /* Crafting: die Suche kommt aus der Adresse und steht als Chip da; Reset leert beides. */
  await seite.goto(`/crafting?q=${wort}`);
  const rezepte = seite.getByRole('group', { name: 'Active recipe filters' });
  await expect(rezepte.getByText(`“${wort}”`)).toBeVisible();
  await expect(seite.getByRole('searchbox', { name: 'Search recipes' })).toHaveValue(wort);
  await rezepte.getByRole('button', { name: 'Reset' }).click();
  await expect(seite).not.toHaveURL(/q=/);

  /* Maps: dasselbe — mit einer Karte, sonst steht keine Liste da. Die
     Karte der Leitung ist für die Spielerin nicht freigegeben, also prüft
     die Leitung; gefiltert wird im Browser, ohne Sieb dazwischen. */
  const kartenSeite = leitung;
  const bild = await api.bild('leitung', `${wort.replace(/-/g, '')} chart`);
  const benutzt = await (await api.als('leitung')).post(`/api/assets/${bild}/use`, { data: { as: 'map' } });
  expect(benutzt.ok(), await benutzt.text()).toBe(true);
  await kartenSeite.goto(`/maps?q=${wort.replace(/-/g, '')}`);
  const karten = kartenSeite.getByRole('group', { name: 'Active map filters' });
  await expect(karten.getByText(`“${wort.replace(/-/g, '')}”`)).toBeVisible();
  await expect(karten.locator('.anzahl')).toHaveText('1 map');
  await karten.getByRole('button', { name: `Remove filter “${wort.replace(/-/g, '')}”` }).click();
  await expect(kartenSeite).not.toHaveURL(/q=/);

  /* Articles and their layers (nur die Leitung pflegt die Kampagne). */
  if (telefon) return;
  await leitung.goto(`/campaign?c=${lauf.campaign.id}&tab=visibility&aq=${wort}`);
  const liste = leitung.locator('nw-kampagnen-artikel');
  await expect(liste.getByRole('searchbox', { name: 'Search by name' })).toHaveValue(wort);
  const leiste = liste.getByRole('group', { name: 'Active filters of the article list' });
  await expect(leiste.locator('.anzahl')).toHaveText('1 article');
  await liste.getByRole('combobox', { name: 'Type' }).selectOption('Place');
  await expect(leitung).toHaveURL(/af=%40type%3APlace|af=@type:Place/);
  await leiste.getByRole('button', { name: 'Reset' }).click();
  await expect(leitung).not.toHaveURL(/aq=|af=/);
});
