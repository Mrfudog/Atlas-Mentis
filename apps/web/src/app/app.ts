import { Component, HostListener, computed, effect, inject, signal, untracked } from '@angular/core';
import { Api } from './kern/api';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { Session } from './kern/session';
import { BEREICHE } from './kern/bereiche';
import { KurzPopup } from './artikel/kurzpopup';
import { Live } from './kern/live';
import { ALLE, Filtergruppen } from './kern/filtergruppen';
import { Suche, tipptGerade } from './kern/suche';
import { SucheComponent } from './suche/suche';
import { Stapel } from './kern/stapel';
import { Bestand } from './kern/bestand';
import { TokenFarben } from './kern/tokenfarben';
import { Rueckweg } from './kern/rueckweg';
import { StapelKnopf } from './verwaltung/stapel-knopf';
import { SichtKnopf } from './verwaltung/sicht-knopf';
import { Neues } from './kern/neues';
import { Hilfe } from './hilfe/hilfe';
import { GlossarLeiste } from './glossar/leiste';
import { Glossar } from './kern/glossar';
import { Heim } from './kern/heim';
import { Basisleiste } from './start/basisleiste';

/**
 * Das Gerüst: die Kopfleiste wie auf dem Design-Canvas (Kompendium, Artikel
 * im Buchstil) — Marke, die Bereiche und das Kompendium, rechts wer man ist.
 *
 * Die Kopfleiste trägt die Navigation für alles; das Kompendium und die
 * Bereiche engen **in ihrer Seitenleiste** ein (Wunsch der Leitung,
 * 12.10.). Boards stehen vorne, wie auf `Board.dc.html` — sie sind, was
 * man vor und während der Sitzung offen hat. Karten und Spiel stehen noch
 * nicht hier, weil es sie in dieser Oberfläche noch nicht gibt — ein
 * Eintrag, der ins Leere führt, ist schlechter als keiner. Sie kommen mit
 * ihren Seiten.
 *
 * Die **Werkbank** (W9) steht nur für Leitung und Verwaltung da — für
 * alle anderen wäre sie ein Eintrag, der „nicht für dich" sagt. Der eigene
 * Name führt zum Konto (API-Tokens).
 *
 * Das Register steht nur für wen es ändern darf (Verwaltung, Leitung der
 * laufenden Kampagne) — lesen kann es jeder über die Adresse, aber ein
 * Eintrag für etwas, das man nur ansehen kann, lenkt am Tisch ab.
 *
 * Auf **dev** steht über allem ein schmales Band (T-070): dort ersetzen
 * Ausrollen und Einlesen den Bestand, und wer das nicht weiss, pflegt auf
 * der Spielwiese, was am Tisch fehlen wird. Es steht auch vor der
 * Anmeldung — gerade dann, wenn man noch nicht weiss, wo man ist. Auf prod
 * und ohne `ATLAS_ENV` kein Band.
 *
 * **Die laufende Kampagne** (T-143) steht unter der Marke, mit der Zahl der
 * Ebenen im Spiel; ein Klick öffnet das Popup zum Einstellen (`nw-stapel`).
 *
 * **Die Suche** (T-138) steht in der Kopfleiste und geht auf jeder Seite
 * mit Strg+K (⌘K) oder `/` auf — `/` nur, wenn gerade nicht in ein Feld
 * getippt wird. Am Telefon ist der Knopf ein Zeichen ohne Text.
 *
 * **What's new** (T-157) steht klein neben dem Namen, mit einem Punkt,
 * solange es für dieses Konto Ungelesenes gibt — kein Bereich, sondern
 * ein Hinweis; am Telefon nur das Zeichen.
 *
 * **Das „?“** (T-205) daneben öffnet die Hilfe der Seite, auf der man
 * steht, als Seitenpanel (`nw-hilfe`): ihr Hilfetext und was What's new
 * über sie sagt. Es steht auf jeder Seite und ist nur ein Zeichen.
 *
 * Die Kopfleiste bleibt weg, solange die Sitzung noch nicht gefragt ist.
 * Ein Balken, der erst „nicht angemeldet" zeigt und einen Wimpernschlag
 * später den Namen, sieht nach einem Fehler aus, auch wenn keiner vorliegt.
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, KurzPopup, SucheComponent, StapelKnopf, SichtKnopf, Hilfe, GlossarLeiste, Basisleiste],
  template: `
    @if (session.dev()) {
      <p class="umgebung" role="note">
        <strong>DEV</strong> — Test environment. Data may be replaced when deploying or importing.
        <a [href]="betrieb" target="_blank" rel="noopener">What can delete data</a>
      </p>
    }
    @if (session.viewAs(); as v) {
      <p class="sicht" role="status">
        Viewing as <strong>{{ v.name }}</strong>
        @if (v.role) {
          <span class="sicht-rolle">{{ v.role }}</span>
        }
        <span class="sicht-nur">— read only</span>
        <button type="button" (click)="sichtVerlassen()">Exit</button>
      </p>
    }
    @if (session.stand() === 'bereit' && session.angemeldet()) {
      <header class="leiste">
        <!-- Unter der Marke die laufende Kampagne und ihr Stapel, immer da
             (T-143) — dort kostet sie keine Breite in der Leiste. -->
        <div class="marke-ort">
          <a routerLink="/" class="marke">Atlas Mentis</a>
          <nw-stapel />
          <!-- „View as" für die Leitung, neben Kampagne und Ebenen (T-269). -->
          <nw-sicht />
        </div>
        <nav aria-label="Areas" class="bereiche">
          <a routerLink="/play" routerLinkActive="an" ariaCurrentWhenActive="page">Play</a>
          <!-- Karten haben einen festen Ort (T-202). -->
          <a routerLink="/maps" routerLinkActive="an" ariaCurrentWhenActive="page">Maps</a>
          <a routerLink="/boards" routerLinkActive="an" ariaCurrentWhenActive="page">Boards</a>
          @for (b of bereiche; track b.weg) {
            <a [routerLink]="'/' + b.weg" routerLinkActive="an" ariaCurrentWhenActive="page">{{
              b.label
            }}</a>
            <!-- Die Filtergruppen der Seite, direkt aufrufbar (T-137). -->
            @if (gruppen.jeSeite(b.weg).length) {
              <button
                type="button"
                class="auf"
                [class.offen]="menue() === b.weg"
                [attr.aria-expanded]="menue() === b.weg"
                [attr.aria-label]="'Filter groups of ' + b.label"
                (click)="menueUm(b.weg)"
              >
                ▾
              </button>
            }
          }
          <a routerLink="/classes" routerLinkActive="an" ariaCurrentWhenActive="page">Classes</a>
          <!-- Das Handwerks-Dashboard (REQ-401) steht seit D106 in Play, wenn eine
               aufgeschaltete Ebene es bringt — nicht mehr in der Kopfleiste. -->
          <a routerLink="/compendium" routerLinkActive="an" ariaCurrentWhenActive="page"
            >Compendium</a
          >
          @if (gruppen.jeSeite('compendium').length) {
            <button
              type="button"
              class="auf"
              [class.offen]="menue() === 'compendium'"
              [attr.aria-expanded]="menue() === 'compendium'"
              aria-label="Filter groups of Compendium"
              (click)="menueUm('compendium')"
            >
              ▾
            </button>
          }
          <a routerLink="/images" routerLinkActive="an" ariaCurrentWhenActive="page">Images</a>
          @if (session.leitung()) {
            <a routerLink="/werkbank" routerLinkActive="an" ariaCurrentWhenActive="page">Workbench</a>
          }
          @if (session.darfRegister()) {
            <a routerLink="/registry" routerLinkActive="an" ariaCurrentWhenActive="page">Registry</a>
          }
          <!-- Konten und Installation (REQ-229): nur die Verwaltung. -->
          @if (session.isAdmin()) {
            <a routerLink="/admin" routerLinkActive="an" ariaCurrentWhenActive="page">Admin</a>
          }
          <!-- Nur für wen die Seite etwas zeigt: Verwaltung, Leitung, Mitleitung (W3). -->
          @if (session.verwaltet()) {
            <a routerLink="/campaign" routerLinkActive="an" ariaCurrentWhenActive="page"
              >Campaign</a
            >
          }
        </nav>
        <button
          type="button"
          class="suchknopf"
          (click)="suche.oeffnen()"
          aria-label="Search"
          aria-keyshortcuts="Control+K /"
          title="Search (Ctrl+K or /)"
        >
          <span aria-hidden="true" class="lupe">⌕</span>
          <span class="suchtext">Search</span>
        </button>
        <!-- Ob dieses Gerät mithört (T-116): ein Punkt, kein Text — am Tisch
             fällt auf, wenn er hohl wird. -->
        <span
          class="live"
          [class.offen]="live.stand() === 'offen'"
          [attr.title]="live.stand() === 'offen' ? 'Live: changes arrive without reloading' : 'Live: reconnecting …'"
          [attr.aria-label]="live.stand() === 'offen' ? 'Live' : 'Live reconnecting'"
          role="img"
        ></span>
        <!-- Hilfe zu dieser Seite (T-205). -->
        <button
          type="button"
          class="hilfeknopf"
          [class.an]="hilfeOffen()"
          [attr.aria-expanded]="hilfeOffen()"
          (click)="hilfeOffen.set(!hilfeOffen())"
          aria-label="Help for this page"
          title="Help for this page"
        >
          ?
        </button>
        <!-- Was neu ist (T-157): klein, mit Punkt, solange etwas ungelesen ist. -->
        <a
          class="neues"
          routerLink="/whats-new"
          routerLinkActive="an"
          [attr.title]="neuTitel()"
          [attr.aria-label]="neuTitel()"
        >
          <span aria-hidden="true" class="stern">✦</span>
          <span class="neutext">What's new</span>
          @if (neues.anzahl()) {
            <span class="punkt" aria-hidden="true"></span>
          }
        </a>
        <a class="wer" routerLink="/account" title="Account and API tokens">
          <!-- In der Sicht eines Mitglieds bleibt hier, wer angemeldet ist (REQ-241). -->
          {{ session.viewAs()?.by?.name ?? session.user()?.name }}
          @if (session.isAdmin()) {
            <span class="rolle">admin</span>
          }
        </a>
        <button type="button" (click)="abmelden()">Sign out</button>
      </header>
      <!-- Das Untermenü steht unter der Leiste und nicht an ihr: am Telefon
           schiebt die Leiste seitlich und schnitte ein Aufklappmenü ab. -->
      @if (menue(); as m) {
        <nav class="untermenue" [attr.aria-label]="'Filter groups of ' + seitenLabel(m)">
          <span class="wo">{{ seitenLabel(m) }}</span>
          @for (g of gruppen.jeSeite(m); track g.id) {
            <a [routerLink]="'/' + m" [queryParams]="{ view: g.default ? null : g.id }" (click)="menue.set(null)"
              >{{ g.name }}
              @if (g.default) {
                <span class="dim">(default)</span>
              }
              @if (g.scope === 'own') {
                <span class="dim">· yours</span>
              }
            </a>
          }
          @if (gruppen.vorgabe(m)) {
            <a [routerLink]="'/' + m" [queryParams]="{ view: alle }" (click)="menue.set(null)">All</a>
          }
        </nav>
      }
    }
    <!-- Die Basis-Leiste für Spielende (T-342), nachgeladen, sobald jemand mitspielt. -->
    @defer (when heim.spielt()) {
      @if (session.angemeldet() && heim.spielt()) {
        <nw-basisleiste />
      }
    }
    @if (warnung()) {
      <p class="warnung" role="alert">{{ warnung() }}</p>
    }
    @if (api.neueVersion()) {
      <p class="neu" role="status">
        New version available.
        <button type="button" (click)="neuLaden()">Reload</button>
      </p>
    }
    <!-- Das Ladebanner, eine Stelle für die ganze Seite (T-086, REQ-246). -->
    <div class="banner-ort" role="status" aria-live="polite">
      @if (api.fehler(); as f) {
        <p class="banner fehler">
          Could not load {{ f.was }}.
          <button type="button" (click)="f.nochmal()">Retry</button>
        </p>
      } @else if (api.anlauf() !== null) {
        <p class="banner">Server is starting, reading {{ api.anlauf() }} articles …</p>
      } @else if (wartet()) {
        <p class="banner">Loading … ({{ geladen() }})</p>
      }
    </div>
    <router-outlet />
    <!-- Die übergreifende Suche, eine für alle Seiten (T-138). -->
    @if (session.angemeldet()) {
      <nw-suche />
      @if (hilfeOffen()) {
        <!-- Erst beim „?“ geladen (T-348, T-398): die Texte sind 70 kB, die niemand beim Start braucht. -->
        @defer (on immediate) {
          <nw-hilfe [url]="adresse()" (zu)="hilfeOffen.set(false)" />
        } @loading (minimum 0ms) {
          <p class="banner" role="status">Loading help …</p>
        }
      }
      <!-- Der offene Glossareintrag (T-242), eine Leiste für alle Seiten. -->
      @if (glossar.offen()) {
        <nw-glossar-leiste />
      }
    }
    <!-- Die Kurzansicht eines genannten Artikels, eine für alle Seiten (T-093). -->
    <nw-kurzpopup />
  `,
  styles: `
    .umgebung {
      margin: 0;
      padding: 0.2rem 1.5rem;
      background: var(--warn);
      color: var(--surface);
      font-size: 0.85rem;
      text-align: center;
    }
    .umgebung a {
      margin-left: 0.5rem;
      color: inherit;
    }
    /* Die Sicht eines Mitglieds (REQ-241): fest oben, damit niemand
       vergisst, durch wessen Augen er gerade schaut. */
    .sicht {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 0.25rem 0.5rem;
      margin: 0;
      padding: 0.35rem 1rem;
      background: var(--accent);
      color: var(--surface);
      font-size: 0.9rem;
    }
    .sicht-rolle {
      padding: 0 0.4rem;
      border: 1px solid currentColor;
      border-radius: 10px;
      font-size: 0.75rem;
    }
    .sicht button {
      margin-left: 0.5rem;
      background: var(--surface);
      color: var(--accent);
      font-weight: 700;
    }
    .leiste {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 1.25rem;
      padding: 0.5rem 1.5rem;
      background: var(--bar);
      border-bottom: 3px solid var(--accent);
    }
    /* Die Kampagnenzeile ist nie breiter als die Marke: ein langer Name
       wird gekürzt, statt die Leiste umbrechen zu lassen (T-143). */
    .marke-ort {
      display: grid;
      grid-template-columns: min-content;
      justify-items: start;
    }
    .marke {
      white-space: nowrap;
      line-height: 1.15;
      font-family: var(--caps);
      font-size: 1.4rem;
      font-weight: 700;
      color: var(--accent);
      text-decoration: none;
    }
    .bereiche {
      display: flex;
      flex-wrap: wrap;
      gap: 2px;
    }
    .bereiche a {
      padding: 0.5rem 0.75rem;
      border-radius: 6px;
      color: var(--ink);
      text-decoration: none;
    }
    .bereiche a:hover {
      background: var(--hover);
    }
    .bereiche a.an {
      background: var(--chip);
      font-weight: 700;
    }
    .bereiche .auf {
      min-height: 0;
      margin-left: -4px;
      padding: 0.5rem 0.35rem;
      border: 0;
      border-radius: 6px;
      background: none;
      color: var(--dim);
      cursor: pointer;
    }
    .bereiche .auf:hover,
    .bereiche .auf.offen {
      background: var(--hover);
      color: var(--accent);
    }
    .untermenue {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 2px 0.25rem;
      padding: 0.3rem 1.5rem;
      background: var(--surface);
      border-bottom: 1px solid var(--line);
    }
    .untermenue .wo {
      margin-right: 0.5rem;
      font-family: var(--caps);
      font-weight: 700;
      color: var(--accent);
    }
    .untermenue a {
      padding: 0.4rem 0.65rem;
      border-radius: 6px;
      color: var(--ink);
      text-decoration: none;
    }
    .untermenue a:hover {
      background: var(--hover);
    }
    .untermenue .dim {
      color: var(--dim);
      font-size: 0.85em;
    }
    .suchknopf {
      margin-left: auto;
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.3rem 0.6rem;
      border: 1px solid var(--line);
      border-radius: 6px;
      background: var(--surface);
      color: var(--dim);
    }
    .suchknopf:hover {
      color: var(--accent);
      border-color: var(--accent);
    }
    .lupe {
      font-size: 1.1rem;
      line-height: 1;
    }
    .live {
      width: 0.55rem;
      height: 0.55rem;
      flex: none;
      border: 1.5px solid var(--dim);
      border-radius: 50%;
    }
    .live.offen {
      border-color: var(--accent);
      background: var(--accent);
    }
    .neues {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
      color: var(--dim);
      text-decoration: none;
      white-space: nowrap;
    }
    .neues:hover,
    .neues.an {
      color: var(--accent);
    }
    .punkt {
      width: 0.5rem;
      height: 0.5rem;
      border-radius: 50%;
      background: var(--accent);
    }
    .hilfeknopf {
      flex: none;
      width: 1.7rem;
      height: 1.7rem;
      min-height: 0;
      padding: 0;
      border: 1.5px solid var(--dim);
      border-radius: 50%;
      background: none;
      color: var(--dim);
      font-weight: 700;
      line-height: 1;
    }
    .hilfeknopf:hover,
    .hilfeknopf.an {
      border-color: var(--accent);
      color: var(--accent);
    }
    .wer {
      color: var(--dim);
      text-decoration: none;
    }
    .wer:hover {
      color: var(--accent);
    }
    .rolle {
      margin-left: 0.35rem;
      padding: 0 0.4rem;
      border: 1px solid var(--accent);
      border-radius: 10px;
      color: var(--accent);
      font-size: 0.75rem;
    }
    .warnung {
      margin: 0;
      padding: 0.5rem 1.5rem;
      background: var(--surface);
      border-bottom: 1px solid var(--warn);
      color: var(--warn);
    }
    .neu {
      margin: 0;
      padding: 0.4rem 1.5rem;
      background: var(--chip);
      border-bottom: 1px solid var(--accent);
      text-align: center;
    }
    .neu button {
      margin-left: 0.5rem;
    }
    /* Das Banner liegt über der Seite und verschiebt nichts — sonst
       spränge der Inhalt bei jeder langsamen Antwort. */
    .banner-ort {
      position: sticky;
      top: 0;
      z-index: 10;
      height: 0;
    }
    .banner {
      margin: 0;
      padding: 0.35rem 1.5rem;
      background: var(--chip);
      border-bottom: 1px solid var(--accent);
      color: var(--ink);
      font-size: 0.9rem;
      text-align: center;
      box-shadow: 0 1px 4px rgb(0 0 0 / 0.12);
    }
    .banner.fehler {
      background: var(--surface);
      border-bottom-color: var(--warn);
      color: var(--warn);
    }
    .banner button {
      margin-left: 0.5rem;
    }
    /* Am Telefon: Marke und Abmelden in einer Zeile, die Bereiche darunter
       in einer Zeile, die sich schieben lässt, statt in drei umzubrechen. */
    @media (max-width: 640px) {
      .leiste {
        padding: 0.4rem 1rem 0;
        gap: 0.25rem 0.5rem;
      }
      .bereiche {
        order: 3;
        flex: 1 0 100%;
        flex-wrap: nowrap;
        overflow-x: auto;
        margin: 0 -1rem;
        padding: 0 0.5rem 0.25rem;
      }
      .bereiche a {
        white-space: nowrap;
      }
      /* Marke, Live-Punkt, Konto und Abmelden bleiben **eine** Zeile
         (T-126): seit dem Live-Punkt rutschte „Sign out" in eine zweite,
         und der Kopf war 130 px hoch. Der Name gibt nach (Auslassung),
         die Rolle steht auf der Kontoseite. Der Suchknopf (T-138) zeigt
         hier nur die Lupe und wird mit „Sign out" kleiner. */
      .marke {
        font-size: 1.15rem;
        white-space: nowrap;
      }
      .wer {
        min-width: 0;
        flex: 0 1 auto;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .rolle {
        display: none;
      }
      .leiste > button {
        flex: none;
        padding: 0.3rem 0.6rem;
        font-size: 0.85rem;
      }
      /* Das „?“ (T-205) kleiner, und die Abstände oben enger — sonst
         bräche „Sign out" wieder in eine zweite Zeile. */
      .leiste > .hilfeknopf {
        width: 1.4rem;
        height: 1.4rem;
        padding: 0;
        font-size: 0.8rem;
      }
      .untermenue {
        padding: 0.3rem 1rem;
      }
      .suchtext,
      .neutext {
        display: none;
      }
    }
  `,
})
export class App {
  protected readonly session = inject(Session);
  private readonly router = inject(Router);
  /** Wo steht, was Daten löschen kann und wie man es rückgängig macht. */
  protected readonly betrieb =
    'https://github.com/Mrfudog/Atlas-Mentis/blob/preprod/docs/Betrieb.md#was-daten-löschen-kann';
  protected readonly bereiche = BEREICHE.filter((b) => b.weg !== 'play');
  /** Die Filtergruppen je Seite (T-137) — für die Untermenüs. */
  protected readonly gruppen = inject(Filtergruppen);
  protected readonly alle = ALLE;
  /** Welches Untermenü offen ist: der Weg der Seite. */
  protected readonly menue = signal<string | null>(null);
  /** Die laufende Kampagne in der Leiste (T-143). */
  private readonly stapel = inject(Stapel);
  private readonly bestand = inject(Bestand);
  /* Die Farben der Design-Tokens als CSS-Variablen (T-425, E-170). */
  private readonly tokenFarben = inject(TokenFarben);

  protected readonly api = inject(Api);
  protected readonly suche = inject(Suche);
  /** Wohin dieser Betrachter gehört, und ob die Basis-Leiste steht (T-342). */
  protected readonly heim = inject(Heim);
  /** Was neu ist (T-157) — der Stand gehört zum Konto. */
  protected readonly neues = inject(Neues);
  protected readonly neuTitel = computed(() => {
    const n = this.neues.anzahl();
    return n ? `What's new: ${n} since your last visit` : "What's new";
  });
  /** Die Hilfe der Seite (T-205): offen oder zu, und für welche Adresse. */
  protected readonly hilfeOffen = signal(false);
  /** Die Glossarleiste (T-242): offen, sobald ein Begriff geöffnet wird. */
  protected readonly glossar = inject(Glossar);
  protected readonly adresse = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  /** Der Live-Kanal (T-116) — hier geholt, damit er mit der Anmeldung steht. */
  protected readonly live = inject(Live);
  /** Ob gerade sichtbar gewartet wird: erst wenn eine Anfrage länger als
   *  300 ms läuft (REQ-246). Darunter wäre der Hinweis nur ein Flackern. */
  protected readonly wartet = signal(false);
  /** Was geladen wird, jedes Wort einmal: „registry, list". */
  protected readonly geladen = computed(() => [...new Set(this.api.laufend())].join(', '));
  private uhr: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    /* Zurück an dieselbe Stelle einer Liste (T-185) — einmal geholt, hört er mit. */
    inject(Rueckweg);
    void this.session.load();
    /* Die Gruppen gehören zum Konto und zur Kampagne: neu nach Anmelden,
       Abmelden und jedem Wechsel der Sicht (REQ-241). */
    let vorher: string | null = null;
    effect(() => {
      const wer = this.session.angemeldet() ? `${this.session.user()?.id}|${this.session.viewAs()?.id ?? ''}` : null;
      untracked(() => {
        /* Eine andere Sicht sieht andere Artikel (T-269): das Geöffnete neu holen. */
        if (vorher && wer && vorher !== wer) this.bestand.sichtGewechselt();
        vorher = wer;
        this.menue.set(null);
        if (wer) void this.gruppen.laden(true);
        else this.gruppen.vergessen();
        if (wer) void this.stapel.laden();
        else this.stapel.vergessen();
        if (this.session.angemeldet()) void this.neues.laden();
        else this.neues.vergessen();
      });
    });
    effect(() => {
      const laeuft = this.api.laufend().length > 0;
      clearTimeout(this.uhr);
      if (!laeuft) this.wartet.set(false);
      else if (!this.wartet()) this.uhr = setTimeout(() => this.wartet.set(true), 300);
    });
  }

  protected menueUm(seite: string): void {
    this.menue.set(this.menue() === seite ? null : seite);
  }
  protected seitenLabel(seite: string): string {
    return BEREICHE.find((b) => b.weg === seite)?.label ?? 'Compendium';
  }

  /** Strg+K (⌘K) überall, `/` ausserhalb von Feldern: die Suche auf (T-138). */
  @HostListener('document:keydown', ['$event'])
  protected tasten(ev: KeyboardEvent): void {
    if (!this.session.angemeldet() || ev.defaultPrevented) return;
    const strgK = (ev.ctrlKey || ev.metaKey) && !ev.altKey && ev.key.toLowerCase() === 'k';
    const schraeg = ev.key === '/' && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !tipptGerade(ev.target);
    if (!strgK && !schraeg) return;
    ev.preventDefault();
    this.suche.oeffnen();
  }

  protected neuLaden(): void {
    location.reload();
  }

  protected readonly warnung = signal<string | null>(null);

  /** Die Sicht verlassen und zurück auf die Kampagnenseite, von der man kam. */
  protected async sichtVerlassen(): Promise<void> {
    await this.session.viewAsUser(null);
    await this.router.navigateByUrl('/campaign');
  }

  protected async abmelden(): Promise<void> {
    this.warnung.set(await this.session.logout());
    await this.router.navigateByUrl('/login');
  }
}
