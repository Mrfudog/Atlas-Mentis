/**
 * **Nach einem Schreiben am Tisch wird der Listenindex nachgeführt, nicht
 * neu gebaut** (#539, P5 in docs/Performance.md). In der Sitzung vom 3.12.
 * baute nach jedem Trefferpunkt jedes Konto seinen Index über den ganzen
 * Bestand neu, und der Server beantwortete in dieser Zeit nichts.
 *
 * Geprüft wird zweierlei, als Leitung und als Spielerin: dass ein reines
 * Spielstand-Schreiben nachführt (`Server-Timing` nennt `nachfuehren` und
 * kein `index`), und dass alles, was Namen, Sichtbarkeit, Stand oder
 * Kanten ändert, weiter neu baut — und die Liste danach stimmt.
 *
 * Das Repository teilt wie `PgRepository` die Artikel zwischen zwei
 * Ständen und tauscht nach einem eigenen Schreiben nur die eine Zeile;
 * nur dann erkennt der Server, was sich geändert hat.
 */
import { describe, expect, it } from 'vitest';
import type { Entity, Registry } from '@nw/model';
import { InMemoryRepository } from '../src/repo.js';
import type { PutOptions } from '../src/repo.js';
import { tisch, type Tisch } from './hilfen/tisch.js';

class TeilendesRepository extends InMemoryRepository {
  private geteilt: { rev: string; liste: Entity[] } | null = null;
  override async listEntities(): Promise<Entity[]> {
    const rev = await this.version();
    if (this.geteilt?.rev !== rev) this.geteilt = { rev, liste: await super.listEntities() };
    return [...this.geteilt.liste];
  }
  override async putEntity(entity: Entity, options?: PutOptions): Promise<Entity> {
    const alt = this.geteilt;
    const gespeichert = await super.putEntity(entity, options);
    if (alt) {
      const liste = alt.liste.slice();
      const i = liste.findIndex((e) => e.id === gespeichert.id);
      if (i >= 0) liste[i] = structuredClone(gespeichert);
      else liste.push(structuredClone(gespeichert));
      this.geteilt = { rev: await this.version(), liste };
    }
    return gespeichert;
  }
}

const art = (id: string, type: string, name: string, relations: Entity['relations'] = [], extra: Entity['components'] = {}): Entity => ({
  id,
  interfaces: [type],
  name,
  components: { Identity: { name }, Status: { status: 'ready' }, ...extra },
  relations,
});
const inL = (id: string, l = 'ly_k') => [{ id: `${id}~l`, type: 'inLayer', to: l, props: {} }];

const bestand = (): Entity[] => [
  art('ly_k', 'Layer', 'Kampagnenebene'),
  art('camp', 'Campaign', 'Runde', [{ id: 'camp~a', type: 'activates', to: 'ly_k', props: {} }]),
  art('pty', 'Party', 'Gruppe', [...inL('pty'), { id: 'pty~c', type: 'partyOf', to: 'camp', props: {} }]),
  art('pc_a', 'PlayerCharacter', 'Alvi Nebelhand', [...inL('pc_a'), { id: 'pc_a~p', type: 'memberOfParty', to: 'pty', props: {} }], { Vitals: { hp: 10 } }),
  art('npc_w', 'Creature', 'Wirt vom Tor', inL('npc_w'), { Vitals: { hp: 8 } }),
  art('npc_g', 'Creature', 'Graue Gestalt', inL('npc_g'), { Vitals: { hp: 20 }, Visibility: { audience: 'gm' } }),
  ...Array.from({ length: 12 }, (_, i) => art(`o${i}`, 'Place', `Ort ${i}`, inL(`o${i}`))),
];

async function aufbau(): Promise<Tisch> {
  return tisch({
    kampagne: 'camp',
    artikel: bestand(),
    konten: { Mira: { roles: { camp: 'gm' } }, Sela: { roles: { camp: 'player' }, actorIds: ['pc_a'] } },
    repo: (registry: Registry, artikel: Entity[]) => new TeilendesRepository(registry, artikel),
  });
}

/** Schreibt am Repository vorbei an der Route — wie ein Schreiben am Tisch, ohne deren Prüfungen. */
async function aendere(t: Tisch, id: string, f: (e: Entity) => Entity): Promise<void> {
  const e = (await t.repo.getEntity(id))!;
  await t.repo.putEntity(f(e));
}

async function suche(t: Tisch, wer: string, q: string): Promise<{ namen: string[]; timing: string }> {
  const res = await t.als(wer, 'GET', `/api/search?q=${encodeURIComponent(q)}`);
  expect(res.statusCode, res.body.slice(0, 200)).toBe(200);
  return { namen: (res.json() as { rows: { name: string }[] }).rows.map((r) => r.name), timing: String(res.headers['server-timing'] ?? '') };
}

const nachgefuehrt = (timing: string) => /nachfuehren;/.test(timing) && !/(^|, )index;/.test(timing);
const neuGebaut = (timing: string) => /(^|, )index;/.test(timing);

describe('list index after a write at the table (#539)', () => {
  for (const wer of ['Mira', 'Sela'] as const) {
    it(`patches instead of rebuilding after hit points change — ${wer}`, async () => {
      const t = await aufbau();
      expect((await suche(t, wer, 'Wirt')).namen).toEqual(['Wirt vom Tor']);
      await aendere(t, 'npc_w', (e) => ({ ...e, components: { ...e.components, Vitals: { hp: 3 } } }));
      const nach = await suche(t, wer, 'Wirt');
      expect(nach.namen).toEqual(['Wirt vom Tor']);
      expect(nachgefuehrt(nach.timing), nach.timing).toBe(true);
    });

    it(`rebuilds after a rename and finds the new name — ${wer}`, async () => {
      const t = await aufbau();
      await suche(t, wer, 'Wirt');
      await aendere(t, 'npc_w', (e) => ({ ...e, components: { ...e.components, Identity: { name: 'Wirtin am Hafen' } } }));
      const nach = await suche(t, wer, 'Hafen');
      expect(nach.namen).toEqual(['Wirtin am Hafen']);
      expect(neuGebaut(nach.timing), nach.timing).toBe(true);
      expect((await suche(t, wer, 'Wirt vom')).namen).toEqual([]);
    });
  }

  it('a hidden creature stays hidden from the player when its hit points change, and the GM still finds it', async () => {
    const t = await aufbau();
    expect((await suche(t, 'Sela', 'Gestalt')).namen).toEqual([]);
    expect((await suche(t, 'Mira', 'Gestalt')).namen).toEqual(['Graue Gestalt']);
    await aendere(t, 'npc_g', (e) => ({ ...e, components: { ...e.components, Vitals: { hp: 1 } } }));
    const spielerin = await suche(t, 'Sela', 'Gestalt');
    expect(spielerin.namen).toEqual([]);
    expect(nachgefuehrt(spielerin.timing), spielerin.timing).toBe(true);
    expect((await suche(t, 'Mira', 'Gestalt')).namen).toEqual(['Graue Gestalt']);
  });

  it('hiding an article is not play state: the player no longer finds it', async () => {
    const t = await aufbau();
    expect((await suche(t, 'Sela', 'Wirt')).namen).toEqual(['Wirt vom Tor']);
    await aendere(t, 'npc_w', (e) => ({ ...e, components: { ...e.components, Visibility: { audience: 'gm' } } }));
    const nach = await suche(t, 'Sela', 'Wirt');
    expect(nach.namen).toEqual([]);
    expect(neuGebaut(nach.timing), nach.timing).toBe(true);
    expect((await suche(t, 'Mira', 'Wirt')).namen).toEqual(['Wirt vom Tor']);
  });

  it('back to idea is not play state: the player no longer finds it', async () => {
    const t = await aufbau();
    await suche(t, 'Sela', 'Ort 3');
    await aendere(t, 'o3', (e) => ({ ...e, components: { ...e.components, Status: { status: 'idea' } } }));
    expect((await suche(t, 'Sela', 'Ort 3')).namen).toEqual([]);
    expect((await suche(t, 'Mira', 'Ort 3')).namen).toEqual(['Ort 3']);
  });

  it('a new edge is not play state: it rebuilds', async () => {
    const t = await aufbau();
    await suche(t, 'Mira', 'Ort');
    await aendere(t, 'o1', (e) => ({ ...e, relations: [...(e.relations ?? []), { id: 'o1~in', type: 'locatedIn', to: 'o2', props: {} }] }));
    expect(neuGebaut((await suche(t, 'Mira', 'Ort')).timing)).toBe(true);
  });

  it('a new article rebuilds and is found at once', async () => {
    const t = await aufbau();
    await suche(t, 'Sela', 'Ort');
    await t.repo.putEntity(art('o99', 'Place', 'Ort am Nebeltor', inL('o99')));
    expect((await suche(t, 'Sela', 'Nebeltor')).namen).toEqual(['Ort am Nebeltor']);
  });

  it('several writes in a row patch one after another and the list stays right', async () => {
    const t = await aufbau();
    await suche(t, 'Sela', 'Ort');
    for (let hp = 9; hp > 5; hp -= 1) {
      await aendere(t, 'pc_a', (e) => ({ ...e, components: { ...e.components, Vitals: { hp } } }));
      const r = await suche(t, 'Sela', 'Alvi');
      expect(r.namen).toEqual(['Alvi Nebelhand']);
      expect(nachgefuehrt(r.timing), r.timing).toBe(true);
    }
    /* Die Zeile trägt den neuen Stand: sortiert nach „geändert" steht die Figur oben. */
    const liste = await t.als('Sela', 'GET', '/api/list?sort=-updated&limit=1');
    expect((liste.json() as { rows: { id: string }[] }).rows[0]?.id).toBe('pc_a');
  });

  it('a page after a write sees the new hit points — GM and player', async () => {
    const t = await aufbau();
    for (const wer of ['Mira', 'Sela']) await t.als(wer, 'GET', '/api/entities/pc_a');
    await aendere(t, 'pc_a', (e) => ({ ...e, components: { ...e.components, Vitals: { hp: 4 } } }));
    for (const wer of ['Mira', 'Sela']) {
      const e = (await t.als(wer, 'GET', '/api/entities/pc_a')).json() as Entity;
      expect((e.components?.['Vitals'] as { hp?: number }).hp, wer).toBe(4);
    }
  });
});

describe('delete and undo with a shared stock (#539)', () => {
  for (const wer of ['Mira', 'Sela'] as const) {
    it(`an article deleted and brought back is there again — ${wer}`, async () => {
      const t = await aufbau();
      const neu = (await t.json<{ id: string }>(wer, 'POST', '/api/entities', { type: 'Place', name: 'Ort zum Löschen' })).id;
      expect((await t.als(wer, 'GET', `/api/entities/${neu}`)).statusCode).toBe(200);
      await suche(t, wer, 'Löschen');
      const weg = await t.json<{ undo?: string; run?: string; id?: string }>(wer, 'POST', '/api/entities/delete', { ids: [neu] });
      const lauf = weg.undo ?? weg.run ?? weg.id;
      expect(lauf, JSON.stringify(weg)).toBeTruthy();
      expect((await t.als(wer, 'GET', `/api/entities/${neu}`)).statusCode).toBe(404);
      const zurueck = await t.als(wer, 'POST', `/api/bulk/${lauf}/undo`, { payload: {} });
      expect(zurueck.statusCode, zurueck.body.slice(0, 300)).toBeLessThan(300);
      expect((await t.als(wer, 'GET', `/api/entities/${neu}`)).statusCode).toBe(200);
      expect((await suche(t, wer, 'Löschen')).namen).toEqual(['Ort zum Löschen']);
    });
  }
});
