import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, ApiError, type InspirationTisch } from '../kern/api';
import { Live } from '../kern/live';
import { PlayLeiste } from './play-leiste';

type Option = InspirationTisch['uses'][number];

/**
 * **Inspiration nach Arcadia am Tisch** (REQ-407): je Figur der Gruppe
 * Punkte (bis zum Übungsbonus) und Potenz — für alle sichtbar. Die eigene
 * Figur setzt ein („Use inspiration", Optionen mit Kurzregel und dem Text
 * des Regelartikels) und gibt ihre Potenz („Give potency"); die Leitung
 * bestätigt oder legt ein Veto ein, vergibt für heldenhafte Taten und
 * startet die Sitzung. Eine natürliche 1 schlägt einen Punkt vor.
 *
 * Eine Kachel, die auch auf dem Spieltisch stehen kann (`kompakt`): ein
 * Abruf (`GET /api/inspiration`), neu geholt, wenn der Live-Kanal eine
 * Figur der Gruppe oder einen Wurf meldet — kein Abruf je Figur (P1).
 * Gerechnet wird am Server (D8).
 */
@Component({
  selector: 'nw-inspiration',
  imports: [RouterLink],
  template: `
    <section class="insp" [class.kompakt]="kompakt()" [attr.aria-labelledby]="kompakt() ? null : 'insp-titel'" [attr.aria-label]="kompakt() ? 'Inspiration' : null">
      <header class="kopf">
        @if (!kompakt()) {
          <h2 id="insp-titel">Inspiration</h2>
        }
        @if (d(); as t) {
          @if (t.session) {
            <span class="sitzung">Session: {{ t.session.name }}</span>
          }
          @if (t.rule) {
            <a class="regel" [routerLink]="['/artikel', t.rule.id]">Rules</a>
          }
          @if (t.lead && t.applies) {
            <button type="button" class="start" (click)="sitzungsbeginn()" [disabled]="laeuft()">Start session</button>
          }
        }
      </header>

      @if (fehler(); as f) {
        <p class="meldung" role="alert">{{ f }}</p>
      }
      @if (!d()) {
        <p class="leer">Loading…</p>
      } @else if (!d()!.applies) {
        <p class="leer">
          This campaign uses the inspiration of the basic rules. To play with inspiration points and potency, turn on the rule system
          <i>Inspiration</i> under <a routerLink="/campaign">Campaign › Layers</a>.
        </p>
      } @else {
        @let t = d()!;
        @if (t.lastStart) {
          <p class="hinweis">Last session start: {{ zeit(t.lastStart) }}</p>
        }

        <!-- Was auf eine Entscheidung wartet -->
        @for (n of t.nat1; track n.roll) {
          @if (n.mine || t.lead) {
            <div class="frage" role="group" [attr.aria-label]="'Natural 1 of ' + (n.actor.name ?? '')">
              <span>
                <b>{{ n.actor.name }}</b> rolled a natural 1{{ n.label ? ' (' + n.label + ')' : '' }}. Acting alone, that brings one inspiration —
                not on a group check.
              </span>
              <span class="knoepfe">
                <button type="button" (click)="nat1(n.roll, true)" [disabled]="laeuft()">+1 inspiration</button>
                <button type="button" class="leise" (click)="nat1(n.roll, false)" [disabled]="laeuft()">No</button>
              </span>
            </div>
          }
        }
        @for (c of angebote(); track c.id) {
          <div class="frage" role="group" [attr.aria-label]="'Potency of ' + c.name">
            <span><b>{{ c.name }}</b> gives their potency to <b>{{ c.offerToName }}</b> — it becomes an inspiration point there.</span>
            <span class="knoepfe">
              @if (t.lead) {
                <button type="button" (click)="entscheide(c.id, true)" [disabled]="laeuft()">Confirm</button>
                <button type="button" class="leise" (click)="entscheide(c.id, false)" [disabled]="laeuft()">Veto</button>
              } @else if (c.mine) {
                <span class="warte">Waiting for the GM</span>
                <button type="button" class="leise" (click)="entscheide(c.id, false)" [disabled]="laeuft()">Withdraw</button>
              } @else {
                <span class="warte">Waiting for the GM</span>
              }
            </span>
          </div>
        }

        <!-- Die Gruppe -->
        <ul class="figuren">
          @for (c of t.characters; track c.id) {
            <li class="figur" [class.mein]="c.mine" [attr.data-figur]="c.id">
              <div class="name">
                <a [routerLink]="['/artikel', c.id]">{{ c.name }}</a>
                @if (c.mine) {
                  <span class="marke">yours</span>
                }
              </div>
              <div class="werte">
                <span class="punkte" [attr.aria-label]="c.points + (c.cap === null ? '' : ' of ' + c.cap) + ' inspiration'" [attr.title]="c.cap === null ? 'Inspiration points — this campaign sets no maximum' : 'Inspiration points, at most ' + c.cap">
                  @for (p of reihe(c.cap ?? c.points); track $index) {
                    <span class="punkt" [class.an]="$index < c.points"></span>
                  }
                  <span class="zahl">{{ c.points }}{{ c.cap === null ? '' : '/' + c.cap }}</span>
                </span>
                <span class="potenz" [class.weg]="!c.potency" title="Potency: give it to another character, where it becomes an inspiration point">
                  ✦ {{ c.potency }} potency
                </span>
              </div>
              @if (c.mine || t.lead) {
                <div class="aktionen">
                  <button type="button" (click)="oeffne(c.id, 'use')" [disabled]="!c.points" [attr.aria-expanded]="offen() === c.id + ':use'">
                    Use inspiration
                  </button>
                  <button type="button" (click)="oeffne(c.id, 'give')" [disabled]="!c.potency || !!c.offerTo" [attr.aria-expanded]="offen() === c.id + ':give'">
                    Give potency
                  </button>
                  @if (t.lead) {
                    <span class="gm" aria-label="GM">
                      <button type="button" class="klein" (click)="vergib(c.id, 1, 0)" title="Award one inspiration point">+1 pt</button>
                      <button type="button" class="klein leise" (click)="vergib(c.id, -1, 0)" [disabled]="!c.points" title="Take one inspiration point">−1 pt</button>
                      <button type="button" class="klein" (click)="vergib(c.id, 0, 1)" title="Award one potency">+1 ✦</button>
                      <button type="button" class="klein leise" (click)="vergib(c.id, 0, -1)" [disabled]="!c.potency" title="Take one potency">−1 ✦</button>
                      @if (c.legendaryUsed) {
                        <button type="button" class="klein leise" (click)="rast(c.id)" title="The legendary action is available again">Long rest</button>
                      }
                    </span>
                  }
                </div>
                @if (offen() === c.id + ':use') {
                  <div class="wahl" role="group" aria-label="How to spend inspiration">
                    @for (o of t.uses; track o.key) {
                      <div class="option" [class.gewaehlt]="option() === o.key">
                        <button type="button" class="opt" (click)="option.set(o.key)" [attr.aria-pressed]="option() === o.key" [disabled]="o.perLongRest && c.legendaryUsed">
                          <b>{{ o.rule?.name ?? o.label }}</b>
                          <span class="takes">{{ kosten(o) }}</span>
                        </button>
                        @if (option() === o.key) {
                          <p class="kurz">{{ o.short }}</p>
                          @if (o.rule?.text) {
                            <p class="regeltext">{{ o.rule!.text }}</p>
                          }
                        }
                      </div>
                    }
                    <label class="notiz">Note <input type="text" [value]="notiz()" (input)="notiz.set($any($event.target).value)" maxlength="200" placeholder="What for (optional)" /></label>
                    <div class="knoepfe">
                      <button type="button" (click)="einsetzen(c.id)" [disabled]="!option() || laeuft()">Spend 1 inspiration</button>
                      <button type="button" class="leise" (click)="offen.set(null)">Cancel</button>
                    </div>
                  </div>
                }
                @if (offen() === c.id + ':give') {
                  <div class="wahl" role="group" aria-label="Give potency">
                    <p class="kurz">To whom? They have to be able to see or hear {{ c.name }}. {{ t.lead ? 'Given by the GM, it counts at once.' : 'The GM confirms or vetoes it.' }}</p>
                    <div class="ziele">
                      @for (z of t.characters; track z.id) {
                        @if (z.id !== c.id) {
                          <button type="button" (click)="gib(c.id, z.id)" [disabled]="voll(z) || laeuft()" [attr.title]="voll(z) ? 'Already at their maximum' : null">
                            {{ z.name }} <span class="takes">{{ z.points }}{{ z.cap === null ? '' : '/' + z.cap }}</span>
                          </button>
                        }
                      }
                    </div>
                    <button type="button" class="leise" (click)="offen.set(null)">Cancel</button>
                  </div>
                }
              }
            </li>
          } @empty {
            <li class="leer">No characters in the party yet. A character joins when a player is assigned to it, or with “member of party”.</li>
          }
        </ul>

        @if (!kompakt() && t.log.length) {
          <details class="log">
            <summary>Log ({{ t.log.length }})</summary>
            <ol>
              @for (l of t.log; track l.id) {
                <li><time>{{ zeit(l.at) }}</time> {{ l.text }}</li>
              }
            </ol>
          </details>
        }
      }
    </section>
  `,
  styles: `
    .insp { display: grid; gap: 0.6rem; }
    .kopf { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.4rem 0.8rem; }
    .kopf h2 { margin: 0; font-size: 1.25rem; }
    .kompakt .kopf h2 { font-size: 1.05rem; }
    .sitzung, .hinweis, .warte, .takes { color: var(--muted, #6b5b45); font-size: 0.85rem; }
    .hinweis { margin: 0; }
    .start { margin-left: auto; }
    button { min-height: 2.5rem; padding: 0.3rem 0.75rem; border-radius: 6px; border: 1px solid var(--line); background: var(--chip); color: var(--ink); cursor: pointer; font: inherit; }
    button:disabled { opacity: 0.45; cursor: default; }
    button.leise { background: transparent; }
    button.klein { min-height: 2.25rem; padding: 0.2rem 0.5rem; font-size: 0.85rem; }
    .meldung { margin: 0; padding: 0.4rem 0.6rem; border-left: 3px solid var(--danger, #a33); background: var(--hover); }
    .leer { color: var(--muted, #6b5b45); }
    .frage { display: flex; flex-wrap: wrap; gap: 0.4rem 0.8rem; align-items: center; justify-content: space-between; padding: 0.5rem 0.7rem; border: 1px dashed var(--line); border-radius: 8px; background: var(--hover); }
    .knoepfe { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
    .figuren { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.6rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr)); }
    .kompakt .figuren { grid-template-columns: repeat(auto-fill, minmax(min(100%, 13rem), 1fr)); }
    .figur { border: 1px solid var(--line); border-radius: 10px; padding: 0.6rem 0.7rem; display: grid; gap: 0.45rem; background: var(--paper, transparent); }
    .figur.mein { border-width: 2px; }
    .name { display: flex; gap: 0.5rem; align-items: baseline; font-weight: 700; }
    .marke { font-size: 0.75rem; font-weight: 400; padding: 0 0.4rem; border-radius: 999px; background: var(--chip); }
    .werte { display: flex; flex-wrap: wrap; gap: 0.4rem 1rem; align-items: center; }
    .punkte { display: inline-flex; gap: 0.25rem; align-items: center; }
    .punkt { width: 1rem; height: 1rem; border-radius: 50%; border: 2px solid var(--ink); }
    .punkt.an { background: var(--ink); }
    .zahl { margin-left: 0.3rem; font-variant-numeric: tabular-nums; }
    .potenz.weg { opacity: 0.5; }
    .aktionen { display: flex; flex-wrap: wrap; gap: 0.4rem; }
    .gm { display: inline-flex; flex-wrap: wrap; gap: 0.25rem; }
    .wahl { display: grid; gap: 0.4rem; padding: 0.5rem; border-radius: 8px; background: var(--hover); }
    .option .opt { width: 100%; display: flex; justify-content: space-between; gap: 0.5rem; text-align: left; }
    .option.gewaehlt .opt { border-width: 2px; }
    .kurz { margin: 0.25rem 0 0; font-size: 0.9rem; }
    .regeltext { margin: 0.25rem 0 0; font-size: 0.9rem; white-space: pre-line; }
    .notiz { display: grid; gap: 0.2rem; font-size: 0.85rem; }
    .notiz input { min-height: 2.25rem; font: inherit; }
    .ziele { display: flex; flex-wrap: wrap; gap: 0.4rem; }
    .log ol { margin: 0.3rem 0 0; padding-left: 1.2rem; font-size: 0.9rem; }
    .log time { color: var(--muted, #6b5b45); margin-right: 0.4rem; }
  `,
})
export class InspirationKachel {
  private readonly api = inject(Api);
  /** Auf dem Spieltisch: kleiner, ohne Protokoll. */
  readonly kompakt = input(false);

  readonly d = signal<InspirationTisch | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly laeuft = signal(false);
  /** Welche Wahl offen ist: `<figur>:use` oder `<figur>:give`. */
  readonly offen = signal<string | null>(null);
  readonly option = signal<string | null>(null);
  readonly notiz = signal('');

  readonly angebote = computed(() => (this.d()?.characters ?? []).filter((c) => c.offerTo));

  private warte: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    void this.hole();
    const live = inject(Live);
    /* Neu holen, wenn sich eine Figur der Gruppe ändert oder gewürfelt
       wird (eine natürliche 1 bringt einen Vorschlag) — gebündelt. */
    const ab = live.onArtikel((ev) => {
      if ((this.d()?.characters ?? []).some((c) => c.id === ev.id)) this.spaeter();
    });
    const abWurf = live.onWurf((w) => {
      if (w.nat === 1) this.spaeter();
    });
    const abNeu = live.onNeu(() => this.spaeter());
    inject(DestroyRef).onDestroy(() => {
      ab();
      abWurf();
      abNeu();
      if (this.warte) clearTimeout(this.warte);
    });
  }

  private spaeter(): void {
    if (this.warte) clearTimeout(this.warte);
    this.warte = setTimeout(() => void this.hole(), 250);
  }

  async hole(): Promise<void> {
    try {
      this.d.set(await this.api.inspiration());
    } catch (e) {
      this.fehler.set(e instanceof Error ? e.message : String(e));
    }
  }

  /** An der Grenze? Ohne Grenze nie (REQ-410). */
  voll(c: { points: number; cap: number | null }): boolean {
    return c.cap !== null && c.points >= c.cap;
  }

  reihe(n: number): number[] {
    return Array.from({ length: Math.max(0, Math.min(10, n)) }, (_, i) => i);
  }

  kosten(o: Option): string {
    const neben = o.takes === 'none' ? '' : ` + ${o.takes}`;
    return `1 inspiration${neben}${o.perLongRest ? ' · once per long rest' : ''}${o.gmDecides ? ' · GM decides' : ''}`;
  }

  zeit(iso: string): string {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
  }

  oeffne(figur: string, was: 'use' | 'give'): void {
    const k = `${figur}:${was}`;
    this.offen.set(this.offen() === k ? null : k);
    this.option.set(null);
    this.notiz.set('');
  }

  private async tu(was: Parameters<Api['inspirationAction']>[0], body: Record<string, unknown>): Promise<boolean> {
    this.laeuft.set(true);
    this.fehler.set(null);
    try {
      await this.api.inspirationAction(was, body);
      await this.hole();
      return true;
    } catch (e) {
      this.fehler.set(e instanceof ApiError || e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      this.laeuft.set(false);
    }
  }

  async sitzungsbeginn(): Promise<void> {
    const t = this.d();
    if (!t) return;
    const satz = t.rules.start === 'carry' ? 'one more inspiration point (up to their maximum)' : 'one inspiration point';
    const schon = t.rules.auto ? ' This campaign also starts it by itself when a session runs; pressing now counts for the session on the table.' : '';
    if (!confirm(`Start the session? Every character in the party gets ${satz} and one potency. Unused potency and open offers lapse.${schon}`)) return;
    await this.tu('session-start', {});
  }

  async einsetzen(figur: string): Promise<void> {
    const use = this.option();
    if (!use) return;
    if (await this.tu('spend', { actor: figur, use, note: this.notiz() })) this.offen.set(null);
  }

  async gib(von: string, an: string): Promise<void> {
    if (await this.tu('offer', { from: von, to: an })) this.offen.set(null);
  }

  entscheide(von: string, ja: boolean): Promise<boolean> {
    return this.tu('decide', { from: von, accept: ja });
  }

  nat1(roll: string, ja: boolean): Promise<boolean> {
    return this.tu('nat1', { roll, accept: ja });
  }

  vergib(figur: string, points: number, potency: number): Promise<boolean> {
    return this.tu('award', { actor: figur, points, potency });
  }

  rast(figur: string): Promise<boolean> {
    return this.tu('award', { actor: figur, rest: true });
  }
}

/** **Play › Inspiration** (REQ-407): die Kachel als eigene Seite mit der Leiste von Play. */
@Component({
  selector: 'nw-inspiration-seite',
  imports: [PlayLeiste, InspirationKachel],
  template: `
    <div class="seite">
      <nw-play-leiste />
      <nw-inspiration />
    </div>
  `,
  styles: `
    .seite { padding: 0.75rem 1rem 2rem; max-width: 72rem; margin: 0 auto; }
  `,
})
export class InspirationSeite {}
