import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  entityName,
  materialMatches,
  plainQueryChips,
  yieldDiffers,
  plainQueryFrom,
  plainQueryParams,
  recipeMatches,
  type FilterChip,
  type MaterialQuery,
  type PlainQueryForm,
  type RecipeQuery,
} from '@nw/model';
import { Filterleiste } from '../muster/filterleiste';
import { ueberschriftAnker } from '../kern/hilfe';
import { Api, ApiError, type HandwerkDashboard } from '../kern/api';
import { KurzLink } from '../kern/kurzansicht';
import { Wahl } from '../artikel/wahl';
import { Text } from '../artikel/text';
import { PlayLeiste } from '../karten/play-leiste';
import { HandwerkGruppe } from './gruppe';
import { HandwerkTabellen } from './tabellen';

type Rezept = HandwerkDashboard['recipes'][number];

/**
 * **Das Handwerks-Dashboard** (REQ-401, vorgeschlagen; F-047): eine Seite
 * `/crafting` je laufender Kampagne. Oben die **Berufe** als Kacheln —
 * gezogen aus den `Trade`-Artikeln, ein Klick öffnet die Seite des
 * Berufs (dort die Handwerksübersicht, T-196); ein neuer Beruf ist ein
 * neuer Artikel, kein Code. Darunter die **laufenden Aufträge** mit
 * Fortschritt, die **Rezeptsuche** (Beruf, Material, Ergebnis,
 * Seltenheit, Quelle, `recipeMatches`) mit „New recipe" aus einem
 * Gegenstand oder einer Vorlage, und — nur für die Leitung — das
 * **Material**: Bestand von Gruppe und Figuren gegen den Bedarf, mit
 * Absprung zum Träger (dort sein Inventar).
 *
 * Ein Abruf (`GET /api/crafting/overview`, P1), gerechnet und gesiebt am
 * Server; die Suche filtert hier, was schon da ist. Was Spielende nicht
 * sehen sollen, kommt gar nicht an.
 */
/** Die Rezeptsuche in der Adresse: `q` und `f=@trade:…` (REQ-404, `plainQueryParams`). */
const REZEPT_FORM: PlainQueryForm<keyof RecipeQuery> = { keys: ['text', 'trade', 'material', 'result', 'rarity', 'source'], textKey: 'text' };
/** Der Reiter Materials mit eigenen Parametern, damit beide Reiter ihren Filter behalten. */
const MATERIAL_FORM: PlainQueryForm<keyof MaterialQuery> = { keys: ['text', 'rarity', 'trade', 'kind', 'use'], textKey: 'text', qParam: 'mq', fParam: 'mf' };

@Component({
  selector: 'nw-handwerk',
  imports: [Filterleiste, PlayLeiste, RouterLink, KurzLink, Wahl, Text, HandwerkGruppe, HandwerkTabellen],
  template: `
    <div class="wrap">
      <!-- Play als Sammlung der Dashboards der aufgeschalteten Ebenen (D106). -->
      <nw-play-leiste />
      <header class="kopf">
        <h1>Crafting</h1>
        <span class="sub">
          @if (d()?.campaign; as k) { {{ k.name }} · }
          trades, recipes and orders at a glance · <a routerLink="/handbook" [fragment]="hilfe('workflows', 'Crafting from the dashboard')">How it works</a>
        </span>
      </header>

      @if (fehler()) { <p class="fehler" role="alert">{{ fehler() }}</p> }
      @if (!d() && !fehler()) { <p class="hinweis">Loading…</p> }

      @if (d(); as d) {
        <!-- Zwei Reiter (Handwerk 2): die Übersicht und alle Materialien; die Adresse merkt sich, welcher. -->
        <nav class="reiter" aria-label="Crafting views">
          <a routerLink="/crafting" [queryParams]="{ tab: null }" queryParamsHandling="merge" [class.an]="reiter() === 'overview'" [attr.aria-current]="reiter() === 'overview' ? 'page' : null">Overview</a>
          <a routerLink="/crafting" [queryParams]="{ tab: 'materials' }" queryParamsHandling="merge" [class.an]="reiter() === 'materials'" [attr.aria-current]="reiter() === 'materials' ? 'page' : null">Materials ({{ d.catalog.length }})</a>
        </nav>
        @if (reiter() === 'overview') {
        <!-- Zuerst die Gruppe, darunter die Tabellen (REQ-419, Wunsch der Leitung 4.12.2026). -->
        <nw-handwerk-gruppe [p]="d.party" [hilfeAnker]="hilfe('page-crafting', 'Party crafting')" />
        <nw-handwerk-tabellen [abschnitte]="d.craftTables?.sections ?? []" [leitet]="d.leitet" [hilfeAnker]="hilfe('page-crafting', 'Looting, gathering and harvesting')" (gespeichert)="laden()" />
        <!-- Das Konzept zuerst, dann die Berufe (Handwerk 3b, Aufbau wie im KCC). Der Text kommt aus der Ebene, nie aus dem Code. -->
        @for (k of d.concept ?? []; track k.layer.id) {
          <section class="konzept" [attr.aria-label]="'How crafting works: ' + k.layer.name">
            <details open>
              <summary><h2>How crafting works <small>{{ k.layer.name }}</small></h2></summary>
              <!-- Eine kurze Einführung, dann ins Buch (Handwerk 4): die Leseansicht der Ebene mit Kapiteln und Inhaltsverzeichnis. -->
              @if (k.text) { <div class="einfuehrung"><nw-text [text]="k.text" /></div> }
              <p class="buch">
                <a class="knopf" [routerLink]="['/read', k.layer.id]">Open the book</a>
                @if (k.intro; as i) { <a [routerLink]="['/artikel', i.id]">Read the full introduction</a> }
              </p>
              @if (k.rules.length) {
                <details class="kapitel">
                  <summary>All {{ k.rules.length }} chapters of {{ k.layer.name }}</summary>
                  <p class="weiter">
                    @for (r of k.rules; track r.id) { <a [routerLink]="['/artikel', r.id]" [nwQuick]="r.id">{{ r.name }}</a> }
                  </p>
                </details>
              }
            </details>
          </section>
        }
        <section aria-labelledby="h-berufe">
          <h2 id="h-berufe">Trades <a class="hilfe" routerLink="/handbook" [fragment]="hilfe('page-crafting', 'Trades')" aria-label="Help on trades">?</a></h2>
          <div class="kacheln">
            @for (t of d.trades; track t.id) {
              <a class="kachel" [routerLink]="['/artikel', t.id]" [attr.aria-label]="'Trade ' + t.name">
                <strong>{{ t.name }}</strong>
                @if (t.tools.length) { <small class="werkzeug">{{ t.tools.join(', ') }}</small> }
                @if (t.description) { <span class="text">{{ t.description }}</span> }
                <span class="zahl">{{ t.recipes }} recipe{{ t.recipes === 1 ? '' : 's' }}</span>
                @for (w of werkstaetten(t.id); track w.id) {
                  <span class="werkstatt" [title]="w.bonus">⚒ {{ w.name }} {{ roemisch(w.stage) }}: {{ w.bonus }}</span>
                }
              </a>
            } @empty {
              <p class="hinweis">No trade here yet. A trade is an article of type Trade — create one and it appears as a tile.</p>
            }
            <div class="kachel neu">
              @if (neuerBeruf() === null) {
                <button type="button" (click)="neuerBeruf.set('')">+ New trade</button>
              } @else {
                <label>Name <input type="text" [value]="neuerBeruf()" (input)="neuerBeruf.set($any($event.target).value)" (keydown.enter)="berufAnlegen()" aria-label="Name of the new trade" /></label>
                <span class="knoepfe">
                  <button type="button" (click)="berufAnlegen()" [disabled]="!neuerBeruf()?.trim() || laeuft()">Create</button>
                  <button type="button" class="leise" (click)="neuerBeruf.set(null)">Cancel</button>
                </span>
              }
            </div>
          </div>
          @if (ohneBeruf().length) {
            <p class="hinweis">
              <!-- Die Zählung ist der Filter (REQ-404). -->
              <a routerLink="/crafting" [queryParams]="{ tab: null, f: ['@trade:-'], q: null }" fragment="h-rezepte">{{ ohneBeruf().length }} recipe{{ ohneBeruf().length === 1 ? '' : 's' }} without a trade</a> — give them a trade so they show under it.
            </p>
          }
          @if (fremdeWerkstaetten().length) {
            <p class="hinweis">Workshops:
              @for (w of fremdeWerkstaetten(); track w.id; let last = $last) {
                <a [routerLink]="['/artikel', w.id]" [nwQuick]="w.id">{{ w.name }}</a> ({{ w.bonus }}){{ last ? '' : ', ' }}
              }
            </p>
          }
        </section>

        <section aria-labelledby="h-auftraege">
          <h2 id="h-auftraege">Crafting orders <a class="hilfe" routerLink="/handbook" [fragment]="hilfe('page-crafting', 'Crafting orders')" aria-label="Help on crafting orders">?</a></h2>
          @if (laufend().length) {
            <ul class="auftraege">
              @for (o of laufend(); track o.id) {
                <li>
                  <a [routerLink]="['/artikel', o.id]" [nwQuick]="o.id" class="name">{{ o.name }}</a>
                  <span class="wer">@if (o.actor) { {{ o.actor.name }} } @if (o.recipe) { · <a [routerLink]="['/artikel', o.recipe.id]">{{ o.recipe.name }}</a> }</span>
                  <span class="balken" role="progressbar" [attr.aria-valuenow]="o.progress" aria-valuemin="0" [attr.aria-valuemax]="o.needed" [attr.aria-label]="'Progress of ' + o.name">
                    <span [style.width.%]="o.needed ? (100 * o.progress) / o.needed : 0"></span>
                  </span>
                  <span class="stand">{{ o.progress }} / {{ o.needed }} {{ o.unit === 'days' ? 'days' : 'checks' }}@if (o.waiting) { · <em>{{ o.waiting }} waiting for the GM</em> }</span>
                </li>
              }
            </ul>
          } @else {
            <p class="hinweis">No order is running. Start one on a recipe with “Start crafting”.</p>
          }
          @if (fertig().length) {
            <details>
              <summary>Finished or ended ({{ fertig().length }})</summary>
              <ul class="auftraege">
                @for (o of fertig(); track o.id) {
                  <li><a [routerLink]="['/artikel', o.id]" class="name">{{ o.name }}</a> <span class="wer">{{ o.actor?.name }} · {{ o.outcome }}</span></li>
                }
              </ul>
            </details>
          }
        </section>

        <section aria-labelledby="h-rezepte">
          <h2 id="h-rezepte">Recipes <a class="hilfe" routerLink="/handbook" [fragment]="hilfe('page-crafting', 'Recipes')" aria-label="Help on recipes">?</a></h2>
          @if (!d.leitet && d.learning !== 'all') {
            <p class="hinweis">You see the recipes your character knows.@if (d.learningLayer) { Common recipes of the tools you are proficient with are known from the start; the GM teaches the rest. }</p>
          }
          @if (d.leitet && d.learningLayer) {
            <p class="hinweis">Recipe learning is on: characters know the common recipes of their tools; teach others with Teach on a row. <a routerLink="/handbook" [fragment]="hilfe('page-crafting', 'Learning recipes')">How learning works</a></p>
          }
          <div class="filter" role="group" aria-label="Search recipes">
            <input type="search" placeholder="Search recipes, results, materials" [value]="frage().text ?? ''" (input)="setze('text', $any($event.target).value)" aria-label="Search recipes" />
            <select [value]="frage().trade ?? ''" (change)="setze('trade', $any($event.target).value)" aria-label="Trade">
              <option value="">Any trade</option>
              <option value="-">No trade</option>
              @for (t of d.trades; track t.id) { <option [value]="t.id">{{ t.name }}</option> }
            </select>
            <select [value]="frage().material ?? ''" (change)="setze('material', $any($event.target).value)" aria-label="Material">
              <option value="">Any material</option>
              @for (m of materialien(); track m.item) { <option [value]="m.item">{{ m.name }}</option> }
            </select>
            <input type="search" placeholder="Result" [value]="frage().result ?? ''" (input)="setze('result', $any($event.target).value)" aria-label="Result" />
            @if (seltenheiten().length) {
              <select [value]="frage().rarity ?? ''" (change)="setze('rarity', $any($event.target).value)" aria-label="Rarity">
                <option value="">Any rarity</option>
                @for (r of seltenheiten(); track r) { <option [value]="r">{{ r }}</option> }
              </select>
            }
            @if (quellen().length) {
              <select [value]="frage().source ?? ''" (change)="setze('source', $any($event.target).value)" aria-label="Source">
                <option value="">Any source</option>
                @for (q of quellen(); track q) { <option [value]="q">{{ q }}</option> }
              </select>
            }
            <button type="button" (click)="oeffneNeu(null)">+ New recipe</button>
          </div>
          <!-- Dieselbe Leiste wie jede Liste (REQ-404): Zahl, Chips, Reset; der Filter steht in der Adresse. -->
          <nw-filterleiste [anzahl]="treffer().length" [einheit]="['recipe of ' + d.recipes.length, 'recipes of ' + d.recipes.length]" [chips]="rChips()" beschriftung="Active recipe filters" (weg)="setze($any($event), '')" (zuruecksetzen)="rZurueck()" />

          @if (neu(); as n) {
            <form class="neu-rezept" (submit)="$event.preventDefault(); rezeptAnlegen()" aria-label="New recipe">
              <fieldset>
                <legend>New recipe</legend>
                <label><input type="radio" name="aus" [checked]="n.aus === 'item'" (change)="neuAendern({ aus: 'item' })" /> From an item it makes</label>
                <label><input type="radio" name="aus" [checked]="n.aus === 'template'" (change)="neuAendern({ aus: 'template' })" /> From a recipe as template</label>
                <label><input type="radio" name="aus" [checked]="n.aus === 'empty'" (change)="neuAendern({ aus: 'empty' })" /> Empty</label>
              </fieldset>
              @if (n.aus === 'item') {
                <label class="zeile"><span>Result</span>
                  <nw-wahl [wert]="n.item" (wertChange)="neuAendern({ item: $event })" [arten]="['Item']" label="Item" />
                </label>
              }
              @if (n.aus === 'template') {
                <label class="zeile"><span>Template</span>
                  <select [value]="n.template" (change)="neuAendern({ template: $any($event.target).value })" aria-label="Template recipe">
                    <option value=""></option>
                    @for (r of d.recipes; track r.id) { <option [value]="r.id" [selected]="r.id === n.template">{{ r.name }}</option> }
                  </select>
                </label>
              }
              <label class="zeile"><span>Trade</span>
                <select [value]="n.trade" (change)="neuAendern({ trade: $any($event.target).value })" aria-label="Trade of the new recipe">
                  <option value="">—</option>
                  @for (t of d.trades; track t.id) { <option [value]="t.name" [selected]="t.name === n.trade">{{ t.name }}</option> }
                </select>
              </label>
              <label class="zeile"><span>Name</span>
                <input type="text" [value]="n.name" (input)="neuAendern({ name: $any($event.target).value })" placeholder="From the result or template" aria-label="Name of the new recipe" />
              </label>
              <span class="knoepfe">
                <button type="submit" [disabled]="laeuft() || (n.aus === 'item' && !n.item) || (n.aus === 'template' && !n.template)">Create and edit</button>
                <button type="button" class="leise" (click)="neu.set(null)">Cancel</button>
              </span>
            </form>
          }

          <ul class="rezepte">
            @for (r of treffer(); track r.id) {
              <li>
                <span class="name"><a [routerLink]="['/artikel', r.id]" [nwQuick]="r.id">{{ r.name }}</a></span>
                <!-- Das Ergebnis nur, wenn es anders heisst als das Rezept (Handwerk 3). -->
                @if (r.yields; as y) {
                  @if (anders(r.name, y.name)) {
                    <span class="ertrag">→ <a [routerLink]="['/artikel', y.id]" [nwQuick]="y.id">{{ y.name }}</a>@if (y.rarity) { <small> {{ y.rarity }}</small> }</span>
                  } @else if (y.rarity) {
                    <small class="ertrag">{{ y.rarity }}</small>
                  }
                }
                <span class="probe">@if (r.stage) { <small class="marke">building stage</small> }{{ probe(r) }}@if (r.gold !== undefined) { {{ r.gold }} gp }</span>
                <!-- Alle Berufe des Rezepts (Handwerk 2): der genannte und die mit seinem Werkzeug. -->
                @if (r.tradeIds.length) {
                  <span class="beruf">
                    @for (t of r.tradeIds; track t; let last = $last) { <a [routerLink]="['/artikel', t]">{{ berufName(t) }}</a>{{ last ? '' : ', ' }} }
                  </span>
                } @else if (r.trade) { <span class="beruf">{{ r.trade }}</span> }
                @if (r.source) { <span class="quelle">{{ r.source }}</span> }
                @if (!r.stage) { <button type="button" class="leise klein" (click)="oeffneNeu(r)" [attr.aria-label]="'Use ' + r.name + ' as template'">Use as template</button> }
                <!-- Wer es kennt, und Beibringen (Handwerk 2) — nur die Leitung. -->
                @if (r.knownBy && d.table; as tisch) {
                  <span class="kenner">
                    Known by:
                    @for (a of r.knownBy; track a) {
                      <span class="chip">{{ figurName(a) }}<button type="button" class="weg" (click)="beibringen(r, a, false)" [attr.aria-label]="'Take ' + r.name + ' back from ' + figurName(a)" title="Forget">×</button></span>
                    } @empty { <em>nobody</em> }
                    @if (ungelernt(r, tisch).length) {
                      <select (change)="beibringen(r, $any($event.target).value, true); $any($event.target).value = ''" [attr.aria-label]="'Teach ' + r.name + ' to'" [disabled]="laeuft()">
                        <option value="">Teach…</option>
                        @for (f of ungelernt(r, tisch); track f.id) { <option [value]="f.id">{{ f.name }}</option> }
                      </select>
                    }
                  </span>
                }
                @if (r.needs.length) {
                  <span class="material">
                    @for (m of r.needs; track m.item; let last = $last) {
                      {{ m.qty }} × <a [routerLink]="['/artikel', m.item]" [nwQuick]="m.item">{{ m.name }}</a>{{ last ? '' : ', ' }}
                    }
                  </span>
                }
              </li>
            } @empty {
              <li class="hinweis">
                {{ d.recipes.length ? 'No recipe matches.' : 'No recipe here yet.' }}
                <button type="button" class="leise" (click)="oeffneNeu(null)">Create one</button>
              </li>
            }
          </ul>
        </section>

        } @else {
        <section aria-labelledby="h-katalog">
          <h2 id="h-katalog">Materials <a class="hilfe" routerLink="/handbook" [fragment]="hilfe('page-crafting', 'Materials')" aria-label="Help on materials">?</a></h2>
          <div class="filter" role="group" aria-label="Filter materials">
            <input type="search" placeholder="Search materials" [value]="mfrage().text ?? ''" (input)="msetze('text', $any($event.target).value)" aria-label="Search materials" />
            @if (mSeltenheiten().length) {
              <select [value]="mfrage().rarity ?? ''" (change)="msetze('rarity', $any($event.target).value)" aria-label="Material rarity">
                <option value="">Any rarity</option>
                @for (r of mSeltenheiten(); track r) { <option [value]="r">{{ r }}</option> }
              </select>
            }
            <select [value]="mfrage().trade ?? ''" (change)="msetze('trade', $any($event.target).value)" aria-label="Material trade">
              <option value="">Any trade</option>
              @for (t of d.trades; track t.id) { <option [value]="t.id">{{ t.name }}</option> }
            </select>
            @if (mArten().length) {
              <select [value]="mfrage().kind ?? ''" (change)="msetze('kind', $any($event.target).value)" aria-label="Material type">
                <option value="">Any type</option>
                @for (k of mArten(); track k) { <option [value]="k">{{ k }}</option> }
              </select>
            }
            <select [value]="mfrage().use ?? ''" (change)="msetze('use', $any($event.target).value)" aria-label="Used in recipes">
              <option value="">Used or not</option>
              <option value="used">Used in a recipe</option>
              <option value="unused">Not used yet</option>
            </select>
          </div>
          <nw-filterleiste [anzahl]="mTreffer().length" [einheit]="['material of ' + d.catalog.length, 'materials of ' + d.catalog.length]" [chips]="mChips()" beschriftung="Active material filters" (weg)="msetze($any($event), '')" (zuruecksetzen)="mZurueck()" />
          <div class="tabelle">
            <table class="katalog">
              <thead><tr><th>Material</th><th>Rarity</th><th>Type</th><th>Trades</th><th>Used in</th>@if (d.materials) { <th>Stock</th> }</tr></thead>
              <tbody>
                @for (m of mSeite(); track m.item) {
                  <tr>
                    <td><a [routerLink]="['/artikel', m.item]" [nwQuick]="m.item">{{ m.name }}</a></td>
                    <td>{{ m.rarity ?? '—' }}</td>
                    <td>{{ m.kind ?? '—' }}</td>
                    <td>@for (t of m.trades; track t; let last = $last) { <a [routerLink]="['/artikel', t]">{{ berufName(t) }}</a>{{ last ? '' : ', ' }} } @empty { — }</td>
                    <td>
                      @if (m.recipes.length) {
                        <button type="button" class="leise klein" (click)="zeigeRezepte(m.item)" [attr.aria-label]="'Show the recipes that use ' + m.name">{{ m.recipes.length }} recipe{{ m.recipes.length === 1 ? '' : 's' }}</button>
                        @for (id of m.recipes.slice(0, 3); track id) { <a class="klein" [routerLink]="['/artikel', id]" [nwQuick]="id">{{ rezeptName(id) }}</a> }
                        @if (m.recipes.length > 3) { <small>…</small> }
                      } @else { — }
                    </td>
                    @if (d.materials) { <td>{{ bestand(m.item) }}</td> }
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="hinweis">{{ d.catalog.length ? 'No material matches.' : 'No material here yet — a material is an article of type Material, or anything a recipe needs.' }}</td></tr>
                }
              </tbody>
            </table>
          </div>
          @if (mTreffer().length > mSeite().length) {
            <button type="button" class="leise" (click)="mGrenze.set(mGrenze() + 100)">Show 100 more</button>
          }
        </section>

        @if (d.materials; as m) {
          <section aria-labelledby="h-material">
            <h2 id="h-material">Material stock <small>GM only</small> <a class="hilfe" routerLink="/handbook" [fragment]="hilfe('page-crafting', 'Material stock')" aria-label="Help on material stock">?</a></h2>
            <p class="hinweis">What the party and its characters carry, free (not reserved), against what the recipes ask. Click a holder to open their inventory.</p>
            @if (m.rows.length) {
              <div class="tabelle">
                <table class="bestand">
                  <thead><tr><th>Material</th><th>Stock</th><th>Held by</th><th>Recipes</th><th>Most in one</th><th>All once</th></tr></thead>
                  <tbody>
                    @for (z of m.rows; track z.item) {
                      <tr [class.knapp]="z.short">
                        <td>
                          <a [routerLink]="['/artikel', z.item]" [nwQuick]="z.item">{{ z.name }}</a>
                          @if (m.groups.includes(z.item)) { <small> any fitting</small> }
                          <button type="button" class="leise klein" (click)="zeigeRezepte(z.item)" [attr.aria-label]="'Recipes with ' + z.name">recipes</button>
                        </td>
                        <td>{{ z.stock }}@if (z.short) { <small class="warn"> short</small> }</td>
                        <td>
                          @for (h of z.holders; track h.id; let last = $last) {
                            <a [routerLink]="['/artikel', h.inventory ?? h.id]" [title]="'Open the inventory of ' + h.name">{{ h.name }} {{ h.qty }}</a>{{ last ? '' : ', ' }}
                          } @empty { — }
                        </td>
                        <td>{{ z.recipes }}</td>
                        <td>{{ z.most }}</td>
                        <td>{{ z.total }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else {
              <p class="hinweis">No recipe names a material yet.</p>
            }
            @if (m.missing.length) {
              <h3>Missing to craft once</h3>
              <ul class="fehlt">
                @for (x of m.missing; track x.recipe.id) {
                  <li>
                    <a [routerLink]="['/artikel', x.recipe.id]">{{ x.recipe.name }}</a>:
                    @for (l of x.lacks; track l.item; let last = $last) { {{ l.name }} {{ l.have }}/{{ l.need }}{{ last ? '' : ', ' }} }
                  </li>
                }
              </ul>
            }
          </section>
        }
        }
      }
    </div>
  `,
  styles: `
    .wrap { max-width: 72rem; margin: 0 auto; padding: 1rem 16px 3rem; }
    .kopf { display: flex; flex-wrap: wrap; align-items: baseline; gap: .3rem 1rem; }
    h1 { margin: 0; }
    h2 { margin: 1.6rem 0 .5rem; border-bottom: 1px solid var(--line); }
    h2 small { font-size: .6em; color: var(--dim); font-weight: normal; }
    .sub, .hinweis, small { color: var(--dim); }
    .fehler { color: var(--warn); }
    .kacheln { display: grid; grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr)); gap: .8rem; }
    .kachel { display: flex; flex-direction: column; gap: .25rem; padding: .8rem; background: var(--surface); border: 1px solid var(--line); border-radius: 6px; color: var(--ink); text-decoration: none; min-width: 0; overflow-wrap: anywhere; }
    a.kachel:hover { background: var(--hover); }
    .konzept { margin: 1rem 0 0; }
    .konzept summary { cursor: pointer; list-style-position: outside; }
    .konzept summary h2 { display: inline; border: none; }
    .konzept summary small { font-size: .6em; color: var(--dim); font-weight: normal; }
    .konzept .weiter { display: flex; flex-wrap: wrap; gap: .2rem .9rem; font-size: .9em; }
    .konzept .einfuehrung { max-width: 46rem; font-size: 1.05em; line-height: 1.55; }
    .konzept .buch { display: flex; flex-wrap: wrap; gap: .5rem 1rem; align-items: center; }
    .konzept .knopf { padding: .3rem .8rem; border: 1px solid var(--accent); border-radius: 4px; background: var(--accent); color: var(--accent-ink); text-decoration: none; }
    .konzept .kapitel summary { cursor: pointer; color: var(--dim); font-size: .9em; }
    .marke { margin-right: .4rem; color: var(--dim); }
    .reiter { display: flex; gap: .2rem; margin: 1rem 0 0; border-bottom: 1px solid var(--line); }
    .reiter a { padding: .35rem .8rem; border: 1px solid transparent; border-bottom: none; border-radius: 6px 6px 0 0; color: var(--ink); text-decoration: none; }
    .reiter a.an { background: var(--surface); border-color: var(--line); font-weight: 600; margin-bottom: -1px; }
    a.hilfe { font-size: .6em; vertical-align: middle; margin-left: .3rem; padding: 0 .35rem; border: 1px solid var(--line); border-radius: 50%; text-decoration: none; color: var(--dim); }
    .kenner { flex-basis: 100%; font-size: .9em; display: flex; flex-wrap: wrap; gap: .2rem .4rem; align-items: center; }
    .chip { background: var(--chip); border-radius: 3px; padding: 0 .3rem; }
    .chip .weg { background: none; border: none; padding: 0 0 0 .2rem; color: var(--dim); cursor: pointer; }
    a.klein { font-size: .85em; margin-left: .3rem; }
    .kachel strong { color: var(--heading); font-family: var(--caps); font-size: 1.1em; }
    .kachel .text { font-size: .9em; }
    .kachel .zahl { margin-top: auto; font-size: .9em; color: var(--dim); }
    .kachel .werkstatt { font-size: .85em; color: var(--good); }
    .kachel.neu { justify-content: center; border-style: dashed; }
    .knoepfe { display: flex; gap: .4rem; flex-wrap: wrap; }
    button.leise { background: none; border: 1px solid var(--line); color: var(--link); }
    button.klein { font-size: .8em; padding: .05rem .4rem; }
    .auftraege { list-style: none; padding: 0; margin: .3rem 0; }
    .auftraege li { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 2fr) 8rem auto; gap: .2rem .8rem; align-items: center; padding: .35rem 0; border-bottom: 1px solid var(--line2); }
    .auftraege .name { font-weight: 600; overflow-wrap: anywhere; }
    .auftraege .wer { overflow-wrap: anywhere; }
    .balken { display: block; height: .55rem; background: var(--chip); border-radius: 3px; overflow: hidden; }
    .balken span { display: block; height: 100%; background: var(--accent); }
    .stand { font-size: .9em; white-space: nowrap; }
    .filter { display: flex; flex-wrap: wrap; gap: .4rem .6rem; align-items: center; margin: .4rem 0; }
    .filter input[type='search'] { flex: 1 1 12rem; min-width: 0; }
    .filter select { max-width: 13rem; min-width: 0; }
    .neu-rezept { display: flex; flex-direction: column; gap: .5rem; padding: .8rem; margin: .5rem 0; background: var(--surface); border: 1px solid var(--line); border-radius: 6px; }
    .neu-rezept fieldset { border: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: .3rem 1rem; }
    .neu-rezept legend { font-weight: 600; margin-bottom: .3rem; }
    .neu-rezept .zeile { display: flex; flex-wrap: wrap; gap: .3rem .6rem; align-items: center; }
    .neu-rezept .zeile > span { min-width: 5rem; }
    .neu-rezept .zeile input, .neu-rezept .zeile select { flex: 1 1 12rem; min-width: 0; }
    ul { list-style: none; padding: 0; margin: .3rem 0; }
    .rezepte li { display: flex; flex-wrap: wrap; gap: .2rem 1rem; align-items: baseline; padding: .35rem 0; border-bottom: 1px solid var(--line2); }
    .rezepte .name { flex: 1 1 12rem; min-width: 0; overflow-wrap: anywhere; font-weight: 600; }
    .rezepte .ertrag, .rezepte .material { min-width: 0; overflow-wrap: anywhere; }
    .rezepte .material { flex-basis: 100%; font-size: .9em; color: var(--dim); }
    .rezepte .probe, .rezepte .beruf, .rezepte .quelle { font-size: .9em; }
    .rezepte .quelle { color: var(--dim); font-style: italic; }
    .rezepte li > button { margin-left: auto; }
    .tabelle { overflow-x: auto; }
    table { border-collapse: collapse; width: 100%; background: var(--surface); }
    th, td { text-align: left; padding: .3rem .5rem; border-bottom: 1px solid var(--line2); vertical-align: top; }
    tr.knapp td:first-child { border-left: 3px solid var(--warn); }
    .warn { color: var(--warn); }
    .fehlt li { padding: .15rem 0; overflow-wrap: anywhere; }
    @media (max-width: 640px) {
      .auftraege li { grid-template-columns: minmax(0, 1fr) auto; }
      .auftraege .wer { grid-column: 1 / -1; }
      .bestand th:nth-child(5), .bestand td:nth-child(5), .bestand th:nth-child(6), .bestand td:nth-child(6) { display: none; }
      .katalog th:nth-child(3), .katalog td:nth-child(3) { display: none; }
    }
  `,
})
export class HandwerkSeite {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  /** Welcher Reiter: die Übersicht oder alle Materialien (`?tab=materials`). */
  protected readonly reiter = toSignal(this.route.queryParamMap.pipe(map((q) => (q.get('tab') === 'materials' ? 'materials' : 'overview'))), {
    initialValue: 'overview' as const,
  });
  protected readonly mfrage = signal<MaterialQuery>({});
  /** Wie viele Zeilen die Materialtabelle zeigt — ein Regelwerk bringt Hunderte. */
  protected readonly mGrenze = signal(100);

  protected readonly d = signal<HandwerkDashboard | null>(null);
  protected readonly fehler = signal('');
  protected readonly laeuft = signal(false);
  protected readonly frage = signal<RecipeQuery>({});
  protected readonly neuerBeruf = signal<string | null>(null);
  protected readonly neu = signal<{ aus: 'item' | 'template' | 'empty'; item: string; template: string; trade: string; name: string } | null>(null);

  private readonly params = toSignal(this.route.queryParams, { initialValue: {} as Record<string, unknown> });

  constructor() {
    void this.laden();
    /* **Der Filter aus der Adresse** (REQ-404): ein geteilter Link oder ein
       Absprung („N without a trade“). Was diese Seite selbst schrieb, gilt
       nicht als neue Wahl — beim Tippen läuft die Adresse hinterher. */
    effect(() => {
      const p = this.params();
      untracked(() => {
        const r = plainQueryParams(plainQueryFrom(p, REZEPT_FORM), REZEPT_FORM);
        const m = plainQueryParams(plainQueryFrom(p, MATERIAL_FORM), MATERIAL_FORM);
        /* Eine Wahl von aussen leert das Gedächtnis; die eigenen bleiben, bis eine kommt. */
        if (!this.geschrieben.has(JSON.stringify(r)) && JSON.stringify(r) !== JSON.stringify(plainQueryParams(this.frage(), REZEPT_FORM))) {
          this.geschrieben.clear();
          this.frage.set(plainQueryFrom(p, REZEPT_FORM));
        }
        if (!this.geschrieben.has(JSON.stringify(m)) && JSON.stringify(m) !== JSON.stringify(plainQueryParams(this.mfrage(), MATERIAL_FORM))) {
          this.geschrieben.clear();
          this.mfrage.set(plainQueryFrom(p, MATERIAL_FORM) as MaterialQuery);
        }
      });
    });
  }

  protected async laden(): Promise<void> {
    try {
      this.d.set(await this.api.craftingOverview());
      this.fehler.set('');
    } catch (e) {
      this.fehler.set(e instanceof ApiError ? `${e.message} — reload the page or choose a campaign in the header.` : 'Could not load crafting — reload the page.');
    }
  }

  protected readonly laufend = computed(() => (this.d()?.orders ?? []).filter((o) => o.outcome === 'open'));
  protected readonly fertig = computed(() => (this.d()?.orders ?? []).filter((o) => o.outcome !== 'open'));
  protected readonly ohneBeruf = computed(() => (this.d()?.recipes ?? []).filter((r) => !r.tradeId));

  /** Werkstätten eines Berufs; die keinem Beruf zugeordnet sind, stehen darunter für sich. */
  protected werkstaetten(trade: string) {
    return (this.d()?.workshops ?? []).filter((w) => w.trades.includes(trade));
  }
  protected readonly fremdeWerkstaetten = computed(() => (this.d()?.workshops ?? []).filter((w) => !w.trades.length));

  protected readonly materialien = computed(() => {
    const m = new Map<string, string>();
    for (const r of this.d()?.recipes ?? []) for (const n of r.needs) m.set(n.item, n.name);
    return [...m].map(([item, name]) => ({ item, name })).sort((a, b) => a.name.localeCompare(b.name));
  });
  protected readonly seltenheiten = computed(() => [...new Set((this.d()?.recipes ?? []).map((r) => r.yields?.rarity ?? '').filter(Boolean))].sort());
  protected readonly quellen = computed(() => [...new Set((this.d()?.recipes ?? []).map((r) => r.source).filter(Boolean))].sort());

  protected readonly treffer = computed(() => {
    const q = this.frage();
    const ohne = q.trade === '-';
    const frage: RecipeQuery = { ...q, ...(ohne ? { trade: '' } : {}) };
    return (this.d()?.recipes ?? []).filter((r) => (!ohne || !r.tradeId) && recipeMatches(r, frage));
  });

  /** Der Anker eines Hilfeabschnitts (Handwerk 2): dieselbe Rechnung wie im Handbuch. */
  protected hilfe(praefix: string, ueberschrift: string): string {
    return ueberschriftAnker(praefix, ueberschrift) ?? praefix;
  }

  private readonly berufe = computed(() => new Map((this.d()?.trades ?? []).map((t) => [t.id, t.name])));
  private readonly rezepte = computed(() => new Map((this.d()?.recipes ?? []).map((r) => [r.id, r.name])));
  private readonly figuren = computed(() => new Map([...(this.d()?.table ?? []), ...(this.d()?.actors ?? [])].map((f) => [f.id, f.name])));
  private readonly vorrat = computed(() => new Map((this.d()?.materials?.rows ?? []).map((z) => [z.item, z.stock])));
  /** Steht das Ergebnis neben dem Rezept? Nur, wenn es anders heisst (Handwerk 3). */
  protected anders(rezept: string, ergebnis: string): boolean {
    return yieldDiffers(rezept, ergebnis);
  }
  protected berufName(id: string): string {
    return this.berufe().get(id) ?? id;
  }
  protected rezeptName(id: string): string {
    return this.rezepte().get(id) ?? id;
  }
  protected figurName(id: string): string {
    return this.figuren().get(id) ?? id;
  }
  protected bestand(item: string): number {
    return this.vorrat().get(item) ?? 0;
  }
  protected ungelernt(r: Rezept, tisch: { id: string; name: string }[]) {
    return tisch.filter((f) => !(r.knownBy ?? []).includes(f.id));
  }

  protected readonly mSeltenheiten = computed(() => [...new Set((this.d()?.catalog ?? []).map((m) => m.rarity ?? '').filter(Boolean))].sort());
  protected readonly mArten = computed(() => [...new Set((this.d()?.catalog ?? []).map((m) => m.kind ?? '').filter(Boolean))].sort());
  protected readonly mTreffer = computed(() => (this.d()?.catalog ?? []).filter((m) => materialMatches(m, this.mfrage())));
  protected readonly mSeite = computed(() => this.mTreffer().slice(0, this.mGrenze()));
  protected msetze(k: keyof MaterialQuery, v: string): void {
    this.mfrage.update((q) => ({ ...q, [k]: v }) as MaterialQuery);
    this.mGrenze.set(100);
    this.adresse(plainQueryParams(this.mfrage(), MATERIAL_FORM));
  }

  /** Aus der Materialübersicht in die Rezeptsuche, nach diesem Material gefiltert. */
  protected zeigeRezepte(item: string): void {
    this.frage.set({ material: item });
    void this.router.navigate(['/crafting'], { queryParams: { tab: null, ...plainQueryParams(this.frage(), REZEPT_FORM) }, queryParamsHandling: 'merge' });
  }

  /** Die Leitung bringt ein Rezept bei oder nimmt es zurück (Handwerk 2); danach steht die Übersicht neu da. */
  protected async beibringen(r: Rezept, actor: string, learned: boolean): Promise<void> {
    if (!actor || this.laeuft()) return;
    this.laeuft.set(true);
    try {
      await this.api.teachRecipe(r.id, actor, learned);
      await this.laden();
    } catch (e) {
      this.fehler.set(e instanceof ApiError ? `Could not ${learned ? 'teach' : 'take back'} the recipe: ${e.message}` : 'Could not change who knows the recipe — try again.');
    } finally {
      this.laeuft.set(false);
    }
  }

  protected setze(k: keyof RecipeQuery, v: string): void {
    this.frage.update((q) => ({ ...q, [k]: v }));
    this.adresse(plainQueryParams(this.frage(), REZEPT_FORM));
  }
  protected rZurueck(): void {
    this.frage.set({});
    this.adresse(plainQueryParams({}, REZEPT_FORM));
  }
  protected mZurueck(): void {
    this.mfrage.set({});
    this.mGrenze.set(100);
    this.adresse(plainQueryParams({}, MATERIAL_FORM));
  }
  /** Ohne Verlaufsschritt (REQ-404): teilbar, zurück vom Rezept bleibt er. */
  private adresse(p: Record<string, string | string[] | null>): void {
    /* Gemerkt je Reiter in der Form, die der Leser vergleicht. */
    this.geschrieben.add(JSON.stringify(p));
    void this.router.navigate([], { queryParams: p, queryParamsHandling: 'merge', replaceUrl: true });
  }
  private readonly geschrieben = new Set<string>();
  protected readonly rChips = computed<FilterChip[]>(() => {
    const d = this.d();
    return plainQueryChips(this.frage(), REZEPT_FORM, (k, v) => {
      if (k === 'trade') return `Trade: ${v === '-' ? 'none' : (d?.trades.find((t) => t.id === v)?.name ?? v)}`;
      if (k === 'material') return `Material: ${this.materialien().find((m) => m.item === v)?.name ?? v}`;
      return `${k[0]!.toUpperCase()}${k.slice(1)}: ${v}`;
    });
  });
  protected readonly mChips = computed<FilterChip[]>(() => {
    const d = this.d();
    return plainQueryChips(this.mfrage(), MATERIAL_FORM, (k, v) => {
      if (k === 'trade') return `Trade: ${d?.trades.find((t) => t.id === v)?.name ?? v}`;
      if (k === 'use') return v === 'used' ? 'Used in a recipe' : 'Not used yet';
      if (k === 'kind') return `Type: ${v}`;
      return `${k[0]!.toUpperCase()}${k.slice(1)}: ${v}`;
    });
  });

  protected roemisch(n: number): string {
    return ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n] ?? String(n);
  }

  /** „INT DC 14 · 4 checks" — wie in der Handwerksübersicht. */
  protected probe(r: Rezept): string {
    const teile: string[] = [];
    const check = [r.ability ? r.ability.toUpperCase() : '', r.dc !== null ? `DC ${r.dc}` : ''].filter(Boolean).join(' ');
    if (check) teile.push(check);
    const dauer = [r.checks ? `${r.checks} check${r.checks === 1 ? '' : 's'}` : r.days ? `${r.days} day${r.days === 1 ? '' : 's'}` : '', r.time].filter(Boolean).join(', ');
    if (dauer) teile.push(dauer);
    return teile.join(' · ');
  }

  /** „New recipe": aus der Suche vorbelegt — mit Vorlage, sonst mit dem gewählten Beruf. */
  protected oeffneNeu(vorlage: Rezept | null): void {
    const d = this.d();
    const q = this.frage();
    const beruf = vorlage?.trade ?? d?.trades.find((t) => t.id === q.trade)?.name ?? '';
    this.neu.set({ aus: vorlage ? 'template' : 'item', item: '', template: vorlage?.id ?? '', trade: beruf, name: '' });
  }

  protected neuAendern(p: Partial<NonNullable<ReturnType<typeof this.neu>>>): void {
    this.neu.update((n) => (n ? { ...n, ...p } : n));
  }

  /**
   * Legt das Rezept an (in der Schreibebene, wie „New article") und öffnet
   * es im Bearbeiten. Aus einem Gegenstand: `yields` auf ihn. Aus einer
   * Vorlage: ihre Karte `Recipe` und ihre `needs`/`yields` — eine Kopie,
   * keine Fassung: das neue Rezept steht für sich.
   */
  protected async rezeptAnlegen(): Promise<void> {
    const n = this.neu();
    if (!n || this.laeuft()) return;
    this.laeuft.set(true);
    try {
      const felder: Record<string, unknown> = {};
      const kanten: { type: string; to: string; props?: Record<string, unknown> }[] = [];
      let name = n.name.trim();
      if (n.aus === 'item' && n.item) {
        kanten.push({ type: 'yields', to: n.item });
        if (!name) name = `${entityName(await this.api.entity(n.item))} recipe`;
      }
      if (n.aus === 'template' && n.template) {
        const v = await this.api.entity(n.template);
        for (const [k, w] of Object.entries(v.components?.['Recipe'] ?? {})) felder[`Recipe.${k}`] = w;
        for (const r of v.relations ?? []) if (r.type === 'needs' || r.type === 'yields') kanten.push({ type: r.type, to: r.to, ...(r.props ? { props: { ...r.props } } : {}) });
        if (!name) name = `${entityName(v)} (copy)`;
      }
      if (n.trade) felder['Recipe.trade'] = n.trade;
      const e = await this.api.createEntity('Recipe', name || 'New recipe', felder, kanten);
      await this.router.navigate(['/artikel', e.id], { queryParams: { edit: 1 } });
    } catch (e) {
      this.fehler.set(e instanceof ApiError ? `Could not create the recipe: ${e.message}` : 'Could not create the recipe — try again.');
    } finally {
      this.laeuft.set(false);
    }
  }

  /** Ein neuer Beruf ist ein Artikel `Trade` — danach steht er als Kachel da. */
  protected async berufAnlegen(): Promise<void> {
    const name = this.neuerBeruf()?.trim();
    if (!name || this.laeuft()) return;
    this.laeuft.set(true);
    try {
      const e = await this.api.createEntity('Trade', name);
      await this.router.navigate(['/artikel', e.id], { queryParams: { edit: 1 } });
    } catch (e) {
      this.fehler.set(e instanceof ApiError ? `Could not create the trade: ${e.message}` : 'Could not create the trade — try again.');
    } finally {
      this.laeuft.set(false);
    }
  }
}
