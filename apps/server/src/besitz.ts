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
 * weniger darin. Die Übersicht schreibt nichts — Ausbauen geht über die
 * Routen aus `ausbau.ts` (T-479); Werte und Personal der Taverne ändert
 * die Leitung über `PUT /api/taverns/:id/values` und
 * `PUT|DELETE /api/taverns/:id/staff/:creature` (REQ-410).
 */

import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  TAVERN_CARD,
  BUILD_OPTION_RELATION,
  CONTROLS_RELATION,
  NEEDS_RELATION,
  OWNED_BY_RELATION,
  REQUIRES_RELATION,
  SHOPKEEPER_RELATION,
  STAGE_RELATION,
  WORKS_AT_RELATION,
  bookCoins,
  buildingRows,
  economyRulesOf,
  ledgerOf,
  type Ledger,
  parseInline,
  staffOf,
  tavernCondition,
  tavernConditionIds,
  type DowntimeEntry,
  type TavernCondition,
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
  tavernInputs,
  typeChain,
  type BuildingRow,
  type Entity,
  type StockEntry,
  type RollEntry,
  type TavernAccount,
  type TavernWeek,
  type validateEntity,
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

type Schreiben = (entity: Entity) => Promise<{ stored: Entity } | { issues: ReturnType<typeof validateEntity> }>;

export interface BesitzDeps {
  repo: Repository;
  /** Für Wochenwurf und Downtime: geschrieben wird durch `validateEntity` (D112). */
  schreibeGeprueft?: Schreiben;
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
  /** Das Geldniveau der laufenden Kampagne (REQ-417): woraus die Preise gerechnet sind. */
  economy: { weeklyIncome: number | null; factor: number };
  /**
   * Das Hauptbuch (REQ-417): Siedlungswerte, Gold je Woche und die
   * Rechnung je Ausbau — nur für die Leitung der laufenden Kampagne.
   */
  ledger?: Ledger;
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
export async function besitzuebersicht(deps: Omit<BesitzDeps, 'viewerOf'>, request: FastifyRequest, id: string, vorgabe?: Stand, user?: User | null): Promise<Besitzuebersicht | null> {
  const stand = vorgabe ?? (await deps.roh());
  const ort = stand.map.get(id);
  const registry = await deps.repo.getRegistry();
  if (!ort || !istOrt(registry, ort)) return null;
  const gebaeude = gebaeudeUnter(stand, id, registry);
  const gebaeudeIds = new Set(gebaeude.map((g) => g.id));
  const karten: Entity[] = [];
  const haelt = new Map<string, Entity[]>();
  /* Wer in den Gebäuden arbeitet (`worksAt`, Play › Alley) — im selben Durchlauf. */
  const leute = new Set<Entity>();
  /* Wer in welcher Gruppe ist (`memberOfParty`) — für die Downtime der Figuren (D112). */
  const mitglieder = new Map<string, Entity[]>();
  for (const e of stand.alle) {
    for (const r of e.relations ?? []) {
      if (r.type === 'memberOfParty') mitglieder.set(r.to, [...(mitglieder.get(r.to) ?? []), e]);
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
  /* Die Zustände dieser Woche an den Tavernen und die Figuren der Gruppe (D112). */
  for (const g of gebaeude) for (const c of tavernConditionIds(g)) ziele.add(c);
  const figuren = gruppe ? (mitglieder.get(gruppe.id) ?? []).filter((m) => typeChain(registry, primaryInterface(m)).includes('PlayerCharacter')) : [];
  const kandidaten = [ort, ...gebaeude, ...karten, ...leute, ...figuren, ...[...ziele].map((z) => stand.map.get(z)).filter((x): x is Entity => !!x)];
  /* Ein Sieb für alles (P1). */
  const sichtbar = new Map((await deps.sieve(request, kandidaten, stand.map)).map((x) => [x.id, x]));
  const gesehen = sichtbar.get(id);
  if (!gesehen) return null;
  const get = (x: string) => sichtbar.get(x);
  const sichtbareGebaeude = gebaeude.map((g) => sichtbar.get(g.id)).filter((x): x is Entity => !!x);
  const halter = new Map([...haelt].map(([g, fs]) => [g, fs.map((f) => sichtbar.get(f.id)).filter((x): x is Entity => !!x)]));
  const sichtbareLeute = [...leute].map((l) => sichtbar.get(l.id)).filter((x): x is Entity => !!x);
  const personal = new Map(sichtbareGebaeude.map((g) => [g.id, staffOf(g.id, sichtbareLeute, entityName)]));
  const downtime: DowntimeEntry[] = figuren
    .map((f) => sichtbar.get(f.id))
    .filter((x): x is Entity => !!x)
    .map((f) => {
      const k = (f.components?.['PlayerCharacter'] ?? {}) as { downtime?: unknown; downtimeNote?: unknown };
      return {
        id: f.id,
        name: entityName(f),
        ...(typeof k.downtime === 'string' && k.downtime ? { activity: k.downtime } : {}),
        ...(typeof k.downtimeNote === 'string' && k.downtimeNote.trim() ? { note: k.downtimeNote.trim() } : {}),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  const extras = new Map(
    sichtbareGebaeude
      .filter((g) => tavernInputs(g))
      .map((g) => [
        g.id,
        {
          conditions: tavernConditionIds(g).map((c) => sichtbar.get(c)).filter((x): x is Entity => !!x).map((c) => tavernCondition(c, entityName)),
          downtime,
        },
      ]),
  );
  /* Das Geldniveau steht an der laufenden Kampagne (REQ-417); gerechnet wird beim Lesen (D8). */
  const kampagne = kontoKampagne(stand.map, registry.settings ?? null);
  const geld = economyRulesOf(kampagne);
  const { rows, alley } = buildingRows(gesehen, sichtbareGebaeude, get, entityName, halter, personal, extras, geld);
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
    economy: geld,
    /* Das Hauptbuch liest nur die Leitung: es ist die Rechnung hinter den Preisen, nicht das Spielbrett. */
    ...(user && leitetTisch(user, kampagne?.id ?? null) ? { ledger: ledgerOf(rows, geld) } : {}),
  };
}

/**
 * `refs.tavern` an einer Taverne (REQ-400): der Abend, mit der Gasse der
 * Strasse, in der sie liegt (die Gebäude ihres `partOf`-Orts). Leer, wo
 * der Artikel keine Taverne ist.
 */
export async function tavernBezug(
  deps: Omit<BesitzDeps, 'viewerOf'>,
  request: FastifyRequest,
  e: Entity,
  map: Map<string, Entity>,
  /** Ein Stand, der schon weiter ist als der zwischengespeicherte (nach dem Schreiben im Wochenwurf). */
  vorgabe?: Stand,
): Promise<{ tavern?: TavernAccount }> {
  if (!tavernInputs(e)) return {};
  const strasse = (e.relations ?? []).find((r) => r.type === 'partOf' && map.has(r.to))?.to;
  if (!strasse) {
    const { rows } = buildingRows(e, [e], () => undefined, entityName);
    return rows[0]?.tavern ? { tavern: rows[0].tavern } : {};
  }
  const u = await besitzuebersicht(deps, request, strasse, vorgabe);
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
  /** Die Zustände der Taverne, die diese Woche gelten (D112). */
  conditions: TavernCondition[];
  /** Wohin die Bilanz ging (REQ-408): ins Inventar der Gruppe, als Münzen nicht verstaut. */
  booked?: { inventory: { id: string; name: string }; copper: number; shortfall: number };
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
  deps: Omit<BesitzDeps, 'viewerOf'> & { feed: ChangeFeed; schreibeGeprueft: Schreiben },
  request: FastifyRequest,
  user: User,
  id: string,
  body: { hidden?: unknown },
): Promise<{ code: number; error?: string; week?: Tavernenwoche }> {
  const stand = await deps.roh();
  const registry = await deps.repo.getRegistry();
  const kampagne = kontoKampagne(stand.map, registry.settings ?? null);
  const kid = kampagne?.id ?? null;
  /* Antwort der Leitung (02.12.2026, R5): die Woche würfelt die Leitung. */
  if (!leitetTisch(user, kid)) return { code: 403, error: 'Only the GM rolls the tavern week. The GM rolls it at the end of the week; you see the result here and in the week log.' };
  const roh = stand.map.get(id);
  if (!roh || !tavernInputs(roh)) return { code: 404, error: 'There is no such tavern — or not one you may see. Open a tavern of your campaign.' };
  /* Das Ereignis (R1: nur der W20): die erste Tabelle der Taverne, die die Leitung sieht. */
  const tabellen = (roh.relations ?? []).filter((r) => r.type === 'tableFor').map((r) => stand.map.get(r.to)).filter((x): x is Entity => !!x);
  const sichtbar = tabellen.length ? await deps.sieve(request, tabellen, stand.map) : [];
  const tabelle = sichtbar.map((t) => ({ t, rt: rollTableOf(t) })).find((x) => x.rt);
  let event: Tavernenwoche['event'];
  let neuerStand = stand;
  const wurf = tabelle ? rollDice(tabelle.rt!.die, zufall) : null;
  if (tabelle && wurf) {
    const zeile = rowForRoll(tabelle.rt!, wurf.total);
    const z = tabelle.rt!.rows[zeile];
    const text = z ? (z.cells.length > 1 ? z.cells.slice(tabelle.rt!.counted ? 0 : 1).filter(Boolean).join(': ') : z.cells[0] ?? '') : '';
    /* R3: das Ereignis wird zum Zustand der Taverne für diese Woche — die
       Zustände, auf die die Zeile verweist ([[condition-0012|Fest]]),
       ersetzen die der letzten Woche. Eine Zeile ohne Zustand leert sie. */
    const zustaende = zustaendeDerZeile(z?.cells ?? [], stand, registry);
    const t = roh.components?.[TAVERN_CARD] as Record<string, unknown> | undefined;
    const w = await deps.schreibeGeprueft({ ...roh, components: { ...roh.components, [TAVERN_CARD]: { ...(t ?? {}), conditions: zustaende } } });
    if ('issues' in w) return { code: 422, error: `The week's conditions could not be set on the tavern: ${w.issues.map((i) => i.message ?? i.code).join('; ')}. Check that the event row links conditions.` };
    /* Der Bestand ist je Anfrage zwischengespeichert: mit dem geschriebenen
       Artikel weiterrechnen, nicht neu lesen. */
    const map = new Map(stand.map).set(id, w.stored);
    neuerStand = { alle: stand.alle.map((e) => (e.id === id ? w.stored : e)), map };
    event = { table: { id: tabelle.t.id, name: entityName(tabelle.t) }, die: wurf.expr, total: wurf.total, row: zeile, text };
  }
  const taverne = neuerStand.map.get(id) ?? roh;
  const { tavern } = await tavernBezug(deps, request, taverne, neuerStand.map, neuerStand);
  if (!tavern?.balance) return { code: 404, error: 'There is no such tavern — or not one you may see. Open a tavern of your campaign.' };
  const w = tavern.balance;
  /* REQ-408: die Bilanz fällt ins Inventar der Gruppe, als Münzen nicht
     verstaut (`Inventory.unstowedCopper`); ein Verlust nimmt erst von dort,
     dann aus dem Beutel. Die Gruppe ist die, der die Taverne gehört, sonst
     die der laufenden Kampagne. */
  let booked: Tavernenwoche['booked'];
  const gruppe = gruppeFuer([taverne], neuerStand, registry);
  const truheId = gruppe ? (gruppe.relations ?? []).find((r) => r.type === 'carries')?.to : undefined;
  const truhe = truheId ? await deps.repo.getEntity(truheId) : null;
  const kupfer = Math.round(w.balance * 100);
  if (truhe && kupfer) {
    const b = bookCoins(truhe, kupfer);
    const g = await deps.schreibeGeprueft(b.inventory);
    if ('issues' in g) return { code: 422, error: `The balance could not be booked into ${entityName(truhe)}: ${g.issues.map((i) => i.message ?? i.code).join('; ')}. Check the party inventory.` };
    booked = { inventory: { id: truhe.id, name: entityName(truhe) }, copper: kupfer, shortfall: b.shortfall };
  }
  const note = [
    `Balance ${gold(w.balance)}`,
    `${w.evenings} evenings, income ${gold(w.income)}${w.incomePct !== undefined ? ` (${w.incomePct} %)` : ''}, supplies ${gold(-w.supplies)}, wages ${gold(-w.wages)}, licences ${gold(-w.license)}`,
    ...(event ? [`Event ${event.total}: ${event.text || '—'}`] : []),
    ...(tavern.conditions?.length ? [`This week: ${tavern.conditions.map((c) => c.name).join(', ')}`] : []),
    booked
      ? `Booked to ${booked.inventory.name} (not stowed)${booked.shortfall ? `, ${booked.shortfall / 100} gp short` : ''}`
      : kupfer
        ? 'Not booked: the party has no inventory'
        : '',
  ].filter(Boolean).join(' · ');
  const sitzung = tischSitzung(neuerStand.alle);
  const entry = await wurfEintragen(deps, taverne, {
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
  return {
    code: 200,
    week: { tavern: { id: taverne.id, name: entityName(taverne) }, week: w, ...(event ? { event } : {}), conditions: tavern.conditions ?? [], ...(booked ? { booked } : {}), entry },
  };
}

/**
 * Die Zustände, auf die eine Tabellenzeile verweist (D112): jeder
 * `[[Verweis]]` in ihren Zellen, der eine Nummer (`Identity.id`) oder Id
 * eines `Condition`-Artikels nennt. Ein Durchlauf nur für diesen Wurf.
 */
function zustaendeDerZeile(cells: readonly string[], stand: Stand, registry: Awaited<ReturnType<Repository['getRegistry']>>): string[] {
  const ziele = new Set<string>();
  for (const c of cells) for (const seg of parseInline(c)) if (seg.kind === 'link') ziele.add(seg.target);
  if (!ziele.size) return [];
  const raus: string[] = [];
  for (const e of stand.alle) {
    const nummer = String((e.components?.['Identity'] as { id?: unknown } | undefined)?.id ?? '');
    if (!ziele.has(e.id) && !(nummer && ziele.has(nummer))) continue;
    if (typeChain(registry, primaryInterface(e)).includes('Condition') && !raus.includes(e.id)) raus.push(e.id);
  }
  return raus;
}

/**
 * **Downtime setzen** (D112): was eine Figur diese Woche tut. Die eigene
 * Figur setzt ihre Spielerin, jede Figur die Leitung; geschrieben wird
 * durch `validateEntity` (`schreibeGeprueft`).
 */
export async function downtimeSetzen(
  deps: Omit<BesitzDeps, 'viewerOf'> & { schreibeGeprueft: Schreiben },
  request: FastifyRequest,
  user: User,
  id: string,
  body: { activity?: unknown; note?: unknown },
): Promise<{ code: number; error?: string; entity?: Entity }> {
  const stand = await deps.roh();
  const registry = await deps.repo.getRegistry();
  const roh = stand.map.get(id);
  const [gesehen] = roh ? await deps.sieve(request, [roh], stand.map) : [];
  if (!roh || !gesehen || !typeChain(registry, primaryInterface(roh)).includes('PlayerCharacter'))
    return { code: 404, error: 'There is no such character — or not one you may see. Choose a player character of your party.' };
  const kampagne = kontoKampagne(stand.map, registry.settings ?? null);
  const eigen = (user.actorIds ?? []).includes(id);
  if (!eigen && !leitetTisch(user, kampagne?.id ?? null)) return { code: 403, error: 'You set the downtime of your own character only. Ask its player or the GM.' };
  const activity = typeof body.activity === 'string' ? body.activity.trim() : '';
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 300) : '';
  const k = { ...((roh.components?.['PlayerCharacter'] as Record<string, unknown> | undefined) ?? {}) };
  if (activity) k['downtime'] = activity;
  else delete k['downtime'];
  if (note) k['downtimeNote'] = note;
  else delete k['downtimeNote'];
  const w = await deps.schreibeGeprueft({ ...roh, components: { ...roh.components, PlayerCharacter: k } });
  if ('issues' in w) return { code: 422, error: `This downtime is not one the character can take: ${w.issues.map((i) => i.message ?? i.code).join('; ')}. Choose one from the list.` };
  return { code: 200, entity: w.stored };
}

/** Die Werte einer Taverne, die die Leitung in Play › Alley ändert (REQ-410). */
export const TAVERN_VALUES = ['cook', 'kitchen', 'drinks', 'appeal', 'reputation', 'contentment', 'alley', 'seats', 'evenings', 'supplies', 'wage', 'license'] as const;

/**
 * **Werte der Taverne im Spiel ändern** (REQ-410):
 * die Leitung setzt Koch, Küche, Getränke … direkt in Play › Alley, ohne
 * die Artikelseite. Eine Zahl setzt, `null` leert (dann gilt die
 * Vorgabe); was nicht genannt ist, bleibt. Geschrieben wird durch
 * `validateEntity` — Spannen (Koch 0–5 …) prüft das Register, nicht diese
 * Route.
 */
export async function tavernenwerteSetzen(
  deps: Omit<BesitzDeps, 'viewerOf'> & { schreibeGeprueft: Schreiben },
  user: User,
  id: string,
  body: Record<string, unknown>,
): Promise<{ code: number; error?: string; entity?: Entity }> {
  const stand = await deps.roh();
  const registry = await deps.repo.getRegistry();
  const kampagne = kontoKampagne(stand.map, registry.settings ?? null);
  if (!leitetTisch(user, kampagne?.id ?? null)) return { code: 403, error: 'Only the GM changes the tavern’s values. Ask the GM, or suggest the change at the table.' };
  const roh = stand.map.get(id);
  if (!roh || !tavernInputs(roh)) return { code: 404, error: 'There is no such tavern. Open a tavern of your campaign in Play › Alley.' };
  const karte = { ...((roh.components?.[TAVERN_CARD] as Record<string, unknown> | undefined) ?? {}) };
  for (const k of TAVERN_VALUES) {
    if (!(k in body)) continue;
    const v = body[k];
    if (v === null || v === '') delete karte[k];
    else if (typeof v === 'number' && Number.isFinite(v)) karte[k] = v;
    else return { code: 400, error: `${k} must be a number. Type a number, or clear the field to use the default.` };
  }
  const w = await deps.schreibeGeprueft({ ...roh, components: { ...roh.components, [TAVERN_CARD]: karte } });
  if ('issues' in w) return { code: 422, error: `The tavern was not changed: ${w.issues.map((i) => i.message ?? i.code).join('; ')}. Keep each value within its range.` };
  return { code: 200, entity: w.stored };
}

/**
 * **Personal zuweisen und entfernen** (REQ-410): die
 * Kante `worksAt` steht an der Kreatur (vorwärts gespeichert), Rolle und
 * Stufe an der Kante. Zuweisen legt sie an oder ändert Rolle und Stufe;
 * entfernen nimmt jede `worksAt` dieser Kreatur zu dieser Taverne weg. Nur
 * die Leitung, und nur eine Kreatur, die sie sieht. Eine neue Kreatur legt
 * die Oberfläche über `POST /api/entities` mit der Kante an — dieselbe
 * Nummer, Ebene und Prüfung wie jedes Anlegen.
 */
export async function personalSetzen(
  deps: Omit<BesitzDeps, 'viewerOf'> & { schreibeGeprueft: Schreiben },
  request: FastifyRequest,
  user: User,
  tavernId: string,
  creatureId: string,
  body: { role?: unknown; level?: unknown } | null,
): Promise<{ code: number; error?: string; entity?: Entity }> {
  const stand = await deps.roh();
  const registry = await deps.repo.getRegistry();
  const kampagne = kontoKampagne(stand.map, registry.settings ?? null);
  if (!leitetTisch(user, kampagne?.id ?? null)) return { code: 403, error: 'Only the GM hires and dismisses staff. Ask the GM.' };
  const taverne = stand.map.get(tavernId);
  if (!taverne || !tavernInputs(taverne)) return { code: 404, error: 'There is no such tavern. Open a tavern of your campaign in Play › Alley.' };
  const roh = stand.map.get(creatureId);
  const [gesehen] = roh ? await deps.sieve(request, [roh], stand.map) : [];
  if (!roh || !gesehen || !typeChain(registry, primaryInterface(roh)).includes('Creature'))
    return { code: 404, error: 'There is no such creature. Choose a non-player character from the list, or create a new one.' };
  const andere = (roh.relations ?? []).filter((r) => !(r.type === WORKS_AT_RELATION && r.to === tavernId));
  let relations = andere;
  if (body) {
    const role = typeof body.role === 'string' ? body.role.trim().slice(0, 60) : '';
    const level = body.level === undefined || body.level === null || body.level === '' ? undefined : Number(body.level);
    /* Die Kante trägt `level` 0–5 (registry `worksAt`); Eigenschaften einer Kante prüft `validateEntity` nicht, also hier. */
    if (level !== undefined && !Number.isFinite(level)) return { code: 400, error: 'The level must be a number from 0 to 5.' };
    if (level !== undefined && (level < 0 || level > 5)) return { code: 422, error: 'The level must be between 0 and 5. Choose a level from 0 (helper) to 5 (master).' };
    const alt = (roh.relations ?? []).find((r) => r.type === WORKS_AT_RELATION && r.to === tavernId);
    const props: Record<string, unknown> = { ...(alt?.props ?? {}) };
    if (role) props['role'] = role;
    else delete props['role'];
    if (level !== undefined) props['level'] = level;
    relations = [...andere, { id: alt?.id ?? `${roh.id}~${WORKS_AT_RELATION}-${Date.now().toString(36)}`, type: WORKS_AT_RELATION, to: tavernId, props }];
  } else if (andere.length === (roh.relations ?? []).length) {
    return { code: 404, error: `${entityName(roh)} does not work at ${entityName(taverne)}. Nothing to remove.` };
  }
  const w = await deps.schreibeGeprueft({ ...roh, relations });
  if ('issues' in w) return { code: 422, error: `The staff could not be changed: ${w.issues.map((i) => i.message ?? i.code).join('; ')}. Keep the level between 0 and 5.` };
  return { code: 200, entity: w.stored };
}

export function registerBesitz(app: FastifyInstance, deps: BesitzDeps): void {
  app.post<{ Params: { id: string }; Body: { hidden?: unknown } | null }>('/api/taverns/:id/week', async (request, reply) => {
    const user = await deps.viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Sign in first.' });
    if (!deps.feed || !deps.schreibeGeprueft) return reply.code(503).send({ error: 'Rolling is not available here.' });
    const r = await tavernenwoche({ ...deps, feed: deps.feed, schreibeGeprueft: deps.schreibeGeprueft }, request, user, request.params.id, request.body ?? {});
    if (r.error) return reply.code(r.code).send({ error: r.error });
    return reply.send(r.week);
  });

  app.put<{ Params: { id: string }; Body: { activity?: unknown; note?: unknown } | null }>('/api/characters/:id/downtime', async (request, reply) => {
    const user = await deps.viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Sign in first.' });
    if (!deps.schreibeGeprueft) return reply.code(503).send({ error: 'Downtime cannot be set here.' });
    const r = await downtimeSetzen({ ...deps, schreibeGeprueft: deps.schreibeGeprueft }, request, user, request.params.id, request.body ?? {});
    if (r.error) return reply.code(r.code).send({ error: r.error });
    return reply.send({ id: r.entity!.id, downtime: (r.entity!.components?.['PlayerCharacter'] as { downtime?: string } | undefined)?.downtime ?? null });
  });

  app.put<{ Params: { id: string }; Body: Record<string, unknown> | null }>('/api/taverns/:id/values', async (request, reply) => {
    const user = await deps.viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Sign in first.' });
    if (!deps.schreibeGeprueft) return reply.code(503).send({ error: 'The tavern cannot be changed here.' });
    const r = await tavernenwerteSetzen({ ...deps, schreibeGeprueft: deps.schreibeGeprueft }, user, request.params.id, request.body ?? {});
    if (r.error) return reply.code(r.code).send({ error: r.error });
    return reply.send({ id: r.entity!.id, values: r.entity!.components?.[TAVERN_CARD] ?? {} });
  });

  app.put<{ Params: { id: string; creature: string }; Body: { role?: unknown; level?: unknown } | null }>('/api/taverns/:id/staff/:creature', async (request, reply) => {
    const user = await deps.viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Sign in first.' });
    if (!deps.schreibeGeprueft) return reply.code(503).send({ error: 'Staff cannot be changed here.' });
    const r = await personalSetzen({ ...deps, schreibeGeprueft: deps.schreibeGeprueft }, request, user, request.params.id, request.params.creature, request.body ?? {});
    if (r.error) return reply.code(r.code).send({ error: r.error });
    return reply.send({ ok: true });
  });

  app.delete<{ Params: { id: string; creature: string } }>('/api/taverns/:id/staff/:creature', async (request, reply) => {
    const user = await deps.viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Sign in first.' });
    if (!deps.schreibeGeprueft) return reply.code(503).send({ error: 'Staff cannot be changed here.' });
    const r = await personalSetzen({ ...deps, schreibeGeprueft: deps.schreibeGeprueft }, request, user, request.params.id, request.params.creature, null);
    if (r.error) return reply.code(r.code).send({ error: r.error });
    return reply.send({ ok: true });
  });

  app.get<{ Params: { id: string } }>('/api/places/:id/holdings', async (request, reply) => {
    const user = await deps.viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Sign in first.' });
    const u = await besitzuebersicht(deps, request, request.params.id, undefined, user);
    if (!u) return reply.code(404).send({ error: 'There is no such place — or not one you may see. Open a street, district or settlement you can see.' });
    return reply.send(u);
  });
}
