/**
 * **Der Filter-Baukasten** (REQ-404): eine Form für die Abfrage jeder
 * Liste, die Oberfläche und Server gleich lesen, und die Bausteine, aus
 * denen eine Seite ihre Leiste macht. Konzept und Bestandsaufnahme:
 * docs/vorschlaege/Filter-Baukasten.md.
 *
 * - **Ein Filter ist eine Facette in `f=`** (T-174): `Typ.feld:a|b`,
 *   `Typ.feld:1..3`, und die Meta-Facetten mit `@` — Zeit und Autor
 *   (T-382), Beziehungen (T-389) und seit REQ-404 Ebene, Marke und Stand.
 *   Eine Form statt vier Zerleger: der Server (`parseListQuery`), die
 *   Listenseite, die Herkunftsseite und die Suche lasen sie je selbst.
 * - **Eine Filterdefinition** (`FilterDef`) sagt, was eine Facette ist —
 *   Bezeichnung und Art —, damit Chip, Leiste und Link sie gleich nennen.
 *   Eine Seite nimmt die gemeinsamen (`BASE_FILTERS`) und fügt eigene an.
 * - **Ein Deeplink** (`listLink`) ist dieselbe Abfrage als Adresse: jede
 *   Zählung einer Übersicht führt so in die gefilterte Liste.
 *
 * Kein Framework-Import (CLAUDE.md): Server und Oberfläche nehmen dasselbe.
 */

/** Eine gewählte Facette: Werte (ODER) oder eine Spanne. */
export interface FacetValue {
  values?: string[];
  min?: number;
  max?: number;
}

/** Die gewählten Facetten einer Liste, je Bezug (`Typ.feld` oder `@…`). */
export type FacetMap = Readonly<Record<string, FacetValue>>;

/** Die Meta-Facetten, die für jede Art gelten — sie überleben einen Typwechsel. */
export const LAYER_REF = '@layer';
export const TAG_REF = '@tag';
export const STATUS_REF = '@status';
/**
 * **Wo ein Artikel steht** (REQ-404): `@in:<ort>` nimmt, was an diesem Ort
 * oder an einem Ort darin steht — über `mapOf` und `partOf`, wie
 * `locationPath`. Für die Zählungen nach Ort und Region.
 */
export const IN_REF = '@in';

/**
 * Die Facetten aus der Adresse (`f=…`, einmal oder mehrfach). Was keine
 * Form hat, fällt weg — ein kaputter Link filtert weniger, nicht still
 * alles weg.
 */
export function parseFacetTerms(f: readonly unknown[] | unknown): Record<string, FacetValue> {
  const raus: Record<string, FacetValue> = {};
  const liste = Array.isArray(f) ? f : f === undefined || f === null || f === '' ? [] : [f];
  for (const roh of liste) {
    const s = String(roh);
    const punkt = s.indexOf(':');
    if (punkt <= 0) continue;
    const ref = s.slice(0, punkt);
    const rest = s.slice(punkt + 1);
    const spanne = /^(-?[\d.]*)\.\.(-?[\d.]*)$/.exec(rest);
    if (spanne) {
      const w: FacetValue = {};
      if (spanne[1] && Number.isFinite(Number(spanne[1]))) w.min = Number(spanne[1]);
      if (spanne[2] && Number.isFinite(Number(spanne[2]))) w.max = Number(spanne[2]);
      if (w.min !== undefined || w.max !== undefined) raus[ref] = w;
    } else {
      const values = rest.split('|').filter(Boolean);
      if (values.length) raus[ref] = { values: [...(raus[ref]?.values ?? []), ...values.filter((v) => !raus[ref]?.values?.includes(v))] };
    }
  }
  return raus;
}

/**
 * Die Facetten als Adresse — sortiert, damit dieselbe Wahl dieselbe
 * Adresse ist (und ein Vergleich zweier Stände ein Stringvergleich).
 */
export function facetTerms(facets: FacetMap): string[] {
  const f: string[] = [];
  for (const [ref, w] of Object.entries(facets)) {
    if (w.values?.length) f.push(`${ref}:${w.values.join('|')}`);
    else if (w.min !== undefined || w.max !== undefined) f.push(`${ref}:${w.min ?? ''}..${w.max ?? ''}`);
  }
  return f.sort();
}

/** Eine Facette setzen oder (leer) wegnehmen — ohne die anderen anzufassen. */
export function withFacet(facets: FacetMap, ref: string, value: FacetValue | null): Record<string, FacetValue> {
  const { [ref]: _weg, ...rest } = facets;
  const leer = !value || (!value.values?.length && value.min === undefined && value.max === undefined);
  return leer ? rest : { ...rest, [ref]: value };
}

/** Einen Wert einer Auswahl umschalten. */
export function toggleFacetValue(facets: FacetMap, ref: string, value: string): Record<string, FacetValue> {
  const alt = facets[ref]?.values ?? [];
  const neu = alt.includes(value) ? alt.filter((v) => v !== value) : [...alt, value];
  return withFacet(facets, ref, neu.length ? { values: neu } : null);
}

/** Die Werte einer Facette (leer, wenn sie nicht gewählt ist). */
export function facetValues(facets: FacetMap, ref: string): string[] {
  return facets[ref]?.values ?? [];
}

/** Welche Art von Eingabe ein Filter ist — die Leiste zeichnet danach. */
export type FilterKind =
  | 'text'
  | 'choice'
  | 'multi'
  | 'range'
  | 'date'
  | 'person'
  | 'layer'
  | 'tag'
  | 'collection'
  | 'relation'
  | 'flag';

/**
 * **Eine Filterdefinition** (REQ-404): wie eine Facette heisst und was sie
 * ist. Die Werte selbst kommen von der Liste (die Facetten der Antwort,
 * gezählt und gesiebt am Server); die Definition sagt nur, wie man sie
 * nennt. `valueLabel` übersetzt einen gespeicherten Wert (eine Id) in
 * seinen Namen, für Chip und Link.
 */
export interface FilterDef {
  ref: string;
  label: string;
  kind: FilterKind;
  /** Gilt für jede Art: bleibt beim Wechsel der Art stehen. */
  anyType?: boolean;
  valueLabel?: (value: string) => string;
}

/** Die Filter, die jede Liste kennt. Eine Seite nimmt sie und fügt eigene an. */
export const BASE_FILTERS: readonly FilterDef[] = [
  { ref: LAYER_REF, label: 'Layer', kind: 'layer', anyType: true },
  { ref: TAG_REF, label: 'Tag', kind: 'tag', anyType: true },
  { ref: STATUS_REF, label: 'Status', kind: 'multi', anyType: true },
  { ref: IN_REF, label: 'In', kind: 'collection', anyType: true },
  { ref: '@added', label: 'Added', kind: 'date', anyType: true },
  { ref: '@changed', label: 'Changed', kind: 'date', anyType: true },
  { ref: '@by', label: 'Added by', kind: 'person', anyType: true },
  { ref: '@has', label: 'Relations', kind: 'relation', anyType: true },
];

/** Die Definitionen einer Seite: die gemeinsamen, ergänzt oder ersetzt durch eigene (gleicher `ref`). */
export function filterDefs(...eigene: readonly (readonly FilterDef[])[]): FilterDef[] {
  const je = new Map<string, FilterDef>();
  for (const d of BASE_FILTERS) je.set(d.ref, d);
  for (const liste of eigene) for (const d of liste) je.set(d.ref, { ...je.get(d.ref), ...d });
  return [...je.values()];
}

/** Ein gesetzter Filter als Chip: was dasteht, und welcher Bezug beim × geht. */
export interface FilterChip {
  ref: string;
  text: string;
}

/**
 * Die Chips einer Wahl, in der Reihenfolge der Definitionen, dann der
 * Rest. Was keine Definition hat, heisst nach seinem Feld (`Spell.level`
 * → `level`).
 */
export function filterChips(facets: FacetMap, defs: readonly FilterDef[] = BASE_FILTERS): FilterChip[] {
  const reihe = new Map(defs.map((d, i) => [d.ref, i]));
  return Object.entries(facets)
    .filter(([, w]) => w.values?.length || w.min !== undefined || w.max !== undefined)
    .sort(([a], [b]) => (reihe.get(a) ?? 1e6) - (reihe.get(b) ?? 1e6) || a.localeCompare(b))
    .map(([ref, w]) => {
      const d = defs.find((x) => x.ref === ref);
      const label = d?.label ?? ref.split('.').slice(1).join('.') ?? ref;
      const name = (v: string) => d?.valueLabel?.(v) ?? v;
      const text = w.values?.length ? `${label || ref}: ${w.values.map(name).join(', ')}` : `${label || ref} ${w.min ?? '…'}–${w.max ?? '…'}`;
      return { ref, text };
    });
}

/** Wie viele Filter gesetzt sind — die Zahl am Knopf „Filters" und ob „Reset" etwas tut. */
export function activeFilterCount(state: Pick<ListState, 'q' | 'facets'> & { type?: string | undefined }): number {
  return (state.type ? 1 : 0) + (state.q?.trim() ? 1 : 0) + Object.keys(state.facets).length;
}

/**
 * **Der Zustand einer Liste in der Adresse** (REQ-404): Art, Suche,
 * Facetten und Sortierung. Blatt und Vorschau stehen nicht darin — ein
 * geteilter Link zeigt die Auswahl, nicht Blatt 37 (filter.ts).
 */
export interface ListState {
  type?: string | undefined;
  q?: string | undefined;
  sort?: string | undefined;
  facets: FacetMap;
}

/** Aus den Parametern der Adresse (Angulars `queryParams` oder `URLSearchParams` als Objekt). */
export function listStateFromParams(p: Readonly<Record<string, unknown>>): ListState {
  const s = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined);
  return { type: s(p['type']), q: s(p['q']), sort: s(p['sort']), facets: parseFacetTerms(p['f']) };
}

/**
 * Als Parameter der Adresse. Leeres steht als `null`, damit
 * `queryParamsHandling: 'merge'` es entfernt.
 */
export function listStateParams(s: ListState): Record<string, string | string[] | null> {
  const f = facetTerms(s.facets);
  return {
    type: s.type || null,
    q: s.q?.trim() || null,
    sort: s.sort || null,
    f: f.length ? f : null,
  };
}

/** Wohin ein Deeplink führt: eine Listenseite (Kompendium, ein Bereich, die Galerie). */
export type ListPage = 'compendium' | 'world' | 'story' | 'rules' | 'play' | 'images';

/** Ein Deeplink als Weg und Parameter — für `routerLink` und `queryParams`. */
export interface ListLink {
  path: string;
  queryParams: Record<string, string | string[]>;
}

/**
 * **Der Absprung aus einer Zählung** (REQ-404): „Visibility › strixhaven
 * › Items 42" führt nach `/compendium?type=Item&f=@layer:<id>`. Die Liste
 * siebt dort wie überall — der Link zeigt, was der Betrachter sehen darf,
 * und eine Ebene ausserhalb des Stapels bleibt draussen (T-207).
 */
export function listLink(state: Partial<ListState> & { page?: ListPage }): ListLink {
  const p = listStateParams({ facets: {}, ...state });
  const queryParams: Record<string, string | string[]> = {};
  for (const [k, v] of Object.entries(p)) if (v !== null) queryParams[k] = v;
  return { path: `/${state.page ?? 'compendium'}`, queryParams };
}

/** Derselbe Link als Text, etwa für `href` oder zum Kopieren. */
export function listHref(state: Partial<ListState> & { page?: ListPage }): string {
  const { path, queryParams } = listLink(state);
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(queryParams)) for (const x of Array.isArray(v) ? v : [v]) u.append(k, x);
  const q = u.toString();
  return q ? `${path}?${q}` : path;
}

/**
 * Die Meta-Facetten Ebene, Marke und Stand als die Felder, die der Server
 * schon kennt (`layer`, `tag`, `status`): eine Facette in `f=` grenzt
 * zusätzlich ein, sie hebt keine Grenze auf. Gibt die Facetten ohne sie
 * zurück.
 */
export function splitScopeFacets(facets: FacetMap): {
  layer?: string[];
  tag?: string[];
  status?: string[];
  in?: string[];
  rest: Record<string, FacetValue>;
} {
  const { [LAYER_REF]: l, [TAG_REF]: t, [STATUS_REF]: s, [IN_REF]: o, ...rest } = facets;
  return {
    ...(l?.values?.length ? { layer: l.values } : {}),
    ...(o?.values?.length ? { in: o.values } : {}),
    ...(t?.values?.length ? { tag: t.values } : {}),
    ...(s?.values?.length ? { status: s.values } : {}),
    rest,
  };
}

/** Die Bereiche, die eine eigene Listenseite haben — sonst führt der Link ins Kompendium. */
const BEREICHSSEITEN: readonly string[] = ['world', 'story', 'rules', 'play'];

/**
 * **Ein Gruppenschlüssel als Deeplink** (REQ-404): eine Zeile einer
 * gruppierten Übersicht (`layer:strixhaven|type:Item`, die Schlüssel der
 * Transformationen) wird zur gefilterten Liste — Ebene und Ebenengruppe,
 * Marke, Stand, Ort und Region, Beziehung als Facette, die Art als `type`,
 * der Bereich als Seite; ein einzelner Artikel oder eine Collection führt
 * auf seine Seite. Eine Dimension, die die Liste nicht filtern kann
 * (Sichtbarkeit, Name, Kartenart), gibt `null`: ein Link, der mehr zeigt
 * als die Zählung, wäre falsch.
 * „Ohne Wert" (`NONE`) ebenso — „ohne Ebene" ist keine Facette.
 */
export function groupKeyLink(parts: readonly (readonly [string, string])[]): ListLink | null {
  let facets: Record<string, FacetValue> = {};
  let type: string | undefined;
  let page: ListPage = 'compendium';
  const dazu = (ref: string, value: string) => {
    facets = withFacet(facets, ref, { values: [...facetValues(facets, ref).filter((v) => v !== value), value] });
  };
  for (const [dim, value] of parts) {
    if (!value) return null;
    /* Ein einzelner Artikel oder eine Collection ist eine Seite für sich:
       der Link führt hin, nicht in eine Liste mit einer Zeile. */
    if ((dim === 'article' || dim === 'collection') && parts.length === 1) return { path: `/artikel/${value}`, queryParams: {} };
    /* Eine Ebenengruppe ist eine Ebene, die Ebenen enthält (E-022 b): der
       Server nimmt `@layer:<gruppe>` als ihre Mitglieder. */
    /* Eine gerechnete Gruppe (`@campaign`, `layerHome`) ist keine Ebene: die Liste kennt sie nicht, also kein Link. */
    if (dim === 'layerGroup' && value.startsWith('@')) return null;
    if (dim === 'layer' || dim === 'layerGroup') dazu(LAYER_REF, value);
    else if (dim === 'tag') dazu(TAG_REF, value);
    else if (dim === 'status') facets = withFacet(facets, STATUS_REF, { values: [value] });
    else if (dim === 'location' || dim === 'region') dazu(IN_REF, value);
    else if (dim === 'relation') {
      /* `memberOf>f_kult` → hat die Kante memberOf zu f_kult (T-389). */
      const i = value.indexOf('>');
      if (i <= 0) return null;
      dazu('@has', `out.${value.slice(0, i)}=${value.slice(i + 1)}`);
    } else if (dim === 'type') {
      if (type && type !== value) return null;
      type = value;
    } else if (dim === 'area') {
      if (!BEREICHSSEITEN.includes(value)) return null;
      page = value as ListPage;
    } else return null;
  }
  return listLink({ page, type, facets });
}

/**
 * **Eine einfache Abfrage in der Adresse** (REQ-404, Teil 2): für Listen,
 * die im Browser filtern (Crafting), ein Datensatz aus Textfeldern. Der
 * Suchtext reist als `q` (bzw. `qParam`), jedes andere Feld als Facette
 * `@<feld>` in `f` (bzw. `fParam`) — dieselbe Form wie am Server, damit ein
 * Feld, das später an den Server wandert, seinen Link behält.
 */
export interface PlainQueryForm<K extends string> {
  keys: readonly K[];
  /** Das Feld, das als Suchtext reist (`text`). */
  textKey?: K;
  qParam?: string;
  fParam?: string;
}

export function plainQueryFrom<K extends string>(p: Readonly<Record<string, unknown>>, form: PlainQueryForm<K>): Partial<Record<K, string>> {
  const f = parseFacetTerms(p[form.fParam ?? 'f']);
  const raus: Partial<Record<K, string>> = {};
  for (const k of form.keys) {
    if (k === form.textKey) {
      const q = p[form.qParam ?? 'q'];
      if (typeof q === 'string' && q.trim()) raus[k] = q;
    } else {
      const v = facetValues(f, `@${k}`)[0];
      if (v) raus[k] = v;
    }
  }
  return raus;
}

export function plainQueryParams<K extends string>(q: Partial<Record<K, string | undefined>>, form: PlainQueryForm<K>): Record<string, string | string[] | null> {
  const facets: Record<string, FacetValue> = {};
  let text: string | null = null;
  for (const k of form.keys) {
    const v = q[k]?.trim();
    if (!v) continue;
    if (k === form.textKey) text = v;
    else facets[`@${k}`] = { values: [v] };
  }
  const f = facetTerms(facets);
  return { [form.qParam ?? 'q']: text, [form.fParam ?? 'f']: f.length ? f : null };
}

/** Die Chips einer einfachen Abfrage, in der Reihenfolge der Felder; `label` nennt Feld und Wert. */
export function plainQueryChips<K extends string>(
  q: Partial<Record<K, string | undefined>>,
  form: PlainQueryForm<K>,
  label: (k: K, v: string) => string,
): FilterChip[] {
  return form.keys.filter((k) => q[k]?.trim()).map((k) => ({ ref: k, text: k === form.textKey ? `“${q[k]!.trim()}”` : label(k, q[k]!.trim()) }));
}
