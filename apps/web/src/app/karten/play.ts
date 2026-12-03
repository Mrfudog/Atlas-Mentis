import { Component, DestroyRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Api, type Spieltisch, type Tisch } from '../kern/api';
import { Live } from '../kern/live';
import { WurfZiel } from '../kern/wurfziel';
import { Initiative } from './initiative';
import { Karte } from './karte';
import { Zugplaner } from './zugplaner';
import { Board } from '../boards/board';
import { PlayLeiste } from './play-leiste';
import { SpieltischTeil } from './spieltisch';
import { Kampagnenstand } from './kampagnenstand';

/**
 * **Play › Map** (T-115, CLAUDE.md „Play ist ein Schirm"): die Karte, die
 * an der laufenden Sitzung liegt (`SessionState.activeMap`). Was gerade
 * läuft, steht an der Sitzung und nicht am Schirm — sonst zeigte der Beamer
 * etwas anderes als der Laptop.
 *
 * `?map=` zeigt eine andere Karte, ohne die Sitzung zu ändern: wer in eine
 * Unterkarte hineinzoomt, schaut hinein, und der Tisch bleibt, wo er ist.
 * `?session=` wählt eine andere Sitzung. Ändert die Leitung `activeMap`,
 * kommt das über den Live-Kanal (T-116), und die Seite fragt neu.
 *
 * **Auf dem Tisch liegt eine Instanz** (T-289): „Take into play" macht aus
 * der Vorlage die Karte dieser Sitzung. Spielende sehen sie erst nach der
 * Freigabe — bis dahin steht hier „No map is on the table", und die
 * Freigabe kommt als Artikel-Ereignis über den Live-Kanal.
 */
@Component({
  selector: 'nw-play',
  imports: [Board, SpieltischTeil, PlayLeiste, RouterLink, Initiative, Karte, Zugplaner, Kampagnenstand],
  /* Würfe auf diesem Schirm gehören zur Sitzung am Tisch (T-172). */
  providers: [WurfZiel],
  template: `
    <div class="seite vollbild-ziel">
      <!-- Play als Sammlung der Dashboards der aufgeschalteten Ebenen (D106). -->
      <nw-play-leiste />
      <header class="kopf">
        <h1>Play @if (tischDaten(); as td) { <span class="rolle" [class.gm]="td.leads">{{ td.leads ? 'GM' : 'Player' }}</span> }</h1>
        @if (tisch(); as t) {
          <div class="wahl">
            @if (t.sessions.length) {
              <label>
                Session
                <select (change)="sitzung($any($event.target).value)">
                  @for (s of t.sessions; track s.id) {
                    <option [value]="s.id" [selected]="s.id === t.session">
                      {{ s.name }}{{ s.mapName ? ' · ' + s.mapName : '' }}
                    </option>
                  }
                </select>
              </label>
              @if (t.session) {
                <a [routerLink]="['/artikel', t.session]">Session article</a>
              }
            }
            <a routerLink="/maps">All maps</a>
            @if (karteId() && karteId() !== t.map && t.map) {
              <a [routerLink]="['/play']" [queryParams]="{ map: null }" queryParamsHandling="merge">Back to the table map</a>
            }
          </div>
        }
      </header>

      <!-- REQ-411: Spielende sehen nur, dass noch vorbereitet wird; die Leiste der Leitung steht unter der Bühne. -->
      @if (tischDaten(); as td) {
        @if (!td.leads && td.state?.mode === 'prep') {
          <p class="vorbereitung" role="status">The GM is preparing — the session has not started yet.</p>
        }
      }
      @if (fehler(); as f) {
        <p class="leer" role="alert">{{ f }}</p>
      } @else if (!tisch()) {
        <p class="leer">Loading…</p>
      } @else {
        <!-- **Die Bühne** (Auftrag der Leitung 01.12.2026): das Board der Sitzung gross in der
             Mitte, die Karte daneben umschaltbar; darunter die Panels des Spieltischs. -->
        <section class="spielbuehne" [class.mit-karte]="buehne() === 'map'" aria-label="Stage">
          @if (bretter().length || karteId()) {
            <nav class="spielbuehne-wahl" aria-label="On the stage">
              @for (b of bretter(); track b.id) {
                <button type="button" [class.an]="buehne() === b.id" [attr.aria-pressed]="buehne() === b.id" (click)="zeige(b.id)">
                  <span aria-hidden="true">▦</span> {{ b.name }}@if (b.of === 'extra') { <small class="nur-gm">GM</small> }
                </button>
              }
              @if (karteId()) {
                <button type="button" [class.an]="buehne() === 'map'" [attr.aria-pressed]="buehne() === 'map'" (click)="zeige('map')">
                  <span aria-hidden="true">⌖</span> Map @if (tisch()?.encounter) { <span class="live">fight</span> }
                </button>
              } @else {
                <span class="leer kein-plan">No map is on the table.</span>
              }
            </nav>
          }
          @if (buehne() === 'map' && karteId(); as id) {
            <nw-karte
              #karte
              [id]="id"
              ort="play"
              [sitzung]="tisch()?.session ?? null"
              [gross]="true"
              [planung]="zp.planung()"
              [zugplan]="zp.da()"
              [zugZahl]="zp.wartet()"
              [initiative]="!!tisch()?.encounter"
              (planTipp)="zp.tipp($event)"
              (planWarnungen)="zp.warnungen.set($event)"
              (insSpiel)="genommen()"
            >
              <nw-zugplaner nwZug #zp [karte]="id" />
              @if (tisch()?.encounter; as enc) {
                <nw-initiative nwInitiative [begegnung]="enc" />
              }
            </nw-karte>
          } @else if (brettId(); as b) {
            <nw-board class="brett" [id]="b" [eingebettet]="true" />
          } @else {
            <section class="ohne">
              <p>
                No map is on the table.
                @if (tisch()?.session) {
                  Choose one under <i>On the table</i> on the
                  <a [routerLink]="['/artikel', tisch()!.session]">session</a> — or open one here:
                } @else {
                  There is no session with a map yet. Open one here:
                }
              </p>
              <ul>
                @for (m of tisch()?.maps ?? []; track m.id) {
                  <li><a [routerLink]="['/play']" [queryParams]="{ map: m.id }">{{ m.name }}</a></li>
                } @empty {
                  <li class="leer">No maps yet. A map is an image with a grid — <a routerLink="/maps">create one under Maps</a>.</li>
                }
              </ul>
            </section>
          }
        </section>
        @if (buehne() !== 'map' && tisch()?.encounter; as enc) {
          <!-- Läuft ein Kampf und steht das Board vorn, steht die Initiative gleich darunter. -->
          <div class="panel-initiative">
            <nw-initiative class="tracker" [begegnung]="enc" />
          </div>
        }
        <!-- Der Stand der Kampagne (REQ-411, REQ-412): unter der Bühne, damit die Karte beim Laden nicht springt. -->
        @if (tischDaten()?.leads) {
          <nw-kampagnenstand [tisch]="tischDaten()" (geaendert)="standGeaendert()" />
        }
        <!-- Der Spieltisch: Figur, Gruppe, Inventar, Besitz, Dashboards; die Leitung dazu Szene und Sitzung. -->
        <nw-spieltisch [sitzung]="tisch()?.session ?? null" (geladen)="tischDaten.set($event)" />
      }
    </div>
  `,
  styles: `
    .seite {
      padding: 1rem 1.5rem 2rem;
    }
    .kopf {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem 1.5rem;
      margin-bottom: 0.5rem;
    }
    h1 {
      margin: 0;
      font-family: var(--caps);
      font-size: 1.6rem;
      color: var(--accent);
    }
    .wahl {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 1rem;
    }
    .wahl label {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
    }
    .wahl select {
      max-width: 60vw;
      min-height: 36px;
    }
    .leer {
      color: var(--dim);
    }
    .tracker {
      margin-top: 0.75rem;
    }
    /* HUD: Rolle als Marke im Titel. */
    .rolle {
      display: inline-block;
      margin-left: 0.5rem;
      padding: 0.1rem 0.5rem;
      border-radius: 999px;
      font-size: 0.75rem;
      vertical-align: middle;
      background: var(--chip);
      color: var(--ink);
      font-family: inherit;
    }
    .vorbereitung {
      margin: 0 0 0.75rem;
      padding: 0.4rem 0.7rem;
      border-left: 3px solid var(--accent);
      background: var(--chip);
    }
    .nur-gm {
      font-size: 0.7rem;
      color: var(--dim);
    }
    .rolle.gm {
      background: var(--accent);
      color: var(--bg);
    }
    .spielbuehne {
      border: 1px solid var(--line);
      border-radius: 10px;
      padding: 0.5rem;
      background: var(--paper, transparent);
    }
    /* Steht die Karte vorn, bekommt sie die volle Breite wie vorher: kein Rahmen, kein
       Innenabstand — sonst stösst ein grosses Token am Telefon an seine Höchstgrösse. */
    .spielbuehne.mit-karte {
      padding: 0;
      border: 0;
      background: none;
    }
    .spielbuehne-wahl {
      display: flex;
      flex-wrap: wrap;
      gap: 0.35rem;
      margin-bottom: 0.5rem;
    }
    .spielbuehne-wahl button {
      min-height: 36px;
      padding: 0.25rem 0.75rem;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: none;
      color: var(--ink);
      cursor: pointer;
    }
    .spielbuehne-wahl button.an {
      background: var(--chip);
      font-weight: 700;
    }
    .kein-plan {
      align-self: center;
      font-size: 0.9em;
    }
    .live {
      margin-left: 0.3rem;
      padding: 0 0.35rem;
      border-radius: 4px;
      background: var(--accent);
      color: var(--bg);
      font-size: 0.75em;
    }
    /* Das Board als Bühne: gross, aber nie höher als der Bildschirm. */
    .brett {
      display: block;
      height: min(70vh, 720px);
      overflow: hidden;
    }
    .panel-initiative {
      margin-top: 1rem;
    }
    /* Vollbild der Karte (T-203): die ganze Seite, damit der Zugplan dabei bleibt — ohne Kopf. */
    .seite:fullscreen {
      background: var(--bg);
      overflow: auto;
      padding: 0.5rem 0.75rem;
    }
    .seite:fullscreen .kopf {
      display: none;
    }
    @media (max-width: 640px) {
      .seite {
        padding: 0.75rem 1rem 1.5rem;
      }
    }
  `,
})
export class Play {
  /** Aus der Adresse (`withComponentInputBinding`). */
  readonly map = input<string | undefined>(undefined);
  readonly session = input<string | undefined>(undefined);

  private readonly api = inject(Api);
  private readonly router = inject(Router);
  /** Der Zugplaner (T-198), wenn eine Karte daliegt — als Werkzeug in ihrer Leiste (T-325). */
  protected readonly zp = viewChild<Zugplaner>('zp');
  private readonly karte = viewChild<Karte>('karte');
  private readonly tischTeil = viewChild(SpieltischTeil);
  protected readonly tisch = signal<Tisch | null>(null);
  protected readonly fehler = signal<string | null>(null);
  protected readonly karteId = computed(() => this.map() || this.tisch()?.map || null);
  /** Was der Spieltisch geholt hat (`GET /api/play/table`): die Boards der Bühne und die Rolle. */
  protected readonly tischDaten = signal<Spieltisch | null>(null);
  protected readonly bretter = computed(() => this.tischDaten()?.boards ?? []);
  /** Von Hand gewählt: ein Board oder die Karte; sonst gilt die Vorgabe. */
  private readonly gewaehlt = signal<string | null>(null);
  /**
   * **Was auf der Bühne steht:** die Wahl, solange es sie gibt; sonst die
   * Karte, wenn eine auf dem Tisch liegt oder die Adresse sie nennt; sonst
   * das erste Board (das der Sitzung vor dem der Kampagne).
   */
  protected readonly buehne = computed<string | null>(() => {
    const w = this.gewaehlt();
    const b = this.bretter();
    if (w === 'map' && this.karteId()) return 'map';
    if (w && b.some((x) => x.id === w)) return w;
    /* REQ-411: im Modus „Prep" öffnet die Leitung auf dem Kampagnenboard. */
    const td = this.tischDaten();
    if (td?.leads && td.state?.mode === 'prep') {
      const kb = b.find((x) => x.of === 'campaign');
      if (kb) return kb.id;
    }
    /* Eine Karte auf dem Tisch ist, worauf man gerade schaut (die Leitung hat sie hingelegt). */
    if (this.karteId()) return 'map';
    return b[0]?.id ?? (this.karteId() ? 'map' : null);
  });
  protected readonly brettId = computed(() => {
    const x = this.buehne();
    return x && x !== 'map' ? x : null;
  });

  constructor() {
    const ziel = inject(WurfZiel);
    effect(() => ziel.sitzung.set(this.tisch()?.session ?? null));
    /* Fragt ein Zug um eine Reaktion (Gelegenheitsangriff), geht „Plan turn“ auf — die Frage steht dort. */
    effect(() => {
      if (this.zp()?.fragt()) untracked(() => this.karte()?.werkzeugOeffnen('zug'));
    });
    effect(() => {
      const s = this.session();
      untracked(() => this.holen(s));
    });
    /* **Play folgt der Sitzung** (T-116): legt die Leitung eine andere
       Karte auf den Tisch, wechselt jeder Schirm, der dieser Sitzung folgt —
       der Beamer wie das Telefon. Wer gerade in eine Unterkarte schaut
       (`?map=`), bleibt dort; „Back to the table map" bringt ihn zurück. */
    const ab = inject(Live).onSitzung((z) => {
      const t = this.tisch();
      if (!t || z.id === t.session || !t.session) this.holen(this.session());
    });
    /* Eine Karte, die erst jetzt sichtbar wird (Freigabe, T-289) oder
       verschwindet: neu fragen, was auf dem Tisch liegt. */
    const abKarte = inject(Live).onArtikel((e) => {
      const t = this.tisch();
      if (!t) return;
      if ((e.type === 'Map' && !t.map) || e.id === t.map) this.holen(this.session());
    });
    /* REQ-411: die Leitung ändert Sitzung oder Modus an der Kampagne — jeder Schirm fragt neu. */
    const abKampagne = inject(Live).onArtikel((e) => {
      if (e.id && e.id === this.tisch()?.campaign?.id) this.standGeaendert();
    });
    /* Etwas verpasst (`reset`, T-399): neu fragen, was auf dem Tisch liegt. */
    const abNeu = inject(Live).onNeu((was) => {
      if (was === 'reset') this.holen(this.session());
    });
    inject(DestroyRef).onDestroy(() => {
      ab();
      abKarte();
      abNeu();
      abKampagne();
    });
  }

  /** Die Leitung hat die Karte ins Spiel genommen: die Sitzung zeigt jetzt auf die Instanz. */
  protected genommen(): void {
    void this.router.navigate(['/play'], { queryParams: { session: this.tisch()?.session ?? null, map: null } });
    this.holen(this.session());
  }

  private lauf = 0;
  private holen(session: string | undefined): void {
    const n = ++this.lauf;
    this.api
      .play(session)
      .then((t) => {
        if (n !== this.lauf) return;
        this.tisch.set(t);
        this.fehler.set(null);
      })
      .catch((e: Error) => {
        if (n === this.lauf) this.fehler.set(e.message);
      });
  }

  /** Der Stand der Kampagne hat sich geändert: was auf dem Tisch liegt und den Spieltisch neu fragen. */
  protected standGeaendert(): void {
    this.gewaehlt.set(null);
    this.holen(this.session());
    this.tischTeil()?.neu();
  }

  protected zeige(was: string): void {
    this.gewaehlt.set(was);
  }

  protected sitzung(id: string): void {
    void this.router.navigate(['/play'], { queryParams: { session: id, map: null } });
  }
}
