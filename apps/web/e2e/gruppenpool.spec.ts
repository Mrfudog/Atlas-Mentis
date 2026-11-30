/**
 * Gruppenpool im Charakterassistenten (T-491): die Leitung wählt die
 * Vorgabe „Group pool" für die Testkampagne und trägt die am Tisch
 * gewürfelten Werte samt Zuschlägen an der Instanz ein; die Spielerin
 * (am Telefon) bzw. die Leitung (am Desktop) verteilt sie im Assistenten,
 * nimmt den Zuschlag auf CHA, und die Figur trägt ihn über `scoredWith`.
 *
 * Die Kampagne ist allen Specs gemeinsam: damit „Standard array" für
 * `charakter.spec.ts` bleibt, bekommt sie Standardreihe und Punktekauf
 * als eigene Instanzen dazu — einmal je Lauf, unter der Sperre, weil
 * desktop und phone zugleich ankommen.
 */
import { test, expect, mitSperre } from './hilfen';

const POOL = [18, 15, 13, 11, 11, 10];

test('a character from the group pool with an adjustment', async ({ leitung, spielerin, api, lauf, eindeutig }, info) => {
  const rolle = info.project.name === 'phone' ? 'spielerin' : 'leitung';
  const seite = rolle === 'spielerin' ? spielerin : leitung;
  const gm = await api.als('leitung');
  const kampagne = lauf.campaign.id;

  const methode = await mitSperre(async () => {
    const da = (await (await gm.get('/api/abilities')).json()) as { methods: { id: string; template?: string }[] };
    const finde = (t: string) => da.methods.find((m) => m.template === t)?.id;
    let id = finde('group-pool');
    if (!id) {
      for (const t of ['standard-array', 'point-buy', 'group-pool']) {
        if (finde(t)) continue;
        const r = await gm.post(`/api/campaigns/${kampagne}/ability-methods`, { data: { template: t } });
        expect(r.status()).toBe(201);
        if (t === 'group-pool') id = ((await r.json()) as { id: string }).id;
      }
      await api.setzen('leitung', id!, { AbilityMethod: { scores: POOL, adjustments: { 'Best rolls': 1, 'Worst rolls': -1 } } });
    }
    return id!;
  });

  /* Ein Neuwurf ist abgewiesen: die Werte stehen. */
  const wurf = await (await api.als(rolle)).post('/api/abilities/roll', { data: { method: methode, party: `pt_${kampagne}` } });
  expect(wurf.status()).toBe(409);

  await (await api.als(rolle)).put('/api/me/prefs/characterDraft', { data: { value: null } });
  const herkunft = await api.anlegen('leitung', 'Ancestry', eindeutig('Poolling'), { fields: { 'Status.status': 'ready' } });
  const hintergrund = await api.anlegen('leitung', 'Background', eindeutig('Dicer'), { fields: { 'Status.status': 'ready' } });
  const klasse = await api.anlegen('leitung', 'Class', eindeutig('Sharer'), { fields: { 'Status.status': 'ready', 'Class.hitDie': 8 } });
  const weiter = seite.getByRole('button', { name: 'Next', exact: true });

  await seite.goto('/characters/new');
  for (const name of [herkunft.name, hintergrund.name, klasse.name]) {
    await seite.getByText(name, { exact: true }).click();
    await weiter.click();
  }

  await expect(seite.getByRole('heading', { level: 2, name: 'Ability scores' })).toBeVisible();
  await seite.getByRole('radio', { name: /Group pool/ }).check();
  await expect(seite.getByText('Scores to assign:')).toContainText('18, 15, 13, 11, 11, 10');
  await expect(seite.getByRole('button', { name: /Roll for the party/ })).toHaveCount(0);
  const werte = { str: '13', dex: '15', con: '11', int: '11', wis: '10', cha: '18' };
  for (const [a, w] of Object.entries(werte)) await seite.getByRole('combobox', { name: a, exact: true }).selectOption(w);

  await seite.getByRole('combobox', { name: 'Adjustment', exact: true }).selectOption('Best rolls');
  await expect(seite.getByText('Pick the ability your adjustment goes to.')).toBeVisible();
  await seite.getByRole('combobox', { name: 'Adjustment on ability' }).selectOption('cha');
  const cha = seite.getByRole('row', { name: /^CHA/ });
  await expect(cha.getByRole('cell').last()).toHaveText('19');
  await weiter.click();

  await expect(seite.getByText(/Hit point maximum/)).toBeVisible();
  await weiter.click();
  await seite.getByText('Class and background').click();
  await weiter.click();
  const figur = eindeutig('Kynra');
  await seite.getByRole('textbox').first().fill(figur);
  await seite.getByRole('button', { name: 'Create character' }).click();
  await expect(seite).toHaveURL(/\/artikel\/e_[0-9a-f]+/);
  const id = /\/artikel\/(e_[0-9a-f]+)/.exec(seite.url())![1]!;

  const gespeichert = (await (await (await api.als(rolle)).get(`/api/entities/${id}`)).json()) as {
    relations?: { type: string; to: string; props?: Record<string, unknown> }[];
  };
  expect(gespeichert.relations?.find((r) => r.type === 'scoredWith')).toMatchObject({
    to: methode,
    props: { adjustment: 'Best rolls', ability: 'cha' },
  });
});
