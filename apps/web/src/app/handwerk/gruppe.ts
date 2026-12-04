import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { HandwerkDashboard, RessourcenMix } from '../kern/api';
import { KurzLink } from '../kern/kurzansicht';

/** Eine Materialart als Wort der Oberfläche: „essence" → „Essence", „items" → „Items". */
export function artName(name: string): string {
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : name;
}

/** Die Verteilung in einem Satz: „Parchment 40 %, Ink 30 %, Essence 20 % (arcane 10 %, divine 10 %)". */
export function mixSatz(m: RessourcenMix | undefined): string {
  if (!m?.categories.length) return '';
  return m.categories
    .map((c) => `${artName(c.name)} ${c.share} %${c.subs.length ? ` (${c.subs.map((s) => `${s.name} ${s.share} %`).join(', ')})` : ''}`)
    .join(', ');
}

/**
 * **Die Gruppe im Handwerk** (REQ-437, F-047): oben auf Play › Crafting
 * je Figur ihre Berufe, ihre gelernten Rezepte und woraus diese bestehen —
 * ein Balken je Figur, darunter die Anteile je Materialart und Unterart.
 * Zuerst die Summe über alle gezeigten Figuren (jedes Rezept einmal).
 * Gerechnet und gesiebt am Server; was nicht ankommt, steht nicht da.
 */
@Component({
  selector: 'nw-handwerk-gruppe',
  imports: [RouterLink, KurzLink],
  template: `
    @if (p(); as p) {
      <section aria-labelledby="h-gruppe" class="gruppe">
        <h2 id="h-gruppe">Party crafting <a class="hilfe" routerLink="/handbook" [fragment]="hilfeAnker()" aria-label="Help on party crafting">?</a></h2>
        @if (!p.characters.length) {
          <p class="hinweis">No character here yet. Characters in the campaign’s party show their trades and learned recipes here.</p>
        } @else {
          @if (p.total.total) {
            <div class="summe">
              <strong>All shown characters</strong> · {{ p.total.recipes }} learned recipe{{ p.total.recipes === 1 ? '' : 's' }}
              <span class="balken" role="img" [attr.aria-label]="'Resources of all learned recipes: ' + satz(p.total)">
                @for (c of p.total.categories; track c.name) {
                  <span [style.width.%]="c.share" [class]="'f' + farbe(c.name)" [title]="art(c.name) + ' ' + c.share + ' %'"></span>
                }
              </span>
              <ul class="anteile">
                @for (c of p.total.categories; track c.name) {
                  <li><i [class]="'f' + farbe(c.name)"></i>{{ art(c.name) }} <b>{{ c.share }} %</b>@if (c.subs.length) { <small>({{ subs(c) }})</small> }</li>
                }
              </ul>
            </div>
          }
          <div class="figuren">
            @for (f of p.characters; track f.id) {
              <article class="figur" [attr.aria-label]="'Crafting of ' + f.name">
                <header>
                  <a [routerLink]="['/artikel', f.id]" [nwQuick]="f.id" class="name">{{ f.name }}</a>
                  @if (f.own) { <small>your character</small> }
                </header>
                <p class="berufe">
                  @for (t of f.trades; track t.id) { <a class="chip" [routerLink]="['/artikel', t.id]" [nwQuick]="t.id">{{ t.name }}</a> }
                  @empty { <small>No trade yet — a trade comes with proficiency in its tool or with a learned recipe.</small> }
                </p>
                @if (f.recipes; as rs) {
                  @if (f.mix?.total) {
                    <span class="balken" role="img" [attr.aria-label]="'Resources of ' + f.name + '’s recipes: ' + satz(f.mix)">
                      @for (c of f.mix!.categories; track c.name) {
                        <span [style.width.%]="c.share" [class]="'f' + farbe(c.name)" [title]="art(c.name) + ' ' + c.share + ' %'"></span>
                      }
                    </span>
                    <ul class="anteile">
                      @for (c of f.mix!.categories; track c.name) {
                        <li><i [class]="'f' + farbe(c.name)"></i>{{ art(c.name) }} <b>{{ c.share }} %</b>@if (c.subs.length) { <small>({{ subs(c) }})</small> }</li>
                      }
                    </ul>
                  }
                  <details>
                    <summary>{{ rs.length }} learned recipe{{ rs.length === 1 ? '' : 's' }}</summary>
                    <p class="rezepte">
                      @for (r of rs; track r.id) { <a [routerLink]="['/artikel', r.id]" [nwQuick]="r.id">{{ r.name }}</a> }
                      @empty { <small>None yet. The GM teaches recipes with Teach in the recipe list below.</small> }
                    </p>
                  </details>
                } @else {
                  <p><small>Which recipes {{ f.name }} knows is shown to their player and the GM.</small></p>
                }
              </article>
            }
          </div>
        }
      </section>
    }
  `,
  styles: `
    .gruppe h2 { margin: 1.6rem 0 .5rem; border-bottom: 1px solid var(--line); }
    a.hilfe { font-size: .6em; vertical-align: middle; margin-left: .3rem; padding: 0 .35rem; border: 1px solid var(--line); border-radius: 50%; text-decoration: none; color: var(--dim); }
    .hinweis, small { color: var(--dim); }
    .summe { padding: .6rem .8rem; margin-bottom: .8rem; background: var(--surface); border: 1px solid var(--line); border-radius: 6px; }
    .figuren { display: grid; grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr)); gap: .8rem; }
    .figur { display: flex; flex-direction: column; gap: .35rem; padding: .7rem .8rem; background: var(--surface); border: 1px solid var(--line); border-radius: 6px; min-width: 0; overflow-wrap: anywhere; }
    .figur header { display: flex; gap: .5rem; align-items: baseline; flex-wrap: wrap; }
    .figur .name { font-family: var(--caps); font-size: 1.1em; color: var(--heading); font-weight: 600; }
    .berufe, .rezepte { display: flex; flex-wrap: wrap; gap: .2rem .5rem; margin: 0; }
    .chip { background: var(--chip); border-radius: 3px; padding: 0 .35rem; text-decoration: none; color: var(--ink); }
    .balken { display: flex; height: .7rem; margin: .4rem 0 .2rem; background: var(--chip); border-radius: 3px; overflow: hidden; }
    .balken span { display: block; height: 100%; }
    .anteile { list-style: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: .1rem .9rem; font-size: .9em; }
    .anteile i { display: inline-block; width: .7rem; height: .7rem; border-radius: 2px; margin-right: .3rem; vertical-align: -.05rem; }
    details summary { cursor: pointer; color: var(--dim); font-size: .9em; }
    /* Sechs Flächen aus den Tokens der Seite — keine Farbcodes am Element. */
    .f0 { background: var(--accent); }
    .f1 { background: var(--good); }
    .f2 { background: var(--link); }
    .f3 { background: var(--warn); }
    .f4 { background: var(--heading); }
    .f5 { background: var(--dim); }
  `,
})
export class HandwerkGruppe {
  readonly p = input<HandwerkDashboard['party']>();
  readonly hilfeAnker = input<string>('');

  /** Dieselbe Farbe für dieselbe Art in jedem Balken: nach ihrem Platz in der Summe. */
  private readonly reihe = computed(() => (this.p()?.total.categories ?? []).map((c) => c.name));
  protected farbe(name: string): number {
    const i = this.reihe().indexOf(name);
    return (i < 0 ? this.reihe().length : i) % 6;
  }
  protected readonly art = artName;
  protected readonly satz = mixSatz;
  protected subs(c: RessourcenMix['categories'][number]): string {
    return c.subs.map((s) => `${s.name} ${s.share} %`).join(', ');
  }
}
