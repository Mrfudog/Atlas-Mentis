/**
 * **„Articles and their layers“ in der Adresse** (REQ-404, Teil 2): die
 * Liste steht auf der Kampagnenseite unter Layers und unter Visibility, und
 * ihr Filter reist wie jeder andere — als Facetten aus dem Baukasten.
 * Damit die Parameter der Seite (`tab`, `steps`, `c`) nicht berührt werden,
 * tragen sie ein `a` vorn: `aq` (Suche), `af` (Facetten `@layer`, `@type`,
 * `@audience`), `asort` (`layer`, `-name` …).
 */
import { LAYER_REF, facetTerms, facetValues, parseFacetTerms, type Audience, type FacetValue, type FilterChip } from '@nw/model';
import type { SichtArtikelFrage } from '../kern/api';

export const TYPE_REF = '@type';
export const AUDIENCE_REF = '@audience';
const SORTEN = ['name', 'layer', 'type', 'level'] as const;
const STUFEN: readonly Audience[] = ['public', 'campaign', 'players', 'gm'];

/** Aus der Adresse; Unbekanntes fällt weg. `vorgabe` ist die Sortierung des Orts (Layers: nach Ebene). */
export function sichtFrageAus(p: Readonly<Record<string, unknown>>, vorgabe: 'name' | 'layer' = 'name'): SichtArtikelFrage {
  const f = parseFacetTerms(p['af']);
  const q = typeof p['aq'] === 'string' && p['aq'].trim() ? p['aq'] : undefined;
  const roh = typeof p['asort'] === 'string' ? p['asort'] : '';
  const dir = roh.startsWith('-') ? 'desc' : 'asc';
  const sort = (SORTEN as readonly string[]).includes(roh.replace(/^-/, '')) ? (roh.replace(/^-/, '') as SichtArtikelFrage['sort']) : vorgabe;
  const layer = facetValues(f, LAYER_REF)[0];
  const type = facetValues(f, TYPE_REF)[0];
  const level = facetValues(f, AUDIENCE_REF)[0];
  return {
    sort,
    ...(dir === 'desc' ? { dir } : {}),
    ...(q ? { q } : {}),
    ...(layer ? { layer } : {}),
    ...(type ? { type } : {}),
    ...(level && (STUFEN as readonly string[]).includes(level) ? { level: level as Audience } : {}),
  };
}

/** In die Adresse; Leeres und die Vorgabe als `null`, damit `merge` sie entfernt. */
export function sichtFrageParams(fr: SichtArtikelFrage, vorgabe: 'name' | 'layer' = 'name'): Record<string, string | string[] | null> {
  const facetten: Record<string, FacetValue> = {};
  if (fr.layer) facetten[LAYER_REF] = { values: [fr.layer] };
  if (fr.type) facetten[TYPE_REF] = { values: [fr.type] };
  if (fr.level) facetten[AUDIENCE_REF] = { values: [fr.level] };
  const af = facetTerms(facetten);
  const sort = fr.sort ?? vorgabe;
  const asort = sort === vorgabe && fr.dir !== 'desc' ? null : `${fr.dir === 'desc' ? '-' : ''}${sort}`;
  return { aq: fr.q?.trim() || null, af: af.length ? af : null, asort };
}

/** Die Chips der Filterleiste: Suche, Ebene, Art, Sichtbarkeit — mit Namen aus den Facetten der Antwort. */
export function sichtChips(
  fr: SichtArtikelFrage,
  namen: { layer: (id: string) => string; type: (key: string) => string; level: (a: Audience) => string },
): FilterChip[] {
  const c: FilterChip[] = [];
  if (fr.q?.trim()) c.push({ ref: 'q', text: `“${fr.q.trim()}”` });
  if (fr.layer) c.push({ ref: 'layer', text: `Layer: ${namen.layer(fr.layer)}` });
  if (fr.type) c.push({ ref: 'type', text: `Type: ${namen.type(fr.type)}` });
  if (fr.level) c.push({ ref: 'level', text: `Visibility: ${namen.level(fr.level)}` });
  return c;
}
