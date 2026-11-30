import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, ApiError } from '../kern/api';
import { Bestand } from '../kern/bestand';
import { KurzLink } from '../kern/kurzansicht';

/**
 * **Ausbau eines Gebäudes** (T-479, REQ-397): Stufe, was sie bringt, der
 * nächste Ausbau mit Kosten — und an einem leeren Bauplatz die Optionen.
 * Gerechnet hat der Server (`refs.development`, D8); hier wird nur
 * gezeigt und gefragt.
 *
 * Die Gruppe schlägt vor („Propose"), die Leitung bestätigt („Confirm")
 * und baut aus („Develop"). Wer nichts davon darf, sieht dasselbe ohne
 * Knöpfe — Spielende setzen nichts (AM-A005). In der Kurzansicht steht
 * dasselbe, kleiner (`kompakt`): sie öffnet ein Klick auf den Marker.
 */
@Component({
  selector: 'nw-ausbau',
  imports: [RouterLink, KurzLink],
  template: `
    @if (info(); as a) {
      <section class="ausbau" [class.kompakt]="kompakt()" aria-label="Development">
        <div class="kopf">
          @if (a.open) {
            <span class="stufe offen" title="An empty lot: the group proposes what it becomes, the GM confirms">Empty lot</span>
          } @else {
            <span class="stufe" [title]="'Developed to stage ' + a.stage">Stage {{ a.stage }}</span>
          }
          @if (a.business; as b) {
            <span class="betrieb">run as <a [routerLink]="['/artikel', b.id]" [nwQuick]="b.id">{{ b.name || 'a business you may not see' }}</a></span>
          }
        </div>
        @if (a.current; as c) {
          <p class="bonus"><strong>{{ c.name }}</strong>@if (c.bonus) { — {{ c.bonus }} }</p>
          @if (c.yield) {
            <p class="ertrag" title="What this building brings in at its stage — as text, nothing is computed"><span>Yield</span> {{ c.yield }}</p>
          }
        }
        @if (a.next; as n) {
          <p class="naechste">
            <span>Next: stage {{ n.level }}</span> {{ n.name }}@if (n.bonus) { — {{ n.bonus }} }
            @if (n.cost) { <span class="kosten">Cost {{ n.cost }}</span> }
            @if (n.yield) { <span class="kosten">Yield then {{ n.yield }}</span> }
          </p>
          @if (a.may.decide && !kompakt()) {
            <button type="button" class="knopf" [disabled]="laeuft()" (click)="ausbauen()">Develop to stage {{ n.level }}</button>
          }
        } @else if (!a.open && a.stages.length) {
          <p class="dim">Fully developed.</p>
        }
        @if (a.open) {
          @if (a.proposal; as p) {
            <p class="vorschlag" role="status">Proposed: <strong>{{ p.name }}</strong>@if (p.by) { (by {{ p.by }}) } — the GM confirms.</p>
          }
          <ul class="optionen" aria-label="Build options">
            @for (o of a.options; track o.rule) {
              <li [class.gewaehlt]="a.proposal?.option === o.rule">
                <span class="name">
                  <a [routerLink]="['/artikel', o.rule]" [nwQuick]="o.rule">{{ o.name }}</a>
                  @if (o.cost) { <small class="kosten">{{ o.cost }}</small> }
                </span>
                @if (o.bonus && !kompakt()) { <small class="text">{{ o.bonus }}</small> }
                @if (!kompakt()) {
                  @if (a.may.decide) {
                    <button type="button" class="knopf" [disabled]="laeuft()" (click)="waehlen(o.rule)" [attr.aria-label]="'Confirm ' + o.name">Confirm</button>
                  } @else if (a.may.propose) {
                    <button type="button" class="knopf" [disabled]="laeuft() || a.proposal?.option === o.rule" (click)="vorschlagen(o.rule)" [attr.aria-label]="'Propose ' + o.name">Propose</button>
                  }
                }
              </li>
            }
          </ul>
        }
        @if (meldung()) {
          <p class="meldung" [class.nein]="nein()" role="status">{{ meldung() }}</p>
        }
      </section>
    }
  `,
  styles: `
    .ausbau { display: grid; gap: 0.35rem; margin: 0.5rem 0; }
    .kopf { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: baseline; }
    .stufe { font-weight: 600; padding: 0.05rem 0.5rem; border-radius: 999px; border: 1px solid currentColor; }
    .stufe.offen { font-style: italic; }
    .bonus, .ertrag, .naechste, .vorschlag, .meldung { margin: 0; }
    .ertrag span, .naechste > span:first-child { font-weight: 600; margin-right: 0.25rem; }
    .kosten { margin-left: 0.4rem; opacity: 0.8; }
    .optionen { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.3rem; }
    .optionen li { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: baseline; justify-content: space-between; }
    .optionen li.gewaehlt .name { font-weight: 600; }
    .optionen .text { flex-basis: 100%; opacity: 0.8; }
    .meldung.nein { font-weight: 600; }
    .kompakt { font-size: 0.92em; margin: 0.25rem 0; }
    .dim { opacity: 0.7; margin: 0; }
  `,
})
export class AusbauTeil {
  private readonly api = inject(Api);
  private readonly bestand = inject(Bestand);
  readonly id = input.required<string>();
  /** In der Kurzansicht: lesen, keine Knöpfe — die stehen auf der Seite. */
  readonly kompakt = input(false);

  protected readonly info = computed(() => this.bestand.ausbau().get(this.id()));
  protected readonly laeuft = signal(false);
  protected readonly meldung = signal('');
  protected readonly nein = signal(false);

  protected vorschlagen(option: string): Promise<void> {
    return this.tun(() => this.api.proposeBuilding(this.id(), option), 'Proposed — the GM confirms.');
  }

  protected waehlen(option: string): Promise<void> {
    return this.tun(() => this.api.chooseBuilding(this.id(), option), 'Confirmed — the building is run at stage 1.');
  }

  protected ausbauen(): Promise<void> {
    return this.tun(() => this.api.upgradeBuilding(this.id()), 'Developed.');
  }

  private async tun(schritt: () => Promise<unknown>, gut: string): Promise<void> {
    this.laeuft.set(true);
    this.meldung.set('');
    try {
      await schritt();
      this.nein.set(false);
      this.meldung.set(gut);
      /* Neu holen: Stufe, Bonus und Vorschlag rechnet der Server. */
      await this.bestand.oeffnen(this.id(), true);
    } catch (e) {
      this.nein.set(true);
      this.meldung.set(e instanceof ApiError ? e.message : 'That did not work — reload the page and try again.');
    } finally {
      this.laeuft.set(false);
    }
  }
}
