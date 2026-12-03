/**
 * **Ausbaustufen generisch machen** (REQ-417): der Plan wird geprüft,
 * bevor der Lauf etwas fragt, und das Umhängen ersetzt nur die
 * `hasStage`-Kanten eines Gebäudes. Erfundene Namen.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { seedRegistry } from '@nw/registry';
import type { Entity } from '@nw/model';
import { buildApp } from '../src/app.js';
import { InMemoryRepository } from '../src/repo.js';
import { hashPassword } from '../src/auth.js';
// @ts-expect-error — ein Skript ohne Typen
import { planFehler, umgehaengt } from '../../../scripts/stufen-umhaengen.mjs';

const typ = {
  key: 'mill',
  stages: [
    { level: 1, name: 'Mill: Stage 1', base: { gold: 1000, days: 4 } },
    { level: 2, name: 'Mill: Stage 2' },
  ],
};

describe('planFehler', () => {
  it('nimmt einen vollständigen Plan', () => {
    expect(planFehler({ layer: 'ly_a', types: [typ], buildings: [{ id: 'p1', type: 'mill' }] })).toEqual([]);
  });

  it('sagt, was fehlt', () => {
    expect(planFehler(null)).toEqual(['Der Plan ist kein Objekt.']);
    const f = planFehler({
      types: [
        { key: 'a', stages: [{ level: 0, name: '' }, { level: 2, name: 'x', base: { gold: 'viel', taxes: 3 } }, { level: 2, name: 'y' }] },
        { key: 'a', stages: [] },
      ],
      buildings: [{ id: 'p1', type: 'b' }, { id: 'p1', type: 'a' }],
    });
    expect(f).toEqual([
      'layer fehlt: die Ebene, in der die Stufen angelegt werden.',
      'Typ a: Stufe ohne gültige Nummer (1–10).',
      'Typ a, Stufe 0: name fehlt.',
      'Typ a, Stufe 2: gold ist keine Zahl.',
      'Typ a, Stufe 2: taxes ist kein Grundwert (gold, workers, days, housing, jobs, food, morale, wealth).',
      'Typ a: Stufe 2 steht zweimal da.',
      'Typ a steht zweimal da.',
      'Typ a hat keine Stufen.',
      'Gebäude p1: Typ b steht nicht unter types.',
      'Gebäude p1 steht zweimal da.',
    ]);
    expect(planFehler({ layer: 'ly_a', types: [] })).toEqual(['types ist leer.']);
  });
});

describe('umgehaengt', () => {
  const haus = {
    id: 'p1',
    relations: [
      { id: 'a', type: 'partOf', to: 'street', props: { rank: 2 } },
      { id: 'b', type: 'hasStage', to: 'old1', props: { level: 1 } },
      { id: 'c', type: 'hasStage', to: 'old2', props: { level: 2, cost: 'two favours' } },
      { id: 'd', type: 'ownedBy', to: 'someone', props: {} },
    ],
  };

  it('ersetzt nur hasStage, in der Reihenfolge der Stufen, mit dem Ertrag des Gebäudes', () => {
    expect(umgehaengt(haus, typ, { 1: 'g1', 2: 'g2' }, { 2: 'Finer flour for the inn' })).toEqual([
      { id: 'a', type: 'partOf', to: 'street', props: { rank: 2 } },
      { id: 'd', type: 'ownedBy', to: 'someone', props: {} },
      { id: 'p1~hasStage~g1', type: 'hasStage', to: 'g1', props: { level: 1 } },
      { id: 'p1~hasStage~g2', type: 'hasStage', to: 'g2', props: { level: 2, yield: 'Finer flour for the inn' } },
    ]);
  });

  it('eine Stufe ohne Id wird nicht angehängt; ein Gebäude ohne Kanten bekommt nur die neuen', () => {
    expect(umgehaengt({ id: 'p2' }, typ, { 1: 'g1' })).toEqual([{ id: 'p2~hasStage~g1', type: 'hasStage', to: 'g1', props: { level: 1 } }]);
  });
});

/* Der ganze Lauf gegen einen Server im Speicher: Probelauf, Schreiben, zweiter Lauf, Zurück. */
describe('der Lauf gegen einen Server', () => {
  const lauf = promisify(execFile);
  const SKRIPT = resolve(__dirname, '../../../scripts/stufen-umhaengen.mjs');
  const PW = 'nebel-wacht-am-tor';
  const inA = (id: string) => ({ id: `${id}~l`, type: 'inLayer', to: 'ly_a', props: {} });
  let n = 0;
  const art = (id: string, t: string, name: string, components: Record<string, unknown> = {}, relations: Entity['relations'] = []): Entity => ({
    id, interfaces: [t], name,
    components: { Identity: { name, id: `s-${++n}`, aliases: [] }, Status: { status: 'prepared' }, ...components },
    relations: [inA(id), ...relations],
  });
  const bestand = (): Entity[] => [
    { id: 'ly_a', interfaces: ['Layer'], name: 'A', components: { Identity: { name: 'A', id: 'layer-1', aliases: [] }, Layer: { order: 10 } }, relations: [] },
    { id: 'camp_a', interfaces: ['Campaign'], name: 'A', components: { Identity: { name: 'A', id: 'campaign-1', aliases: [] } }, relations: [{ id: 'c~a', type: 'activates', to: 'ly_a', props: { order: 10 } }] },
    art('i_wood', 'Item', 'Beam'),
    art('t_build', 'Trade', 'Building'),
    art('old1', 'BuildingStage', 'Weir mill: stage 1', { BuildingStage: { bonus: 'Flour' } }, [{ id: 'o1', type: 'partOf', to: 't_build', props: {} }]),
    art('old2', 'BuildingStage', 'Weir mill: stage 2', { BuildingStage: { bonus: 'Fine flour', gold: 500 }, Visibility: { audience: 'gm' } }, [{ id: 'n1', type: 'needs', to: 'i_wood', props: { qty: 6 } }]),
    art('p_street', 'Place', 'Weir lane'),
    art('p_mill', 'Place', 'Weir mill', { Place: { stage: 1 } }, [
      { id: 'm1', type: 'partOf', to: 'p_street', props: { rank: 1 } },
      { id: 'm2', type: 'hasStage', to: 'old1', props: { level: 1 } },
      { id: 'm3', type: 'hasStage', to: 'old2', props: { level: 2 } },
    ]),
  ];
  const plan = {
    layer: 'ly_a',
    types: [{ key: 'mill', stages: [
      { level: 1, name: 'Mill: stage 1', bonus: 'Flour', base: { gold: 1000, workers: 2, days: 4, wealth: -3 }, copyFrom: 'old1' },
      { level: 2, name: 'Mill: stage 2', bonus: 'Fine flour', base: { wealth: 2 }, copyFrom: 'old2' },
    ] }],
    buildings: [{ id: 'p_mill', type: 'mill', yield: { '2': 'Bread for the inn' } }],
  };

  let app: ReturnType<typeof buildApp>;
  let repo: InMemoryRepository;
  let url = '';
  let token = '';
  let datei = '';

  beforeEach(async () => {
    repo = new InMemoryRepository(seedRegistry, bestand());
    app = buildApp({ repo });
    await repo.putUser({ id: 'u_w', name: 'werkbank', passwordHash: await hashPassword(PW), isAdmin: true, actorIds: [], roles: {} });
    const login = await app.inject({ method: 'POST', url: '/api/login', payload: { name: 'werkbank', password: PW } });
    const cookie = `nw_session=${login.cookies.find((c) => c.name === 'nw_session')?.value ?? ''}`;
    token = (await app.inject({ method: 'POST', url: '/api/tokens', headers: { cookie }, payload: { name: 'cli', scope: 'write' } })).json().token;
    url = await app.listen({ port: 0, host: '127.0.0.1' });
    datei = join(mkdtempSync(join(tmpdir(), 'stufen-')), 'plan.json');
    writeFileSync(datei, JSON.stringify(plan));
  });
  afterEach(async () => {
    await app.close();
  });

  async function starte(...mehr: string[]) {
    const env: NodeJS.ProcessEnv = { ...process.env, ATLAS_URL: url, ATLAS_DEV_TOKEN: token, NODE_USE_ENV_PROXY: '' };
    for (const k of ['HTTPS_PROXY', 'https_proxy', 'HTTP_PROXY', 'http_proxy']) delete env[k];
    return lauf(process.execPath, [SKRIPT, datei, ...mehr], { env });
  }
  const stufenVon = async (id: string) => ((await repo.getEntity(id))!.relations ?? []).filter((r) => r.type === 'hasStage').map((r) => [r.to, r.props]);
  const alle = async () => (await repo.listEntities()).filter((e) => e.interfaces.includes('BuildingStage'));

  it('der Probelauf schreibt nichts und nennt keinen Text aus dem Plan', async () => {
    const { stdout } = await starte();
    expect(stdout).toContain('Probelauf, nichts geschrieben: 2 Stufen anlegen, 0 ändern, 1 Gebäude umhängen');
    expect(stdout).not.toContain('Mill');
    expect(stdout).not.toContain('Bread');
    expect((await alle()).length).toBe(2);
    expect(await stufenVon('p_mill')).toEqual([['old1', { level: 1 }], ['old2', { level: 2 }]]);
    expect(existsSync(`${datei}.state.json`)).toBe(false);
  });

  it('--apply legt die generischen Stufen an, hängt um, lässt die alten stehen; ein zweiter Lauf ändert nichts; --revert hängt zurück', async () => {
    await starte('--apply');
    const stufen = await alle();
    expect(stufen.map((e) => (e.components['Identity'] as { name: string }).name).sort()).toEqual(['Mill: stage 1', 'Mill: stage 2', 'Weir mill: stage 1', 'Weir mill: stage 2']);
    const g2 = stufen.find((e) => (e.components['Identity'] as { name: string }).name === 'Mill: stage 2')!;
    const g1 = stufen.find((e) => (e.components['Identity'] as { name: string }).name === 'Mill: stage 1')!;
    expect(g1.components['BuildingStage']).toEqual({ bonus: 'Flour', gold: 1000, workers: 2, days: 4, wealth: -3 });
    /* Von der alten Stufe: Material, Sichtbarkeit, Stand. */
    expect(g2.relations.filter((r) => r.type === 'needs').map((r) => [r.to, r.props])).toEqual([['i_wood', { qty: 6 }]]);
    expect(g2.components['Visibility']).toMatchObject({ audience: 'gm' });
    expect(g2.components['Status']).toMatchObject({ status: 'prepared' });
    expect(await stufenVon('p_mill')).toEqual([[g1.id, { level: 1 }], [g2.id, { level: 2, yield: 'Bread for the inn' }]]);
    /* Die übrigen Kanten des Gebäudes bleiben. */
    expect((await repo.getEntity('p_mill'))!.relations.some((r) => r.type === 'partOf' && r.to === 'p_street')).toBe(true);

    const zweiter = await starte('--apply');
    expect(zweiter.stdout).toContain('0 Stufen anlegen, 0 ändern');
    expect((await alle()).length).toBe(4);

    /* Die alte Stufe hängt noch am Beruf; --detach-old löst sie, --revert hängt sie wieder an. */
    const amBeruf = async (id: string) => ((await repo.getEntity(id))!.relations ?? []).some((r) => r.type === 'partOf' && r.to === 't_build');
    expect(await amBeruf('old1')).toBe(true);
    expect(await amBeruf(g1.id)).toBe(true);
    const geloest = await starte('--apply', '--detach-old');
    expect(geloest.stdout).toContain('1 alte Stufen vom Beruf gelöst');
    expect(await amBeruf('old1')).toBe(false);
    expect(await amBeruf(g1.id)).toBe(true);

    const zurueck = await starte('--revert');
    expect(await amBeruf('old1')).toBe(true);
    expect(zurueck.stdout).toContain('1 Gebäude zurückgehängt');
    expect(await stufenVon('p_mill')).toEqual([['old1', { level: 1 }], ['old2', { level: 2 }]]);
  });
});
