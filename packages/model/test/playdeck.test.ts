import { describe, expect, it } from 'vitest';
import {
  CAMPAIGN_PART_LAYERS,
  campaignLayer,
  campaignPartLayers,
  layerForType,
  partLayerId,
  partOfCampaign,
  playDashboards,
  playOf,
  takesOf,
  type Entity,
} from '../src/index.js';

/* D106 (REQ-409 vorgeschlagen): Play als Sammlung der Dashboards, die die
   aufgeschalteten Ebenen bringen; Aufbau und Boards als Teilebenen. */

const ebene = (id: string, layer: Record<string, unknown> = {}, relations: Entity['relations'] = [], name = id): Entity => ({
  id,
  interfaces: ['Layer'],
  name,
  components: { Identity: { name }, Layer: { kind: 'pack', ...layer } },
  relations,
});

const kampagne = (id: string, auf: [string, number, string?][]): Entity => ({
  id,
  interfaces: ['Campaign'],
  name: id,
  components: {},
  relations: auf.map(([to, order, mode]) => ({ id: `${id}~${to}`, type: 'activates', to, props: { order, ...(mode ? { mode } : {}) } })),
});

const teil = (c: string, part: string, layer: Record<string, unknown>): Entity =>
  ebene(partLayerId(c, part), { kind: 'campaign', ...layer }, [{ id: `t-${c}-${part}`, type: 'layerOf', to: c, props: {} }]);

describe('playOf / takesOf', () => {
  it('reads only dashboards the page knows, once each', () => {
    expect(playOf(ebene('a', { play: ['crafting', 'nonsense', 'crafting', ' holdings '] }))).toEqual(['crafting', 'holdings']);
  });
  it('is empty without a manifest, without a layer card or with a wrong shape', () => {
    expect(playOf(ebene('a'))).toEqual([]);
    expect(playOf(undefined)).toEqual([]);
    expect(playOf(ebene('a', { play: 'crafting' }))).toEqual([]);
    expect(playOf(ebene('a', { play: [null, 3, ''] }))).toEqual([]);
  });
  it('takes are free words, trimmed and once each', () => {
    expect(takesOf(ebene('a', { takes: ['Session', ' Session', 'Board', ''] }))).toEqual(['Session', 'Board']);
    expect(takesOf(undefined)).toEqual([]);
  });
});

describe('part layers of a campaign', () => {
  const c = kampagne('c1', [['ly_c1', 100]]);
  const s = teil('c1', 'structure', { order: 98 });
  const b = teil('c1', 'boards', { order: 97 });
  const fremd = teil('c2', 'structure', {});
  const alle = new Map([c, s, b, fremd, ebene('ly_c1', { kind: 'campaign' })].map((e) => [e.id, e]));

  it('finds them by their layerOf edge, not by name or kind', () => {
    expect(campaignPartLayers(alle, 'c1').map((l) => l.id).sort()).toEqual([b.id, s.id]);
    expect(campaignPartLayers([...alle.values()], 'c2').map((l) => l.id)).toEqual([fremd.id]);
    expect(campaignPartLayers(alle, 'c3')).toEqual([]);
    expect(partOfCampaign(s)).toBe('c1');
    expect(partOfCampaign(ebene('x'))).toBeNull();
  });

  it('a part layer is never the campaign layer, even when it is the most specific one', () => {
    const oben = kampagne('c1', [
      ['ly_c1', 100],
      [s.id, 150],
    ]);
    const m = new Map([...alle, [oben.id, oben]]);
    expect(campaignLayer(m, oben)?.id).toBe('ly_c1');
    /* Ohne Kampagnenebene bleibt keine — die Teilebene springt nicht ein. */
    const nur = kampagne('c1', [[s.id, 150]]);
    expect(campaignLayer(new Map([...alle, [nur.id, nur]]), nur)).toBeNull();
  });

  it('every campaign gets a structure and a boards layer with a manifest', () => {
    expect(CAMPAIGN_PART_LAYERS.map((t) => t.part)).toEqual(['structure', 'boards']);
    for (const t of CAMPAIGN_PART_LAYERS) {
      expect(t.play.length).toBeGreaterThan(0);
      expect(t.takes.length).toBeGreaterThan(0);
      /* Unter der Kampagnenebene und unter den Spielerebenen (−1). */
      expect(t.below).toBeGreaterThan(1);
    }
    expect(partLayerId('c1', 'boards')).toBe('ly_c1_boards');
  });
});

describe('layerForType', () => {
  const s = teil('c1', 'structure', { takes: ['Story', 'Session', 'Scene'] });
  const b = teil('c1', 'boards', { takes: ['Board'] });
  const k = ebene('ly_c1', { kind: 'campaign' });

  it('picks the first candidate whose takes name a kind of the chain', () => {
    /* Ein Arc ist eine Story: die Kette gilt hoch. */
    expect(layerForType(['Arc', 'Story', 'Identity'], [k, s, b])?.id).toBe(s.id);
    expect(layerForType(['Board'], [k, s, b])?.id).toBe(b.id);
  });
  it('is null for kinds nobody takes, an empty chain or no candidates', () => {
    expect(layerForType(['Creature'], [k, s, b])).toBeNull();
    expect(layerForType([], [s])).toBeNull();
    expect(layerForType(['Session'], [])).toBeNull();
  });
  it('only among the candidates — a layer one does not write never comes in', () => {
    expect(layerForType(['Session'], [k, b])).toBeNull();
  });
});

describe('playDashboards', () => {
  const handwerk = ebene('ly_kibbles', { play: ['crafting'] }, [], 'Crafting book');
  const allee = ebene('ly_allee', { play: ['holdings', 'crafting'] }, [], 'Alley rules');
  const aufbau = teil('c1', 'structure', { play: ['story', 'maps'] });
  const boards = teil('c1', 'boards', { play: ['boards'] });
  const aus = ebene('ly_aus', { play: ['holdings'] });
  const vergleich = ebene('ly_vgl', { play: ['crafting'] });
  const c = kampagne('c1', [
    [handwerk.id, 20],
    [allee.id, 30],
    [boards.id, 97],
    [aufbau.id, 98],
    [vergleich.id, 40, 'compare'],
  ]);
  const alle = new Map([c, handwerk, allee, aufbau, boards, aus, vergleich].map((e) => [e.id, e]));

  it('lists what the layers in play bring, in the order of the bar, with the layers that bring it (top first)', () => {
    const d = playDashboards(alle, c);
    expect(d.map((x) => x.key)).toEqual(['story', 'maps', 'boards', 'crafting', 'holdings']);
    expect(d.find((x) => x.key === 'crafting')!.layers.map((l) => l.name)).toEqual(['Alley rules', 'Crafting book']);
  });
  it('a layer not in play brings nothing — also not one only compared', () => {
    const d = playDashboards(alle, c);
    expect(d.find((x) => x.key === 'holdings')!.layers.map((l) => l.id)).toEqual(['ly_allee']);
    expect(d.find((x) => x.key === 'crafting')!.layers.map((l) => l.id)).not.toContain('ly_vgl');
  });
  it('a layer the viewer does not see brings nothing to them', () => {
    const d = playDashboards(alle, c, (l) => l.id !== 'ly_allee');
    expect(d.map((x) => x.key)).toEqual(['story', 'maps', 'boards', 'crafting']);
  });
  it('without a campaign or a manifest Play has only its table', () => {
    expect(playDashboards(alle, null)).toEqual([]);
    const leer = kampagne('c9', [['ly_aus2', 10]]);
    expect(playDashboards(new Map([[leer.id, leer], ['ly_aus2', ebene('ly_aus2')]]), leer)).toEqual([]);
  });
  it('a layer switched off in the campaign brings nothing, even inside a group', () => {
    const gruppe = ebene('ly_gr', { kind: 'group' });
    const mitglied = ebene('ly_m', { play: ['holdings'] }, [{ id: 'p', type: 'partOf', to: 'ly_gr', props: {} }]);
    const k2 = kampagne('c2', [
      ['ly_gr', 10],
      ['ly_m', 11, 'off'],
    ]);
    const m = new Map([k2, gruppe, mitglied].map((e) => [e.id, e]));
    expect(playDashboards(m, k2)).toEqual([]);
    const k3 = kampagne('c3', [['ly_gr', 10]]);
    expect(playDashboards(new Map([...m, [k3.id, k3]]), k3).map((x) => x.key)).toEqual(['holdings']);
  });
});
