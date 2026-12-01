import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { BesitzTeil } from '../artikel/besitz';
import { Spielschirm } from '../kern/spielschirm';
import { PlayLeiste } from './play-leiste';

/**
 * **Play › Holdings** (D106, REQ-409 vorgeschlagen; die Übersicht selbst
 * REQ-400): die Besitzübersicht als Dashboard in Play, wenn eine
 * aufgeschaltete Ebene sie bringt (`Layer.play: holdings`). Welche Orte
 * Gebäude haben, sagt `GET /api/play/dashboards` gleich mit — kein zweiter
 * Abruf (P1). Ein Ort: gleich offen; mehrere: Wahl über `?place=`. Die
 * Zeilen zeichnet dasselbe Element wie an der Artikelseite (`nw-besitz`),
 * die Karte steht dort in der Ansicht „Holdings".
 */
@Component({
  selector: 'nw-besitz-dashboard',
  imports: [RouterLink, PlayLeiste, BesitzTeil],
  template: `
    <div class="seite">
      <nw-play-leiste />
      <header class="kopf">
        <h1>Holdings</h1>
        @if (orte().length > 1) {
          <label>
            Place
            <select (change)="waehle($any($event.target).value)">
              @for (o of orte(); track o.id) {
                <option [value]="o.id" [selected]="o.id === gewaehlt()?.id">{{ o.name }} · {{ o.buildings }}</option>
              }
            </select>
          </label>
        }
        @if (gewaehlt(); as g) {
          <a [routerLink]="['/artikel', g.id]" [queryParams]="{ view: 'holdings' }">Open with map</a>
        }
      </header>
      @if (schirm.fehler(); as f) {
        <p class="leer" role="alert">{{ f }}</p>
      } @else if (!schirm.da()) {
        <p class="leer">Loading…</p>
      } @else if (!bringt()) {
        <p class="leer">
          No layer of this campaign brings holdings to Play. A layer says so on its page under <i>In Play</i>; turn such a layer on for the campaign
          under <a routerLink="/campaign">Campaign › Layers</a>.
        </p>
      } @else if (gewaehlt(); as g) {
        <nw-besitz [ort]="g.id" />
      } @else {
        <p class="leer">
          No street, district or settlement has buildings yet. Hang places on one with “part of” and give them stages (“has stage”) or owners
          (“owned by”).
        </p>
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
      gap: 0.5rem 1.5rem;
      margin-bottom: 0.75rem;
    }
    h1 {
      margin: 0;
      font-family: var(--caps);
      font-size: 1.6rem;
      color: var(--accent);
    }
    label {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
    }
    .leer {
      color: var(--dim);
    }
    @media (max-width: 600px) {
      .seite {
        padding: 0.75rem 1rem 1.5rem;
      }
    }
  `,
})
export class BesitzDashboard {
  protected readonly schirm = inject(Spielschirm);
  private readonly router = inject(Router);
  /** `?place=` — welcher Ort, wenn es mehrere gibt. */
  readonly place = input<string | undefined>();

  protected readonly bringt = computed(() => !!this.schirm.da()?.dashboards.some((d) => d.key === 'holdings'));
  protected readonly orte = computed(() => this.schirm.da()?.holdings ?? []);
  protected readonly gewaehlt = computed<{ id: string; name: string; buildings: number } | null>(() => {
    const o = this.orte();
    return o.find((x) => x.id === this.place()) ?? o[0] ?? null;
  });

  protected waehle(id: string): void {
    void this.router.navigate([], { queryParams: { place: id }, queryParamsHandling: 'merge', replaceUrl: true });
  }
}
