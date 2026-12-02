import { Component, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, ApiError, type Spieltisch } from '../kern/api';

/**
 * **Der Stand der Kampagne, gesetzt in Play** (REQ-411, REQ-412,
 * Auftrag der Leitung 02.12.2026): in der Leitungsansicht von Play eine
 * Leiste mit der **aktuellen Sitzung** (Play öffnet sie für alle, wenn die
 * Adresse keine nennt), dem **Modus** Vorbereitung/Spiel (im Modus „Prep"
 * öffnet die Bühne der Leitung auf dem Kampagnenboard, Spielende sehen „noch
 * nicht begonnen") und den **weiteren Boards**, die die Leitung auf der
 * Bühne umschalten kann. Gespeichert an der Kampagne
 * (`PUT /api/campaigns/:c/state`); die Spieleransicht bleibt, wie sie ist.
 *
 * **Platz für Widgets:** was zwischen `<nw-kampagnenstand>` und
 * `</nw-kampagnenstand>` steht, zeigt die Leiste rechts (`ng-content`) —
 * dort kommt das Inspiration-Widget hin, ohne dass diese Datei es kennt.
 */
@Component({
  selector: 'nw-kampagnenstand',
  imports: [RouterLink],
  template: `
    @if (tisch(); as t) {
      <section class="stand" aria-label="Campaign state">
        <!-- Zugeklappt eine Zeile, damit am Telefon die Karte im Bild bleibt. -->
        <details class="auf" [open]="offen()" (toggle)="offen.set($any($event.target).open)">
          <summary>
            <span class="titel">Campaign</span>
            {{ t.state?.session?.name ?? 'newest session with a map' }}
            · <b>{{ modus() === 'prep' ? 'Prep' : modus() === 'play' ? 'Play' : 'no mode' }}</b>
            @if ((t.state?.playBoards ?? []).length) { · {{ t.state!.playBoards!.length }} boards }
          </summary>
        <div class="steuer">
          <label>
            Current session
            <select name="aktuelle-sitzung" [disabled]="speichert()" (change)="sitzung($any($event.target).value)">
              <option value="" [selected]="!t.state?.session">— newest with a map —</option>
              @for (s of t.state?.sessions ?? []; track s.id) {
                <option [value]="s.id" [selected]="s.id === t.state?.session?.id">{{ s.name }}</option>
              }
            </select>
          </label>
          <div class="modus" role="group" aria-label="Mode">
            <button type="button" [class.an]="modus() === 'prep'" [attr.aria-pressed]="modus() === 'prep'" [disabled]="speichert()" (click)="setzeModus('prep')" title="Preparing: your Play opens on the campaign board; players see that the session has not started">
              ✎ Prep
            </button>
            <button type="button" [class.an]="modus() === 'play'" [attr.aria-pressed]="modus() === 'play'" [disabled]="speichert()" (click)="setzeModus('play')" title="Playing: Play opens on the map of the session">
              ▶ Play
            </button>
          </div>
          <details class="bretter" (toggle)="bretterOffen.set($any($event.target).open)">
            <summary>Boards in Play <small>{{ (t.state?.playBoards ?? []).length }}</small></summary>
            <ul>
              @for (b of t.state?.playBoards ?? []; track b.id) {
                <li>
                  <a [routerLink]="['/artikel', b.id]">{{ b.name }}</a>
                  <button type="button" class="weg" [attr.aria-label]="'Take ' + b.name + ' out of Play'" [disabled]="speichert()" (click)="bretter({ removeBoard: b.id })">×</button>
                </li>
              } @empty {
                <li class="leer">Only the session’s and the campaign’s board. Add more for the GM:</li>
              }
            </ul>
            @if (bretterOffen()) {
              <label class="suche">
                Add a board
                <input type="search" name="board-suche" aria-label="Search a board" placeholder="Name of a board" [value]="suche()" (input)="tippen($any($event.target).value)" />
              </label>
              @if (treffer().length) {
                <ul class="treffer" aria-label="Boards found">
                  @for (h of treffer(); track h.id) {
                    <li><button type="button" [disabled]="speichert()" (click)="bretter({ addBoard: h.id })">+ {{ h.name }}</button></li>
                  }
                </ul>
              }
            }
          </details>
        </div>
        </details>
        <!-- Platz für Widgets der Leitung (Inspiration, REQ-411). -->
        <div class="widgets"><ng-content /></div>
        @if (fehler(); as f) {
          <p class="fehler" role="alert">{{ f }}</p>
        }
      </section>
    }
  `,
  styles: `
    .stand {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.5rem 1rem;
      margin: 0 0 0.75rem;
      padding: 0.45rem 0.7rem;
      border: 1px dashed var(--line);
      border-radius: 8px;
    }
    .auf {
      min-width: 0;
      flex: 1 1 16rem;
    }
    .auf > summary {
      cursor: pointer;
      font-size: 0.9rem;
      min-height: 1.8rem;
      line-height: 1.8rem;
    }
    .titel {
      font-family: var(--caps);
      color: var(--accent);
      margin-right: 0.3rem;
    }
    .steuer {
      margin-top: 0.4rem;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.4rem 1rem;
      min-width: 0;
    }
    label {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      font-size: 0.9rem;
    }
    select {
      max-width: 14rem;
    }
    .modus {
      display: inline-flex;
      border: 1px solid var(--line);
      border-radius: 6px;
      overflow: hidden;
    }
    .modus button {
      border: 0;
      background: none;
      padding: 0.3rem 0.7rem;
      cursor: pointer;
      color: var(--ink);
      min-height: 2rem;
    }
    .modus button.an {
      background: var(--chip);
      font-weight: 700;
    }
    .bretter > summary {
      cursor: pointer;
      font-size: 0.9rem;
    }
    .bretter small {
      color: var(--dim);
    }
    .bretter ul {
      list-style: none;
      margin: 0.3rem 0;
      padding: 0;
      display: grid;
      gap: 0.2rem;
    }
    .bretter li {
      display: flex;
      gap: 0.4rem;
      align-items: center;
    }
    .weg {
      border: 1px solid var(--line);
      background: none;
      border-radius: 4px;
      cursor: pointer;
      min-width: 1.8rem;
    }
    .treffer {
      display: flex !important;
      flex-wrap: wrap;
      gap: 0.3rem !important;
    }
    .treffer button {
      border: 1px solid var(--line);
      background: none;
      border-radius: 6px;
      padding: 0.2rem 0.5rem;
      cursor: pointer;
    }
    .widgets:empty {
      display: none;
    }
    .leer {
      color: var(--dim);
      font-size: 0.85rem;
    }
    .fehler {
      flex-basis: 100%;
      margin: 0;
      color: var(--danger, #a33);
    }
  `,
})
export class Kampagnenstand {
  private readonly api = inject(Api);
  readonly tisch = input<Spieltisch | null>(null);
  /** Gespeichert: Play und Spieltisch fragen neu, was jetzt gilt. */
  readonly geaendert = output<void>();

  protected readonly speichert = signal(false);
  protected readonly fehler = signal<string | null>(null);
  protected readonly bretterOffen = signal(false);
  /** Aufgeklappt? Zu Beginn zu — eine Zeile, die sagt, was gilt. */
  protected readonly offen = signal(false);
  protected readonly suche = signal('');
  protected readonly treffer = signal<{ id: string; name: string }[]>([]);
  protected readonly modus = computed(() => this.tisch()?.state?.mode ?? null);
  protected readonly ids = computed(() => (this.tisch()?.state?.playBoards ?? []).map((b) => b.id));

  protected sitzung(id: string): Promise<void> {
    return this.setze({ session: id || null });
  }

  protected setzeModus(mode: 'prep' | 'play'): Promise<void> {
    return this.modus() === mode ? Promise.resolve() : this.setze({ mode });
  }

  protected async bretter(patch: { addBoard?: string; removeBoard?: string }): Promise<void> {
    await this.setze(patch);
    this.suche.set('');
    this.treffer.set([]);
  }

  private lauf = 0;
  private zeitgeber: ReturnType<typeof setTimeout> | null = null;
  protected tippen(q: string): void {
    this.suche.set(q);
    if (this.zeitgeber) clearTimeout(this.zeitgeber);
    if (q.trim().length < 2) {
      this.treffer.set([]);
      return;
    }
    /* Erst nach einer Pause fragen — keine Frage je Tastendruck (P1). */
    this.zeitgeber = setTimeout(() => void this.frage(q.trim()), 250);
  }

  private async frage(q: string): Promise<void> {
    const n = ++this.lauf;
    try {
      const r = await this.api.search({ q, type: ['Board'], limit: 8 });
      if (n !== this.lauf) return;
      const schon = new Set([...this.ids(), ...(this.tisch()?.boards ?? []).map((b) => b.id)]);
      this.treffer.set(r.rows.filter((h) => !schon.has(h.id)).map((h) => ({ id: h.id, name: h.name })));
    } catch {
      if (n === this.lauf) this.treffer.set([]);
    }
  }

  private async setze(patch: { session?: string | null; mode?: 'prep' | 'play'; addBoard?: string; removeBoard?: string }): Promise<void> {
    const kampagne = this.tisch()?.campaign?.id;
    if (!kampagne) return;
    this.speichert.set(true);
    this.fehler.set(null);
    try {
      await this.api.setCampaignState(kampagne, patch);
      this.geaendert.emit();
    } catch (e) {
      this.fehler.set(e instanceof ApiError ? e.message : 'The campaign state could not be saved. Try again; if it stays, reload the page.');
    } finally {
      this.speichert.set(false);
    }
  }
}
