/**
 * **Besitzübersicht und Abend der Taverne** (REQ-400, D104).
 *
 * - `GET /api/places/:id/holdings` — die Gebäude eines Orts (Strasse,
 *   Distrikt, Siedlung; über `partOf`), je eine Zeile mit Stufe, Bonus,
 *   Besitzer und dem nächsten Ausbau samt Gold, Ressourcen und
 *   Voraussetzungen; dazu die Karte des Orts (`mapOf`) und die Gasse.
 *   Ein Abruf für die ganze Übersicht (P1), geholt erst, wenn die Ansicht
 *   „Holdings" gezeichnet wird — nicht bei jedem Artikel.
 * - `refs.tavern` an einer Taverne (`tavernBezug`): Ansehen, Verpflegung,
 *   Unterhaltung und Erfolg eines Abends, beim Lesen gerechnet (D8) — die
 *   Gasse aus den Gebäuden derselben Strasse.
 *
 * **Gesiebt wie jede Route:** Gebäude, Stufen, Materialien, Besitzer und
 * Karte gehen in **einem** Sieb durch (`sieve`); was jemand nicht sieht,
 * steht nicht in der Zeile. Spielende bekommen dieselbe Übersicht mit
 * weniger darin. Nichts wird geschrieben — Ausbauen geht über die Routen
 * aus `ausbau.ts` (T-479).
 */

import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  BUILD_OPTION_RELATION,
  CONTROLS_RELATION,
  NEEDS_RELATION,
  OWNED_BY_RELATION,
  REQUIRES_RELATION,
  SHOPKEEPER_RELATION,
  STAGE_RELATION,
  WORKS_AT_RELATION,
  buildingRows,
  staffOf,
  businessOf,
  inventoriesOf,
  partiesOf,
  stockOf,
  withStock,
  entityName,
  primaryInterface,
  rollDice,
  rollTableOf,
  rowForRoll,
  tableRole,
  tavernInputs,
  typeChain,
  type BuildingRow,
  type Entity,
  type StockEntry,
  type RollEntry,
  type TavernAccount,
  type TavernWeek,
} from '@nw/model';
import { getRandomValues } from 'node:crypto';
import type { User } from './auth.js';
import type { ChangeFeed } from './live.js';
import type { Repository } from './repo.js';
import { kontoKampagne } from './kampagne.js';
import { leitetTisch, tischSitzung, wurfEintragen } from './wuerfe.js';

const PLACE = 'Place';
const MAP = 'Map';

interface Stand {
  alle: Entity[];
  map: Map<string, Entity>;
}

type Sieb = (request: FastifyRequest, entities: Entity[], bestand?: Map<string, Entity>) => Promise<Entity[]>;

export interface BesitzDeps {
  repo: Repository;
  /** Für den Wochenwurf: der Eintrag geht an den Tisch (T-116). */
  feed?: ChangeFeed;
  viewerOf: (request: FastifyRequest) => Promise<User | null>;
  roh: () => Promise<Stand>;
  sieve: Sieb;
}

export interface Besitzuebersicht {
  place: { id: string; name: string };
  map?: { id: string; name: string };
  /** Die Gasse: mittlere Stufe der betriebenen Gebäude, `null` ohne. */
  alley: number | null;
  rows: BuildingRow[];
  /**
   * Der Vorrat der Gruppe (Nachtrag REQ-400): ihr Inventar mit Absprung
   * und je Grundartikel die Menge. Fehlt, wenn es keine Gruppe gibt oder
   * der Betrachter ihr Inventar nicht sieht.
   */
  party?: { id: string; name: string; inventory?: string; stock: StockEntry[] };
}

/**
 * **Welche Gruppe zählt**: eine Gruppe, der ein Gebäude der Strasse gehört
 * (die Taverne der Spielenden), sonst die erste Gruppe der laufenden
 * Kampagne des Kontos.
 */
function gruppeFuer(gebaeude: readonly Entity[], stand: Stand, registry: Awaited<ReturnType<Repository['getRegistry']>>): Entity | null {
  for (const g of gebaeude) {
    for (const r of g.relations ?? []) {
      if (r.type !== OWNED_BY_RELATION) continue;
      const z = stand.map.get(r.to);
      if (z && typeChain(registry, primaryInterface(z)).includes('Party')) return z;
    }
  }
  const kampagne = kontoKampagne(stand.map, registry.settings ?? null);
  if (!kampagne) return null;
  return partiesOf(stand.map, kampagne.id).find((p) => (p.relations ?? []).some((r) => r.type === 'carries')) ?? partiesOf(stand.map, kampagne.id)[0] ?? null;
}

/** Ist der Artikel ein Ort (oder eine Art darunter)? */
function istOrt(registry: Awaited<ReturnType<Repository['getRegistry']>>, e: Entity): boolean {
  return typeChain(registry, primaryInterface(e)).includes(PLACE);
}

/** Die Gebäude unter einem Ort: was mit `partOf` an ihm hängt und ein Ort ist. */
function gebaeudeUnter(stand: Stand, ort: string, registry: Awaited<ReturnType<Repository['getRegistry']>>): Entity[] {
  return stand.alle.filter((e) => (e.relations ?? []).some((r) => r.type === 'partOf' && r.to === ort) && istOrt(registry, e));
}

/**
 * Was eine Zeile braucht, ausser dem Gebäude selbst: Stufen, Betrieb und
 * dessen Stufen, Optionen, Materialien und Voraussetzungen der Stufen,
 * Besitzer und wer den Laden führt.
 */
function zieleVon(e: Entity, map: ReadonlyMap<string, Entity>): string[] {
  const ids = new Set<string>();
  const stufen: string[] = [];
  for (const r of e.relations ?? []) {
    if (r.type === STAGE_RELATION) stufen.push(r.to);
    if (r.type === BUILD_OPTION_RELATION || r.type === OWNED_BY_RELATION || r.type === SHOPKEEPER_RELATION) ids.add(r.to);
  }
  const b = businessOf(e);
  if (b) {
    ids.add(b);
    for (const r of map.get(b)?.relations ?? []) if (r.type === STAGE_RELATION) stufen.push(r.to);
  }
  for (const s of stufen) {
    ids.add(s);
    for (const r of map.get(s)?.relations ?? []) if (r.type === NEEDS_RELATION || r.type === REQUIRES_RELATION) ids.add(r.to);
  }
  return [...ids];
}

/**
 * Die Übersicht eines Orts für diesen Betrachter, oder `null`, wenn er den
 * Ort nicht sieht. Ein Durchlauf über den Bestand für die Gebäude, die
 * Karte und wer sie hält — nur für diese Route, nicht je Artikel (P4).
 */
export async function besitzuebersicht(deps: Omit<BesitzDeps, 'viewerOf'>, request: FastifyRequest, id: string): Promise<Besitzuebersicht | null> {
  const stand = await deps.roh();
  const ort = stand.map.get(id);
  const registry = await deps.repo.getRegistry();
  if (!ort || !istOrt(registry, ort)) return null;
  const gebaeude = gebaeudeUnter(stand, id, registry);
  const gebaeudeIds = new Set(gebaeude.map((g) => g.id));
  const karten: Entity[] = [];
  const haelt = new Map<string, Entity[]>();
  /* Wer in den Gebäuden arbeitet (`worksAt`, Play › Alley) — im selben Durchlauf. */
  const leute = new Set<Entity>();
  for (const e of stand.alle) {
    for (const r of e.relations ?? []) {
      if (r.type === 'mapOf' && r.to === id && typeChain(registry, primaryInterface(e)).includes(MAP)) karten.push(e);
      if (r.type === CONTROLS_RELATION && gebaeudeIds.has(r.to)) haelt.set(r.to, [...(haelt.get(r.to) ?? []), e]);
      if (r.type === WORKS_AT_RELATION && gebaeudeIds.has(r.to)) leute.add(e);
    }
  }
  const ziele = new Set<string>();
  for (const g of gebaeude) for (const z of zieleVon(g, stand.map)) ziele.add(z);
  for (const liste of haelt.values()) for (const f of liste) ziele.add(f.id);
  /* Der Vorrat der Gruppe: ihre Inventare und was darin liegt, samt Grundartikel. */
  const gruppe = gruppeFuer(gebaeude, stand, registry);
  const inventare = gruppe ? inventoriesOf(gruppe, stand.map) : [];
  for (const inv of inventare) {
    ziele.add(inv);
    for (const r of stand.map.get(inv)?.relations ?? []) {
      if (r.type !== 'holds') continue;
      ziele.add(r.to);
      /* Die Vorlagenkette hoch (Stück → Grundartikel), für den Namen. */
      let e = stand.map.get(r.to);
      for (let i = 0; e && i < 5; i++) {
        const t = (e.relations ?? []).find((x) => x.type === 'instanceOf')?.to;
        if (!t) break;
        ziele.add(t);
        e = stand.map.get(t);
      }
    }
  }
  if (gruppe) ziele.add(gruppe.id);
  const kandidaten = [ort, ...gebaeude, ...karten, ...leute, ...[...ziele].map((z) => stand.map.get(z)).filter((x): x is Entity => !!x)];
  /* Ein Sieb für alles (P1). */
  const sichtbar = new Map((await deps.sieve(request, kandidaten, stand.map)).map((x) => [x.id, x]));
  const gesehen = sichtbar.get(id);
  if (!gesehen) return null;
  const get = (x: string) => sichtbar.get(x);
  const sichtbareGebaeude = gebaeude.map((g) => sichtbar.get(g.id)).filter((x): x is Entity => !!x);
  const halter = new Map([...haelt].map(([g, fs]) => [g, fs.map((f) => sichtbar.get(f.id)).filter((x): x is Entity => !!x)]));
  const sichtbareLeute = [...leute].map((l) => sichtbar.get(l.id)).filter((x): x is Entity => !!x);
  const personal = new Map(sichtbareGebaeude.map((g) => [g.id, staffOf(g.id, sichtbareLeute, entityName)]));
  const { rows, alley } = buildingRows(gesehen, sichtbareGebaeude, get, entityName, halter, personal);
  const karte = karten.map((k) => sichtbar.get(k.id)).find((x): x is Entity => !!x);
  const sichtbareGruppe = gruppe ? sichtbar.get(gruppe.id) : undefined;
  const sichtbareInventare = inventare.filter((i) => sichtbar.has(i));
  const stock = sichtbareGruppe ? stockOf(sichtbareInventare, stand.map, get, entityName) : [];
  return {
    place: { id, name: entityName(gesehen) },
    ...(karte ? { map: { id: karte.id, name: entityName(karte) } } : {}),
    alley,
    rows: sichtbareGruppe ? withStock(rows, stock) : rows,
    ...(sichtbareGruppe
      ? { party: { id: sichtbareGruppe.id, name: entityName(sichtbareGruppe), ...(sichtbareInventare[0] ? { inventory: sichtbareInventare[0] } : {}), stock } }
      : {}),
  };
}

/**
 * `refs.tavern` an einer Taverne (REQ-400): der Abend, mit der Gasse der
 * Strasse, in der sie liegt (die Gebäude ihres `partOf`-Orts). Leer, wo
 * der Artikel keine Taverne ist.
 */
export async function tavernBezug(deps: Omit<BesitzDeps, 'viewerOf'>, request: FastifyRequest, e: Entity, map: Map<string, Entity>): Promise<{ tavern?: TavernAccount }> {
  if (!tavernInputs(e)) return {};
  const strasse = (e.relations ?? []).find((r) => r.type === 'partOf' && map.has(r.to))?.to;
  if (!strasse) {
    const { rows } = buildingRows(e, [e], () => undefined, entityName);
    return rows[0]?.tavern ? { tavern: rows[0].tavern } : {};
  }
  const u = await besitzuebersicht(deps, request, strasse);
  const zeile = u?.rows.find((r) => r.id === e.id);
  if (zeile?.tavern) return { tavern: zeile.tavern };
  /* Die Strasse ist nicht zu sehen: der Abend ohne Gasse. */
  const { rows } = buildingRows(e, [e], () => undefined, entityName);
  return rows[0]?.tavern ? { tavern: rows[0].tavern } : {};
}

/** Was der Wochenwurf zurückgibt: die Bilanz, das Ereignis und der Eintrag im Würfellog. */
export interface Tavernenwoche {
  tavern: { id: string; name: string };
  week: TavernWeek;
  /** Das Ereignis der Woche, wenn die Taverne eine Tabelle hat (`tableFor`), die der Würfelnde sieht. */
  event?: { table: { id: string; name: string }; die: string; total: number; row: number; text: string };
  entry: RollEntry;
}

function zufall(): number {
  return getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;
}

/** Gold mit Vorzeichen, wie im Log: „+12.5 gp", „−3 gp". */
function gold(n: number): string {
  return `${n < 0 ? '−' : '+'}${Math.abs(Math.round(n * 100) / 100)} gp`;
}

/**
 * **Die Woche der Taverne würfeln** (Play › Alley, REQ-406): rechnet die
 * Bilanz, wie der Würfelnde sie sieht, würfelt das Ereignis auf der
 * Tabelle der Taverne (`tableFor`, die erste sichtbare) und trägt beides
 * als **einen** Wurf ins Log der Taverne ein (`event_log`, T-172) — mit
 * der Bilanz als Zeile (`note`). Geschrieben wird kein Artikel: die Kasse
 * und die Stufen der Angestellten trägt die Leitung nach (Rückfrage R1).
 */
export async function tavernenwoche(
  deps: Omit<BesitzDeps, 'viewerOf'> & { feed: ChangeFeed },
  request: FastifyRequest,
  user: User,
  id: string,
  body: { hidden?: unknown },
): Promise<{ code: number; error?: string; week?: Tavernenwoche }> {
  const stand = await deps.roh();
  const registry = await deps.repo.getRegistry();
  const kampagne = kontoKampagne(stand.map, registry.settings ?? null);
  const kid = kampagne?.id ?? null;
  const rolle = kid ? tableRole({ roles: user.roles ?? {} }, kid) : null;
  const leitet = leitetTisch(user, kid);
  if (!leitet && rolle !== 'player') return { code: 403, error: 'Only who plays or runs this campaign rolls its tavern week. Ask the GM for a role at the table.' };
  const roh = stand.map.get(id);
  if (!roh || !tavernInputs(roh)) return { code: 404, error: 'There is no such tavern — or not one you may see. Open a tavern of your campaign.' };
  const { tavern } = await tavernBezug(deps, request, roh, stand.map);
  if (!tavern?.balance) return { code: 404, error: 'There is no such tavern — or not one you may see. Open a tavern of your campaign.' };
  if (body.hidden === true && !leitet) return { code: 403, error: 'Only the GM rolls hidden. Roll openly, or ask the GM.' };
  /* Das Ereignis: die erste Tabelle der Taverne, die der Würfelnde sieht. */
  const tabellen = (roh.relations ?? []).filter((r) => r.type === 'tableFor').map((r) => stand.map.get(r.to)).filter((x): x is Entity => !!x);
  const sichtbar = tabellen.length ? await deps.sieve(request, tabellen, stand.map) : [];
  const tabelle = sichtbar.map((t) => ({ t, rt: rollTableOf(t) })).find((x) => x.rt);
  const w = tavern.balance;
  let event: Tavernenwoche['event'];
  const wurf = tabelle ? rollDice(tabelle.rt!.die, zufall) : null;
  if (tabelle && wurf) {
    const zeile = rowForRoll(tabelle.rt!, wurf.total);
    const z = tabelle.rt!.rows[zeile];
    const text = z ? (z.cells.length > 1 ? z.cells.slice(tabelle.rt!.counted ? 0 : 1).filter(Boolean).join(': ') : z.cells[0] ?? '') : '';
    event = { table: { id: tabelle.t.id, name: entityName(tabelle.t) }, die: wurf.expr, total: wurf.total, row: zeile, text };
  }
  const note = [
    `Balance ${gold(w.balance)}`,
    `${w.evenings} evenings, income ${gold(w.income)}, supplies ${gold(-w.supplies)}, wages ${gold(-w.wages)}, licences ${gold(-w.license)}`,
    ...(event ? [`Event ${event.total}: ${event.text || '—'}`] : []),
  ].join(' · ');
  const sitzung = tischSitzung(stand.alle);
  const entry = await wurfEintragen(deps, roh, {
    expr: wurf?.expr ?? '',
    total: wurf ? wurf.total : w.balance,
    rolls: wurf?.rolls ?? [],
    modifier: 0,
    label: 'Tavern week',
    note: note.slice(0, 500),
    by: { id: user.id, name: user.name },
    campaign: kid,
    session: sitzung?.id ?? null,
    ...(body.hidden === true ? { hidden: true as const } : {}),
  });
  return { code: 200, week: { tavern: { id: roh.id, name: entityName(roh) }, week: w, ...(event ? { event } : {}), entry } };
}

export function registerBesitz(app: FastifyInstance, deps: BesitzDeps): void {
  app.post<{ Params: { id: string }; Body: { hidden?: unknown } | null }>('/api/taverns/:id/week', async (request, reply) => {
    const user = await deps.viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Sign in first.' });
    if (!deps.feed) return reply.code(503).send({ error: 'Rolling is not available here.' });
    const r = await tavernenwoche({ ...deps, feed: deps.feed }, request, user, request.params.id, request.body ?? {});
    if (r.error) return reply.code(r.code).send({ error: r.error });
    return reply.send(r.week);
  });

  app.get<{ Params: { id: string } }>('/api/places/:id/holdings', async (request, reply) => {
    const user = await deps.viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Sign in first.' });
    const u = await besitzuebersicht(deps, request, request.params.id);
    if (!u) return reply.code(404).send({ error: 'There is no such place — or not one you may see. Open a street, district or settlement you can see.' });
    return reply.send(u);
  });
}
