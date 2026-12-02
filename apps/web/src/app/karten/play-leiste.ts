import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import type { PlayDashboardKey } from '../kern/api';
import { Spielschirm } from '../kern/spielschirm';
import { AufnahmeLeiste } from './aufnahme-leiste';

/** Wohin ein Dashboard führt und wie es heisst — das Brett zeichnet Code, ob es da ist, sagt die Ebene (D106). */
export const DASHBOARD_ZIELE: Record<PlayDashboardKey, { label: string; weg: string }> = {
  story: { label: 'Story', weg: '/story' },
  maps: { label: 'Maps', weg: '/maps' },
  boards: { label: 'Boards', weg: '/boards' },
  crafting: { label: 'Crafting', weg: '/crafting' },
  holdings: { label: 'Alley', weg: '/play/alley' },
  inspiration: { label: 'Inspiration', weg: '/play/inspiration' },
};

/**
 * **Die Leiste von Play** (D106, REQ-409): der Tisch und die
 * Dashboards, die die aufgeschalteten Ebenen der laufenden Kampagne
 * bringen (`Layer.play`). Steht auf jeder Seite, die zu Play gehört; der
 * Titel eines Reiters nennt die Ebenen, aus denen er kommt. Was keine
 * Ebene bringt, steht nicht da — „Was nicht gilt, steht nicht da".
 */
@Component({
  selector: 'nw-play-leiste',
  imports: [RouterLink, RouterLinkActive, AufnahmeLeiste],
  template: `
    <nav class="leiste" aria-label="Play dashboards">
      <a routerLink="/play" routerLinkActive="an" [routerLinkActiveOptions]="{ exact: true }" ariaCurrentWhenActive="page" title="The map and initiative of the session on the table">Table</a>
      @for (d of reiter(); track d.key) {
        <a [routerLink]="d.weg" routerLinkActive="an" ariaCurrentWhenActive="page" [attr.title]="d.von" [attr.data-dashboard]="d.key">{{ d.label }}</a>
      }
      <!-- Die Aufnahme der Sitzung (REQ-196): Bedienung für die Leitung, Hinweis für alle — ohne eigene Zeile. -->
      <nw-aufnahme-leiste />
    </nav>
  `,
  styles: `
    .leiste {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 0.5rem;
      margin: 0 0 0.75rem;
      padding-bottom: 0.4rem;
      border-bottom: 1px solid var(--line);
    }
    a {
      padding: 0.35rem 0.7rem;
      border-radius: 6px;
      color: var(--ink);
      text-decoration: none;
      white-space: nowrap;
    }
    a:hover {
      background: var(--hover);
    }
    a.an {
      background: var(--chip);
      font-weight: 700;
    }
  `,
})
export class PlayLeiste {
  private readonly schirm = inject(Spielschirm);

  constructor() {
    this.schirm.brauche();
  }

  readonly reiter = computed(() =>
    (this.schirm.da()?.dashboards ?? []).map((d) => ({
      key: d.key,
      ...DASHBOARD_ZIELE[d.key],
      von: `From ${d.layers.map((l) => l.name).join(', ')}`,
    })),
  );
}
