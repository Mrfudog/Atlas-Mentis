import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { sessionState, type Entity } from '@nw/model';
import { Api, ApiError, type Tisch } from '../kern/api';
import { Bestand } from '../kern/bestand';
import { KurzLink } from '../kern/kurzansicht';
import { Session } from '../kern/session';

/**
 * **Auf dem Tisch** (#542) — an der Sitzung, im Element `live`: welche
 * Karte, Szene und welcher Kampf gerade laufen (`Session.activeMap`,
 * `activeScene`, `activeEncounter`). Bis hierher stand das nur in den
 * Feldern, und ein leeres Feld zeigt die Seite nicht: die Leitung fand
 * „Map on the table" nur über „+ Add field", obwohl Play genau darauf
 * verwies.
 *
 * Die Leitung wählt hier die Karte: eine Vorlage geht über
 * `POST /api/play/take` als Instanz auf den Tisch (T-289) — dieselbe
 * Rechnung wie „Take into play" in Play, keine zweite. Welche Vorlagen es
 * gibt und ob die Instanz freigegeben ist, sagt `GET /api/play`; gefragt
 * wird es nur für die Leitung (P1), Spielende sehen Namen und Links.
 */
@Component({
  selector: 'nw-auf-dem-tisch',
  imports: [RouterLink, KurzLink],
  template: `
    <section class="tisch" aria-label="On the table">
      <h3>On the table</h3>
      <dl>
        <dt>Map</dt>
        <dd>
          @if (karte(); as k) {
            <a [routerLink]="['/artikel', k]" [nwQuick]="k">{{ name(k) }}</a>
            @if (leitet() && tisch(); as t) {
              @if (t.inPlay) {
                <span class="marke">in play</span>
                <span class="marke" [class.warn]="!t.released">{{ t.released ? 'released' : 'not released — players do not see it' }}</span>
              } @else {
                <span class="marke warn">template — not in play yet</span>
              }
            }
            · <a class="spielen" [routerLink]="['/play']" [queryParams]="{ session: sitzung().id }">Open in Play</a>
          } @else {
            <span class="dim">No map on the table.</span>
          }
          @if (leitet() && tisch()) {
            <label class="wahl">
              {{ karte() ? 'Change map' : 'Put a map on the table' }}
              <select [disabled]="laeuft()" (change)="nehmen($any($event.target).value); $any($event.target).value = ''" aria-label="Put a map on the table">
                <option value=""></option>
                @for (m of tisch()!.maps; track m.id) { <option [value]="m.id">{{ m.name }}</option> }
              </select>
            </label>
          }
        </dd>
        @if (szene(); as s) {
          <dt>Scene</dt>
          <dd><a [routerLink]="['/artikel', s]" [nwQuick]="s">{{ name(s) }}</a></dd>
        }
        @if (kampf(); as f) {
          <dt>Fight</dt>
          <dd><a [routerLink]="['/artikel', f]" [nwQuick]="f">{{ name(f) }}</a></dd>
        }
      </dl>
      @if (meldung(); as m) { <p [class.fehler]="nein()" role="status">{{ m }}</p> }
    </section>
  `,
  styles: `
    .tisch { display: flex; flex-direction: column; gap: 0.4rem; }
    .tisch h3 { margin: 0; }
    /* minmax(0, …) und min-width: 0 (#542): sonst wächst die Spalte mit dem
       längsten Kartennamen in der Wahl, und am Telefon wird die ganze Seite
       breiter als der Schirm (sitzung-ablauf.spec im CI). */
    dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 0.3rem 0.8rem; margin: 0; }
    dt { font-weight: 600; }
    dd { margin: 0; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 0.2rem 0.6rem; }
    .marke { font-size: 0.85rem; padding: 0 0.4rem; border: 1px solid var(--rule, currentColor); border-radius: 0.6rem; }
    .warn { color: var(--warn); }
    .wahl { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; min-width: 0; max-width: 100%; }
    select { min-height: 32px; min-width: 0; max-width: 100%; }
    .dim { color: var(--dim); }
    .fehler { color: var(--warn); }
  `,
})
export class AufDemTisch {
  readonly sitzung = input.required<Entity>();

  protected readonly session = inject(Session);
  private readonly api = inject(Api);
  private readonly bestand = inject(Bestand);

  /** Leitung (Anzeige, keine Kontrolle): der Server prüft beim Nehmen (`leitetTisch`). */
  protected readonly leitet = computed(() => this.session.leitung());
  protected readonly tisch = signal<Tisch | null>(null);
  protected readonly laeuft = signal(false);
  protected readonly meldung = signal('');
  protected readonly nein = signal(false);

  private readonly stand = computed(() => sessionState(this.sitzung()) as { activeMap?: unknown; activeScene?: unknown; activeEncounter?: unknown });
  private feld(k: 'activeMap' | 'activeScene' | 'activeEncounter'): string | null {
    const v = this.stand()[k];
    return typeof v === 'string' && v ? v : null;
  }
  private readonly karteId = computed(() => this.feld('activeMap'));
  private readonly szeneId = computed(() => this.feld('activeScene'));
  private readonly kampfId = computed(() => this.feld('activeEncounter'));
  /* Gezeigt wird nur, wessen Namen dieser Betrachter kennt: eine Karte im
     Spiel ist für Spielende bis zur Freigabe nicht da (T-289) — eine Id als
     Link führte auf „nicht gefunden". */
  private sichtbar(id: string | null): string | null {
    return id && this.bestand.name()(id) ? id : null;
  }
  protected readonly karte = computed(() => this.sichtbar(this.karteId()));
  protected readonly szene = computed(() => this.sichtbar(this.szeneId()));
  protected readonly kampf = computed(() => this.sichtbar(this.kampfId()));

  protected name(id: string): string {
    return this.bestand.name()(id) ?? id;
  }

  /** Je Sitzung und Karte einmal gefragt (P2): wechselt die Karte, gilt ein neuer Stand. */
  private gefragt = '';
  constructor() {
    effect(() => {
      const ids = [this.karteId(), this.szeneId(), this.kampfId()].filter((x): x is string => !!x);
      if (ids.length) untracked(() => void this.bestand.holen(ids));
    });
    effect(() => {
      const id = this.sitzung().id;
      const schluessel = `${id}|${this.karteId() ?? ''}`;
      if (!this.leitet() || schluessel === this.gefragt) return;
      this.gefragt = schluessel;
      untracked(() => void this.tischHolen(id));
    });
  }

  private async tischHolen(id: string): Promise<void> {
    try {
      const t = await this.api.play(id);
      if (this.sitzung().id === id) this.tisch.set(t.session === id ? t : null);
    } catch {
      this.tisch.set(null);
    }
  }

  protected async nehmen(map: string): Promise<void> {
    if (!map) return;
    const id = this.sitzung().id;
    this.laeuft.set(true);
    this.meldung.set('');
    try {
      const r = await this.api.takeIntoPlay({ session: id, map });
      /* Was die Leitung schreibt, sagt `/api/me` — die neue Instanz gehört dazu. */
      await this.session.load(true);
      /* Der neue Stand einmal (P2): kommt die Sitzung mit der Instanz zurück, fragt der Effekt nicht noch einmal. */
      this.gefragt = `${id}|${r.map ?? ''}`;
      await Promise.all([this.bestand.oeffnen(id, true), this.tischHolen(id)]);
      this.nein.set(false);
      this.meldung.set('The map is on the table, in play — release it on the map when the players should see it.');
    } catch (e) {
      const body = e instanceof ApiError ? (e.body as { error?: string } | undefined) : undefined;
      this.nein.set(true);
      this.meldung.set(body?.error ?? `The map could not be put on the table: ${String((e as Error).message ?? e)}. Reload the page and try again.`);
    } finally {
      this.laeuft.set(false);
    }
  }
}
