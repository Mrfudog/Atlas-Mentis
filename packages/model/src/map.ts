/**
 * **Karten** (REQ-130 bis 136, docs/Karten.md) — was Server, Oberfläche und
 * Prototyp gleich rechnen: Blätter, Gitter, Messen, Unterkartenrahmen, der
 * Schritt hinein und hinaus, das Gruppen-Token und was ein Spieler von einer
 * Karte nicht bekommt.
 *
 * **Alles in Anteilen, nie in Bildpunkten** (0–1 je Achse): Marker, Rahmen
 * und Punkte. Ein Bild darf ersetzt, verkleinert oder neu ausgeschnitten
 * werden, ohne dass jede Stelle wandert, und dieselbe Karte trägt auf dem
 * Telefon und am Beamer dieselben Stellen. Nur das Gitter steht in
 * Bildpunkten des Kartenbildes — man misst es am Bild.
 *
 * Kein Framework, kein DOM: die Seite misst, das Modell rechnet.
 */

import type { Pt } from './sight.js';
import type { Entity, EntityId, Registry, Relation, UnitDef } from './types.js';
import { unitByCode } from './units.js';
import { primaryInterface, typeChain } from './entity.js';
import { initiativeOrder, PARTICIPATES, type ParticipantProps } from './initiative.js';
import { floorView, hasFloors, mapFloors, redactFloors, withFloorView } from './floors.js';
import { hasSightWalls, mapWalls, redactWalls, sightPolygon, wallKind, type MapWall, type WallKind } from './walls.js';

export const MAP_TYPE = 'Map';
/** Die Karte, die `MapInfo` trägt — benannt nach der Art, die die Felder erklärt. */
export const MAP_COMPONENT = 'Map';
/** Karte → Artikel, an einem Punkt (REQ-133). */
export const MARKER_RELATION = 'marker';
/** Unterkarte → Karte, mit Rahmen (REQ-131). Gespeichert wird nur vorwärts. */
export const INSIDE_MAP_RELATION = 'insideMap';
/** Karte → Ort oder Geschichte, die sie zeigt. */
export const MAP_OF_RELATION = 'mapOf';

/**
 * Ab diesem Anteil des Sichtfensters — in **beiden** Richtungen — sagt ein
 * Unterkartenrahmen an, dass der nächste Zoomschritt ihn betritt. Erst der
 * Schritt danach betritt ihn: eine Schwelle allein wäre ein Sprung, den
 * niemand kommen sieht (docs/Karten.md, „Hineinzoomen").
 */
export const MAP_NEAR = 0.55;
export const MAP_ZOOM_MIN = 0.25;
export const MAP_ZOOM_MAX = 8;
/** Ein Zoomschritt: mal 1,25 hinein, mal 0,8 hinaus. */
export const MAP_ZOOM_STEP = 1.25;
/** Ein Rahmen ohne Grösse bekommt diese — wie im Prototyp. */
const RAHMEN_VORGABE = 0.12;
/** Eine Kette von Unterkarten ist kurz; ein Kreis hört hier auf. */
const HOECHSTENS = 12;

export type GridShape = 'none' | 'square' | 'hex';
/**
 * `passage`: ein Übergang auf eine andere Ebene oder Karte (T-307, `floors.ts`).
 * `light`: ein Licht ohne Artikel (T-320) — eine Fackel an der Wand, ein
 * Lichtschacht; es zeigt wie ein Übergang auf seine eigene Karte.
 */
export type MarkerKind = 'static' | 'scenery' | 'party' | 'quest' | 'play' | 'passage' | 'light';
export const MARKER_KINDS: readonly MarkerKind[] = ['static', 'scenery', 'party', 'quest', 'play', 'passage', 'light'];

export interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Die natürliche Grösse des Kartenbildes in Bildpunkten. */
export interface Size {
  w: number;
  h: number;
}

function zahl(v: unknown, sonst: number): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.replace(',', '.')) : NaN;
  return Number.isFinite(n) ? n : sonst;
}
const zwischen = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

// ------------------------------------------------------------------ Karte

export interface MapSettings {
  gridShape: GridShape;
  /** Breite eines Feldes in Bildpunkten des Kartenbildes (mindestens 4). */
  gridSize: number;
  gridOffsetX: number;
  gridOffsetY: number;
  /** „1,5 m" — was ein Feld in der Welt ist. */
  scale: string;
  baseHidden: boolean;
  baseGmOnly: boolean;
  /** Farbe der Gitterlinien (`#rrggbb`); leer: das Braun der Vorgabe (T-314). */
  gridColor: string;
  /** Deckkraft der Gitterlinien, 0 bis 1. */
  gridOpacity: number;
  /** Gitter nicht zeichnen — gemessen und eingerastet wird weiter. */
  gridHidden: boolean;
  /** Tokens rasten beim Loslassen am Gitter (T-317). */
  snapTokens: boolean;
}

export function isMap(e: Entity | undefined): boolean {
  return (e?.interfaces ?? [])[0] === MAP_TYPE;
}

/** Die Einstellungen der Karte, mit den Vorgaben des Registers, wo nichts steht. */
export function mapSettings(e: Entity): MapSettings {
  const k = (e.components?.[MAP_COMPONENT] ?? {}) as Record<string, unknown>;
  const form = k['gridShape'];
  return {
    gridShape: form === 'square' || form === 'hex' ? form : 'none',
    gridSize: Math.max(4, zahl(k['gridSize'], 70)),
    gridOffsetX: zahl(k['gridOffsetX'], 0),
    gridOffsetY: zahl(k['gridOffsetY'], 0),
    scale: typeof k['scale'] === 'string' && k['scale'].trim() ? k['scale'].trim() : '1,5 m',
    baseHidden: k['baseHidden'] === true,
    baseGmOnly: k['baseGmOnly'] === true,
    gridColor: typeof k['gridColor'] === 'string' && /^#[0-9a-f]{6}$/i.test(k['gridColor'].trim()) ? k['gridColor'].trim().toLowerCase() : '',
    gridOpacity: zwischen(zahl(k['gridOpacity'], 0.5), 0, 1),
    gridHidden: k['gridHidden'] === true,
    snapTokens: k['snapTokens'] !== false,
  };
}

/**
 * **Das Bild der Karte ist `Image.image`** und steht nicht noch einmal an
 * `Map` (die Id eines Asset-Artikels, T-114, oder eine Adresse). Eine
 * Karte *hat* ein Bild wie jeder Artikel, und genau dieses ist das unterste
 * Blatt.
 */
export function mapImage(e: Entity): string {
  const v = (e.components?.['Image'] as { image?: unknown } | undefined)?.image;
  return typeof v === 'string' ? v.trim() : '';
}

/** Ein Blatt der Karte. Das unterste (`base`) ist das Kartenbild selbst. */
export interface MapSheet {
  id: string;
  name: string;
  image: string;
  opacity: number;
  visible: boolean;
  gmOnly: boolean;
  base: boolean;
  /** Was auf dem Blatt gezeichnet ist (T-219, REQ-142, `strokes.ts`); das Kartenbild trägt keine. */
  strokes: MapStroke[];
}

/**
 * **Ein Strich auf einem Blatt** (T-219, REQ-142): Freihand (`path`),
 * Linie, Rechteck oder Ellipse (die beiden aus zwei Ecken), in Anteilen
 * der Karte; die Breite in Anteilen der Breite — sie wächst beim Zoomen
 * mit wie das Bild.
 */
export interface MapStroke {
  id: string;
  kind: 'path' | 'line' | 'rect' | 'ellipse' | 'text';
  pts: Array<[number, number]>;
  color: string;
  /** Strichbreite — bei Text und Stempel die Schriftgrösse, ebenfalls in Anteilen der Breite. */
  width: number;
  /** Der Wortlaut eines Textes oder Stempels (`kind: 'text'`, ein Punkt: die Mitte). */
  text?: string;
}
export const STROKE_KINDS: readonly MapStroke['kind'][] = ['path', 'line', 'rect', 'ellipse', 'text'];

function strichAus(x: unknown, i: number): MapStroke | null {
  if (!x || typeof x !== 'object') return null;
  const s = x as Record<string, unknown>;
  const kind = STROKE_KINDS.includes(s['kind'] as MapStroke['kind']) ? (s['kind'] as MapStroke['kind']) : 'path';
  const pts = (Array.isArray(s['pts']) ? s['pts'] : []).flatMap((p) =>
    Array.isArray(p) && Number.isFinite(Number(p[0])) && Number.isFinite(Number(p[1])) ? [[Number(p[0]), Number(p[1])] as [number, number]] : [],
  );
  if (!pts.length || (kind !== 'path' && kind !== 'text' && pts.length < 2)) return null;
  const text = typeof s['text'] === 'string' ? s['text'].trim().slice(0, 200) : '';
  if (kind === 'text' && !text) return null;
  return {
    ...(kind === 'text' ? { text } : {}),
    id: typeof s['id'] === 'string' && s['id'] ? s['id'] : `st-${i + 1}`,
    kind,
    pts,
    color: typeof s['color'] === 'string' && s['color'] ? s['color'] : '#8b1a1a',
    width: zwischen(zahl(s['width'], 0.004), 0.0005, 0.1),
  };
}

export const BASE_SHEET = '__base';

/**
 * Die Blätter von unten nach oben, das Kartenbild zuerst. Die Leiste zeigt
 * sie umgekehrt — oben, was obenauf liegt.
 */
export function mapSheets(e: Entity): MapSheet[] {
  const s = mapSettings(e);
  const out: MapSheet[] = [
    { id: BASE_SHEET, name: 'Base map', image: mapImage(e), opacity: 1, visible: !s.baseHidden, gmOnly: s.baseGmOnly, base: true, strokes: [] },
  ];
  const roh = (e.components?.[MAP_COMPONENT] as { sheets?: unknown } | undefined)?.sheets;
  (Array.isArray(roh) ? roh : []).forEach((x, i) => {
    if (!x || typeof x !== 'object') return;
    const b = x as Record<string, unknown>;
    out.push({
      id: typeof b['id'] === 'string' && b['id'] ? b['id'] : `sheet-${i + 1}`,
      name: typeof b['name'] === 'string' && b['name'] ? b['name'] : 'Layer',
      image: typeof b['image'] === 'string' ? b['image'].trim() : '',
      opacity: zwischen(zahl(b['opacity'], 1), 0, 1),
      visible: b['visible'] !== false,
      gmOnly: b['gmOnly'] === true,
      base: false,
      strokes: (Array.isArray(b['strokes']) ? b['strokes'] : []).flatMap((x, j) => strichAus(x, j) ?? []),
    });
  });
  return out;
}

/**
 * Was gezeichnet wird: mit Bild, sichtbar (oder vom Betrachter für sich
 * eingeschaltet, `shown`) und für Spielende ohne die Blätter der Leitung.
 * Am Server sind die schon weg (`redactMap`); hier gilt es für die
 * Spieleransicht der Leitung.
 *
 * **Das Kartenbild bleibt im Fluss**, auch ausgeblendet: an ihm hängt die
 * Grösse der Karte. Ausgeblendet heisst durchsichtig, nicht weg — das sagt
 * `hidden` am Ergebnis.
 */
export function drawnSheets(
  e: Entity,
  gm: boolean,
  shown?: Readonly<Record<string, boolean>>,
): Array<MapSheet & { hidden: boolean }> {
  return mapSheets(e)
    /* Ein Blatt ohne Bild zählt, wenn darauf gezeichnet ist (T-219). */
    .filter((s) => (s.image || s.strokes.length) && (gm || !s.gmOnly))
    .map((s) => ({ ...s, hidden: !(shown?.[s.id] ?? s.visible) }))
    .filter((s) => s.base || !s.hidden);
}

// ----------------------------------------------------------------- Marker

export interface MapMarker {
  rel: Relation;
  to: EntityId;
  x: number;
  y: number;
  kind: MarkerKind;
  /** Breite in Feldern. */
  size: number;
  /** Die Grösse, die das Token selbst sagt (`props.size`); `null`: es folgt seinem Statblock (T-317). */
  ownSize: number | null;
  rot: number;
  /** Höhe durch Breite — nur ein Möbel ist nicht rund. */
  ratio: number;
  note: string;
  hidden: boolean;
  /** Vorplatziert für diese Begegnung (`props.encounter`, T-203); leer: nicht. */
  prepared: EntityId | '';
  /** Ein Asset (`scenery`) darf in Play verschoben werden (`props.movable`, T-306); Vorgabe: fix. */
  movable: boolean;
  /** Was das Asset hält, als Sperrart (`props.blocks`, T-306); leer: nichts. */
  blocks: WallKind | '';
  /** Wie dieser Marker steht (`props.view`, T-214); leer: was Karte, Kartenart oder Art sagen. */
  view: MarkerView | '';
}

export function markerOf(rel: Relation): MapMarker {
  const p = (rel.props ?? {}) as Record<string, unknown>;
  const kind = MARKER_KINDS.includes(p['kind'] as MarkerKind) ? (p['kind'] as MarkerKind) : 'static';
  return {
    rel,
    to: rel.to,
    x: zwischen(zahl(p['x'], 0.5), 0, 1),
    y: zwischen(zahl(p['y'], 0.5), 0, 1),
    kind,
    size: Math.max(0.25, zahl(p['size'], 1)),
    ownSize: Number.isFinite(zahl(p['size'], NaN)) ? Math.max(0.25, zahl(p['size'], 1)) : null,
    rot: zahl(p['rot'], 0),
    ratio: zahl(p['ratio'], 1) > 0 ? zahl(p['ratio'], 1) : 1,
    note: typeof p['note'] === 'string' ? p['note'] : '',
    hidden: p['hidden'] === true,
    prepared: typeof p['encounter'] === 'string' ? p['encounter'] : '',
    movable: p['movable'] === true,
    blocks: typeof p['blocks'] === 'string' && p['blocks'] && !wallKind(p['blocks']).door ? wallKind(p['blocks']).key : '',
    view: isMarkerView(p['view']) ? p['view'] : '',
  };
}

export function markersOf(map: Entity): MapMarker[] {
  return (map.relations ?? []).filter((r) => r.type === MARKER_RELATION && r.to).map(markerOf);
}

/**
 * Ein Marker an eine neue Stelle — die Kante bekommt neue `x`/`y`, alles
 * andere an ihr bleibt. Gerundet auf vier Stellen: ein Zehntausendstel ist
 * auf jeder Karte weniger als ein Bildpunkt.
 */
export function moveMarker(map: Entity, relId: string, to: Pt): Entity {
  const r4 = (v: number) => Math.round(zwischen(v, 0, 1) * 10000) / 10000;
  return {
    ...map,
    relations: (map.relations ?? []).map((r) =>
      r.id === relId && r.type === MARKER_RELATION ? { ...r, props: { ...(r.props ?? {}), x: r4(to.x), y: r4(to.y) } } : r,
    ),
  };
}

/** Ein neuer Marker auf einen Artikel, an einem Punkt. */
export function addMarker(map: Entity, to: EntityId, at: Pt, id: string, kind: MarkerKind = 'static'): Entity {
  const r4 = (v: number) => Math.round(zwischen(v, 0, 1) * 10000) / 10000;
  return {
    ...map,
    relations: [...(map.relations ?? []), { id, type: MARKER_RELATION, to, props: { x: r4(at.x), y: r4(at.y), kind } }],
  };
}

// --------------------------------------------------------- Markeransicht

/**
 * **Wie ein Marker auf der Karte steht** (T-214, REQ-135): als Symbol
 * (Anfangsbuchstaben), als Symbol mit Namen darunter, als Bild (Tokenbild
 * oder Bild des Artikels, sonst das Symbol) oder als Kurzansicht-Karte —
 * die Ansicht `quick` des Artikels, wie im Popup.
 */
export type MarkerView = 'symbol' | 'name' | 'image' | 'card';
export const MARKER_VIEWS: readonly { key: MarkerView; label: string; does: string }[] = [
  { key: 'symbol', label: 'Symbol', does: 'A round marker with the initials.' },
  { key: 'name', label: 'Name', does: 'The symbol with the name below it.' },
  { key: 'image', label: 'Image', does: 'The token or the picture of the article; the symbol if it has none.' },
  { key: 'card', label: 'Quick card', does: 'The quick view of the article as a small card on the map.' },
];
/** Was gilt, wenn niemand etwas sagt — so standen Marker vor T-214 da. */
export const MARKER_VIEW_DEFAULT: MarkerView = 'image';

export function isMarkerView(v: unknown): v is MarkerView {
  return v === 'symbol' || v === 'name' || v === 'image' || v === 'card';
}

/**
 * **Die Vorgabe der Art** (`InterfaceDef.markerView`), die `extends`-Kette
 * hoch wie `units`: der erste Typ, der etwas sagt, gilt für die Untertypen.
 */
export function markerViewForType(registry: Pick<Registry, 'interfaces'>, type: string | undefined): MarkerView | null {
  if (!type) return null;
  for (const t of typeChain(registry, type)) {
    const v = registry.interfaces[t]?.markerView;
    if (isMarkerView(v)) return v;
  }
  return null;
}

/** Was die Karte für ihre Marker sagt (`Map.markerView`); `null`: nichts. */
export function mapMarkerViewOf(map: Entity | null | undefined): MarkerView | null {
  const v = (map?.components?.[MAP_COMPONENT] as { markerView?: unknown } | undefined)?.markerView;
  return isMarkerView(v) ? v : null;
}

/** Was die Kampagne für eine Kartenart sagt (`Campaign.markerViews`, `{ world: 'symbol' }`); `null`: nichts. */
export function kindMarkerViewOf(campaign: Entity | null | undefined, kind: MapKind): MarkerView | null {
  const roh = (campaign?.components?.['Campaign'] as { markerViews?: unknown } | undefined)?.markerViews;
  const v = roh && typeof roh === 'object' && !Array.isArray(roh) ? (roh as Record<string, unknown>)[kind] : undefined;
  return isMarkerView(v) ? v : null;
}

/** Die Markeransicht einer Kartenart setzen oder (mit `null`) auf die Vorgabe der Art zurückstellen. */
export function withKindMarkerView(campaign: Entity, kind: MapKind, view: MarkerView | null): Entity {
  const k = (campaign.components?.['Campaign'] ?? {}) as Record<string, unknown>;
  const alt = k['markerViews'] && typeof k['markerViews'] === 'object' && !Array.isArray(k['markerViews']) ? { ...(k['markerViews'] as Record<string, unknown>) } : {};
  if (view) alt[kind] = view;
  else delete alt[kind];
  const { markerViews: _weg, ...rest } = k;
  return { ...campaign, components: { ...campaign.components, Campaign: Object.keys(alt).length ? { ...rest, markerViews: alt } : rest } };
}

/** Die Markeransicht der Karte setzen oder (mit `null`) wegnehmen. */
export function withMapMarkerView(map: Entity, view: MarkerView | null): Entity {
  const { markerView: _weg, ...rest } = (map.components?.[MAP_COMPONENT] ?? {}) as Record<string, unknown>;
  return { ...map, components: { ...map.components, [MAP_COMPONENT]: view ? { ...rest, markerView: view } : rest } };
}

/** Die Ansicht eines einzelnen Markers setzen oder (mit `null`) wegnehmen (`props.view`). */
export function withMarkerView(map: Entity, relId: string, view: MarkerView | null): Entity {
  return {
    ...map,
    relations: (map.relations ?? []).map((r) => {
      if (r.id !== relId || r.type !== MARKER_RELATION) return r;
      const { view: _weg, ...rest } = (r.props ?? {}) as Record<string, unknown>;
      return { ...r, props: view ? { ...rest, view } : rest };
    }),
  };
}

/**
 * **Welche Ansicht gilt** — die genaueste Angabe gewinnt: der Marker
 * (`props.view`), die Karte (`Map.markerView`), ihre Kartenart an der
 * Kampagne (`Campaign.markerViews`), die Art des Ziels
 * (`InterfaceDef.markerView`), sonst das Bild. Ein Asset (`scenery`) und
 * ein freies Licht liegen, wie sie sind, und fragen nicht.
 */
export function markerViewOf(
  m: Pick<MapMarker, 'view' | 'kind'>,
  from: { map?: MarkerView | null; kind?: MarkerView | null; type?: MarkerView | null },
): MarkerView {
  if (m.kind === 'scenery') return 'image';
  if (m.kind === 'light') return 'symbol';
  return m.view || from.map || from.kind || from.type || MARKER_VIEW_DEFAULT;
}

/**
 * **Der Name einer Notiz** (T-214, E-070 a): ihre erste Zeile, nach 48
 * Zeichen gekürzt. Die Notiz ist ein Artikel und braucht einen Namen;
 * einen zweiten tippen zu lassen hiesse, dieselbe Sache zweimal zu sagen.
 */
export function noteName(text: string): string {
  const zeile = (text.trim().split(/\r?\n/)[0] ?? '').trim();
  return zeile.length > 48 ? `${zeile.slice(0, 47).trimEnd()}…` : zeile;
}

// ----------------------------------------------------------------- Assets

/**
 * **Fix oder verschiebbar** (T-306): ein Asset auf der Karte (Marker
 * `scenery` — Kiste, Tisch, Laterne) ist **fix**, solange `movable` es
 * nicht anders sagt. In der Bearbeitung (Artikelseite der Karte) zieht,
 * dreht und skaliert die Leitung jedes; in Play bewegt sich nur, was
 * `movable` ist. Ein Token einer Figur ist immer verschiebbar — wer es
 * zieht, sagt `tokenMove` (T-290).
 */
export function markerMovable(m: Pick<MapMarker, 'kind' | 'movable'>): boolean {
  return m.kind !== 'scenery' || m.movable;
}

/**
 * **Wer ein verschiebbares Asset in Play schiebt** (T-306): die Leitung
 * immer; Spielende, wenn die Kampagne sie mehr als die eigene Figur ziehen
 * lässt (`party`, `allies`, `all`) und Züge nicht erst bestätigt werden —
 * eine Kiste gehört keiner Figur, und ein Vorschlag nennt eine Figur.
 */
export function mayMoveAsset(rules: Pick<MapRules, 'tokenMove' | 'moves'>): boolean {
  return rules.moves !== 'confirm' && (rules.tokenMove === 'party' || rules.tokenMove === 'allies' || rules.tokenMove === 'all');
}

/** Die vier Ecken eines Assets in Anteilen der Karte, gedreht um seine Mitte. */
export function assetCorners(m: Pick<MapMarker, 'x' | 'y' | 'size' | 'ratio' | 'rot'>, gridSize: number, nat: Size): Pt[] {
  if (!(nat.w > 0 && nat.h > 0 && gridSize > 0)) return [];
  const w = gridSize * m.size;
  const h = w * m.ratio;
  const cx = m.x * nat.w;
  const cy = m.y * nat.h;
  const a = (m.rot * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ].map(([dx, dy]) => ({ x: (cx + dx! * c - dy! * s) / nat.w, y: (cy + dx! * s + dy! * c) / nat.h }));
}

/**
 * **Was ein Asset hält** (T-306): sein Umriss als vier Sperren der Art,
 * die `blocks` nennt — eine Kiste (`chasm`, „Obstacle") hält den Schritt
 * und nicht den Blick, ein Schrank (`wall`) beides. Gerechnet beim Lesen
 * aus Ort, Grösse und Drehung (D8); in `Map.walls` steht nichts davon,
 * sonst wanderte die Sperre nicht mit der Kiste. `except` lässt ein Asset
 * weg — das, das gerade zieht oder leuchtet.
 */
export function assetWalls(map: Entity, nat: Size | null | undefined, except?: string): MapWall[] {
  if (!nat) return [];
  const g = mapSettings(map).gridSize;
  return markersOf(map).flatMap((m) => {
    if (m.kind !== 'scenery' || !m.blocks || m.rel.id === except) return [];
    const e = assetCorners(m, g, nat);
    return e.map((p, i) => {
      const q = e[(i + 1) % e.length]!;
      return { id: `asset:${m.rel.id}:${i}`, kind: m.blocks as WallKind, x1: p.x, y1: p.y, x2: q.x, y2: q.y };
    });
  });
}

/** Die Sperren, die gelten: gezeichnete (`Map.walls`) und die Umrisse der Assets (T-306). */
export function blockingWalls(map: Entity, nat: Size | null | undefined, except?: string): MapWall[] {
  const a = assetWalls(map, nat, except);
  return a.length ? [...mapWalls(map), ...a] : mapWalls(map);
}

/**
 * **Ein Asset einstellen** (T-306): Felder an der Markerkante setzen; `null`
 * nimmt eines weg (die Vorgabe gilt wieder). Nur für `scenery` — an einem
 * Token tut es nichts.
 */
export function setAssetProps(map: Entity, relId: string, patch: Readonly<Record<string, unknown>>): Entity {
  return {
    ...map,
    relations: (map.relations ?? []).map((r) => {
      if (r.id !== relId || r.type !== MARKER_RELATION || markerOf(r).kind !== 'scenery') return r;
      const props = { ...((r.props ?? {}) as Record<string, unknown>) };
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === undefined || v === false || v === '') delete props[k];
        else props[k] = v;
      }
      return { ...r, props };
    }),
  };
}

// ------------------------------------------------------------ Spiel-Tokens

/**
 * **Teilnehmer auf die Karte** (T-117, REQ-135): je Artikel, der noch kein
 * Token hier hat, ein Marker `kind: 'play'`, in einem Block um `centre`,
 * ein Feld (`step`, in Anteilen der Breite) auseinander. Was schon steht,
 * bleibt stehen — zweimal „Place combatants" setzt niemanden doppelt.
 * Wie lange ein Spiel-Token lebt, ist E-039; bis dahin liegt es an der
 * Karte wie jeder Marker.
 */
export function placeTokens(
  map: Entity,
  targets: readonly EntityId[],
  centre: Pt,
  step: number,
  ar: number,
  idFor: (to: EntityId) => string,
  /** Vorplatzieren für diese Begegnung (T-203): versteckt, bis sie beginnt. */
  prepareFor?: EntityId,
): Entity {
  const da = new Set(markersOf(map).map((m) => m.to));
  const neu = [...new Set(targets)].filter((t) => t && !da.has(t));
  if (!neu.length) return map;
  const spalten = Math.ceil(Math.sqrt(neu.length));
  const zeilen = Math.ceil(neu.length / spalten);
  const dy = step / (ar > 0 ? ar : 1);
  let e = map;
  neu.forEach((to, i) => {
    const x = centre.x + ((i % spalten) - (spalten - 1) / 2) * step;
    const y = centre.y + (Math.floor(i / spalten) - (zeilen - 1) / 2) * dy;
    e = prepareFor ? prepareMarker(e, to, { x, y }, idFor(to), prepareFor) : addMarker(e, to, { x, y }, idFor(to), 'play');
  });
  return e;
}

/**
 * **Ein Token vorplatzieren** (T-203): ein Spiel-Token, versteckt
 * (`hidden`, also nur für die Leitung, `redactMap`) und mit der Begegnung,
 * für die es steht (`encounter`). „Start encounter" deckt es auf
 * (`startPrepared`).
 */
export function prepareMarker(map: Entity, to: EntityId, at: Pt, id: string, encounter: EntityId): Entity {
  const e = addMarker(map, to, at, id, 'play');
  return {
    ...e,
    relations: (e.relations ?? []).map((r) => (r.id === id ? { ...r, props: { ...r.props, hidden: true, encounter } } : r)),
  };
}

/** Die vorplatzierten Tokens einer Begegnung werden Spiel-Tokens: sichtbar, ohne Vermerk. */
export function startPrepared(map: Entity, encounter: EntityId): Entity {
  return {
    ...map,
    relations: (map.relations ?? []).map((r) => {
      if (r.type !== MARKER_RELATION || markerOf(r).prepared !== encounter) return r;
      const { hidden: _h, encounter: _e, ...rest } = (r.props ?? {}) as Record<string, unknown>;
      return { ...r, props: rest };
    }),
  };
}

/** Die Spiel-Tokens weg (nach dem Kampf); Vorbereitetes, Vorplatziertes und die Gruppe bleiben. */
/**
 * **Was auf die Karte soll, gruppiert** (T-301). Ein Wesen steht oft
 * mehrfach da: als Kreatur, als Statblock, als Token-Bild — „The
 * Demogorgon", „\"The Demogorgon\" (token)". Zusammen gehört, was nach
 * Name gleich heisst (ohne Anführungszeichen, Gross/klein, den Zusatz
 * „(token)" und ein Quellenkürzel in Klammern wie „(MTF)" — das sind
 * Fassungen derselben Sache); vorn steht das Relevanteste — **Kreatur, dann Statblock,
 * dann Bild** —, die übrigen bleiben zur Wahl. Die Reihenfolge der Gruppen
 * ist die der Treffer.
 */
export function placementGroups<T extends { id: string; name: string; type: string }>(
  rows: readonly T[],
  chainOf: (type: string) => readonly string[],
): { key: string; best: T; others: T[] }[] {
  const rang = (t: string) => {
    const k = chainOf(t);
    return k.includes('Creature') ? 0 : k.includes('Statblock') ? 1 : k.includes('Asset') ? 2 : 3;
  };
  const schluessel = (n: string) =>
    n
      .replace(/["“”„'’]/g, '')
      .replace(/\s*\(token\)\s*$/i, '')
      /* Ein Kürzel ohne Leerzeichen mit Grossbuchstaben: (MTF), (DoSI), (ToB1-2023) — nicht „(legendary group)". */
      .replace(/\s*\((?=[^)]*[A-Z])[A-Za-z0-9-]{2,12}\)\s*$/, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  const gruppen = new Map<string, T[]>();
  for (const r of rows) {
    const k = schluessel(r.name);
    (gruppen.get(k) ?? gruppen.set(k, []).get(k)!).push(r);
  }
  return [...gruppen].map(([key, alle]) => {
    const sortiert = [...alle].sort((a, b) => rang(a.type) - rang(b.type));
    return { key, best: sortiert[0]!, others: sortiert.slice(1) };
  });
}

/** **Einen Marker wegnehmen** (T-301): die eine Kante, sonst nichts — die Gruppe steht nicht als Marker da. */
export function removeMarker(map: Entity, relId: string): Entity {
  return { ...map, relations: (map.relations ?? []).filter((r) => !(r.type === MARKER_RELATION && r.id === relId)) };
}

export function clearPlayTokens(map: Entity): Entity {
  return {
    ...map,
    relations: (map.relations ?? []).filter((r) => {
      if (r.type !== MARKER_RELATION) return true;
      const m = markerOf(r);
      return m.kind !== 'play' || !!m.prepared;
    }),
  };
}

/**
 * **Wer dran ist und wer danach** (REQ-144): die Artikel hinter dem
 * laufenden und dem nächsten Teilnehmer, aus der Reihe, wie die Leitung
 * sie sieht (`initiativeOrder`, `Encounter.turn`). Vor Runde 1 niemand.
 * Was davon an Spielende geht, entscheidet der Server (`/api/maps/:id/context`).
 */
export function turnOf(
  entities: ReadonlyMap<EntityId, Entity>,
  encounter: Entity,
): { current?: Relation; next?: Relation } {
  const k = (encounter.components?.['Encounter'] ?? {}) as { round?: unknown; turn?: unknown };
  if (!(Number(k.round) >= 1)) return {};
  const order = initiativeOrder(entities, (encounter.relations ?? []).filter((r) => r.type === PARTICIPATES && r.to));
  if (!order.length) return {};
  const i = Math.min(order.length - 1, Math.max(0, Number(k.turn) || 0));
  const current = order[i];
  const next = order.length > 1 ? order[(i + 1) % order.length] : undefined;
  return { ...(current ? { current } : {}), ...(next ? { next } : {}) };
}

/** Ist der laufende Zug der letzte der Runde? (T-326, `passageWhen: 'roundEnd'`.) Vor Runde 1 nein. */
export function isLastTurn(entities: ReadonlyMap<EntityId, Entity>, encounter: Entity): boolean {
  const k = (encounter.components?.['Encounter'] ?? {}) as { round?: unknown; turn?: unknown };
  if (!(Number(k.round) >= 1)) return false;
  const n = initiativeOrder(entities, (encounter.relations ?? []).filter((r) => r.type === PARTICIPATES && r.to)).length;
  return n > 0 && Math.min(n - 1, Math.max(0, Number(k.turn) || 0)) === n - 1;
}

/**
 * **Der Kampf auf einer Karte** (REQ-144, T-198): die Begegnung mit
 * `onMap` hierher, die eine Sitzung gerade führt (`activeEncounter`), sonst
 * eine laufende (Runde ≥ 1). Eine gefangene, aber nicht laufende zählt nur,
 * wenn eine Sitzung sie führt.
 */
export function encounterOnMap(all: readonly Entity[], mapId: EntityId): Entity | null {
  const hierher = (e: Entity) => (e.relations ?? []).some((r) => r.type === 'onMap' && r.to === mapId);
  const laufend = (e: Entity) => Number((e.components?.['Encounter'] as { round?: unknown } | undefined)?.round) >= 1;
  const gefuehrt = new Set(
    all
      .filter((e) => e.interfaces?.[0] === 'Session')
      .map((e) => ((e.components?.['SessionState'] ?? e.components?.['Session']) as { activeEncounter?: unknown } | undefined)?.activeEncounter)
      .filter((x): x is string => typeof x === 'string'),
  );
  const kaempfe = all
    .filter((e) => e.interfaces?.[0] === 'Encounter' && hierher(e))
    .sort((a, b) => Number(gefuehrt.has(b.id)) - Number(gefuehrt.has(a.id)) || Number(laufend(b)) - Number(laufend(a)) || a.id.localeCompare(b.id));
  return kaempfe.find((e) => gefuehrt.has(e.id) || laufend(e)) ?? null;
}

/** Wer an einer Begegnung teilnimmt — die Ziele der `participates`-Kanten. */
export function participantIds(encounter: Entity | null): Set<EntityId> {
  return new Set((encounter?.relations ?? []).filter((r) => r.type === PARTICIPATES && r.to).map((r) => r.to));
}

/**
 * **Welche Tokens sich bewegt haben** (T-198): die Ziele, deren Marker
 * vorher woanders standen als nachher — als Menge von Stellen je Ziel, damit
 * „Marker weg, neuer Marker daneben" auch zählt. Nur Spiel-Tokens und die
 * Ziele in `ids`.
 */
export function movedTokens(before: Entity, after: Entity, ids: ReadonlySet<EntityId>): EntityId[] {
  const stellen = (e: Entity) => {
    const je = new Map<EntityId, string[]>();
    for (const m of markersOf(e)) {
      if (m.kind !== 'play' && !ids.has(m.to)) continue;
      je.set(m.to, [...(je.get(m.to) ?? []), `${m.x.toFixed(4)},${m.y.toFixed(4)}`]);
    }
    return new Map([...je].map(([k, v]) => [k, v.sort().join(';')]));
  };
  const a = stellen(before);
  const b = stellen(after);
  return [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k));
}

/** Der Tischname eines Teilnehmers für die Leitung — die Angabe an der Kante, sonst der Name. */
export function participantLabel(entities: ReadonlyMap<EntityId, Entity>, r: Relation): string {
  const p = (r.props ?? {}) as ParticipantProps;
  if (p.label) return p.label;
  const t = entities.get(r.to);
  return ((t?.components?.['Identity'] as { name?: string } | undefined)?.name ?? t?.name) || '?';
}

// ------------------------------------------------------------- Unterkarten

/** Der Rahmen an einer `insideMap`-Kante; ohne `x`/`y` ist es keiner. */
export function frameOf(rel: Relation | undefined): Frame | null {
  const p = (rel?.props ?? {}) as Record<string, unknown>;
  if (p['x'] == null || p['y'] == null) return null;
  const x = zwischen(zahl(p['x'], 0), 0, 1);
  const y = zwischen(zahl(p['y'], 0), 0, 1);
  const w = zwischen(zahl(p['w'], RAHMEN_VORGABE), 0.001, 1);
  const h = zwischen(zahl(p['h'], RAHMEN_VORGABE), 0.001, 1);
  return { x, y, w, h };
}

/** Die Kante zur Karte darüber, wenn es eine gibt. */
export function parentMapRelation(map: Entity): Relation | undefined {
  return (map.relations ?? []).find((r) => r.type === INSIDE_MAP_RELATION && r.to);
}

/**
 * Die Karten über dieser, die äusserste zuerst — die Brotkrumen. Ein Kreis
 * oder eine Karte, die der Betrachter nicht hat, beendet die Kette.
 */
export function mapAncestors(byId: ReadonlyMap<EntityId, Entity>, map: Entity): Entity[] {
  const out: Entity[] = [];
  const gesehen = new Set([map.id]);
  let jetzt: Entity | undefined = map;
  while (jetzt && out.length < HOECHSTENS) {
    const oben = parentMapRelation(jetzt)?.to;
    if (!oben || gesehen.has(oben)) break;
    gesehen.add(oben);
    const e = byId.get(oben);
    if (!e) break;
    out.unshift(e);
    jetzt = e;
  }
  return out;
}

/** Ein Punkt der Unterkarte, auf der Karte darüber. */
export function liftPoint(p: Pt, frame: Frame): Pt {
  return { x: frame.x + p.x * frame.w, y: frame.y + p.y * frame.h };
}

/** Ein Punkt der Karte darüber, in der Unterkarte — ausserhalb des Rahmens ausserhalb von 0–1. */
export function lowerPoint(p: Pt, frame: Frame): Pt {
  return { x: (p.x - frame.x) / frame.w, y: (p.y - frame.y) / frame.h };
}

/**
 * **Wie viel des Sichtfensters ein Rahmen füllt** — das Kleinere der beiden
 * Richtungen; ein Rahmen, der nur quer voll ist, ist ein Streifen und kein
 * Ziel.
 *
 * Gemessen wird das Fenster, **gerechnet** das Bild: es ist bei Zoom 1 so
 * breit wie das Fenster, also `zoom × Fenster` breit. **Eine fehlende
 * Messung ist keine Messung von null:** fehlt die Höhe des Fensters (die
 * Bühne hängt noch nicht, das Bild lädt), zählt die Breite allein.
 */
export function frameShare(frame: Frame, nat: Size | null, zoom: number, viewport: Size): number {
  if (!viewport.w || !nat || !(nat.w > 0) || !(nat.h > 0)) return 0;
  const bw = viewport.w * (zoom || 1);
  const bh = bw * (nat.h / nat.w);
  const quer = (frame.w * bw) / viewport.w;
  if (!viewport.h) return quer;
  return Math.min(quer, (frame.h * bh) / viewport.h);
}

export interface ChildMap {
  id: EntityId;
  frame: Frame;
  /** Ab welchem Anteil des Blicks hineingezoomt wird (T-327, `linkNear`); ohne Angabe `MAP_NEAR`. */
  near?: number;
  /** Die Form der Verknüpfung (Link shape) — dann zählt sie, nicht der Kasten. */
  area?: ReadonlyArray<readonly [number, number]>;
}

export type ZoomStep =
  | { kind: 'zoom'; zoom: number }
  | { kind: 'enter'; id: EntityId }
  | { kind: 'leave'; id: EntityId };

/**
 * **Was ein Zoomschritt tut** (REQ-131). Hinein: füllt ein Rahmen den Blick
 * schon (`MAP_NEAR`), wird er betreten — geprüft **vor** dem Zoomen, damit
 * der Schritt näher und der Schritt hinein nicht derselbe sind. Hinaus:
 * ganz draussen und noch weiter heisst die Karte darüber.
 *
 * Füllen mehrere Rahmen den Blick, gewinnt der, der ihn am meisten füllt.
 */
export function zoomStep(opts: {
  zoom: number;
  direction: 1 | -1;
  children: readonly ChildMap[];
  parent?: EntityId;
  nat: Size | null;
  viewport: Size;
  /** Der Ausschnitt in Kartenanteilen — nur Rahmen darin zählen. */
  visible?: Frame;
  /**
   * **Wohin gezoomt wird** (Kartenanteile): der Zeiger beim Rad, sonst die
   * Mitte des Blicks. Hinein geht es nur in eine Verknüpfung, in der er
   * liegt — in ihrer Form, wenn sie eine hat. Ohne ihn genügte es, dass ein
   * Rahmen den Blick füllt und irgendwo zu sehen ist, und das Rad am Rand
   * der Karte führte in eine Stadt in der Mitte.
   */
  focus?: Pt;
  /**
   * **Die Kartenebene festhalten** (REQ-132, T-219): nur näher und
   * weiter, nie hinein in eine Unterkarte und nie hinaus zur Karte
   * darüber — wer auf der Stadtkarte zoomt, um eine Strasse zu lesen,
   * will nicht im Hafenviertel landen.
   */
  locked?: boolean;
}): ZoomStep {
  const { zoom, direction } = opts;
  if (opts.locked) {
    return { kind: 'zoom', zoom: direction > 0 ? Math.min(MAP_ZOOM_MAX, zoom * MAP_ZOOM_STEP) : Math.max(MAP_ZOOM_MIN, zoom / MAP_ZOOM_STEP) };
  }
  if (direction > 0) {
    let beste: { id: EntityId; anteil: number } | null = null;
    for (const k of opts.children) {
      if (opts.visible && !overlaps(k.frame, opts.visible)) continue;
      if (opts.focus && !inLink(k, opts.focus)) continue;
      const anteil = frameShare(k.frame, opts.nat, zoom, opts.viewport);
      if (anteil >= (k.near ?? MAP_NEAR) && (!beste || anteil > beste.anteil)) beste = { id: k.id, anteil };
    }
    if (beste) return { kind: 'enter', id: beste.id };
    return { kind: 'zoom', zoom: Math.min(MAP_ZOOM_MAX, zoom * MAP_ZOOM_STEP) };
  }
  const neu = Math.max(MAP_ZOOM_MIN, zoom / MAP_ZOOM_STEP);
  if (neu >= zoom && opts.parent) return { kind: 'leave', id: opts.parent };
  return { kind: 'zoom', zoom: neu };
}

/** Liegt der Punkt in der Verknüpfung — in ihrer Form, sonst in ihrem Kasten? */
export function inLink(k: Pick<ChildMap, 'frame' | 'area'>, p: Pt): boolean {
  const f = k.frame;
  if (p.x < f.x || p.y < f.y || p.x > f.x + f.w || p.y > f.y + f.h) return false;
  return k.area && k.area.length >= 3 ? inPolygon(k.area, p) : true;
}

/** Steht der Rahmen nahe genug, dass der nächste Schritt ihn betritt? `near` je Verknüpfung (T-327). */
export function frameNear(frame: Frame, nat: Size | null, zoom: number, viewport: Size, near: number = MAP_NEAR): boolean {
  return frameShare(frame, nat, zoom, viewport) >= near;
}

function overlaps(a: Frame, b: Frame): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

// ------------------------------------------------------------------ Gitter

export interface GridGeometry {
  shape: 'square' | 'hex';
  /** Feldbreite in Bildpunkten. */
  size: number;
  /** Bei Hex: Höhe eines Feldes (`size · 2/√3`); bei Quadraten gleich `size`. */
  rowHeight: number;
  ox: number;
  oy: number;
  w: number;
  h: number;
  /**
   * **Fuss je Feld** aus dem Massstab (T-321, `scaleFeet`): damit rechnen
   * Bewegung, Reichweite und Licht. Ohne lesbaren Massstab 5 — ein Feld
   * der Regeln.
   */
  cellFeet: number;
}

/**
 * Das Gitter in Bildpunkten des Kartenbildes. Ohne Bildgrösse oder ohne
 * Gitter keines — dann misst die Karte auch nicht in Feldern.
 */
export function gridGeometry(s: MapSettings, nat: Size | null, units?: UnitTable): GridGeometry | null {
  if (s.gridShape === 'none' || !nat || !(nat.w > 0) || !(nat.h > 0)) return null;
  const g = s.gridSize;
  return {
    shape: s.gridShape,
    size: g,
    rowHeight: s.gridShape === 'hex' ? (g * 2) / Math.sqrt(3) : g,
    ox: ((s.gridOffsetX % g) + g) % g,
    oy: ((s.gridOffsetY % g) + g) % g,
    w: nat.w,
    h: nat.h,
    cellFeet: scaleFeet(s.scale, units) ?? 5,
  };
}

/**
 * **Das Hexmuster** als eine Kachel, die sich wiederholt — spitze Seite
 * oben, die zweite Reihe um eine halbe Breite versetzt. Ein Pfad mit
 * `viewBox` 0 0 100 `HEX_TILE_H`, gezeichnet in `size × 1.5·rowHeight`.
 * Ein Muster statt einzeln gezeichneter Felder: sonst hinge die Zahl der
 * Knoten an der Bildgrösse.
 *
 * Die Kachel trägt das Hex der ersten Reihe ganz und von der zweiten nur,
 * was das erste nicht schon zeichnet: die senkrechte Kante bei x = 50
 * zwischen zwei versetzten Hexen. Bis T-321 standen dort die Senkrechten
 * bei x = 0 und x = 100 — das sind in der zweiten Reihe die **Mitten** der
 * Hexe, und die Linien liefen von der oberen Ecke bis ins Innere. Die
 * Senkrechten bei x = 0 und x = 100 der ersten Reihe liegen auf dem
 * Kachelrand: jede Kachel zeichnet die Hälfte des Strichs, zusammen ist es
 * einer (`hexTileSegments`, geprüft in `map.test.ts`).
 */
const HEX_KANTE = 100 / Math.sqrt(3);
/** Höhe der Hexkachel in Einheiten der `viewBox` (Breite 100): anderthalb Hexhöhen. */
export const HEX_TILE_H = 3 * HEX_KANTE;
const hz = (v: number): string => String(Math.round(v * 1000) / 1000);
export const HEX_TILE_PATH = (() => {
  const k = HEX_KANTE;
  const ecken: [number, number][] = [
    [50, 0],
    [100, k / 2],
    [100, (3 * k) / 2],
    [50, 2 * k],
    [0, (3 * k) / 2],
    [0, k / 2],
  ];
  const hex = ecken.map(([x, y], i) => `${i ? 'L' : 'M'}${hz(x)} ${hz(y)}`).join(' ');
  return `${hex} Z M50 ${hz(2 * k)} L50 ${hz(3 * k)}`;
})();

/** Die Strecken der Hexkachel, in Einheiten ihrer `viewBox` — zum Prüfen und Zählen. */
export function hexTileSegments(): { x1: number; y1: number; x2: number; y2: number }[] {
  const out: { x1: number; y1: number; x2: number; y2: number }[] = [];
  let start: [number, number] | null = null;
  let at: [number, number] | null = null;
  for (const m of HEX_TILE_PATH.matchAll(/([MLZ])\s*(?:(-?[\d.]+)\s+(-?[\d.]+))?/g)) {
    if (m[1] === 'Z') {
      if (at && start) out.push({ x1: at[0], y1: at[1], x2: start[0], y2: start[1] });
      at = start;
      continue;
    }
    const p: [number, number] = [Number(m[2]), Number(m[3])];
    if (m[1] === 'M') start = p;
    else if (at) out.push({ x1: at[0], y1: at[1], x2: p[0], y2: p[1] });
    at = p;
  }
  return out;
}

/** Hex in axialen Koordinaten (q, r): spitze Seite oben, Reihe r. */
interface Hex {
  q: number;
  r: number;
}

function hexRound(q: number, r: number): Hex {
  const s = -q - r;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(s);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  const ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  return { q: rq + 0, r: rr + 0 };
}

/** Das Feld unter einem Punkt (in Anteilen). Quadrat: Spalte/Zeile; Hex: axial. */
export function cellAt(geo: GridGeometry, p: Pt): { x: number; y: number } {
  const px = p.x * geo.w - geo.ox;
  const py = p.y * geo.h - geo.oy;
  if (geo.shape === 'square') return { x: Math.floor(px / geo.size), y: Math.floor(py / geo.size) };
  /* Mitte des Feldes (0,0) bei einer halben Breite und Höhe; Kantenlänge
     = halbe Höhe. */
  const s = geo.rowHeight / 2;
  const x = px - geo.size / 2;
  const y = py - geo.rowHeight / 2;
  const h = hexRound(((Math.sqrt(3) / 3) * x - y / 3) / s, ((2 / 3) * y) / s);
  return { x: h.q, y: h.r };
}

/** Die Mitte eines Feldes, in Anteilen. */
export function cellCentre(geo: GridGeometry, c: { x: number; y: number }): Pt {
  if (geo.shape === 'square') {
    return { x: (geo.ox + (c.x + 0.5) * geo.size) / geo.w, y: (geo.oy + (c.y + 0.5) * geo.size) / geo.h };
  }
  const s = geo.rowHeight / 2;
  const x = geo.size / 2 + s * Math.sqrt(3) * (c.x + c.y / 2);
  const y = geo.rowHeight / 2 + s * 1.5 * c.y;
  return { x: (geo.ox + x) / geo.w, y: (geo.oy + y) / geo.h };
}

/**
 * Felder zwischen zwei Feldern. Quadrat nach der Regel aus `movement.ts`
 * (jede zweite Diagonale zählt doppelt — 5, 10, 5 Fuss); Hex die
 * gewöhnliche Hexdistanz.
 */
export function cellDistance(geo: GridGeometry, a: { x: number; y: number }, b: { x: number; y: number }): number {
  if (geo.shape === 'square') {
    const dx = Math.abs(a.x - b.x);
    const dy = Math.abs(a.y - b.y);
    const gerade = Math.max(dx, dy);
    const schraeg = Math.min(dx, dy);
    return gerade + Math.floor(schraeg / 2);
  }
  const dq = a.x - b.x;
  const dr = a.y - b.y;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

/** „1,5 m" → 1.5 und „m". Ohne Zahl kein Massstab. */
export function parseScale(scale: string): { value: number; unit: string } | null {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*([^\d\s].*)?$/.exec(scale);
  if (!m) return null;
  const value = Number(m[1]!.replace(',', '.'));
  if (!(value > 0)) return null;
  return { value, unit: (m[2] ?? '').trim() };
}

/** Die Einheiten des Registers (`packages/registry/src/units.ts`). */
export type UnitTable = Registry['units'];

/**
 * **Massstäbe zur Auswahl** (T-321): was ein Feld in der Welt ist. Der
 * Massstab bleibt Text mit Zahl und Einheit (`Map.scale`) — frei
 * geschrieben geht weiter, die Liste ist nur der kurze Weg.
 */
export const SCALE_PRESETS: readonly string[] = ['5 ft', '10 ft', '1,5 m', '1 mi', '6 mi'];

/** Längen ohne Register: dieselben Zeilen wie in `units.ts`, für Server und Tests, die keines mitgeben. */
const LAENGEN: Record<string, Pick<UnitDef, 'code' | 'quantity' | 'system' | 'base' | 'aliases'>> = {
  ft: { code: 'ft', quantity: 'length', system: 'imperial', base: 0.3048, aliases: ['feet', 'foot', 'fuss'] },
  mi: { code: 'mi', quantity: 'length', system: 'imperial', base: 1609.344, aliases: ['mile', 'miles'] },
  m: { code: 'm', quantity: 'length', system: 'metric', base: 1, aliases: ['meter', 'metre'] },
  km: { code: 'km', quantity: 'length', system: 'metric', base: 1000 },
};

/**
 * **Fuss je Feld aus dem Massstab** (T-321, D8: umgerechnet beim Lesen).
 * Die Einheit kommt aus dem Register (`units.ts`, mit ihren Schreibweisen:
 * `mile`, `miles`, `Meilen`); ohne mitgegebenes Register aus den vier
 * Längen ft, mi, m, km. Metrisch gilt die Tischregel, nicht die Physik:
 * **1,5 m sind ein Feld von 5 ft** (die Regeln schreiben 1,5 m dafür,
 * nicht 1,524), also 1 km = 3333 ft. Ohne Zahl oder ohne Längeneinheit
 * („1 day") `null` — dann rechnet der Aufrufer mit seiner Vorgabe.
 */
export function scaleFeet(scale: string, units?: UnitTable): number | null {
  const m = parseScale(scale);
  if (!m) return null;
  const unit = unitByCode({ units: units && Object.keys(units).length ? units : (LAENGEN as Registry['units']) }, m.unit);
  if (!unit || unit.quantity !== 'length') return null;
  const meter = m.value * unit.base;
  return unit.system === 'metric' ? (meter / 1.5) * 5 : meter / 0.3048;
}

/** „1 hex = 6 mi" — der Massstab, wie die Leiste ihn sagt; ohne Gitter je Feld. */
export function scaleLabel(s: Pick<MapSettings, 'gridShape' | 'scale'>): string {
  if (!s.scale) return '';
  return `1 ${s.gridShape === 'hex' ? 'hex' : 'square'} = ${s.scale}`;
}

export interface Measurement {
  /** Felder, wenn ein Gitter da ist. */
  cells: number | null;
  /** Die Strecke in der Einheit des Massstabs. */
  distance: number | null;
  unit: string;
  /** „4 squares · 6 m" — fertig zum Anzeigen. */
  text: string;
}

function rund(n: number): string {
  return (Math.round(n * 100) / 100).toLocaleString('de-CH', { maximumFractionDigits: 2 });
}

/**
 * **Eine Strecke messen** (REQ-130): mit Gitter in Feldern und über den
 * Massstab in der Welt; ohne Gitter, aber mit Massstab, über die Feldgrösse
 * gerade gerechnet; ohne Bildgrösse gar nicht.
 */
export function measure(s: MapSettings, nat: Size | null, a: Pt, b: Pt): Measurement {
  const massstab = parseScale(s.scale);
  const unit = massstab?.unit ?? '';
  if (!nat || !(nat.w > 0)) return { cells: null, distance: null, unit, text: '' };
  const geo = gridGeometry(s, nat);
  let cells: number;
  if (geo) {
    cells = cellDistance(geo, cellAt(geo, a), cellAt(geo, b));
  } else {
    const px = Math.hypot((a.x - b.x) * nat.w, (a.y - b.y) * nat.h);
    cells = px / s.gridSize;
  }
  const distance = massstab ? cells * massstab.value : null;
  const feld = geo ? `${cells} ${cells === 1 ? (geo.shape === 'hex' ? 'hex' : 'square') : geo.shape === 'hex' ? 'hexes' : 'squares'}` : '';
  const welt = distance !== null ? `${rund(distance)}${unit ? ` ${unit}` : ''}` : '';
  return { cells: geo ? cells : null, distance, unit, text: [feld, welt].filter(Boolean).join(' · ') };
}

// ------------------------------------------------------------- Gruppe

export interface PartyPosition {
  /** Wo das Token wirklich steht. */
  mapId: EntityId;
  /** Auf der gefragten Karte, in Anteilen. */
  x: number;
  y: number;
  /** Steht es auf dieser Karte selbst oder auf einer darin? */
  direct: boolean;
}

/**
 * **Wo die Gruppe ist** (REQ-136, Abgleich A6). Es gibt genau eine Stelle
 * dafür: ein Marker `kind: 'party'` auf die Gruppe oder eine ihrer Figuren.
 * Auf jeder gröberen Karte wird er durch die Rahmen der Unterkarten
 * abgebildet. Steht er auf mehreren Karten, gilt die feinste — die mit den
 * meisten Rahmen bis hierher; gleich fein entscheidet die Id, damit zwei
 * Geräte dasselbe zeigen.
 */
export function partyPosition(
  maps: ReadonlyMap<EntityId, Entity>,
  map: Entity,
  partyIds: ReadonlySet<EntityId>,
  /** Der Rahmen, wie er gilt — ausgerichtet am Raster darüber (T-329, `alignLink`); ohne: der gespeicherte. */
  frameFor: (child: Entity, rel: Relation) => Frame | null = (_c, rel) => frameOf(rel),
): PartyPosition | null {
  let beste: (PartyPosition & { tiefe: number }) | null = null;
  const kandidaten = [...maps.values()].filter(isMap).sort((a, b) => a.id.localeCompare(b.id));
  for (const k of kandidaten) {
    const m = markersOf(k).find((x) => x.kind === 'party' && partyIds.has(x.to));
    if (!m) continue;
    let p: Pt = { x: m.x, y: m.y };
    let jetzt: Entity | undefined = k;
    let tiefe = 0;
    const gesehen = new Set<EntityId>();
    while (jetzt && jetzt.id !== map.id && tiefe < HOECHSTENS) {
      gesehen.add(jetzt.id);
      const rel = parentMapRelation(jetzt);
      const rahmen = rel ? frameFor(jetzt, rel) : null;
      if (!rel || !rahmen || gesehen.has(rel.to)) {
        jetzt = undefined;
        break;
      }
      p = liftPoint(p, rahmen);
      jetzt = maps.get(rel.to);
      tiefe += 1;
    }
    if (!jetzt || jetzt.id !== map.id) continue;
    if (!beste || tiefe > beste.tiefe) beste = { mapId: k.id, x: p.x, y: p.y, direct: tiefe === 0, tiefe };
  }
  if (!beste) return null;
  const { tiefe: _t, ...ohne } = beste;
  return ohne;
}

// ------------------------------------------------------------------ Nebel

/**
 * **Eine aufgedeckte Form** (REQ-139, `Map.reveal`). Alles in Anteilen der
 * Karte; Kreis und Pinselstrich messen ihren Halbmesser `r` in Anteilen der
 * **Breite** und tragen das Seitenverhältnis `ar` (Höhe durch Breite), mit
 * dem sie gezogen wurden. Ohne `ar` wäre ein Kreis auf einer breiten Karte
 * ein Ei, und der Server — der die Bildgrösse nicht kennt — könnte nicht
 * sagen, ob ein Marker darin steht.
 *
 * - `rect` — aufgezogen (Werkzeug *Reveal*);
 * - `circle` — ein Fleck;
 * - `poly` — ein Sichtpolygon (der Prototyp deckt beim Ziehen damit auf);
 * - `path` — ein **Pinselstrich**: die Fläche um einen Linienzug, `r` weit.
 */
export type RevealShape = (
  | { id: string; kind: 'rect'; x: number; y: number; w: number; h: number }
  | { id: string; kind: 'circle'; x: number; y: number; r: number; ar: number }
  | {
      id: string;
      kind: 'poly';
      pts: Array<[number, number]>;
      /**
       * **Nur, soweit es auch in diesem Polygon liegt** (T-216): die
       * beleuchtete Fläche eines Lichts, so weit die Figur hineinsieht —
       * durch eine Tür in einen Raum, dessen Laterne sie nicht sieht. Die
       * Schnittmenge zweier Polygone wird nicht ausgerechnet, sondern so
       * gespeichert und beim Zeichnen geklammert.
       */
      within?: Array<[number, number]>;
    }
  | { id: string; kind: 'path'; pts: Array<[number, number]>; r: number; ar: number }
) & {
  /**
   * **Für wen aufgedeckt** (T-204): die Figur (oder Gruppe), die es
   * gesehen hat. Ohne Angabe sieht es jeder. Zählt nur, wenn die Kampagne
   * den Nebel je Figur führt (`Campaign.fog: 'player'`); je Gruppe sieht
   * jeder alles — die Angabe bleibt trotzdem stehen, damit ein späteres
   * Umstellen weiss, wer was gesehen hat.
   */
  for?: EntityId;
};

/** Ist auf dieser Karte der Nebel an? */
export function fogOn(e: Entity): boolean {
  return (e.components?.[MAP_COMPONENT] as { fog?: unknown } | undefined)?.fog === true;
}

function punkte(v: unknown): Array<[number, number]> {
  if (!Array.isArray(v)) return [];
  return v.flatMap((p) => {
    if (!Array.isArray(p) || p.length < 2) return [];
    const x = zahl(p[0], NaN);
    const y = zahl(p[1], NaN);
    return Number.isFinite(x) && Number.isFinite(y) ? [[x, y] as [number, number]] : [];
  });
}

/** Eine Form aus `Map.reveal` gelesen; Unlesbares gibt `null`. */
function formAus(x: unknown, i: number): RevealShape | null {
  if (!x || typeof x !== 'object') return null;
  const s = x as Record<string, unknown>;
  const id = typeof s['id'] === 'string' && s['id'] ? s['id'] : `s-${i + 1}`;
  const ar = zahl(s['ar'], 1) > 0 ? zahl(s['ar'], 1) : 1;
  const wem = typeof s['for'] === 'string' && s['for'] ? { for: s['for'] } : {};
  if (s['kind'] === 'circle') return { id, kind: 'circle', x: zahl(s['x'], 0), y: zahl(s['y'], 0), r: Math.max(0, zahl(s['r'], 0.05)), ar, ...wem };
  if (s['kind'] === 'poly') {
    const pts = punkte(s['pts']);
    const within = punkte(s['within']);
    return pts.length > 2 ? { id, kind: 'poly', pts, ...(within.length > 2 ? { within } : {}), ...wem } : null;
  }
  if (s['kind'] === 'path') {
    const pts = punkte(s['pts']);
    return pts.length ? { id, kind: 'path', pts, r: Math.max(0, zahl(s['r'], 0.03)), ar, ...wem } : null;
  }
  /* Ein Rechteck darf mit negativer Breite stehen (von rechts nach links
     gezogen) — gelesen wird es wie gezeichnet. */
  const x0 = zahl(s['x'], 0);
  const y0 = zahl(s['y'], 0);
  const w = zahl(s['w'], 0);
  const h = zahl(s['h'], 0);
  return { id, kind: 'rect', x: Math.min(x0, x0 + w), y: Math.min(y0, y0 + h), w: Math.abs(w), h: Math.abs(h), ...wem };
}

/**
 * Eine Form aus den Angaben an einer Kante (`zone`, T-349), gelesen wie die
 * in `Map.reveal`: ein Rechteck darf negativ stehen, Unlesbares ist `null`.
 */
export function shapeOf(props: unknown): RevealShape | null {
  return formAus(props, 0);
}

/** Die aufgedeckten Formen, wie sie in `Map.reveal` stehen; Unlesbares fällt weg. */
export function revealShapes(e: Entity): RevealShape[] {
  return rohReveal(e).flatMap((x, i) => formAus(x, i) ?? []);
}

/** Abstand eines Punktes zu einer Strecke, alles in einem Raum mit gleichen Achsen. */
function streckenAbstand(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const l = dx * dx + dy * dy;
  const t = l ? zwischen(((px - ax) * dx + (py - ay) * dy) / l, 0, 1) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * Liegt der Punkt in der Form? Kreis und Strich rechnen in einem Raum, in
 * dem ein Schritt nach unten so lang ist wie einer nach rechts (y mal `ar`).
 */
export function inShape(s: RevealShape, p: Pt): boolean {
  if (s.kind === 'rect') return p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h;
  if (s.kind === 'circle') return Math.hypot(p.x - s.x, (p.y - s.y) * s.ar) <= s.r;
  if (s.kind === 'path') {
    const [erster] = s.pts;
    if (s.pts.length === 1) return Math.hypot(p.x - erster![0], (p.y - erster![1]) * s.ar) <= s.r;
    for (let i = 1; i < s.pts.length; i++) {
      const a = s.pts[i - 1]!;
      const b = s.pts[i]!;
      if (streckenAbstand(p.x, p.y * s.ar, a[0], a[1] * s.ar, b[0], b[1] * s.ar) <= s.r) return true;
    }
    return false;
  }
  return inPolygon(s.pts, p) && (!s.within || inPolygon(s.within, p));
}

/** Der umschliessende Kasten einer Form, in Anteilen. */
export function shapeBox(s: RevealShape): { x: number; y: number; w: number; h: number } {
  if (s.kind === 'rect') return { x: s.x, y: s.y, w: s.w, h: s.h };
  if (s.kind === 'circle') return { x: s.x - s.r, y: s.y - s.r / s.ar, w: 2 * s.r, h: (2 * s.r) / s.ar };
  const xs = s.pts.map((p) => p[0]);
  const ys = s.pts.map((p) => p[1]);
  const rand = s.kind === 'path' ? s.r : 0;
  const ar = s.kind === 'path' ? s.ar : 1;
  const x = Math.min(...xs) - rand;
  const y = Math.min(...ys) - rand / ar;
  return { x, y, w: Math.max(...xs) + rand - x, h: Math.max(...ys) + rand / ar - y };
}

/**
 * **Liegt etwas von der Form im Aufgedeckten?** (T-219) Geprüft an einem
 * Raster von Proben im Kasten, die in der Form liegen — die Ecken des
 * Kastens allein lägen bei einem Kreis daneben und verrieten ihn.
 */
export function shapeRevealed(e: Entity, s: RevealShape): boolean {
  if (!fogOn(e)) return true;
  const b = shapeBox(s);
  for (let i = 0; i <= 4; i++) {
    for (let j = 0; j <= 4; j++) {
      const p = { x: b.x + (b.w * i) / 4, y: b.y + (b.h * j) / 4 };
      if (inShape(s, p) && isRevealed(e, p)) return true;
    }
  }
  return isRevealed(e, { x: b.x + b.w / 2, y: b.y + b.h / 2 }) && inShape(s, { x: b.x + b.w / 2, y: b.y + b.h / 2 });
}

/** Liegt der Punkt im Polygon (gerade/ungerade)? */
export function inPolygon(q: ReadonlyArray<readonly [number, number]>, p: Pt): boolean {
  let drin = false;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
    const [xi, yi] = q[i]!;
    const [xj, yj] = q[j]!;
    if (yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi + 1e-12) + xi) drin = !drin;
  }
  return drin;
}

/** Sieht man diese Stelle durch den Nebel? Ohne Nebel jede. */
export function isRevealed(e: Entity, p: Pt): boolean {
  if (!fogOn(e)) return true;
  return revealShapes(e).some((s) => inShape(s, p));
}

/** Liegt irgendein Teil des Rahmens im Aufgedeckten — die Mitte oder eine Ecke? */
export function frameRevealed(e: Entity, f: Frame): boolean {
  if (!fogOn(e)) return true;
  const proben: Pt[] = [
    { x: f.x + f.w / 2, y: f.y + f.h / 2 },
    { x: f.x, y: f.y },
    { x: f.x + f.w, y: f.y },
    { x: f.x, y: f.y + f.h },
    { x: f.x + f.w, y: f.y + f.h },
  ];
  return proben.some((p) => isRevealed(e, p));
}

const r4 = (v: number): number => Math.round(v * 10000) / 10000;

function mitReveal(e: Entity, reveal: unknown[], fog?: boolean): Entity {
  const karte: Record<string, unknown> = { ...((e.components?.[MAP_COMPONENT] ?? {}) as Record<string, unknown>), reveal };
  if (fog !== undefined) karte['fog'] = fog;
  return { ...e, components: { ...e.components, [MAP_COMPONENT]: karte } };
}

function rohReveal(e: Entity): unknown[] {
  const roh = (e.components?.[MAP_COMPONENT] as { reveal?: unknown } | undefined)?.reveal;
  return Array.isArray(roh) ? roh : [];
}

/**
 * **Aufdecken** (REQ-139): eine Form dazu, gerundet auf vier Stellen. Wer
 * aufdeckt, will Nebel — also schaltet es ihn ein, wie im Prototyp.
 */
export function revealArea(e: Entity, s: RevealShape): Entity {
  let form: Record<string, unknown>;
  if (s.kind === 'rect') form = { id: s.id, kind: 'rect', x: r4(s.x), y: r4(s.y), w: r4(s.w), h: r4(s.h) };
  else if (s.kind === 'circle') form = { id: s.id, kind: 'circle', x: r4(s.x), y: r4(s.y), r: r4(s.r), ar: r4(s.ar) };
  else {
    const pts = s.pts.map(([x, y]) => [r4(x), r4(y)]);
    form =
      s.kind === 'poly'
        ? { id: s.id, kind: 'poly', pts, ...(s.within ? { within: s.within.map(([x, y]) => [r4(x), r4(y)]) } : {}) }
        : { id: s.id, kind: 'path', pts, r: r4(s.r), ar: r4(s.ar) };
  }
  if (s.for) form['for'] = s.for;
  return mitReveal(e, [...rohReveal(e), form], true);
}

/** Die Mitte einer Form — danach fragt das Zudecken. */
function mitteVon(s: RevealShape): Pt {
  if (s.kind === 'rect') return { x: s.x + s.w / 2, y: s.y + s.h / 2 };
  if (s.kind === 'circle') return { x: s.x, y: s.y };
  const xs = s.pts.map((p) => p[0]);
  const ys = s.pts.map((p) => p[1]);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
}

/**
 * **Zudecken** heisst: was mit seiner Mitte in diesem Kasten liegt, gilt
 * nicht mehr als aufgedeckt (wie im Prototyp). Ein Loch in eine Form zu
 * schneiden ginge auch, wäre aber eine Form, die niemand mehr von Hand
 * versteht.
 */
export function coverArea(e: Entity, f: Frame): Entity {
  const kasten: RevealShape = { id: '', kind: 'rect', x: f.x, y: f.y, w: f.w, h: f.h };
  return mitReveal(
    e,
    rohReveal(e).filter((x, i) => {
      const s = formAus(x, i);
      return !s || !inShape(kasten, mitteVon(s));
    }),
  );
}

/** Alles auf: eine Form über die ganze Karte. Der Nebel bleibt an — zudecken geht weiter. */
export function revealAll(e: Entity, id: string): Entity {
  return mitReveal(e, [{ id, kind: 'rect', x: 0, y: 0, w: 1, h: 1 }], true);
}

/** Alles zu: keine Form mehr, Nebel an. */
export function coverAll(e: Entity): Entity {
  return mitReveal(e, [], true);
}

/** Nebel an oder aus, ohne das Aufgedeckte zu verlieren. */
export function setFog(e: Entity, an: boolean): Entity {
  return mitReveal(e, rohReveal(e), an);
}

/**
 * **Ist alles aufgedeckt?** (E-041, T-312) Ohne Nebel ja; mit Nebel nur,
 * wenn ein Rechteck die ganze Karte deckt (so schreibt es *Reveal all*,
 * `revealAll`). Erst dann geht das volle Kartenbild an Spielende — viele
 * Formen, die zusammen alles decken, zählen nicht: das nachzurechnen wäre
 * eine Flächenrechnung, und ein Rest von einem Pixel ist ein Rest.
 */
export function fullyRevealed(e: Entity): boolean {
  if (!fogOn(e)) return true;
  const eps = 1e-4;
  return revealShapes(e).some((s) => s.kind === 'rect' && s.x <= eps && s.y <= eps && s.x + s.w >= 1 - eps && s.y + s.h >= 1 - eps);
}

const px = (v: number): string => (Math.round(v * 1000) / 1000).toString();

/**
 * **Die Maske des Aufgedeckten als SVG** (T-312): weiss, was aufgedeckt
 * ist, durchsichtig der Rest — in Pixeln eines Bildes von `w` mal `h`.
 * Der Server legt sie über das Kartenbild (`dest-in`) und gibt Spielenden
 * nur, was darunter liegt. Gerechnet wird wie `inShape`: Kreis und Strich
 * in einem Raum, in dem y mal `ar` gilt, darum die Gruppe mit
 * `scale(w, h/ar)` — so ist die Maske dieselbe Fläche, nach der der Server
 * Marker siebt, auch wenn `ar` nicht zum Bild passt.
 */
export function revealMaskSvg(shapes: readonly RevealShape[], w: number, h: number): string {
  const teile: string[] = [];
  const clips: string[] = [];
  const poly = (pts: ReadonlyArray<readonly [number, number]>): string => pts.map(([x, y]) => `${px(x * w)},${px(y * h)}`).join(' ');
  shapes.forEach((s, i) => {
    if (s.kind === 'rect') teile.push(`<rect x="${px(s.x * w)}" y="${px(s.y * h)}" width="${px(s.w * w)}" height="${px(s.h * h)}"/>`);
    else if (s.kind === 'poly') {
      if (s.within) {
        clips.push(`<clipPath id="c${i}"><polygon points="${poly(s.within)}"/></clipPath>`);
        teile.push(`<polygon points="${poly(s.pts)}" clip-path="url(#c${i})"/>`);
      } else teile.push(`<polygon points="${poly(s.pts)}"/>`);
    } else {
      const ar = s.ar > 0 ? s.ar : 1;
      const raum = `transform="scale(${px(w)} ${px(h / ar)})"`;
      if (s.kind === 'circle') teile.push(`<g ${raum}><circle cx="${s.x}" cy="${s.y * ar}" r="${s.r}"/></g>`);
      else if (s.pts.length === 1) teile.push(`<g ${raum}><circle cx="${s.pts[0]![0]}" cy="${s.pts[0]![1] * ar}" r="${s.r}"/></g>`);
      else {
        const d = s.pts.map(([x, y], j) => `${j ? 'L' : 'M'}${x} ${y * ar}`).join(' ');
        teile.push(`<g ${raum}><path d="${d}" fill="none" stroke="#fff" stroke-width="${2 * s.r}" stroke-linecap="round" stroke-linejoin="round"/></g>`);
      }
    }
  });
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    (clips.length ? `<defs>${clips.join('')}</defs>` : '') +
    `<g fill="#fff">${teile.join('')}</g></svg>`
  );
}

// ------------------------------------------------------- Regeln am Tisch

/** Wie der Nebel gilt (T-204, `Campaign.fog`): für die ganze Gruppe gleich, oder je Figur. */
export type FogMode = 'party' | 'player';
/** Wie Spielende ausserhalb eines Kampfes ziehen (T-204, `Campaign.moves`). */
export type MoveMode = 'free' | 'confirm';
/** Wer Türen öffnet (T-118, `Campaign.doors`): Spielende an ihrer Figur, oder nur die Leitung. */
export type DoorMode = 'players' | 'gm';
/**
 * **Wer Tokens zieht** (T-290, E-040, `Campaign.tokenMove`): niemand ausser
 * der Leitung, die eigenen Figuren, die der Gruppe, dazu die Verbündeten,
 * oder jedes Token der Karte. Jede Stufe schliesst die engere ein.
 */
export type TokenMove = 'none' | 'own' | 'party' | 'allies' | 'all';
export const TOKEN_MOVES: readonly TokenMove[] = ['none', 'own', 'party', 'allies', 'all'];

export interface MapRules {
  fog: FogMode;
  moves: MoveMode;
  /** Wer ausser der Leitung Tokens zieht (T-290); bestätigt wird nach `moves`. */
  tokenMove: TokenMove;
  /** Deckt ein Zug den Weg auf? Die Karte darf es überschreiben (`Map.revealOnMove`). */
  revealOnMove: boolean;
  doors: DoorMode;
  /** Wie viele Felder ein Token nach der Grösse seines Statblocks einnimmt (T-317). */
  tokenSizes: TokenSizes;
}
/** `rules`: tiny ein Feld wie die Regeln 2014; `tinyHalf`: tiny ein halbes. */
export type TokenSizes = 'rules' | 'tinyHalf';

/**
 * **Die Kartenregeln einer Kampagne** (T-204, Regeloptionen T-190): Nebel
 * je Gruppe oder je Figur, Züge frei oder mit Bestätigung, Aufdecken beim
 * Zug, wer Türen öffnet (T-118). Ohne Angabe gilt, was vorher galt: ein
 * Nebel für alle, frei ziehen, nicht aufdecken; Türen öffnen Spielende. `revealOnMove` an der Karte schlägt die Kampagne.
 */
export function mapRulesOf(campaign: Entity | null | undefined, map?: Entity | null): MapRules {
  const k = (campaign?.components?.['Campaign'] ?? {}) as Record<string, unknown>;
  const eigen = (map?.components?.[MAP_COMPONENT] as { revealOnMove?: unknown } | undefined)?.revealOnMove;
  return {
    fog: k['fog'] === 'player' ? 'player' : 'party',
    moves: k['moves'] === 'confirm' ? 'confirm' : 'free',
    tokenMove: TOKEN_MOVES.includes(k['tokenMove'] as TokenMove) ? (k['tokenMove'] as TokenMove) : 'own',
    revealOnMove: typeof eigen === 'boolean' ? eigen : k['revealOnMove'] === true,
    doors: k['doors'] === 'gm' ? 'gm' : 'players',
    tokenSizes: k['tokenSizes'] === 'tinyHalf' ? 'tinyHalf' : 'rules',
  };
}

// ------------------------------------------------------ Werkzeuge je Kartentyp

/** Die Arten einer Karte (`Map.kind`); ohne Angabe gilt die Vorgabe des Registers. */
export type MapKind = 'world' | 'region' | 'settlement' | 'district' | 'building' | 'battle';
export const MAP_KINDS: readonly MapKind[] = ['world', 'region', 'settlement', 'district', 'building', 'battle'];
/** Die Vorgabe von `Map.kind` im Register. */
const KARTENART_VORGABE: MapKind = 'region';

/** Die Art einer Karte. */
export function mapKindOf(map: Entity | null | undefined): MapKind {
  const k = (map?.components?.[MAP_COMPONENT] as { kind?: unknown } | undefined)?.kind;
  return MAP_KINDS.includes(k as MapKind) ? (k as MapKind) : KARTENART_VORGABE;
}

/**
 * **Die Werkzeuggruppen einer Karte** (T-320): was die Leiste je
 * Kartentyp zeigt. Auswahl, Messen und Ebenen stehen immer da; Wege und
 * Reise haben noch kein Werkzeug auf der Karte und stehen darum nicht hier.
 */
export type MapToolGroup = 'walls' | 'fog' | 'light' | 'grid' | 'tokens' | 'assets' | 'frames' | 'markers';
export const MAP_TOOL_GROUPS: readonly { key: MapToolGroup; label: string; does: string }[] = [
  { key: 'walls', label: 'Walls & doors', does: 'Draw walls, doors, windows and obstacles.' },
  { key: 'fog', label: 'Fog', does: 'Reveal and hide what the players see.' },
  { key: 'light', label: 'Light & darkness', does: 'How bright the map is, and the lights on it.' },
  { key: 'grid', label: 'Grid', does: 'Set the grid on the image.' },
  { key: 'tokens', label: 'Tokens', does: 'Combatants and play tokens, their size and who moves them.' },
  { key: 'assets', label: 'Assets', does: 'Crates, tables, lanterns placed on the map.' },
  { key: 'frames', label: 'Sub-map links', does: 'Frame part of the map and link the map you zoom into there.' },
  { key: 'markers', label: 'Markers', does: 'Markers for places, people and things on the map.' },
];

/**
 * **Die Vorgabe** (die Leitung 20.10.): auf einer Kampfkarte Wände, Nebel,
 * Licht, Gitter, Tokens, Assets und Marker; auf jeder anderen
 * Unterkarten, Marker und Assets — Nebel lässt sich dort einschalten.
 */
export function defaultMapTools(kind: MapKind): readonly MapToolGroup[] {
  return kind === 'battle' ? ['walls', 'fog', 'light', 'grid', 'tokens', 'assets', 'markers'] : ['frames', 'markers', 'assets'];
}

/**
 * **Welche Werkzeuggruppen die Kampagne für diese Kartenart zeigt**
 * (`Campaign.mapTools`, `{ battle: ['walls', …], world: […] }`). Fehlt die
 * Art in der Einstellung, gilt die Vorgabe; eine leere Liste heisst: keine.
 */
export function mapToolsOf(campaign: Entity | null | undefined, kind: MapKind): ReadonlySet<MapToolGroup> {
  const roh = (campaign?.components?.['Campaign'] as { mapTools?: unknown } | undefined)?.mapTools;
  const eintrag = roh && typeof roh === 'object' && !Array.isArray(roh) ? (roh as Record<string, unknown>)[kind] : undefined;
  const liste = Array.isArray(eintrag) ? eintrag : defaultMapTools(kind);
  const gruppen = new Set<string>(MAP_TOOL_GROUPS.map((g) => g.key));
  return new Set(liste.filter((g): g is MapToolGroup => typeof g === 'string' && gruppen.has(g)));
}

/** Alle Arten auf einmal, für die Einstellung und den Kartenkontext. */
export function mapToolTable(campaign: Entity | null | undefined): Record<MapKind, MapToolGroup[]> {
  return Object.fromEntries(MAP_KINDS.map((k) => [k, [...mapToolsOf(campaign, k)]])) as Record<MapKind, MapToolGroup[]>;
}

/** Eine Werkzeuggruppe für eine Kartenart ein- oder ausschalten (`Campaign.mapTools`). */
export function withMapTool(campaign: Entity, kind: MapKind, group: MapToolGroup, on: boolean): Entity {
  const k = (campaign.components?.['Campaign'] ?? {}) as Record<string, unknown>;
  const tabelle = mapToolTable(campaign);
  const jetzt = new Set(tabelle[kind]);
  if (on) jetzt.add(group);
  else jetzt.delete(group);
  const alt = k['mapTools'] && typeof k['mapTools'] === 'object' && !Array.isArray(k['mapTools']) ? (k['mapTools'] as Record<string, unknown>) : {};
  const geordnet = MAP_TOOL_GROUPS.map((g) => g.key).filter((g) => jetzt.has(g));
  return { ...campaign, components: { ...campaign.components, Campaign: { ...k, mapTools: { ...alt, [kind]: geordnet } } } };
}

/** Wen ein Betrachter zur Frage `mayMoveToken` mitbringt — jede Menge schon gerechnet. */
export interface TokenMovers {
  /** Die Figuren, die das Konto führt (`app_user_actor`). */
  own: ReadonlySet<EntityId>;
  /** Die Gruppe der Kampagne und ihre Mitglieder (`memberOfParty`). */
  party: ReadonlySet<EntityId>;
  /** Wer auf der Seite der Gruppe steht (`participates.props.ally`, Spielerfiguren). */
  allies: ReadonlySet<EntityId>;
}

/**
 * **Darf dieses Token gezogen werden?** (T-290, E-040) — die eine Stelle,
 * an der Server und Seite die Stufe lesen. Die Leitung fragt nicht: sie
 * zieht immer. `none` lässt auch die eigene Figur stehen; jede weitere
 * Stufe nimmt die engere mit. Ob der Zug sofort gilt oder ein Vorschlag
 * ist, sagt `moves` — das ist eine zweite Frage.
 */
export function mayMoveToken(mode: TokenMove, target: EntityId, who: TokenMovers): boolean {
  if (mode === 'none') return false;
  if (mode === 'all' || who.own.has(target)) return true;
  if (mode === 'own') return false;
  /* Verbündete schliessen die Gruppe ein. */
  return who.party.has(target) || (mode === 'allies' && who.allies.has(target));
}

/** Wie breit ein Zug aufdeckt, in Anteilen der Breite: zwei Felder (wie der Pinsel vorgegeben). */
export function moveRevealRadius(settings: MapSettings, nat: Size): number {
  return nat.w > 0 ? settings.gridSize / nat.w : 0.03;
}

/**
 * **Aufdecken nach Sichtlinie** (T-118): was man von `from` aus sieht, bis
 * eine Sperre den Blick hält — als Form `poly`, mit `for` auf die Figur.
 */
export function sightReveal(map: Entity, from: Pt, nat: Size, id: string, fuer?: EntityId | null): Entity {
  const ar = nat.w > 0 ? nat.h / nat.w : 1;
  const pts = sightPolygon(blockingWalls(map, nat), from, ar);
  if (pts.length < 3) return map;
  return revealArea(map, { id, kind: 'poly', pts, ...(fuer ? { for: fuer } : {}) });
}

/**
 * **Einen Weg aufdecken** (T-204, T-118): hält auf der Karte etwas den
 * Blick, deckt jeder Punkt des Weges auf, was man von dort sieht
 * (`sightReveal`) — höchstens sechs Punkte, der letzte immer, damit ein
 * langer Gang nicht hundert Polygone in `Map.reveal` schreibt. Ohne
 * Sperren bleibt es der Pinselstrich zwei Felder breit: ohne Wand reichte
 * der Blick über die ganze Karte, und ein Schritt deckte alles auf.
 */
export function revealAlong(map: Entity, pts: readonly Pt[], nat: Size, newId: () => string, fuer?: EntityId | null): Entity {
  if (!pts.length) return map;
  if (!hasSightWalls(map)) {
    return revealArea(map, {
      id: newId(),
      kind: 'path',
      pts: pts.map((p) => [p.x, p.y] as [number, number]),
      r: moveRevealRadius(mapSettings(map), nat),
      ar: nat.w > 0 ? nat.h / nat.w : 1,
      ...(fuer ? { for: fuer } : {}),
    });
  }
  const schritt = Math.max(1, Math.ceil((pts.length - 1) / 5));
  const proben = pts.filter((_, i) => i % schritt === 0 || i === pts.length - 1);
  let neu = map;
  for (const p of proben) neu = sightReveal(neu, p, nat, newId(), fuer);
  return neu;
}

/**
 * **Was eine Figur aufgedeckt sieht** (T-204): ohne `for` jeder, mit `for`
 * nur, wem es gilt (`own`) — aber nur, wenn der Nebel je Figur gilt. Die
 * Leitung bekommt alles (die Vereinigung); fragt sie für eine Figur, rechnet
 * die Seite dasselbe mit deren Id.
 */
export function revealFor(map: Entity, fog: FogMode, own: (id: EntityId) => boolean): Entity {
  if (fog !== 'player') return map;
  const roh = rohReveal(map);
  const bleibt = roh.filter((x, i) => {
    const s = formAus(x, i);
    return !s || !s.for || own(s.for);
  });
  return bleibt.length === roh.length ? map : mitReveal(map, bleibt);
}

// ------------------------------------------------------------ Zurückhalten

/**
 * **Was ein Spieler von einer Karte nicht bekommt** (docs/Karten.md;
 * CLAUDE.md: zurückgehalten wird am Server). Für die Leitung bleibt alles.
 *
 * - Marker mit `hidden` (REQ-209) und Marker auf Artikel, die der
 *   Betrachter nicht sieht — eine Kante auf etwas Verborgenes verriete,
 *   dass dort etwas ist.
 * - Die Kante zur Karte darüber, wenn er die nicht sieht.
 * - Blätter mit `gmOnly`, und das Kartenbild selbst, wenn es `baseGmOnly`
 *   ist. Die Grösse der Karte nimmt die Seite dann vom ersten Blatt, das
 *   ihm bleibt.
 *
 * - **Unter dem Nebel** (REQ-139): Marker, deren Punkt nicht aufgedeckt
 *   ist. Gilt der Nebel je Figur (T-204), zählt nur, was der Betrachter
 *   aufgedeckt sieht (`revealFor`), und nur das geht hinaus. Ausgenommen sind die eigenen — das Gruppen-Token (`party`) und
 *   was `keep` nennt (die Figuren der Gruppe): wer im Dunkeln steht, steht
 *   trotzdem auf der Karte. Das Kartenbild beschneidet der Server danach
 *   (`kartenbild.ts`, T-312, E-041): bis alles aufgedeckt ist
 *   (`fullyRevealed`), zeigen die Blätter auf ein Bild nur des Aufgedeckten.
 * - **Die Sperren** (T-118): nur, was am Aufgedeckten liegt; eine
 *   geschlossene Geheimtür ist eine Wand (`redactWalls`).
 *
 * - **Zonen und Gebiete** (T-219): nur auf sichtbare Artikel, eine
 *   versteckte Zone (`hideZone`) gar nicht, unter dem Nebel nur, was
 *   davon aufgedeckt ist (`shapeRevealed`).
 *
 * - **Die Ebenen** (T-307, E-108): `gmOnly` und zurückgehaltene gehen
 *   samt Markern weg (`redactFloors`); jede übrige wird für sich gesiebt —
 *   mit ihrem Nebel und ihren Sperren.
 *
 * Gefragt wird beim Lesen (D8); gespeichert bleibt die Karte, wie sie ist.
 */
export interface RedactMapOptions {
  gm: boolean;
  sees: (id: EntityId) => boolean;
  keep?: (id: EntityId) => boolean;
  /** Nebel je Figur (T-204): dann zählen nur Formen ohne `for` und die, für die `own` ja sagt. */
  fog?: FogMode;
  own?: (id: EntityId) => boolean;
  /** Eine Zone, die Spielende nicht bekommen (T-219, `zoneHidden`): die Regel steht an der Zonenart, die die Karte nicht kennt. */
  hideZone?: (r: Relation) => boolean;
  /**
   * **Das Token steht, auch wenn der Artikel nicht dasteht** (SV-1 b,
   * REQ-405): ein Statblock ist Spielenden in der Regel verborgen, sein
   * Token auf einer freigegebenen Karte aber nicht — Lage, Grösse und
   * Name nach Kartenregel, die Werte bleiben beim Statblock. Ja heisst:
   * dieses Ziel behält seinen Marker, auch wenn `sees` nein sagt.
   * `hidden`, Nebel und Dunkel gelten weiter.
   */
  token?: (id: EntityId) => boolean;
}

/**
 * **Welches Ziel sein Token unabhängig vom Artikel zeigt** (SV-1 b,
 * REQ-405): ein Statblock, auch eine Instanz. Seine Vorgabe ist `gm`, und
 * ohne diese Ausnahme verschwände jedes Monster von der Karte, sobald die
 * Vorgabe gilt. Eine Kreatur, ein Ort, ein Gegenstand sagen weiter selbst,
 * ob ihr Token dasteht: wer sie verbirgt, meint es.
 */
export function tokenShownRegardless(target: Entity | undefined): boolean {
  return !!target && primaryInterface(target) === 'Statblock';
}

export function redactMap(map: Entity, opts: RedactMapOptions): Entity {
  if (opts.gm || !isMap(map)) return map;
  if (!hasFloors(map)) return redactFloorView(map, opts);
  let e = redactFloors(map);
  for (const f of mapFloors(e)) e = withFloorView(e, f.id, redactFloorView(floorView(e, f.id), opts));
  return e;
}

/** Eine Ebene (oder eine Karte ohne weitere) sieben. */
function redactFloorView(map: Entity, opts: RedactMapOptions): Entity {
  map = revealFor(map, opts.fog ?? 'party', opts.own ?? (() => false));
  const nebel = fogOn(map);
  const relations = (map.relations ?? []).filter((r) => {
    if (r.type === MARKER_RELATION) {
      const m = markerOf(r);
      if (m.hidden || !(opts.sees(r.to) || opts.token?.(r.to))) return false;
      if (!nebel || m.kind === 'party' || opts.keep?.(r.to)) return true;
      return isRevealed(map, m);
    }
    if (r.type === INSIDE_MAP_RELATION) return opts.sees(r.to);
    /* **Zonen und Gebiete** (T-219): nur auf Artikel, die er sieht; eine
       versteckte Zone (`hiddenUntil`, noch nicht gefunden) gar nicht — die
       Falle wäre sonst auf der Karte eingezeichnet; und unter dem Nebel
       nur, was davon im Aufgedeckten liegt. */
    if (r.type === 'zone' || r.type === 'territory') {
      if (!opts.sees(r.to) || opts.hideZone?.(r)) return false;
      if (!nebel) return true;
      const s = shapeOf({ ...((r.props ?? {}) as Record<string, unknown>), id: r.id });
      return !!s && shapeRevealed(map, s);
    }
    return true;
  });
  /* Die Sperren (T-118): nur, was am Aufgedeckten liegt — `redactWalls`. */
  map = redactWalls(map, (p) => nebel && !isRevealed(map, p));
  const components = { ...map.components };
  const karte = components[MAP_COMPONENT] as Record<string, unknown> | undefined;
  if (karte && Array.isArray(karte['sheets'])) {
    components[MAP_COMPONENT] = {
      ...karte,
      sheets: (karte['sheets'] as unknown[]).filter(
        (s) => !(s && typeof s === 'object' && (s as { gmOnly?: unknown }).gmOnly === true),
      ),
    };
  }
  if (karte?.['baseGmOnly'] === true && components['Image']) {
    const { image: _weg, ...rest } = components['Image'] as Record<string, unknown>;
    if (Object.keys(rest).length) components['Image'] = rest;
    else delete components['Image'];
  }
  return { ...map, components, relations };
}
