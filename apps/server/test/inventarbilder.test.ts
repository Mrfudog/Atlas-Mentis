/**
 * Inventarbilder als Beitrag des Inventar-Layers (Basil, 01.12.2026):
 * ein Eintrag in `ShapeDefaults.shapeItems` nennt ein Bild, das der Form
 * entspricht, und der Gegenstand aus einem fremden Buch zeigt es, ohne
 * selbst geändert zu werden. Dazu der Vorschlag „per Name zuweisen".
 * Erfundene Gegenstände und Bilder.
 */
import { describe, expect, it } from 'vitest';
import type { Entity } from '@nw/model';
import { regelsystemeNachziehen } from '../src/regelsysteme.js';
import { bildSchluessel } from '../src/vorgabeformen.js';
import { tisch } from './hilfen/tisch.js';

const ident = (name: string, id: string, aliases: string[] = []) => ({ Identity: { name, id, aliases }, Status: { status: 'ready' } });
const ding = (id: string, name: string, n: number, aliases: string[] = [], extra: Record<string, unknown> = {}): Entity => ({
  id,
  name,
  interfaces: ['Item'],
  components: { ...ident(name, `item-00${n}`, aliases), Item: { weight: 1 }, ...extra },
  relations: [],
});
const bild = (id: string, name: string, n: number, extra: Record<string, unknown> = {}): Entity => ({
  id,
  name,
  interfaces: ['Asset'],
  components: { ...ident(name, `asset-00${n}`), Asset: { backend: 'app', ref: `${String(n).padStart(64, 'a')}.png`, kind: 'image' }, ...extra },
  relations: [],
});

async function aufbau() {
  const t = await tisch({
    kampagne: 'camp',
    artikel: [
      { id: 'camp', interfaces: ['Campaign'], components: ident('Runde', 'campaign-0001'), relations: [{ id: 'a1', type: 'activates', to: 'ly_rs_inventory', props: { order: 10 } }] },
      ding('lang', 'Longsword', 10, ['Bastardschwert']),
      ding('salz', 'Salt', 11, ['Salz']),
      ding('salz2', 'Salz', 12),
      ding('leder', 'Gegerbtes Leder', 13),
      ding('geheim', 'Secret blade', 14, [], { Visibility: { audience: 'gm' } }),
      bild('b_lang', 'Bastardschwert Base', 1),
      bild('b_salz', 'Salz-Basis', 2),
      bild('b_leder', 'Gegerbtes-Leder-Basis', 3),
      bild('b_nichts', 'Tinte Basis', 4),
      bild('b_geheim', 'Secret blade', 5),
    ],
    konten: { Admin: { admin: true }, Mira: { roles: { camp: 'gm' } }, Sela: { roles: { camp: 'player' } } },
  });
  await regelsystemeNachziehen(t.repo);
  return t;
}

describe('bildSchluessel', () => {
  it('reads file and article names alike', () => {
    expect(bildSchluessel('Gegerbtes-Leder-Basis.png')).toBe('gegerbtes leder');
    expect(bildSchluessel('Bastardschwert Base')).toBe('bastardschwert');
    expect(bildSchluessel('Grosser_Panzer-base.JPG')).toBe('grosser panzer');
    expect(bildSchluessel('Großer Panzer')).toBe('grosser panzer');
    expect(bildSchluessel('Base')).toBe('base');
    expect(bildSchluessel('  ')).toBe('');
  });
});

describe('inventory images from the inventory layer (Basil, 01.12.2026)', () => {
  it('shows the image at a foreign item without changing it, and keeps it out of a save', async () => {
    const t = await aufbau();
    const r = await t.als('Admin', 'PUT', '/api/inventory/shapes', { payload: { shapeItems: [{ id: 'lang', image: 'b_lang' }] } });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ items: { added: 1 } });
    for (const wer of ['Admin', 'Mira', 'Sela']) {
      const e = await t.json<Entity>(wer, 'GET', '/api/entities/lang');
      expect(e.components?.['Item']?.['inventoryImage'], wer).toBe('b_lang');
    }
    /* Gespeichert ist nichts am Gegenstand (D8) — auch nicht nach einem Speichern aus der Maske. */
    expect((await t.repo.getEntity('lang'))?.components?.['Item']?.['inventoryImage']).toBeUndefined();
    const gelesen = await t.json<Entity>('Admin', 'GET', '/api/entities/lang');
    const w = await t.als('Admin', 'PUT', '/api/entities/lang', { payload: { ...gelesen, components: { ...gelesen.components, Item: { ...gelesen.components?.['Item'], weight: 3 } } } });
    expect(w.statusCode).toBe(200);
    const roh = (await t.repo.getEntity('lang'))?.components?.['Item'];
    expect(roh?.['weight']).toBe(3);
    expect(roh?.['inventoryImage']).toBeUndefined();
  });

  it('sets and clears the image of one item', async () => {
    const t = await aufbau();
    expect((await t.als('Admin', 'PUT', '/api/inventory/shapes/items/salz', { payload: { image: 'b_salz' } })).statusCode).toBe(200);
    expect((await t.json<Entity>('Admin', 'GET', '/api/entities/salz')).components?.['Item']?.['inventoryImage']).toBe('b_salz');
    expect((await t.als('Admin', 'PUT', '/api/inventory/shapes/items/salz', { payload: { image: null } })).statusCode).toBe(200);
    expect((await t.json<Entity>('Admin', 'GET', '/api/entities/salz')).components?.['Item']?.['inventoryImage']).toBeUndefined();
  });

  it('a player who does not write the layer cannot assign', async () => {
    const t = await aufbau();
    const r = await t.als('Sela', 'PUT', '/api/inventory/shapes', { payload: { shapeItems: [{ id: 'lang', image: 'b_lang' }] } });
    expect(r.statusCode).toBe(403);
    expect(r.json().error).toMatch(/Turn on Inventory|administration/);
  });
});

describe('matching images to items by name', () => {
  interface Antwort {
    matches: { asset: string; key: string; candidates: { id: string; name: string }[] }[];
    unique: number;
    ambiguous: number;
    unmatched: number;
    missing: number;
  }

  it('finds one item by name or alias, says when two fit and when none does', async () => {
    const t = await aufbau();
    const a = await t.json<Antwort>('Mira', 'POST', '/api/inventory/shapes/match-images', { assets: ['b_lang', 'b_salz', 'b_leder', 'b_nichts', 'gibts-nicht'] });
    const je = Object.fromEntries(a.matches.map((m) => [m.asset, m.candidates.map((c) => c.id)]));
    expect(je['b_lang']).toEqual(['lang']);
    expect(je['b_leder']).toEqual(['leder']);
    expect(je['b_salz']?.sort()).toEqual(['salz', 'salz2']);
    expect(je['b_nichts']).toEqual([]);
    expect(a).toMatchObject({ unique: 2, ambiguous: 1, unmatched: 1, missing: 1 });
  });

  it('only proposes items and images the viewer sees', async () => {
    const t = await aufbau();
    const a = await t.json<Antwort>('Sela', 'POST', '/api/inventory/shapes/match-images', { assets: ['b_geheim'] });
    expect(a.matches[0]?.candidates).toEqual([]);
  });

  it('asks for a list of images', async () => {
    const t = await aufbau();
    const r = await t.als('Mira', 'POST', '/api/inventory/shapes/match-images', { payload: {} });
    expect(r.statusCode).toBe(400);
    expect(r.json().error).toMatch(/assets is a list/);
  });
});
