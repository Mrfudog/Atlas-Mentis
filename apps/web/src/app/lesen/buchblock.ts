import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { bookElementOf, entityName } from '@nw/model';
import type { Entity, VarScopes } from '@nw/model';
import { Text } from '../artikel/text';
import { Statblock } from '../artikel/statblock';
import { Zauber } from '../artikel/zauber';
import { Gegenstand } from '../artikel/gegenstand';
import { KurzLink } from '../kern/kurzansicht';
import type { Block } from '../kern/buchtext';

/**
 * **Ein Block Buchtext, wie das Regelbuch ihn setzt** (REQ-419): Fliesstext
 * im Fluss, Vorlesetext im Goldkasten, ein Kasten (`inset`) mit seinem
 * Kopf, ein Zitat mit seiner Herkunft, was nur die Leitung liest zwischen
 * zwei Linien. Dieselben Bausteine in der Leseansicht und im Element
 * `parts` der Artikelseite — ein eingelesenes Buch und ein eigener Artikel
 * sehen gleich aus.
 *
 * Wie breit er steht, sagt der Block (`breit`): eine breite Tabelle geht
 * über beide Buchspalten.
 */
@Component({
  selector: 'nw-buchblock',
  imports: [Text],
  host: { '[class]': "'buchblock ' + block().art", '[class.breit]': '!!block().breit', '[class.initiale]': 'initiale()' },
  template: `
    @switch (block().art) {
      @case ('rand') {
        <aside class="kasten">
          @if (block().titel) {
            <p class="kasten-kopf"><nw-text inline [text]="block().titel!" [scopes]="scopes()" /></p>
          }
          <nw-text [text]="block().text" [scopes]="scopes()" />
        </aside>
      }
      @case ('zitat') {
        <blockquote class="zitat">
          <nw-text [text]="block().text" [scopes]="scopes()" />
          @if (block().von) {
            <footer>— <nw-text inline [text]="block().von!" [scopes]="scopes()" /></footer>
          }
        </blockquote>
      }
      @case ('text') {
        <nw-text [text]="block().text" [scopes]="scopes()" />
      }
      @default {
        <div class="kasten-art">
          <span class="leg">{{ block().label }}</span>
          <nw-text [text]="block().text" [scopes]="scopes()" />
        </div>
      }
    }
  `,
  styleUrl: './buchblock.scss',
})
export class BuchBlock {
  readonly block = input.required<Block>();
  readonly scopes = input<VarScopes>({});
  /** Der erste Absatz nach einem Kapitelkopf bekommt die Initiale (`dropCapFits`). */
  readonly initiale = input(false);
}

/**
 * **Ein eingebetteter Artikel im Buch** (REQ-419, `Embed`, T-108): ein
 * Statblock steht als Statblock da, ein Zauber als Zauber, ein Gegenstand
 * als Gegenstand — mit denselben Elementen wie auf seiner Seite, im Rahmen
 * eines Buchkastens. Was keines davon ist, bleibt ein Verweis mit
 * Kurzansicht.
 */
@Component({
  selector: 'nw-buch-einbettung',
  imports: [RouterLink, KurzLink, Statblock, Zauber, Gegenstand],
  host: { '[class]': "'einbettung ' + (element() ?? 'verweis')" },
  template: `
    @if (element(); as el) {
      <section class="buchkasten" [attr.aria-label]="name()">
        <h4 class="kasten-name">
          <a [routerLink]="['/artikel', ziel().id]" [nwQuick]="ziel().id">{{ name() }}</a>
        </h4>
        @switch (el) {
          @case ('statblock') {
            <nw-statblock [artikel]="ziel()" />
          }
          @case ('spell') {
            <nw-zauber [artikel]="ziel()" [scopes]="scopes()" />
          }
          @case ('item') {
            <nw-gegenstand [artikel]="ziel()" />
          }
        }
      </section>
    } @else {
      <div class="verweis">
        <span class="leg">{{ art() }}</span>
        <a [routerLink]="['/artikel', ziel().id]" [nwQuick]="ziel().id">{{ name() }}</a>
      </div>
    }
  `,
  styleUrl: './buchblock.scss',
})
export class BuchEinbettung {
  readonly ziel = input.required<Entity>();
  /** Die Beschriftung der Art, wo es ein Verweis bleibt. */
  readonly art = input('');
  readonly scopes = input<VarScopes>({});
  protected readonly element = computed(() => bookElementOf(this.ziel()));
  protected readonly name = computed(() => entityName(this.ziel()));
}
