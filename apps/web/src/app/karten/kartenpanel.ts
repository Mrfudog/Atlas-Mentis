import { Component, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, type KartenVerwendung } from '../kern/api';
import { Bestand } from '../kern/bestand';
import { KurzLink } from '../kern/kurzansicht';
import { InsSpiel } from './ins-spiel';

/**
 * **Wo eine Karte vorkommt** (T-202), auf ihrer Artikelseite: Sitzungen,
 * an denen sie auf dem Tisch liegt (`Session.activeMap`), Szenen und
 * Kämpfe mit `onMap` und was sie darstellt (`mapOf`). Gesiebt am Server
 * (`GET /api/maps/:id/uses`) — ein Feldverweis steht in keinem Rückbezug,
 * darum reicht „Linked here“ nicht. Dazu der Weg in Play und zur Liste.
 */
@Component({
  selector: 'nw-kartenpanel',
  imports: [RouterLink, KurzLink, InsSpiel],
  template: `
    <section class="kasten">
      <h2>Used in</h2>
      @if (uses().length) {
        <ul class="kanten">
          @for (u of uses(); track u.id + u.via) {
            <li>
              <span class="rl">{{ wie(u) }}</span>
              <a [routerLink]="['/artikel', u.id]" [nwQuick]="u.id">{{ u.name }}</a>
            </li>
          }
        </ul>
      } @else if (geladen()) {
        <p class="dim">No session or scene uses this map yet. Take it into play below, or choose it under <i>On the table</i> on a session.</p>
      }
      <!-- „Take into play" auf der Artikelseite (#542): hier neben der Karte und nicht
           in ihrer Werkzeugleiste — dort brach die Leiste um, und die Karte rutschte
           weg, während man schon auf sie zeigte. Nur an einer Vorlage. -->
      @if (vorlage()) {
        <nw-ins-spiel [karte]="karte()" (genommenAus)="neuLaden()" />
      }
      <p class="wege">
        <a [routerLink]="['/play']" [queryParams]="{ map: karte() }">Open in Play</a>
        · <a routerLink="/maps">All maps</a>
      </p>
    </section>
  `,
  /* Wie die übrigen Kästen der Seitenleiste (artikel.scss) — deren Stil
     erreicht eine eigene Komponente nicht. */
  styles: `
    .kasten {
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 1rem;
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
    }
    h2 {
      margin: 0;
      font-family: var(--caps);
      font-size: 1.1rem;
      color: var(--accent);
    }
    .kanten {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 0.3rem;
    }
    .kanten li {
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem;
      align-items: baseline;
    }
    .rl {
      color: var(--dim);
      font-size: 0.85rem;
    }
    p {
      margin: 0;
    }
    .dim {
      color: var(--dim);
    }
    .wege {
      margin-top: 0.25rem;
    }
  `,
})
export class KartenPanel {
  readonly karte = input.required<string>();
  /** Eine Vorlage, keine Instanz im Spiel: nur dann „Take into play" (#542). */
  readonly vorlage = input(true);

  private readonly api = inject(Api);
  private readonly bestand = inject(Bestand);
  protected readonly uses = signal<KartenVerwendung[]>([]);
  protected readonly geladen = signal(false);
  private lauf = 0;

  private readonly neu = signal(0);
  /** Nach „Take into play" steht die Sitzung unter „Used in" (#542). */
  protected neuLaden(): void {
    this.neu.update((n) => n + 1);
  }

  constructor() {
    effect(() => {
      const id = this.karte();
      this.neu();
      const nr = ++this.lauf;
      this.geladen.set(false);
      this.api
        .mapUses(id)
        .then((r) => {
          if (nr === this.lauf) this.uses.set(r.uses);
        })
        .catch(() => {
          if (nr === this.lauf) this.uses.set([]);
        })
        .finally(() => {
          if (nr === this.lauf) this.geladen.set(true);
        });
    });
  }

  /** Wie die Karte vorkommt — die Art des Artikels und, wo es mehr sagt, das Wie. */
  protected wie(u: KartenVerwendung): string {
    const art = this.bestand.registry()?.interfaces[u.type]?.label ?? u.type;
    if (u.via.endsWith('.activeMap')) return `${art} · on the table`;
    if (u.via === 'mapOf') return `Map of · ${art}`;
    if (u.via === 'onMap') return `${art} · played here`;
    return art;
  }
}
