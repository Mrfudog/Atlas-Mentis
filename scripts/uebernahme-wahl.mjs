/**
 * Was ein Übernahme-Lauf aus einer Vorschau schreibt (T-477, E-219 a).
 *
 * Ohne Vorgabe zu Konflikten schreibt `scripts/uebernahme-ebenen.mjs` nur,
 * was auf prod neu ist; steht in der Ebene etwas, das prod anders hat,
 * bleibt sie ganz stehen. Mit `konflikte: 'dev'` (E-219 a: die
 * 5e.tools-Ebenen nehmen den Stand von dev) gilt für die **erlaubten
 * Ebenen** dev:
 *
 *  - `new` und `changed`: wie vorgeschlagen (dev hat geändert, prod nicht);
 *  - `conflict`: jedes Feld im Konflikt nimmt dev (`source`). Felder, die
 *    nur prod hat oder nur prod geändert hat, behält `mergeTransfer` ohnehin
 *    (`target`) — überschrieben wird also nur, wo beide Seiten etwas sagen;
 *  - `target-ahead` (nur prod hat geändert): wird nicht geschickt, es gäbe
 *    nichts zu holen, und es bleibt, wie es ist.
 *
 * Ein Konflikt in einem Artikel ausserhalb der erlaubten Ebenen (eine
 * Abhängigkeit aus Homebrew oder der Kampagne) wird **nicht** entschieden:
 * dann bleibt die ganze Ebene stehen und steht in der Verlustliste. Das ist
 * die Grenze von E-219 a — sie gilt für 5e.tools und für nichts sonst.
 */

/** Status, die auf prod einen anderen Stand überschreiben könnten. */
export const VERLUST = new Set(['changed', 'conflict', 'target-ahead']);

/**
 * @param {Array<{id:string,status:string,layers?:string[],fields?:Array<{key:string,state:string,source?:unknown,target?:unknown}>,sourceKey:string,targetKey:string,name?:string,type?:string,number?:string}>} items
 * @param {{ konflikte?: 'dev' | null, erlaubt?: (item: any) => boolean, ohne?: Set<string> }} [opt]
 *   `ohne`: Ids, die nie geschickt werden (privat, Test, erst nach Prüfung) — sie stehen in `ausgelassen`.
 * @returns {{ apply: string[], choices: Record<string, Record<string,'source'>>, expect: Record<string,[string,string]>, verlust: any[], ueberschrieben: any[], ausgelassen: any[] }}
 */
export function wahl(items, opt = {}) {
  const dev = opt.konflikte === 'dev';
  const erlaubt = opt.erlaubt ?? (() => false);
  const apply = [];
  const choices = {};
  const verlust = [];
  const ueberschrieben = [];
  const ausgelassen = [];
  const ohne = opt.ohne ?? new Set();
  const kurz = (i, felder) => ({ id: i.id, number: i.number, name: i.name, type: i.type, status: i.status, fields: felder });
  for (const i of items) {
    if (ohne.has(i.id)) {
      if (i.status !== 'unchanged') ausgelassen.push(kurz(i, []));
      continue;
    }
    const felder = (i.fields ?? []).filter((f) => f.state === 'conflict').map((f) => f.key);
    if (i.status === 'new') {
      apply.push(i.id);
      continue;
    }
    if (i.status === 'unchanged') continue;
    if (!dev || !erlaubt(i)) {
      if (VERLUST.has(i.status)) verlust.push(kurz(i, (i.fields ?? []).map((f) => f.key)));
      continue;
    }
    if (i.status === 'target-ahead') continue;
    if (i.status === 'changed') {
      apply.push(i.id);
      continue;
    }
    if (i.status === 'conflict') {
      apply.push(i.id);
      if (felder.length) choices[i.id] = Object.fromEntries(felder.map((k) => [k, 'source']));
      ueberschrieben.push(kurz(i, felder));
    }
  }
  const expect = {};
  const nachId = new Map(items.map((i) => [i.id, i]));
  for (const id of apply) {
    const i = nachId.get(id);
    expect[id] = [i.sourceKey, i.targetKey];
  }
  return { apply, choices, expect, verlust, ueberschrieben, ausgelassen };
}
