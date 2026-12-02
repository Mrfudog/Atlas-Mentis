import { Component, computed, inject, input } from '@angular/core';
import type { TavernAccount } from '@nw/model';
import { Bestand } from '../kern/bestand';

/** Eine Zahl mit höchstens zwei Stellen nach dem Komma (0.6, 76.2, 1'450) — ohne Angulars Zahlenformat im Startpaket. */
export function zahl(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  const r = Math.round(n * 100) / 100;
  const [ganz, rest] = String(Math.abs(r)).split('.');
  return `${r < 0 ? '−' : ''}${ganz!.replace(/\B(?=(\d{3})+(?!\d))/g, "'")}${rest ? `.${rest}` : ''}`;
}

/**
 * Woher ein Preis kommt, als Tooltip (REQ-413): Grundpreis × Geldniveau —
 * damit niemand am Tisch rätselt, warum die Stufe hier anders kostet als
 * in ihrem Artikel.
 */
export function preisWoher(n: { gold?: number; economy?: { price?: number; material?: number; labour?: number } }, e?: { weeklyIncome: number | null; factor: number }): string {
  const teile = n.economy?.price !== undefined ? ` Of it about ${zahl(n.economy.material ?? 0)} gp material and ${zahl(n.economy.labour ?? 0)} gp labour.` : '';
  if (!e || e.weeklyIncome === null) return `Base cost as written — the campaign sets no money level.${teile}`;
  const basis = n.gold !== undefined ? `base cost ${zahl(n.gold)} gp` : 'half the base cost of stage 1';
  return `${basis} × money level ${zahl(e.weeklyIncome)} ÷ 500 gp a week.${teile}`;
}

/**
 * **Der Abend einer Taverne** (REQ-400): Ansehen, Verpflegung,
 * Unterhaltung und der Erfolg in Gold, wie der Server sie aus den Feldern
 * und der Gasse rechnet (`refs.tavern`, D8). Hier wird nur gezeigt — wer
 * ein Feld ändert, ändert den Abend.
 */
@Component({
  selector: 'nw-taverne',
  imports: [],
  template: `
    @if (konto(); as t) {
      <section class="taverne" [class.kompakt]="kompakt()" aria-label="Tavern evening">
        <p class="erfolg">
          <span class="lbl" title="Standing × fare + entertainment, in gold per evening">Success</span>
          <b>{{ zahl(t.success) }} gp</b> an evening
          @if (!kompakt()) { <span class="dim">· {{ zahl(t.week) }} gp in seven evenings, before wages and stock</span> }
        </p>
        @if (!kompakt()) {
          <dl class="werte">
            <div><dt title="Alley ÷ 10 + appeal ÷ 100 + reputation ÷ 10">Standing</dt><dd>{{ zahl(t.standing) }}</dd></div>
            <div><dt title="Cook × kitchen bonus + drinks">Fare</dt><dd>{{ zahl(t.fare) }}</dd></div>
            <div><dt title="Appeal ÷ 100 + contentment bonus">Entertainment</dt><dd>{{ zahl(t.entertainment) }}</dd></div>
            <div>
              <dt [title]="t.alleyFrom === 'street' ? 'The average stage of the buildings run in this street' : t.alleyFrom === 'hand' ? 'Set by hand on the tavern' : 'No street with buildings — set it by hand'">Alley</dt>
              <dd>{{ zahl(t.alley) }} <small class="dim">{{ t.alleyFrom === 'street' ? 'from the street' : t.alleyFrom === 'hand' ? 'by hand' : '' }}</small></dd>
            </div>
            @if (t.seats !== undefined) {
              <div><dt>Seats</dt><dd>{{ t.seats }}</dd></div>
            }
          </dl>
        }
      </section>
    }
  `,
  styles: `
    .taverne { display: grid; gap: 0.3rem; margin: 0.5rem 0; }
    .erfolg { margin: 0; }
    .lbl { font-weight: 600; margin-right: 0.35rem; }
    .werte { display: flex; flex-wrap: wrap; gap: 0.4rem 1.2rem; margin: 0; }
    .werte div { display: flex; gap: 0.35rem; align-items: baseline; }
    .werte dt { font-weight: 600; }
    .werte dd { margin: 0; }
    .dim { opacity: 0.75; }
    .kompakt { font-size: 0.92em; margin: 0.25rem 0; }
  `,
})
export class TaverneTeil {
  private readonly bestand = inject(Bestand);
  readonly id = input<string>('');
  /** Schon gerechnet (die Zeile der Besitzübersicht) — sonst aus `refs.tavern`. */
  readonly wert = input<TavernAccount | undefined>(undefined);
  readonly kompakt = input(false);
  protected readonly zahl = zahl;
  protected readonly konto = computed(() => this.wert() ?? this.bestand.taverne().get(this.id()));
}

