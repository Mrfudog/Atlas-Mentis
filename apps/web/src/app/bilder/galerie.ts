import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  LAYER_REF,
  TAG_REF,
  describeAsset,
  facetTerms,
  facetValues,
  filterChips,
  filterDefs,
  imageFileProblem,
  parseFacetTerms,
  toggleFacetValue,
  withFacet,
  type FacetMap,
  type FilterChip,
} from '@nw/model';
import { Filterleiste } from '../muster/filterleiste';
import { Api, ApiError, type BulkAntwort, type Liste, type BildZuordnung, type ListenZeile, type SchreibOption } from '../kern/api';
import { Wahl } from '../artikel/wahl';
import type { Feldfilter } from '../kern/filter';
import { Zeitfilter } from '../artikel/zeitfilter';
import { KurzLink } from '../kern/kurzansicht';
import { Loeschen } from '../kern/loeschen';
import { Stapel } from '../kern/stapel';
import { Session } from '../kern/session';
import { Bild, klassenName } from '../artikel/bild';

const KLASSE = 'Asset.kind';
const BLATT = 60;

/** Eine Datei beim Hochladen: wartet, läuft, ist oben oder scheiterte — mit dem Grund. */
export interface Hochladung {
  name: string;
  stand: 'waiting' | 'uploading' | 'done' | 'failed';
  fehler?: string;
  id?: string;
  datei: File;
}

/**
 * **Warum eine Datei nicht hochging**, als Satz, der sagt, was zu tun ist
 * (Grundanforderung 4). Ein `TypeError` aus `fetch` heisst: die Datei war
 * nicht lesbar oder die Verbindung riss — bei OneDrive meist eine Datei,
 * die nur online liegt.
 */
export function hochladeFehler(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 413) return 'Too large — save it smaller (under the upload limit) and try again.';
    if (e.status === 415) return 'Not an image the server can read — save it as JPEG or PNG and try again.';
    if (e.status === 401) return 'You were signed out — sign in again, then retry.';
    return e.message;
  }
  return 'The file could not be read or the connection dropped. If it lies in OneDrive, make it available offline (“Always keep on this device”), then retry.';
}

/**
 * **Die Galerie** (T-119, `/images`): alle Bilder, die dieser Betrachter
 * sieht, als Raster. Gefiltert wird nach Klasse, Marken, Ebene und
 * „unused", gesucht nach Namen — gerechnet am Server über dieselbe Liste
 * wie das Kompendium (`/api/list?type=Asset`), also gesiebt wie sie.
 *
 * Ein Klick zeigt die Kurzansicht, „Open article" führt zum Bild als
 * Artikel; dort steht alles andere (Marken, Sichtbarkeit, Quelle, wo es
 * verwendet wird, ersetzen). **Marken für viele auf einmal** setzt die
 * Leitung über die Massenänderung der Werkbank (`/api/bulk`) — mit
 * Rückgängig, wie dort.
 *
 * **T-201:** jede Kachel nennt die Datei (Auflösung, Verhältnis, Grösse,
 * Format — gespeichert beim Hochladen, `describeAsset`) und ihre Herkunft
 * (Ebene, Buch); die Marken stehen als Badges da und werden dort gesetzt
 * und entfernt, Vorschläge aus den Marken der Treffer. „Use as …" macht
 * aus einem Bild eine Karte, ein Token oder eine Requisite und springt
 * hin (`POST /api/assets/:id/use`).
 */
@Component({
  selector: 'nw-galerie',
  imports: [Bild, KurzLink, RouterLink, Filterleiste, Zeitfilter, Wahl],
  template: `
    <div class="seite">
      <aside class="filter" aria-label="Filter images">
        <details class="faltbar" [open]="breit()">
          <summary>Filters</summary>
          <label class="suche">
            <span class="leg">Search</span>
            <input type="search" placeholder="Name…" [value]="suche()" (input)="suchen($any($event.target).value)" />
          </label>

          <fieldset>
            <legend class="leg">Class</legend>
            @for (o of klassen(); track o.value) {
              <label class="haken">
                <input type="checkbox" [checked]="klasse().includes(o.value)" (change)="facetteUmschalten(KLASSE, o.value)" />
                {{ o.value }} <span class="zahl">{{ o.count }}</span>
              </label>
            }
          </fieldset>

          <label class="haken">
            <input type="checkbox" [checked]="unbenutzt()" (change)="setzeUnbenutzt($any($event.target).checked)" />
            Unused <span class="dim">— shown nowhere you can see</span>
          </label>

          @if (marken().length) {
            <fieldset>
              <legend class="leg">Tags</legend>
              <div class="chips">
                @for (t of marken(); track t.tag) {
                  <button type="button" class="chip" [class.an]="markeAn().includes(t.tag)" [attr.aria-pressed]="markeAn().includes(t.tag)" (click)="facetteUmschalten(TAG_REF, t.tag)">
                    {{ t.tag }} <span class="zahl">{{ t.count }}</span>
                  </button>
                }
              </div>
            </fieldset>
          }

          <!-- Wann und von wem (T-382): dieselbe Facette wie im Kompendium, @added und @by in f=. -->
          <nw-zeitfilter
            [felder]="zeit()"
            [autoren]="liste()?.facets?.addedBy ?? []"
            [sortierung]="sortierung()"
            (setzen)="zeitSetzen($event.ref, $event.values)"
            (sortieren)="sortieren($event)"
          />

          @if (ebenen().length > 1) {
            <fieldset>
              <legend class="leg">Layer</legend>
              @for (l of ebenen(); track l.id) {
                <label class="haken">
                  <input type="checkbox" [checked]="ebene().includes(l.id)" (change)="facetteUmschalten(LAYER_REF, l.id)" />
                  {{ l.name }} <span class="zahl">{{ l.count }}</span>
                </label>
              }
            </fieldset>
          }
        </details>

        @if (session.darfAnlegen()) {
          <div class="hoch">
            <span class="leg">Upload</span>
            <select [value]="neueKlasse()" (change)="neueKlasse.set($any($event.target).value)" aria-label="Class of the new image">
              @for (k of ALLE_KLASSEN; track k) {
                <option [value]="k">{{ k }}</option>
              }
            </select>
            @if (ebenenZiel().length) {
              <label class="ebenenwahl">
                <span class="leg klein">Into layer</span>
                <select [value]="zielEbene()" (change)="zielEbene.set($any($event.target).value)" aria-label="Layer for the new images">
                  @for (o of ebenenZiel(); track o.id) {
                    <option [value]="o.id" [selected]="o.id === zielEbene()">{{ o.name }}{{ o.inPlay === false ? ' (not in play)' : '' }}</option>
                  }
                </select>
              </label>
            }
            <label class="knopf">
              <input type="file" multiple (change)="hochladen($event)" [disabled]="laedt()" />
              {{ laedt() ? 'Uploading…' : 'Upload images' }}
            </label>
            @if (hochladungen().length) {
              <!-- Je Datei ihr Stand (Basil, 01.12.): eine gescheiterte hält die übrigen nicht auf. -->
              <div class="hochladungen" role="status" aria-label="Upload progress">
                <span class="dim">{{ hochZaehler() }}</span>
                <ul>
                  @for (h of hochladungen(); track $index) {
                    <li [class]="'stand ' + h.stand">
                      <span class="hname" [title]="h.name">{{ h.name }}</span>
                      <span class="hstand">{{ STAND_TEXT[h.stand] }}</span>
                      @if (h.fehler) { <span class="hfehler" role="alert">{{ h.fehler }}</span> }
                    </li>
                  }
                </ul>
                @if (!laedt() && gescheitert().length) {
                  <button type="button" class="klein" (click)="nochmal()">Retry {{ gescheitert().length }} failed</button>
                }
                @if (!laedt() && session.leitung() && hochgeladen().length) {
                  <button type="button" class="klein" (click)="zuweisenAuf(hochgeladen())">Assign {{ hochgeladen().length }} to items…</button>
                }
                @if (!laedt()) {
                  <button type="button" class="leise klein" (click)="hochladungen.set([])">Clear list</button>
                }
              </div>
            }
          </div>
        }
      </aside>

      <main class="inhalt">
        <header class="kopf">
          <h1>Images</h1>
          <!-- Dieselbe Leiste wie jede Liste (REQ-404): Zahl, Chips, Reset. -->
          <nw-filterleiste [anzahl]="liste()?.total ?? 0" [einheit]="['image', 'images']" [chips]="chips()" (weg)="chipWeg($event)" (zuruecksetzen)="zuruecksetzen()" />
        </header>

        <datalist id="galerie-marken">
          @for (t of marken(); track t.tag) {
            <option [value]="t.tag"></option>
          }
        </datalist>
        @if (auswahl().length) {
          <div class="massen" role="region" aria-label="Selected images">
            <b>{{ auswahl().length }} selected</b>
            @if (session.leitung()) {
              <input type="text" list="galerie-marken" placeholder="tag" [value]="neueMarke()" (input)="neueMarke.set($any($event.target).value)" aria-label="Tag for the selected images" />
              <button type="button" (click)="marke('addTag', neueMarke(), auswahl())" [disabled]="!neueMarke().trim() || arbeitet()">Add tag</button>
              <button type="button" (click)="marke('removeTag', neueMarke(), auswahl())" [disabled]="!neueMarke().trim() || arbeitet()">Remove tag</button>
            }
            @if (session.darfAnlegen()) {
              <span class="als">
                Use as
                <button type="button" (click)="verwenden(auswahl(), 'map')" [disabled]="arbeitet()">map</button>
                <button type="button" (click)="tokenWaehlen(auswahl())" [disabled]="arbeitet()">token</button>
                <button type="button" (click)="verwenden(auswahl(), 'prop')" [disabled]="arbeitet()">prop</button>
              </span>
            }
            @if (session.darfAnlegen() || session.leitung()) {
              <button type="button" class="gefahr" (click)="loeschen(auswahl())" [disabled]="arbeitet()" title="Delete the selected images in your write layer; the others are deselected">Delete</button>
            }
            @if (session.leitung()) {
              <button type="button" (click)="zuweisenAuf(auswahl())" [disabled]="arbeitet()" title="Use the selected images as inventory images of the items with the same name">Assign to items…</button>
            }
            <button type="button" class="leise" (click)="auswahl.set([])">Clear selection</button>
          </div>
        }
        <!-- Bilder per Name zuweisen (Basil, 01.12.2026): Vorschlag nach Name oder Alias, die Leitung
             bestätigt; geschrieben wird als Beitrag des Inventar-Layers, nicht in den Gegenstand. -->
        @if (zuweisung(); as zw) {
          <div class="zuweisung" role="dialog" aria-label="Assign images to items">
            <b>Assign as inventory images</b>
            <p class="dim">Each image goes to the item with the same name (without “Base”). The image is stored in the inventory layer, the item itself stays as it is.</p>
            @if (!zw.antwort) {
              <p class="dim">Looking for items…</p>
            } @else {
              @if (formEbenen().length) {
                <label>Into layer
                  <select (change)="formEbene.set($any($event.target).value)" aria-label="Inventory layer for the images">
                    @for (l of formEbenen(); track l.id) { <option [value]="l.id" [selected]="l.id === formEbene()">{{ l.name }}</option> }
                  </select>
                </label>
              } @else {
                <p class="fehler" role="alert">No inventory layer you write is on in this campaign. Turn on Inventory on the campaign page, or ask the administration for its layer.</p>
              }
              <ul class="zuliste" aria-label="Images and items">
                @for (m of zw.antwort.matches; track m.asset) {
                  <li [class.offen]="!wahlFuer(m.asset)">
                    <span class="bname">{{ m.name }}</span>
                    @if (m.candidates.length > 1) {
                      <select [attr.aria-label]="'Item for ' + m.name" (change)="waehleFuer(m.asset, $any($event.target).value)">
                        <option value="">{{ m.candidates.length }} items fit — pick one</option>
                        @for (c of m.candidates; track c.id) { <option [value]="c.id" [selected]="wahlFuer(m.asset) === c.id">{{ c.name }}{{ c.layers.length ? ' · ' + c.layers.join(', ') : '' }}</option> }
                      </select>
                    } @else {
                      <nw-wahl [wert]="wahlFuer(m.asset) ?? ''" (wertChange)="waehleFuer(m.asset, $event)" [arten]="['Item']" [label]="'Item for ' + m.name" [anlegbar]="false" />
                    }
                  </li>
                }
              </ul>
              <span class="dim">{{ zugeordnet().length }} of {{ zw.antwort.matches.length }} have an item.</span>
              <button type="button" (click)="zuweisen()" [disabled]="arbeitet() || !zugeordnet().length || !formEbenen().length">Assign {{ zugeordnet().length }}</button>
            }
            <button type="button" class="leise" (click)="zuweisung.set(null)">Close</button>
          </div>
        }
        @if (tokenFuer(); as ids) {
          <div class="massen token" role="dialog" aria-label="Use as token">
            <b>Token for</b>
            <input type="search" placeholder="Creature or character…" [value]="kreaturSuche()" (input)="sucheKreatur($any($event.target).value)" aria-label="Find a creature" />
            @for (k of kreaturen(); track k.id) {
              <button type="button" (click)="verwenden(ids, 'token', k.id)" [disabled]="arbeitet()">{{ k.name }}</button>
            }
            <button type="button" (click)="verwenden(ids, 'token')" [disabled]="arbeitet()">Only set the class</button>
            <button type="button" class="leise" (click)="tokenFuer.set(null)">Cancel</button>
          </div>
        }
        @if (ergebnis(); as r) {
          <p class="ergebnis" role="status">
            {{ r.text }}
            @if (r.hinweis) {
              <span class="dim">{{ r.hinweis }}</span>
            }
            @for (o of r.open ?? []; track o.id) {
              <a [routerLink]="['/artikel', o.id]">Open {{ o.name }}</a>
            }
            @if (r.lauf) {
              <button type="button" class="leise" (click)="zurueck(r.lauf)">Undo</button>
            }
            <!-- Gelöschtes liegt 30 Tage im Papierkorb (T-400). -->
            @if (r.korb) {
              <a routerLink="/trash" class="korb">In Deleted for 30 days</a>
            }
          </p>
        }
        @if (problem(); as p) {
          <p class="fehler" role="alert">{{ p }}</p>
        }

        @if (zeilen().length) {
          <ul class="raster" aria-label="Images">
            @for (z of zeilen(); track z.id) {
              <li class="kachel" [class.gewaehlt]="auswahl().includes(z.id)">
                @if (session.leitung() || session.darfAnlegen()) {
                  <input class="waehler" type="checkbox" [checked]="auswahl().includes(z.id)" (change)="umschalten(auswahl, z.id)" [attr.aria-label]="'Select ' + z.name" />
                }
                <a [routerLink]="['/artikel', z.id]" [nwQuick]="z.id" class="bildlink">
                  <nw-bild [wert]="z.id" [version]="z.imageVersion" groesse="thumb" [oeffnen]="false" [alt]="z.name" />
                  <span class="name">{{ z.name }}</span>
                </a>
                @if (beschreibung(z); as d) {
                  <span class="datei">{{ d }}</span>
                }
                @if (z.layers.length) {
                  <span class="herkunft" [title]="z.layers.join(', ')">from {{ z.layers.join(', ') }}</span>
                }
                <span class="meta">
                  <span class="klasse">{{ klasseVon(z) }}</span>
                  @for (t of z.tags ?? []; track t) {
                    <span class="marke">
                      {{ t }}
                      @if (session.leitung()) {
                        <button type="button" class="weg" (click)="marke('removeTag', t, [z.id])" [disabled]="arbeitet()" [attr.aria-label]="'Remove tag ' + t + ' from ' + z.name">×</button>
                      }
                    </span>
                  }
                  @if (session.leitung()) {
                    @if (markeAnKachel() === z.id) {
                      <input class="neu" type="text" list="galerie-marken" placeholder="tag" autofocus
                        (keydown.enter)="kachelMarke(z, $any($event.target).value)" (keydown.escape)="markeAnKachel.set(null)"
                        (blur)="kachelMarke(z, $any($event.target).value)" [attr.aria-label]="'New tag for ' + z.name" />
                    } @else {
                      <button type="button" class="marke plus" (click)="markeAnKachel.set(z.id)" [attr.aria-label]="'Add a tag to ' + z.name">+ tag</button>
                    }
                  }
                </span>
                @if (session.darfAnlegen()) {
                  <select class="als-wahl" (change)="alsWahl(z.id, $event)" [attr.aria-label]="'Use ' + z.name + ' as'" [disabled]="arbeitet()">
                    <option value="">Use as…</option>
                    <option value="map">Map</option>
                    <option value="token">Token</option>
                    <option value="prop">Prop</option>
                  </select>
                  <button type="button" class="weg-bild" (click)="loeschen([z.id])" [disabled]="arbeitet()" [attr.aria-label]="'Delete ' + z.name" title="Delete (only in your write layer)">🗑</button>
                }
              </li>
            }
          </ul>
          @if ((liste()?.total ?? 0) > zeilen().length) {
            <button type="button" class="mehr" (click)="mehr()" [disabled]="holt()">Show more</button>
          }
        } @else if (!holt()) {
          <p class="leer">No images match.</p>
        }
      </main>
    </div>
  `,
  styleUrl: './galerie.scss',
})
export class Galerie {
  protected readonly session = inject(Session);
  private readonly api = inject(Api);
  protected readonly ALLE_KLASSEN = ['image', 'map', 'token', 'prop'];
  protected readonly klassenName = klassenName;

  private readonly router = inject(Router);
  protected readonly KLASSE = KLASSE;
  protected readonly TAG_REF = TAG_REF;
  protected readonly LAYER_REF = LAYER_REF;
  /**
   * **Der Filter steht in der Adresse** (REQ-404): `?q=…&f=Asset.kind:map&f=@tag:…&f=@layer:…&unused=1`
   * — dieselbe Form wie das Kompendium, also teilbar und ein Ziel für
   * Deeplinks aus Übersichten. Zurück vom Bild behält ihn.
   */
  readonly q = input<string | undefined>(undefined);
  readonly f = input<string | string[] | undefined>(undefined);
  readonly unused = input<string | undefined>(undefined);
  protected readonly facetten = computed<FacetMap>(() => parseFacetTerms(this.f()));
  /** Was getippt wird; in die Adresse geht es ohne Verlaufsschritt. */
  protected readonly suche = signal('');
  protected readonly klasse = computed(() => facetValues(this.facetten(), KLASSE));
  protected readonly markeAn = computed(() => facetValues(this.facetten(), TAG_REF));
  protected readonly ebene = computed(() => facetValues(this.facetten(), LAYER_REF));
  protected readonly unbenutzt = computed(() => this.unused() === '1' || this.unused() === 'true');
  protected readonly auswahl = signal<string[]>([]);
  protected readonly neueMarke = signal('');
  protected readonly neueKlasse = signal('image');
  /** Wann und von wem (T-382), als Facetten `@added`, `@changed`, `@by`. */
  /* Aus der Adresse wie die übrigen Facetten (REQ-404): `f=@added:today`, `f=@by:<konto>`, `sort=-created`. */
  readonly sort = input<string | undefined>(undefined);
  protected readonly zeit = computed<Record<string, Feldfilter>>(() => {
    const f = this.facetten();
    return Object.fromEntries(['@added', '@changed', '@by'].filter((r) => f[r]).map((r) => [r, f[r]!]));
  });
  protected readonly sortierung = computed(() => this.sort() ?? '');
  /** Die Ebenen, in die ich anlege (`schreibZiele`), und die gewählte für neue Bilder. */
  private readonly stapel = inject(Stapel);
  /* Aus dem Schreibstand der Kopfleiste (`Stapel`, T-161) — kein eigener Abruf (P1). */
  protected readonly ebenenZiel = computed<SchreibOption[]>(() => (this.stapel.schreib()?.options ?? []).filter((o) => o.selectable));
  /** Gewählt; leer heisst: die Schreibebene. */
  private readonly gewaehlteEbene = signal('');
  protected readonly zielEbene = Object.assign(
    computed(() => {
      const w = this.gewaehlteEbene();
      const da = this.ebenenZiel();
      if (w && da.some((o) => o.id === w)) return w;
      const s = this.stapel.schreib()?.layer?.id;
      return s && da.some((o) => o.id === s) ? s : (da[0]?.id ?? '');
    }),
    { set: (v: string) => this.gewaehlteEbene.set(v) },
  );
  protected readonly hochladungen = signal<Hochladung[]>([]);
  protected readonly STAND_TEXT: Record<Hochladung['stand'], string> = { waiting: 'waiting', uploading: 'uploading…', done: 'done', failed: 'failed' };
  protected readonly gescheitert = computed(() => this.hochladungen().filter((h) => h.stand === 'failed'));
  /** Was dieser Lauf hochgeladen hat — für „Assign to items". */
  protected readonly hochgeladen = computed(() => this.hochladungen().flatMap((h) => (h.stand === 'done' && h.id ? [h.id] : [])));
  /** Die Zuweisung an Gegenstände: Vorschlag des Servers und je Bild die Wahl. */
  protected readonly zuweisung = signal<{ ids: string[]; antwort: BildZuordnung | null; wahl: Record<string, string> } | null>(null);
  protected readonly formEbenen = signal<{ id: string; name: string }[]>([]);
  protected readonly formEbene = signal('');
  protected readonly zugeordnet = computed(() => {
    const z = this.zuweisung();
    return z ? Object.entries(z.wahl).filter(([, item]) => !!item).map(([asset, item]) => ({ asset, item })) : [];
  });
  protected readonly hochZaehler = computed(() => {
    const h = this.hochladungen();
    const fertig = h.filter((x) => x.stand === 'done').length;
    const fehl = h.filter((x) => x.stand === 'failed').length;
    return `${fertig} of ${h.length} uploaded${fehl ? `, ${fehl} failed` : ''}`;
  });

  protected readonly liste = signal<Liste | null>(null);
  protected readonly zeilen = signal<ListenZeile[]>([]);
  protected readonly holt = signal(false);
  protected readonly laedt = signal(false);
  protected readonly arbeitet = signal(false);
  protected readonly problem = signal<string | null>(null);
  protected readonly ergebnis = signal<{ text: string; lauf: string | null; korb?: boolean; open?: { id: string; name: string }[]; hinweis?: string } | null>(null);
  private readonly loescher = inject(Loeschen);
  /** An welcher Kachel gerade eine Marke getippt wird. */
  protected readonly markeAnKachel = signal<string | null>(null);
  /** Für welche Bilder ein Token gewählt wird — und die Kreaturen zur Wahl. */
  protected readonly tokenFuer = signal<string[] | null>(null);
  protected readonly kreaturSuche = signal('');
  protected readonly kreaturen = signal<{ id: string; name: string }[]>([]);
  /* Am Telefon ist die Leiste zugeklappt; am Desktop offen. */
  protected readonly breit = signal(typeof matchMedia === 'function' ? !matchMedia('(max-width: 760px)').matches : true);

  protected readonly klassen = computed(() => {
    const f = this.liste()?.facets.fields.find((x) => x.ref === KLASSE);
    return f && f.kind === 'enum' ? f.options : [];
  });
  protected readonly marken = computed(() => this.liste()?.facets.tags ?? []);
  protected readonly ebenen = computed(() => this.liste()?.facets.layers ?? []);

  private lauf = 0;
  private uhr: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    /* Die Suche aus der Adresse — ein geteilter Link, oder zurück vom Bild. */
    effect(() => {
      const q = this.q() ?? '';
      untracked(() => {
        /* Was von hier kam, gilt nicht als neue Wahl — beim Tippen läuft die Adresse hinterher. */
        if (this.getippt.has(q.trim()) || q.trim() === this.suche().trim()) return;
        this.getippt.clear();
        this.suche.set(q);
      });
    });
    effect(() => {
      /* Jede Filteränderung fragt neu, ab dem ersten Blatt — die Suche nach einer kurzen Pause. */
      const frage = this.frage();
      untracked(() => {
        if (this.uhr) clearTimeout(this.uhr);
        this.uhr = setTimeout(() => void this.hole(frage, 0), 150);
      });
    });
  }

  private readonly frage = computed(() => ({
    type: 'Asset',
    q: this.suche().trim() || undefined,
    /* Klasse, Marke, Ebene, Zeit und Person als Facetten (REQ-404, T-382) — der Server liest `@tag` und `@layer` wie `tag=` und `layer=`. */
    f: facetTerms(this.facetten()),
    sort: this.sortierung() || undefined,
    unused: this.unbenutzt(),
    limit: BLATT,
  }));

  private async hole(frage: ReturnType<Galerie['frage']>, offset: number): Promise<void> {
    const nr = ++this.lauf;
    this.holt.set(true);
    try {
      const r = await this.api.list({ ...frage, offset });
      if (nr !== this.lauf) return;
      this.liste.set(r);
      this.zeilen.set(offset ? [...this.zeilen(), ...r.rows] : r.rows);
      /* Was nicht mehr dasteht, ist nicht mehr gewählt. */
      if (!offset) this.auswahl.set(this.auswahl().filter((id) => r.rows.some((z) => z.id === id)));
    } catch (e) {
      if (nr === this.lauf) this.problem.set(e instanceof ApiError ? e.message : 'The list did not load.');
    } finally {
      if (nr === this.lauf) this.holt.set(false);
    }
  }

  protected mehr(): void {
    void this.hole(this.frage(), this.zeilen().length);
  }

  /** Die Filter der Galerie, aus dem Baukasten (REQ-404), mit den Namen ihrer Werte. */
  private readonly defs = computed(() => {
    const ebenen = new Map(this.ebenen().map((l) => [l.id, l.name]));
    const personen = new Map((this.liste()?.facets?.addedBy ?? []).map((a) => [a.id, a.name]));
    return filterDefs([
      { ref: KLASSE, label: 'Class', kind: 'multi' },
      { ref: LAYER_REF, label: 'Layer', kind: 'layer', valueLabel: (v: string) => ebenen.get(v) ?? v },
      { ref: '@by', label: 'Added by', kind: 'person', valueLabel: (v: string) => personen.get(v) ?? v },
    ]);
  });
  protected readonly chips = computed<FilterChip[]>(() => [
    ...(this.suche().trim() ? [{ ref: '@q', text: `“${this.suche().trim()}”` }] : []),
    ...(this.unbenutzt() ? [{ ref: '@unused', text: 'Unused' }] : []),
    ...filterChips(this.facetten(), this.defs()),
  ]);

  private adresse(p: { q?: string | null; f?: FacetMap; unused?: boolean }): void {
    const f = p.f ? facetTerms(p.f) : undefined;
    void this.router.navigate([], {
      queryParams: {
        ...(p.q !== undefined ? { q: p.q?.trim() || null } : {}),
        ...(f ? { f: f.length ? f : null } : {}),
        ...(p.unused !== undefined ? { unused: p.unused ? '1' : null } : {}),
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
  private readonly getippt = new Set<string>();
  protected suchen(q: string): void {
    this.getippt.add(q.trim());
    this.suche.set(q);
    this.adresse({ q });
  }
  protected facetteUmschalten(ref: string, wert: string): void {
    this.adresse({ f: toggleFacetValue(this.facetten(), ref, wert) });
  }
  protected setzeUnbenutzt(an: boolean): void {
    this.adresse({ unused: an });
  }
  protected chipWeg(ref: string): void {
    if (ref === '@q') this.suchen('');
    else if (ref === '@unused') this.setzeUnbenutzt(false);
    else this.adresse({ f: withFacet(this.facetten(), ref, null) });
  }
  protected zuruecksetzen(): void {
    this.suche.set('');
    this.adresse({ q: null, f: {}, unused: false });
  }

  protected umschalten(s: ReturnType<typeof signal<string[]>>, wert: string): void {
    const jetzt = s();
    s.set(jetzt.includes(wert) ? jetzt.filter((x) => x !== wert) : [...jetzt, wert]);
  }

  protected klasseVon(z: ListenZeile): string {
    const k = z.cols[KLASSE];
    return typeof k === 'string' && k ? k : 'image';
  }

  /** Die Zeile über die Datei: `1920×1080 px · 16:9 · 640 KB · WEBP` (T-201). */
  protected beschreibung(z: ListenZeile): string {
    return z.asset ? describeAsset(z.asset) : '';
  }

  /** Marke an Bilder — über die Massenänderung, mit Rückgängig; an einer Kachel wie an der Auswahl. */
  protected async marke(op: 'addTag' | 'removeTag', roh: string, ids: string[]): Promise<void> {
    const tag = roh.trim();
    if (!tag || !ids.length) return;
    this.arbeitet.set(true);
    this.problem.set(null);
    try {
      const r: BulkAntwort = await this.api.bulk({ select: { ids }, ops: [{ op, tag }], note: `Images: ${op === 'addTag' ? 'add' : 'remove'} tag ${tag}` });
      const abgelehnt = r.rejectedCount ? `, ${r.rejectedCount} refused` : '';
      this.ergebnis.set({ text: `${op === 'addTag' ? 'Tagged' : 'Untagged'} ${r.changed} of ${ids.length}${abgelehnt}.`, lauf: r.id ?? null });
      await this.hole(this.frage(), 0);
    } catch (e) {
      this.problem.set(e instanceof ApiError ? e.message : 'The change failed.');
    } finally {
      this.arbeitet.set(false);
    }
  }

  /** Enter und das Verlassen des Feldes schicken ab — einmal: wer schon abgeschickt hat, hat das Feld geschlossen. */
  protected kachelMarke(z: ListenZeile, wert: string): void {
    if (this.markeAnKachel() !== z.id || this.arbeitet()) return;
    this.markeAnKachel.set(null);
    const tag = wert.trim();
    if (tag && !(z.tags ?? []).includes(tag)) void this.marke('addTag', tag, [z.id]);
  }

  protected alsWahl(id: string, ev: Event): void {
    const el = ev.target as HTMLSelectElement;
    const als = el.value as 'map' | 'token' | 'prop' | '';
    el.value = '';
    if (als === 'token') this.tokenWaehlen([id]);
    else if (als) void this.verwenden([id], als);
  }

  protected tokenWaehlen(ids: string[]): void {
    this.tokenFuer.set([...ids]);
    this.kreaturen.set([]);
    this.sucheKreatur('');
  }

  private kreaturLauf = 0;
  protected async sucheKreatur(q: string): Promise<void> {
    this.kreaturSuche.set(q);
    const nr = ++this.kreaturLauf;
    try {
      const r = await this.api.list({ type: 'Creature', q: q.trim() || undefined, limit: 8 });
      if (nr === this.kreaturLauf) this.kreaturen.set(r.rows.map((z) => ({ id: z.id, name: z.name })));
    } catch {
      if (nr === this.kreaturLauf) this.kreaturen.set([]);
    }
  }

  /**
   * **Als Karte, Token, Requisite verwenden** (T-201): je Bild ein Aufruf;
   * was angelegt oder angehängt wurde, steht danach mit „Open" da.
   */
  protected async verwenden(ids: string[], als: 'map' | 'token' | 'prop', fuer?: string): Promise<void> {
    if (!ids.length) return;
    this.arbeitet.set(true);
    this.problem.set(null);
    const open: { id: string; name: string }[] = [];
    let fehler = 0;
    let letzter = '';
    for (const id of ids) {
      try {
        const r = await this.api.useAsset(id, als, fuer);
        if (r.open && !open.some((o) => o.id === r.open!.id)) open.push({ id: r.open.id, name: r.open.name });
      } catch (e) {
        fehler += 1;
        letzter = e instanceof ApiError ? e.message : 'The change failed.';
      }
    }
    this.tokenFuer.set(null);
    const getan = ids.length - fehler;
    const was = als === 'map' ? `Made ${getan} ${getan === 1 ? 'map' : 'maps'}` : als === 'token' ? (fuer ? `Set the token of ${open[0]?.name ?? 'the creature'}` : `Marked ${getan} as token`) : `Marked ${getan} as prop`;
    this.ergebnis.set({ text: `${was}${fehler ? `, ${fehler} failed` : ''}.`, lauf: null, open });
    if (fehler) this.problem.set(letzter);
    this.arbeitet.set(false);
    await this.hole(this.frage(), 0);
  }

  /**
   * **Löschen** (T-381): einzeln an der Kachel oder die ganze Auswahl.
   * Gelöscht wird, was in der Schreibebene liegt; der Rest bleibt stehen
   * und wird abgewählt — die Meldung sagt beides, mit Undo.
   */
  protected async loeschen(ids: string[]): Promise<void> {
    if (!ids.length) return;
    this.arbeitet.set(true);
    this.problem.set(null);
    try {
      const r = await this.loescher.loeschen(ids);
      if (!r) return;
      const weg = new Set([...r.geloescht, ...r.abgewaehlt]);
      this.auswahl.set(this.auswahl().filter((id) => !weg.has(id)));
      this.ergebnis.set({ text: `${r.text}.`, lauf: r.lauf, korb: !!r.lauf, ...(r.hinweis ? { hinweis: r.hinweis } : {}) });
      if (r.geloescht.length) await this.hole(this.frage(), 0);
    } catch (e) {
      this.problem.set(e instanceof ApiError ? e.message : 'Deleting failed — reload and try again.');
    } finally {
      this.arbeitet.set(false);
    }
  }

  protected async zurueck(lauf: string): Promise<void> {
    try {
      await this.api.undo(lauf);
      this.ergebnis.set({ text: 'Undone.', lauf: null });
      await this.hole(this.frage(), 0);
    } catch (e) {
      this.problem.set(e instanceof ApiError ? e.message : 'Undo failed.');
    }
  }

  protected wahlFuer(asset: string): string | null {
    return this.zuweisung()?.wahl[asset] || null;
  }
  protected waehleFuer(asset: string, item: string | null): void {
    const z = this.zuweisung();
    if (z) this.zuweisung.set({ ...z, wahl: { ...z.wahl, [asset]: item ?? '' } });
  }

  /** „Assign to items…": der Server schlägt je Bild vor, eindeutige sind vorgewählt. */
  protected async zuweisenAuf(ids: string[]): Promise<void> {
    if (!ids.length) return;
    this.problem.set(null);
    this.zuweisung.set({ ids, antwort: null, wahl: {} });
    try {
      const [antwort, formen] = await Promise.all([this.api.matchShapeImages(ids), this.api.shapeOverview(true)]);
      const ebenen = formen.layers.filter((l) => l.writable).map((l) => ({ id: l.id, name: l.name }));
      this.formEbenen.set(ebenen);
      if (!ebenen.some((l) => l.id === this.formEbene())) this.formEbene.set(formen.target ?? ebenen[0]?.id ?? '');
      const wahl = Object.fromEntries(antwort.matches.filter((m) => m.candidates.length === 1).map((m) => [m.asset, m.candidates[0]!.id]));
      this.zuweisung.set({ ids, antwort, wahl });
    } catch (e) {
      this.zuweisung.set(null);
      this.problem.set(e instanceof ApiError ? e.message : 'The items could not be looked up — reload and try again.');
    }
  }

  protected async zuweisen(): Promise<void> {
    const paare = this.zugeordnet();
    if (!paare.length) return;
    this.arbeitet.set(true);
    this.problem.set(null);
    try {
      const r = await this.api.assignShapeImages(this.formEbene() || null, paare);
      const ebene = this.formEbenen().find((l) => l.id === r.layer)?.name ?? 'the inventory layer';
      this.ergebnis.set({ text: `Assigned ${paare.length} ${paare.length === 1 ? 'image' : 'images'} in ${ebene} (${r.items.added} new, ${r.items.changed} changed).`, lauf: null });
      this.zuweisung.set(null);
    } catch (e) {
      this.problem.set(e instanceof ApiError ? e.message : 'Assigning failed — reload and try again.');
    } finally {
      this.arbeitet.set(false);
    }
  }

  protected zeitSetzen(ref: string, values: string[] | null): void {
    this.adresse({ f: withFacet(this.facetten(), ref, values?.length ? { values } : null) });
  }
  protected sortieren(sort: string): void {
    void this.router.navigate([], { queryParams: { sort: sort || null }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  /**
   * **Mehrere Bilder hochladen** (T-114; Basil, 01.12.): eine nach der
   * anderen, und eine, die scheitert, hält die übrigen nicht auf — vorher
   * brach die erste Ablehnung den Lauf ab, und alles danach fehlte still.
   * Je Datei steht ihr Stand da, gescheiterte lassen sich nochmals
   * schicken. Die Ebene nennt die Wahl (`layer`), sonst gilt die
   * Schreibebene.
   */
  protected async hochladen(ev: Event): Promise<void> {
    const el = ev.target as HTMLInputElement;
    const dateien = [...(el.files ?? [])];
    el.value = '';
    if (!dateien.length) return;
    const neu: Hochladung[] = dateien.map((d) => {
      const p = imageFileProblem(d);
      return p ? { name: d.name, stand: 'failed', fehler: p, datei: d } : { name: d.name, stand: 'waiting', datei: d };
    });
    this.hochladungen.set(neu);
    await this.laufen();
  }

  protected async nochmal(): Promise<void> {
    this.hochladungen.set(
      this.hochladungen().map((h) => (h.stand === 'failed' && !imageFileProblem(h.datei) ? { ...h, stand: 'waiting', fehler: undefined } : h)),
    );
    await this.laufen();
  }

  private async laufen(): Promise<void> {
    this.laedt.set(true);
    this.problem.set(null);
    const setze = (i: number, h: Partial<Hochladung>) =>
      this.hochladungen.set(this.hochladungen().map((x, k) => (k === i ? { ...x, ...h } : x)));
    const ebene = this.zielEbene();
    let oben = 0;
    for (let i = 0; i < this.hochladungen().length; i += 1) {
      const h = this.hochladungen()[i]!;
      if (h.stand !== 'waiting') continue;
      setze(i, { stand: 'uploading' });
      try {
        const r = await this.api.uploadAsset(h.datei, { kind: this.neueKlasse(), ...(ebene ? { layer: ebene } : {}) });
        setze(i, { stand: 'done', id: r.id });
        oben += 1;
      } catch (e) {
        setze(i, { stand: 'failed', fehler: hochladeFehler(e) });
      }
    }
    const fehl = this.gescheitert().length;
    this.ergebnis.set({ text: `Uploaded ${oben} ${oben === 1 ? 'image' : 'images'}${fehl ? `; ${fehl} failed — see the list` : ''}.`, lauf: null });
    this.laedt.set(false);
    await this.hole(this.frage(), 0);
  }
}
