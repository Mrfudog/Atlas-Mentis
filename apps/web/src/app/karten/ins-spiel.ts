import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, ApiError, type Tisch } from '../kern/api';
import { Session } from '../kern/session';

/**
 * **„Take into play" auf der Artikelseite einer Karte** (#542, T-289): bis
 * hierher stand der Knopf nur in Play mit gewählter Sitzung — wer die
 * Karte über ihre Seite öffnete, fand ihn nicht. Hier wählt die Leitung
 * die Sitzung (vorgewählt die aktuelle der Kampagne, REQ-411, wie Play sie
 * aus `GET /api/play` kennt) und legt die Karte über `POST /api/play/take`
 * als Instanz auf deren Tisch — dieselbe Route wie in Play.
 *
 * Gefragt wird `GET /api/play` nur für die Leitung und einmal je Karte
 * (P1, P2); Spielende bekommen diesen Teil gar nicht.
 */
@Component({
  selector: 'nw-ins-spiel',
  imports: [RouterLink],
  template: `
    <!-- Steht sofort in voller Breite (#542): kämen Wahl und Knopf erst mit der
         Antwort von /api/play, verrutschte die Karte darunter, während man
         schon auf sie zeigt (karte-rahmen.spec). -->
    @if (leitung()) {
      <span class="ins-spiel" role="group" aria-label="Take into play">
        @if (!tisch() || tisch()!.sessions.length) {
          <label>
            for
            <select [disabled]="laeuft() || !tisch()" (change)="gewaehlt.set($any($event.target).value)" aria-label="Session to put the map on">
              @if (!tisch()) { <option value="">…</option> }
              @for (s of tisch()?.sessions ?? []; track s.id) {
                <option [value]="s.id" [selected]="s.id === ziel()">{{ s.name }}{{ s.mapName ? ' · ' + s.mapName : '' }}</option>
              }
            </select>
          </label>
        }
        <button type="button" class="freigabe" [disabled]="laeuft() || !tisch()" (click)="nehmen()" [title]="ziel() ? 'Put this map on the table of the chosen session as a map in play: tokens and fog live there, the map itself stays as it is' : 'There is no session yet: the map goes into play without a table. Create a session to put it on one.'">
          Take into play
        </button>
        @if (genommen(); as g) {
          <a class="spielen" [routerLink]="['/play']" [queryParams]="g.session ? { map: g.map, session: g.session } : { map: g.map }">Open in Play</a>
        }
        @if (meldung(); as m) { <span class="meldung" [class.fehler]="nein()" role="status">{{ m }}</span> }
      </span>
    }
  `,
  styles: `
    .ins-spiel { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 0.3rem 0.5rem; }
    select { min-height: 32px; width: 12rem; }
    .fehler { color: var(--warn); }
  `,
})
export class InsSpiel {
  /** Die Vorlage, die ins Spiel soll. */
  readonly karte = input.required<string>();
  /** Die neue Instanz — die Karte holt danach ihre gespielten Stände neu. */
  readonly genommenAus = output<string>();

  private readonly api = inject(Api);
  private readonly session = inject(Session);

  protected readonly leitung = computed(() => this.session.leitung());
  protected readonly tisch = signal<Tisch | null>(null);
  protected readonly gewaehlt = signal<string | null>(null);
  protected readonly laeuft = signal(false);
  protected readonly meldung = signal('');
  protected readonly nein = signal(false);
  protected readonly genommen = signal<{ map: string; session: string | null } | null>(null);
  /** Die Zielsitzung: gewählt, sonst die aktuelle der Kampagne. */
  protected readonly ziel = computed(() => this.gewaehlt() ?? this.tisch()?.session ?? this.tisch()?.sessions[0]?.id ?? null);

  private gefragt = '';
  constructor() {
    effect(() => {
      const id = this.karte();
      /* Anzeige, keine Kontrolle: der Server prüft beim Nehmen (`leitetTisch`, 403). */
      if (!this.session.leitung() || id === this.gefragt) return;
      this.gefragt = id;
      untracked(() => void this.holen());
    });
  }

  private async holen(): Promise<void> {
    try {
      this.tisch.set(await this.api.play());
    } catch {
      this.tisch.set(null);
    }
  }

  protected async nehmen(): Promise<void> {
    this.laeuft.set(true);
    this.meldung.set('');
    try {
      const session = this.ziel();
      const r = await this.api.takeIntoPlay({ session, map: this.karte() });
      /* Was die Leitung schreibt, sagt `/api/me` — die neue Instanz gehört dazu. */
      await this.session.load(true);
      if (r.map) {
        this.genommen.set({ map: r.map, session: r.session });
        this.genommenAus.emit(r.map);
      }
      const name = this.tisch()?.sessions.find((s) => s.id === r.session)?.name;
      this.nein.set(false);
      this.meldung.set(name ? `On the table of ${name} — not released yet.` : 'In play without a session — not released yet.');
    } catch (e) {
      const body = e instanceof ApiError ? (e.body as { error?: string } | undefined) : undefined;
      this.nein.set(true);
      this.meldung.set(body?.error ?? `The map could not be taken into play: ${String((e as Error).message ?? e)}. Reload the page and try again.`);
    } finally {
      this.laeuft.set(false);
    }
  }
}
