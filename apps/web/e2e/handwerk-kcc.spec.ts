/**
 * **Handwerk 3b** (Leitung 1.12.): die Seite Crafting beschreibt zuerst
 * das Konzept — die Einleitung der Ebene, die Crafting bringt —, dann die
 * Berufe; ein Beruf ist für sich verständlich: wie er funktioniert (Regel,
 * Probe, DC, Zeit) und seine Rezepte, darunter eine Ausbaustufe der Allee.
 * Leitung und Spielerin, erfundene Texte.
 */
import { test, expect } from './hilfen';

test('crafting 3b: concept first, a trade explains itself, a building stage is one of its recipes', async ({ leitung, spielerin, api, lauf, eindeutig }) => {
  const fertig = { 'Status.status': 'ready' };
  /* Die Kampagnenebene bringt Crafting nach Play — und damit ihre Einleitung. */
  /* desktop und phone teilen die Testkampagne: nur setzen, wenn es fehlt, und bei 409 neu lesen. */
  const ctx = await api.als('leitung');
  for (let versuch = 0; versuch < 5; versuch++) {
    const ebene = (await (await ctx.get(`/api/entities/${lauf.campaign.layer}`)).json()) as { components: Record<string, Record<string, unknown>>; refs?: unknown };
    const play = (ebene.components['Layer']?.['play'] as string[] | undefined) ?? [];
    if (play.includes('crafting')) break;
    delete ebene.refs;
    const res = await ctx.put(`/api/entities/${lauf.campaign.layer}`, {
      data: { ...ebene, components: { ...ebene.components, Layer: { ...ebene.components['Layer'], play: [...play, 'crafting'] } } },
    });
    if (res.ok()) break;
    if (res.status() !== 409) throw new Error(`Kampagnenebene: ${res.status()} ${await res.text()}`);
  }
  const intro = await api.anlegen('leitung', 'Rule', eindeutig('Crafting: Introduction'), {
    fields: { ...fertig, 'Description.description': 'Gather materials, then make things at a workbench.' },
  });
  const kapitel = await api.anlegen('leitung', 'Rule', eindeutig('Crafting: Glasswork'), { fields: { ...fertig, 'Description.description': 'Glassworkers blow glass.' } });
  const beruf = await api.anlegen('leitung', 'Trade', eindeutig('Glasswork'), {
    fields: { ...fertig, 'Trade.tools': ['Glassblower’s Tools'], 'Description.description': 'Glassworkers blow glass.' },
    relations: [{ type: 'variantOf', to: kapitel.id, props: {} }],
  });
  const sand = await api.anlegen('leitung', 'Material', eindeutig('Fine sand'), { fields: { ...fertig, 'Material.materialType': 'building material' } });
  const rezept = await api.anlegen('leitung', 'Recipe', eindeutig('Glass pane'), {
    fields: { ...fertig, 'Recipe.trade': beruf.name, 'Recipe.ability': 'dex', 'Recipe.dc': 11, 'Recipe.time': '2 hours' },
    relations: [{ type: 'needs', to: sand.id, props: { qty: 1 } }],
  });
  const stufe = await api.anlegen('leitung', 'BuildingStage', eindeutig('Glassworks II'), {
    fields: { ...fertig, 'BuildingStage.gold': 250 },
    relations: [{ type: 'partOf', to: beruf.id, props: {} }, { type: 'needs', to: sand.id, props: { qty: 6 } }],
  });

  for (const seite of [leitung, spielerin]) {
    /* Erst das Konzept, dann die Kacheln. */
    await seite.goto('/crafting');
    const konzept = seite.getByRole('region', { name: /^How crafting works/ });
    await expect(konzept.first()).toContainText('Gather materials, then make things at a workbench.');
    /* desktop und phone legen je eine Einleitung in dieselbe Testkampagne — die Seite zeigt eine davon. */
    await expect(konzept.first().getByRole('link', { name: 'Read the full introduction' })).toHaveAttribute('href', /^\/artikel\/e_/);
    void intro;
    /* Ins Buch (Handwerk 4): die Leseansicht der Ebene. */
    await expect(konzept.first().getByRole('link', { name: 'Open the book' })).toHaveAttribute('href', `/read/${lauf.campaign.layer}`);

    /* Der Beruf für sich: wie er funktioniert, und seine Rezepte samt Ausbaustufe. */
    await seite.goto(`/artikel/${beruf.id}`);
    const wie = seite.getByRole('region', { name: 'How this trade works' });
    await expect(wie).toContainText('DEX');
    await expect(wie).toContainText('DC 11');
    await expect(wie).toContainText('2 hours');
    await expect(wie.getByRole('link', { name: `Read the rules: ${kapitel.name}` })).toBeVisible();
    const liste = seite.getByRole('region', { name: 'Trade overview' });
    await expect(liste.getByRole('link', { name: rezept.name })).toBeVisible();
    const stufenZeile = liste.getByRole('listitem').filter({ hasText: stufe.name });
    await expect(stufenZeile).toContainText('building stage');
    await expect(stufenZeile).toContainText('250 gp');
    await expect(stufenZeile).toContainText(`6 × ${sand.name}`);
  }
});
