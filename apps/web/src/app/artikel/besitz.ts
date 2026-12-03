import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { REFERENCE_WEEKLY_INCOME, type BuildingRow, type Ledger } from '@nw/model';
import { Api, ApiError, type Besitzuebersicht } from '../kern/api';
import { KurzLink } from '../kern/kurzansicht';
import { TaverneTeil, preisWoher, zahl } from './taverne';

/**
 * **Die Gebäudezeilen einer Strasse** (REQ-400, Element `buildings`): je
 * Gebäude Stufe, Bonus, Besitzer und der nächste Ausbau mit Gold,
 * Ressourcen und Voraussetzungen — ein Abruf für die ganze Übersicht
 * (`GET /api/places/:id/holdings`, gesiebt am Server). Am Telefon werden
 * die Zeilen zu Karten. Ausbauen geht am Gebäude selbst (Element
 * `development`), nicht hier: eine Übersicht zum Lesen.
 */
@Component({
  selector: 'nw-besitz',
  imports: [RouterLink, KurzLink, TaverneTeil],
  template: `
    @if (fehler()) {
      <p class="hinweis" role="status">{{ fehler() }}</p>
    } @else if (daten(); as d) {
      <section class="besitz" aria-label="Buildings">
        <h3>Buildings @if (d.alley !== null) { <small class="dim" title="The average stage of the buildings run here">· alley {{ zahl(d.alley) }}</small> }</h3>
        @if (!d.rows.length) {
          <p class="dim">No buildings here yet. Hang places on this one with “part of”, give them stages (“has stage”) and owners (“owned by”).</p>
        } @else {
          <table class="zeilen">
            <thead>
              <tr>
                <th scope="col">Building</th>
                <th scope="col">Stage</th>
                <th scope="col">Bonus</th>
                <th scope="col">Owner</th>
                <th scope="col">Next stage</th>
                <th scope="col">Requirements</th>
                <th scope="col">Resources</th>
              </tr>
            </thead>
            <tbody>
              @for (z of d.rows; track z.id) {
                <tr [attr.data-id]="z.id">
                  <th scope="row" data-lbl="Building">
                    <a [routerLink]="['/artikel', z.id]" [nwQuick]="z.id">{{ z.name }}</a>
                    @if (z.business) { <small class="dim">{{ z.business }}</small> }
                  </th>
                  <td data-lbl="Stage">
                    @if (z.open) { <span class="stufe offen">Empty lot</span> } @else { <span class="stufe">{{ z.stage }}</span> }
                  </td>
                  <td data-lbl="Bonus">
                    @if (z.bonus) { {{ z.bonus }} } @else if (z.open && z.options.length) { <span class="dim">can become {{ optionen(z) }}</span> } @else { <span class="dim">—</span> }
                    @if (z.current?.yield) { <small class="ertrag">Yield {{ z.current?.yield }}</small> }
                    @if (z.tavern) { <nw-taverne [wert]="z.tavern" [kompakt]="true" /> }
                  </td>
                  <td data-lbl="Owner">
                    @for (o of z.owners; track o.id + o.via; let letzte = $last) {
                      <a [routerLink]="['/artikel', o.id]" [nwQuick]="o.id" [title]="via(o.via)">{{ o.name }}</a>@if (o.via !== 'owner') { <small class="dim"> ({{ o.via === 'keeper' ? 'keeps it' : 'holds it' }})</small> }@if (o.share) { <small class="dim"> — {{ o.share }}</small> }@if (!letzte) { , }
                    } @empty {
                      <span class="dim">—</span>
                    }
                  </td>
                  <td data-lbl="Next stage">
                    @if (z.next; as n) {
                      <a [routerLink]="['/artikel', n.rule]" [nwQuick]="n.rule">{{ n.level }}: {{ n.name }}</a>
                      @if (n.bonus) { <small class="dim">{{ n.bonus }}</small> }
                      @if (n.economy?.price !== undefined) {
                        <span class="gold" [title]="preisWoher(n, d.economy)">{{ zahl(n.economy!.price!) }} gp</span>
                        @if (n.economy?.days) { <small class="dim bau">{{ zahl(n.economy!.days!) }} d · {{ zahl(n.economy!.workers ?? 0) }} builders</small> }
                      } @else if (n.gold !== undefined) { <span class="gold">{{ zahl(n.gold) }} gp</span> }
                      @if (n.cost) { <small>{{ n.cost }}</small> }
                    } @else if (!z.open && z.stage > 0) {
                      <span class="dim">fully developed</span>
                    } @else {
                      <span class="dim">—</span>
                    }
                  </td>
                  <td data-lbl="Requirements">
                    @if (z.next; as n) {
                      @if (n.requires.length || n.requirements) {
                        <ul class="liste">
                          @for (q of n.requires; track q.id) {
                            <li [class.erfuellt]="q.met" [class.offen]="!q.met">
                              <span class="marke" [attr.aria-label]="q.met ? 'met' : 'not yet met'">{{ q.met ? '✓' : '✗' }}</span>
                              <a [routerLink]="['/artikel', q.id]" [nwQuick]="q.id">{{ q.name }}</a>@if (q.note) { <small class="dim"> — {{ q.note }}</small> }
                            </li>
                          }
                          @if (n.requirements) { <li class="satz">{{ n.requirements }}</li> }
                        </ul>
                      } @else {
                        <span class="dim">none</span>
                      }
                    } @else {
                      <span class="dim">—</span>
                    }
                  </td>
                  <td data-lbl="Resources">
                    @if (z.next?.resources?.length) {
                      <ul class="liste">
                        @for (m of z.next!.resources; track m.id) {
                          <li [class.fehlt]="d.party && (m.have ?? 0) < m.qty">
                            @if (d.party) {
                              <a class="vorrat" [routerLink]="['/artikel', m.in ?? d.party.inventory ?? d.party.id]" [title]="'In the party inventory: ' + zahl(m.have ?? 0) + ' of ' + zahl(m.qty) + ' — open it'">{{ zahl(m.have ?? 0) }} / {{ zahl(m.qty) }}</a>&ngsp;
                            } @else {
                              {{ zahl(m.qty) }} ×
                            }
                            <a [routerLink]="['/artikel', m.id]" [nwQuick]="m.id">{{ m.name }}</a>
                          </li>
                        }
                      </ul>
                      @if (d.party && z.next?.stocked) { <small class="genug">all in the party inventory</small> }
                    } @else {
                      <span class="dim">—</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        }
        @if (d.ledger; as l) {
          <details class="hauptbuch" data-test="ledger">
            <summary>Owner’s ledger <small class="dim">· GM only · {{ geldniveau(l) }}</small></summary>
            <p class="dim">
              What the owner of this street reads: the settlement values of the stages reached, gold per week, and what each next stage costs.
              Every price is the base cost of the stage × the campaign’s money level ÷ {{ bezug }}; set it on the campaign under Rules &amp; options › Money level.
            </p>
            <dl class="summe">
              <div><dt>Housing</dt><dd>{{ zahl(l.totals.housing) }}</dd></div>
              <div><dt>Labour needed</dt><dd>{{ zahl(l.totals.jobs) }}</dd></div>
              <div><dt>Food</dt><dd>{{ vz(l.totals.food) }}</dd></div>
              <div><dt>Morale</dt><dd>{{ vz(l.totals.morale) }}</dd></div>
              <div><dt>Wealth</dt><dd>{{ vz(l.totals.wealth) }}</dd></div>
              <div><dt title="Wealth × 100 gp × money level">Per week</dt><dd>{{ vz(l.totals.perWeek) }} gp</dd></div>
              <div><dt title="All next stages together">Planned</dt><dd>{{ zahl(l.totals.planned) }} gp</dd></div>
            </dl>
            <table class="zeilen buch">
              <thead>
                <tr>
                  <th scope="col">Building</th>
                  <th scope="col">Now, per week</th>
                  <th scope="col">Next stage</th>
                  <th scope="col">Price</th>
                  <th scope="col">Material · labour</th>
                  <th scope="col">Build</th>
                  <th scope="col">Then, per week</th>
                </tr>
              </thead>
              <tbody>
                @for (z of l.rows; track z.id) {
                  <tr [attr.data-buch]="z.id">
                    <th scope="row" data-lbl="Building"><a [routerLink]="['/artikel', z.id]">{{ z.name }}</a> <small class="dim">stage {{ z.stage }}</small></th>
                    <td data-lbl="Now, per week">{{ z.perWeek ? vz(z.perWeek) + ' gp' : '—' }}</td>
                    @if (z.next; as n) {
                      <td data-lbl="Next stage">{{ n.level }}: {{ n.name }}</td>
                      <td data-lbl="Price">
                        @if (n.price !== undefined) { {{ zahl(n.price) }} gp <small class="dim">{{ zahl(n.weeks ?? 0) }} wk of income</small> } @else { — }
                      </td>
                      <td data-lbl="Material · labour">@if (n.price !== undefined) { {{ zahl(n.material ?? 0) }} · {{ zahl(n.labour ?? 0) }} gp } @else { — }</td>
                      <td data-lbl="Build">
                        @if (n.days) { {{ zahl(n.days) }} d · {{ zahl(n.workers ?? 0) }} builders @if (n.estimated) { <small class="dim" title="Not set on the stage: estimated from the base cost">est.</small> } } @else { — }
                      </td>
                      <td data-lbl="Then, per week">
                        @if (n.yield) { +{{ zahl(n.yield) }} gp @if (n.payback) { <small class="dim">pays back in {{ zahl(n.payback) }} wk</small> } } @else if (n.upkeep) { −{{ zahl(n.upkeep) }} gp } @else { — }
                      </td>
                    } @else {
                      <td data-lbl="Next stage" colspan="5"><span class="dim">no further stage</span></td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </details>
        }
        @if (d.party; as p) {
          <section class="vorratsliste" aria-label="Party resources">
            <h3>
              Resources of
              <a [routerLink]="['/artikel', p.inventory ?? p.id]">{{ p.name }}</a>
            </h3>
            @if (p.stock.length) {
              <ul>
                @for (x of p.stock; track x.id) {
                  <li [class.gebraucht]="gebraucht().has(x.id)">
                    <a [routerLink]="['/artikel', x.where[0]?.id ?? p.inventory ?? p.id]" [title]="'Open ' + (x.where[0]?.name ?? 'the inventory')"><b>{{ zahl(x.qty) }}</b> × {{ x.name }}</a>
                    @if (gebraucht().has(x.id)) { <small class="dim">needed here</small> }
                  </li>
                }
              </ul>
            } @else {
              <p class="dim">The party inventory is empty.</p>
            }
          </section>
        }
      </section>
    } @else {
      <p class="dim">Buildings…</p>
    }
  `,
  styles: `
    .besitz { margin: 0.75rem 0; }
    h3 { margin: 0 0 0.4rem; }
    .zeilen { width: 100%; border-collapse: collapse; font-size: 0.95em; }
    .zeilen th, .zeilen td { text-align: left; vertical-align: top; padding: 0.35rem 0.5rem; border-bottom: 1px solid color-mix(in srgb, currentColor 18%, transparent); }
    .zeilen thead th { font-size: 0.85em; text-transform: uppercase; letter-spacing: 0.03em; opacity: 0.8; }
    .zeilen small { display: block; }
    .stufe { font-weight: 600; padding: 0 0.45rem; border-radius: 999px; border: 1px solid currentColor; white-space: nowrap; }
    .stufe.offen { font-style: italic; font-weight: 400; }
    .gold { display: block; font-weight: 600; }
    .ertrag { opacity: 0.85; }
    .liste { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.15rem; }
    .liste .marke { font-weight: 700; margin-right: 0.2rem; }
    .liste .offen .marke { opacity: 0.8; }
    .satz { font-style: italic; }
    .vorrat { font-weight: 600; margin-right: 0.25rem; white-space: nowrap; }
    .fehlt .vorrat { text-decoration-style: dashed; }
    .genug { display: block; font-style: italic; }
    .bau { display: block; }
    .hauptbuch { margin-top: 1rem; border: 1px dashed color-mix(in srgb, currentColor 30%, transparent); border-radius: 6px; padding: 0.4rem 0.7rem; }
    .hauptbuch summary { cursor: pointer; font-weight: 600; }
    .summe { display: flex; flex-wrap: wrap; gap: 0.4rem 1.2rem; margin: 0.5rem 0; }
    .summe div { min-width: 5.5rem; }
    .summe dt { font-size: 0.78em; text-transform: uppercase; opacity: 0.7; }
    .summe dd { margin: 0; font-weight: 600; }
    .buch small { display: block; }
    .vorratsliste { margin-top: 1rem; }
    .vorratsliste ul { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.35rem 1rem; }
    .vorratsliste li.gebraucht a { font-weight: 600; }
    .dim { opacity: 0.72; }
    .hinweis { font-style: italic; }
    /* Am Telefon (390 px) wird jede Zeile eine Karte: Beschriftung links, Wert rechts. */
    @media (max-width: 720px) {
      .zeilen thead { display: none; }
      .zeilen, .zeilen tbody, .zeilen tr, .zeilen th, .zeilen td { display: block; width: 100%; box-sizing: border-box; }
      .zeilen tr { border: 1px solid color-mix(in srgb, currentColor 22%, transparent); border-radius: 6px; margin-bottom: 0.6rem; padding: 0.25rem 0; }
      .zeilen th, .zeilen td { border: 0; padding: 0.2rem 0.6rem; }
      .zeilen td::before { content: attr(data-lbl); display: block; font-size: 0.78em; text-transform: uppercase; opacity: 0.7; }
      .zeilen th[scope='row'] { font-size: 1.05em; }
    }
  `,
})
export class BesitzTeil {
  private readonly api = inject(Api);
  /** Der Ort, dessen Gebäude gezeigt werden: Strasse, Distrikt, Siedlung. */
  readonly ort = input.required<string>();
  protected readonly daten = signal<Besitzuebersicht | null>(null);
  protected readonly fehler = signal('');

  constructor() {
    effect(() => {
      const id = this.ort();
      this.daten.set(null);
      this.fehler.set('');
      this.api
        .holdings(id)
        .then((d) => {
          if (this.ort() === id) this.daten.set(d);
        })
        .catch((e: unknown) => {
          if (this.ort() === id) this.fehler.set(e instanceof ApiError ? e.message : 'The buildings could not be loaded — reload the page.');
        });
    });
  }

  protected readonly zahl = zahl;
  protected readonly bezug = REFERENCE_WEEKLY_INCOME;
  protected readonly preisWoher = preisWoher;
  /** Eine Zahl mit Vorzeichen, wie die Siedlungswerte sie tragen. */
  protected vz(n: number): string {
    return `${n > 0 ? '+' : n < 0 ? '−' : ''}${zahl(Math.abs(n))}`;
  }
  protected geldniveau(l: Ledger): string {
    return l.weeklyIncome === null ? 'no money level set: base values as written' : `money level ${zahl(l.weeklyIncome)} gp a week (×${zahl(Math.round(l.factor * 100) / 100)})`;
  }
  /** Was eine nächste Stufe dieser Strasse braucht — in der Liste des Vorrats hervorgehoben. */
  protected readonly gebraucht = computed(() => new Set((this.daten()?.rows ?? []).flatMap((r) => r.next?.resources.map((m) => m.id) ?? [])));

  protected optionen(z: BuildingRow): string {
    return z.options.map((o) => o.name).join(', ');
  }

  protected via(v: 'owner' | 'keeper' | 'control'): string {
    return v === 'owner' ? 'Owns it (owned by)' : v === 'keeper' ? 'Keeps the shop (shopkeeper)' : 'A faction that controls it (controls)';
  }
}
