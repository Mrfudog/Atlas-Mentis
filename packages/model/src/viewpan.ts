/**
 * **Die Hand** (REQ-398, Auftrag der Leitung vom 30.11.2026): ein Werkzeug
 * ohne Wirkung, um ein Board oder eine Karte nur anzusehen. Ziehen schiebt
 * die Ansicht, Rad und zwei Finger zoomen; ausgewählt, verschoben oder
 * geschrieben wird nichts. Hier steht die Rechnung, die Board und Karte
 * teilen — ohne DOM, damit sie für sich prüfbar ist.
 */

/** Ein Wert zwischen zwei Grenzen. */
function zwischen(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/**
 * Wohin die Ansicht scrollen muss, damit beim Zoomen der Punkt unter dem
 * Zeiger stehen bleibt. `ox`/`oy` sind der Abstand des Zeigers von der
 * linken oberen Ecke des sichtbaren Kastens, in Bildschirmpunkten.
 */
export function scrollAfterZoom(p: { zoom: number; next: number; scrollLeft: number; scrollTop: number; ox: number; oy: number }): {
  left: number;
  top: number;
} {
  if (!(p.zoom > 0) || !(p.next > 0)) return { left: p.scrollLeft, top: p.scrollTop };
  const lx = (p.scrollLeft + p.ox) / p.zoom;
  const ly = (p.scrollTop + p.oy) / p.zoom;
  return {
    left: Math.max(0, lx * p.next - p.ox),
    top: Math.max(0, ly * p.next - p.oy),
  };
}

/**
 * Der Zoom beim Kneifen: der Ausgangszoom mal dem Verhältnis der
 * Fingerabstände, in den Grenzen. Ein Abstand von 0 am Anfang ändert nichts
 * — sonst stünde eine Division durch null da, wo zwei Finger sich berühren.
 */
export function pinchZoom(z0: number, d0: number, d: number, min: number, max: number): number {
  if (!(d0 > 0) || !(d > 0)) return zwischen(z0, min, max);
  return zwischen(z0 * (d / d0), min, max);
}

/** Der Zoom nach einer Raste des Rads, um den Faktor `factor`, gerundet auf Hundertstel. */
export function wheelZoom(zoom: number, deltaY: number, min: number, max: number, factor = 1.1): number {
  if (!deltaY) return zoom;
  const neu = deltaY < 0 ? zoom * factor : zoom / factor;
  return Math.round(zwischen(neu, min, max) * 100) / 100;
}

/** Was eine Taste mit der Hand zu tun hat. */
export type HandKey = 'select' | 'holdStart' | 'holdEnd' | null;

/**
 * **Die Tasten der Hand**: H wählt sie, die Leertaste gedrückt hält sie
 * vorübergehend (wie in Zeichenprogrammen), Loslassen gibt das Werkzeug von
 * vorher zurück. Nie beim Tippen und nie mit Strg, ⌘ oder Alt — Strg+H ist
 * der Verlauf des Browsers.
 */
export function handKey(ev: {
  type: 'keydown' | 'keyup';
  key: string;
  repeat?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  typing?: boolean;
}): HandKey {
  if (ev.typing) return null;
  if (ev.key === ' ' || ev.key === 'Spacebar') {
    if (ev.type === 'keyup') return 'holdEnd';
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return null;
    return ev.repeat ? null : 'holdStart';
  }
  if (ev.type !== 'keydown' || ev.ctrlKey || ev.metaKey || ev.altKey || ev.shiftKey) return null;
  return ev.key.toLowerCase() === 'h' ? 'select' : null;
}
