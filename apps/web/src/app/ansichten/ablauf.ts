import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { edgeGroup, entityName, entriesOf, primaryInterface, stateOf } from '@nw/model';
import type { CollectionGroup, Entity, LayoutElement } from '@nw/model';
import { Api, ApiError } from '../kern/api';
import { Bestand } from '../kern/bestand';
import { Session } from '../kern/session';
import { Text } from '../artikel/text';

/** Ein Schritt des Ablaufs, wie die Seite ihn hält. */
export interface Schritt {
  entity: Entity;
  group: string;
  optional: boolean;
}

/** Die Schritte in der Reihenfolge, in der sie dastehen — Gruppen an der Stelle ihres ersten Treffers. */
export function schritteAus(gruppen: readonly CollectionGroup[]): Schritt[] {
  return gruppen.flatMap((g) => g.hits.map((h) => ({ entity: h.entity, group: edgeGroup(h.props), optional: h.props['optional'] === true })));
}

/**
 * **Einen Schritt verschieben** (REQ-402): vor `ziel` (oder ans Ende,
 * `null`), und er nimmt die Gruppe des Ziels an — wer eine Szene zu den
 * Fraktionsszenen zieht, legt sie in deren Gruppe. Gibt eine neue Liste.
 */
export function verschiebe(liste: readonly Schritt[], id: string, ziel: string | null, gruppe?: string): Schritt[] {
  const s = liste.find((x) => x.entity.id === id);
  if (!s || id === ziel) return [...liste];
  const ohne = liste.filter((x) => x.entity.id !== id);
  const i = ziel === null ? ohne.length : ohne.findIndex((x) => x.entity.id === ziel);
  const an = i < 0 ? ohne.length : i;
  const neueGruppe = gruppe ?? (ziel === null ? '' : (ohne[an]?.group ?? ''));
  ohne.splice(an, 0, { ...s, group: neueGruppe });
  return ohne;
}

/**
 * **Einen Schritt hoch oder runter** (REQ-402, für Tastatur und Telefon):
 * innerhalb der Gruppe tauschen; an ihrer Grenze tritt er in die Gruppe
 * des Nachbarn über, statt ihn zu überspringen.
 */
export function schiebe(liste: readonly Schritt[], id: string, richtung: -1 | 1): Schritt[] {
  const i = liste.findIndex((x) => x.entity.id === id);
  const j = i + richtung;
  if (i < 0 || j < 0 || j >= liste.length) return [...liste];
  const neu = [...liste];
  const ich = neu[i]!;
  const nachbar = neu[j]!;
  if (nachbar.group === ich.group) {
    neu[i] = nachbar;
    neu[j] = ich;
  } else {
    neu[i] = { ...ich, group: nachbar.group };
  }
  return neu;
}

/** Wie die Liste dasteht: je Gruppe zusammen, an der Stelle ihres ersten Schritts (wie `edgeGroups`). */
export function gruppiert(liste: readonly Schritt[]): { key: string; label: string; optional: boolean; schritte: Schritt[] }[] {
  const raus: { key: string; label: string; optional: boolean; schritte: Schritt[] }[] = [];
  const benannt = new Map<string, (typeof raus)[number]>();
  let lose: (typeof raus)[number] | null = null;
  for (const s of liste) {
    if (s.group) {
      let g = benannt.get(s.group);
      if (!g) {
        g = { key: `g:${s.group}`, label: s.group, optional: false, schritte: [] };
        benannt.set(s.group, g);
        raus.push(g);
      }
      g.schritte.push(s);
      lose = null;
    } else {
      if (!lose) {
        lose = { key: `o:${raus.length}`, label: '', optional: false, schritte: [] };
        raus.push(lose);
      }
      lose.schritte.push(s);
    }
  }
  for (const g of raus) g.optional = !!g.label && g.schritte.every((s) => s.optional);
  return raus;
}

/**
 * **Der Ablauf einer Sitzung** (REQ-402, `collection` mit `show: 'flow'`).
 *
 * Die Szenen und Begegnungen in der Reihenfolge an ihrer `partOf`-Kante,
 * in Gruppen („Faction scenes", optional), jede mit ihren Notizen — die
 * Übersicht, die die Leitung am Abend braucht. Wer Sitzung und Szenen
 * schreibt, zieht sie um (Griff ⋮⋮, am Telefon und mit der Tastatur ▲▼),
 * tippt eine Gruppe und hakt „optional". Geschrieben wird die ganze
 * Reihenfolge in einer Anfrage (`PUT /api/entities/:id/flow`); bis der
 * Server antwortet, steht der neue Stand schon da.
 */
@Component({
  selector: 'nw-ablauf',
  imports: [NgTemplateOutlet, RouterLink, Text],
  template: `
    <div class="ablauf" [class.zieht]="!!gezogen()">
      @for (g of anzeige(); track g.key) {
        @if (g.label) {
          <details class="gruppe" open [attr.data-gruppe]="g.label">
            <summary
              (dragover)="ueber($event)"
              (drop)="fallen($event, g.schritte[0]?.entity?.id ?? null, g.label)"
            >
              <span class="gname">{{ g.label }}</span>
              <span class="zahl">{{ g.schritte.length }}</span>
              @if (g.optional) {
                <span class="marke">optional</span>
              }
            </summary>
            <ol class="schritte">
              @for (s of g.schritte; track s.entity.id) {
                <ng-container *ngTemplateOutlet="zeile; context: { $implicit: s }" />
              }
            </ol>
          </details>
        } @else {
          <ol class="schritte">
            @for (s of g.schritte; track s.entity.id) {
              <ng-container *ngTemplateOutlet="zeile; context: { $implicit: s }" />
            }
          </ol>
        }
      }
      @if (darf()) {
        <p class="ende" (dragover)="ueber($event)" (drop)="fallen($event, null, '')">
          Drag a scene here to put it last. Type a group name to group scenes; tick “optional” for scenes that may be skipped.
        </p>
      }
      @if (speichert()) {
        <p class="stand" role="status">Saving the order…</p>
      } @else if (fehler(); as f) {
        <p class="fehler" role="alert">{{ f }}</p>
      }
      <datalist [id]="'gruppen-' + element().id">
        @for (n of gruppenNamen(); track n) {
          <option [value]="n"></option>
        }
      </datalist>
    </div>

    <ng-template #zeile let-s>
      <li
        class="schritt"
        [attr.data-id]="s.entity.id"
        [class.optional]="s.optional"
        [class.gezogen]="gezogen() === s.entity.id"
        [attr.draggable]="darf() ? 'true' : null"
        (dragstart)="ziehen($event, s.entity.id)"
        (dragend)="gezogen.set(null)"
        (dragover)="ueber($event)"
        (drop)="fallen($event, s.entity.id)"
      >
        <div class="kopf">
          @if (darf()) {
            <span class="griff" aria-hidden="true" title="Drag to change the order">⋮⋮</span>
          }
          <span class="nr">{{ nummer(s.entity.id) }}</span>
          <a class="name" [routerLink]="['/artikel', s.entity.id]">{{ name(s.entity) }}</a>
          <span class="art">{{ art(s.entity) }}</span>
          @if (s.optional) {
            <span class="marke">optional</span>
          }
          @if (stand(s.entity); as st) {
            <span class="stand-marke" [class]="'st-' + st">{{ st }}</span>
          }
          @if (darf()) {
            <span class="aktionen">
              <button type="button" class="klein" (click)="hoch(s.entity.id, -1)" [attr.aria-label]="'Move ' + name(s.entity) + ' up'" title="Move up">▲</button>
              <button type="button" class="klein" (click)="hoch(s.entity.id, 1)" [attr.aria-label]="'Move ' + name(s.entity) + ' down'" title="Move down">▼</button>
              <input
                class="gruppenfeld"
                type="text"
                [attr.list]="'gruppen-' + element().id"
                [value]="s.group"
                placeholder="Group"
                maxlength="80"
                [attr.aria-label]="'Group of ' + name(s.entity)"
                (change)="gruppeSetzen(s.entity.id, $any($event.target).value)"
              />
              <label class="opt"><input type="checkbox" [checked]="s.optional" (change)="optionalSetzen(s.entity.id, $any($event.target).checked)" /> optional</label>
            </span>
          }
        </div>
        @if (notizen(s.entity); as ns) {
          @if (ns.length) {
            <div class="notizen">
              @for (n of ns; track $index) {
                <nw-text [text]="n" />
              }
            </div>
          } @else if (kurz(s.entity); as k) {
            <p class="kurz">{{ k }}</p>
          }
        }
      </li>
    </ng-template>
  `,
  styles: `
    .ablauf {
      display: grid;
      gap: 0.4rem;
    }
    .schritte {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 0.4rem;
    }
    .gruppe {
      border: 1px dashed var(--line);
      border-radius: 6px;
      padding: 0.3rem 0.5rem 0.5rem;
    }
    .gruppe > summary {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 36px;
      cursor: pointer;
      font-family: var(--caps);
      color: var(--heading);
    }
    .schritt {
      border: 1px solid var(--line);
      border-radius: 6px;
      background: var(--surface);
      padding: 0.4rem 0.6rem;
    }
    .schritt.optional {
      border-style: dashed;
    }
    .schritt.gezogen {
      opacity: 0.5;
    }
    .kopf {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.3rem 0.6rem;
    }
    .griff {
      cursor: grab;
      color: var(--dim);
      user-select: none;
    }
    .nr {
      min-width: 1.5em;
      color: var(--dim);
      font-variant-numeric: tabular-nums;
    }
    .name {
      font-weight: 600;
    }
    .art,
    .zahl,
    .kurz {
      color: var(--dim);
      font-size: 0.85rem;
    }
    .marke,
    .stand-marke {
      font-size: 0.75rem;
      border-radius: 999px;
      padding: 0 0.5rem;
      background: var(--chip);
    }
    .aktionen {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.3rem;
      margin-left: auto;
    }
    .aktionen button {
      min-width: 32px;
      min-height: 32px;
    }
    .gruppenfeld {
      width: 9rem;
      min-height: 32px;
    }
    .opt {
      font-size: 0.85rem;
      white-space: nowrap;
    }
    .notizen {
      margin: 0.3rem 0 0 2rem;
      border-left: 3px solid var(--gold);
      padding-left: 0.6rem;
      font-size: 0.95rem;
    }
    .kurz {
      margin: 0.2rem 0 0 2rem;
    }
    .ende {
      margin: 0;
      padding: 0.4rem;
      border: 1px dashed transparent;
      color: var(--dim);
      font-size: 0.85rem;
    }
    .zieht .ende {
      border-color: var(--line);
    }
    .fehler {
      color: var(--warn);
    }
    @media (max-width: 640px) {
      .aktionen {
        margin-left: 0;
        width: 100%;
      }
      .notizen,
      .kurz {
        margin-left: 0.5rem;
      }
    }
  `,
})
export class Ablauf {
  readonly besitzer = input.required<Entity>();
  readonly gruppen = input.required<readonly CollectionGroup[]>();
  readonly element = input.required<LayoutElement>();

  private readonly api = inject(Api);
  private readonly bestand = inject(Bestand);
  private readonly session = inject(Session);

  /** Was gerade dasteht: der Stand vom Server, bis jemand zieht — dann der eigene, bis der Server ihn bestätigt. */
  protected readonly liste = signal<Schritt[]>([]);
  constructor() {
    effect(() => {
      const vomServer = schritteAus(this.gruppen());
      untracked(() => {
        if (!this.speichert()) this.liste.set(vomServer);
      });
    });
  }

  protected readonly anzeige = computed(() => gruppiert(this.liste()));
  protected readonly gruppenNamen = computed(() => [...new Set(this.liste().map((s) => s.group).filter(Boolean))].sort());
  private readonly reihe = computed(() => new Map(this.anzeige().flatMap((g) => g.schritte).map((s, i) => [s.entity.id, i + 1])));

  /** Wer die Sitzung und jede Szene darin schreibt, ordnet um — der Server prüft es noch einmal. */
  protected readonly darf = computed(() => {
    const kann = this.session.darfSchreiben();
    return kann(this.besitzer().id) && this.liste().every((s) => kann(s.entity.id));
  });

  protected readonly gezogen = signal<string | null>(null);
  protected readonly speichert = signal(false);
  protected readonly fehler = signal<string | null>(null);

  protected nummer(id: string): number {
    return this.reihe().get(id) ?? 0;
  }
  protected name(e: Entity): string {
    return entityName(e);
  }
  protected art(e: Entity): string {
    const t = primaryInterface(e);
    return this.bestand.registry()?.interfaces[t]?.label ?? t;
  }
  protected stand(e: Entity): string | null {
    const s = stateOf(e);
    return s && s !== 'ready' ? s : null;
  }
  /** Die Szenennotizen (`Notes.note`) — was die Leitung für den Abend festhielt. */
  protected notizen(e: Entity): string[] {
    return entriesOf((e.components?.['Notes'] as Record<string, unknown> | undefined)?.['note'])
      .map((x) => x.value)
      .filter((x) => x.trim());
  }
  /** Ohne Notiz: der erste Satz der Beschreibung, damit die Zeile nicht leer ist. */
  protected kurz(e: Entity): string {
    const d = (e.components?.['Description'] as Record<string, unknown> | undefined)?.['description'];
    const t = typeof d === 'string' ? d.replace(/[#>*_[\]]/g, '').trim() : '';
    const satz = /^(.{1,180}?[.!?])(\s|$)/.exec(t)?.[1] ?? t.slice(0, 180);
    return satz;
  }

  protected ziehen(ev: DragEvent, id: string): void {
    if (!this.darf()) return;
    this.gezogen.set(id);
    ev.dataTransfer?.setData('text/plain', id);
    if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'move';
  }
  protected ueber(ev: DragEvent): void {
    if (!this.gezogen()) return;
    ev.preventDefault();
    if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'move';
  }
  protected fallen(ev: DragEvent, ziel: string | null, gruppe?: string): void {
    const id = this.gezogen();
    if (!id) return;
    ev.preventDefault();
    ev.stopPropagation();
    this.gezogen.set(null);
    this.setzen(verschiebe(this.liste(), id, ziel, gruppe));
  }
  protected hoch(id: string, richtung: -1 | 1): void {
    this.setzen(schiebe(this.liste(), id, richtung));
  }
  protected gruppeSetzen(id: string, wert: string): void {
    const g = wert.trim();
    const liste = this.liste();
    const s = liste.find((x) => x.entity.id === id);
    if (!s || s.group === g) return;
    /* Neu in einer Gruppe, die es gibt: ans Ende dieser Gruppe — dort, wo man sie sieht. */
    const letzte = [...liste].reverse().find((x) => x.group === g && x.entity.id !== id);
    if (g && letzte) {
      const ohne = liste.filter((x) => x.entity.id !== id);
      const i = ohne.findIndex((x) => x.entity.id === letzte.entity.id);
      ohne.splice(i + 1, 0, { ...s, group: g });
      this.setzen(ohne);
    } else {
      this.setzen(liste.map((x) => (x.entity.id === id ? { ...x, group: g } : x)));
    }
  }
  protected optionalSetzen(id: string, an: boolean): void {
    this.setzen(this.liste().map((x) => (x.entity.id === id ? { ...x, optional: an } : x)));
  }

  /** Zeigen, schreiben, dann neu holen — die Kanten stehen an den Szenen, gelesen über die Rückbezüge der Sitzung. */
  private async setzen(neu: Schritt[]): Promise<void> {
    if (!this.darf()) return;
    /* Gezeigt wird, wie es danach dasteht: je Gruppe zusammen. */
    const geordnet = gruppiert(neu).flatMap((g) => g.schritte);
    this.liste.set(geordnet);
    this.speichert.set(true);
    this.fehler.set(null);
    let ok = true;
    try {
      await this.api.flow(
        this.besitzer().id,
        geordnet.map((s) => ({ id: s.entity.id, ...(s.group ? { group: s.group } : {}), ...(s.optional ? { optional: true } : {}) })),
      );
      await this.bestand.oeffnen(this.besitzer().id, true, true);
    } catch (e) {
      ok = false;
      this.fehler.set(e instanceof ApiError ? e.message : 'The order could not be saved. Reload the page and try again.');
      await this.bestand.oeffnen(this.besitzer().id, true, true).catch(() => undefined);
    }
    this.speichert.set(false);
    const vomServer = schritteAus(this.gruppen());
    /* Kam der neue Stand noch nicht an, bleibt der eigene stehen; ging es schief, gilt der Server. */
    const gleich = JSON.stringify(vomServer.map((s) => [s.entity.id, s.group, s.optional])) === JSON.stringify(geordnet.map((s) => [s.entity.id, s.group, s.optional]));
    this.liste.set(!ok || gleich ? vomServer : geordnet);
  }
}
