import { describe, expect, it } from 'vitest';
import { bookElementOf, dropCapFits, insetOf, quoteOf, spansColumns, unquote } from '../src/bookset.js';

/* REQ-419: der Buchsatz nimmt auseinander, was der Importer als Markdown-Zitat schreibt. */
describe('unquote', () => {
  it('streift das Zitat ab, wenn jede Zeile eines ist', () => {
    expect(unquote('> **Kopf**\n>\n> Rumpf')).toBe('**Kopf**\n\nRumpf');
  });
  it('lässt gemischten Text stehen', () => {
    expect(unquote('Vorher\n> zitiert')).toBe('Vorher\n> zitiert');
  });
  it('leer bleibt leer', () => {
    expect(unquote('')).toBe('');
    expect(unquote('   ')).toBe('   ');
  });
});

describe('insetOf', () => {
  it('nimmt den fetten Kopf als Titel (5e.tools-Inset)', () => {
    expect(insetOf('> **Variant: Skill Feats**\n>\n> You can take a feat.\n>\n> Second.')).toEqual({
      title: 'Variant: Skill Feats',
      text: 'You can take a feat.\n\nSecond.',
    });
  });
  it('ohne Kopf: nur Rumpf', () => {
    expect(insetOf('> Just a box.')).toEqual({ text: 'Just a box.' });
  });
  it('fett mitten im Satz ist kein Titel', () => {
    expect(insetOf('**Bold** start of text')).toEqual({ text: '**Bold** start of text' });
  });
  it('eigener Artikel ohne Zitatzeichen', () => {
    expect(insetOf('**Tip**\nRead this.')).toEqual({ title: 'Tip', text: 'Read this.' });
  });
});

describe('quoteOf', () => {
  it('trennt die Herkunft ab', () => {
    expect(quoteOf('> Magic is a river.\n>\n> — Elminster, *Ed Notes*')).toEqual({
      text: 'Magic is a river.',
      by: 'Elminster, *Ed Notes*',
    });
  });
  it('ohne Herkunft', () => {
    expect(quoteOf('> Only words.')).toEqual({ text: 'Only words.' });
  });
  it('nur ein Gedankenstrich ist Text, keine Herkunft', () => {
    expect(quoteOf('— alone')).toEqual({ text: '— alone' });
  });
  it('nimmt auch -- als Strich', () => {
    expect(quoteOf('Words\n-- Someone')).toEqual({ text: 'Words', by: 'Someone' });
  });
});

describe('bookElementOf', () => {
  const e = (components: Record<string, unknown>) => ({ id: 'x', interfaces: ['X'], components });
  it('nach Karten', () => {
    expect(bookElementOf(e({ Statblock: {} }))).toBe('statblock');
    expect(bookElementOf(e({ Spell: {} }))).toBe('spell');
    expect(bookElementOf(e({ Weapon: {} }))).toBe('item');
    expect(bookElementOf(e({ Item: {} }))).toBe('item');
    expect(bookElementOf(e({ Description: {} }))).toBeNull();
  });
  it('ohne Artikel nichts', () => {
    expect(bookElementOf(undefined)).toBeNull();
  });
});

describe('spansColumns', () => {
  it('breite Tabelle über beide Spalten', () => {
    expect(spansColumns('| a | b | c | d |\n|---|---|---|---|\n| 1 | 2 | 3 | 4 |')).toBe(true);
  });
  it('schmale Tabelle und Text nicht', () => {
    expect(spansColumns('| a | b |\n|---|---|\n| 1 | 2 |')).toBe(false);
    expect(spansColumns('Some text.')).toBe(false);
    expect(spansColumns('')).toBe(false);
  });
});

describe('dropCapFits', () => {
  it('Fliesstext mit Buchstaben', () => {
    expect(dropCapFits('Once upon a time')).toBe(true);
    expect(dropCapFits('Über den Bergen')).toBe(true);
  });
  it('nicht vor Liste, Tabelle, Ziffer, Verweis', () => {
    expect(dropCapFits('- a\n- b')).toBe(false);
    expect(dropCapFits('| a |\n|---|\n| 1 |')).toBe(false);
    expect(dropCapFits('12 goblins')).toBe(false);
    expect(dropCapFits('[[npc-0001|Volo]] says')).toBe(false);
    expect(dropCapFits('')).toBe(false);
  });
});
