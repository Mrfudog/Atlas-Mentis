import { Component, computed, inject, input, signal } from '@angular/core';
import { entriesOf } from '@nw/model';
import type { Entity } from '@nw/model';
import { Session } from '../kern/session';
import { Brett } from '../boards/brett';
import { Text } from './text';

/** Ein Notizeintrag, wie `Notes.note` ihn hält. */
interface Notiz {
  id: string;
  value: string;
}

/**
 * **Die Notizen eines Artikels an Ort und Stelle** (REQ-402, Element
 * `notes`): die ersten Gedanken zu einer Sitzung, ohne erst die ganze
 * Maske zu öffnen. Gelesen wird `Notes.note` (mehrere Einträge, Markdown),
 * geschrieben über denselben Weg wie das Board (`Brett.schreiben`:
 * `validateEntity`, `PUT`, Revision). Wer den Artikel nicht schreibt,
 * liest nur — und wo nichts steht, steht für ihn nichts da.
 *
 * Die Id eines Eintrags bleibt, was sie war: eine Wissensfreigabe hängt
 * daran (CLAUDE.md, „Ein Textblock ist ein Feld").
 */
@Component({
  selector: 'nw-notizen',
  imports: [Text],
  template: `
    @if (darf() || eintraege().length) {
      <section class="notizen" aria-label="Notes">
        @for (n of eintraege(); track n.id) {
          <div class="notiz">
            @if (bearbeitet() === n.id) {
              <textarea #t rows="5" [value]="n.value" aria-label="Edit note"></textarea>
              <div class="knoepfe">
                <button type="button" (click)="speichern(n.id, t.value)" [disabled]="laeuft()">Save</button>
                <button type="button" (click)="bearbeitet.set(null)">Cancel</button>
              </div>
            } @else {
              <nw-text [text]="n.value" />
              @if (darf()) {
                <div class="knoepfe">
                  <button type="button" class="klein" (click)="bearbeitet.set(n.id)" [attr.aria-label]="'Edit note ' + ($index + 1)">Edit</button>
                  <button type="button" class="klein" (click)="loeschen(n.id)" [disabled]="laeuft()" [attr.aria-label]="'Delete note ' + ($index + 1)">Delete</button>
                </div>
              }
            }
          </div>
        }
        @if (darf()) {
          <div class="neu">
            <textarea #neu rows="3" [placeholder]="eintraege().length ? 'Add a note…' : 'First thoughts for this session…'" aria-label="New note"></textarea>
            <button type="button" (click)="dazu(neu.value); neu.value = ''" [disabled]="laeuft()">Add note</button>
          </div>
        }
        @if (fehler(); as f) {
          <p class="fehler" role="alert">{{ f }}</p>
        }
      </section>
    }
  `,
  styles: `
    .notizen {
      display: grid;
      gap: 0.6rem;
      max-width: 68ch;
    }
    .notiz {
      border-left: 3px solid var(--gold);
      padding: 0.2rem 0 0.2rem 0.75rem;
    }
    textarea {
      width: 100%;
      box-sizing: border-box;
      font: inherit;
    }
    .knoepfe,
    .neu {
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem;
      margin-top: 0.3rem;
    }
    .neu {
      flex-direction: column;
      align-items: flex-start;
    }
    button {
      min-height: 32px;
    }
    .fehler {
      color: var(--warn);
    }
  `,
})
export class Notizen {
  readonly artikel = input.required<Entity>();
  private readonly session = inject(Session);
  private readonly brett = inject(Brett);

  protected readonly darf = computed(() => this.session.darfSchreiben()(this.artikel().id));
  protected readonly eintraege = computed<Notiz[]>(() =>
    entriesOf((this.artikel().components?.['Notes'] as Record<string, unknown> | undefined)?.['note']).filter((x) => x.value.trim() !== ''),
  );
  protected readonly bearbeitet = signal<string | null>(null);
  protected readonly laeuft = signal(false);
  protected readonly fehler = signal<string | null>(null);

  protected dazu(text: string): void {
    if (!text.trim()) return;
    void this.schreiben([...this.eintraege(), { id: `n-${Date.now().toString(36)}`, value: text.trim() }]);
  }

  protected speichern(id: string, text: string): void {
    const liste = text.trim() ? this.eintraege().map((n) => (n.id === id ? { ...n, value: text.trim() } : n)) : this.eintraege().filter((n) => n.id !== id);
    void this.schreiben(liste).then((ok) => ok && this.bearbeitet.set(null));
  }

  protected loeschen(id: string): void {
    void this.schreiben(this.eintraege().filter((n) => n.id !== id));
  }

  private async schreiben(liste: Notiz[]): Promise<boolean> {
    const e = this.artikel();
    this.laeuft.set(true);
    this.fehler.set(null);
    const notes = { ...((e.components?.['Notes'] as Record<string, unknown> | undefined) ?? {}) };
    if (liste.length) notes['note'] = liste;
    else delete notes['note'];
    const components = { ...(e.components ?? {}), Notes: notes };
    const mangel = await this.brett.schreiben({ ...e, components } as Entity);
    this.laeuft.set(false);
    if (mangel) {
      this.fehler.set(`${mangel.text} ${mangel.einzeln.join(' · ')}`.trim() || 'The note could not be saved. Reload the page and try again.');
      return false;
    }
    return true;
  }
}
