/**
 * **Die Sitzungsseite** (REQ-470, REQ-471): der Ablauf der Szenen
 * (verschieben, Gruppen, optional), die einklappbaren Bereiche und das
 * Board als Stück der Artikelseite.
 */
import { describe, expect, it } from 'vitest';
import { seedRegistry } from '@nw/registry';
import type { Entity, LayoutElement } from '@nw/model';
import { gruppiert, schiebe, schritteAus, verschiebe, type Schritt } from '../src/app/ansichten/ablauf';
import { anordnen } from '../src/app/artikel/anordnung';

const e = (id: string): Entity => ({ id, interfaces: ['Scene'], components: { Identity: { name: id, id, aliases: [] } } });
const s = (id: string, group = '', optional = false): Schritt => ({ entity: e(id), group, optional });
const ids = (l: Schritt[]) => l.map((x) => `${x.entity.id}${x.group ? `:${x.group}` : ''}`);

describe('Ablauf: verschieben (REQ-471)', () => {
  const liste = [s('a'), s('f1', 'F', true), s('f2', 'F', true), s('b')];
  it('vor ein Ziel, mit dessen Gruppe', () => {
    expect(ids(verschiebe(liste, 'b', 'f2'))).toEqual(['a', 'f1:F', 'b:F', 'f2:F']);
    expect(ids(verschiebe(liste, 'f1', 'a'))).toEqual(['f1', 'a', 'f2:F', 'b']);
  });
  it('ans Ende ohne Gruppe, auf einen Gruppenkopf in die Gruppe', () => {
    expect(ids(verschiebe(liste, 'f1', null))).toEqual(['a', 'f2:F', 'b', 'f1']);
    expect(ids(verschiebe(liste, 'a', 'f1', 'F'))).toEqual(['a:F', 'f1:F', 'f2:F', 'b']);
  });
  it('auf sich selbst oder unbekannt: unverändert', () => {
    expect(ids(verschiebe(liste, 'a', 'a'))).toEqual(ids(liste));
    expect(ids(verschiebe(liste, 'x', 'a'))).toEqual(ids(liste));
  });
  it('hoch und runter: tauschen in der Gruppe, an der Grenze übertreten', () => {
    expect(ids(schiebe(liste, 'f2', -1))).toEqual(['a', 'f2:F', 'f1:F', 'b']);
    expect(ids(schiebe(liste, 'f1', -1))).toEqual(['a', 'f1', 'f2:F', 'b']);
    expect(ids(schiebe(liste, 'b', -1))).toEqual(['a', 'f1:F', 'f2:F', 'b:F']);
    expect(ids(schiebe(liste, 'a', -1))).toEqual(ids(liste));
    expect(ids(schiebe(liste, 'b', 1))).toEqual(ids(liste));
  });
  it('gruppiert wie der Server: Gruppe an ihrer ersten Stelle, optional nur ganz', () => {
    const g = gruppiert([s('a'), s('f1', 'F', true), s('b'), s('f2', 'F', true)]);
    expect(g.map((x) => [x.label, x.schritte.map((y) => y.entity.id), x.optional])).toEqual([
      ['', ['a'], false],
      ['F', ['f1', 'f2'], true],
      ['', ['b'], false],
    ]);
    expect(gruppiert([s('f1', 'F', true), s('f2', 'F')])[0]!.optional).toBe(false);
  });
  it('liest Gruppe und optional aus den Kanten der Treffer', () => {
    expect(schritteAus([{ key: 'g', label: 'F', hits: [{ entity: e('x'), props: { group: ' F ', optional: true } }] }])).toEqual([
      { entity: e('x'), group: 'F', optional: true },
    ]);
  });
});

describe('Sitzungsseite: Bereiche (REQ-471) und Board (REQ-470)', () => {
  const full = seedRegistry.interfaces['Session']!.views!['full'] as LayoutElement[];
  const stuecke = anordnen(full, [], [], { beschreibung: 'Ein Abend', rest: false, typ: 'Session' });
  it('jeder Bereich der Sitzung ist einklappbar, mit Titel und Schlüssel je Art', () => {
    const gefaltet = stuecke.filter((x) => x.falten);
    expect(gefaltet.map((x) => x.falten!.titel)).toEqual(expect.arrayContaining(['Board', 'Notes', 'Scenes', 'Chapters', 'Description']));
    expect(stuecke.find((x) => x.id === 'se-notes')).toMatchObject({ art: 'notizen', falten: { schluessel: 'Session/se-notes' } });
  });
  it('die Notizen stehen nicht noch einmal als Prosa', () => {
    const prosa = [{ ref: 'Notes.note#n1', type: 'Notes', key: 'note', label: 'Notes', wert: 'Erste Gedanken' }];
    const st = anordnen(full, [], prosa, { beschreibung: null, rest: true, typ: 'Session' });
    expect(st.some((x) => x.art === 'prosa' && x.prosa?.some((p) => p.ref === 'Notes.note#n1'))).toBe(false);
  });
  it('das Board zeichnet auf seiner Artikelseite sich selbst', () => {
    const board = seedRegistry.interfaces['Board']!.views!['full'] as LayoutElement[];
    expect(anordnen(board, [], [], { beschreibung: null, rest: false }).map((x) => x.art)).toContain('board');
  });
});
