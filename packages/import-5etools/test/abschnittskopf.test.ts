import { describe, expect, it } from 'vitest';
import type { Entity } from '@nw/model';
import type { Knoten } from '../src/copy.js';
import type { Datenstand } from '../src/lesen.js';
import { lauf } from '../src/lauf.js';

/* Erfundene Monster, kein Text aus 5e.tools (E-220). Seit 5etools-src
   v2.41 steht der Kopf eines Abschnitts auch als Eintrag mit leerem Namen
   in der Liste selbst („If … has activated, it can use …"). Vorher brach
   der ganze Lauf an „Identity.name is required" ab. */
function datenstand(): Datenstand {
  const monster: Knoten[] = [
    {
      name: 'Rift Eel', source: 'XMM', cr: '9', str: 18, dex: 12,
      legendary: [{ name: 'Lash', entries: ['The eel lashes.'] }],
      mythic: [
        { name: '', entries: ['If the eel has torn the rift, it can use the option below as a Legendary Action.'] },
        { name: 'Rift Pulse', entries: ['The rift pulses.'] },
      ],
    },
    /* Ganz ohne Namen bleibt es, wie es war: „Action". */
    { name: 'Plain Eel', source: 'XMM', cr: '1', str: 10, dex: 10, action: [{ entries: ['It bites.'] }] },
  ];
  return {
    arten: new Map([['monster', monster]]),
    quellen: new Map([['xmm', { id: 'XMM', name: 'XMM', published: '2025-02-18', art: 'book' }]]),
  };
}

const sb = (es: Entity[], name: string) => es.find((e) => e.interfaces[0] === 'Statblock' && e.name === name)!;
const teile = (es: Entity[], s: Entity) =>
  (s.relations ?? []).filter((r) => r.type === 'composedOf').map((r) => es.find((e) => e.id === r.to)!);
const prosa = (e: Entity) => ((e.components['Prose']?.['paragraph'] as { value: string }[] | undefined) ?? []).map((p) => p.value).join('\n');

describe('Kopf eines Abschnitts als Eintrag ohne Namen (E-220)', () => {
  const es = lauf(datenstand()).datei.entities;

  it('legt keinen Artikel ohne Namen an', () => {
    expect(es.filter((e) => e.interfaces[0] !== 'Layer' && !e.name.trim())).toEqual([]);
  });

  it('schreibt den Satz an den Statblock und die benannten Aktionen wie bisher', () => {
    const s = sb(es, 'Rift Eel');
    expect(prosa(s)).toContain('If the eel has torn the rift');
    expect(teile(es, s).map((e) => e.name).sort()).toEqual(['Lash', 'Rift Pulse']);
  });

  it('nennt einen Eintrag ganz ohne Namen weiter „Action"', () => {
    expect(teile(es, sb(es, 'Plain Eel')).map((e) => e.name)).toEqual(['Action']);
  });
});
