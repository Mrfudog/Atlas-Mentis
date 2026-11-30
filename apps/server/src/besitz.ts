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
  buildingRows,
  businessOf,
  inventoriesOf,
  partiesOf,
  stockOf,
  withStock,
  entityName,
  primaryInterface,
  tavernInputs,
  typeChain,
  type BuildingRow,
  type Entity,
  type StockEntry,
  type TavernAccount,
} from '@nw/model';
import type { User } from './auth.js';
import type { Repository } from './repo.js';
import { kontoKampagne } from './kampagne.js';

const PLACE = 'Place';
const MAP = 'Map';

interface Stand {
  alle: Entity[];
  map: Map<string, Entity>;
}

type Sieb = (request: FastifyRequest, entities: Entity[], bestand?: Map<string, Entity>) => Promise<Entity[]>;

export interface BesitzDeps {
  repo: Repository;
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
  for (const e of stand.alle) {
    for (const r of e.relations ?? []) {
      if (r.type === 'mapOf' && r.to === id && typeChain(registry, primaryInterface(e)).includes(MAP)) karten.push(e);
      if (r.type === CONTROLS_RELATION && gebaeudeIds.has(r.to)) haelt.set(r.to, [...(haelt.get(r.to) ?? []), e]);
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
  const kandidaten = [ort, ...gebaeude, ...karten, ...[...ziele].map((z) => stand.map.get(z)).filter((x): x is Entity => !!x)];
  /* Ein Sieb für alles (P1). */
  const sichtbar = new Map((await deps.sieve(request, kandidaten, stand.map)).map((x) => [x.id, x]));
  const gesehen = sichtbar.get(id);
  if (!gesehen) return null;
  const get = (x: string) => sichtbar.get(x);
  const sichtbareGebaeude = gebaeude.map((g) => sichtbar.get(g.id)).filter((x): x is Entity => !!x);
  const halter = new Map([...haelt].map(([g, fs]) => [g, fs.map((f) => sichtbar.get(f.id)).filter((x): x is Entity => !!x)]));
  const { rows, alley } = buildingRows(gesehen, sichtbareGebaeude, get, entityName, halter);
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

export function registerBesitz(app: FastifyInstance, deps: BesitzDeps): void {
  app.get<{ Params: { id: string } }>('/api/places/:id/holdings', async (request, reply) => {
    const user = await deps.viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Sign in first.' });
    const u = await besitzuebersicht(deps, request, request.params.id);
    if (!u) return reply.code(404).send({ error: 'There is no such place — or not one you may see. Open a street, district or settlement you can see.' });
    return reply.send(u);
  });
}
