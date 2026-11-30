/**
 * **Der Sammelabruf eines Boards** (`GET /api/entities/batch`, T-398,
 * REQ-399): je Artikel genau, was der Einzelabruf schickt — auch nachdem
 * die Fragen, die nur am Betrachter hängen (Zielebenen einer Fassung,
 * Arcs zum Holen, das Eigene), je Anfrage nur noch einmal gerechnet werden.
 * Auf dev brauchte das Board „Session 10: Ablauf" mit 29 Karten 21 s, weil
 * `anpassZiele` je Karte über den ganzen Bestand lief.
 */
import { describe, expect, it } from 'vitest';
import type { Entity } from '@nw/model';
import { tisch } from './hilfen/tisch.js';

const ebene = (id: string): Entity => ({
  id,
  interfaces: ['Layer'],
  name: id,
  components: { Identity: { name: id, id: `layer-${id}`, aliases: [] }, Layer: { order: 10 } },
  relations: [],
});
const art = (id: string, typ: string, name: string, ebenen: string[], extra: Entity['components'] = {}, rel: Entity['relations'] = []): Entity => ({
  id,
  interfaces: [typ],
  name,
  components: { Identity: { name, id: `${typ.toLowerCase()}-${id}`, aliases: [] }, Status: { status: 'ready' }, ...extra },
  relations: [...ebenen.map((to, i) => ({ id: `${id}~l${i}`, type: 'inLayer', to, props: {} })), ...(rel ?? [])],
});

const artikel: Entity[] = [
  ebene('ly_buch'),
  ebene('ly_nebel'),
  {
    id: 'camp_nebel',
    interfaces: ['Campaign'],
    name: 'Nebelwacht',
    components: { Identity: { name: 'Nebelwacht', id: 'campaign-0001', aliases: [] } },
    relations: [
      { id: 'a1', type: 'activates', to: 'ly_buch', props: { order: 10 } },
      { id: 'a2', type: 'activates', to: 'ly_nebel', props: { order: 20 } },
    ],
  },
  art('pl_markt', 'Place', 'Der Markt', ['ly_buch']),
  art('pl_hafen', 'Place', 'Der Hafen', ['ly_nebel']),
  art('arc_buch', 'Arc', 'Kapitel aus dem Buch', ['ly_buch']),
  art('arc_eigen', 'Arc', 'Eigener Arc', ['ly_nebel']),
  art('sc_buch', 'Scene', 'Szene aus dem Buch', ['ly_buch'], {}, [{ id: 'sc_buch~p', type: 'partOf', to: 'arc_buch', props: {} }]),
  art('it_geheim', 'Item', 'Geheimer Dolch', ['ly_nebel'], { Visibility: { audience: 'gm' } }),
];
const ids = ['pl_markt', 'pl_hafen', 'arc_buch', 'arc_eigen', 'sc_buch', 'it_geheim', 'gibt_es_nicht'];

async function aufbau() {
  return tisch({
    kampagne: 'camp_nebel',
    artikel,
    konten: { Mira: { roles: { camp_nebel: 'gm' } }, Sela: { roles: { camp_nebel: 'player' } } },
  });
}

/** Einzeln geholt, wie die Artikelseite es tut. */
async function einzeln(t: Awaited<ReturnType<typeof aufbau>>, wer: string, id: string): Promise<unknown> {
  const r = await t.als(wer, 'GET', `/api/entities/${id}`);
  return r.statusCode === 200 ? r.json() : null;
}

describe('GET /api/entities/batch (REQ-399)', () => {
  for (const wer of ['Mira', 'Sela']) {
    it(`schickt ${wer} je Artikel dasselbe wie der Einzelabruf, samt refs`, async () => {
      const t = await aufbau();
      const r = await t.json<{ entities: Record<string, unknown>; missing: string[] }>(wer, 'GET', `/api/entities/batch?ids=${ids.join(',')}`);
      for (const id of ids) {
        const e = await einzeln(t, wer, id);
        if (e) expect(r.entities[id], id).toEqual(e);
        else expect(r.missing, id).toContain(id);
      }
    });
  }

  it('siebt: die Spielerin bekommt den geheimen Dolch nicht, die Leitung schon', async () => {
    const t = await aufbau();
    const mira = await t.json<{ entities: Record<string, unknown>; missing: string[] }>('Mira', 'GET', `/api/entities/batch?ids=it_geheim,pl_markt`);
    const sela = await t.json<{ entities: Record<string, unknown>; missing: string[] }>('Sela', 'GET', `/api/entities/batch?ids=it_geheim,pl_markt`);
    expect(Object.keys(mira.entities).sort()).toEqual(['it_geheim', 'pl_markt']);
    expect(Object.keys(sela.entities)).toEqual(['pl_markt']);
    expect(sela.missing).toEqual(['it_geheim']);
  });

  it('die Leitung bekommt Fassung und Holen angeboten, an jeder Karte gleich', async () => {
    const t = await aufbau();
    const r = await t.json<{ entities: Record<string, { refs: { adaptTo?: { id: string }[]; takeInto?: { id: string }[] } }> }>(
      'Mira',
      'GET',
      `/api/entities/batch?ids=pl_markt,arc_buch,sc_buch`,
    );
    /* Aus dem Buch in die Kampagnenebene: an Ort, Kapitel und Szene dieselben Ziele. */
    const ziele = (id: string) => r.entities[id]!.refs.adaptTo?.map((l) => l.id);
    expect(ziele('pl_markt')?.length).toBeGreaterThan(0);
    expect(ziele('arc_buch')).toEqual(ziele('pl_markt'));
    /* Holen: die Kampagne und ihre Arcs, aber nie der Artikel selbst. */
    const holen = r.entities['sc_buch']!.refs.takeInto?.map((x) => x.id) ?? [];
    expect(holen).toContain('camp_nebel');
    expect(holen).toContain('arc_eigen');
    expect(r.entities['arc_buch']!.refs.takeInto?.map((x) => x.id)).not.toContain('arc_buch');
  });

  it('merkt sich nichts über die Anfrage hinaus: eine neue Schreibebene gilt im nächsten Abruf', async () => {
    const t = await aufbau();
    const vorher = await t.json<{ entities: Record<string, { refs: { adaptTo?: { id: string }[] } }> }>('Mira', 'GET', '/api/entities/batch?ids=pl_markt');
    const ziele = vorher.entities['pl_markt']!.refs.adaptTo?.map((l) => l.id) ?? [];
    /* Mira legt eine eigene Ebene an und schaltet sie auf; danach ist sie ein Ziel. */
    const neu = await t.json<{ id: string }>('Mira', 'POST', '/api/layers', { name: 'Miras Notizen' });
    await t.json('Mira', 'PUT', '/api/campaigns/camp_nebel/layers', { layers: [...['ly_buch', 'ly_nebel'], neu.id] });
    const nachher = await t.json<{ entities: Record<string, { refs: { adaptTo?: { id: string }[] } }> }>('Mira', 'GET', '/api/entities/batch?ids=pl_markt');
    const danach = nachher.entities['pl_markt']!.refs.adaptTo?.map((l) => l.id) ?? [];
    expect(danach).toContain(neu.id);
    expect(danach.length).toBe(ziele.length + 1);
  });

  it('nennt die Abschnitte im Server-Timing, damit man auf dev sieht, wo die Zeit bleibt', async () => {
    const t = await aufbau();
    const r = await t.als('Mira', 'GET', `/api/entities/batch?ids=${ids.join(',')}`);
    const kopf = String(r.headers['server-timing'] ?? '');
    expect(kopf).toContain('a.anpassen');
    expect(kopf).toContain('a.nehmen');
    /* Der Registerstempel je Anfrage einmal, nicht je Karte und Sieb. */
    expect(kopf).toMatch(/regstempel;dur=[\d.]+;desc="1x"/);
  });
});
