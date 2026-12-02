import { Component, input, output } from '@angular/core';
import type { FilterChip } from '@nw/model';

/**
 * **Die Filterleiste** (REQ-404): über jeder gefilterten Liste dasselbe —
 * die Zahl der Treffer, je gesetztem Filter ein Chip mit ×, und „Reset“,
 * sobald etwas gesetzt ist. Ein Muster wie die Werkzeugleiste: sie weiss
 * nichts von der Liste; die Seite gibt Chips (`filterChips` aus
 * `@nw/model`) und Zahl und hört auf `weg` und `zuruecksetzen`.
 *
 * Die Zahl ist `aria-live` und keine `status`-Rolle: die Meldungen einer
 * Seite („3 changed") sind ihr Status, und zwei davon stünden sich im Weg.
 *
 * Eigene Knöpfe der Seite (Spalten, Anlegen) stehen im `ng-content`
 * dahinter — die Leiste ist eine Zeile, nicht zwei.
 */
@Component({
  selector: 'nw-filterleiste',
  template: `
    <div class="leiste" role="group" [attr.aria-label]="beschriftung()">
      @if (anzahl() !== null) {
        <span class="anzahl" aria-live="polite">{{ anzahlText() }}</span>
      }
      @for (c of chips(); track c.ref) {
        <span class="chip"
          >{{ c.text }}
          <button type="button" [attr.aria-label]="'Remove filter ' + c.text" (click)="weg.emit(c.ref)">×</button></span
        >
      }
      @if (chips().length) {
        <button type="button" class="reset" (click)="zuruecksetzen.emit()" title="Remove every filter of this list">Reset</button>
      }
      <ng-content />
    </div>
  `,
  styles: `
    .leiste {
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem;
      align-items: center;
    }
    .anzahl {
      color: var(--dim);
      margin-right: 0.2rem;
    }
    .chip {
      padding: 0.2rem 0.65rem;
      border-radius: 14px;
      background: var(--chip);
    }
    .chip button {
      min-height: 0;
      padding: 0 0 0 0.25rem;
      border: 0;
      background: none;
      color: var(--accent);
      font-weight: 700;
    }
    .reset {
      min-height: 0;
      padding: 0.15rem 0.6rem;
      border: 1px solid var(--line);
      border-radius: 14px;
      background: none;
      color: var(--accent);
    }
  `,
})
export class Filterleiste {
  readonly chips = input<readonly FilterChip[]>([]);
  /** Wie viele Treffer; `null` zeigt keine Zahl (etwa während die erste Antwort lädt). */
  readonly anzahl = input<number | null>(null);
  /** Wort für einen Treffer und für mehrere: `['image', 'images']`. */
  readonly einheit = input<readonly [string, string]>(['result', 'results']);
  readonly beschriftung = input('Active filters');
  readonly weg = output<string>();
  readonly zuruecksetzen = output<void>();

  protected anzahlText(): string {
    const n = this.anzahl() ?? 0;
    const [eins, viele] = this.einheit();
    return `${n} ${n === 1 ? eins : viele}`;
  }
}
