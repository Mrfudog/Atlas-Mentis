import { Component, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { BuildingRow, StaffMember } from '@nw/model';
import { Api, ApiError } from '../kern/api';
import { KurzLink } from '../kern/kurzansicht';
import { zahl } from '../artikel/taverne';

/** Die Werte, die die Leitung in Play › Alley setzt — Reihenfolge und Grenzen wie `Tavern` im Register. */
const WERTE: { key: string; label: string; min: number; max?: number; step: number; hint: string }[] = [
  { key: 'cook', label: 'Cook', min: 0, max: 5, step: 1, hint: 'Recipe level by hand (a player cooking); a cook on the staff counts if better' },
  { key: 'kitchen', label: 'Kitchen', min: 0, max: 3, step: 0.1, hint: 'Kitchen bonus, multiplies the cook' },
  { key: 'drinks', label: 'Drinks', min: 0, max: 5, step: 1, hint: 'Added to the fare' },
  { key: 'appeal', label: 'Appeal', min: 0, max: 1000, step: 1, hint: 'Furnishing and decoration, 0 to 1000' },
  { key: 'reputation', label: 'Reputation', min: 0, max: 10, step: 1, hint: 'Word of mouth, 0 to 10' },
  { key: 'contentment', label: 'Contentment', min: -5, max: 10, step: 1, hint: 'How happy the guests are' },
  { key: 'alley', label: 'Alley', min: 0, max: 10, step: 0.1, hint: 'Only if no street with buildings sets it' },
  { key: 'seats', label: 'Seats', min: 0, step: 1, hint: 'How many guests fit' },
  { key: 'evenings', label: 'Evenings', min: 0, max: 7, step: 1, hint: 'Evenings open a week (default 7)' },
  { key: 'supplies', label: 'Supplies %', min: 0, max: 100, step: 1, hint: 'Share of income spent on supplies (default 20)' },
  { key: 'wage', label: 'Wage / level', min: 0, step: 0.05, hint: 'Gold per level of staff and evening (default 0.1)' },
  { key: 'license', label: 'Licences', min: 0, step: 0.5, hint: 'Gold a week (default 1)' },
];

/** Rollen, die die Rechnung kennt (`tavernWithStaff`): wer kocht, setzt die Rezeptstufe; Unterhaltung zählt zum Abend. */
const ROLLEN = ['cook', 'server', 'entertainer', 'musician', 'storyteller', 'sommelier', 'butcher', 'guard'];

/**
 * **Die Werte der Taverne, im Spiel gesetzt** (REQ-410,
 * 02.12.2026): die Leitung ändert Koch, Küche, Getränke … direkt in
 * Play › Alley. Jede Eingabe schreibt beim Verlassen (`change`) — ein
 * Abruf je Änderung, keiner je Tastendruck (P1); leer heisst Vorgabe.
 * Geprüft wird am Server (`PUT /api/taverns/:id/values`).
 */
@Component({
  selector: 'nw-taverne-werte',
  template: `
    <form class="werte-form" aria-label="Set the tavern values" (submit)="$event.preventDefault()">
      @for (w of werte; track w.key) {
        <label [title]="w.hint">
          <span>{{ w.label }}</span>
          <input
            type="number"
            inputmode="decimal"
            [attr.name]="w.key"
            [min]="w.min"
            [attr.max]="w.max ?? null"
            [step]="w.step"
            [value]="wert(w.key)"
            [disabled]="speichert() === w.key"
            [attr.aria-describedby]="'tw-' + w.key"
            (change)="setze(w.key, $any($event.target).value, $any($event.target))"
          />
          <small class="sr" [id]="'tw-' + w.key">{{ w.hint }}</small>
        </label>
      }
    </form>
    @if (fehler(); as f) {
      <p class="fehler" role="alert">{{ f }}</p>
    } @else if (gespeichert(); as g) {
      <p class="ok" role="status">{{ g }} saved.</p>
    }
  `,
  styles: `
    .werte-form {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(7.5rem, 1fr));
      gap: 0.4rem 0.75rem;
      margin: 0 0 0.4rem;
    }
    label {
      display: grid;
      gap: 0.1rem;
      font-size: 0.85rem;
    }
    label span {
      font-weight: 600;
    }
    input {
      width: 100%;
      min-width: 0;
      font: inherit;
      font-variant-numeric: tabular-nums;
    }
    .sr {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }
    .fehler {
      color: var(--danger, #a33);
      margin: 0.2rem 0;
    }
    .ok {
      color: var(--dim);
      margin: 0.2rem 0;
      font-size: 0.85rem;
    }
  `,
})
export class TaverneWerte {
  private readonly api = inject(Api);
  readonly zeile = input.required<BuildingRow>();
  /** Gespeichert: die Strasse neu holen, damit Abend und Woche nachziehen (gerechnet am Server, D8). */
  readonly geaendert = output<void>();
  protected readonly werte = WERTE;
  protected readonly speichert = signal<string | null>(null);
  protected readonly fehler = signal<string | null>(null);
  protected readonly gespeichert = signal<string | null>(null);

  protected wert(key: string): string {
    const v = (this.zeile().tavern?.inputs as Record<string, unknown> | undefined)?.[key];
    return typeof v === 'number' ? String(v) : '';
  }

  protected async setze(key: string, roh: string, el: HTMLInputElement): Promise<void> {
    const text = roh.trim();
    const n = text === '' ? null : Number(text);
    if (n !== null && !Number.isFinite(n)) {
      this.fehler.set('Type a number, or clear the field to use the default.');
      return;
    }
    this.speichert.set(key);
    this.fehler.set(null);
    this.gespeichert.set(null);
    try {
      await this.api.tavernValues(this.zeile().id, { [key]: n });
      this.gespeichert.set(WERTE.find((w) => w.key === key)?.label ?? key);
      this.geaendert.emit();
    } catch (e) {
      el.value = this.wert(key);
      this.fehler.set(e instanceof ApiError ? e.message : 'The value could not be saved. Try again; if it stays, reload the page.');
    } finally {
      this.speichert.set(null);
    }
  }
}

/**
 * **Personal der Taverne, im Spiel verwaltet** (REQ-410,
 * 02.12.2026): Rolle und Stufe je Angestellten ändern, entfernen, eine
 * bestehende Kreatur suchen und zuweisen oder eine neue anlegen (Name,
 * Rolle, Stufe — die Stufe bestimmt den Lohn: Stufe × Lohn je Stufe ×
 * Abende). Die Kante `worksAt` steht an der Kreatur; eine neue Kreatur
 * entsteht über `POST /api/entities` mit der Kante, wie jedes Anlegen.
 */
@Component({
  selector: 'nw-personal',
  imports: [RouterLink, KurzLink],
  template: `
    <ul class="leute">
      @for (s of angestellte(); track s.id) {
        <li [attr.data-id]="s.id">
          <a [routerLink]="['/artikel', s.id]" [nwQuick]="s.id">{{ s.name }}</a>
          <input
            class="rolle-ein"
            list="nw-personal-rollen"
            [value]="s.role ?? ''"
            [attr.aria-label]="'Role of ' + s.name"
            [disabled]="arbeitet() === s.id"
            (change)="aendere(s, $any($event.target).value, s.level)"
          />
          <select [attr.aria-label]="'Level of ' + s.name" [disabled]="arbeitet() === s.id" (change)="aendere(s, s.role ?? '', +$any($event.target).value)">
            @for (l of stufen; track l) {
              <option [value]="l" [selected]="l === s.level">level {{ l }}</option>
            }
          </select>
          <small class="lohn" title="Wage for the week">{{ zahl(lohn(s.level)) }} gp</small>
          <button type="button" class="weg" [attr.aria-label]="'Remove ' + s.name + ' from the staff'" title="Remove from the staff — the creature stays" [disabled]="arbeitet() === s.id" (click)="entferne(s)">×</button>
        </li>
      } @empty {
        <li class="leer">Nobody works here yet. Add someone below.</li>
      }
    </ul>
    <datalist id="nw-personal-rollen">
      @for (r of rollen; track r) {
        <option [value]="r"></option>
      }
    </datalist>

    <details class="neu" [open]="offen()" (toggle)="offen.set($any($event.target).open)">
      <summary>+ Add staff</summary>
      <div class="modus" role="radiogroup" aria-label="Existing or new">
        <label><input type="radio" name="personal-modus" [checked]="modus() === 'bestehend'" (change)="modus.set('bestehend')" /> Existing NPC</label>
        <label><input type="radio" name="personal-modus" [checked]="modus() === 'neu'" (change)="modus.set('neu')" /> New NPC</label>
      </div>
      @if (modus() === 'bestehend') {
        <label class="feld">
          Search
          <input type="search" name="personal-suche" aria-label="Search a creature" placeholder="Name of a creature" [value]="suche()" (input)="sucheTippen($any($event.target).value)" />
        </label>
        @if (treffer().length) {
          <ul class="treffer" aria-label="Creatures found">
            @for (h of treffer(); track h.id) {
              <li>
                <button type="button" [class.an]="gewaehlt() === h.id" [attr.aria-pressed]="gewaehlt() === h.id" (click)="gewaehlt.set(h.id)">{{ h.name }} <small>{{ h.typeLabel }}</small></button>
              </li>
            }
          </ul>
        } @else if (suche().trim().length > 1 && !sucht()) {
          <p class="leer">No creature of that name. Choose “New NPC” to create one.</p>
        }
      } @else {
        <label class="feld">
          Name
          <input type="text" name="personal-name" aria-label="Name" [value]="name()" (input)="name.set($any($event.target).value)" placeholder="e.g. Hedda the cook" />
        </label>
      }
      <div class="zeile">
        <label class="feld">
          Role
          <input type="text" name="personal-rolle" aria-label="Role" list="nw-personal-rollen" [value]="rolle()" (input)="rolle.set($any($event.target).value)" />
        </label>
        <label class="feld">
          Level
          <select name="personal-stufe" aria-label="Level" (change)="stufe.set(+$any($event.target).value)">
            @for (l of stufen; track l) {
              <option [value]="l" [selected]="l === stufe()">{{ l }}</option>
            }
          </select>
        </label>
        <span class="lohn" title="Level × wage per level × evenings">{{ zahl(lohn(stufe())) }} gp a week</span>
      </div>
      <button type="button" class="los" [disabled]="!bereit() || arbeitet() === 'neu'" (click)="hinzufuegen()">
        {{ modus() === 'neu' ? 'Create and add' : 'Add to staff' }}
      </button>
    </details>
    @if (fehler(); as f) {
      <p class="fehler" role="alert">{{ f }}</p>
    }
  `,
  styles: `
    .leute {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 0.35rem;
    }
    .leute li {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(5rem, 8rem) auto auto auto;
      gap: 0.4rem;
      align-items: center;
    }
    .leute li.leer {
      display: block;
      color: var(--dim);
    }
    .rolle-ein {
      min-width: 0;
      font: inherit;
      font-size: 0.85rem;
    }
    .lohn {
      color: var(--dim);
      white-space: nowrap;
    }
    .weg {
      border: 1px solid var(--line);
      background: none;
      border-radius: 4px;
      cursor: pointer;
      min-width: 2rem;
      min-height: 2rem;
    }
    .neu {
      margin-top: 0.6rem;
      border-top: 1px dashed var(--line);
      padding-top: 0.4rem;
    }
    .neu > summary {
      cursor: pointer;
      font-weight: 600;
    }
    .modus,
    .zeile {
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem 1rem;
      align-items: end;
      margin: 0.4rem 0;
    }
    .feld {
      display: grid;
      gap: 0.1rem;
      font-size: 0.85rem;
    }
    .feld input {
      font: inherit;
      min-width: 0;
    }
    .treffer {
      list-style: none;
      margin: 0.3rem 0;
      padding: 0;
      display: flex;
      flex-wrap: wrap;
      gap: 0.3rem;
    }
    .treffer button {
      border: 1px solid var(--line);
      background: none;
      border-radius: 6px;
      padding: 0.25rem 0.55rem;
      cursor: pointer;
    }
    .treffer button.an {
      background: var(--chip);
      font-weight: 700;
    }
    .treffer small {
      color: var(--dim);
    }
    .leer {
      color: var(--dim);
    }
    .fehler {
      color: var(--danger, #a33);
    }
    @media (max-width: 600px) {
      /* Am Telefon: Name über die ganze Zeile, darunter Rolle, Stufe, Lohn und × nebeneinander. */
      .leute li {
        grid-template-columns: minmax(0, 1fr) auto auto auto;
      }
      .leute li a {
        grid-column: 1 / -1;
      }
    }
  `,
})
export class Personal {
  private readonly api = inject(Api);
  readonly zeile = input.required<BuildingRow>();
  readonly geaendert = output<void>();
  protected readonly zahl = zahl;
  protected readonly rollen = ROLLEN;
  protected readonly stufen = [0, 1, 2, 3, 4, 5];

  /** Nur die Angestellten — Figuren in der Downtime sind keine (D112) und gehen hier nicht weg. */
  protected readonly angestellte = computed(() => (this.zeile().staff ?? []).filter((s) => !s.pc));
  protected readonly arbeitet = signal<string | null>(null);
  protected readonly fehler = signal<string | null>(null);
  protected readonly offen = signal(false);
  protected readonly modus = signal<'bestehend' | 'neu'>('bestehend');
  protected readonly suche = signal('');
  protected readonly sucht = signal(false);
  protected readonly treffer = signal<{ id: string; name: string; typeLabel: string }[]>([]);
  protected readonly gewaehlt = signal<string | null>(null);
  protected readonly name = signal('');
  protected readonly rolle = signal('server');
  protected readonly stufe = signal(1);
  protected readonly bereit = computed(() => (this.modus() === 'neu' ? this.name().trim().length > 0 : !!this.gewaehlt()));

  /** Lohn einer Woche: Stufe × Lohn je Stufe × Abende — dieselbe Rechnung wie `tavernWeek`. */
  protected lohn(level: number): number {
    const t = this.zeile().tavern;
    return level * (t?.inputs?.wage ?? 0.1) * (t?.balance?.evenings ?? 7);
  }

  private suchLauf = 0;
  private zeitgeber: ReturnType<typeof setTimeout> | null = null;
  protected sucheTippen(q: string): void {
    this.suche.set(q);
    this.gewaehlt.set(null);
    if (this.zeitgeber) clearTimeout(this.zeitgeber);
    if (q.trim().length < 2) {
      this.treffer.set([]);
      return;
    }
    /* Erst nach einer Pause fragen — keine Frage je Tastendruck (P1). */
    this.zeitgeber = setTimeout(() => void this.frage(q.trim()), 250);
  }

  private async frage(q: string): Promise<void> {
    const n = ++this.suchLauf;
    this.sucht.set(true);
    try {
      const r = await this.api.search({ q, type: ['Creature'], limit: 8 });
      if (n !== this.suchLauf) return;
      const schon = new Set(this.angestellte().map((s) => s.id));
      this.treffer.set(r.rows.filter((h) => !schon.has(h.id)).map((h) => ({ id: h.id, name: h.name, typeLabel: h.typeLabel })));
    } catch {
      if (n === this.suchLauf) this.treffer.set([]);
    } finally {
      if (n === this.suchLauf) this.sucht.set(false);
    }
  }

  protected async aendere(s: StaffMember, rolle: string, stufe: number): Promise<void> {
    await this.tue(s.id, () => this.api.hireStaff(this.zeile().id, s.id, rolle.trim(), stufe));
  }

  protected async entferne(s: StaffMember): Promise<void> {
    await this.tue(s.id, () => this.api.dismissStaff(this.zeile().id, s.id));
  }

  protected async hinzufuegen(): Promise<void> {
    const taverne = this.zeile().id;
    const rolle = this.rolle().trim();
    const stufe = this.stufe();
    const ok = await this.tue('neu', async () => {
      if (this.modus() === 'neu') {
        await this.api.createEntity('Creature', this.name().trim(), { 'Creature.kind': 'npc' }, [
          { type: 'worksAt', to: taverne, props: { ...(rolle ? { role: rolle } : {}), level: stufe } },
        ]);
      } else {
        await this.api.hireStaff(taverne, this.gewaehlt()!, rolle, stufe);
      }
    });
    if (ok) {
      this.name.set('');
      this.suche.set('');
      this.treffer.set([]);
      this.gewaehlt.set(null);
      this.offen.set(false);
    }
  }

  private async tue(id: string, was: () => Promise<unknown>): Promise<boolean> {
    this.arbeitet.set(id);
    this.fehler.set(null);
    try {
      await was();
      this.geaendert.emit();
      return true;
    } catch (e) {
      this.fehler.set(e instanceof ApiError ? e.message : 'The staff could not be changed. Try again; if it stays, reload the page.');
      return false;
    } finally {
      this.arbeitet.set(null);
    }
  }
}
