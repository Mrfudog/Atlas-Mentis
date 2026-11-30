import { describe, expect, it } from 'vitest';
import { seedRegistry } from '@nw/registry';
import { collectionHits, collectionView } from '../src/collection.js';
import { incomingIndex } from '../src/viewScope.js';
import { RegistrySchema } from '../src/validate.js';
import type { Entity, LayoutElement } from '../src/types.js';

/**
 * **Die Sitzung zeigt ihr Board und ihr Kapitel** (REQ-399): zwei
 * Collections ganz oben in der Vollansicht der Session — das Board, das
 * `partOf` auf sie zeigt, als Kachel, und das Kapitel (Arc), zu dem sie
 * gehört, aufklappbar (`show: 'expand'`, aufgeklappt in `full`).
 */
const id = (name: string, nr: string) => ({ Identity: { name, id: nr, aliases: [] } });
const kapitel: Entity = { id: 'arc_1', interfaces: ['Arc'], name: 'Wasserfest', components: id('Wasserfest', 'arc-0001') };
const kampagne: Entity = { id: 'camp_1', interfaces: ['Campaign'], name: 'Runde', components: id('Runde', 'campaign-0001') };
const sitzung: Entity = {
  id: 'ses_10',
  interfaces: ['Session'],
  name: 'Session 10',
  components: id('Session 10', 'session-0010'),
  relations: [
    { type: 'partOf', to: 'arc_1' },
    { type: 'partOf', to: 'camp_1' },
  ],
};
const ablauf: Entity = { id: 'brd_1', interfaces: ['Board'], name: 'Session 10: Ablauf', components: id('Session 10: Ablauf', 'board-0001'), relations: [{ type: 'partOf', to: 'ses_10' }] };
const fremd: Entity = { id: 'brd_2', interfaces: ['Board'], name: 'Anderes Board', components: id('Anderes Board', 'board-0002'), relations: [{ type: 'partOf', to: 'ses_9' }] };
const szene: Entity = { id: 'sc_1', interfaces: ['Scene'], name: 'Augenversteck', components: id('Augenversteck', 'scene-0001'), relations: [{ type: 'partOf', to: 'ses_10' }] };
const alle = [kapitel, kampagne, sitzung, ablauf, fremd, szene];
const rueck = incomingIndex(alle);
const ctx = (sichtbar: readonly Entity[] = alle) => {
  const m = new Map(sichtbar.map((e) => [e.id, e]));
  return { get: (x: string) => m.get(x), incoming: (x: string) => rueck.get(x) ?? [] };
};

const vollansicht = (): LayoutElement[] => {
  const v = seedRegistry.interfaces['Session']!.views?.['full'];
  if (!Array.isArray(v)) throw new Error('Session.full ist keine Liste');
  return v;
};
const element = (elId: string): LayoutElement => {
  const e = vollansicht().find((x) => x.id === elId);
  if (!e) throw new Error(`${elId} fehlt`);
  return e;
};

describe('Session: Board und Kapitel (REQ-399)', () => {
  it('stehen ganz oben, vor live — unabhängig davon, wie T-151 den Rest ordnet', () => {
    expect(vollansicht().slice(0, 3).map((e) => e.id)).toEqual(['se-boards', 'se-chapters', 'se-live']);
  });

  it('das Board der Sitzung als Kachel, nicht das einer anderen', () => {
    const el = element('se-boards');
    expect(el.show).toBe('tiles');
    expect(collectionHits(seedRegistry, sitzung, el, ctx()).map((h) => h.entity.id)).toEqual(['brd_1']);
    expect(collectionView(seedRegistry, el, 'Board')).toBe('quick');
  });

  it('das Kapitel aufklappbar, in full — die Kampagne nicht', () => {
    const el = element('se-chapters');
    expect(el.show).toBe('expand');
    expect(collectionHits(seedRegistry, sitzung, el, ctx()).map((h) => h.entity.id)).toEqual(['arc_1']);
    expect(collectionView(seedRegistry, el, 'Arc')).toBe('full');
  });

  it('was der Server zurückhielt, steht nicht da', () => {
    expect(collectionHits(seedRegistry, sitzung, element('se-chapters'), ctx([sitzung, ablauf]))).toEqual([]);
    expect(collectionHits(seedRegistry, sitzung, element('se-boards'), ctx([sitzung, kapitel]))).toEqual([]);
  });
});

describe('show: expand (REQ-399)', () => {
  const el = (patch: Partial<LayoutElement> = {}): LayoutElement => ({ id: 'x', el: 'collection', path: [{ relation: 'partOf' }], show: 'expand', ...patch });

  it('zeigt aufgeklappt full, ausser das Element oder die Zielart sagt anderes', () => {
    expect(collectionView(seedRegistry, el(), 'Scene')).toBe('full');
    expect(collectionView(seedRegistry, el({ view: 'quick' }), 'Scene')).toBe('quick');
    expect(collectionView(seedRegistry, el({ viewByType: { Story: 'print' } }), 'Arc')).toBe('print');
  });

  it('die Prüfung des Registers behält expand und open', () => {
    const e = el({ open: true, types: ['Arc'] });
    const r = RegistrySchema.parse({ ...seedRegistry, views: { ...seedRegistry.views, probe: { label: 'Probe', fields: 'all', group: 'probe', layout: [e] } } });
    expect(r.views['probe']!.layout).toEqual([e]);
  });

  it('lehnt eine unbekannte Darstellung ab', () => {
    const e = { ...el(), show: 'karussell' } as unknown as LayoutElement;
    expect(() => RegistrySchema.parse({ ...seedRegistry, views: { ...seedRegistry.views, probe: { label: 'Probe', fields: 'all', group: 'probe', layout: [e] } } })).toThrow();
  });
});
