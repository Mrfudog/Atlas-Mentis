import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { downtimeStaff, TAVERN_EFFECT_TARGETS, type BuildingRow, type DowntimeEntry, type Effect, type RollEntry, type StaffMember } from '@nw/model';
import { Api, ApiError, type Besitzuebersicht, type Tavernenwoche } from '../kern/api';
import { KurzLink } from '../kern/kurzansicht';
import { Spielschirm } from '../kern/spielschirm';
import { Session } from '../kern/session';
import { preisWoher, zahl } from '../artikel/taverne';
import { PlayLeiste } from './play-leiste';
import { Text } from '../artikel/text';
import { Personal, TaverneWerte } from './taverne-leitung';

/** Wie viele Einträge das Wochenbuch zeigt. */
const LOG = 5;

/** Die Downtime-Aktivitäten (D112) — die Werte stehen am Feld `PlayerCharacter.downtime`. */
const AKTIVITAETEN: { key: string; label: string }[] = [
  { key: 'cook', label: 'Work in the tavern: cook' },
  { key: 'serve', label: 'Work in the tavern: serve' },
  { key: 'entertain', label: 'Work in the tavern: entertain' },
  { key: 'craft', label: 'Crafting' },
  { key: 'build', label: 'Build it yourself' },
  { key: 'suppliers', label: 'Find suppliers' },
  { key: 'rumours', label: 'Gather rumours' },
  { key: 'reputation', label: 'Tend a reputation' },
  { key: 'training', label: 'Training' },
  { key: 'other', label: 'Something else' },
];

/**
 * **Play › Alley** (REQ-406, D111; vorher „Holdings", D106): die Strasse
 * der Gruppe als Spielbrett. Oben die **Taverne** — ihre Werte als Kacheln,
 * die Angestellten mit Rolle und Stufe, die Bilanz der Woche und „Roll the
 * week" (gewürfelt am Server, ein Eintrag im Log der Taverne), darunter
 * das Wochenbuch. Die **Leitung** setzt die Werte und das Personal hier
 * (REQ-410, `taverne-leitung.ts`): NSC suchen und zuweisen oder
 * neu anlegen, Rolle und Stufe ändern, entfernen. Darunter der **Ausbau**: jedes Gebäude als Karte mit
 * Stufe, Besitzer, Bonus und dem nächsten Ausbau samt Gold, Material und
 * Voraussetzungen.
 *
 * Ein Abruf für die Strasse (`GET /api/places/:id/holdings`, gesiebt) und
 * einer für das Wochenbuch — kein Abruf je Gebäude (P1). Welche Orte es
 * gibt, sagt `GET /api/play/dashboards` gleich mit. Gerechnet wird am
 * Server; hier wird gezeigt (D8).
 */
@Component({
  selector: 'nw-alley',
  imports: [RouterLink, PlayLeiste, KurzLink, Text, TaverneWerte, Personal],
  template: `
    <div class="seite">
      <nw-play-leiste />
      <header class="kopf">
        <h1>Alley</h1>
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
          No layer of this campaign brings the alley to Play. A layer says so on its page under <i>In Play</i> (Holdings); turn such a layer on
          for the campaign under <a routerLink="/campaign">Campaign › Layers</a>.
        </p>
      } @else if (!gewaehlt()) {
        <p class="leer">
          No street, district or settlement has buildings yet. Hang places on one with “part of” and give them stages (“has stage”) or owners
          (“owned by”).
        </p>
      } @else if (fehler(); as f) {
        <p class="leer" role="alert">{{ f }}</p>
      } @else if (!daten()) {
        <p class="leer">Loading the street…</p>
      } @else {
        @let d = daten()!;
        <!-- 1. Die Taverne -->
        <section class="abschnitt" aria-labelledby="alley-tavern">
          <h2 id="alley-tavern">Tavern</h2>
          @if (taverne(); as z) {
            @let t = z.tavern!;
            <div class="tafel">
              <div class="schild">
                <a class="name" [routerLink]="['/artikel', z.id]" [nwQuick]="z.id">{{ z.name }}</a>
                <span class="sterne" [attr.aria-label]="'Stage ' + z.stage">
                  @for (s of stufen(z.stage); track $index) { <span [class.an]="s">★</span> }
                </span>
                @if (z.owners.length) {
                  <small>owned by {{ besitzer(z) }}</small>
                }
              </div>
              <dl class="werte" aria-label="Tavern values">
                <div class="wert gold" title="Standing × fare + entertainment, in gold per evening">
                  <dt>Evening</dt>
                  <dd>{{ zahl(t.success) }} <small>gp</small></dd>
                </div>
                <div class="wert" title="Alley ÷ 10 + appeal ÷ 100 + reputation ÷ 10">
                  <dt>Standing</dt>
                  <dd>{{ zahl(t.standing) }}</dd>
                </div>
                <div class="wert" title="Cook × kitchen bonus + drinks">
                  <dt>Fare</dt>
                  <dd>{{ zahl(t.fare) }}</dd>
                </div>
                <div class="wert" [title]="'Appeal ÷ 100 + contentment' + (t.staffEntertainment ? ' + ' + t.staffEntertainment + ' from musicians and storytellers' : '')">
                  <dt>Entertainment</dt>
                  <dd>{{ zahl(t.entertainment) }}</dd>
                </div>
                <div class="wert" [title]="t.alleyFrom === 'street' ? 'The average stage of the buildings run in this street' : t.alleyFrom === 'hand' ? 'Set by hand on the tavern' : 'No street with buildings — set it by hand'">
                  <dt>Alley</dt>
                  <dd>{{ zahl(t.alley) }}</dd>
                </div>
              </dl>
              @if (leitet()) {
                <!-- Die Leitung setzt die Werte hier (REQ-410); gerechnet wird am Server. -->
                <nw-taverne-werte [zeile]="z" (geaendert)="neuLaden()" />
              } @else {
                            <dl class="eingaben" aria-label="What the tavern is made of">
                <div [title]="t.cookFrom === 'staff' ? 'The best cook on the staff' : 'Set on the tavern — a player cooking'">
                  <dt>Cook</dt><dd>{{ zahl(t.cook ?? 0) }}@if (t.cookFrom === 'staff') { <small> staff</small> }</dd>
                </div>
                <div><dt>Kitchen</dt><dd>×{{ zahl(t.inputs?.kitchen ?? 1) }}</dd></div>
                <div><dt>Drinks</dt><dd>{{ zahl(t.inputs?.drinks ?? 0) }}</dd></div>
                <div><dt>Appeal</dt><dd>{{ zahl(t.inputs?.appeal ?? 0) }}</dd></div>
                <div><dt>Reputation</dt><dd>{{ zahl(t.inputs?.reputation ?? 0) }}</dd></div>
                <div><dt>Contentment</dt><dd>{{ zahl(t.inputs?.contentment ?? 0) }}</dd></div>
                @if (t.seats !== undefined) {
                  <div><dt>Seats</dt><dd>{{ t.seats }}</dd></div>
                }
              </dl>
              }
              @if (t.conditions?.length) {
                <section class="zustaende" aria-label="Conditions this week">
                  <h3>This week</h3>
                  <ul>
                    @for (c of t.conditions!; track c.id) {
                      <li>
                        <a [routerLink]="['/artikel', c.id]" [nwQuick]="c.id">{{ c.name }}</a>
                        @if (wirkung(c.effects); as w) { <small>{{ w }}</small> }
                      </li>
                    }
                  </ul>
                </section>
              }
              <a class="bearbeiten" [routerLink]="['/artikel', z.id]">{{ leitet() ? 'Open the tavern article' : 'Change the values on the tavern' }}</a>
            </div>

            <div class="spalten">
              <section class="kasten" aria-labelledby="alley-staff">
                <h3 id="alley-staff">Staff</h3>
                @if (leitet()) {
                  <nw-personal [zeile]="z" (geaendert)="neuLaden()" />
                } @else {
                @if (z.staff?.length) {
                  <ul class="leute">
                    @for (s of z.staff!; track s.id) {
                      <li>
                        <a [routerLink]="['/artikel', s.id]" [nwQuick]="s.id">{{ s.name }}</a>
                        <span class="rolle">{{ s.role || 'staff' }}</span>
                        <span class="stufe" [attr.aria-label]="'Level ' + s.level" [title]="'Level ' + s.level">
                          @for (x of stufen(s.level); track $index) { <span [class.an]="x">●</span> }
                        </span>
                        <small class="lohn" title="Wage for the week">{{ zahl(s.level * (t.inputs?.wage ?? 0.1) * (t.balance?.evenings ?? 7)) }} gp</small>
                      </li>
                    }
                  </ul>
                } @else {
                  <p class="leer">
                    Nobody works here yet. On a creature, add “works at” to the tavern with a role (cook, server, entertainer …) and a level from 0 to 5.
                  </p>
                }
                }
              </section>

              @if (t.balance; as b) {
                <section class="kasten" aria-labelledby="alley-week">
                  <h3 id="alley-week">The week</h3>
                  <table class="bilanz">
                    <tbody>
                      <tr><th scope="row">Income <small>({{ b.evenings }} evenings@if (b.incomePct !== undefined) { · {{ zahl(b.incomePct) }} % })</small></th><td>{{ zahl(b.income) }} gp</td></tr>
                      <tr><th scope="row">Supplies <small>({{ zahl(t.inputs?.supplies ?? 20) }} %)</small></th><td>−{{ zahl(b.supplies) }} gp</td></tr>
                      <tr><th scope="row">Wages</th><td>−{{ zahl(b.wages) }} gp</td></tr>
                      <tr><th scope="row">Licences</th><td>−{{ zahl(b.license) }} gp</td></tr>
                    </tbody>
                    <tfoot>
                      <tr [class.minus]="b.balance < 0"><th scope="row">Balance</th><td>{{ b.balance < 0 ? '' : '+' }}{{ zahl(b.balance) }} gp</td></tr>
                    </tfoot>
                  </table>
                  @if (leitet()) {
                    <div class="wurf">
                      <button type="button" class="los" [disabled]="wuerfelt()" (click)="wirf(z.id)">🎲 Roll the week</button>
                      <label class="verdeckt"><input type="checkbox" [checked]="verdeckt()" (change)="verdeckt.set($any($event.target).checked)" /> hidden from players</label>
                    </div>
                  } @else {
                    <p class="leer">The GM rolls the week; the result appears in the week log.</p>
                  }
                  @if (wurfFehler(); as f) {
                    <p class="leer" role="alert">{{ f }}</p>
                  }
                  @if (ergebnis(); as e) {
                    <output class="ergebnis" role="status" aria-label="This week">
                      <b [class.minus]="e.week.balance < 0">{{ e.week.balance < 0 ? '' : '+' }}{{ zahl(e.week.balance) }} gp</b> into the till
                      @if (e.event; as ev) {
                        <span class="ereignis"><span class="w">{{ ev.total }}</span> <nw-text [text]="ev.text || '—'" [inline]="true" /></span>
                      }
                      @if (e.conditions.length) {
                        <span>This week: {{ namen(e.conditions) }}</span>
                      }
                      @if (e.booked; as b) {
                        <span class="gebucht">
                          @if (b.copper > 0) { Put into } @else { Taken from }
                          <a [routerLink]="['/artikel', b.inventory.id]">{{ b.inventory.name }}</a>@if (b.copper > 0) { , not stowed yet }
                          @if (b.shortfall) { — {{ zahl(b.shortfall / 100) }} gp short }
                        </span>
                      }
                    </output>
                  }
                </section>
              }
            </div>

            @if (t.downtime?.length) {
              <section class="kasten downtime" aria-labelledby="alley-downtime">
                <h3 id="alley-downtime">Downtime this week</h3>
                <ul class="leute">
                  @for (d of t.downtime!; track d.id) {
                    <li [attr.data-id]="d.id">
                      <a [routerLink]="['/artikel', d.id]" [nwQuick]="d.id">{{ d.name }}</a>
                      @if (darf(d.id)) {
                        <select [attr.aria-label]="'Downtime of ' + d.name" [value]="d.activity ?? ''" [disabled]="speichert() === d.id" (change)="setzeDowntime(d, $any($event.target).value)">
                          <option value="">— nothing yet —</option>
                          @for (a of aktivitaeten; track a.key) {
                            <option [value]="a.key" [selected]="a.key === d.activity">{{ a.label }}</option>
                          }
                        </select>
                      } @else {
                        <span class="rolle">{{ aktivitaet(d.activity) }}</span>
                      }
                      @if (arbeit(z, t.downtime!, d.id); as a) {
                        <small class="lohn" [title]="'Works in the tavern this week, one level above the best staff in that role, without wage'">{{ a.role }} · level {{ a.level }}</small>
                      } @else if (d.note) {
                        <small class="lohn">{{ d.note }}</small>
                      }
                    </li>
                  }
                </ul>
                @if (downtimeFehler(); as f) {
                  <p class="leer" role="alert">{{ f }}</p>
                }
              </section>
            }

            <section class="kasten buch" aria-labelledby="alley-log">
              <h3 id="alley-log">Week log</h3>
              @if (log().length) {
                <ol>
                  @for (l of log(); track l.id) {
                    <li>
                      <time [attr.datetime]="l.at">{{ datum(l.at) }}</time>
                      <span><nw-text [text]="l.note || l.label || ''" [inline]="true" /></span>
                      <small>{{ l.by.name }}@if (l.hidden) { · hidden }</small>
                    </li>
                  }
                </ol>
              } @else {
                <p class="leer">No week rolled yet. Roll the week and it is written here and in the tavern’s rolls log.</p>
              }
            </section>
          } @else {
            <p class="leer">No tavern in {{ d.place.name }}. A tavern is a place of the kind Tavern that is “part of” this street.</p>
          }
        </section>

        <!-- 2. Der Ausbau -->
        <section class="abschnitt" aria-labelledby="alley-dev">
          <h2 id="alley-dev">Development @if (d.alley !== null) { <small title="The average stage of the buildings run here">· alley {{ zahl(d.alley) }}</small> }</h2>
          @if (!d.rows.length) {
            <p class="leer">No buildings here yet. Hang places on this one with “part of”, give them stages (“has stage”) and owners (“owned by”).</p>
          } @else {
            <ul class="gebaeude">
              @for (z of d.rows; track z.id) {
                <li class="karte" [class.offen]="z.open" [attr.data-id]="z.id">
                  <div class="karte-kopf">
                    <a class="name" [routerLink]="['/artikel', z.id]" [nwQuick]="z.id">{{ z.name }}</a>
                    @if (z.open) {
                      <span class="los-frei">Empty lot</span>
                    } @else {
                      <span class="sterne" [attr.aria-label]="'Stage ' + z.stage">
                        @for (s of stufen(z.stage); track $index) { <span [class.an]="s">★</span> }
                      </span>
                    }
                  </div>
                  @if (z.business) { <small class="dim">{{ z.business }}</small> }
                  <p class="besitzer">
                    @if (z.owners.length) { {{ besitzer(z) }} } @else { <span class="dim">no owner</span> }
                  </p>
                  @if (z.bonus) {
                    <p class="bonus">{{ z.bonus }}</p>
                  } @else if (z.open && z.options.length) {
                    <p class="dim">can become {{ optionen(z) }}</p>
                  }
                  @if (z.staff?.length && z.id !== taverne()?.id) {
                    <p class="dim">{{ z.staff!.length }} staff</p>
                  }
                  @if (z.next; as n) {
                    <div class="naechste" [class.bereit]="n.ready && (n.stocked || !n.resources.length)">
                      <p>
                        Next: <a [routerLink]="['/artikel', n.rule]" [nwQuick]="n.rule">{{ n.level }} · {{ n.name }}</a>
                        @if (n.economy?.price !== undefined) {
                        <span class="gold" [title]="preisWoher(n, d.economy)">{{ zahl(n.economy!.price!) }} gp</span>
                        @if (n.economy?.days) { <small class="dim bau">{{ zahl(n.economy!.days!) }} d · {{ zahl(n.economy!.workers ?? 0) }} builders</small> }
                      } @else if (n.gold !== undefined) { <span class="gold">{{ zahl(n.gold) }} gp</span> }
                      </p>
                      @if (n.bonus) { <small>{{ n.bonus }}</small> }
                      @if (n.resources.length) {
                        <ul class="material">
                          @for (m of n.resources; track m.id) {
                            <li [class.fehlt]="d.party && (m.have ?? 0) < m.qty">
                              <span class="balken" [style.--anteil]="anteil(m.have, m.qty)"></span>
                              <a [routerLink]="['/artikel', m.id]" [nwQuick]="m.id">{{ m.name }}</a>
                              <span>@if (d.party) { {{ zahl(m.have ?? 0) }} / }{{ zahl(m.qty) }}</span>
                            </li>
                          }
                        </ul>
                      }
                      @if (n.requires.length || n.requirements) {
                        <ul class="voraus">
                          @for (q of n.requires; track q.id) {
                            <li [class.erfuellt]="q.met">
                              <span [attr.aria-label]="q.met ? 'met' : 'not yet met'">{{ q.met ? '✓' : '✗' }}</span>
                              <a [routerLink]="['/artikel', q.id]" [nwQuick]="q.id">{{ q.name }}</a>
                            </li>
                          }
                          @if (n.requirements) { <li class="satz">{{ n.requirements }}</li> }
                        </ul>
                      }
                    </div>
                  } @else if (!z.open && z.stage > 0) {
                    <p class="dim">fully developed</p>
                  }
                  <a class="ausbauen" [routerLink]="['/artikel', z.id]">Develop</a>
                </li>
              }
            </ul>
          }
        </section>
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
    h2 {
      font-family: var(--caps);
      color: var(--accent);
      margin: 1.25rem 0 0.5rem;
      border-bottom: 1px solid var(--line);
    }
    h2 small {
      font-family: var(--body, inherit);
      font-size: 0.9rem;
      color: var(--dim);
    }
    h3 {
      margin: 0 0 0.4rem;
      font-family: var(--caps);
    }
    label {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
    }
    .leer,
    .dim {
      color: var(--dim);
    }
    .tafel,
    .kasten,
    .karte {
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--paper, transparent);
      box-shadow: 0 1px 0 var(--line);
      padding: 0.6rem 0.8rem;
      min-width: 0;
    }
    .schild {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 0.3rem 0.8rem;
    }
    .name {
      font-family: var(--caps);
      font-size: 1.2rem;
      font-weight: 700;
      color: var(--heading, var(--ink));
      text-decoration: none;
    }
    .sterne span,
    .stufe span {
      color: var(--line);
    }
    .sterne span.an,
    .stufe span.an {
      color: var(--accent);
    }
    .werte {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
      gap: 0.5rem;
      margin: 0.6rem 0;
    }
    .wert {
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--chip);
      padding: 0.4rem 0.5rem;
      text-align: center;
    }
    .wert dt {
      font-size: 0.8rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--dim);
    }
    .wert dd {
      margin: 0;
      font-family: var(--caps);
      font-size: 1.5rem;
      font-weight: 700;
    }
    .wert.gold {
      border-color: var(--accent);
    }
    .wert.gold dd {
      color: var(--accent);
    }
    .eingaben {
      display: flex;
      flex-wrap: wrap;
      gap: 0.3rem 1.1rem;
      margin: 0 0 0.4rem;
    }
    .eingaben div {
      display: flex;
      gap: 0.3rem;
      align-items: baseline;
    }
    .eingaben dt {
      font-weight: 600;
    }
    .eingaben dd {
      margin: 0;
    }
    .bearbeiten,
    .ausbauen {
      font-size: 0.9rem;
    }
    .spalten {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
      gap: 1rem;
      margin-top: 1rem;
      align-items: start;
    }
    .leute {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 0.35rem;
    }
    .leute li {
      display: grid;
      grid-template-columns: 1fr auto auto auto;
      gap: 0.5rem;
      align-items: baseline;
    }
    .rolle {
      padding: 0 0.4rem;
      border-radius: 4px;
      background: var(--chip);
      font-size: 0.85rem;
    }
    .lohn {
      color: var(--dim);
    }
    .bilanz {
      width: 100%;
      border-collapse: collapse;
    }
    .bilanz th {
      text-align: left;
      font-weight: 400;
    }
    .bilanz td {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .bilanz tfoot th,
    .bilanz tfoot td {
      border-top: 2px solid var(--ink);
      font-weight: 700;
      font-size: 1.1rem;
      padding-top: 0.2rem;
    }
    .minus,
    .minus td {
      color: var(--danger, #a33);
    }
    .wurf {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 1rem;
      margin-top: 0.75rem;
    }
    .los {
      min-height: 2.5rem;
      padding: 0.3rem 1rem;
      font-family: var(--caps);
      font-size: 1.05rem;
      font-weight: 700;
      border: 2px solid var(--accent);
      border-radius: 8px;
      background: var(--chip);
      color: var(--ink);
      cursor: pointer;
    }
    .los:hover:not([disabled]) {
      background: var(--hover);
    }
    .ergebnis {
      display: flex;
      flex-direction: column;
      gap: 0.3rem;
      margin-top: 0.6rem;
      padding: 0.5rem 0.6rem;
      border-left: 4px solid var(--accent);
      background: var(--chip);
      border-radius: 4px;
    }
    .ergebnis b {
      font-size: 1.3rem;
    }
    .ereignis .w {
      display: inline-block;
      min-width: 1.8rem;
      text-align: center;
      font-weight: 700;
      border: 1px solid var(--ink);
      border-radius: 6px;
      margin-right: 0.3rem;
    }
    .buch,
    .downtime {
      margin-top: 1rem;
    }
    .zustaende h3 {
      font-size: 1rem;
      margin: 0.3rem 0 0.2rem;
    }
    .zustaende ul {
      list-style: none;
      margin: 0 0 0.4rem;
      padding: 0;
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem;
    }
    .zustaende li {
      padding: 0.15rem 0.5rem;
      border: 1px solid var(--accent);
      border-radius: 999px;
      background: var(--chip);
    }
    .zustaende small {
      margin-left: 0.3rem;
      color: var(--dim);
    }
    .buch ol {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 0.3rem;
    }
    .buch li {
      display: grid;
      grid-template-columns: auto 1fr auto;
      gap: 0.6rem;
      align-items: baseline;
    }
    .buch time,
    .buch small {
      color: var(--dim);
      font-size: 0.85rem;
    }
    .gebaeude {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
      gap: 0.75rem;
    }
    .karte {
      display: flex;
      flex-direction: column;
      gap: 0.3rem;
    }
    .karte p {
      margin: 0;
    }
    .karte.offen {
      border-style: dashed;
    }
    .karte-kopf {
      display: flex;
      justify-content: space-between;
      gap: 0.5rem;
      align-items: baseline;
    }
    .karte-kopf .name {
      font-size: 1.05rem;
    }
    .los-frei {
      font-size: 0.85rem;
      color: var(--dim);
    }
    .bonus {
      font-weight: 600;
    }
    .naechste {
      border-top: 1px dotted var(--line);
      padding-top: 0.3rem;
    }
    .naechste.bereit {
      border-top: 2px solid var(--accent);
    }
    .gold {
      margin-left: 0.3rem;
      font-weight: 700;
      color: var(--accent);
    }
    .material,
    .voraus {
      list-style: none;
      margin: 0.2rem 0 0;
      padding: 0;
      font-size: 0.9rem;
    }
    .material li {
      position: relative;
      isolation: isolate;
      display: flex;
      justify-content: space-between;
      gap: 0.5rem;
      padding: 0 0.3rem;
    }
    .balken {
      position: absolute;
      inset: 0 auto 0 0;
      width: calc(var(--anteil, 0) * 100%);
      background: var(--chip);
      border-radius: 3px;
      z-index: -1;
    }
    .material li.fehlt span:last-child {
      color: var(--danger, #a33);
    }
    .voraus li {
      color: var(--danger, #a33);
    }
    .voraus li.erfuellt,
    .voraus li.satz {
      color: var(--ink);
    }
    .ausbauen {
      margin-top: auto;
      align-self: flex-start;
    }
    @media (max-width: 600px) {
      .seite {
        padding: 0.75rem 1rem 1.5rem;
      }
      .leute li {
        grid-template-columns: 1fr auto;
      }
    }
  `,
})
export class Alley {
  protected readonly schirm = inject(Spielschirm);
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  /** `?place=` — welcher Ort, wenn es mehrere gibt. */
  readonly place = input<string | undefined>();

  protected readonly preisWoher = preisWoher;
  protected readonly zahl = zahl;
  protected readonly daten = signal<Besitzuebersicht | null>(null);
  protected readonly fehler = signal<string | null>(null);
  protected readonly log = signal<RollEntry[]>([]);
  protected readonly leitet = signal(false);
  protected readonly verdeckt = signal(true);
  protected readonly wuerfelt = signal(false);
  protected readonly wurfFehler = signal<string | null>(null);
  protected readonly ergebnis = signal<Tavernenwoche | null>(null);
  private readonly session = inject(Session);
  protected readonly speichert = signal<string | null>(null);
  protected readonly downtimeFehler = signal<string | null>(null);
  protected readonly aktivitaeten = AKTIVITAETEN;

  protected readonly bringt = computed(() => !!this.schirm.da()?.dashboards.some((d) => d.key === 'holdings'));
  protected readonly orte = computed(() => this.schirm.da()?.holdings ?? []);
  protected readonly gewaehlt = computed<{ id: string; name: string; buildings: number } | null>(() => {
    const o = this.orte();
    return o.find((x) => x.id === this.place()) ?? o[0] ?? null;
  });
  /** Die Taverne der Strasse: die erste Zeile mit einem Abend. */
  protected readonly taverne = computed<BuildingRow | null>(() => this.daten()?.rows.find((r) => r.tavern) ?? null);

  constructor() {
    /* Die Strasse laden, sobald sie feststeht — einmal je Ort. */
    let geladen = '';
    effect(() => {
      const g = this.gewaehlt();
      if (!g || !this.bringt() || g.id === geladen) return;
      geladen = g.id;
      void this.lade(g.id);
    });
  }

  private async lade(ort: string): Promise<void> {
    this.daten.set(null);
    this.fehler.set(null);
    this.ergebnis.set(null);
    try {
      const d = await this.api.holdings(ort);
      this.daten.set(d);
      const t = d.rows.find((r) => r.tavern);
      if (t) await this.ladeLog(t.id);
    } catch (e) {
      this.fehler.set(e instanceof ApiError ? e.message : 'The street could not be loaded. Reload the page; if it stays, tell the GM.');
    }
  }

  /** Nach einer Änderung der Leitung (Werte, Personal): die Strasse neu holen, ohne die Seite zu leeren. */
  protected async neuLaden(): Promise<void> {
    const ort = this.gewaehlt()?.id;
    if (!ort) return;
    try {
      this.daten.set(await this.api.holdings(ort));
    } catch (e) {
      this.fehler.set(e instanceof ApiError ? e.message : 'The street could not be reloaded. Reload the page.');
    }
  }

  private async ladeLog(taverne: string): Promise<void> {
    try {
      const l = await this.api.rolls(taverne, { limit: 50 });
      this.leitet.set(l.leitet);
      this.log.set(l.entries.filter((e) => e.label === 'Tavern week').slice(0, LOG));
    } catch {
      this.log.set([]);
    }
  }

  protected async wirf(taverne: string): Promise<void> {
    this.wuerfelt.set(true);
    this.wurfFehler.set(null);
    try {
      const w = await this.api.tavernWeek(taverne, this.leitet() && this.verdeckt());
      this.ergebnis.set(w);
      this.log.update((l) => [w.entry, ...l.filter((x) => x.id !== w.entry.id)].slice(0, LOG));
    } catch (e) {
      this.wurfFehler.set(e instanceof ApiError ? e.message : 'The week could not be rolled. Try again; if it stays, tell the GM.');
    } finally {
      this.wuerfelt.set(false);
    }
  }

  /** Die eigene Figur setzt ihre Spielerin, jede Figur die Leitung (der Server prüft es). */
  protected darf(id: string): boolean {
    return this.leitet() || (this.session.user()?.actorIds ?? []).includes(id);
  }

  protected aktivitaet(key: string | undefined): string {
    return AKTIVITAETEN.find((a) => a.key === key)?.label ?? 'nothing yet';
  }

  /** Als was eine Figur diese Woche in der Taverne arbeitet — dieselbe Rechnung wie am Server. */
  protected arbeit(z: BuildingRow, downtime: readonly DowntimeEntry[], id: string): StaffMember | undefined {
    return downtimeStaff(downtime, z.staff ?? []).find((s) => s.id === id);
  }

  protected wirkung(effects: readonly Effect[]): string {
    return effects
      .map((e) => {
        const ziel = TAVERN_EFFECT_TARGETS[e.target] ?? e.target;
        const v = String(e.value ?? '');
        const zahlig = /^[-+]?\d/.test(v) && !v.startsWith('-') && !v.startsWith('+') ? `+${v}` : v;
        return e.op === 'set' ? `${ziel} = ${v}` : e.op === 'limit' ? `${ziel} ≤ ${v}` : `${ziel} ${zahlig}${e.target === 'tavern.income' ? ' %' : ''}`;
      })
      .join(', ');
  }

  protected namen(cs: readonly { name: string }[]): string {
    return cs.map((c) => c.name).join(', ');
  }

  protected async setzeDowntime(d: DowntimeEntry, activity: string): Promise<void> {
    const ort = this.gewaehlt()?.id;
    this.speichert.set(d.id);
    this.downtimeFehler.set(null);
    try {
      await this.api.setDowntime(d.id, activity, d.note);
      if (ort) {
        const neu = await this.api.holdings(ort);
        this.daten.set(neu);
      }
    } catch (e) {
      this.downtimeFehler.set(e instanceof ApiError ? e.message : 'The downtime could not be saved. Try again; if it stays, tell the GM.');
    } finally {
      this.speichert.set(null);
    }
  }

  protected waehle(id: string): void {
    void this.router.navigate([], { queryParams: { place: id }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  /** Fünf Sterne: so viele an, wie die Stufe sagt (höchstens fünf). */
  protected stufen(n: number): boolean[] {
    const an = Math.max(0, Math.min(5, Math.round(n)));
    return Array.from({ length: Math.max(5, an) }, (_, i) => i < an);
  }

  protected besitzer(z: BuildingRow): string {
    return z.owners.map((o) => o.name + (o.share ? ` (${o.share})` : '')).join(', ');
  }

  protected optionen(z: BuildingRow): string {
    return z.options.map((o) => o.name).join(' or ');
  }

  protected anteil(have: number | undefined, qty: number): number {
    return qty > 0 ? Math.min(1, (have ?? 0) / qty) : 1;
  }

  protected datum(iso: string): string {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : `${d.getDate()}.${d.getMonth() + 1}.`;
  }
}
