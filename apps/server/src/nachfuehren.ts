/**
 * **Nach einem Schreiben am Tisch nicht alles neu** (#539, P5 in
 * docs/Performance.md, Hebel 3 Schritt 2 in
 * docs/vorschlaege/Laden-Analyse.md).
 *
 * Am Tisch wird ständig geschrieben: Trefferpunkte, Nebel, ein Tokenzug,
 * die Runde im Kampf. Jedes Schreiben ändert den Stempel des Bestands, und
 * bis hierher baute danach jedes Konto seinen Listenindex über den ganzen
 * Bestand neu — mit 47 000 Artikeln Sekunden reiner Rechenzeit je Konto,
 * in denen der Server keine andere Anfrage beantwortete, auch nicht
 * `/api/health`. In der Sitzung vom 3.12. mit vier Konten hörte das nicht
 * mehr auf.
 *
 * Hier steht die Frage, **ob** ein Schreiben harmlos ist: ob es nur den
 * Spielstand eines Artikels ändert, also nichts, wovon ein anderer Artikel
 * im Sieb oder im Index abhängt. Dann genügt es, die geänderten Artikel neu
 * zu sieben und ihre Zeilen zu ersetzen (`patchListIndex`). Alles andere —
 * Name, Sichtbarkeit, Stand, Ebenen, Wissen, Kanten, Regeln an Kampagne und
 * Ebene — baut weiter neu. Die Liste ist eine **Erlaubnisliste**: was hier
 * nicht steht, gilt als folgenreich. Eine neue Karte, die nur Spielstand
 * trägt, kommt hier dazu, sonst ist sie nur langsamer, nie falsch.
 */
import { stableJson } from '@nw/model';
import type { Entity } from '@nw/model';

/**
 * Die Karten, die nur den Spielstand ihres eigenen Artikels tragen: was
 * darin steht, liest das Sieb nur für diesen Artikel (Nebel und Tokens
 * einer Karte, die Runde einer Begegnung, Trefferpunkte, die Reisezähler
 * der Gruppe, was in der Sitzung auf dem Tisch liegt).
 */
export const SPIELSTAND_KARTEN: ReadonlySet<string> = new Set(['Vitals', 'Map', 'Encounter', 'Session', 'SessionState', 'Party']);

/**
 * Kanten, deren **Eigenschaften** Spielstand sind: wo ein Token steht
 * (`marker`), wo ein Stück im Behälter liegt (`holds`), Platz und Marken
 * eines Kampfteilnehmers (`participates`). Ziel und Art einer Kante bleiben
 * in jedem Fall gleich, sonst ändern sich die Rückbezüge im Index.
 */
export const SPIELSTAND_KANTEN: ReadonlySet<string> = new Set(['marker', 'holds', 'participates']);

/** Ab so vielen geänderten Artikeln lohnt das Nachführen nicht mehr. */
export const NACHFUEHREN_HOECHSTENS = 32;

/** Ändert `nachher` gegenüber `vorher` nur Spielstand? */
export function nurSpielstand(vorher: Entity, nachher: Entity): boolean {
  if (vorher.id !== nachher.id) return false;
  /* Alles ausser Karten, Kanten und den Feldern, die jedes Schreiben setzt
     (die Zeiten stehen nur in der eigenen Zeile). */
  const rest = (e: Entity): string => {
    const { components: _c, relations: _r, updatedAt: _u, createdAt: _a, revision: _v, ...ohne } = e as Entity & { revision?: unknown };
    return stableJson(ohne);
  };
  if (rest(vorher) !== rest(nachher)) return false;
  const ka = vorher.components ?? {};
  const kb = nachher.components ?? {};
  for (const k of new Set([...Object.keys(ka), ...Object.keys(kb)])) {
    if (SPIELSTAND_KARTEN.has(k)) continue;
    if (stableJson(ka[k] ?? null) !== stableJson(kb[k] ?? null)) return false;
  }
  const ra = vorher.relations ?? [];
  const rb = nachher.relations ?? [];
  if (ra.length !== rb.length) return false;
  return ra.every((r, i) => {
    const s = rb[i]!;
    if (r.id !== s.id || r.type !== s.type || r.to !== s.to) return false;
    return SPIELSTAND_KANTEN.has(r.type) || stableJson(r.props ?? {}) === stableJson(s.props ?? {});
  });
}

/**
 * Was sich zwischen zwei Ständen geändert hat, wenn es **nur Spielstand**
 * ist: die Ids, sonst `null`. Verglichen wird nach Gegenstand, nicht nach
 * Inhalt — das Repository führt nach einem eigenen Schreiben nur die eine
 * Zeile nach und lässt jeden anderen Artikel derselbe (`PgRepository.putEntity`).
 * Hat ein anderer Prozess geschrieben (Einfuhr) oder kam ein Artikel dazu
 * oder weg, ist fast alles neu, und die Antwort ist `null`.
 */
export function spielstandAenderung(
  vorher: ReadonlyMap<string, Entity>,
  nachher: readonly Entity[],
  hoechstens = NACHFUEHREN_HOECHSTENS,
): Set<string> | null {
  if (vorher.size !== nachher.length) return null;
  const ids = new Set<string>();
  for (const e of nachher) {
    const alt = vorher.get(e.id);
    if (!alt) return null;
    if (alt === e) continue;
    ids.add(e.id);
    if (ids.size > hoechstens || !nurSpielstand(alt, e)) return null;
  }
  return ids;
}
