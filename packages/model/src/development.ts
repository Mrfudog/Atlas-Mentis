/**
 * **Ausbau eines Gebäudes** (T-479, REQ-397; Grundlage T-470/REQ-467).
 *
 * Ein Gebäude ist ein Ort (`Place`). Es steht auf einer Stufe
 * (`Place.stage`) und wird, wenn es ein Bauplatz war, als etwas betrieben
 * (`Place.business`, eine Regel wie „Smithy"). Was eine Stufe bringt, ist
 * eine Regel (`Rule.kind: upgrade`, ihr Text ist der Bonus), angehängt mit
 * `hasStage` — Nummer, Kosten und Ertrag stehen an der Kante wie die Stufe
 * an `grants`. Die Stufen des Orts gehen vor; hat er keine, gelten die der
 * Regel, als die er betrieben wird. Ein leerer Bauplatz nennt seine
 * Optionen mit `buildOption`.
 *
 * Hier wird nur **gerechnet**, nie gespeichert (D8): was gilt, was als
 * Nächstes kommt, ob eine Wahl oder ein Ausbau geht. Wer darf (Leitung
 * bestätigt, Spielende schlagen vor), prüft der Server.
 */

import type { Entity } from './types.js';
import { hasStageBase, stageBaseOf, type StageBase, type StageEconomy } from './economy.js';

export const PLACE_CARD = 'Place';
export const STAGE_RELATION = 'hasStage';
export const BUILD_OPTION_RELATION = 'buildOption';
/** Wie weit ein Gebäude ausgebaut werden kann — dieselbe Grenze wie das Feld. */
export const MAX_STAGE = 10;
/** Die Karte einer Ausbaustufe als eigener Artikel (REQ-400, D104). */
export const BUILDING_STAGE_CARD = 'BuildingStage';
/** Was eine Stufe braucht — dieselbe Kante wie am Rezept. */
export const NEEDS_RELATION = 'needs';
export const REQUIRES_RELATION = 'requires';

export interface BuildingStage {
  /** Die Nummer der Stufe, 1 … 10. */
  level: number;
  /** Die Regel, die diese Stufe ist. */
  rule: string;
  name: string;
  /** Der Bonus: der Text der Regel (`Description.description`). */
  bonus?: string;
  /** Was der Ausbau auf diese Stufe kostet, als Text. */
  cost?: string;
  /** Was das Gebäude auf dieser Stufe einbringt (das Gasthaus), als Text. */
  yield?: string;
  /** Der Grundpreis der Stufe (`BuildingStage.gold`, REQ-400) — am Bezugsniveau (REQ-417). */
  gold?: number;
  /** Die Grundwerte der Stufe: Preis, Bau, Siedlungswerte (REQ-417). */
  base?: StageBase;
  /** Was daraus mit dem Geldniveau der Kampagne wird — gesetzt von `buildingRows`, nie gespeichert. */
  economy?: StageEconomy;
  /** Was vorher gelten muss, als Satz (`BuildingStage.requirements`). */
  requirements?: string;
  /** Die Materialien (`needs` an der Stufe, Menge an der Kante). */
  resources: StageResource[];
  /** Die Stufen, die vorher erreicht sein müssen (`requires`). */
  requires: StageRequirement[];
}

/** Ein Material, das eine Ausbaustufe braucht (REQ-400). */
export interface StageResource {
  id: string;
  name: string;
  qty: number;
  /** Wie viel davon die Gruppe hat (`withStock`, Nachtrag REQ-400). */
  have?: number;
  /** Das Inventar, in dem es liegt — der Absprung. */
  in?: string;
}

/** Eine Stufe, die vorher erreicht sein muss (REQ-400); ob sie es ist, sagt `requirementsMet`. */
export interface StageRequirement {
  id: string;
  name: string;
  note?: string;
  /** Gesetzt von `requirementsMet`: in der Strasse erreicht. */
  met?: boolean;
}

export interface BuildOption {
  rule: string;
  name: string;
  bonus?: string;
  cost?: string;
}

export interface DevelopmentInfo {
  /** Die Stufe, auf der das Gebäude steht; 0 ist ein Bauplatz oder ein Gebäude ohne Betrieb. */
  stage: number;
  /** Als was es betrieben wird, wenn das ein Bauplatz war. */
  business?: { id: string; name: string };
  /** Alle Stufen, aufsteigend — die des Orts, sonst die seines Betriebs. */
  stages: BuildingStage[];
  /** Was die erreichte Stufe bringt (die höchste Stufe ≤ `stage`). */
  current?: BuildingStage;
  /** Der nächste Ausbau, mit Kosten — fehlt, wenn keine Stufe mehr folgt. */
  next?: BuildingStage;
  /** Was auf diesem Bauplatz entstehen kann — nur solange er leer ist. */
  options: BuildOption[];
  /** Ein leerer Bauplatz mit Optionen: hier wird gewählt. */
  open: boolean;
}

export type DevelopmentRefusal = 'notALot' | 'notAnOption' | 'noNextStage' | 'notRun';

/** Die Karte des Orts (`components.Place`), wie sie dasteht. */
function placeCard(e: Entity): { stage?: unknown; business?: unknown } {
  return (e.components?.[PLACE_CARD] as { stage?: unknown; business?: unknown } | undefined) ?? {};
}

/** Die Stufe, auf der ein Gebäude steht; ohne Angabe 0. */
export function stageOf(e: Entity): number {
  const s = placeCard(e).stage;
  return typeof s === 'number' && Number.isFinite(s) ? Math.max(0, Math.min(MAX_STAGE, Math.floor(s))) : 0;
}

/** Als was ein Gebäude betrieben wird (die Id einer Regel), sonst `undefined`. */
export function businessOf(e: Entity): string | undefined {
  const b = placeCard(e).business;
  return typeof b === 'string' && b ? b : undefined;
}

function textOf(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

function descriptionOf(e: Entity | undefined): string | undefined {
  return textOf((e?.components?.['Description'] as { description?: unknown } | undefined)?.description);
}

/**
 * Die Materialien einer Ausbaustufe (`needs`, REQ-400), in der Reihenfolge
 * der Kanten; dasselbe Material zweimal wird zusammengezählt. Was man nicht
 * sieht, steht nicht da — `get` liefert nur Sichtbares.
 */
export function resourcesOf(stufe: Entity, get: (id: string) => Entity | undefined, name: (e: Entity) => string): StageResource[] {
  const raus = new Map<string, StageResource>();
  for (const r of stufe.relations ?? []) {
    if (r.type !== NEEDS_RELATION) continue;
    const ziel = get(r.to);
    if (!ziel) continue;
    const roh = Number((r.props as { qty?: unknown } | undefined)?.qty ?? 1);
    const qty = Number.isFinite(roh) && roh > 0 ? roh : 1;
    const da = raus.get(ziel.id);
    if (da) da.qty += qty;
    else raus.set(ziel.id, { id: ziel.id, name: name(ziel), qty });
  }
  return [...raus.values()];
}

/** Die Stufen, die vor dieser erreicht sein müssen (`requires`, REQ-400). */
export function requiresOf(stufe: Entity, get: (id: string) => Entity | undefined, name: (e: Entity) => string): StageRequirement[] {
  const raus: StageRequirement[] = [];
  for (const r of stufe.relations ?? []) {
    if (r.type !== REQUIRES_RELATION || raus.some((x) => x.id === r.to)) continue;
    const ziel = get(r.to);
    if (!ziel) continue;
    const note = textOf((r.props as { note?: unknown } | undefined)?.note);
    raus.push({ id: ziel.id, name: name(ziel), ...(note ? { note } : {}) });
  }
  return raus;
}

/**
 * Die Stufen, die an einem Artikel hängen, aufsteigend. Eine Kante ohne
 * gültige Nummer zählt nicht — eine Stufe „irgendwann" lässt sich nicht
 * ausbauen. Zwei Kanten auf dieselbe Nummer: die erste gilt.
 */
function stagesAt(e: Entity | undefined, get: (id: string) => Entity | undefined, name: (e: Entity) => string): BuildingStage[] {
  const raus = new Map<number, BuildingStage>();
  for (const r of e?.relations ?? []) {
    if (r.type !== STAGE_RELATION) continue;
    const level = Number((r.props as { level?: unknown } | undefined)?.level);
    if (!Number.isInteger(level) || level < 1 || level > MAX_STAGE || raus.has(level)) continue;
    const ziel = get(r.to);
    /* Was man nicht sieht, ist nicht da — auch keine Stufe (das Sieb hat
       entschieden, `get` liefert nur Sichtbares). */
    if (!ziel) continue;
    const p = (r.props ?? {}) as { cost?: unknown; yield?: unknown };
    const karte = (ziel.components?.[BUILDING_STAGE_CARD] ?? {}) as { bonus?: unknown; gold?: unknown; requirements?: unknown };
    const base = stageBaseOf(karte);
    /* Der Bonus: das Feld der Ausbaustufe, sonst ihr Text (T-479). */
    const bonus = textOf(karte.bonus) ?? descriptionOf(ziel);
    const cost = textOf(p.cost);
    const ertrag = textOf(p.yield);
    const gold = typeof karte.gold === 'number' && Number.isFinite(karte.gold) && karte.gold >= 0 ? karte.gold : undefined;
    const requirements = textOf(karte.requirements);
    raus.set(level, {
      level,
      rule: ziel.id,
      name: name(ziel),
      ...(bonus ? { bonus } : {}),
      ...(cost ? { cost } : {}),
      ...(ertrag ? { yield: ertrag } : {}),
      ...(gold !== undefined ? { gold } : {}),
      ...(hasStageBase(base) ? { base } : {}),
      ...(requirements ? { requirements } : {}),
      resources: resourcesOf(ziel, get, name),
      requires: requiresOf(ziel, get, name),
    });
  }
  return [...raus.values()].sort((a, b) => a.level - b.level);
}

/**
 * Was ein Gebäude ist und werden kann. `get` liefert nur, was der
 * Betrachter sieht. `null`, wenn der Ort mit Ausbau nichts zu tun hat:
 * keine Stufe, kein Betrieb, keine Stufen, keine Optionen — dann zeichnet
 * das Element nichts.
 */
export function developmentOf(
  e: Entity,
  get: (id: string) => Entity | undefined,
  name: (e: Entity) => string,
): DevelopmentInfo | null {
  const stage = stageOf(e);
  const bid = businessOf(e);
  const betrieb = bid ? get(bid) : undefined;
  const eigene = stagesAt(e, get, name);
  const stages = eigene.length ? eigene : stagesAt(betrieb, get, name);
  const options: BuildOption[] = [];
  if (!bid) {
    for (const r of e.relations ?? []) {
      if (r.type !== BUILD_OPTION_RELATION || options.some((o) => o.rule === r.to)) continue;
      const ziel = get(r.to);
      if (!ziel) continue;
      const bonus = descriptionOf(ziel);
      const cost = textOf((r.props as { cost?: unknown } | undefined)?.cost);
      options.push({ rule: ziel.id, name: name(ziel), ...(bonus ? { bonus } : {}), ...(cost ? { cost } : {}) });
    }
  }
  const hatStufe = placeCard(e).stage !== undefined;
  if (!hatStufe && !bid && !stages.length && !options.length) return null;
  const current = [...stages].reverse().find((s) => s.level <= stage);
  const next = stages.find((s) => s.level > stage);
  /* Ein Bauplatz ist leer, solange nichts gewählt ist und er auf Stufe 0 steht. */
  const open = !bid && stage === 0 && options.length > 0;
  return {
    stage,
    ...(bid ? { business: { id: bid, name: betrieb ? name(betrieb) : '' } } : {}),
    stages,
    ...(current ? { current } : {}),
    ...(next ? { next } : {}),
    options: open ? options : [],
    open,
  };
}

function mitKarte(e: Entity, patch: Record<string, unknown>): Entity {
  const alt = (e.components?.[PLACE_CARD] as Record<string, unknown> | undefined) ?? {};
  return { ...e, components: { ...(e.components ?? {}), [PLACE_CARD]: { ...alt, ...patch } } };
}

/**
 * **Die Wahl auf einem Bauplatz bestätigen** (T-479): danach wird der Ort
 * als die gewählte Regel betrieben und steht auf Stufe 1. Abgelehnt wird,
 * was kein leerer Bauplatz ist (`notALot`) oder keine seiner Optionen
 * (`notAnOption`).
 */
export function chooseBusiness(e: Entity, option: string): { entity: Entity } | { refusal: DevelopmentRefusal } {
  if (businessOf(e) || stageOf(e) > 0) return { refusal: 'notALot' };
  const ist = (e.relations ?? []).some((r) => r.type === BUILD_OPTION_RELATION && r.to === option);
  if (!ist) return { refusal: 'notAnOption' };
  return { entity: mitKarte(e, { business: option, stage: 1 }) };
}

/**
 * **Ein Gebäude eine Stufe ausbauen** (T-479): auf die nächste Stufe, die
 * es gibt — nicht einfach +1, denn eine Stufe ohne Regel bringt nichts
 * und hätte keine Kosten. Ein Bauplatz ohne Betrieb wird gewählt, nicht
 * ausgebaut (`notRun`).
 */
export function upgradeBuilding(info: DevelopmentInfo, e: Entity): { entity: Entity; to: BuildingStage } | { refusal: DevelopmentRefusal } {
  if (info.open) return { refusal: 'notRun' };
  if (!info.next) return { refusal: 'noNextStage' };
  return { entity: mitKarte(e, { stage: info.next.level }), to: info.next };
}

/** Was ein Marker auf der Strassenkarte als Abzeichen trägt: die Stufe, oder dass hier gewählt wird. */
export function stageBadge(info: DevelopmentInfo | null): string | undefined {
  if (!info) return undefined;
  if (info.open) return 'Lot';
  return info.stage > 0 ? `Stage ${info.stage}` : undefined;
}

/** Warum der Server nein sagt, als Satz, der sagt, was zu tun ist. */
export const DEVELOPMENT_REFUSAL_TEXT: Readonly<Record<DevelopmentRefusal, string>> = {
  notALot: 'This building is already run — develop it to its next stage instead.',
  notAnOption: 'That is not one of the options of this lot. Add it as a build option on the place first.',
  noNextStage: 'There is no further stage. Add a stage (has stage) to the place or to what it is run as.',
  notRun: 'This lot is still empty — confirm what it becomes first.',
};
