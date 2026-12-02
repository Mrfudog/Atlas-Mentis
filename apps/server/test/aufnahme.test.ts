/**
 * Die Aufnahme einer Sitzung (REQ-196): die Leitung fängt an, schickt
 * Stücke in Reihenfolge (Doppel harmlos, Lücke abgewiesen), lädt neu und
 * macht in einem neuen Abschnitt weiter; die Spielerin erfährt nur, dass
 * aufgenommen wird, und bekommt nie eine Datei. Erfundene Artikel.
 */
import { describe, expect, it } from 'vitest';
import type { Entity, Recording } from '@nw/model';
import { tisch } from './hilfen/tisch.js';

const ident = (name: string, id: string) => ({ Identity: { name, id, aliases: [] }, Status: { status: 'ready' } });
const im = (id: string) => ({ id: `${id}_in`, type: 'inLayer', to: 'ly_camp_a', props: {} });

function bestand(): Entity[] {
  return [
    { id: 'ly_camp_a', name: 'Ebene', interfaces: ['Layer'], components: { ...ident('Ebene A', 'layer-0001'), Layer: { kind: 'campaign', order: 100 } }, relations: [] },
    { id: 'camp_a', name: 'Runde A', interfaces: ['Campaign'], components: { ...ident('Runde A', 'campaign-0001'), Campaign: {} },
      relations: [{ id: 'camp_a_ac', type: 'activates', to: 'ly_camp_a', props: {} }] },
    { id: 'se_10', name: 'Evening ten', interfaces: ['Session'], components: { ...ident('Evening ten', 'session-0010'), Time: { sort: 10 } },
      relations: [im('se_10'), { id: 'se_10_po', type: 'partOf', to: 'camp_a', props: {} }] },
    { id: 'q_1', name: 'A quest', interfaces: ['Quest'], components: ident('A quest', 'quest-0001'), relations: [im('q_1')] },
  ];
}

async function aufbau(frei: number | null = 10 * 1024 ** 3) {
  return tisch({
    kampagne: 'camp_a',
    artikel: bestand(),
    konten: { Mira: { roles: { camp_a: 'gm' } }, Sela: { roles: { camp_a: 'player' } }, Fremd: { roles: {} } },
    app: { recordingFree: async () => frei },
  });
}

const ton = (text: string) => Buffer.from(text);
const stueck = (t: Awaited<ReturnType<typeof aufbau>>, wer: string, rid: string, seg: number, seq: number, inhalt: string, ms = (seq + 1) * 10_000) =>
  t.als(wer, 'PUT', `/api/recording/${rid}/chunks/${seg}/${seq}`, { payload: ton(inhalt), headers: { 'content-type': 'audio/webm;codecs=opus', 'x-recording-ms': String(ms) } });

describe('Aufnahme der Sitzung', () => {
  it('Leitung nimmt stückweise auf; Doppel harmlos, Lücke abgewiesen', async () => {
    const t = await aufbau();
    const rec = await t.json<Recording>('Mira', 'POST', '/api/recording', { session: 'se_10' });
    expect(rec.state).toBe('recording');
    expect(rec.campaign).toBe('camp_a');
    expect(rec.sessionName).toBe('Evening ten');

    expect((await stueck(t, 'Mira', rec.id, 0, 0, 'AAA')).statusCode).toBe(200);
    expect((await stueck(t, 'Mira', rec.id, 0, 1, 'BBB')).statusCode).toBe(200);
    /* Die Antwort ging verloren, das Gerät schickt noch einmal. */
    const doppel = await stueck(t, 'Mira', rec.id, 0, 1, 'BBB');
    expect(doppel.statusCode).toBe(200);
    expect(doppel.json()).toMatchObject({ duplicate: true, next: 2 });
    const luecke = await stueck(t, 'Mira', rec.id, 0, 4, 'EEE');
    expect(luecke.statusCode).toBe(409);
    expect(luecke.json()).toMatchObject({ expected: 2 });

    /* Neu geladen: wieder „anfangen" gibt die laufende zurück, weiter im Abschnitt 1. */
    const wieder = await t.json<Recording>('Mira', 'POST', '/api/recording', { session: 'se_10' });
    expect(wieder.id).toBe(rec.id);
    expect(wieder.segments).toHaveLength(1);
    expect((await stueck(t, 'Mira', rec.id, 2, 0, 'X')).statusCode).toBe(409);
    expect((await stueck(t, 'Mira', rec.id, 1, 0, 'CCC', 5_000)).statusCode).toBe(200);

    const datei = await t.als('Mira', 'GET', `/api/recording/${rec.id}/segments/0`);
    expect(datei.statusCode).toBe(200);
    expect(datei.headers['content-type']).toContain('audio/webm');
    expect(datei.body).toBe('AAABBB');
    expect(datei.headers['cache-control']).toContain('no-store');

    const status = await t.json<{ active: Recording; leads: boolean }>('Mira', 'GET', '/api/recording');
    expect(status.leads).toBe(true);
    expect(status.active.segments.map((s) => [s.n, s.chunks, s.bytes, s.ms])).toEqual([[0, 2, 6, 20_000], [1, 1, 3, 5_000]]);
  });

  it('Stücke kommen auch gleichzeitig in Reihenfolge an', async () => {
    const t = await aufbau();
    const rec = await t.json<Recording>('Mira', 'POST', '/api/recording', { session: 'se_10' });
    await stueck(t, 'Mira', rec.id, 0, 0, 'a');
    const antworten = await Promise.all([1, 2, 3].map((i) => stueck(t, 'Mira', rec.id, 0, i, String(i))));
    /* Eins, das vor seinem Vorgänger ankam, wird abgewiesen und neu geschickt. */
    for (let runde = 0; runde < 3; runde++) {
      for (const [k, i] of [1, 2, 3].entries()) if (antworten[k]!.statusCode !== 200) antworten[k] = await stueck(t, 'Mira', rec.id, 0, i, String(i));
    }
    expect((await t.als('Mira', 'GET', `/api/recording/${rec.id}/segments/0`)).body).toBe('a123');
  });

  it('Spielerin erfährt, dass aufgenommen wird — sonst nichts', async () => {
    const t = await aufbau();
    expect((await t.json<{ active: null }>('Sela', 'GET', '/api/recording')).active).toBeNull();
    const rec = await t.json<Recording>('Mira', 'POST', '/api/recording', { session: 'se_10' });
    await stueck(t, 'Mira', rec.id, 0, 0, 'AAA');

    const sicht = await t.json<{ active: Record<string, unknown>; leads: boolean }>('Sela', 'GET', '/api/recording');
    expect(sicht.leads).toBe(false);
    expect(sicht.active).toEqual({ id: rec.id, state: 'recording', startedAt: rec.startedAt, sessionName: 'Evening ten' });
    expect((await t.als('Sela', 'GET', `/api/recording/${rec.id}/segments/0`)).statusCode).toBe(404);
    expect((await t.json<{ recordings: unknown[] }>('Sela', 'GET', '/api/recordings')).recordings).toEqual([]);
    expect((await stueck(t, 'Sela', rec.id, 0, 1, 'X')).statusCode).toBe(404);
    expect((await t.als('Sela', 'PUT', `/api/recording/${rec.id}`, { payload: { state: 'ended' } })).statusCode).toBe(404);
    expect((await t.als('Sela', 'DELETE', `/api/recording/${rec.id}`)).statusCode).toBe(404);
    expect((await t.als('Sela', 'POST', '/api/recording', { payload: { session: 'se_10' } })).statusCode).toBe(403);
    /* Wer nicht am Tisch sitzt, erfährt nichts. */
    expect((await t.json<{ active: null }>('Fremd', 'GET', '/api/recording')).active).toBeNull();
    expect((await t.als(null, 'GET', '/api/recording')).statusCode).toBe(401);
  });

  it('pausieren, weiter, beenden, löschen', async () => {
    const t = await aufbau();
    const rec = await t.json<Recording>('Mira', 'POST', '/api/recording', { session: 'se_10' });
    expect((await t.json<Recording>('Mira', 'PUT', `/api/recording/${rec.id}`, { state: 'paused' })).state).toBe('paused');
    expect((await t.json<{ active: Recording }>('Sela', 'GET', '/api/recording')).active.state).toBe('paused');
    expect((await t.json<Recording>('Mira', 'PUT', `/api/recording/${rec.id}`, { state: 'recording' })).state).toBe('recording');
    await stueck(t, 'Mira', rec.id, 0, 0, 'AAA');
    const zu = await t.json<Recording>('Mira', 'PUT', `/api/recording/${rec.id}`, { state: 'ended' });
    expect(zu.endedAt).not.toBeNull();
    /* Ein Nachzügler des laufenden Abschnitts kommt noch an, ein neuer Abschnitt nicht. */
    expect((await stueck(t, 'Mira', rec.id, 0, 1, 'BBB')).statusCode).toBe(200);
    expect((await stueck(t, 'Mira', rec.id, 1, 0, 'CCC')).statusCode).toBe(409);
    expect((await t.als('Mira', 'PUT', `/api/recording/${rec.id}`, { payload: { state: 'recording' } })).statusCode).toBe(409);
    expect((await t.json<{ active: null }>('Sela', 'GET', '/api/recording')).active).toBeNull();

    const liste = await t.json<{ recordings: Recording[] }>('Mira', 'GET', '/api/recordings?session=se_10');
    expect(liste.recordings.map((r) => r.id)).toEqual([rec.id]);
    expect((await t.als('Mira', 'DELETE', `/api/recording/${rec.id}`)).statusCode).toBe(200);
    expect((await t.json<{ recordings: Recording[] }>('Mira', 'GET', '/api/recordings')).recordings).toEqual([]);
    expect((await t.als('Mira', 'GET', `/api/recording/${rec.id}/segments/0`)).statusCode).toBe(404);
  });

  it('weist ab, was keine Sitzung, kein Ton oder zu wenig Platz ist', async () => {
    const t = await aufbau();
    expect((await t.als('Mira', 'POST', '/api/recording', { payload: { session: 'q_1' } })).statusCode).toBe(400);
    expect((await t.als('Mira', 'POST', '/api/recording', { payload: {} })).statusCode).toBe(400);
    const rec = await t.json<Recording>('Mira', 'POST', '/api/recording', { session: 'se_10' });
    const leer = await t.als('Mira', 'PUT', `/api/recording/${rec.id}/chunks/0/0`, { payload: { a: 1 } });
    expect(leer.statusCode).toBe(415);
    expect((await t.als('Mira', 'GET', '/api/recording/rec_..%2F..%2Fetc/segments/0')).statusCode).toBe(404);

    const eng = await aufbau(50 * 1024 * 1024);
    const voll = await eng.als('Mira', 'POST', '/api/recording', { payload: { session: 'se_10' } });
    expect(voll.statusCode).toBe(507);
    expect(voll.json().error).toMatch(/record locally/);
  });
});
