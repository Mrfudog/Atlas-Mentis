/**
 * **Die Leseansicht ist die Buchansicht** (REQ-419, Wunsch der Leitung vom
 * 03.12.2026): ein Kapitel liest sich wie ein Regelbuch.
 *
 * - Ein Kasten (`Paragraph.kind: sidebar`, wie der Importer ein 5e.tools-
 *   `inset` schreibt) steht als Kasten mit seinem Kopf, ein Zitat mit
 *   seiner Herkunft.
 * - Ein eingebetteter Statblock (`Embed`) steht als Statblock im Text,
 *   nicht nur als Verweis.
 * - Der erste Absatz nach dem Kapitelkopf hat die Initiale.
 * - Bei 1360 px läuft der Text in zwei Spalten, auf Wunsch in einer; bei
 *   390 px immer in einer.
 * - Die Spielerin sieht denselben Satz ohne den Teil, den die Leitung
 *   verbirgt (gesiebt am Server).
 *
 * Der Bildvergleich: derselbe Kasten in der Leseansicht und auf der
 * Kapitelseite (Element `parts`) ist derselbe Baustein — gleiche Kopfzeile,
 * gleiche Rahmenfarbe, gleiche Schrift.
 */
import { test, expect } from './hilfen';

const RUMPF =
  'The fog rolls in from the harbour every night, and the watch lights its lamps along the pier. ' +
  'Nobody knows who first lit them, but every sailor knows the rule: a lamp that goes out is a ship that does not come home. ';

test('a chapter reads like a rule book: insets, quotes, statblocks, two columns', async ({ leitung, spielerin, api, eindeutig, lauf }, info) => {
  const fertig = { 'Status.status': 'ready' };
  /* Kapitel landen in der Strukturebene der Kampagne (Migration 176); die Teile legen wir dazu. */
  const ebene = `${lauf.campaign.layer}_structure`;
  const kapitel = await api.anlegen('leitung', 'Chapter', eindeutig('Chapter 1: The Harbour'), {
    fields: fertig,
    relations: [{ type: 'inLayer', to: ebene }],
  });
  const teil = async (art: string, name: string, rank: number, fields: Record<string, unknown>) =>
    api.anlegen('leitung', art, eindeutig(name), {
      fields: { ...fertig, ...fields },
      relations: [
        { type: 'partOf', to: kapitel.id, props: { rank } },
        { type: 'inLayer', to: ebene },
      ],
    });
  await teil('Paragraph', 'Intro', 1, { 'Prose.paragraph': RUMPF.repeat(3) });
  await teil('Paragraph', 'Inset', 2, {
    'Paragraph.kind': 'sidebar',
    'Prose.paragraph': '> **Variant: Lamp Oaths**\n>\n> A character who lights a lamp may swear an oath.',
  });
  await teil('Paragraph', 'Quote', 3, {
    'Paragraph.kind': 'quote',
    'Prose.paragraph': '> The lamps remember.\n>\n> — Old Harbourmaster',
  });
  await teil('Paragraph', 'More', 4, { 'Prose.paragraph': RUMPF.repeat(4) });
  const sb = await api.anlegen('leitung', 'Statblock', eindeutig('Harbour Ghoul'), {
    fields: { ...fertig, 'Statblock.ac': 12, 'Statblock.hp': 22, 'Statblock.size': 'medium', 'Statblock.creatureType': 'undead' },
  });
  /* Ein Statblock ist per Vorgabe der Art nur für die Leitung (REQ-405); dieser ist freigegeben. */
  await api.setzen('leitung', sb.id, { Visibility: { audience: 'public' } });
  await teil('Embed', 'Ghoul embed', 5, { 'Embed.target': sb.id });
  const geheim = await teil('Paragraph', 'GM only', 6, { 'Prose.paragraph': 'The harbourmaster is the ghoul.' });
  await api.setzen('leitung', geheim.id, { Visibility: { audience: 'gm' } });

  const url = `/artikel/${ebene}?tab=read&at=${kapitel.id}`;
  await leitung.goto(url);
  const text = leitung.locator('main.lesetext');
  await expect(text.getByText('The lamps remember.')).toBeVisible();

  /* Der Kasten mit Kopf, das Zitat mit Herkunft. */
  const kasten = text.locator('aside.kasten', { hasText: 'Lamp Oaths' });
  await expect(kasten.locator('.kasten-kopf')).toHaveText('Variant: Lamp Oaths');
  await expect(kasten).not.toContainText('**');
  await expect(text.locator('blockquote.zitat footer')).toContainText('Old Harbourmaster');

  /* Der Statblock steht im Text, mit seinen Zahlen. */
  const block = text.locator('nw-buch-einbettung.statblock');
  await expect(block.getByRole('heading', { name: sb.name })).toBeVisible();
  await expect(block).toContainText('Armor Class');
  await expect(block).toContainText('12');

  /* Die Initiale am ersten Absatz. */
  await expect(text.locator('nw-buchblock.initiale').first()).toContainText('The fog rolls in');
  await expect(text.getByText('The harbourmaster is the ghoul.')).toBeVisible();

  const satz = text.locator('.satz').filter({ has: leitung.locator(`[data-id="${kapitel.id}"]`) });
  const spalten = async () => Number(await satz.evaluate((el) => getComputedStyle(el).columnCount === 'auto' ? 1 : getComputedStyle(el).columnCount));
  if (info.project.name === 'desktop') {
    await expect.poll(spalten).toBe(2);
    await info.attach('buchansicht-zwei-spalten', { body: await text.screenshot(), contentType: 'image/png' });
    await leitung.getByRole('button', { name: 'One column' }).click();
    await expect.poll(spalten).toBe(1);
    await leitung.getByRole('button', { name: 'Two columns' }).click();
    await expect.poll(spalten).toBe(2);
  } else {
    await expect.poll(spalten).toBe(1);
    /* Nichts ragt über den Rand. */
    const breit = await leitung.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(breit).toBeLessThanOrEqual(1);
    await info.attach('buchansicht-telefon', { body: await text.screenshot(), contentType: 'image/png' });
  }

  /* Derselbe Baustein auf der Kapitelseite (Element `parts`): Bildvergleich des Kastens. */
  const imLesen = await kasten.evaluate((el) => {
    const s = getComputedStyle(el);
    const k = getComputedStyle(el.querySelector('.kasten-kopf')!);
    return { rand: s.borderTopColor, schrift: s.fontFamily, kopf: k.fontFamily, farbe: k.color };
  });
  await leitung.goto(`/artikel/${kapitel.id}`);
  const aufSeite = leitung.locator('aside.kasten', { hasText: 'Lamp Oaths' });
  await expect(aufSeite.locator('.kasten-kopf')).toHaveText('Variant: Lamp Oaths');
  const dort = await aufSeite.evaluate((el) => {
    const s = getComputedStyle(el);
    const k = getComputedStyle(el.querySelector('.kasten-kopf')!);
    return { rand: s.borderTopColor, schrift: s.fontFamily, kopf: k.fontFamily, farbe: k.color };
  });
  expect(dort).toEqual(imLesen);

  /* Die Spielerin: derselbe Satz, ohne das Verborgene. */
  await spielerin.goto(url);
  const ihr = spielerin.locator('main.lesetext');
  await expect(ihr.locator('aside.kasten .kasten-kopf', { hasText: 'Lamp Oaths' })).toBeVisible();
  await expect(ihr.locator('nw-buch-einbettung.statblock')).toContainText('Armor Class');
  await expect(ihr.getByText('The harbourmaster is the ghoul.')).toHaveCount(0);
});
