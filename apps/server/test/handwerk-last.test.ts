/**
 * **Das Handwerks-Dashboard lädt auch mit einem ganzen Regelwerk** (Bug
 * vom 01.12.2026: Play › Crafting lud auf dev endlos). Auf dev bringt ein
 * Handwerksbuch rund 700 Rezepte, je mit einer Information, und der
 * Bestand zählt über 150 000 Artikel. `knows()` fragte je Rezept und je
 * Figur am Tisch `bundlesWith()` — und das lief jedes Mal über den ganzen
 * Bestand. Hier dieselbe Lage verkleinert: 700 Rezepte, 6 Figuren, 40 000
 * Artikel, Lernregel `taught` (die Leitung rechnet je Figur, wer was kennt).
 * Erfundene Artikel, kein Buchinhalt.
 */
import { describe, expect, it } from 'vitest';
import type { Entity } from '@nw/model';
import { tisch } from './hilfen/tisch.js';

const REZEPTE = 700;
const FIGUREN = 6;
const FUELLER = 40_000;

function bestand(): Entity[] {
  let n = 0;
  const art = (id: string, typ: string, name: string, extra: Partial<Entity> = {}): Entity => ({
    id,
    interfaces: [typ],
    name,
    components: { Identity: { name, id: `x-${++n}`, aliases: [] }, Status: { status: 'ready' }, ...(extra.components ?? {}) },
    relations: [{ id: `${id}~l`, type: 'inLayer', to: 'ly_buch', props: {} }, ...(extra.relations ?? [])],
  });
  const out: Entity[] = [
    { id: 'ly_buch', interfaces: ['Layer'], name: 'Book', components: { Identity: { name: 'Book', id: 'layer-1', aliases: [] }, Layer: { order: 10 } }, relations: [] },
    {
      id: 'k', interfaces: ['Campaign'], name: 'Run', components: { Identity: { name: 'Run', id: 'campaign-1', aliases: [] } },
      relations: [{ id: 'k~a', type: 'activates', to: 'ly_buch', props: { order: 10 } }],
    },
    art('g', 'Party', 'Band', { relations: [{ id: 'g~p', type: 'partyOf', to: 'k', props: {} }] }),
    art('beruf', 'Trade', 'Glowcraft', { components: { Trade: { tools: ['Glow kit'] } } }),
    art('stoff', 'Item', 'Glow moss'),
  ];
  for (let f = 0; f < FIGUREN; f++) out.push(art(`fig${f}`, 'Creature', `Figure ${f}`, { relations: [{ id: `fig${f}~m`, type: 'memberOfParty', to: 'g', props: {} }] }));
  for (let r = 0; r < REZEPTE; r++) {
    out.push(art(`info${r}`, 'Information', `Lore ${r}`, { relations: r % 50 === 0 ? [{ id: `info${r}~k`, type: 'knownBy', to: 'fig0', props: {} }] : [] }));
    out.push(
      art(`rz${r}`, 'Recipe', `Recipe ${r}`, {
        components: { Recipe: { trade: 'Glowcraft' } },
        relations: [
          { id: `rz${r}~n`, type: 'needs', to: 'stoff', props: { qty: 2 } },
          { id: `rz${r}~k`, type: 'knowledge', to: `info${r}`, props: {} },
        ],
      }),
    );
  }
  for (let i = 0; i < FUELLER; i++) out.push(art(`fill${i}`, 'Item', `Thing ${i}`));
  return out;
}

describe('crafting overview with a whole rule book (Play › Crafting, 01.12.)', () => {
  it('answers for the GM within seconds and says who knows what', async () => {
    const t = await tisch({
      kampagne: 'k',
      artikel: bestand(),
      konten: { Mira: { roles: { k: 'gm' } }, Sela: { roles: { k: 'player' }, actorIds: ['fig0'] } },
    });
    const start = performance.now();
    const r = await t.als('Mira', 'GET', '/api/crafting/overview');
    const ms = performance.now() - start;
    expect(r.statusCode, r.body.slice(0, 300)).toBe(200);
    const s = r.json() as { recipes: { id: string; knownBy?: string[] }[] };
    expect(s.recipes).toHaveLength(REZEPTE);
    expect(s.recipes.find((x) => x.id === 'rz0')?.knownBy).toEqual(['fig0']);
    expect(s.recipes.find((x) => x.id === 'rz1')?.knownBy).toEqual([]);
    console.log(`crafting overview: ${Math.round(ms)} ms`);
    expect(ms).toBeLessThan(3000);

    /* Die Spielerin bekommt nur, was ihre Figur kennt: jedes fünfzigste Rezept. */
    const p = await t.als('Sela', 'GET', '/api/crafting/overview');
    expect(p.statusCode).toBe(200);
    expect((p.json() as { recipes: unknown[] }).recipes).toHaveLength(REZEPTE / 50);
  }, 120_000);
});
