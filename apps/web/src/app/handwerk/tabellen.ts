import { Component, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { entityName, rangeText, rollTableOf } from '@nw/model';
import { Api, ApiError, type CraftingTabelle, type HandwerkDashboard } from '../kern/api';
import { KurzLink } from '../kern/kurzansicht';
import { Wahl } from '../artikel/wahl';
import { Text } from '../artikel/text';

type Abschnitt = NonNullable<HandwerkDashboard['craftTables']>['sections'][number];
type Schluessel = Abschnitt['key'];

/** Ein Entwurf im Editor: was gespeichert wird. */
interface Entwurf {
  section: Schluessel;
  /** Die Vorlage (`variantOf`), wenn es eine gab. */
  from?: string;
  /** Eine Tabelle der Kampagne: „Save" ändert sie. */
  id?: string;
  name: string;
  die: string;
  columns: string[];
  rows: string[][];
}

const TITEL: Record<Schluessel, string> = { looting: 'Looting', gathering: 'Gathering', harvesting: 'Harvesting', other: 'Other crafting tables' };

/** Was ein Abschnitt tut, wenn keine Regel im Stapel es erklärt — eigene Worte, kein Buchtext. */
const OHNE_REGEL: Record<Schluessel, string> = {
  looting: 'After a fight against creatures that carry things, roll the table’s die and read the row whose range holds the result: that is what the party finds instead of plain coin. Found materials go into an inventory and feed the recipes above.',
  gathering: 'While travelling or searching an area, a character makes a gathering check; roll the table’s die for what is found, then the check decides whether it is gathered intact.',
  harvesting: 'After a fight, a character harvests the creature: roll the table’s die for its type and challenge, then a check decides whether the material survives the harvest.',
  other: 'Further tables of type crafting. Tag a table looting, gathering or harvesting to move it into that section.',
};

/**
 * **Die Tabellen für Looting, Gathering und Harvesting** (REQ-419, F-047)
 * unter der Gruppe auf Play › Crafting: je Abschnitt die Regel, die ihn
 * erklärt (Auszug, aus der Ebene — nie aus dem Code), und darüber je
 * Crafting-Tabelle ein Reiter. Die Leitung passt eine an und speichert sie
 * als neue Crafting-Tabelle in der Ebene der Kampagne; dann steht sie als
 * weiterer Reiter da. Eine Tabelle der Kampagne ändert sie direkt.
 */
@Component({
  selector: 'nw-handwerk-tabellen',
  imports: [RouterLink, KurzLink, Wahl, Text],
  template: `
    @if (abschnitte().length) {
      <section aria-labelledby="h-tabellen" class="tabellen">
        <h2 id="h-tabellen">Looting, gathering &amp; harvesting <a class="hilfe" routerLink="/handbook" [fragment]="hilfeAnker()" aria-label="Help on crafting tables">?</a></h2>
        @if (fehler()) { <p class="fehler" role="alert">{{ fehler() }}</p> }
        @for (a of abschnitte(); track a.key) {
          <div class="abschnitt" [attr.aria-labelledby]="'h-t-' + a.key" role="group">
            <h3 [id]="'h-t-' + a.key">{{ titel(a.key) }}</h3>
            <details class="erklaerung" [open]="!a.tables.length">
              <summary>How it works</summary>
              @if (a.rule; as r) {
                <div class="text"><nw-text [text]="r.text" /></div>
                <p><a [routerLink]="['/artikel', r.id]" [nwQuick]="r.id">Read the full rule: {{ r.name }}</a></p>
              } @else {
                <p class="text">{{ ohneRegel(a.key) }}</p>
              }
            </details>

            @if (a.tables.length) {
              <nav class="reiter" [attr.aria-label]="titel(a.key) + ' tables'">
                @for (t of a.tables; track t.id) {
                  <button type="button" [class.an]="gewaehlt(a)?.id === t.id" [attr.aria-pressed]="gewaehlt(a)?.id === t.id" (click)="waehle(a.key, t.id)">
                    {{ t.name }}@if (t.campaign) { <small>· campaign</small> }
                  </button>
                }
              </nav>
            }

            @if (entwurf()?.section === a.key) {
              <form class="editor" (submit)="$event.preventDefault()" [attr.aria-label]="'Edit ' + titel(a.key) + ' table'">
                <div class="zeile">
                  <label>Name <input type="text" [value]="entwurf()!.name" (input)="setze({ name: $any($event.target).value })" aria-label="Table name" /></label>
                  <label>Die <input type="text" class="schmal" [value]="entwurf()!.die" (input)="setze({ die: $any($event.target).value })" aria-label="Die" /></label>
                </div>
                <div class="tabelle">
                  <table>
                    <thead>
                      <tr>
                        @for (c of entwurf()!.columns; track $index; let ci = $index) {
                          <th><input type="text" [value]="c" (input)="spalte(ci, $any($event.target).value)" [attr.aria-label]="'Column ' + (ci + 1)" /></th>
                        }
                        <th><button type="button" class="klein leise" (click)="neueSpalte()" aria-label="Add column">+</button></th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (z of entwurf()!.rows; track $index; let zi = $index) {
                        <tr>
                          @for (c of entwurf()!.columns; track $index; let ci = $index) {
                            <td><input type="text" [value]="z[ci] ?? ''" (input)="zelle(zi, ci, $any($event.target).value)" [attr.aria-label]="'Row ' + (zi + 1) + ', ' + (entwurf()!.columns[ci] || 'column ' + (ci + 1))" /></td>
                          }
                          <td><button type="button" class="klein leise" (click)="zeileWeg(zi)" [attr.aria-label]="'Remove row ' + (zi + 1)">×</button></td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
                <p class="hinweis">The first column is the range on the die (1, 2–3, 96–00); empty rows are dropped.</p>
                <div class="knoepfe">
                  <button type="button" class="leise" (click)="neueZeile()">+ Row</button>
                  @if (entwurf()!.id) { <button type="button" (click)="speichern(false)" [disabled]="laeuft()">Save</button> }
                  <button type="button" (click)="speichern(true)" [disabled]="laeuft()">Save as new crafting table</button>
                  <button type="button" class="leise" (click)="entwurf.set(null)">Cancel</button>
                </div>
              </form>
            } @else if (gewaehlt(a); as t) {
              <div class="tabelle">
                <table [attr.aria-label]="t.name">
                  <thead><tr>@for (c of spalten(t); track $index) { <th>{{ c }}</th> }</tr></thead>
                  <tbody>
                    @for (z of t.rows; track $index) {
                      <tr>@for (c of z.cells; track $index) { <td><nw-text [text]="c" [inline]="true" /></td> }</tr>
                    }
                  </tbody>
                </table>
              </div>
              <p class="unter">
                <a [routerLink]="['/artikel', t.id]">Open the table</a>
                @if (leitet()) {
                  <button type="button" class="leise" (click)="bearbeiten(a.key, t)">{{ t.campaign ? 'Edit' : 'Adapt' }}</button>
                }
              </p>
            } @else {
              <p class="hinweis">No crafting table here yet.@if (leitet()) { Start from any table below and save it as a crafting table. }</p>
            }

            @if (leitet() && entwurf()?.section !== a.key) {
              <div class="start">
                <span>Start from a table</span>
                <nw-wahl [wert]="''" (wertChange)="ausTabelle(a.key, $event)" [arten]="['Table']" [anlegbar]="false" label="Table" />
                <button type="button" class="leise" (click)="leer(a.key)">New empty table</button>
              </div>
            }
          </div>
        }
      </section>
    }
  `,
  styles: `
    .tabellen h2 { margin: 1.6rem 0 .5rem; border-bottom: 1px solid var(--line); }
    h3 { margin: 1rem 0 .3rem; font-family: var(--caps); color: var(--heading); }
    a.hilfe { font-size: .6em; vertical-align: middle; margin-left: .3rem; padding: 0 .35rem; border: 1px solid var(--line); border-radius: 50%; text-decoration: none; color: var(--dim); }
    .hinweis, small { color: var(--dim); }
    .fehler { color: var(--warn); }
    .erklaerung summary { cursor: pointer; color: var(--dim); font-size: .9em; }
    .erklaerung .text { max-width: 46rem; line-height: 1.5; }
    .reiter { display: flex; flex-wrap: wrap; gap: .2rem; margin: .5rem 0 0; border-bottom: 1px solid var(--line); }
    .reiter button { padding: .3rem .7rem; border: 1px solid transparent; border-bottom: none; border-radius: 6px 6px 0 0; background: none; color: var(--ink); }
    .reiter button.an { background: var(--surface); border-color: var(--line); font-weight: 600; margin-bottom: -1px; }
    .tabelle { overflow-x: auto; }
    table { border-collapse: collapse; width: 100%; background: var(--surface); }
    th, td { text-align: left; padding: .3rem .5rem; border-bottom: 1px solid var(--line2); vertical-align: top; }
    td input, th input { width: 100%; min-width: 4rem; box-sizing: border-box; }
    .editor { display: flex; flex-direction: column; gap: .5rem; padding: .7rem; margin: .4rem 0; background: var(--surface); border: 1px solid var(--line); border-radius: 6px; }
    .editor .zeile { display: flex; flex-wrap: wrap; gap: .4rem 1rem; }
    .editor .zeile label { display: flex; gap: .4rem; align-items: center; flex: 1 1 12rem; min-width: 0; }
    .editor .zeile input { flex: 1 1 auto; min-width: 0; }
    .editor .zeile input.schmal { max-width: 6rem; }
    .knoepfe, .unter, .start { display: flex; flex-wrap: wrap; gap: .4rem .8rem; align-items: center; margin: .4rem 0; }
    .start nw-wahl { flex: 1 1 14rem; min-width: 0; }
    button.leise { background: none; border: 1px solid var(--line); color: var(--link); }
    button.klein { font-size: .8em; padding: .05rem .4rem; }
  `,
})
export class HandwerkTabellen {
  private readonly api = inject(Api);

  readonly abschnitte = input<Abschnitt[]>([]);
  readonly leitet = input(false);
  readonly hilfeAnker = input<string>('');
  /** Gespeichert: die Seite lädt neu, die neue Tabelle steht als Reiter da. */
  readonly gespeichert = output<string>();

  protected readonly wahl = signal<Partial<Record<Schluessel, string>>>({});
  protected readonly entwurf = signal<Entwurf | null>(null);
  protected readonly laeuft = signal(false);
  protected readonly fehler = signal('');

  protected titel(k: Schluessel): string {
    return TITEL[k];
  }
  protected ohneRegel(k: Schluessel): string {
    return OHNE_REGEL[k];
  }
  /** Der gewählte Reiter, sonst der erste. */
  protected gewaehlt(a: Abschnitt): CraftingTabelle | null {
    const id = this.wahl()[a.key];
    return a.tables.find((t) => t.id === id) ?? a.tables[0] ?? null;
  }
  protected waehle(k: Schluessel, id: string): void {
    this.wahl.update((w) => ({ ...w, [k]: id }));
  }
  /** Die Kopfzeile: die eigenen Spalten, sonst Würfel und Ergebnis. */
  protected spalten(t: CraftingTabelle): string[] {
    const breite = Math.max(1, ...t.rows.map((z) => z.cells.length));
    const c = t.columns.length ? t.columns : [t.die.replace(/^1(?=d)/, ''), 'Result'];
    return Array.from({ length: breite }, (_, i) => c[i] ?? '');
  }

  protected bearbeiten(k: Schluessel, t: CraftingTabelle): void {
    const columns = this.spalten(t);
    this.entwurf.set({
      section: k,
      ...(t.campaign ? { id: t.id } : {}),
      from: t.id,
      name: t.campaign ? t.name : `${t.name} (campaign)`,
      die: t.die,
      columns,
      rows: t.rows.map((z) => columns.map((_, i) => z.cells[i] ?? '')),
    });
    this.fehler.set('');
  }

  protected leer(k: Schluessel): void {
    this.entwurf.set({ section: k, name: `${TITEL[k]} table`, die: '1d100', columns: ['d100', 'Found'], rows: [['01–50', ''], ['51–00', '']] });
    this.fehler.set('');
  }

  /** Aus einer beliebigen Tabelle anfangen (ein Vorschlag aus dem Stapel): ihre Zeilen in den Editor. */
  protected async ausTabelle(k: Schluessel, id: string): Promise<void> {
    if (!id) return;
    try {
      const e = await this.api.entity(id);
      const rt = rollTableOf(e);
      const columns = rt ? rt.columns : ['d100', 'Found'];
      const rows = rt ? rt.rows.map((z) => (rt.counted ? [rangeText(z.lo, z.hi), ...z.cells] : z.cells)) : [['', '']];
      this.entwurf.set({ section: k, from: id, name: `${entityName(e)} (crafting)`, die: rt?.die ?? '1d100', columns, rows: rows.map((z) => columns.map((_, i) => z[i] ?? '')) });
      this.fehler.set('');
    } catch (err) {
      this.fehler.set(err instanceof ApiError ? `${err.message} — choose another table.` : 'Could not load that table — choose another one.');
    }
  }

  protected setze(teil: Partial<Entwurf>): void {
    this.entwurf.update((e) => (e ? { ...e, ...teil } : e));
  }
  protected spalte(i: number, wert: string): void {
    this.entwurf.update((e) => (e ? { ...e, columns: e.columns.map((c, j) => (j === i ? wert : c)) } : e));
  }
  protected zelle(z: number, s: number, wert: string): void {
    this.entwurf.update((e) => (e ? { ...e, rows: e.rows.map((r, j) => (j === z ? r.map((c, k) => (k === s ? wert : c)) : r)) } : e));
  }
  protected neueZeile(): void {
    this.entwurf.update((e) => (e ? { ...e, rows: [...e.rows, e.columns.map(() => '')] } : e));
  }
  protected zeileWeg(i: number): void {
    this.entwurf.update((e) => (e ? { ...e, rows: e.rows.filter((_, j) => j !== i) } : e));
  }
  protected neueSpalte(): void {
    this.entwurf.update((e) => (e ? { ...e, columns: [...e.columns, ''], rows: e.rows.map((r) => [...r, '']) } : e));
  }

  protected async speichern(alsNeu: boolean): Promise<void> {
    const e = this.entwurf();
    if (!e) return;
    this.laeuft.set(true);
    this.fehler.set('');
    try {
      const r = await this.api.saveCraftingTable(
        { name: e.name, section: e.section, die: e.die, columns: e.columns, rows: e.rows.map((cells) => ({ cells })), ...(alsNeu && e.from ? { from: e.from } : {}) },
        alsNeu ? undefined : e.id,
      );
      this.entwurf.set(null);
      this.waehle(e.section, r.id);
      this.gespeichert.emit(r.id);
    } catch (err) {
      this.fehler.set(err instanceof ApiError ? err.message : 'Could not save the table — try again.');
    } finally {
      this.laeuft.set(false);
    }
  }
}
