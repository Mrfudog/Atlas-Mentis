import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  CREATE_VIEWS,
  createMissingRequired,
  PLACE_VIEWS,
  TAB_NODE,
  adjustFrom,
  contributionFrom,
  duplicateElement,
  emptyHistory,
  historyPush,
  historyRedo,
  historyUndo,
  appliesHolds,
  appliesText,
  canMove,
  entityName,
  findElement,
  freeElementId,
  holdsChildren,
  insertElement,
  isAdjust,
  isContribution,
  isDesignedView,
  layoutFor,
  moveToElement,
  moveTree,
  ownLayout,
  patchElement,
  pathEndType,
  pathOptions,
  pasteElement,
  pathText,
  stepRelations,
  firstRelation,
  pickView,
  primaryInterface,
  tabsAsTree,
  treeAsTabs,
  usedTokens,
  typeChain,
  typeList,
  viewGroup,
  viewKeys,
  whenText,
  STRUCTURE_DEFAULT_EDGES,
  STRUCTURE_DEPTH,
  STRUCTURE_EDGES,
} from '@nw/model';
import type { ElementStyle, Entity, History, IncomingEdge, LayoutElement, TokenRole, TokenSlot, LayoutWhen, Registry, TreeMove, ViewApplies, ViewDef, ViewPathStep } from '@nw/model';
import { Bestand } from '../kern/bestand';
import { RegisterArbeit } from '../register/arbeit';
import { techName } from '../register/regeln';
import { RegVorschau } from '../register/vorschau';
import { Ansichtsbaum } from './baum';
import { GRUPPEN, ORTE, PALETTE, eintrag, eintragText, leistenGruppen } from './palette';
import { Ablage } from '../kern/ablage';
import { Werkzeugleiste, type LeistenAktion } from '../muster/werkzeugleiste';
import { anpassungLeer, ansichtsTeile, sagtEigenes } from './uebersicht';

/** Eine Zeile des Baums, flach gezeichnet mit Einzug. */
interface Zeile {
  el: LayoutElement;
  tiefe: number;
  icon: string;
  name: string;
  sum: string;
  kinder: number;
  zu: boolean;
}

/**
 * **Wohin gespeichert wird** (T-276, E-103) — die eine Frage beim
 * Speichern: die Ansicht selbst (jeder Artikel), der ganze Typ (eigene
 * Anordnung oder angepasst), diese gestaltete Ansicht, nur dieser Artikel,
 * oder eine neue Ansicht mit Bedingungen.
 */
/** Was der Designer in der Ablage ablegt (T-425). */
const ABLAGE_SORTE = 'layout-element';

export type Speichern = 'view' | 'type' | 'this' | 'article' | 'condition';

/** Was der Designer der Seite gibt, an der er gestaltet: den Entwurf, und wie er zu zeichnen ist. */
export interface AnsichtsEntwurf {
  /** Der Baum in gespeicherter Form (Reiter als `tabs`). */
  baum: LayoutElement[];
  /** Als gestaltete Ansicht (eigener Zeichner), sonst wie die Seite die Ansicht zeichnet. */
  gestaltet: boolean;
  /** Das Register, wie es mit dem Entwurf wäre — für die Seite und die Vorschau. */
  register: Registry | null;
}

/**
 * **Der Ansichtseditor** (T-268, T-276, E-103) — seit T-276 der einzige:
 * Registry › Views, „Design" an der Typseite und „Design this view" am
 * Artikel öffnen ihn. Eine Ansicht als Baum aus Elementen: Palette nach
 * Sorte, Struktur mit Einzug (← → ↑ ↓ ×, zuklappbar, Ziehen als Zusatz),
 * rechts Konfiguration und Werte des gewählten Elements (auch über Kanten),
 * oben die Vorschau an einem Beispielartikel.
 *
 * Was die alten Editoren konnten, steht hier: Name, Reihenfolge, `rest`,
 * `empty`, der Löschschutz der Ansichten der Orte (`PLACE_VIEWS`), die
 * Anordnung einer Art — eigene oder **angepasst** (nur die Abweichung,
 * `adjustFrom`) —, „Leave out", „Only when", Reiter und JSON.
 *
 * Gespeichert wird eine Registerzeile über `RegisterArbeit` (`views` oder
 * `interfaces`) — der Server prüft Recht und Form.
 */
@Component({
  selector: 'nw-ansichtsdesigner',
  imports: [RouterLink, Ansichtsbaum, RegVorschau, Werkzeugleiste],
  templateUrl: './designer.html',
  styleUrl: './designer.scss',
})
export class Ansichtsdesigner {
  /** Die Ansicht, die bearbeitet wird; `null` legt eine neue an. */
  readonly schluessel = input<string | null>(null);
  /** Der Typ, für den gestaltet wird (von der Typseite oder vom Artikel). */
  readonly typ = input<string | null>(null);
  /** Der Artikel, an dem gestaltet wird (Leiste am Artikel). */
  readonly beispiel = input<Entity | null>(null);
  readonly kompakt = input(false);
  /** Darf das Register ändern; sonst nur lesen. */
  readonly darf = input(true);
  /** Der Entwurf, sobald er sich ändert — die Artikelseite zeichnet ihn. */
  readonly entwurf = output<AnsichtsEntwurf>();
  /** Gespeichert (Schlüssel) oder verworfen (`null`). */
  readonly fertig = output<string | null>();
  /** Am Artikel: eine andere Ansicht gestalten — auch eine, die hier noch nicht gilt. */
  readonly wechsel = output<string>();

  protected readonly bestand = inject(Bestand);
  protected readonly arbeit = inject(RegisterArbeit);

  protected readonly palette = PALETTE;
  protected readonly gruppen = GRUPPEN;

  protected readonly label = signal('');
  protected readonly gruppe = signal('');
  protected readonly order = signal<number | null>(null);
  protected readonly rest = signal(false);
  protected readonly leer = signal(false);
  protected readonly geltung = signal<ViewApplies>({});
  /** Der Baum im Designer: Reiter als Knoten (`tabsAsTree`). */
  protected readonly baum = signal<LayoutElement[]>([]);
  protected readonly gewaehlt = signal<string | null>(null);
  /** Zugeklappte Unterbäume, nach Id. */
  protected readonly zu = signal<ReadonlySet<string>>(new Set());
  protected readonly speichernAls = signal<Speichern>('view');
  /** Für „jeder Artikel dieses Typs": welcher (T-318: vorgewählt der, von dem man kommt). */
  protected readonly zielTyp = signal('');
  /** Fest: die eigene Anordnung des Typs, auch wo eine Anpassung reichte — er folgt der
   *  allgemeinen Ansicht dann nicht mehr. Sonst wird angepasst, wo es geht (T-318). */
  protected readonly fest = signal(false);
  /** Die Suche in den Elementen (T-318): die Palette ist lang. */
  protected readonly elementSuche = signal('');
  /** Was eine Anpassung nie zeigt (`LayoutAdjust.hide`). */
  protected readonly versteckt = signal<string[]>([]);
  protected readonly wertSuche = signal('');
  /** Wohin „+ value" schreibt: in die Werte oder unter „Leave out". */
  protected readonly wertZiel = signal<'fields' | 'except'>('fields');
  protected readonly gezogen = signal<string | null>(null);
  /** Der Beispielartikel im Register — über die Suche gewählt. */
  protected readonly beispielId = signal<string | null>(null);
  protected readonly beispielSuche = signal('');
  protected readonly beispielTreffer = signal<{ id: string; name: string; type: string }[]>([]);
  /** Als Schicht speichern (T-425, E-168): hinzufügen, verschieben, ausblenden — der Rest folgt der Ansicht. */
  protected readonly alsSchicht = signal(true);
  protected readonly prioritaet = signal<number | null>(null);
  /** Was beim Beginnen im Baum stand: nur das kann eine Schicht wegnehmen — was andere Schichten
   *  bringen und hier nie zu sehen war, bleibt stehen. */
  private readonly startIds = signal<ReadonlySet<string>>(new Set());

  protected readonly reg = this.bestand.registry;
  private readonly regDa = computed(() => !!this.reg());
  protected readonly def = computed<ViewDef | undefined>(() => {
    const k = this.schluessel();
    return k ? this.reg()?.views[k] : undefined;
  });
  /** Eine gestaltete Ansicht (mit Gruppe oder Geltung), oder eine neue. */
  protected readonly gestaltet = computed(() => !this.schluessel() || isDesignedView(this.def()));
  /** Die Ansichten der Orte lassen sich umbauen, nicht löschen. */
  protected readonly ortsansicht = computed(() => (PLACE_VIEWS as readonly string[]).includes(this.schluessel() ?? ''));
  protected readonly ort = computed(() => {
    const k = this.schluessel();
    return k ? (ORTE[k] ?? (this.gestaltet() ? '' : 'Your own view: chosen on a board tile and when printing.')) : '';
  });
  /** Die geöffnete Zeile ist ein Beitrag (eine Schicht, E-168). */
  protected readonly istBeitrag = computed(() => isContribution(this.def()));
  /** Kann als Schicht gespeichert werden: die Gruppe ist eine Ortsansicht, nicht selbst gestaltet. */
  protected readonly schichtMoeglich = computed(() => {
    const d = this.reg()?.views[this.gruppe().trim()];
    if (!d || isDesignedView(d) || isContribution(d)) return false;
    return this.istBeitrag() || this.speichernAls() === 'article' || this.speichernAls() === 'condition';
  });
  protected readonly speichertSchicht = computed(() => this.schichtMoeglich() && (this.istBeitrag() || this.alsSchicht()));
  /** Gespeichert wird als gestaltete Ansicht (eigener Zeichner). */
  protected readonly alsGestaltet = computed(() => ['this', 'article', 'condition'].includes(this.speichernAls()));

  protected readonly alleAnsichten = computed(() => {
    const r = this.reg();
    return r ? viewKeys(r).map((k) => ({ key: k, label: r.views[k]?.label ?? k })) : [];
  });

  protected readonly probe = computed<Entity | null>(() => {
    const b = this.beispiel();
    if (b) return b;
    const id = this.beispielId();
    return id ? (this.bestand.voll().get(id) ?? null) : null;
  });
  protected readonly probeName = computed(() => {
    const e = this.probe();
    return e ? entityName(e) : '';
  });
  protected readonly probeRueck = computed<IncomingEdge[]>(() => {
    const e = this.probe();
    if (!e) return [];
    return (this.bestand.rueckbezuege().get(e.id) ?? []).map((b) => ({ type: b.relation.type, from: b.from.id, props: b.relation.props }));
  });
  protected readonly probeTyp = computed(() => {
    const e = this.probe();
    return e ? primaryInterface(e) : (this.typ() ?? this.geltung().types?.[0] ?? '');
  });
  /** Der Typ, bei dem der Entwurf anfängt — ein Name, damit ein neu geladener Artikel ihn nicht neu beginnt. */
  private readonly startTyp = computed(() => {
    const b = this.beispiel();
    return this.typ() ?? (b ? primaryInterface(b) : null);
  });
  /** Der Baum in gespeicherter Form — für den Zeichner gestalteter Ansichten. */
  protected readonly entwurfsBaum = computed(() => treeAsTabs(this.baum()));
  protected readonly gilt = computed(() => {
    const e = this.probe();
    const r = this.reg();
    return e && r && this.alsGestaltet() ? appliesHolds(r, this.geltung(), e, this.probeRueck()) : null;
  });

  constructor() {
    /* Eine andere Ansicht (oder ein anderer Typ) gewählt: der Entwurf fängt bei dem an, was dort gilt. */
    /* Nur Ansicht, Typ und „Register da" lösen das aus — nicht jede Änderung am Register:
       schreibt jemand anderes gleichzeitig (eine Mitleiterin, ein Token), bliebe sonst vom
       Entwurf und seinem Verlauf nichts übrig (T-425). */
    effect(() => {
      const k = this.schluessel();
      const t = this.startTyp();
      if (!this.regDa()) return;
      untracked(() => this.beginne(this.reg()!, k, t));
    });
    effect(() => this.entwurf.emit({ baum: this.entwurfsBaum(), gestaltet: this.alsGestaltet(), register: this.entwurfsRegister() }));
  }

  private beginne(r: Registry, k: string | null, t: string | null): void {
    const def = k ? r.views[k] : undefined;
    this.gewaehlt.set(null);
    this.zu.set(new Set());
    this.label.set(def?.label ?? 'New view');
    this.order.set(def?.order ?? null);
    this.rest.set(!!def?.rest);
    this.leer.set(def?.empty === 'show');
    this.versteckt.set([]);
    this.zielTyp.set(t ?? '');
    this.fest.set(false);
    this.alsSchicht.set(true);
    this.prioritaet.set(def?.priority ?? null);
    this.ansichtStile.set(structuredClone(def?.styles ?? {}));
    if (def && isContribution(def)) {
      /* Eine Schicht: der Baum ist, was mit ihr gezeichnet wird; gespeichert wird nur der Unterschied. */
      const g = viewGroup(k!, def);
      this.gruppe.set(g);
      this.geltung.set(structuredClone(def.applies ?? {}));
      this.versteckt.set([...(def.adjust?.hide ?? [])]);
      this.speichernAls.set('this');
      const typ = t ?? def.applies?.types?.[0] ?? '';
      const e = this.beispiel() ?? { id: def.applies?.article ?? '', name: '', interfaces: [typ], components: {} };
      this.setzeBaum(pickView(e, r, g, { force: k! }).layout);
      if (def.applies?.article && !this.beispiel()) this.waehleBeispiel(def.applies.article);
      return;
    }
    if (!def || isDesignedView(def)) {
      this.gruppe.set(def ? (def.group ?? k ?? '') : 'quick');
      this.geltung.set(structuredClone(def?.applies ?? (t ? { types: [t] } : {})));
      this.setzeBaum(def?.layout ?? []);
      this.speichernAls.set(def ? 'this' : this.beispiel() ? 'article' : 'condition');
      if (def?.applies?.article && !this.beispiel()) this.waehleBeispiel(def.applies.article);
      return;
    }
    /* Eine Ansicht ohne Geltung: was für diesen Typ gilt — von ihm, einem Obertyp oder der Ansicht.
       **Kommt man von einem Typ, ändert man diesen Typ** (T-318): vorgewählt ist er selbst,
       auch wenn er noch nichts Eigenes sagt — sonst landete die Änderung in der Ansicht und
       damit an jedem Artikel. */
    this.gruppe.set(k!);
    this.geltung.set(t ? { types: [t] } : {});
    if (t && r.interfaces[t]) {
      const eigen = r.interfaces[t]?.views?.[k!];
      this.zielTyp.set(t);
      this.fest.set(ownLayout(eigen) && !isAdjust(eigen));
      if (isAdjust(eigen)) this.versteckt.set([...(eigen.adjust.hide ?? [])]);
      this.speichernAls.set('type');
      this.setzeBaum(layoutFor(r, k!, t).layout);
    } else {
      this.speichernAls.set('view');
      this.setzeBaum(def.layout ?? []);
    }
  }

  private setzeBaum(layout: readonly LayoutElement[]): void {
    this.baum.set(tabsAsTree(structuredClone(layout as LayoutElement[])));
    this.verlauf.set(emptyHistory());
    this.startIds.set(new Set(layout.map((e) => e.id)));
  }

  // ------------------------------------------------------------ Schichten (T-425, E-168)

  /** Der Artikel, für den die Schicht gerechnet wird: das Beispiel, sonst ein Platzhalter des Typs. */
  private schichtArtikel(): Entity {
    return this.probe() ?? { id: this.geltung().article ?? '', name: '', interfaces: [this.probeTyp()], components: {} };
  }
  /** Was ohne diese Schicht gezeichnet würde — die Grundlage des Unterschieds. */
  protected readonly schichtBasis = computed(() => {
    const r = this.reg();
    if (!r || !this.speichertSchicht()) return null;
    const k = this.schluessel();
    const views = { ...r.views };
    if (k && this.istBeitrag()) delete views[k];
    return pickView(this.schichtArtikel(), { ...r, views }, this.gruppe().trim(), { incoming: this.probeRueck() });
  });
  /** Der Beitrag, wie er gespeichert würde. */
  protected readonly schichtAnpassung = computed(() => {
    const b = this.schichtBasis();
    if (!b) return null;
    const baum = treeAsTabs(this.baum());
    const im = new Set(baum.map((e) => e.id));
    const start = this.startIds();
    return contributionFrom(
      b.layout.filter((e) => im.has(e.id) || start.has(e.id)),
      b.positions,
      baum,
      this.versteckt(),
    );
  });
  private schichtZeile(applies: ViewApplies): ViewDef {
    const label = this.label().trim() || 'Overlay';
    const d: ViewDef = { label, fields: 'all', group: this.gruppe().trim(), adjust: this.schichtAnpassung() ?? {} };
    if (Object.keys(applies).length) d.applies = applies;
    if (this.prioritaet() !== null && this.prioritaet() !== 0) d.priority = this.prioritaet()!;
    return d;
  }
  /** Mit dem Entwurf als Schicht: Herkunft je Element und die Konflikte (E-173). */
  protected readonly schichtStand = computed(() => {
    const r = this.reg();
    const a = this.schichtAnpassung();
    if (!r || !a) return null;
    const k = this.istBeitrag() && this.schluessel() ? this.schluessel()! : '(this draft)';
    const geltung = this.geltungZumSpeichern();
    const zeile = this.schichtZeile(typeof geltung === 'string' ? {} : geltung);
    return pickView(this.schichtArtikel(), { ...r, views: { ...r.views, [k]: zeile } }, this.gruppe().trim(), { incoming: this.probeRueck(), force: k });
  });
  /** Die Schichten, aus denen ein Element kommt (ohne die Grundlage). */
  protected herkunft(id: string): string[] {
    const o = this.schichtStand()?.origin[id] ?? [];
    return o.filter((q) => !q.startsWith('type ') && !q.startsWith('view ')).map((q) => (q === '(this draft)' ? 'this overlay' : (this.reg()?.views[q]?.label ?? q)));
  }
  protected warnung(id: string): string | null {
    const c = this.schichtStand()?.conflicts.filter((x) => x.element === id) ?? [];
    if (!c.length) return null;
    const name = (q: string) => (q === '(this draft)' ? 'this overlay' : (this.reg()?.views[q]?.label ?? q));
    return c
      .map((x) =>
        x.kind === 'conflict'
          ? `Changed by ${x.sources.map(name).join(' and ')} — ${name(x.winner ?? '')} wins.`
          : `Shares position ${x.position} with ${x.sources.slice(1).map(name).join(', ')} — priority, then the more specific overlay, comes first.`,
      )
      .join(' ');
  }
  protected readonly konflikte = computed(() => this.schichtStand()?.conflicts ?? []);

  /**
   * **Eine Erfassungsmaske ohne Pflichtfeld** (T-425, REQ-432): welche
   * Pflichtfelder der Art die Maske `create`/`createFull` nicht nennt. Der
   * Dialog fragt sie trotzdem — die Warnung sagt nur, dass sie fehlen.
   */
  protected readonly maskeOhnePflicht = computed<string[]>(() => {
    const ort = this.gruppe() || this.schluessel() || '';
    const r = this.reg();
    const typ = this.zielTyp() || this.typ() || this.geltung().types?.[0] || '';
    if (!r || !typ || !(CREATE_VIEWS as readonly string[]).includes(ort)) return [];
    return createMissingRequired(r, typ, this.baum());
  });

  // ------------------------------------------------------------ Baum

  protected readonly zeilen = computed<Zeile[]>(() => {
    const raus: Zeile[] = [];
    const zu = this.zu();
    const geh = (l: readonly LayoutElement[], tiefe: number): void => {
      for (const el of l) {
        const p = eintrag(el.el);
        const kinder = el.children?.length ?? 0;
        raus.push({ el, tiefe, icon: p?.icon ?? '·', name: p?.name ?? el.el, sum: this.summe(el), kinder, zu: zu.has(el.id) });
        if (el.children && !zu.has(el.id)) geh(el.children, tiefe + 1);
      }
    };
    geh(this.baum(), 0);
    return raus;
  });

  private summe(el: LayoutElement): string {
    const r = this.reg();
    const teile: string[] = [];
    if (el.text) teile.push(`“${el.text}”`);
    if (el.path?.length) teile.push(pathText(el.path));
    if (Array.isArray(el.fields)) teile.push(el.fields.map((f) => eintragText(r, f)).join(', ') || 'nothing yet');
    else if (el.fields === 'all') teile.push('all fields');
    if (el.except?.length) teile.push(`but ${el.except.join(', ')}`);
    if (el.props?.length) teile.push(`edge: ${el.props.join(', ')}`);
    if (el.columns) teile.push(`${el.columns} columns`);
    if (el.when) teile.push(`only when ${whenText(el.when)}`);
    return teile.join(' · ');
  }

  protected readonly auswahl = computed(() => {
    const id = this.gewaehlt();
    return id ? (findElement(this.baum(), id) ?? null) : null;
  });

  protected dazu(el: string): void {
    if (!el) return;
    const p = eintrag(el);
    const neu: LayoutElement = { id: freeElementId(this.baum(), el), el: el as LayoutElement['el'] };
    if (p && holdsChildren(neu)) neu.children = [];
    if (el === 'section' || el === 'collapsible') neu.text = p?.name ?? '';
    if (el === 'tabs') neu.children = [{ id: freeElementId(this.baum(), 'tab'), el: 'tab' as LayoutElement['el'], text: 'Tab', children: [] }];
    /* Ein Ablauf beginnt mit einer Seite (REQ-440); weitere sind Abschnitte darin. */
    if (el === 'steps') neu.children = [{ id: freeElementId(this.baum(), 'section'), el: 'section', text: 'Step 1', children: [] }];
    if (el === 'prose') neu.fields = 'all';
    else if (p?.werte && el !== 'reader') neu.fields = [];
    this.aendere(insertElement(this.baum(), neu, this.gewaehlt()));
    this.gewaehlt.set(neu.id);
  }

  protected reiterDazu(): void {
    const el = this.auswahl();
    if (el?.el !== 'tabs') return;
    const neu: LayoutElement = { id: freeElementId(this.baum(), 'tab'), el: 'tab' as LayoutElement['el'], text: 'Tab', children: [] };
    this.aendere(insertElement(this.baum(), neu, el.id));
  }

  // ------------------------------------------------------------ Leiste (T-425, REQ-436, E-171)

  private readonly ablage = inject(Ablage);
  /** Die Gruppen der Leiste oben, zum Einfügen. */
  protected readonly leiste = leistenGruppen();
  /** Stände des Baums zum Rückgängigmachen — nur im Entwurf, gespeichert wird mit „Save". */
  protected readonly verlauf = signal<History<LayoutElement[]>>(emptyHistory());
  protected readonly kannRueck = computed(() => this.verlauf().past.length > 0);
  protected readonly kannVor = computed(() => this.verlauf().future.length > 0);
  protected readonly abgelegt = computed(() => {
    const a = this.ablage.stand();
    return a?.sorte === ABLAGE_SORTE ? a.name : null;
  });

  /** Jede Änderung am Baum geht hierdurch: der Stand davor kommt in den Verlauf. */
  private aendere(neu: LayoutElement[]): void {
    const vorher = this.baum();
    if (JSON.stringify(vorher) === JSON.stringify(neu)) return;
    this.verlauf.update((h) => historyPush(h, vorher));
    this.baum.set(neu);
  }

  protected rueckgaengig(): void {
    const u = historyUndo(this.verlauf(), this.baum());
    if (!u) return;
    this.verlauf.set(u.history);
    this.baum.set(u.state);
    if (this.gewaehlt() && !findElement(u.state, this.gewaehlt()!)) this.gewaehlt.set(null);
  }

  protected wiederholen(): void {
    const v = historyRedo(this.verlauf(), this.baum());
    if (!v) return;
    this.verlauf.set(v.history);
    this.baum.set(v.state);
    if (this.gewaehlt() && !findElement(v.state, this.gewaehlt()!)) this.gewaehlt.set(null);
  }

  protected kopieren(): void {
    const el = this.auswahl();
    if (el) this.ablage.nimm(ABLAGE_SORTE, el, this.elementName(el));
  }

  protected einfuegen(): void {
    const el = this.ablage.hole<LayoutElement>(ABLAGE_SORTE);
    if (!el || !this.darf()) return;
    const p = pasteElement(this.baum(), el, this.gewaehlt());
    this.aendere(p.tree);
    this.gewaehlt.set(p.id);
  }

  protected duplizieren(): void {
    const id = this.gewaehlt();
    if (!id || !this.darf()) return;
    const d = duplicateElement(this.baum(), id);
    if (!d.id) return;
    this.aendere(d.tree);
    this.gewaehlt.set(d.id);
  }

  /** Was die schwebende Leiste am gewählten Element anbietet — nur, was geht. */
  protected readonly kontextAktionen = computed<LeistenAktion[]>(() => {
    const id = this.gewaehlt();
    if (!id || !this.darf()) return [];
    const ops: [TreeMove, string, string][] = [
      ['up', '↑', 'Up'],
      ['down', '↓', 'Down'],
      ['into', '→', 'Into the container above'],
      ['out', '←', 'Out of the container'],
    ];
    return [
      ...ops.map(([op, icon, label]) => ({ id: op, icon, label, gesperrt: !this.kann(id, op), grund: this.kann(id, op) ? label : `${label}: not possible here` })),
      { id: 'duplicate', icon: '⧉', label: 'Duplicate' },
      { id: 'copy', icon: '⎘', label: 'Copy' },
      { id: 'remove', icon: '🗑', label: 'Remove' },
    ];
  });

  protected kontext(aktion: string): void {
    const id = this.gewaehlt();
    if (!id) return;
    if (aktion === 'duplicate') this.duplizieren();
    else if (aktion === 'copy') this.kopieren();
    else this.bewege(id, aktion as TreeMove);
  }

  /** Die Tasten des Designers: Rückgängig, Wiederholen, Kopieren, Einfügen, Duplizieren, Entfernen — nicht in Eingaben. */
  protected taste(ev: KeyboardEvent): void {
    const ziel = ev.target as HTMLElement | null;
    if (ziel && (ziel.closest('input, textarea, select, [contenteditable="true"]') || ziel.isContentEditable)) return;
    const mod = ev.ctrlKey || ev.metaKey;
    const k = ev.key.toLowerCase();
    let tat: (() => void) | null = null;
    if (mod && k === 'z' && !ev.shiftKey) tat = () => this.rueckgaengig();
    else if (mod && ((k === 'z' && ev.shiftKey) || k === 'y')) tat = () => this.wiederholen();
    else if (mod && k === 'c' && this.gewaehlt()) tat = () => this.kopieren();
    else if (mod && k === 'v' && this.abgelegt()) tat = () => this.einfuegen();
    else if (mod && k === 'd' && this.gewaehlt()) tat = () => this.duplizieren();
    else if ((ev.key === 'Delete' || ev.key === 'Backspace') && this.gewaehlt() && this.darf()) tat = () => this.bewege(this.gewaehlt()!, 'remove');
    else if (ev.key === 'Escape' && this.gewaehlt()) tat = () => this.gewaehlt.set(null);
    if (!tat) return;
    ev.preventDefault();
    tat();
  }

  // ------------------------------------------------------------ Design (T-425, REQ-437, E-170)

  /** Die Stellen eines Elements und welche Rollen dort passen. */
  protected readonly STELLEN: { slot: TokenSlot; label: string; roles: readonly TokenRole[] }[] = [
    { slot: 'head', label: 'Head', roles: ['text', 'accent'] },
    { slot: 'surface', label: 'Surface', roles: ['surface'] },
    { slot: 'frame', label: 'Frame', roles: ['line', 'accent'] },
    { slot: 'text', label: 'Text', roles: ['text', 'accent'] },
  ];
  /** Was die Ansicht je Elementart vorgibt (`ViewDef.styles`) — gespeichert mit der Ansicht. */
  protected readonly ansichtStile = signal<Record<string, ElementStyle>>({});

  protected tokenName(name: string): string {
    return this.reg()?.tokens?.[name]?.label ?? name;
  }

  /** Die Tokens für eine Stelle, die schon genutzten zuerst (E-170). */
  protected tokenWahl(slot: TokenSlot): { name: string; label: string; genutzt: boolean }[] {
    const rollen = this.STELLEN.find((x) => x.slot === slot)?.roles ?? [];
    const genutzt = new Set(usedTokens(treeAsTabs(this.baum()), { styles: this.ansichtStile() }));
    return Object.entries(this.reg()?.tokens ?? {})
      .filter(([, d]) => rollen.includes(d.role))
      .map(([name, d]) => ({ name, label: d.label, genutzt: genutzt.has(name) }))
      .sort((a, b) => +b.genutzt - +a.genutzt || a.label.localeCompare(b.label));
  }

  protected setzeStil(slot: TokenSlot, name: string): void {
    const el = this.auswahl();
    if (!el) return;
    const s: ElementStyle = { ...(el.style ?? {}) };
    if (name) s[slot] = name;
    else delete s[slot];
    this.setze({ style: Object.keys(s).length ? s : null });
  }

  /** Das Design dieses Elements gilt für jedes seiner Art in der Ansicht; es selbst sagt dann nichts mehr. */
  protected stilFuerAlle(el: LayoutElement): void {
    if (!el.style) return;
    const stil = { ...el.style };
    this.ansichtStile.update((m) => ({ ...m, [el.el]: stil }));
    this.setze({ style: null });
  }

  protected stilFuerAlleWeg(el: LayoutElement): void {
    this.ansichtStile.update((m) => {
      const n = { ...m };
      delete n[el.el];
      return n;
    });
  }

  /** Die Suche der Leiste: Treffer aus allen Gruppen. */
  protected readonly suchTreffer = computed(() => (this.elementSuche().trim() ? this.paletteGefiltert().flatMap((g) => g.items) : []));

  protected kann(id: string, op: TreeMove): boolean {
    return canMove(this.baum(), id, op);
  }

  protected bewege(id: string, op: TreeMove, ev?: Event): void {
    ev?.stopPropagation();
    this.aendere(moveTree(this.baum(), id, op));
    if (op === 'remove' && this.gewaehlt() === id) this.gewaehlt.set(null);
  }

  protected umklappen(id: string, ev?: Event): void {
    ev?.stopPropagation();
    const z = new Set(this.zu());
    if (z.has(id)) z.delete(id);
    else z.add(id);
    this.zu.set(z);
  }

  /** Ziehen: auf einen Behälter hinein, sonst dahinter. */
  protected fallen(ziel: LayoutElement, ev: DragEvent): void {
    ev.preventDefault();
    const id = this.gezogen();
    this.gezogen.set(null);
    if (!id) return;
    const vorher = this.baum();
    let neu = holdsChildren(ziel) ? moveToElement(vorher, id, ziel.id, 'into') : vorher;
    if (neu === vorher || JSON.stringify(neu) === JSON.stringify(vorher)) neu = moveToElement(vorher, id, ziel.id, 'after');
    this.aendere(neu);
  }

  /* Die Struktur (T-341): Kanten zum Ankreuzen, leer heisst die Vorgabe. */
  protected readonly STRUKTUR_KANTEN = STRUCTURE_EDGES;
  protected readonly STRUKTUR_TIEFE = STRUCTURE_DEPTH;
  protected strukturKanten(el: LayoutElement): readonly string[] {
    return el.edges?.length ? el.edges : STRUCTURE_DEFAULT_EDGES;
  }
  protected strukturKante(el: LayoutElement, type: string, an: boolean): void {
    const ist = this.strukturKanten(el).filter((t) => t !== type);
    const neu = an ? [...ist, type] : ist;
    this.setze({ edges: neu.length ? neu : null });
  }

  protected setze(patch: Partial<Record<keyof LayoutElement, unknown>>): void {
    const id = this.gewaehlt();
    if (id) this.aendere(patchElement(this.baum(), id, patch));
  }

  protected elementName(el: LayoutElement): string {
    return eintrag(el.el)?.name ?? el.el;
  }
  protected elementTip(el: LayoutElement): string {
    return eintrag(el.el)?.tip ?? '';
  }
  protected nurSeite(el: LayoutElement): boolean {
    /* „Linked article" mit Kante zeichnet auch der Baum (T-425). */
    if (el.el === 'linked' && el.path?.length) return false;
    return !!eintrag(el.el)?.seite;
  }
  protected nimmtWerte(el: LayoutElement): boolean {
    return el.el === 'linked' || !!eintrag(el.el)?.werte;
  }
  protected mitTitel(el: LayoutElement): boolean {
    return ['heading', 'text', 'section', 'collapsible', 'carousel', 'edgeTable', 'collection', 'linked', TAB_NODE].includes(el.el);
  }
  protected istReiter(el: LayoutElement): boolean {
    return (el.el as string) === TAB_NODE;
  }

  // ------------------------------------------------------------ Werte

  /** Die Art, an der die Werte des gewählten Elements gelesen werden — am Ende seines Pfads. */
  protected readonly endTyp = computed(() => {
    const el = this.auswahl();
    /* Eine Sammlung zeigt Felder ihrer Arten, nicht die des Artikels, an dem sie steht (T-425). */
    if (el?.el === 'collection' && el.types?.length) return el.types[0]!;
    return pathEndType(this.probeTyp(), el?.path);
  });
  protected readonly pfadText = computed(() => pathText(this.auswahl()?.path, this.probeTyp() || 'this article'));
  protected readonly weiter = computed(() => {
    const r = this.reg();
    const t = this.endTyp();
    return r && t ? pathOptions(r, t) : [];
  });

  /** Was als Wert dazukommen kann: je Typ der Kette die ganze Gruppe und jedes Feld. */
  protected readonly verfuegbar = computed(() => {
    const r = this.reg();
    const t = this.endTyp();
    const el = this.auswahl();
    if (!r || !el) return [];
    const schon = new Set(this.wertZiel() === 'fields' ? (Array.isArray(el.fields) ? el.fields : []) : (el.except ?? []));
    const q = this.wertSuche().trim().toLocaleLowerCase();
    /* Ohne Beispiel und ohne Typ: jeder Typ mit Feldern. */
    const typen = t ? typeChain(r, t) : typeList(r);
    const raus: { ref: string; von: string }[] = [];
    for (const typ of typen) {
      const props = Object.entries(r.interfaces[typ]?.schema?.properties ?? {});
      if (!props.length) continue;
      raus.push({ ref: typ, von: `all ${props.length} fields of ${r.interfaces[typ]?.label ?? typ} — new ones come by themselves` });
      for (const [key, prop] of props) raus.push({ ref: `${typ}.${key}`, von: prop.title ?? key });
    }
    return raus.filter((x) => !schon.has(x.ref) && (!q || x.ref.toLocaleLowerCase().includes(q) || x.von.toLocaleLowerCase().includes(q))).slice(0, 40);
  });

  protected wertDazu(ref: string): void {
    const el = this.auswahl();
    if (!el) return;
    if (this.wertZiel() === 'except') {
      this.setze({ except: [...new Set([...(el.except ?? []), ref])] });
      return;
    }
    const alt = Array.isArray(el.fields) ? el.fields : [];
    this.setze({ fields: [...alt, ref] });
  }
  protected wertWeg(ref: string): void {
    const el = this.auswahl();
    if (!el || !Array.isArray(el.fields)) return;
    this.setze({ fields: el.fields.filter((f) => f !== ref) });
  }
  protected wertFrueher(i: number): void {
    const el = this.auswahl();
    if (!el || !Array.isArray(el.fields) || i < 1) return;
    const f = [...el.fields];
    [f[i - 1], f[i]] = [f[i]!, f[i - 1]!];
    this.setze({ fields: f });
  }
  protected ausnahmeWeg(ref: string): void {
    const el = this.auswahl();
    const rest = (el?.except ?? []).filter((x) => x !== ref);
    this.setze({ except: rest.length ? rest : null });
  }
  protected alleFelder(an: boolean): void {
    this.setze({ fields: an ? 'all' : [] });
  }
  protected schritt(i: string): void {
    const o = this.weiter()[Number(i)];
    const el = this.auswahl();
    if (!o || !el) return;
    /* Ein neuer Schritt: die Werte gehören jetzt einer anderen Art. */
    this.setze({ path: [...(el.path ?? []), o.step], fields: [] });
  }
  protected schrittWeg(): void {
    const el = this.auswahl();
    if (!el?.path?.length) return;
    const p = el.path.slice(0, -1);
    this.setze({ path: p.length ? p : null, fields: [] });
  }

  // ------------------------------------------- mehrere Kantenarten je Schritt (T-454)

  /** Der letzte Schritt des Pfads — an ihm wird die Art dazugenommen oder weggelassen. */
  protected readonly letzterSchritt = computed<ViewPathStep | undefined>(() => {
    const p = this.auswahl()?.path;
    return p?.length ? p[p.length - 1] : undefined;
  });
  /** Die Kantenarten des letzten Schritts, mit Beschriftung. */
  protected readonly schrittArten = computed(() => {
    const s = this.letzterSchritt();
    const r = this.reg();
    return s ? stepRelations(s).map((relation) => ({ relation, label: r?.relations[relation]?.label ?? relation })) : [];
  });
  /**
   * Welche Arten der letzte Schritt noch dazunehmen kann: die Kanten, die
   * von der Art **vor** ihm in dieselbe Richtung gehen und noch nicht
   * dastehen. Wer über zwei Kanten kommt, steht einmal (`followPath`).
   */
  protected readonly auchUeber = computed(() => {
    const r = this.reg();
    const el = this.auswahl();
    const s = this.letzterSchritt();
    if (!r || !el?.path?.length || !s) return [];
    const davor = pathEndType(this.probeTyp(), el.path.slice(0, -1));
    if (!davor) return [];
    const da = new Set(stepRelations(s));
    const dir = s.dir ?? 'out';
    const raus = new Map<string, string>();
    for (const o of pathOptions(r, davor)) {
      const rel = firstRelation(o.step);
      if (!rel || (o.step.dir ?? 'out') !== dir || da.has(rel) || raus.has(rel)) continue;
      raus.set(rel, r.relations[rel]?.label ?? rel);
    }
    return [...raus].map(([relation, label]) => ({ relation, label }));
  });
  protected artDazu(relation: string): void {
    const el = this.auswahl();
    const s = this.letzterSchritt();
    if (!el?.path?.length || !s || !relation) return;
    const arten = stepRelations(s);
    if (arten.includes(relation)) return;
    this.setze({ path: [...el.path.slice(0, -1), { ...s, relation: [...arten, relation] }] });
  }
  protected artWeg(relation: string): void {
    const el = this.auswahl();
    const s = this.letzterSchritt();
    if (!el?.path?.length || !s) return;
    const rest = stepRelations(s).filter((x) => x !== relation);
    /* Die letzte Art geht nur mit dem Schritt (× am Pfad). */
    if (!rest.length) return;
    this.setze({ path: [...el.path.slice(0, -1), { ...s, relation: rest.length === 1 ? rest[0]! : rest }] });
  }

  /** Die Eigenschaften der Kanten des letzten Schritts — bei mehreren Arten alle zusammen. */
  protected kantenProps(): string[] {
    const letzte = this.letzterSchritt();
    const r = this.reg();
    if (!letzte || !r) return [];
    return [...new Set(stepRelations(letzte).flatMap((rel) => Object.keys(r.relations[rel]?.props?.properties ?? {})))];
  }
  protected propUmschalten(p: string): void {
    const el = this.auswahl();
    const alt = el?.props ?? [];
    this.setze({ props: alt.includes(p) ? alt.filter((x) => x !== p) : [...alt, p] });
  }

  // ------------------------------------------------------------ Collection (T-425)

  /** Die Ansichten, in denen ein Treffer stehen kann: die der Orte und jede eigene Gruppe. */
  protected readonly ansichtsGruppen = computed(() => {
    const r = this.reg();
    const eigene = r ? Object.entries(r.views).map(([k, d]) => viewGroup(k, d)) : [];
    return [...new Set<string>([...GRUPPEN, ...eigene])];
  });
  /** Die Ordnungen, die man wählt; ein Feld `Typ.feld` tippt man. */
  protected readonly SORTIERUNGEN = ['Time.sort', 'name', 'id', 'rank'] as const;
  protected sammlungArten(el: LayoutElement): string {
    return (el.types ?? []).join(', ');
  }
  protected setzeArten(text: string): void {
    const arten = this.liste(text);
    this.setze({ types: arten?.length ? arten : null });
  }
  /** Der Filter einer Sammlung (T-425): Marken und Feldbedingungen als Liste, Text als Wort. */
  protected setzeFilter(teil: 'tags' | 'fields' | 'q', text: string): void {
    const el = this.auswahl();
    if (!el) return;
    const f: NonNullable<LayoutElement['filter']> = { ...(el.filter ?? {}) };
    if (teil === 'q') {
      if (text.trim()) f.q = text.trim();
      else delete f.q;
    } else {
      const l = this.liste(text);
      if (l?.length) f[teil] = l;
      else delete f[teil];
    }
    this.setze({ filter: Object.keys(f).length ? f : null });
  }
  protected setzeSortierung(by: string, desc: boolean): void {
    const b = by.trim();
    this.setze({ sort: !b || (b === 'Time.sort' && !desc) ? null : { by: b, ...(desc ? { desc: true } : {}) } });
  }

  /** „Only when" (T-184): leer heisst immer. */
  protected wennSetzen(teil: Partial<LayoutWhen>): void {
    const el = this.auswahl();
    if (!el) return;
    const w: LayoutWhen = { ...(el.when ?? {}), ...teil };
    for (const k of Object.keys(w) as (keyof LayoutWhen)[]) if (w[k] === undefined || w[k] === '') delete w[k];
    this.setze({ when: Object.keys(w).length ? w : null });
  }
  protected liste(text: string): string[] | undefined {
    const l = text.split(',').map((x) => x.trim()).filter(Boolean);
    return l.length ? l : undefined;
  }

  // ------------------------------------------------------------ Geltung

  protected readonly alleTypen = computed(() => {
    const r = this.reg();
    return r ? typeList(r).filter((t) => !r.interfaces[t]?.abstract) : [];
  });
  /** Die Typen, an denen eine Anordnung stehen kann — auch geteilte Obertypen. */
  protected readonly anordnungsTypen = computed(() => {
    const r = this.reg();
    const t = this.probeTyp();
    return r ? (t ? typeChain(r, t) : typeList(r)) : [];
  });
  protected readonly alleKanten = computed(() =>
    Object.values(this.reg()?.relations ?? {})
      .map((d) => ({ type: d.type, label: d.label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'en')),
  );
  protected readonly geltungText = computed(() => {
    if (this.speichernAls() === 'view') return 'every article (the view itself)';
    if (this.speichernAls() === 'type') return `every article of ${this.typLabel(this.zielTyp())} and its subtypes`;
    if (this.speichernAls() === 'article') return `only ${this.probeName()}`;
    return appliesText(this.geltung(), (id) => this.bestand.name()(id));
  });
  protected typLabel(t: string): string {
    return this.reg()?.interfaces[t]?.label ?? t;
  }

  protected typDazu(t: string): void {
    if (!t) return;
    const g = this.geltung();
    this.geltung.set({ ...g, types: [...new Set([...(g.types ?? []), t])] });
  }
  protected typWeg(t: string): void {
    const g = { ...this.geltung() };
    g.types = (g.types ?? []).filter((x) => x !== t);
    if (!g.types.length) delete g.types;
    this.geltung.set(g);
  }
  protected bedingungDazu(): void {
    const g = this.geltung();
    this.geltung.set({ ...g, where: [...(g.where ?? []), { incoming: '' }] });
  }
  protected bedingungSetzen(i: number, art: string, wert: string, werte = ''): void {
    const g = structuredClone(this.geltung());
    const w: LayoutWhen =
      art === 'field'
        ? { field: wert, ...(werte.trim() ? { has: werte.split(',').map((x) => x.trim()).filter(Boolean) } : {}) }
        : art === 'relation'
          ? { relation: wert }
          : { incoming: wert };
    (g.where ??= [])[i] = w;
    this.geltung.set(g);
  }
  protected bedingungWeg(i: number): void {
    const g = structuredClone(this.geltung());
    g.where = (g.where ?? []).filter((_, j) => j !== i);
    if (!g.where.length) delete g.where;
    this.geltung.set(g);
  }
  protected bedingungsArt(w: LayoutWhen): string {
    return w.field !== undefined ? 'field' : w.relation !== undefined ? 'relation' : 'incoming';
  }
  protected artikelWeg(): void {
    const g = { ...this.geltung() };
    delete g.article;
    this.geltung.set(g);
  }
  protected readonly felderDerTypen = computed(() => {
    const r = this.reg();
    if (!r) return [];
    const typen = this.geltung().types?.length ? this.geltung().types! : this.probeTyp() ? [this.probeTyp()] : [];
    const raus = new Set<string>();
    for (const t of typen) for (const c of typeChain(r, t)) for (const k of Object.keys(r.interfaces[c]?.schema?.properties ?? {})) raus.add(`${c}.${k}`);
    return [...raus].sort();
  });
  protected versteckDazu(ref: string): void {
    if (ref) this.versteckt.update((v) => [...new Set([...v, ref])]);
  }
  protected versteckWeg(ref: string): void {
    this.versteckt.update((v) => v.filter((x) => x !== ref));
  }

  // ------------------------------------------------------------ Entwurf

  /** Die geerbte Anordnung des Zieltyps — ohne seine eigene Zeile; die Grundlage einer Anpassung. */
  private basisFuer(r: Registry, key: string, typ: string): LayoutElement[] {
    const d = r.interfaces[typ];
    if (!d) return [];
    const views = { ...(d.views ?? {}) };
    delete views[key];
    return layoutFor({ ...r, interfaces: { ...r.interfaces, [typ]: { ...d, views } } }, key, typ).layout;
  }

  /** Die Anpassung des Entwurfs, oder `null`, wenn er sich so nicht sagen lässt (oder fest gespeichert wird). */
  protected readonly anpassung = computed(() => {
    const r = this.reg();
    const k = this.schluessel();
    const t = this.zielTyp();
    if (!r || !k || !t || this.speichernAls() !== 'type' || this.fest()) return null;
    return adjustFrom(this.basisFuer(r, k, t), treeAsTabs(this.baum()), this.versteckt());
  });
  /** Wie der Typ gespeichert wird — gesagt, nicht gefragt (T-318): angepasst, wo es geht. */
  protected readonly speicherArt = computed<'adjust' | 'own' | 'general'>(() => {
    const a = this.anpassung();
    if (!a) return 'own';
    return anpassungLeer(a) ? 'general' : 'adjust';
  });
  /** Sagt der Zieltyp für diese Ansicht schon Eigenes? Dann gibt es „Use the general view". */
  protected readonly zielHatEigenes = computed(() => {
    const k = this.schluessel();
    return !!k && sagtEigenes(this.reg()?.interfaces[this.zielTyp()]?.views?.[k]);
  });
  /** Was in dieser Ansicht gilt (T-318): allgemein, je Typ, gestaltete ihrer Gruppe. */
  protected readonly teile = computed(() => {
    const r = this.reg();
    const k = this.schluessel();
    if (!r || !k || this.gestaltet()) return [];
    return ansichtsTeile(r, k, (id) => this.bestand.name()(id));
  });
  /** Die Palette nach der Suche (T-318): Name, Element und Erklärung. */
  protected readonly paletteGefiltert = computed(() => {
    const q = this.elementSuche().trim().toLocaleLowerCase();
    if (!q) return this.palette;
    return this.palette
      .map((g) => ({ ...g, items: g.items.filter((p) => [p.name, p.el, p.tip].some((x) => x?.toLocaleLowerCase().includes(q))) }))
      .filter((g) => g.items.length);
  });

  /** Die Ansichtszeile, wie sie mit dem Entwurf wäre (Name, Reihenfolge, Rest, leere Felder). */
  private zeileAusEntwurf(basis: ViewDef | undefined): ViewDef {
    const d: ViewDef = { ...(basis ? structuredClone(basis) : { fields: 'all' as const }), label: this.label().trim() || basis?.label || 'View' };
    if (this.order() !== null) d.order = this.order()!;
    if (this.rest()) d.rest = true;
    else delete d.rest;
    if (this.leer()) d.empty = 'show';
    else delete d.empty;
    /* Das Design je Elementart (E-170) gehört der Ansicht selbst. */
    const stile = this.ansichtStile();
    if (Object.keys(stile).length) d.styles = structuredClone(stile);
    else delete d.styles;
    return d;
  }

  /** Das Register, wie es mit dem Entwurf wäre — die Vorschau und die Seite am Artikel zeichnen daraus. */
  protected readonly entwurfsRegister = computed<Registry | null>(() => {
    const r = this.reg();
    const k = this.schluessel();
    if (!r || !k || this.alsGestaltet()) return r;
    const layout = treeAsTabs(this.baum());
    if (this.speichernAls() === 'view') return { ...r, views: { ...r.views, [k]: { ...this.zeileAusEntwurf(r.views[k]), layout } } };
    const t = this.zielTyp();
    const d = r.interfaces[t];
    if (!d) return r;
    const a = this.anpassung();
    const wert = a ? { adjust: a } : layout;
    return { ...r, interfaces: { ...r.interfaces, [t]: { ...d, views: { ...(d.views ?? {}), [k]: wert } } } };
  });

  protected readonly json = computed(() => JSON.stringify(treeAsTabs(this.baum()), null, 2));
  protected jsonSetzen(text: string): void {
    let w: unknown;
    try {
      w = JSON.parse(text);
    } catch {
      this.arbeit.fehler.set('The arrangement is not valid JSON.');
      return;
    }
    if (!Array.isArray(w)) {
      this.arbeit.fehler.set('An arrangement is a list of elements [ … ].');
      return;
    }
    this.aendere(tabsAsTree(w as LayoutElement[]));
  }

  // ------------------------------------------------------------ Beispiel

  protected async sucheBeispiel(q: string): Promise<void> {
    this.beispielSuche.set(q);
    if (q.trim().length < 2) {
      this.beispielTreffer.set([]);
      return;
    }
    try {
      const l = await this.bestand.liste({ q, limit: 8, type: this.typ() ?? this.geltung().types?.[0] });
      this.beispielTreffer.set(l.rows.map((z) => ({ id: z.id, name: z.name, type: z.type })));
    } catch {
      this.beispielTreffer.set([]);
    }
  }
  protected waehleBeispiel(id: string): void {
    this.beispielId.set(id);
    this.beispielTreffer.set([]);
    void this.bestand.oeffnen(id, false, true);
  }

  // ------------------------------------------------------------ Speichern

  protected async speichern(): Promise<void> {
    const r = this.reg();
    if (!r || !this.darf()) return;
    const als = this.speichernAls();
    const k = this.schluessel();
    const layout = treeAsTabs(this.baum());
    if (als === 'view' && k) {
      const zeile = { ...this.zeileAusEntwurf(r.views[k]), layout };
      const ok = await this.arbeit.aendern('views', (views) => {
        if (!views[k]) return `There is no view ${k}.`;
        views[k] = zeile;
        return undefined;
      });
      if (ok) this.fertig.emit(k);
      return;
    }
    if (als === 'type' && k) {
      const t = this.zielTyp();
      /* Angepasst, wo es geht; was eine Anpassung nicht sagen kann (ein Element in einen
         Behälter verschoben, anders eingestellt), wird die eigene Anordnung (T-318). */
      const a = this.anpassung();
      const wert = a ? { adjust: a } : layout;
      const ok = await this.arbeit.aendern('interfaces', (ifs) => {
        const d = ifs[t];
        if (!d) return `There is no type ${t}.`;
        const v = { ...(d.views ?? {}) };
        if (sagtEigenes(wert)) v[k] = wert;
        else delete v[k];
        if (Object.keys(v).length) d.views = v;
        else delete d.views;
        return undefined;
      });
      if (ok) this.fertig.emit(k);
      return;
    }
    const probe = this.probe();
    const applies = this.geltungZumSpeichern();
    if (typeof applies === 'string') {
      this.arbeit.fehler.set(applies);
      return;
    }
    if (this.speichertSchicht()) {
      /* Eine Schicht (E-168): nur der Unterschied, unter ihrer Gruppe. */
      const zeile = this.schichtZeile(applies);
      const schluessel =
        als === 'this' && k ? k : techName(als === 'article' && probe ? `${zeile.label} ${entityName(probe)}` : zeile.label, r.views, true);
      if (als === 'article' && probe && !zeile.label.includes(entityName(probe))) zeile.label = `${zeile.label} · ${entityName(probe)}`;
      const vorher = als === 'this' && k ? r.views[k] : undefined;
      if (vorher?.order !== undefined) zeile.order = vorher.order;
      const ok = await this.arbeit.aendern('views', (views) => {
        zeile.order ??= Math.max(0, ...Object.values(views).map((v) => v.order ?? 0)) + 1;
        views[schluessel] = zeile;
      });
      if (ok) this.fertig.emit(schluessel);
      return;
    }
    const label = this.label().trim() || 'View';
    const gruppe = this.gruppe().trim() || techName(label, {}, true);
    let key = k;
    if (als !== 'this' || !key) key = techName(als === 'article' && probe ? `${label} ${entityName(probe)}` : label, r.views, true);
    const basis = als === 'this' && this.def() ? this.def() : k ? r.views[k] : undefined;
    const def: ViewDef = {
      ...this.zeileAusEntwurf(basis),
      label: als === 'article' && probe && !label.includes(entityName(probe)) ? `${label} · ${entityName(probe)}` : label,
      group: gruppe,
      applies,
      layout,
    };
    if (als !== 'this') delete def.order;
    const fest = key;
    const ok = await this.arbeit.aendern('views', (views) => {
      def.order ??= Math.max(0, ...Object.values(views).map((v) => v.order ?? 0)) + 1;
      views[fest] = def;
    });
    if (ok) this.fertig.emit(fest);
  }

  /** Die Geltung, wie sie gespeichert würde — oder was fehlt. */
  private geltungZumSpeichern(): ViewApplies | string {
    const als = this.speichernAls();
    const probe = this.probe();
    let applies: ViewApplies = structuredClone(this.geltung());
    if (als === 'article') {
      if (!probe) return 'Pick an article first.';
      applies = { types: [primaryInterface(probe)], article: probe.id };
    } else if (als === 'condition') {
      delete applies.article;
    }
    applies.where = (applies.where ?? []).filter((w) => w.field || w.relation || w.incoming);
    if (!applies.where.length) delete applies.where;
    if (!applies.types?.length) delete applies.types;
    return applies;
  }

  /** Der Typ folgt wieder der allgemeinen Ansicht (T-318): seine Zeile für sie geht. */
  protected allgemeinWieder(): void {
    const k = this.schluessel();
    const t = this.zielTyp();
    if (!k || !t || !this.darf()) return;
    this.arbeit.fragen({
      titel: `Use the general ${this.def()?.label ?? k} view for ${this.typLabel(t)}?`,
      text: [`What ${this.typLabel(t)} says for this view goes; its articles show the general view (or what a parent type says) again.`],
      ja: 'Use the general view',
      tun: async () => {
        const ok = await this.arbeit.aendern('interfaces', (ifs) => {
          const d = ifs[t];
          if (!d?.views) return undefined;
          delete d.views[k];
          if (!Object.keys(d.views).length) delete d.views;
          return undefined;
        });
        if (ok) this.fertig.emit(k);
      },
    });
  }

  /** Löschen: nie eine Ansicht der Orte; mit ihr gehen die Anordnungen der Arten für sie. */
  protected loeschen(): void {
    const k = this.schluessel();
    const r = this.reg();
    if (!k || !r || this.ortsansicht() || !this.darf()) return;
    const arten = typeList(r).filter((t) => ownLayout(r.interfaces[t]?.views?.[k]));
    this.arbeit.fragen({
      titel: `Delete the view ${this.def()?.label ?? k}?`,
      text: [
        arten.length ? `${arten.length} type(s) say their own for it (${arten.map((a) => this.typLabel(a)).join(', ')}); that goes too.` : 'No type says its own for it.',
        'Board tiles that chose it show the quick view again.',
      ],
      ja: 'Delete',
      tun: async () => {
        if (arten.length) {
          const ok = await this.arbeit.aendern('interfaces', (ifs) => {
            for (const a of arten) {
              const d = ifs[a];
              if (!d?.views) continue;
              delete d.views[k];
              if (!Object.keys(d.views).length) delete d.views;
            }
          });
          if (!ok) return;
        }
        const ok = await this.arbeit.aendern('views', (views) => {
          delete views[k];
        });
        if (ok) this.fertig.emit(null);
      },
    });
  }

  protected istListe(x: unknown): x is string[] {
    return Array.isArray(x);
  }
  protected text(r: string): string {
    return eintragText(this.reg(), r);
  }

  protected optionWert(ev: Event): string {
    return (ev.target as HTMLSelectElement | HTMLInputElement).value;
  }
}
