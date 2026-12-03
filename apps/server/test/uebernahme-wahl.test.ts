/**
 * Was der Übernahme-Lauf aus einer Vorschau schreibt (E-219 a,
 * `scripts/uebernahme-wahl.mjs`): ohne Vorgabe nur Neues, mit
 * `konflikte: 'dev'` in den erlaubten Ebenen auch Geändertes und
 * Konflikte, nie „nur prod“, und ausserhalb hält jeder Konflikt an.
 */
import { describe, expect, it } from 'vitest';
// @ts-expect-error — ein Skript ohne Typen
import { wahl } from '../../../scripts/uebernahme-wahl.mjs';

const item = (id: string, status: string, layers: string[], fields: { key: string; state: string }[] = []) => ({
  id, status, layers, fields, name: id, type: 'Creature', number: '', sourceKey: `s-${id}`, targetKey: `t-${id}`,
});
const e5 = (i: { layers: string[]; id: string }) =>
  i.layers.length ? i.layers.every((n) => n === 'Monster Manual') : i.id.startsWith('e5_');

describe('wahl (Übernahme-Lauf)', () => {
  const items = [
    item('neu', 'new', ['Monster Manual']),
    item('gleich', 'unchanged', ['Monster Manual']),
    item('dev', 'changed', ['Monster Manual'], [{ key: 'Identity.name', state: 'source' }]),
    item('beide', 'conflict', ['Monster Manual'], [{ key: 'Statblock.hp', state: 'conflict' }, { key: 'Image.image', state: 'target' }]),
    item('prod', 'target-ahead', ['Monster Manual'], [{ key: 'Statblock.ac', state: 'target' }]),
  ];

  it('ohne Vorgabe: nur Neues, alles andere ist Verlustliste', () => {
    const w = wahl(items);
    expect(w.apply).toEqual(['neu']);
    expect(w.verlust.map((v: { id: string }) => v.id)).toEqual(['dev', 'beide', 'prod']);
    expect(w.choices).toEqual({});
    expect(w.expect).toEqual({ neu: ['s-neu', 't-neu'] });
  });

  it('konflikte dev: Konfliktfelder nehmen dev, nur prod bleibt liegen', () => {
    const w = wahl(items, { konflikte: 'dev', erlaubt: e5 });
    expect(w.apply).toEqual(['neu', 'dev', 'beide']);
    expect(w.choices).toEqual({ beide: { 'Statblock.hp': 'source' } });
    expect(w.verlust).toEqual([]);
    expect(w.ueberschrieben.map((v: { id: string; fields: string[] }) => [v.id, v.fields])).toEqual([['beide', ['Statblock.hp']]]);
    expect(Object.keys(w.expect)).toEqual(['neu', 'dev', 'beide']);
  });

  it('konflikte dev hält an, wo ein Artikel nicht ganz in 5e.tools liegt', () => {
    const w = wahl([...items, item('kampagne', 'conflict', ['Monster Manual', 'Aus Nebel wacht...'], [{ key: 'x', state: 'conflict' }])], { konflikte: 'dev', erlaubt: e5 });
    expect(w.verlust.map((v: { id: string }) => v.id)).toEqual(['kampagne']);
    expect(w.apply).not.toContain('kampagne');
  });

  it('Ebenen selbst (ohne Ebene) gelten nur mit e5_-Id', () => {
    const w = wahl([item('e5_book_mm', 'conflict', [], [{ key: 'Identity.name', state: 'conflict' }]), item('ly_eigen', 'conflict', [], [])], { konflikte: 'dev', erlaubt: e5 });
    expect(w.apply).toEqual(['e5_book_mm']);
    expect(w.verlust.map((v: { id: string }) => v.id)).toEqual(['ly_eigen']);
  });

  it('leere Vorschau: nichts zu tun', () => {
    expect(wahl([], { konflikte: 'dev', erlaubt: e5 })).toEqual({ apply: [], choices: {}, expect: {}, verlust: [], ueberschrieben: [], ausgelassen: [] });
  });

  it('schickt nie, was unter `ohne` steht, auch neu nicht, und zählt es auf', () => {
    const w = wahl([item('privat', 'new', ['Kampagne']), item('test', 'conflict', ['Kampagne'], [{ key: 'a', state: 'conflict' }]), item('ok', 'new', ['Kampagne'])], {
      ohne: new Set(['privat', 'test']),
    });
    expect(w.apply).toEqual(['ok']);
    expect(w.verlust).toEqual([]);
    expect(w.ausgelassen.map((x: { id: string }) => x.id)).toEqual(['privat', 'test']);
  });
});
