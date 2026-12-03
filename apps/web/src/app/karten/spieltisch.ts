import { Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Entity } from '@nw/model';
import { Api, ApiError, type Spieltisch } from '../kern/api';
import { Live } from '../kern/live';
import { Bestand } from '../kern/bestand';
import { Spielschirm } from '../kern/spielschirm';
import { DASHBOARD_ZIELE } from './play-leiste';
import { Vorschau } from '../artikel/vorschau';
import { Verlinkt } from '../artikel/verlinkt';
import { Bogen } from '../bogen/kopf';
import { Zug } from '../bogen/zug';
import { InspirationKachel } from './inspiration';

/**
 * **Der Spieltisch unter der Karte** (Auftrag der Leitung 01.12.2026,
 * REQ-409): was eine Sitzung am Tisch braucht, ohne Play zu
 * verlassen — die eigene Figur mit Bogen (Trefferpunkte, Plätze) und Zug
 * (Aktionen mit schnellen Würfen), die Gruppe mit allen Mitgliedern
 * (einklappbar, je die Kurzansicht), das Gruppeninventar, was der Gruppe
 * gehört, und die Boards der laufenden Sitzung. Karte und Initiative
 * stehen darüber (Play selbst).
 *
 * **Ein Abruf** (`GET /api/play/table`, P1); die Teile der Artikelseite
 * holen ihren Artikel erst, wenn ihr Bereich offen ist — ein zugeklapptes
 * Mitglied kostet nichts. Gesiebt am Server: die Spielerin sieht dieselben
 * Bereiche mit weniger darin, die Leitung wählt, wessen Bogen sie sieht.
 */
@Component({
  selector: 'nw-spieltisch',
  imports: [RouterLink, Vorschau, Verlinkt, Bogen, Zug, InspirationKachel],
  template: `
    @if (fehler(); as f) {
      <p class="leer" role="alert">{{ f }}</p>
    } @else if (tisch(); as t) {
      <section class="tisch" aria-label="At the table">
        @if (t.session; as s) {
          <p class="sitzung">
            <a [routerLink]="['/artikel', s.id]">{{ s.name }}</a>
            @if (s.scene; as sc) { · Scene <a [routerLink]="['/artikel', sc.id]">{{ sc.name }}</a> }
            @if (s.encounter; as en) { · Encounter <a [routerLink]="['/artikel', en.id]">{{ en.name }}</a> }
          </p>
        }
        <div class="raster">
          <!-- Die eigene Figur: Bogen und Zug wie auf ihrer Seite. -->
          <details class="bereich figur" [open]="true">
            <summary><h2>{{ t.leads ? 'Character' : t.characters.length > 1 ? 'Your characters' : 'Your character' }}</h2></summary>
            @if (wahl().length > 1) {
              <label class="waehler">
                Show
                <select (change)="figurWaehlen($any($event.target).value)">
                  @for (c of wahl(); track c.id) {
                    <option [value]="c.id" [selected]="c.id === figurId()">{{ c.name }}</option>
                  }
                </select>
              </label>
            }
            @if (figur(); as f) {
              <nw-bogen [artikel]="f" />
              <details class="zug" (toggle)="zugOffen.set($any($event.target).open)">
                <summary>Actions and quick rolls</summary>
                @if (zugOffen()) {
                  <nw-zug [artikel]="f" />
                }
              </details>
              <a class="ganz" [routerLink]="['/artikel', f.id]">Open the full sheet</a>
            } @else if (figurId()) {
              <p class="leer">Loading…</p>
            } @else {
              <p class="leer">{{ t.leads ? 'Choose a character of the party to see their sheet.' : 'No character of yours is in this campaign yet. The GM assigns one on the campaign page.' }}</p>
            }
          </details>

          <!-- Die Gruppe: jedes Mitglied einklappbar, das Inventar dazu. -->
          @for (p of t.parties; track p.id) {
            <details class="bereich gruppe" [open]="true">
              <summary><h2>{{ p.name }}</h2> <small>{{ p.members.length }} {{ p.members.length === 1 ? 'member' : 'members' }}</small></summary>
              <ul class="mitglieder">
                @for (m of p.members; track m.id) {
                  <li>
                    <details (toggle)="mitglied(m.id, $any($event.target).open)">
                      <summary>{{ m.name }} @if (m.own) { <small class="du">you</small> }</summary>
                      @if (offen().has(m.id)) {
                        <nw-vorschau [id]="m.id" [eingebettet]="true" [rueck]="false" />
                      }
                    </details>
                  </li>
                } @empty {
                  <li class="leer">No members yet.</li>
                }
              </ul>
              @if (p.inventory) {
                <details class="inventar" (toggle)="inventar(p.id, $any($event.target).open)">
                  <summary>Party inventory</summary>
                  @if (gruppen().get(p.id); as g) {
                    <nw-verlinkt [artikel]="g" [nur]="['Inventory']" />
                  } @else if (offen().has('inv:' + p.id)) {
                    <p class="leer">Loading…</p>
                  }
                </details>
              }
              <a class="ganz" [routerLink]="['/artikel', p.id]">Open the party</a>
            </details>
          }

          <!-- Was der Gruppe gehört (REQ-400). -->
          @if (t.holdings.length) {
            <details class="bereich besitz" [open]="true">
              <summary><h2>Holdings</h2></summary>
              <ul>
                @for (h of t.holdings; track h.id) {
                  <li>
                    <a [routerLink]="['/artikel', h.id]">{{ h.name }}</a>
                    @if (h.stage) { <small>stage {{ h.stage }}</small> }
                    @if (h.owner) { <small>· {{ h.owner }}</small> }
                    @if (h.street; as st) {
                      <small>· <a [routerLink]="['/play/alley']" [queryParams]="{ place: st.id }">{{ st.name }}</a></small>
                    }
                  </li>
                }
              </ul>
            </details>
          }
          <!-- Inspiration für die Leitung (REQ-410): verteilen, Potenz, Sitzungsbeginn — ohne Play zu verlassen. -->
          @if (t.leads && inspiration()) {
            <details class="bereich inspiration" [open]="true">
              <summary><h2>Inspiration</h2></summary>
              @defer (on viewport) {
                <nw-inspiration [kompakt]="true" />
              } @placeholder {
                <p class="leer">Inspiration…</p>
              }
            </details>
          }
          <!-- Die Dashboards der Ebenen als Kacheln (D106) — dieselben wie in der Leiste oben. -->
          @if (dashboards().length) {
            <details class="bereich dashboards" [open]="true">
              <summary><h2>Dashboards</h2></summary>
              <div class="kacheln">
                @for (d of dashboards(); track d.key) {
                  <a class="kachel" [routerLink]="d.weg" [attr.title]="d.von">{{ d.label }}</a>
                }
              </div>
            </details>
          }

          <!-- **Die Leitung sieht dasselbe und mehr** (kein zweites Layout): Szene und Sitzung
               ungesiebt (Geheimnisse, Ablauf, Notizen), mit dem Weg zum Bearbeiten. -->
          @if (t.leads && t.session; as s) {
            @if (s.scene; as sc) {
              <details class="bereich gm" [open]="true">
                <summary><h2>Scene</h2> <small class="nur-gm">GM</small></summary>
                <nw-vorschau [id]="sc.id" [eingebettet]="true" [rueck]="false" />
                <a class="ganz" [routerLink]="['/artikel', sc.id]" [queryParams]="{ edit: 1 }">Edit the scene</a>
              </details>
            }
            <details class="bereich gm" [open]="!s.scene">
              <summary><h2>Session</h2> <small class="nur-gm">GM</small></summary>
              <nw-vorschau [id]="s.id" [eingebettet]="true" [rueck]="false" />
              <p class="steuerung">
                <a [routerLink]="['/artikel', s.id]" [queryParams]="{ edit: 1 }">Set map, encounter and scene</a>
                <a routerLink="/maps">All maps</a>
              </p>
            </details>
          }
        </div>
      </section>
    } @else {
      <p class="leer">Loading the table…</p>
    }
  `,
  styles: `
    .tisch {
      margin-top: 1rem;
    }
    .sitzung {
      margin: 0 0 0.4rem;
    }
    .bretter {
      display: flex;
      flex-wrap: wrap;
      gap: 0.3rem 0.6rem;
      margin-bottom: 0.75rem;
    }
    .bretter a {
      padding: 0.2rem 0.6rem;
      border: 1px solid var(--line);
      border-radius: 6px;
      text-decoration: none;
      color: var(--ink);
    }
    .raster {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
      gap: 1rem;
      align-items: start;
    }
    .bereich {
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 0.5rem 0.75rem 0.75rem;
      min-width: 0;
    }
    /* Der Bogen braucht die Breite (Werte, Trefferpunkte, Ruhe): über die ganze Zeile. */
    .figur {
      grid-column: 1 / -1;
    }
    .besitz small {
      margin-left: 0.3rem;
    }
    .bereich > summary {
      cursor: pointer;
      display: flex;
      align-items: baseline;
      gap: 0.5rem;
    }
    .bereich {
      background: var(--paper, transparent);
      box-shadow: 0 1px 0 var(--line);
    }
    .bereich.gm {
      border-color: var(--accent);
      border-style: dashed;
    }
    .nur-gm {
      padding: 0 0.35rem;
      border-radius: 4px;
      background: var(--accent);
      color: var(--bg);
    }
    .kacheln {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(8rem, 1fr));
      gap: 0.5rem;
      margin-top: 0.5rem;
    }
    .kachel {
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 3.5rem;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--chip);
      color: var(--ink);
      font-family: var(--caps);
      text-decoration: none;
    }
    .kachel:hover {
      background: var(--hover);
    }
    .steuerung {
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem 1rem;
      margin: 0.5rem 0 0;
    }
    .bereich > summary h2 {
      display: inline;
      margin: 0;
      font-family: var(--caps);
      font-size: 1.15rem;
      color: var(--accent);
    }
    .mitglieder {
      list-style: none;
      margin: 0.5rem 0;
      padding: 0;
    }
    .mitglieder li {
      border-top: 1px solid var(--line);
      padding: 0.35rem 0;
    }
    .mitglieder summary,
    .zug > summary,
    .inventar > summary {
      cursor: pointer;
    }
    .du {
      margin-left: 0.3rem;
      color: var(--dim);
    }
    .zug,
    .inventar {
      margin-top: 0.5rem;
    }
    .ganz {
      display: inline-block;
      margin-top: 0.5rem;
    }
    .waehler {
      display: inline-flex;
      gap: 0.4rem;
      align-items: center;
      margin: 0.4rem 0;
    }
    .besitz ul {
      margin: 0.5rem 0 0;
      padding-left: 1.1rem;
    }
    .leer {
      color: var(--dim);
    }
    small {
      color: var(--dim);
    }
  `,
})
export class SpieltischTeil {
  private readonly api = inject(Api);
  private readonly live = inject(Live);
  /* Bogen, Zug und Inventar lesen ihre Figur aus dem Bestand (wie auf der Artikelseite). */
  private readonly bestand = inject(Bestand);
  /** Die Sitzung, die Play gerade zeigt (`?session=`); ohne die laufende. */
  readonly sitzung = input<string | null>(null);
  /** Was geholt wurde — Play nimmt daraus die Boards der Bühne und die Rolle. */
  readonly geladen = output<Spieltisch>();
  private readonly schirm = inject(Spielschirm);
  /** Bringt eine Ebene der Kampagne Inspiration nach Play (REQ-410)? */
  protected readonly inspiration = computed(() => (this.schirm.da()?.dashboards ?? []).some((d) => d.key === 'inspiration'));
  protected readonly dashboards = computed(() =>
    (this.schirm.da()?.dashboards ?? []).map((d) => ({ key: d.key, ...DASHBOARD_ZIELE[d.key], von: `From ${d.layers.map((l) => l.name).join(', ')}` })),
  );

  protected readonly tisch = signal<Spieltisch | null>(null);
  protected readonly fehler = signal<string | null>(null);
  /** Was aufgeklappt ist und darum geholt wird: Mitglieder und Inventare (`inv:<gruppe>`). */
  protected readonly offen = signal<ReadonlySet<string>>(new Set());
  /** Die Gruppen, deren Inventar offen ist — aus dem Bestand. */
  protected readonly gruppen = computed<ReadonlyMap<string, Entity>>(() => {
    const voll = this.bestand.voll();
    const raus = new Map<string, Entity>();
    for (const k of this.offen()) {
      if (!k.startsWith('inv:')) continue;
      const g = voll.get(k.slice(4));
      if (g) raus.set(g.id, g);
    }
    return raus;
  });
  protected readonly zugOffen = signal(false);
  private readonly gewaehlt = signal<string | null>(null);
  protected readonly figur = computed<Entity | null>(() => {
    const id = this.figurId();
    return id ? (this.bestand.voll().get(id) ?? null) : null;
  });

  /** Wessen Bogen in Frage kommt: die eigenen Figuren; die Leitung jedes Mitglied der Gruppe. */
  protected readonly wahl = computed(() => {
    const t = this.tisch();
    if (!t) return [];
    if (!t.leads) return t.characters;
    const alle = new Map<string, { id: string; name: string }>();
    for (const c of t.characters) alle.set(c.id, c);
    for (const p of t.parties) for (const m of p.members) if (m.type === 'PlayerCharacter') alle.set(m.id, { id: m.id, name: m.name });
    return [...alle.values()];
  });
  protected readonly figurId = computed(() => {
    const w = this.wahl();
    return w.find((c) => c.id === this.gewaehlt())?.id ?? w[0]?.id ?? null;
  });

  constructor() {
    /* Bogen und Zug rechnen mit dem Register (≈10 KB, einmal je App). */
    void this.bestand.load();
    effect(() => {
      const s = this.sitzung();
      untracked(() => void this.laden(s));
    });
    /* Die Figur erst holen, wenn feststeht, welche — ein Abruf je Wechsel; Änderungen
       (Schaden am Tisch) hält der Bestand über den Live-Kanal aktuell. */
    effect(() => {
      const id = this.figurId();
      if (id) untracked(() => void this.bestand.oeffnen(id));
    });
    const abSitzung = this.live.onSitzung((z) => {
      const t = this.tisch();
      if (!t?.session || z.id === t.session.id) void this.laden(this.sitzung());
    });
    inject(DestroyRef).onDestroy(() => abSitzung());
  }

  /** Neu fragen (der Stand der Kampagne hat sich geändert, REQ-411). */
  neu(): void {
    void this.laden(this.sitzung());
  }

  private async laden(sitzung: string | null): Promise<void> {
    try {
      const t = await this.api.playTable(sitzung);
      this.tisch.set(t);
      this.geladen.emit(t);
      this.fehler.set(null);
    } catch (e) {
      this.fehler.set(e instanceof ApiError ? e.message : 'The table could not be loaded — reload the page.');
    }
  }

  protected figurWaehlen(id: string): void {
    this.zugOffen.set(false);
    this.gewaehlt.set(id);
  }

  protected mitglied(id: string, auf: boolean): void {
    if (!auf) return;
    this.offen.update((s) => new Set([...s, id]));
  }

  protected inventar(gruppe: string, auf: boolean): void {
    if (!auf || this.offen().has(`inv:${gruppe}`)) return;
    this.offen.update((s) => new Set([...s, `inv:${gruppe}`]));
    void this.bestand.oeffnen(gruppe);
  }
}
