/**
 * Der Buchsatz (REQ-422): ein Kasten zeigt seinen Kopf, ein Zitat seine
 * Herkunft, eine breite Tabelle geht über beide Spalten, und der erste
 * Fliesstext nach einem Kapitelkopf bekommt die Initiale.
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Component, Input, signal } from '@angular/core';
import { seedRegistry } from '../../../packages/registry/src/index';
import type { Entity } from '@nw/model';
import { bloeckeVon, type Block } from '../src/app/kern/buchtext';
import { BuchBlock } from '../src/app/lesen/buchblock';
import { mitInitiale, type Abschnitt } from '../src/app/lesen/lesen';

const absatz = (kind: string, paragraph: string): Entity => ({
  id: 'p1',
  interfaces: ['Paragraph'],
  name: 'p',
  components: { Paragraph: { kind }, Prose: { paragraph } },
});

describe('bloeckeVon im Buchsatz', () => {
  it('ein Kasten (5e.tools-Inset) bekommt seinen Kopf', () => {
    const [b] = bloeckeVon(seedRegistry, absatz('sidebar', '> **Variant: Feats**\n>\n> Take one.'));
    expect(b).toMatchObject({ art: 'rand', titel: 'Variant: Feats', text: 'Take one.' });
  });
  it('ein Zitat seine Herkunft', () => {
    const [b] = bloeckeVon(seedRegistry, absatz('quote', '> Ever onward.\n>\n> — Volo'));
    expect(b).toMatchObject({ art: 'zitat', text: 'Ever onward.', von: 'Volo' });
  });
  it('eine breite Tabelle geht über beide Spalten, Text nicht', () => {
    const [t] = bloeckeVon(seedRegistry, absatz('table', '| a | b | c | d |\n|---|---|---|---|\n| 1 | 2 | 3 | 4 |'));
    expect(t?.breit).toBe(true);
    const [x] = bloeckeVon(seedRegistry, absatz('text', 'Plain.'));
    expect(x?.breit).toBeUndefined();
    expect(x?.art).toBe('text');
  });
});

/* JIT kennt `input()` nicht: `nw-text` als Attrappe, die ihren Text hinschreibt. */
@Component({ selector: 'nw-text', template: '{{ text }}' })
class TextAttrappe {
  @Input() text = '';
  @Input() scopes: unknown = {};
  @Input() inline: unknown = false;
}

describe('nw-buchblock', () => {
  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.overrideComponent(BuchBlock, { set: { styleUrl: undefined, styleUrls: [], styles: [], imports: [TextAttrappe] } });
  });
  function zeichne(block: Block) {
    const f = TestBed.createComponent(BuchBlock);
    Object.assign(f.componentInstance, { block: signal(block), scopes: signal({}), initiale: signal(false) });
    f.detectChanges();
    return f.nativeElement as HTMLElement;
  }
  it('setzt den Kasten mit Kopf', () => {
    const el = zeichne({ key: 'k', art: 'rand', label: 'Sidebar', titel: 'Tip', text: 'Body.' });
    expect(el.querySelector('aside.kasten .kasten-kopf')?.textContent).toContain('Tip');
    expect(el.querySelector('aside.kasten')?.textContent).toContain('Body.');
  });
  it('setzt das Zitat mit Herkunft', () => {
    const el = zeichne({ key: 'k', art: 'zitat', label: 'Quote', text: 'Words.', von: 'Elminster' });
    expect(el.querySelector('blockquote footer')?.textContent).toContain('Elminster');
  });
  it('Fliesstext ohne Beschriftung, Vorlesetext mit (versteckter) Beschriftung', () => {
    expect(zeichne({ key: 'k', art: 'text', label: 'Paragraph', text: 'Hi.' }).querySelector('.leg')).toBeNull();
    expect(zeichne({ key: 'k', art: 'vorlesen', label: 'Read aloud', text: 'Hi.' }).querySelector('.leg')?.textContent).toContain('Read aloud');
  });
});

describe('mitInitiale', () => {
  const ab = (id: string, stufe: number, bloecke: Block[], teil?: 'text' | 'verweis'): Abschnitt => ({
    id,
    artikel: id,
    name: id,
    stufe,
    bloecke,
    karten: [],
    kaempfe: [],
    orte: [],
    ...(teil ? { teil } : {}),
  });
  const text = (key: string, t: string): Block => ({ key, art: 'text', label: '', text: t });

  it('der erste Fliesstext nach dem Kapitelkopf', () => {
    const r = mitInitiale([ab('k', 1, []), ab('p1', 1, [text('a', 'Once')], 'text'), ab('p2', 1, [text('b', 'Then')], 'text')]);
    expect(r.map((a) => a.initiale)).toEqual([undefined, 'a', undefined]);
  });
  it('ein Kopf tiefer schliesst die Suche', () => {
    const r = mitInitiale([ab('k', 1, []), ab('h', 2, []), ab('p', 2, [text('a', 'Once')], 'text')]);
    expect(r.every((a) => !a.initiale)).toBe(true);
  });
  it('vor einer Liste keine Initiale, und danach auch nicht', () => {
    const r = mitInitiale([ab('k', 1, []), ab('p1', 1, [text('a', '- a')], 'text'), ab('p2', 1, [text('b', 'Then')], 'text')]);
    expect(r.every((a) => !a.initiale)).toBe(true);
  });
  it('der Kapitelkopf mit eigenem Text bekommt sie selbst', () => {
    const r = mitInitiale([ab('k', 1, [text('a', 'Intro')])]);
    expect(r[0]!.initiale).toBe('a');
  });
});
