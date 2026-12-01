/**
 * The compound backbone, as types.
 *
 *   entity   = peg   — an opaque id and nothing else
 *   type     = row   — what a kind of thing records, and what it inherits
 *   card     = one payload per type per entity, absent when unused
 *   relation = string — a typed, directed edge that may carry its own props
 *
 * Membership is asserted with `Typed` and verified by Validation (D5). Every
 * definition below is a REGISTRY ROW, not code — adding a kind of thing is an
 * insert, never a migration.
 *
 * Komponenten gibt es nicht mehr. Eine Art trägt ihre Felder selbst; was
 * mehrere Arten teilten, ist ein Obertyp geworden.
 */

import type { EnhancedItem } from './enhancement.js';

/** Opaque entity id. No pack, type or version encoded in it (D15 / REQ-163). */
export type EntityId = string;

export type PropertyType = 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';

export interface PropertySchema {
  type: PropertyType;
  title?: string;
  enum?: string[];
  /** `long` asks for a textarea; `signed` prints +3 / -1; `color`, `link`,
   *  `asset` and `date` each pick their own input. `measure` says the text
   *  carries numbers with units and may be converted on read. */
  format?: 'long' | 'signed' | 'color' | 'link' | 'asset' | 'date' | 'measure' | string;
  /**
   * Die Einheit, in der **der gespeicherte Wert** steht — `ft`, `lb`, `m`.
   * Umgerechnet wird beim Lesen und nie gespeichert (D8): zwei Zahlen für
   * dasselbe Mass sind zwei Zahlen, die sich widersprechen können.
   *
   * An einem Text mit `format: 'measure'` ist es das **Ausgangsmass**: die
   * Einheit, in der die Zahlen gemeint sind, die keine nennen. „40 ft,
   * climb 20 ft" sagt es selbst, „40" nicht — und ohne Ausgangsmass rechnet
   * an einem solchen Feld nichts, was aussieht wie „diese Kampagne ist
   * eben imperial". Darum verlangt die Prüfung es: `measure` ohne `unit`
   * ist keine Angabe, sondern eine, die stillschweigend ausfällt.
   */
  unit?: string;
  /**
   * **Eins oder mehrere.** Ein Feld mit `many` trägt eine Liste von
   * Einträgen statt eines Werts, und jeder Eintrag ist `{id, value}`.
   *
   * Die `id` ist nicht Zierde: an ihr hängt die Wissensfreigabe. Ein
   * Geheimnis von dreien freizugeben heisst, genau diesen Eintrag
   * freizugeben — über den Index ginge das auch, bis jemand die Reihenfolge
   * ändert, und dann gehört die Freigabe still zum falschen Satz.
   *
   * Das waren einmal **Blöcke**: `{blockType, body, anchor}` neben den
   * Feldern. Ein eigener Begriff für Text, der neben den Feldern lag, war
   * eine zweite Art, dasselbe zu sagen — die Blockart ist jetzt das Feld
   * (`secret`, `lore`, `readaloud`), und der Anker ist die `id`.
   */
  many?: boolean;
  items?: { type: PropertyType };
  /**
   * **Die Form eines Eintrags**, wenn ein Feld mit `many` nicht Text
   * trägt, sondern Einträge mit eigenen Feldern (REQ-238, E-015): eine
   * Wahl an einer Klasse ist `{id, level, kind, from, count, note}`. Die
   * `id` bleibt, was sie bei jedem `many`-Feld ist — der Halt, an dem
   * etwas anderes hängt (hier die Antwort einer Figur) —, und kommt wie
   * dort aus dem Text, nicht aus einer Zählung.
   *
   * Geprüft wird jeder Eintrag wie eine kleine Karte: Pflichtfelder,
   * Aufzählung, Spanne, und dass keine `id` zweimal vorkommt. Ein
   * Eintrag ohne diese Form wäre JSON, das niemand erklärt.
   */
  entry?: ObjectSchema;
  /**
   * Calculation engine: an expression evaluated on read and never stored (D8).
   * Names resolve against sibling fields of the same component first, then
   * against the article's other cards (a statblock's `prof` and its
   * `Abilities` are read as one).
   * Examples: `mod(str)`, `10+mod(wis)`, `mod(dex)+prof`,
   * `8+prof+modOf(spellAbility)` — `modOf` takes the ability a field names.
   */
  derived?: string;
  /** Render this derived value inside the named sibling's cell: STÄ 16 (+3). */
  of?: string;
  /**
   * **Eine Aufzählung, die mehrere Felder teilen.** Statt der Werte steht
   * hier der Name einer Aufzählungszeile (`Registry.enums`), und die Werte
   * stehen dort einmal.
   *
   * `Skill.ability` und `Recipe.ability` trugen dieselben sechs Wörter
   * zweimal. Zwei Listen für eine Sache halten genau so lange, wie jemand
   * an beide denkt — und die eine, die niemand nachzieht, ist danach still
   * falsch. Gelesen wird beides über `enumOptions()`: ein Feld nennt seine
   * Werte selbst **oder** eine Zeile, nie beides.
   *
   * **Mehrere Zeilen sind erlaubt**, und dann gelten sie zusammen: worin
   * jemand geübt ist, kommt aus Fertigkeiten, Werkzeugen, Sprachen, Waffen,
   * Rüstungen und Wissensgebieten — sechs Listen, ein Feld. Ein Feld je
   * Liste hiesse, dieselbe Frage sechsmal zu stellen, und die siebte Sorte
   * bräuchte ein siebtes Feld. Die Herkunft eines Werts bleibt lesbar,
   * solange die Listen sich nicht überschneiden; `enumGroups()` gibt sie
   * getrennt zurück, damit eine Maske sie gruppieren kann.
   *
   * Zusammen mit `type: 'array'` heisst das: **mehrere Werte aus diesen
   * Listen.** Das ist der Unterschied zwischen „welches Attribut trägt die
   * Probe" (eines) und „auf welche Rettungswürfe ist sie geübt" (mehrere).
   *
   * **Ein Name darf auch eine Artikelart sein (M6, D50)** — dann sind die
   * Werte die Namen der sichtbaren Artikel dieser Art, Untertypen
   * eingeschlossen, Instanzen nicht. Gesucht wird erst eine
   * Aufzählungszeile, dann eine Art: `['Skill', 'Language']` meint die
   * Fertigkeiten und Sprachen, die es als Artikel gibt. Eine Fertigkeit
   * trägt ihr Attribut und ihren Regeltext selbst; eine Zeile mit ihrem
   * Wort konnte das nicht, und die Zuordnung stand deshalb in einer
   * Einstellung daneben.
   *
   * **`Typ.feld` nennt die Liste eines Feldes** (`Weapon.category` →
   * simple, martial): eine Waffengattung ist kein Artikel, und eine Zeile
   * mit denselben zwei Wörtern wäre die zweite Stelle für sie.
   *
   * **Die Art schlägt vor, die Zeile hält.** Artikelnamen lesen den
   * heutigen Bestand: wer einen Artikel umbenennt oder verbirgt, machte
   * sonst eine längst gespeicherte Übung rückwirkend falsch. Ein Feld, das
   * eine Art nennt, prüft `validateEntity` darum nicht gegen die Liste —
   * dieselbe Regel wie bei `LinkTarget.tags`.
   */
  enumRef?: string | string[];
  /**
   * **Welche Artikel einer genannten Art in Frage kommen** — je Art ein
   * Feld und die Werte, die es haben darf. `{ Item: { itemType: ['tool',
   * 'artisan tools'] } }` heisst: von den Gegenständen nur die Werkzeuge.
   * Werkzeuge sind Gegenstände (M6); eine eigene Art „Werkzeug" ohne ein
   * eigenes Feld wäre ein Wort und keine Zeile. Wie `LinkTarget.where` ein
   * Vorschlag für die Maske.
   */
  enumWhere?: Record<string, Record<string, string[]>>;
  /**
   * Die Spanne einer Zahl, beide Grenzen eingeschlossen. Eine Stufe von 1
   * bis 20 ist eine Spanne und keine Aufzählung von zwanzig Wörtern: die
   * Grenzen sagen, was gilt, und die Maske darf daraus ein Zahlenfeld mit
   * Anschlag machen.
   */
  min?: number;
  max?: number;
  default?: unknown;
  /**
   * **Worauf ein Verweisfeld zeigen darf.** Ein Feld mit `format: 'link'`
   * hält die Id eines Artikels; ohne Zielangabe hält es die Id von
   * *irgendeinem*, und „Scene in play" nahm eine Rüstung.
   *
   * Kanten sagen das längst (`RelationDef.from` / `to`), und hier gilt
   * dasselbe: die Artikelart, Untertypen eingeschlossen, denn eine
   * Spielerfigur ist eine Kreatur. Zwei Mechanismen für eine Frage wären
   * zwei Antworten, von denen eine irgendwann veraltet.
   */
  target?: LinkTarget;
  /**
   * **Immer eine Eingabe, ohne erst „Bearbeiten" zu sagen.**
   *
   * Der Stand der Trefferpunkte wird am Tisch gesetzt, mitten im Zug, und
   * jedes Mal erst in den Bearbeitungsmodus zu gehen heisst, drei Klicks
   * für eine Zahl.
   *
   * Es steht **am Feld und nur dort**. Am Typ stand es einmal auch, und
   * das war ein Schalter, der zwanzig Felder auf einmal traf: an `Vitals`
   * sind die Trefferpunkte ein Stand, die Zustandsliste aber ein Satz
   * Häkchen, und eine Todo-Liste will niemand offen haben. Wer jedes Feld
   * einzeln benennt, benennt auch die Ausnahme.
   *
   * Es ist kein Recht: wer nicht schreiben darf, sieht weiter den Wert.
   * Und ein gerechnetes oder ausgegebenes Feld bleibt ohne Eingabe, denn
   * dort ginge sie ins Leere.
   */
  alwaysEdit?: boolean;
  /**
   * **Steht beim Bearbeiten auch leer da** (T-195). Die Maske zeigt
   * Pflichtfelder und Felder mit Wert; alles andere holt man über
   * „+ Add field“. Ein Feld, das man fast immer ausfüllt (die
   * Beschreibung), soll dafür nicht erst gesucht werden müssen.
   *
   * Es ist keine Pflicht: leer gespeichert bleibt es leer.
   */
  prominent?: boolean;
  /**
   * **Pflicht erst für einen Stand** (T-425, REQ-441, E-177): `prepared`
   * oder `ready`. Ein Artikel lässt sich erst auf diesen Stand setzen,
   * wenn das Feld gefüllt ist; eine Idee bleibt schnell. `required` gilt
   * daneben immer. Ein Typ darf es für sich überschreiben
   * (`InterfaceDef.requiredFor`).
   */
  requiredFor?: RequiredState;
  /**
   * **Was das Feld meint**, in einem Satz, auf Englisch — gezeigt in der
   * Auswahl „+ Add field“ (T-195). Die Beschriftung sagt, wie es heisst;
   * wer ein Feld zum ersten Mal hinzufügt, will wissen, wofür.
   */
  description?: string;
  /**
   * **Das Icon dieses Feldes** (T-461): ein Name aus dem Katalog, gezeigt vor
   * der Beschriftung, wo das Feld steht. Am Feld und nur dort — ein Icon
   * je Art für dasselbe Feld wäre eine zweite Feldliste.
   */
  icon?: string;
  /**
   * **Der Glossarbegriff, der dieses Feld erklärt** (T-347, T-225): sein
   * Name, wie er am Glossarartikel steht („Hit points"). Dann zeigen
   * Feldtitel und Handbuch den Eintrag statt eines eigenen Satzes — eine
   * Erklärung, an einer Stelle. Der Eintrag ist ein Artikel der
   * Installation; welche Namen genannt werden dürfen, sagt `GAME_TERMS`
   * (`@nw/registry`), ob es sie gibt, die Werkbank (`missingGlossaryTerms`).
   */
  glossary?: string;
  /**
   * **Schlägt vor, was schon dasteht.** Für ein freies Wort, das eine
   * Sorte benennt (`Creature.kind`, `Deity.pantheon`): die Eingabe bietet
   * die Werte an, die andere Artikel in diesem Feld tragen, damit dieselbe
   * Sorte nicht dreimal anders geschrieben wird. Eine Aufzählung wäre zu
   * starr — eine neue Sorte soll ein Eintrag sein und keine
   * Registeränderung.
   *
   * **Nur, wo es gesagt ist.** Es galt einmal für jedes freie Textfeld, und
   * der Deckname bot die Decknamen anderer Artikel an: ein Feld, dessen
   * Werte einzeln gemeint sind, ist keine Sorte. Angeboten wird ausserdem
   * nur aus Artikeln, die der Schreibende sehen darf.
   */
  suggest?: boolean;
  /**
   * **Ausgegeben, nicht eingetippt.** Das Feld bekommt keine Eingabe: es
   * wird beim Anlegen gesetzt und ändert sich danach nicht mehr.
   *
   * Das ist nicht `derived`: ein gerechneter Wert entsteht bei jedem Lesen
   * neu (D8), eine ausgegebene Nummer muss stehen bleiben — sonst hiesse
   * derselbe Artikel morgen anders.
   */
  readOnly?: boolean;
  /**
   * **Nur in der Maske, nie beim Lesen.** Ein Schlüssel, den jemand setzt,
   * aber niemand liest: `Time.sort` ordnet die Weltgeschichte, „Mirtul 12"
   * liest man. In der Feldtabelle stand „Sortable value 14920512" an
   * jedem Ereignis (T-126) — eine Zahl, die nur dem Ordnen dient.
   *
   * Das ist nicht `readOnly` (das hat keine Eingabe) und keine
   * Ansichtssache: ein `hide` an der Ansicht nähme das Feld aus einem
   * Element, und der Rest der Artikelseite (`rest`) zeigte es wieder. Wer
   * den Wert sehen will, sieht ihn beim Bearbeiten.
   */
  editOnly?: boolean;
  /**
   * **Als Filter in der Liste** (T-174). Die Facetten einer Art werden aus
   * dem Register abgeleitet (`facetsFor`): eine Aufzählung wird zu Häkchen,
   * ein Schalter zu ja/nein, eine Zahl zu einer Spanne, ein Verweis mit
   * Zielart zu einer Artikelwahl. Wo die Ableitung daneben liegt, sagt es
   * diese Angabe — `false` nimmt das Feld heraus, `{label, order}` benennt
   * oder ordnet es. Eine Zeile am Feld und keine Liste je Art im Code.
   */
  facet?: FacetHint;
}

/**
 * Was ein Feld oder eine Kante zur Facette sagt (T-174). `as` (T-180)
 * liest ein Feld, das sonst keine Facette wäre, auf eine bestimmte Weise:
 * `effect` die Einträge von `Effects.effects` (Ziel und Art), `requirement`
 * einen Satz wie „level 4, STR 13" als prüfbare Voraussetzung
 * (`parseRequirement`).
 */
export type FacetHint = false | { label?: string; order?: number; as?: 'effect' | 'requirement' };

/**
 * Wohin ein Verweisfeld zeigen darf. Drei Filter, alle freiwillig, mit UND
 * verbunden — und nur der erste ist eine **Regel**.
 *
 * `interfaces` prüft die Validierung: die Art eines Artikels ändert sich
 * nicht, weil jemand anderes etwas bearbeitet, also hält die Prüfung. `tags`
 * und `where` lesen den **heutigen** Zustand des Ziels; daraus eine Regel zu
 * machen hiesse, dass ein entfernter Marker einen längst gespeicherten
 * Verweis rückwirkend falsch macht. Also: **die Art hält, der Filter
 * schlägt vor** — die Maske bietet weniger an, die Prüfung lehnt nur ab,
 * was die Art verfehlt.
 */
export interface LinkTarget {
  /** Artikelarten, **Untertypen eingeschlossen**. Leer heisst: jede. */
  interfaces?: string[];
  /** Marken: eine davon genügt. Ein Vorschlag für die Maske. */
  tags?: string[];
  /** Ein Feldwert, der stimmen soll. Auch das ein Vorschlag. */
  where?: { component: string; property: string; value?: unknown };
}

/** Ein Stand, für den etwas Pflicht sein kann (E-177): `idea` braucht nie mehr als `required`. */
export type RequiredState = 'prepared' | 'ready';

export interface ObjectSchema {
  type: 'object';
  required?: string[];
  properties: Record<string, PropertySchema>;
  additionalProperties?: boolean;
}

/**
 * A row of `interface` — the only registry row for a kind of thing.
 *
 * Es gab hier einmal zwei: `ComponentDef` trug die Felder, `InterfaceDef`
 * zählte auf, welche Komponenten eine Artikelart verlangt und welche sie
 * erlaubt. Gemessen hatte das wenig Wert: **38 von 43** Komponenten hatten
 * genau einen Nutzer, und **13 von 18** `requires`-Einträgen verlangten eine
 * Karte, die kein einziges Pflichtfeld hat — eine leere Karte trägt nichts.
 * Was mehrere Arten teilten, ist jetzt ein Obertyp; was einer gehörte, sind
 * ihre Felder.
 *
 * Gespeichert wird weiterhin eine Karte je Art (`Entity.components`), weil
 * genau das `hp` an der Kreatur von `hp` am Statblock unterscheidet, ohne
 * dass jemand eins von beiden umbenennen muss.
 */
export interface InterfaceDef {
  name: string;
  label?: string;
  /** Abstract interfaces are extended but never instantiated. */
  abstract?: boolean;
  extends?: string[];
  /** The fields this type records itself. Inherited ones come from `extends`. */
  schema?: ObjectSchema;
  /**
   * In welchen Bereich der Oberfläche diese Artikelart gehört: `world`,
   * `history`, `rules` oder `play`. Steht hier und nicht im Code, weil eine
   * neue Artikelart sonst eine Codeänderung bräuchte, um überhaupt
   * auffindbar zu sein — und das wäre genau die Sorte Ausnahme, die das
   * Rückgrat vermeidet. Ohne Angabe: taucht nur im Kompendium auf.
   *
   * Register und Kompendium sind **keine** Bereiche: das eine zeigt die
   * Zeilen, das andere alle Artikel ohne Rücksicht darauf, wo sie hingehören.
   */
  area?: 'world' | 'story' | 'rules' | 'play';
  /**
   * **Die Vorgabe der Sichtbarkeit dieser Art** (REQ-405): was ein Artikel
   * dieser Art sieht, wenn weder er selbst, noch eine Regel der Kampagne,
   * noch seine Ebene etwas sagt. Ein Statblock ist Werkzeug der Leitung,
   * eine Szene ihre Vorbereitung — darum `gm`, und eine Ebene mit der
   * Stufe „Released" lässt genau diese weg. Geerbt die `extends`-Kette
   * hoch wie `area`; ohne Angabe `public`.
   */
  defaultAudience?: 'public' | 'campaign' | 'players' | 'gm';
  /**
   * **Wann die Vorgabe nicht gilt** (REQ-405): hängt der Artikel über
   * diese Kante an einem Artikel dieser Arten, folgt er dessen Vorgabe —
   * der Statblock einer Spielerfigur ist so offen wie die Figur, mit
   * `through: 'follows'` auch der ihres Gefolges.
   */
  defaultAudienceExcept?: {
    relation: string;
    types: string[];
    /** Auch, wenn das Ziel über diese Kante einer solchen Art folgt — der Statblock eines Gefolgsmanns (`follows`). */
    through?: string;
  };
  /**
   * **Die Anordnung wohnt am Typ**, nicht an der Ansicht: eine Kreatur
   * ordnet ihre `full` anders als ein Rezept, und das steht bei der
   * Kreatur. Untertypen erben sie, bis einer etwas Eigenes sagt; sagt
   * niemand in der Kette etwas, gilt die Grundanordnung der Ansicht.
   *
   * Sie stand einmal an der Ansicht (`ViewDef.byInterface`). Wer wissen
   * wollte, wie eine Art gezeichnet wird, musste dafür drei Ansichten
   * aufmachen und in jeder nach ihr suchen.
   *
   * **Zwei Formen** (T-110, REQ-256): eine eigene Liste ersetzt, was die
   * Ansicht sonst zeichnet; `{ adjust }` nimmt die geerbte Anordnung — die
   * des nächsten Obertyps, der etwas sagt, sonst die der Ansicht — und
   * passt sie an (dazu, weg, umsortiert). Eine Anpassung bleibt richtig,
   * wenn die Ansicht sich ändert; eine Abschrift nicht.
   */
  views?: Record<string, TypeLayout>;
  /**
   * In welchem System die Masse dieser Artikelart dastehen. Wird wie `area`
   * die `extends`-Kette hoch geerbt; ohne Angabe gilt die Einstellung der
   * Kampagne. Eine Kreatur darf imperial bleiben, weil ihre Zahlen aus dem
   * Regelwerk kommen, während der Rest metrisch dasteht.
   */
  units?: 'imperial' | 'metric' | 'both';
  /**
   * **Wie ein geerbtes Feld hier heissen soll.** Eine Karte `Typ.feld` →
   * Beschriftung, aufgelöst die `extends`-Kette hoch wie `area` und
   * `units`: `Recipe` nennt `Time.duration` „Burn time", `Quest` nennt es
   * „Deadline", und sonst heisst es „Duration".
   *
   * Es ist **keine** zweite Feldliste: der Bestandteil bleibt einer, und
   * ein Feld, das morgen dazukommt, trägt seinen eigenen Namen, ohne dass
   * hier jemand nachzieht. Es steht hier und nicht am Bestandteil, weil
   * derselbe `Time.duration` bei einem Rezept etwas anderes meint als bei
   * einer Quest — den Bestandteil dafür zu verdoppeln wäre der teurere
   * Weg zum selben Satz.
   */
  titles?: Record<string, string>;
  /**
   * **Pflicht je Stand für diese Art** (T-425, E-177): `Typ.feld` oder
   * `edge:<Kantenart>` → `prepared`, `ready` oder `none` (hebt eine
   * geerbte Pflicht auf). Die `extends`-Kette hoch geerbt wie `titles`;
   * die genaueste Art gewinnt. Die Beschreibung muss an der Szene für
   * `ready` dastehen, an einer Regel nicht — ohne zweites Feld.
   */
  requiredFor?: Record<string, RequiredState | 'none'>;
  /**
   * **Wohin ein geerbtes Feld hier zeigen soll** (T-119): `Typ.feld` →
   * Ziel, aufgelöst die `extends`-Kette hoch wie `titles`. Eine Karte nennt
   * `Image.image` und bietet dort Kartenbilder an, jeder andere Artikel
   * allgemeine Bilder — derselbe Bestandteil, ein anderer Vorschlag.
   * Ersetzt das `target` des Feldes ganz; wie dort gilt nur `interfaces`
   * als Regel, `tags` und `where` schlagen vor.
   */
  targets?: Record<string, LinkTarget>;
  /**
   * **Wie ein Artikel dieser Art als Marker auf der Karte steht** (T-214):
   * Symbol, Symbol mit Namen, Bild oder Kurzansicht-Karte (`quick`).
   * Aufgelöst die `extends`-Kette hoch wie `units`; die Kartenart (an der
   * Kampagne), die Karte und der Marker selbst dürfen es überschreiben
   * (`markerViewOf`). Ohne Angabe: das Bild, sonst das Symbol.
   */
  markerView?: 'symbol' | 'name' | 'image' | 'card';
  /**
   * **Das Icon dieser Art** (T-461, REQ-460): ein Name aus dem Katalog
   * (`icons.ts`), die `extends`-Kette hoch geerbt wie `area` — eine Stadt
   * ist ein Ort und zeigt den Ort, bis sie etwas Eigenes sagt. Ein Artikel
   * darf es überschreiben (`Identity.icon`). Gelesen über `typeIcon` und
   * `iconOf`; ohne Angabe gibt es keines.
   */
  icon?: string;
}

/**
 * Eine Einheit als Registerzeile. Umgerechnet wird über die Grundeinheit
 * der Grösse: `base` sagt, wie viel eine davon darin ist — ein Fuss sind
 * 0,3048 Meter. Damit ist jede Umrechnung eine Division, und eine neue
 * Einheit ist ein Einfügen und keine Codeänderung.
 */
export interface UnitDef {
  /** Wie sie geschrieben wird: `ft`. */
  code: string;
  label: string;
  /** Was sie misst: `length`, `weight`, `volume`. */
  quantity: string;
  system: 'imperial' | 'metric';
  /** Wie viel eine Einheit davon in der Grundeinheit der Grösse ist. */
  base: number;
  /** Andere Schreibweisen, die im Text vorkommen: `feet`, `Fuss`, `'`. */
  aliases?: string[];
  /** Nachkommastellen beim Anzeigen. */
  decimals?: number;
}

/** A row of `relation_def`. */
export interface RelationDef {
  type: string;
  label: string;
  /** How the edge reads from its target. One edge, two labels (REQ-182). */
  inverseLabel: string;
  /**
   * **Was die Kante bedeutet**, ein Satz in beide Richtungen (T-111,
   * REQ-257): „A statblock belongs to one creature; the creature reads its
   * numbers from it." Was sie **bewirkt**, steht nicht hier, sondern wird
   * aus den Auswertern gerechnet (`edgeEffects`, `edges.ts`) — eine
   * behauptete Wirkung wäre am Tag des nächsten Umbaus falsch.
   */
  means?: string;
  /**
   * **Was die Kante bewirken soll und heute noch nicht bewirkt** (T-111).
   * Nur an Kanten, die eine Wirkung versprechen — `affects` mit `effect`,
   * `casts` mit `uses` —, aber von keinem Auswerter gelesen werden. Die
   * Oberfläche sagt dann „not evaluated yet"; liest sie ein Auswerter,
   * fällt die Angabe weg (ein Test prüft es).
   */
  intended?: string;
  /** Source interfaces; `*` for any. */
  from?: string[];
  /** Target interfaces; `*` for any, `same` for the source's own interface. */
  to?: string[];
  /** The target is deleted with the source. */
  owned?: boolean;
  cardinality?: 'one' | 'many';
  /**
   * **Pflicht erst für einen Stand** (T-425, E-180): der Artikel am
   * Anfang der Kante braucht mindestens eine, bevor er `prepared` bzw.
   * `ready` wird. Je Art überschreibbar mit `edge:<Kantenart>`.
   */
  requiredFor?: RequiredState;
  /**
   * **An welchem Ende diese Verbindung sich wie ein Feld liest** — `from`
   * oder `to`.
   *
   * Die Zahlen einer Kreatur stehen am Statblock, und der Statblock ist ein
   * eigener Artikel: austauschbar, wiederverwendbar, mit eigenem Namen. Für
   * die Kreatur ist er trotzdem kein Verweis auf etwas Fremdes, sondern der
   * Teil von ihr, der woanders wohnt. Genau das sagt diese Angabe: das
   * Register zeigt die Felder des anderen Typs am Typ mit an, und der
   * Artikel lässt sie **dort** bearbeiten, wo man ist, statt auf einen
   * zweiten Artikel zu springen.
   *
   * `belongsTo` steht `to`: die Kante geht vom Statblock zur Kreatur, und
   * die **Kreatur** ist das Ende, das ihn wie ein Feld liest. `carries`
   * steht `from`: dort geht sie von der Kreatur zum Inventar.
   *
   * **Nicht** für einen Verweis auf etwas, das für sich steht: ein Rezept
   * liefert einen Gegenstand, eine Begegnung wird auf einer Karte
   * gefochten — beide gäbe es auch ohne. Das Mass ist: **ohne das andere
   * wäre dieser Artikel unvollständig, und an seinem Ende liest es sich als
   * eines** — darum ist eine solche Kante `one`, an welchem Ende sie auch
   * liegt. Was dreissig Wachen gemeinsam haben, steht an einer Vorlage, aus
   * der jede ihre Instanz liest (`instanceOf`, `instance.ts`).
   */
  asField?: 'from' | 'to';
  /** When set, the edge renders as a composition section under this heading. */
  section?: string;
  props?: ObjectSchema;
  /**
   * **Als Filter in der Liste** (T-174), in beide Richtungen: von hier
   * („grants") und von drüben („granted by"). `false` nimmt die Kante aus
   * den Facetten, `{label, order}` benennt oder ordnet sie.
   */
  facet?: FacetHint;
}

/**
 * A Darstellungsstufe (facet, REQ-164): what a view shows, not what it may read.
 * Selection can only narrow — Access and Knowledge filter before layout.
 */
/** The kinds of element a view layout may hold. */
export type LayoutElementKind =
  | 'heading'
  | 'text'
  | 'fields'
  | 'prose'
  | 'description'
  | 'composed'
  /** Wer diesen Artikel zusammensetzt, nach Kreaturentyp (D51) — gerechnet. */
  | 'usedBy'
  | 'relations'
  | 'image'
  /**
   * **Was woanders wohnt, hier bearbeiten.** Die Felder der Artikel, die
   * über eine `asField`-Kante hängen — der Statblock einer Kreatur, das
   * Inventar einer Gruppe. Gezeichnet werden ihre eigenen Eingaben, die in
   * ihren eigenen Artikel schreiben; ein Verweis, auf den man springen
   * muss, um eine Zahl zu ändern, ist der Umweg, den niemand zweimal geht.
   */
  | 'linked'
  | 'knowledge'
  | 'map'
  /**
   * **Der Kopf der Spielerseite** (T-247): Trefferpunkte mit Betrag,
   * Vitals ↔ Spellcasting, Trefferwürfel, Plätze, Inspiration, Gold, die
   * Attribute und die Statuszeile. Steht über den Reitern.
   */
  | 'sheet'
  /** „Your turn" (T-247): alle Aktionen nach Aktionsart, gesperrte mit Grund. */
  | 'turn'
  /** Die Zauber einer Figur (T-246): Kopf, nach Grad, Listen, Lernweg. */
  | 'spells'
  /** Was die Kampagne einer Figur gezeigt hat (T-247): Handouts, Sitzungen, Quests … */
  | 'campaign'
  | 'inventory'
  | 'crafting'
  /** Die Waren eines Ladens mit ihren Preisen und deren Herkunft (T-129). */
  | 'wares'
  /** Stufe, Bonus, nächster Ausbau und Optionen eines Gebäudes (T-479). */
  | 'development'
  /** Die Gebäudezeilen einer Strasse (REQ-400): Stufe, Bonus, Besitzer, nächster Ausbau — vom Server gerechnet. */
  | 'buildings'
  /** Der Abend einer Taverne (REQ-400): Ansehen, Verpflegung, Unterhaltung, Erfolg — vom Server gerechnet. */
  | 'tavern'
  /** Was ein Wissen vereint, ausgeschrieben und gesiebt (T-287). */
  | 'knowledgeContents'
  /** Das Board selbst (REQ-401): am Board die Leinwand zum Lesen, mit „Edit" alle Werkzeuge an Ort und Stelle. */
  | 'board'
  /** Die Notizen eines Artikels (`Notes.note`, REQ-402) zum Schreiben an Ort und Stelle — „erste Gedanken" zu einer Sitzung. */
  | 'notes'
  | 'initiative'
  | 'quests'
  | 'timeline'
  | 'live'
  | 'table'
  | 'prep'
  | 'crawl'
  /** Die Reise einer Gruppe (T-350, REQ-170): Tag, Wache, Zehrung, „Wait a watch" und „Next node". */
  | 'travel'
  | 'standing'
  | 'stack'
  /**
   * **Wer an diesem Tisch sitzt** — die Konten mit ihrer Rolle in dieser
   * Kampagne und den Figuren, die sie führen. Die Angaben stehen am Konto
   * und in keinem Artikel; gezeichnet werden sie dort, wo man sie pflegt.
   */
  | 'members'
  /**
   * **Wie im Buch** (W2): ein Statblock, ein Zauber, ein Gegenstand, wie
   * sie im Regelbuch stehen — Kopfzeilen, die sechs Werte in einer Reihe,
   * die Abschnitte aus `composedOf`. Jedes zeichnet alle Felder seiner
   * Karten (`BOOK_CARDS` in `book.ts`); die Feldtabelle daneben nimmt sie
   * mit `except` heraus.
   */
  | 'statblock'
  | 'spell'
  | 'item'
  /**
   * **Die Form eines Gegenstands** (T-142): sein Raster fürs Kachelinventar
   * mit dem Bild darin, umschaltbar zwischen Raster und Zeilen, dazu die
   * Stapelgrösse; zum Malen für wer schreibt, Drehen und Spiegeln als
   * Vorschau, und „Adjust inventory image". Ohne `Item`-Karte nichts.
   */
  | 'shape'
  /**
   * **Die Kennzahlen** (T-206): Rüstungsklasse, Trefferpunkte, Bewegung,
   * Initiative, passive Wahrnehmung, Herausforderung als eine Reihe
   * Kacheln (`keyStats` in `book.ts`), dazu die Zustände einer Figur. An
   * einem Statblock aus ihm selbst, an einer Kreatur aus dem Statblock, der
   * über `belongsTo` an ihr hängt, mit ihrem Stand (`Vitals`). Der Ort ist
   * die Kurzansicht: Karte, Popup, Token.
   */
  | 'stats'
  /**
   * **Das Token** (T-297): am Statblock sein eigenes, an der Kreatur das
   * ihres Statblocks — so, wie es auf der Karte steht, mit „Adjust token"
   * für wer das Bild schreibt. Wo keins ist, zeichnet es nichts.
   */
  | 'token'
  /**
   * **Die Teile in ihrer Reihenfolge** (T-108, E14): was mit Rang an einem
   * Kapitel, einer Szene oder einem Arc hängt — Überschriften, Absätze,
   * Vorlesetexte, Verweise, Szenen —, gezeichnet wie im Buch. Wo nichts
   * hängt, zeichnet es nichts.
   */
  | 'parts'
  /**
   * **Die Regeloptionen** (T-190): nimmt die Felder, die `fields` nennt (an
   * der Kampagne ihre eigenen, `['Campaign']`), aus der Feldtabelle und
   * verweist auf den Reiter „Rules & options", wo sie nach Sorte und
   * erklärt stehen. Auf einem Blatt ohne Reiter stehen sie als Felder.
   */
  | 'rules'
  /**
   * **Die Leseansicht** (T-091, T-191): die Ebene als Buch — Inhaltsverzeichnis,
   * Suche, Kapitel am Stück, Lesestand je Konto; eine Gruppe als Regal ihrer
   * Bücher. Steht in `full` der Ebene; die Artikelseite zeichnet es über die
   * ganze Breite unter dem Kopf. Die Route `/read/:layer` gab es dafür
   * eigens und leitet jetzt hierher.
   */
  | 'reader'
  /**
   * **Der Inhalt einer Quelle** (T-189): an einer Ebene ihre Artikel nach
   * Art, jeder verlinkt, mit Häkchen, die die Wahl der laufenden Kampagne
   * zeigen und ändern — Ebene an oder aus, welche Arten, einzelne Artikel
   * (`activates`, `enables`, T-187); an einer Gruppe ihre Ebenen.
   */
  | 'contents'
  /**
   * **Die Klassenübersicht** (W6, T-191): Eckdaten, die Stufentabelle, die
   * Unterklassen zum Wählen und Vergleichen, die Merkmale nach Stufe — wie
   * 5e.tools. Nimmt Übungen und Wahlen aus der Feldtabelle (`BOOK_CARDS`).
   * Früher die Seite `/classes/:id`.
   */
  | 'classOverview'
  /**
   * **Die Übersicht einer Herkunft oder eines Hintergrunds** (T-166,
   * T-191): Eckdaten, Spielarten zum Umschalten und Vergleichen, Merkmale.
   * Früher die Seiten `/ancestries/:id` und `/backgrounds/:id`.
   */
  | 'originOverview'
  | 'tabs'
  /*
   * **Gestaltete Ansichten** (T-268, E-103): Behälter, die andere Elemente
   * in `children` tragen, und Werte, die über `path` auch Felder
   * verknüpfter Artikel zeigen. Gezeichnet von `nw-ansichtsbaum`; eine
   * Anordnung ohne sie zeichnet die Seite wie bisher.
   */
  /** Ein Abschnitt mit Überschrift (`text`) über seinen Kindern. */
  | 'section'
  /** Die Kinder nebeneinander, `columns` Spalten (0: so viele wie Kinder). */
  | 'columns'
  /** Die Werte als Kacheln: je Feld eine Kachel mit Beschriftung und Wert. */
  | 'tileGroup'
  /** Die Kinder nacheinander, eins auf einmal, mit ‹ › . */
  | 'carousel'
  /** Aufklappbar: `text` ist die Kopfzeile, `open` sagt, ob es offen anfängt. */
  | 'collapsible'
  /** Ein Feld als Zitat — die Stimme eines NSC, ein Motto. */
  | 'quote'
  /** Die Werte als Marken (Tags, Zustände, Eigenschaften). */
  | 'badges'
  /** Je Kante eine Zeile: Ziel und die Eigenschaften der Kante (`props`). */
  | 'edgeTable'
  /**
   * **Die Struktur** (T-341): Organigramm oder Beziehungsnetz vom Artikel
   * aus — Mitglieder, Teile, Herrschaft, Beziehungen mit ihren Marken —,
   * gerechnet am Server über das, was der Betrachter sieht
   * (`structure.ts`). Dasselbe wie die Kachel „Structure" auf dem Board.
   */
  | 'structure'
  /**
   * **Eine Sammlung** (T-425, REQ-430, E-142): die Artikel am Ende des
   * Pfads, jeder in der Ansicht **seiner eigenen** Art (`view`, je Zielart
   * `viewByType`) — als Kacheln (`quick`) oder Liste (`overview`), sortiert
   * und auf Wunsch nach Art gruppiert. Die Session zeigt so ihre Szenen und
   * Begegnungen; wer die Kurzansicht der Szene im Designer ändert, ändert
   * die Kacheln mit. Gesiebt hat der Server: es steht nur da, was der
   * Betrachter bekommt. „Table from edges" und die Liste „Contains" gehen
   * darin auf (Schnitt 3).
   */
  | 'collection'
  /**
   * **Ein geführter Ablauf** (T-425, REQ-440, E-176): jedes Kind ist eine
   * Seite, sein `text` ihr Titel. In einer Erfassungsmaske zeigt die
   * Bearbeitung eine Seite auf einmal mit Zurück und Weiter; wo man steht,
   * liest `currentStep` aus dem Befüllten. Gelesen stehen die Kinder
   * untereinander.
   */
  | 'steps'
  /**
   * **Der Charakter-Assistent** (T-425, REQ-433, E-169): in der Maske
   * `create` heisst es, dass „New article“ in den Assistenten führt; auf
   * einer Seite steht ein Verweis darauf.
   */
  | 'builder';

/**
 * One element of a view's layout. A view is an ordered list of these, so the
 * sequence is a statement in the registry rather than a side effect of
 * whatever the renderer happens to do first.
 *
 * Deliberately one shape with optional settings rather than a discriminated
 * union: these rows are hand-edited JSON, and a reader that has to cope with
 * a half-filled element anyway gains nothing from a type that promises the
 * element is complete.
 */
export interface LayoutElement {
  id: string;
  el: LayoutElementKind;
  /** `heading` and `text`. */
  text?: string;
  /** `fields`: `all` or a list of `Component` / `Component.field`. */
  fields?: 'all' | string[];
  /**
   * Was weggelassen wird — bei `fields` wie bei `prose`.
   *
   * Weil ein anderes Element desselben Layouts sie schon zeichnet (der
   * Bogen die Kampfwerte, die Feldtabelle den Rest), oder weil „alles
   * ausser den Geheimnissen" richtig bleiben soll, wenn ein neues Feld
   * dazukommt.
   *
   * In beiden Fällen dasselbe Argument: eine ausgeschriebene Liste ist am
   * Tag der nächsten Registerzeile falsch, und niemand merkt es — das Neue
   * steht einfach nirgends.
   */
  except?: string[];
  /** `fields`: 0 fits the width. */
  columns?: number;
  /**
   * `tabs`: benannte Gruppen desselben Layouts.
   *
   * Ein Charakterbogen ist keine Liste von Abschnitten untereinander — am
   * Tisch schaut man auf **einen** davon. Statt dafür eine Darstellungsstufe
   * je Reiter anzulegen (dann wären es wieder einundzwanzig), enthält ein
   * Element benannte Gruppen, und jede Gruppe ist ein gewöhnliches Layout.
   *
   * Was **über** den Reitern stehen bleiben soll, steht vor diesem Element
   * im selben Layout: der Vitalstreifen gehört dorthin, weil man ihn
   * braucht, ohne umzuschalten — dieselbe Regel wie bei der Initiative auf
   * dem Spieltisch.
   */
  tabs?: LayoutTab[];
  /**
   * **Nur, wenn der Artikel es sagt** (T-184, REQ-085). Ein Element mit
   * `when` steht nur an Artikeln, auf die es zutrifft — die Initiative an
   * einer Begegnung, die ein Kampf ist, das Rätsel an einem Rätsel.
   * Gelesen über `forArticle`; was ein ausgelassenes Element gezeichnet
   * hätte, nimmt ein späteres Element (`fields: 'all'`), also verschwindet
   * kein befülltes Feld.
   */
  when?: LayoutWhen;
  /**
   * **Was ein Behälter enthält** (T-268): `section`, `columns`,
   * `carousel`, `collapsible` tragen ihre Elemente hier — ein Baum statt
   * einer Liste. Reiter (`tabs`) bleiben, wie sie sind.
   */
  children?: LayoutElement[];
  /**
   * **Woher die Werte kommen** (T-268): ohne Pfad vom Artikel selbst, mit
   * Pfad von den Artikeln am Ende der Kanten — `shopkeeper › Shop › sells
   * › Item` ist `[{ relation: 'shopkeeper', dir: 'in' }, { relation:
   * 'sells' }]`. `fields` gilt dann an diesen Artikeln.
   */
  path?: ViewPathStep[];
  /** `edgeTable`: die Eigenschaften der letzten Kante, die als Spalten stehen. */
  props?: string[];
  /** `collapsible` und `collection` mit `show: 'expand'`: offen beim Öffnen der Seite. */
  open?: boolean;
  /** `reader`: wo die Werte stehen — am Rand rechts, unten oder gar nicht. */
  side?: 'right' | 'bottom' | 'none';
  /** `reader`: wo das Inhaltsverzeichnis steht — links, oben oder aus. */
  toc?: 'left' | 'top' | 'off';
  /** `structure`: welche Kanten (`STRUCTURE_EDGES`); leer heisst die Vorgabe. */
  edges?: string[];
  /** `structure`: wie viele Schritte vom Artikel. */
  depth?: number;
  /** `structure`: Baum (Organigramm) oder Netz. */
  layout?: 'tree' | 'net';
  /** `collection`: nur Artikel dieser Arten (die `extends`-Kette hoch); leer heisst jede. */
  types?: string[];
  /**
   * `collection`: Kacheln (Vorgabe), Liste, Tabelle (Spalten aus `fields`
   * und `props`) oder **aufklappbar** (`expand`, REQ-399): je Treffer eine
   * Zeile mit Namen, die aufgeklappt den Artikel selbst zeigt — in der
   * Vorgabe `full`, wie ein Kapitel im Buch. Geladen wird erst beim
   * Aufklappen; `open` klappt alle beim Öffnen der Seite auf.
   *
   * **`board`** (REQ-401): ein Board als Board, nicht als Bild — dieselbe
   * Leinwand wie unter `/boards/:id`, zum Lesen mit der Hand, auf Wunsch
   * mit allen Werkzeugen. **`flow`** (REQ-402): ein Ablauf — die Treffer
   * in der Reihenfolge an der Kante (`sort: { by: 'rank' }`), in Gruppen
   * (`groupBy: 'group'`), jeder mit seinen Notizen; wer Sitzung und Szene
   * schreibt, zieht sie in eine andere Reihenfolge.
   */
  show?: 'tiles' | 'list' | 'table' | 'expand' | 'board' | 'flow';
  /**
   * `collection`: woher die Treffer kommen — über den Pfad (Vorgabe), ein
   * Filter über alles Sichtbare, oder `members`: die Mitglieder des
   * Artikels selbst, wenn er eine Collection ist (Regel und `inCollection`).
   */
  source?: 'linked' | 'filter' | 'members';
  /** `collection` mit Quelle Filter: Marken, Feldbedingungen (`Typ.feld:Wert|Wert`) und Suchtext, wie im Kompendium. */
  filter?: { tags?: string[]; fields?: string[]; q?: string };
  /** `collection` mit Quelle Filter: höchstens so viele (Vorgabe 24). */
  limit?: number;
  /** `collection`: nur Kanten ohne `rank` — was mit Rang dasteht, zeigt der Lesefluss (`parts`). */
  unranked?: boolean;
  /**
   * `collection`: in welcher Ansicht jeder Treffer steht (eine Gruppe wie
   * `quick` oder eine eigene); ohne Angabe `quick` bei Kacheln, `overview`
   * in der Liste. Das Element wählt, nicht die Kante (E-172).
   */
  view?: string;
  /** `collection`: dieselbe Wahl je Zielart, gelesen die `extends`-Kette hoch. */
  viewByType?: Record<string, string>;
  /**
   * `collection`: `Time.sort` (Vorgabe, dann Nummer), `name`, `id`, ein Feld
   * `Typ.feld` oder `rank` — die Reihenfolge an der letzten Kante
   * (`partOf.props.rank`, REQ-402).
   */
  sort?: { by: string; desc?: boolean };
  /**
   * `collection`: nach Art gruppiert, je Art eine Überschrift — oder nach
   * der Gruppe an der letzten Kante (`group`, REQ-402: „Faction scenes").
   */
  groupBy?: 'type' | 'group';
  /**
   * **Einklappbar auf der Seite** (REQ-402): das Element steht auf der
   * Artikelseite in einem Bereich mit Titel (`text`), den man zuklappt;
   * der Stand gilt je Konto (`/api/me/prefs`, `fold`).
   */
  fold?: boolean;
  /**
   * **Die Position als Zahl** (T-425, E-168): wohin ein Element in der
   * zusammengesetzten Ansicht kommt. Ohne Angabe zählt die Reihenfolge
   * (10, 20, 30 …), also setzt `pos: 15` zwischen das erste und das
   * zweite. Gleiche Zahlen sind kein Fehler, sondern Reihenfolge (E-173).
   */
  pos?: number;
  /** Design (T-425, E-170 a): je Stelle ein Token — überschreibt die Vorgabe der Ansicht für diese Elementart. */
  style?: ElementStyle;
}

/**
 * **Ein Schritt über eine Kante** (T-268). `dir: 'out'` (Vorgabe) folgt
 * der Kante, wie sie gespeichert ist; `in` fragt die Gegenrichtung — die
 * Kante bleibt nur vorwärts gespeichert (CLAUDE.md), das Zurück ist eine
 * Abfrage. `type` engt die Artikel am Ende ein (die `extends`-Kette hoch).
 */
export interface ViewPathStep {
  /** Die Kantenart — oder mehrere (T-454): `['features', 'participates']`
   *  folgt jeder davon, und ein Artikel, der über zwei kommt, steht
   *  einmal. Gelesen wird über `stepRelations`, nie am Feld selbst. */
  relation: string | string[];
  dir?: 'out' | 'in';
  type?: string;
}

/**
 * **Wofür eine Ansicht gilt** (T-268, E-103). Alles Genannte muss
 * zutreffen. Wie genau sie ist, sagt, was dasteht: ein Artikel schlägt
 * eine Bedingung, eine Bedingung einen Typ, ein Typ die Ansicht ohne
 * Geltung (global) — `viewsFor` ordnet danach.
 */
export interface ViewApplies {
  /** Der Artikel ist einer dieser Typen (oder ein Untertyp). */
  types?: string[];
  /** Jede Bedingung muss gelten (`LayoutWhen`, auch Kanten in beide Richtungen). */
  where?: LayoutWhen[];
  /** Genau dieser Artikel. */
  article?: string;
}

/**
 * **Wann ein Element gilt** (T-184). Es gilt, sobald **eine** der Angaben
 * zutrifft: das Feld hält einen der Werte (`has`, ein Feld mit mehreren
 * Werten wie `Encounter.kind` genauso wie eines mit einem), das Feld ist
 * leer und `empty` sagt, dass leer zählt („nicht gesagt“ ist nicht
 * „nein“), oder der Artikel trägt eine Kante dieser Art (`relation`).
 * Eine Art ist eine Bedingung und keine eigene Zeile: ein Untertyp ohne
 * eigene Felder ist ein Wort (CLAUDE.md).
 */
export interface LayoutWhen {
  /**
   * Der Artikel ist von dieser Art (seine erste Art, `interfaces[0]`, oder
   * eine darin genannte). Die Kampagne steht an der Spielerfigur, nicht
   * an jedem NSC (T-247).
   */
  type?: string;
  /** `Typ.feld`, gelesen an der Karte des Typs. */
  field?: string;
  has?: string[];
  empty?: boolean;
  relation?: string;
  /**
   * Mit `relation`: die Kante muss auf einen dieser Artikel zeigen
   * (T-285) — „hat Herkunft Orc". Eine Unterart zählt mit, wenn der
   * Aufrufer ihre Reihe kennt (`subraceOf`, `whenHolds(…, lineOf)`).
   */
  to?: string[];
  /**
   * Eine Kante dieser Art **zeigt auf** den Artikel (T-268): „hat einen
   * Shop" ist `incoming: 'shopkeeper'`, denn die Kante steht am Shop.
   * Gelesen nur, wo der Aufrufer die Rückbezüge mitgibt.
   */
  incoming?: string;
}

/**
 * **Die Anordnung einer Ansicht, angepasst für eine Art** (T-110, REQ-256).
 *
 * Gelesen wird sie über die geerbte Anordnung (`layoutFor`): erst fällt
 * weg, was `drop` und `hide` nennen, dann kommt dazu, was `add` und
 * `extra` bringen, zuletzt stellt `order` um. Alles nach `id` bzw. nach
 * Eintrag (`Typ`, `Typ.feld`) — nie nach Position: eine Position stimmt
 * nur, bis jemand die Ansicht umstellt.
 */
export interface LayoutAdjust {
  /** Elemente der geerbten Anordnung, die hier wegfallen (nach `id`). */
  drop?: string[];
  /**
   * Einträge, die hier nicht erscheinen — `Typ` oder `Typ.feld`, in jedem
   * Element der Anordnung (sie werden zu dessen `except`).
   */
  hide?: string[];
  /** Was ein Element hier dazunimmt: Element-`id` → `Typ` / `Typ.feld`. */
  add?: Record<string, string[]>;
  /** Elemente, die nur hier stehen — hinten, bis `order` sie stellt. */
  extra?: LayoutElement[];
  /** Reihenfolge nach `id`; was nicht genannt ist, folgt in seiner bisherigen. */
  order?: string[];
}

/** Was eine Art für eine Ansicht sagt: eine eigene Anordnung oder eine Anpassung. */
export type TypeLayout = LayoutElement[] | { adjust: LayoutAdjust };

export interface LayoutTab {
  id: string;
  label: string;
  /** Leere Reiter zeichnet niemand: ein Reiter, der nichts zeigt, ist ein
   *  Knopf, der nichts tut. */
  layout: LayoutElement[];
}

export interface ViewDef {
  label: string;
  order?: number;
  /** `all`, `none`, or a list of `Component` / `Component.field` entries. */
  fields: 'all' | 'none' | string[];
  description?: boolean;
  /** Composition sections built from `section` relations. */
  composed?: boolean;
  /** The relations panel. */
  relations?: boolean;
  /** Per-reference variable bindings. */
  bindings?: boolean;
  image?: boolean;
  /**
   * Was diese Ansicht zeichnet, **solange keine Artikelart etwas Eigenes
   * sagt.** Die eigene Anordnung einer Art steht an der Art
   * (`InterfaceDef.views`); hier steht der Rückfall, damit eine neu
   * angelegte Art nicht mit einer leeren Seite anfängt.
   */
  layout?: LayoutElement[];
  /**
   * **Was kein Element nimmt, steht am Ende** (T-110). Die Artikelseite tat
   * das immer — ein Feld, das nur ein Element zeigt, das sie noch nicht
   * zeichnet, wäre sonst nirgends zu lesen. Jetzt sagt es die Ansicht:
   * `full` ja, die Karte nein.
   */
  rest?: boolean;
  /**
   * Leere Felder: `hide` (Vorgabe) lässt sie weg, `show` zeigt sie mit
   * „—" — auf einem Druckbogen will man sehen, was noch fehlt.
   */
  empty?: 'hide' | 'show';
  /**
   * **Die Gruppe** (T-268, E-103): der Ort, an dem diese Ansicht gilt —
   * `overview`, `quick`, `full`, `print` oder eine eigene. Ohne Angabe ist
   * der Schlüssel die Gruppe; die fünf Ansichten der Orte sind so ihre
   * eigene Gruppe, wie bisher.
   */
  group?: string;
  /** **Wofür sie gilt**; ohne Angabe für jeden Artikel (global). */
  applies?: ViewApplies;
  /**
   * **Wo diese Erfassungsmaske die Vorgabe ist** (T-462, REQ-461): eine
   * Ansicht in der Gruppe `createFull` steht zur Wahl, sobald mehrere für
   * eine Art gelten (`createForms`); welche vorgewählt ist, sagt der
   * Kontext — der Bereich der Seite (`world`, `play` …) oder die Art des
   * Artikels, von dem aus angelegt wird (`Encounter`). Ohne Angabe gilt
   * die erste in der Reihenfolge des Registers.
   */
  defaultIn?: string[];
  /**
   * **Ein Beitrag statt einer Ansicht** (T-425, E-168, REQ-434): legt sich
   * über die Ansicht seiner Gruppe, statt sie zu ersetzen — fügt Elemente
   * hinzu (auch mit Position `pos` und Bedingung `when`), nimmt weg,
   * stellt um. Geltung wie jede Ansicht (`applies`): ohne für alle Artikel,
   * mit Typ, Bedingung oder einem Artikel. Ein Beitrag ist keine Ansicht
   * zum Wählen; gezeichnet wird, was sich aus allen geltenden ergibt
   * (`composeView`).
   */
  adjust?: LayoutAdjust;
  /** Bei gleicher Genauigkeit gewinnt die höhere Priorität (E-173); ohne Angabe 0. */
  priority?: number;
  /** Design je Elementart (T-425, E-170 a): `section` → Kopf in `accent`. Ein Element darf je Stelle überschreiben. */
  styles?: Record<string, ElementStyle>;
}

/** Wofür ein Token gedacht ist — eine Fläche, ein Text, ein Akzent, eine Linie. */
export type TokenRole = 'surface' | 'text' | 'accent' | 'line';

/** Ein Design-Token (T-425, E-170 a). */
export interface TokenDef {
  label: string;
  role: TokenRole;
  /** Farbe im hellen Modus, `#rrggbb` (oder `rgba(…)`, dann ohne Kontrastprüfung). */
  light: string;
  /** Farbe im dunklen Modus. */
  dark: string;
  /** Ein Text oder Akzent: auf welcher Fläche er stehen soll (Vorgabe `paper`) — dagegen wird der Kontrast geprüft. */
  on?: string;
  description?: string;
}

/** Die benannten Stellen eines Elements, an denen ein Token stehen darf. */
export type TokenSlot = 'head' | 'surface' | 'frame' | 'text';
export type ElementStyle = Partial<Record<TokenSlot, string>>;

export interface Registry {
  interfaces: Record<string, InterfaceDef>;
  relations: Record<string, RelationDef>;
  /**
   * Aufzählungen, die mehrere Felder teilen — eine Liste von Wörtern mit
   * einem Namen. Ein Feld nennt sie über `enumRef`.
   *
   * Das ist dieselbe Sorte Zeile wie ein Typ: es steht im Register, es
   * gehört keinem Artikel, und wer die Liste ändert, ändert sie einmal.
   * Optional, weil ein Register ohne geteilte Aufzählung vollständig ist.
   */
  enums?: Record<string, EnumDef>;
  /**
   * **Design-Tokens** (T-425, REQ-437, E-170 a): benannte Farben mit Rolle,
   * Wert hell und dunkel. Ein Element nennt je Stelle ein Token
   * (`LayoutElement.style`), keine Farbe — so bleibt hell und dunkel
   * zusammen, und der Kontrast lässt sich prüfen.
   */
  tokens?: Record<string, TokenDef>;
  views: Record<string, ViewDef>;
  /** Einheiten und wie sie ineinander umgerechnet werden. */
  units: Record<string, UnitDef>;
  /** Campaign-wide defaults for {VAR} substitution — the last resort. */
  vars: Record<string, string>;
  /**
   * Campaign settings (REQ-043): a key-value store each area reads the keys
   * it knows from and ignores the rest. Deliberately untyped — a setting
   * that needs a schema before anyone can set it does not get set.
   */
  settings?: Record<string, string>;
}


/**
 * Eine Aufzählungszeile: ein Name und die Wörter, die er meint.
 *
 * Sie trägt keine Felder, also ist sie kein `InterfaceDef` — und sie ist
 * trotzdem ein Typ im Register: `Skill` hat ein Feld `ability`, und dessen
 * Typ ist `Ability`. Wer die sechs Wörter ändert, ändert sie hier.
 */
export interface EnumDef {
  name: string;
  label?: string;
  values: string[];
}

export interface RelationProps {
  /** Per-reference bindings for the target's {VAR} placeholders (REQ-174). */
  vars?: Record<string, string>;
  note?: string;
  menge?: number;
  [key: string]: unknown;
}

export interface Relation {
  id: string;
  type: string;
  to: EntityId;
  props?: RelationProps;
}

/** An article-local field, not yet promoted into the interface (REQ-181). */
export interface AdhocField {
  key: string;
  label: string;
  type: PropertyType;
  value: unknown;
}

export type ComponentValue = Record<string, unknown>;

export interface Entity {
  id: EntityId;
  /** Asserted interface membership — the `Typed` card, flattened. */
  interfaces: string[];
  name: string;
  /**
   * Die Feldwerte, gruppiert nach der Art, die sie erklärt. Die Gruppierung
   * ist kein Rest der alten Komponenten: sie hält `hp` an der Kreatur und
   * `hp` am Statblock auseinander, ohne dass eins von beiden einen Namen
   * bekommt, den niemand gewählt hätte.
   */
  components: Record<string, ComponentValue>;
  adhoc?: AdhocField[];
  /** Forward edges only. The reverse is always a query. */
  relations?: Relation[];
  createdAt?: string;
  updatedAt?: string;
  /**
   * **Die Revision des Artikels** (REQ-192): vom Server gezählt, je
   * Schreiben eins mehr. Wer schreibt, schickt die Revision mit, die er
   * gelesen hat; steht inzwischen eine andere da, wird nicht geschrieben,
   * sondern zusammengeführt (`mergeEntity`). Ohne sie darf nur angelegt
   * werden — ein Schreiben ohne gelesenen Stand gewänne sonst still.
   */
  revision?: number;
  /**
   * Nur gelesen, nie gespeichert: an einer Instanz, aus welcher Vorlage sie
   * liest und welche Felder (`Karte.feld`) von dort kommen. Der Server setzt
   * es beim Ausliefern; beim Schreiben fällt es weg (`EntitySchema` kennt
   * es nicht), und was gleich steht wie die Vorlage, fällt mit.
   */
  fromTemplate?: { template: EntityId; fields: string[] };
  /**
   * Nur gelesen, nie gespeichert (T-300, D8): an einem Stück mit
   * Enhancements der gerechnete Name, Preis, Seltenheit und Boni
   * (`enhanceItem`). Beim Schreiben fällt es weg wie `fromTemplate`.
   */
  enhanced?: EnhancedItem;
}

/** One edge seen from its target. */
export interface Backlink {
  from: Entity;
  relation: Relation;
  def: RelationDef;
}
