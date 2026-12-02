/**
 * **An den Tisch gebracht** (REQ-346, `shared=`): der Reiter Campaign einer
 * Figur fragt nicht „was dürfte sie sehen", sondern „was kam an den Tisch"
 * — gezeigt (`revealedTo`), gewusst (`knownBy`), in der Kampagnenebene
 * oder aus einer Sitzung verknüpft, die der Betrachter sieht. Ein offenes
 * Abenteuerbuch brachte vorher jede seiner Personen unter „People you met".
 */
import { describe, expect, it } from 'vitest';
import type { Entity } from '@nw/model';
import { tisch } from './hilfen/tisch.js';

const kante = (id: string, type: string, to: string) => ({ id, type, to, props: {} });
function artikel(id: string, typ: string, ebene: string, karten: Record<string, Record<string, unknown>> = {}, kanten: Entity['relations'] = []): Entity {
  return {
    id,
    interfaces: [typ],
    name: id,
    components: { Identity: { name: id, id, aliases: [] }, ...karten },
    relations: [kante(`${id}~l`, 'inLayer', ebene), ...(kanten ?? [])],
  };
}
const ebene = (id: string): Entity => ({ id, interfaces: ['Layer'], name: id, components: { Identity: { name: id, id, aliases: [] } }, relations: [] });
const runde: Entity = {
  id: 'camp_nebel',
  interfaces: ['Campaign'],
  name: 'Nebelwacht',
  components: { Identity: { name: 'Nebelwacht', id: 'campaign-0001', aliases: [] } },
  relations: [
    { id: 'a1', type: 'activates', to: 'ly_kampagne', props: { order: 5 } },
    { id: 'a2', type: 'activates', to: 'ly_buch', props: { order: 1 } },
  ],
};

const pc = artikel('pc', 'PlayerCharacter', 'ly_kampagne', {}, [kante('m', 'memberOfParty', 'band')]);
const band = artikel('band', 'Party', 'ly_kampagne');
/* Aus dem Buch: Volo ist in Sitzung 1 begegnet, Xanathar niemandem, Nihiloor erst in der geplanten Sitzung 2. */
const volo = artikel('cr_volo', 'Creature', 'ly_buch');
const xan = artikel('cr_xan', 'Creature', 'ly_buch');
const nihil = artikel('cr_nihil', 'Creature', 'ly_buch');
const taverne = artikel('pl_taverne', 'Place', 'ly_buch');
const turm = artikel('pl_turm', 'Place', 'ly_buch');
/* In der Kampagne: Lif hat die Leitung der Figur gezeigt, Embric ist vorbereitet. */
const lif = artikel('cr_lif', 'Creature', 'ly_kampagne', { Visibility: { revealedTo: ['pc'] } });
const embric = artikel('cr_embric', 'Creature', 'ly_kampagne');
/* Krentz: in der gespielten Sitzung genannt, aber nur für die Leitung. */
const krentz = artikel('cr_krentz', 'Creature', 'ly_kampagne', { Visibility: { audience: 'gm' } });
const hof = artikel('pl_hof', 'Place', 'ly_kampagne');
/* Ein Gerücht, das die Gruppe kennt. */
const geruecht = artikel('pl_geruecht', 'Place', 'ly_buch', {}, [kante('k', 'knownBy', 'band')]);
const s1 = artikel('s1', 'Session', 'ly_kampagne', { Status: { status: 'ready' } }, [
  kante('f1', 'features', 'cr_volo'),
  kante('f3', 'features', 'cr_krentz'),
  kante('h1', 'happensAt', 'pl_taverne'),
]);
const s2 = artikel('s2', 'Session', 'ly_kampagne', { Status: { status: 'idea' } }, [kante('f2', 'features', 'cr_nihil')]);

async function aufbau() {
  return tisch({
    kampagne: 'camp_nebel',
    artikel: [ebene('ly_kampagne'), ebene('ly_buch'), runde, pc, band, volo, xan, nihil, taverne, turm, lif, embric, krentz, hof, geruecht, s1, s2],
    konten: { Mira: { roles: { camp_nebel: 'gm' } }, Ugo: { roles: { camp_nebel: 'co-gm' } }, Sela: { roles: { camp_nebel: 'player' }, actorIds: ['pc'] }, Tom: { roles: { camp_nebel: 'player' } } },
  });
}
type T = Awaited<ReturnType<typeof aufbau>>;
const liste = async (t: T, wer: string, q: string) =>
  (await t.json<{ rows: { id: string }[] }>(wer, 'GET', `/api/list?limit=50&${q}`)).rows.map((r) => r.id).sort();

describe('/api/list: shared (REQ-346)', () => {
  it('Personen: begegnet in einer sichtbaren Sitzung oder gezeigt — nicht jede sichtbare', async () => {
    const t = await aufbau();
    expect(await liste(t, 'Sela', 'type=Creature&notype=PlayerCharacter')).toEqual(['cr_embric', 'cr_lif', 'cr_nihil', 'cr_volo', 'cr_xan']);
    expect(await liste(t, 'Sela', 'type=Creature&notype=PlayerCharacter&shared=pc,band')).toEqual(['cr_lif', 'cr_volo']);
  });

  it('die Leitung sieht auch, was ihre geplante Sitzung bringt', async () => {
    const t = await aufbau();
    expect(await liste(t, 'Mira', 'type=Creature&notype=PlayerCharacter&shared=pc,band')).toEqual(['cr_krentz', 'cr_lif', 'cr_nihil', 'cr_volo']);
  });

  it('Orte: aus der Sitzung, gewusst, oder in der genannten Ebene', async () => {
    const t = await aufbau();
    expect(await liste(t, 'Sela', 'type=Place&shared=pc,band')).toEqual(['pl_geruecht', 'pl_taverne']);
    expect(await liste(t, 'Sela', 'type=Place&shared=pc,band,ly_kampagne')).toEqual(['pl_geruecht', 'pl_hof', 'pl_taverne']);
  });

  it('ohne shared bleibt alles wie vorher; ein unbekannter Träger findet nichts aus Freigaben', async () => {
    const t = await aufbau();
    expect(await liste(t, 'Sela', 'type=Place')).toEqual(['pl_geruecht', 'pl_hof', 'pl_taverne', 'pl_turm']);
    expect(await liste(t, 'Sela', 'type=Creature&notype=PlayerCharacter&shared=niemand')).toEqual(['cr_volo']);
  });
});

describe('x-view-as: actor:<figur> (REQ-346)', () => {
  const alsFigur = async (t: T, wer: string, figur: string) => {
    const r = await t.als(wer, 'GET', '/api/list?limit=50&type=Creature&notype=PlayerCharacter&shared=pc,band', { viewAs: `actor:${figur}` });
    return { code: r.statusCode, ids: r.statusCode === 200 ? (r.json() as { rows: { id: string }[] }).rows.map((x) => x.id).sort() : [] };
  };

  it('die Leitung sieht im Reiter, was die Figur kennt — ohne Krentz (gm) und ohne die geplante Sitzung', async () => {
    const t = await aufbau();
    expect(await alsFigur(t, 'Mira', 'pc')).toEqual({ code: 200, ids: ['cr_lif', 'cr_volo'] });
    expect(await alsFigur(t, 'Ugo', 'pc')).toEqual({ code: 200, ids: ['cr_lif', 'cr_volo'] });
  });

  it('auch für eine Figur, die kein Konto führt', async () => {
    const t = await aufbau();
    await t.repo.putEntity({ ...pc, id: 'pc2', relations: [kante('l2', 'inLayer', 'ly_kampagne'), kante('m2', 'memberOfParty', 'band')] });
    expect(await alsFigur(t, 'Mira', 'pc2')).toEqual({ code: 200, ids: ['cr_lif', 'cr_volo'] });
  });

  it('Spielende nehmen keine Figurensicht ein', async () => {
    const t = await aufbau();
    expect((await alsFigur(t, 'Tom', 'pc')).code).toBe(403);
  });
});
