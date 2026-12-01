import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  Api,
  ApiError,
  TABLE_ROLES,
  type Einladung,
  type Kampagnen,
  type Konto,
  type Mitglied,
  type Mitglieder,
  type TableRole,
} from '../kern/api';
import { Session } from '../kern/session';
import { Stapel } from '../kern/stapel';
import { KampagnenEbenenListe } from './ebenen';
import { KampagnenGeschichteListe } from './geschichte';
import { Regeloptionen } from '../artikel/regeloptionen';
import { Reiterleiste } from '../bogen/reiterleiste';
import { KampagnenSichtbarkeit } from './sichtbarkeit';
import { KampagnenArtikel } from './artikel-sicht';
import { KampagnenEntscheidungen, springeZu, type Aenderungsort } from './entscheidungen';

/** Die Reiter der Kampagnenseite (T-254), in ihrer Reihenfolge. Ebenen und
 *  Regeln brauchen den Kampagnenartikel; ohne ihn stehen sie nicht da. */
const REITER: { id: string; label: string; artikel?: boolean }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'members', label: 'Members' },
  { id: 'layers', label: 'Layers', artikel: true },
  { id: 'rules', label: 'Rules & options', artikel: true },
  /* Wer sieht was, je Gruppe (T-252, E-098) — für Leitung und Mitleitung. */
  { id: 'visibility', label: 'Visibility', artikel: true },
];

/** Was jede Rolle heisst — dieselben Sätze wie auf der Tafel (`Members.dc.html`). */
const ROLLEN: { role: TableRole; text: string }[] = [
  { role: 'gm', text: 'leads; sees everything; manages members' },
  { role: 'co-gm', text: 'sees what the GM sees; members read only' },
  { role: 'player', text: 'sees public, campaign and players, plus what is revealed' },
  { role: 'spectator', text: 'sees public and campaign' },
];

/**
 * Die Verwaltung einer Kampagne (W3), nach `Members.dc.html`: links wer am
 * Tisch sitzt, rechts Einladen und die Rollen; darunter die offenen
 * Einladungen und — nur für die Verwaltung — die Konten der Installation.
 *
 * **Was jemand ändern darf, sagt der Server** (`may`): `manage` für die
 * Verwaltung und die Leitung, `see` für die Mitleitung. Die Seite rechnet
 * das nicht nach; sie zeigt Auswahl und × nur, wo der Server sie annimmt.
 *
 * Gibt es noch keine Kampagne, steht hier, wie eine entsteht — für die
 * Verwaltung mit einem Feld dafür. Ohne Kampagne gibt es nichts, wohin
 * jemand eingeladen werden könnte.
 */
@Component({
  selector: 'nw-verwaltung',
  imports: [FormsModule, NgTemplateOutlet, RouterLink, KampagnenEbenenListe, KampagnenGeschichteListe, Regeloptionen, Reiterleiste, KampagnenSichtbarkeit, KampagnenArtikel, KampagnenEntscheidungen],
  template: `
    <div class="kopf">
      @if (mitglieder()) {
        <span class="pfad">
          Campaign ›
          @if (mehrere()) {
            <select aria-label="Campaign" [ngModel]="gewaehlt()" (ngModelChange)="waehlen($event)">
              @for (k of kampagnen()?.campaigns ?? []; track k.id) {
                <option [value]="k.id">{{ k.name }}</option>
              }
            </select>
          } @else {
            <b>{{ mitglieder()?.campaign?.name ?? '…' }}</b>
          }
          › {{ reiterName() }}
        </span>
      }
      <span class="stand">{{ standText() }}</span>
      @if (mitglieder()?.campaign?.exists) {
        <button
          type="button"
          class="ausfuhr"
          [disabled]="laeuft()"
          title="Download this campaign as a file: registry and its articles, without accounts"
          (click)="ausfuehren()"
        >
          Export campaign
        </button>
      }
    </div>

    @if (fehler()) {
      <p class="fehler" role="alert">{{ fehler() }}</p>
    }

    @if (kampagnen(); as k) {
      @if (!k.campaigns.length) {
        <section class="kasten leer">
          @if (k.canCreate) {
            <h2>No campaign yet</h2>
            <p>
              Members and invitations belong to a campaign — an article of the type
              <b>Campaign</b>. There is none yet; create the first one here.
            </p>
            <ng-container *ngTemplateOutlet="anlegen" />
          } @else {
            <h2>Nothing to manage</h2>
            <p>
              Members and invitations are kept by the GM of a campaign and by the admin of this
              installation. You lead no campaign here.
            </p>
          }
        </section>
      }
    }

    @if (mitglieder(); as m) {
      <!-- Reiter (T-254): die Seite war eine lange Rolle — Mitglieder,
           Ebenen, Geschichte, Einladungen untereinander. Man schaut auf
           einen; welcher, steht in der Adresse (\`?tab=\`). -->
      <nw-reiterleiste [reiter]="reiterListe()" [aktiv]="reiter()" (waehle)="zeigeReiter($event)" />
      @switch (reiter()) {
      @case ('members') {
      <div class="flaeche">
        <section class="kasten tisch" aria-label="Members">
          <h2>At the table</h2>
          @if (!m.campaign.exists) {
            <p class="dim">
              There is no article for this campaign (<code>{{ m.campaign.id }}</code
              >) — the roles stand anyway.
            </p>
          }
          <div class="tabelle" role="table">
            <div class="zeile kopfzeile" role="row">
              <span role="columnheader">Account</span>
              <span role="columnheader">Role</span>
              <span role="columnheader">Plays</span>
              <span role="columnheader"><span class="sr">Remove</span></span>
            </div>
            @for (p of m.members; track p.id) {
              <div class="zeile" role="row">
                <span role="cell" class="wer">
                  {{ p.name }}
                  @if (p.self) {
                    <span class="dim">(you)</span>
                  }
                  @if (p.isAdmin) {
                    <span class="marke">admin</span>
                  }
                  @if (p.disabled) {
                    <span class="marke aus">disabled</span>
                  }
                  <!-- REQ-241: sehen, was dieses Mitglied sieht; der Server sagt, wo es geht. -->
                  @if (p.viewAs) {
                    <button
                      type="button"
                      class="klein ansehen"
                      [attr.aria-label]="'View as ' + p.name"
                      (click)="sichtEinnehmen(p)"
                    >
                      View as
                    </button>
                  }
                </span>
                <span role="cell">
                  @if (aenderbar(p)) {
                    <select
                      aria-label="Role of {{ p.name }}"
                      [ngModel]="p.role"
                      (ngModelChange)="rolleSetzen(p, $event)"
                    >
                      @for (r of rollen; track r) {
                        <option [value]="r">{{ r }}</option>
                      }
                    </select>
                  } @else {
                    <span class="rolle" [class.gm]="p.role === 'gm'">{{ p.role }}</span>
                  }
                </span>
                <span role="cell" class="figuren">
                  @for (f of p.actors; track f.id) {
                    <span class="figur">
                      {{ f.name ?? f.id + ' (gone)' }}
                      @if (aenderbar(p)) {
                        <button
                          type="button"
                          class="klein"
                          [attr.aria-label]="'Take ' + (f.name ?? f.id) + ' from ' + p.name"
                          (click)="figurWeg(p, f.id)"
                        >
                          ×
                        </button>
                      }
                    </span>
                  } @empty {
                    <span class="dim">—</span>
                  }
                  @if (aenderbar(p) && freieFiguren(p).length) {
                    <select
                      class="dazu"
                      [attr.aria-label]="'Give ' + p.name + ' a character'"
                      [ngModel]="''"
                      (ngModelChange)="figurDazu(p, $event)"
                    >
                      <option value="">+ character</option>
                      @for (c of freieFiguren(p); track c.id) {
                        <option [value]="c.id">{{ c.name }}</option>
                      }
                    </select>
                  }
                </span>
                <span role="cell">
                  @if (aenderbar(p)) {
                    <button
                      type="button"
                      class="weg"
                      [attr.aria-label]="'Remove ' + p.name + ' from the campaign'"
                      (click)="entfernen(p)"
                    >
                      ×
                    </button>
                  }
                </span>
              </div>
            } @empty {
              <p class="dim">Nobody yet. Invite someone, or add an account by name.</p>
            }
          </div>

          @if (m.may === 'manage') {
            <form class="dazunehmen" (ngSubmit)="kontoDazu()">
              <label>
                <span>Add an existing account</span>
                <input
                  name="konto"
                  placeholder="Account name"
                  autocomplete="off"
                  list="konto-vorschlaege"
                  [(ngModel)]="kontoName"
                  (ngModelChange)="kontenVorschlagen($event)"
                />
                <datalist id="konto-vorschlaege">
                  @for (k of kontoVorschlaege(); track k.id) {
                    <option [value]="k.name"></option>
                  }
                </datalist>
              </label>
              <label>
                <span>Role</span>
                <select name="kontoRolle" [(ngModel)]="kontoRolle">
                  @for (r of rollen; track r) {
                    <option [value]="r">{{ r }}</option>
                  }
                </select>
              </label>
              <button type="submit" [disabled]="!kontoName.trim()">Add</button>
            </form>
          }
          <p class="fuss">
            The role lives on the account, per campaign — never in an article, so it does not travel
            with an export. A co-GM sees this list and cannot change it.
          </p>
        </section>

        <section class="seitlich" aria-label="Invite and roles">
          @if (m.may === 'manage') {
            <form class="einladen" (ngSubmit)="einladen()">
              <h2>Invite</h2>
              <label>
                Role
                <select name="rolle" [(ngModel)]="neu.role">
                  @for (r of rollen; track r) {
                    <option [value]="r">{{ r }}</option>
                  }
                </select>
              </label>
              <label>
                Character (optional)
                <select name="figur" [(ngModel)]="neu.actorId">
                  <option value="">— none —</option>
                  @for (c of m.characters; track c.id) {
                    <option [value]="c.id">{{ c.name }}</option>
                  }
                </select>
              </label>
              <div class="zwei">
                <label>
                  Uses
                  <select name="uses" [(ngModel)]="neu.uses">
                    <option [ngValue]="1">once</option>
                    <option [ngValue]="5">5 times</option>
                    <option [ngValue]="0">unlimited</option>
                  </select>
                </label>
                <label>
                  Valid for
                  <select name="days" [(ngModel)]="neu.days">
                    <option [ngValue]="1">1 day</option>
                    <option [ngValue]="7">7 days</option>
                    <option [ngValue]="30">30 days</option>
                    <option [ngValue]="0">no end</option>
                  </select>
                </label>
              </div>
              <label>
                Note (optional)
                <input name="label" placeholder="e.g. for Sela" [(ngModel)]="neu.label" />
              </label>
              <button type="submit" class="pri" [disabled]="laeuft()">Create invite link</button>
              <span class="fuss">{{ einladungsText() }}</span>
              @if (link(); as l) {
                <div class="link" role="status">
                  <input
                    readonly
                    aria-label="Invite link"
                    [value]="l"
                    (focus)="$any($event.target).select()"
                  />
                  <button type="button" (click)="kopieren(l)">
                    {{ kopiert() ? 'Copied' : 'Copy link' }}
                  </button>
                  <span class="fuss">
                    Shown only now — the server keeps nothing but a hash of it. Lost it? Revoke and
                    make a new one.
                  </span>
                </div>
              }
            </form>
          }
          <div class="kasten legende">
            @for (r of rollenText; track r.role) {
              <strong>{{ r.role }}</strong
              ><span>{{ r.text }}</span>
            }
            <span class="fuss breit"
              >Admin of the installation is something else: it sees all campaigns.</span
            >
          </div>
        </section>
      </div>

      <section class="kasten" aria-label="Open invitations">
        <h2>Open invitations</h2>
        @if (einladungenHier().length) {
          <ul class="einladungen">
            @for (i of einladungenHier(); track i.handle) {
              <li>
                <span class="was">
                  <span class="rolle">{{ i.role ?? (i.isAdmin ? 'admin' : 'account') }}</span>
                  {{ i.label ?? 'invitation' }}
                  @if (i.actorName ?? i.actorId; as f) {
                    <span class="dim">· plays {{ f }}</span>
                  }
                </span>
                <span class="dim">{{ nutzungen(i) }} · {{ ablauf(i) }}</span>
                @if (i.may === 'manage') {
                  <button type="button" (click)="widerrufen(i)">Revoke</button>
                }
              </li>
            }
          </ul>
        } @else {
          <p class="dim">None open.</p>
        }
      </section>
      <ng-container *ngTemplateOutlet="kontenListe" />
      }
      @case ('layers') {
        <!-- Die Geschichte liest beim Zeichnen neu; ein Abenteuer, das hier
             aufgeschaltet wird, steht danach in der Übersicht. -->
        <nw-kampagnen-ebenen [kampagne]="m.campaign.id" (geschaltet)="stapel.geaendert()" />
        <!-- Jeder Artikel mit seiner Ebene (T-387) — Leitung und Mitleitung; der Server sagt es. -->
        @if (m.may) {
          <div class="eingerueckt">
            <nw-kampagnen-artikel [kampagne]="m.campaign.id" sortierung="layer" />
          </div>
        }
      }
      @case ('visibility') {
        <div class="eingerueckt">
          <nw-kampagnen-sichtbarkeit [kampagne]="m.campaign.id" />
          <nw-kampagnen-artikel [kampagne]="m.campaign.id" />
        </div>
      }
      @case ('rules') {
        <div class="eingerueckt">
          <nw-regeloptionen [kampagne]="m.campaign.id" [darfSchreiben]="m.may === 'manage'" />
        </div>
      }
      @default {
        <section class="kasten uebersicht" aria-label="Overview">
          <h2>{{ m.campaign.name }}</h2>
          @if (nichtLaufend()) {
            <!-- T-411: die Seite kann eine andere Kampagne zeigen als die
                 Kopfleiste; dann sagt sie es, und die Verwaltung schaltet
                 hier um wie dort. -->
            <p class="nicht-laufend">
              Not your running campaign — the bar shows <b>{{ stapel.laufend()?.name }}</b>.
              <!-- Seit T-496 je Konto: wer hier eine Rolle hat, wechselt selbst. -->
              @if (m.campaign.exists && waehlbar(m.campaign.id)) {
                <button type="button" class="laufend-machen" [disabled]="laeuft()" (click)="laufendMachen(m.campaign.id)">
                  Switch to this campaign
                </button>
              }
            </p>
          }
          <ul class="kennzahlen">
            <li><b>{{ m.members.length }}</b> at the table</li>
            <li><b>{{ einladungenHier().length }}</b> open invitation{{ einladungenHier().length === 1 ? '' : 's' }}</li>
            @if (m.campaign.exists) {
              <li><a [routerLink]="['/artikel', m.campaign.id]">Open the campaign article</a></li>
            }
          </ul>
        </section>
        @if (m.campaign.exists) {
          <!-- Der Kampagnenmanager (T-141): jede Entscheidung für sich, mit Ort und Folgen. -->
          <nw-kampagnen-entscheidungen
            [kampagne]="m.campaign.id"
            [mitglieder]="m.members"
            [darfSchreiben]="m.may === 'manage'"
            (aendern)="entscheidungAendern($event)"
          />
          <nw-kampagnen-geschichte [kampagne]="m.campaign.id" />
        }
        @if (kampagnen()?.isAdmin) {
          <section class="kasten" aria-label="New campaign">
            <h2>New campaign</h2>
            <ng-container *ngTemplateOutlet="anlegen" />
          </section>
        }
      }
      }
    } @else if (kampagnen()?.isAdmin) {
      <ng-container *ngTemplateOutlet="kontenListe" />
    }

    <ng-template #kontenListe>
    @if (kampagnen()?.isAdmin) {
      <section class="kasten" aria-label="Accounts">
        <h2>Accounts of this installation</h2>
        <p class="fuss">
          Only the admin sees this list. Accounts are made by invitation or on the machine.
        </p>
        <ul class="konten">
          @for (k of konten(); track k.id) {
            <li>
              <span class="wer">
                {{ k.name }}
                @if (k.self) {
                  <span class="dim">(you)</span>
                }
                @if (k.isAdmin) {
                  <span class="marke">admin</span>
                }
                @if (k.disabled) {
                  <span class="marke aus">disabled</span>
                }
              </span>
              <span class="dim">
                @for (r of k.roles; track r.campaign; let last = $last) {
                  {{ r.role }} in {{ r.name }}{{ last ? '' : ', ' }}
                } @empty {
                  no campaign
                }
                @if (k.actors.length) {
                  · plays {{ figurenText(k) }}
                }
              </span>
              <!-- In welchen Ebenen das Konto schreibt (T-098, E-001): je Konto
                   verwaltbar. Die Ebene der Kampagne kommt aus der Rolle. -->
              <span class="schreibt">
                @for (l of k.layers ?? []; track l.id) {
                  <span class="chip">
                    {{ l.name ?? l.id }}{{ l.owner ? ' (owner)' : '' }}
                    <button type="button" class="x" [disabled]="laeuft()"
                            [attr.aria-label]="(k.name) + ' no longer edits ' + (l.name ?? l.id)"
                            (click)="ebeneWeg(k, l.id)">×</button>
                  </span>
                }
                @if (ebenenWahl().length) {
                  <select [attr.aria-label]="'Let ' + k.name + ' edit a layer'" [disabled]="laeuft()"
                          (change)="ebeneDazu(k, $any($event.target))">
                    <option value="">edits layer…</option>
                    @for (l of ebenenWahl(); track l.id) {
                      @if (!schreibtIn(k, l.id)) {
                        <option [value]="l.id">{{ l.name }}</option>
                      }
                    }
                  </select>
                }
              </span>
              @if (gewaehlt() && !istMitglied(k)) {
                <button type="button" (click)="kontoAufnehmen(k)">Add to this campaign</button>
              }
            </li>
          }
        </ul>
      </section>
    }
    </ng-template>

    <ng-template #anlegen>
      <form class="dazunehmen" (ngSubmit)="kampagneAnlegen()">
        <label>
          <span>Name</span>
          <input name="kname" placeholder="e.g. Aus Nebel wacht" [(ngModel)]="kampagneName" />
        </label>
        <label class="haken">
          <input type="checkbox" name="leiten" [(ngModel)]="selbstLeiten" />
          <span>I lead it (gm)</span>
        </label>
        <button type="submit" class="pri" [disabled]="!kampagneName.trim() || laeuft()">
          Create campaign
        </button>
      </form>
    </ng-template>
  `,
  styleUrl: './verwaltung.scss',
})
export class Verwaltung {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  /** Die Zahl der Ebenen in der Kopfleiste folgt dem Schalten hier (T-143). */
  protected readonly stapel = inject(Stapel);

  protected readonly rollen = TABLE_ROLES;
  protected readonly rollenText = ROLLEN;

  protected readonly kampagnen = signal<Kampagnen | null>(null);
  protected readonly gewaehlt = signal<string | null>(null);
  protected readonly mitglieder = signal<Mitglieder | null>(null);
  protected readonly einladungen = signal<Einladung[]>([]);
  protected readonly konten = signal<Konto[]>([]);
  /** Die Ebenen, die die Verwaltung einem Konto zuteilen kann (T-098) —
   *  ohne Gruppen: in einer Gruppe liegt nichts. */
  protected readonly ebenenWahl = signal<{ id: string; name: string }[]>([]);
  protected readonly fehler = signal<string | null>(null);
  protected readonly laeuft = signal(false);
  protected readonly link = signal<string | null>(null);
  protected readonly kopiert = signal(false);

  protected kontoName = '';
  /** **Vorschläge beim Dazunehmen** (REQ-241): vom Server, je Tastendruck nur die letzte Antwort. */
  protected readonly kontoVorschlaege = signal<{ id: string; name: string }[]>([]);
  private kontoFrage = 0;
  protected kontoRolle: TableRole = 'player';
  protected kampagneName = '';
  protected selbstLeiten = true;
  protected neu: { role: TableRole; actorId: string; uses: number; days: number; label: string } = {
    role: 'player',
    actorId: '',
    uses: 1,
    days: 7,
    label: '',
  };

  protected readonly einladungenHier = computed(() => {
    const c = this.gewaehlt();
    return this.einladungen().filter((i) => i.campaignId === c);
  });

  protected readonly standText = computed(() => {
    const m = this.mitglieder();
    if (this.kampagnen()?.isAdmin) return 'You are the admin of this installation';
    if (m?.may === 'manage') return 'You lead this campaign';
    if (m?.may === 'see') return 'You co-lead this campaign — read only';
    return '';
  });

  /** Welche Reiter es gibt — ohne Kampagnenartikel nur Übersicht und Mitglieder. */
  protected readonly reiterListe = computed(() => {
    const da = !!this.mitglieder()?.campaign.exists;
    return REITER.filter((r) => da || !r.artikel);
  });
  /** Der offene Reiter: `?tab=`, sonst die Übersicht. Ein alter Link ohne
   *  Reiter landet so dort, wo die Seite anfängt. */
  protected readonly reiter = computed(() => {
    const w = this.tabParam();
    return this.reiterListe().some((r) => r.id === w) ? w! : 'overview';
  });
  protected readonly reiterName = computed(() => REITER.find((r) => r.id === this.reiter())?.label ?? '');
  private readonly tabParam = signal<string | null>(null);
  protected zeigeReiter(id: string): void {
    this.tabParam.set(id);
    void this.router.navigate([], { queryParams: { tab: id }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  /** „Change" an einer Entscheidung (T-141): in ihren Reiter, bei einer Regel an ihr System, sobald es geladen ist. */
  protected entscheidungAendern(ort: Aenderungsort): void {
    this.zeigeReiter(ort.tab);
    if (ort.anchor) springeZu(ort.anchor);
  }

  protected readonly mehrere = computed(() => (this.kampagnen()?.campaigns.length ?? 0) > 1);

  /** Ob die gezeigte Kampagne eine andere ist als die laufende in der Kopfleiste (T-411). */
  protected readonly nichtLaufend = computed(() => {
    const l = this.stapel.laufend()?.id;
    return !!l && !!this.gewaehlt() && this.gewaehlt() !== l;
  });

  /** Eine Methode und kein `computed`: `neu` ist ein gewöhnliches Objekt
   *  hinter `ngModel`, ein Signal sähe seine Änderungen nicht. */
  protected einladungsText(): string {
    const n = this.neu;
    const wie = n.uses === 0 ? 'any number of times' : n.uses === 1 ? 'once' : `${n.uses} times`;
    const bis =
      n.days === 0 ? 'with no end date' : `valid for ${n.days} day${n.days === 1 ? '' : 's'}`;
    return `The link creates an account with a password, ${bis}, used ${wie}.`;
  }

  constructor() {
    void this.laden(this.route.snapshot.queryParamMap.get('c'));
    this.route.queryParamMap.subscribe((q) => this.tabParam.set(q.get('tab')));
    /* **Dem Wechsel in der Kopfleiste folgen** (T-411): zeigte die Seite
       die bisher laufende Kampagne, zeigt sie danach die neue. Wer hier
       bewusst eine andere gewählt hat, bleibt bei ihr — dann sagt die
       Übersicht, dass sie nicht läuft. */
    let vorher = this.stapel.laufend()?.id ?? null;
    effect(() => {
      const jetzt = this.stapel.laufend()?.id ?? null;
      untracked(() => {
        const war = vorher;
        vorher = jetzt;
        if (!jetzt || !war || jetzt === war || this.gewaehlt() !== war) return;
        if (!this.kampagnen()?.campaigns.some((c) => c.id === jetzt)) return;
        void this.waehlen(jetzt);
      });
    });
  }

  /** Ob dieses Konto in diese Kampagne wechseln darf (T-496): mit Rolle, die Verwaltung jede. */
  protected waehlbar(id: string): boolean {
    return this.stapel.kampagnen().some((c) => c.id === id);
  }

  /** In die gezeigte Kampagne wechseln — dasselbe wie die Wahl in der Kopfleiste (T-143, T-411, seit T-496 je Konto). */
  protected async laufendMachen(id: string): Promise<void> {
    await this.tun(() => this.stapel.wechseln(id));
  }

  /** Die Sicht dieses Mitglieds einnehmen (REQ-241) und dorthin, wo man
   *  am ehesten etwas vermisst: ins Kompendium. */
  protected async sichtEinnehmen(p: Mitglied): Promise<void> {
    await this.session.viewAsUser(p.id);
    await this.router.navigateByUrl('/compendium');
  }

  /** Wer sich selbst nicht ändert: eine Leitung, die sich zum Zuschauer
   *  macht, hat sich ausgesperrt — der Server weist es ohnehin ab. */
  protected aenderbar(p: Mitglied): boolean {
    return this.mitglieder()?.may === 'manage' && (!p.self || this.kampagnen()?.isAdmin === true);
  }

  protected freieFiguren(p: Mitglied): { id: string; name: string }[] {
    const hat = new Set(p.actors.map((a) => a.id));
    return (this.mitglieder()?.characters ?? []).filter((c) => !hat.has(c.id));
  }

  protected istMitglied(k: Konto): boolean {
    return (this.mitglieder()?.members ?? []).some((m) => m.id === k.id);
  }

  protected figurenText(k: Konto): string {
    return k.actors.map((a) => a.name ?? a.id).join(', ');
  }

  protected nutzungen(i: Einladung): string {
    if (i.usesLeft == null) return 'unlimited uses';
    return `${i.usesLeft} use${i.usesLeft === 1 ? '' : 's'} left`;
  }

  protected ablauf(i: Einladung): string {
    if (!i.expiresAt) return 'no end date';
    const d = new Date(i.expiresAt);
    return `${d.getTime() < Date.now() ? 'expired' : 'until'} ${d.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })}`;
  }

  /** Die Kampagne als Datei herunterladen (T-077) — unabhängig von den
   *  Sicherungen des Servers. Was hineingeht, sagt der Server (`ausfuhr.ts`). */
  protected async ausfuehren(): Promise<void> {
    const c = this.gewaehlt();
    if (!c) return;
    await this.tun(async () => {
      const { blob, name } = await this.api.exportCampaign(c);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    });
  }

  private async tun(was: () => Promise<unknown>): Promise<boolean> {
    this.fehler.set(null);
    this.laeuft.set(true);
    try {
      await was();
      return true;
    } catch (error) {
      this.fehler.set(error instanceof ApiError ? error.message : 'Could not reach the server.');
      return false;
    } finally {
      this.laeuft.set(false);
    }
  }

  private async laden(wunsch: string | null): Promise<void> {
    await this.tun(async () => {
      const k = await this.api.campaigns();
      this.kampagnen.set(k);
      const ids = k.campaigns.map((c) => c.id);
      /* Ohne Wunsch die laufende Kampagne (T-411) — die alphabetisch
         erste war oft eine andere als die in der Kopfleiste. */
      const lauft = k.current?.id;
      const c = wunsch && ids.includes(wunsch) ? wunsch : lauft && ids.includes(lauft) ? lauft : (ids[0] ?? null);
      this.gewaehlt.set(c);
      await Promise.all([this.ladeKampagne(), k.isAdmin ? this.ladeKonten() : Promise.resolve()]);
    });
  }

  private async ladeKampagne(): Promise<void> {
    const c = this.gewaehlt();
    if (!c) {
      this.mitglieder.set(null);
      return;
    }
    const [m, e] = await Promise.all([this.api.members(c), this.api.invites()]);
    this.mitglieder.set(m);
    this.einladungen.set(e);
  }

  private async ladeKonten(): Promise<void> {
    const c = this.gewaehlt();
    const [konten, ebenen] = await Promise.all([
      this.api.users(),
      c ? this.api.campaignLayers(c).catch(() => null) : Promise.resolve(null),
    ]);
    this.konten.set(konten);
    this.ebenenWahl.set(
      (ebenen?.layers ?? [])
        .filter((l) => l.kind !== 'group')
        .map((l) => ({ id: l.id, name: l.name }))
        .sort((a, b) => a.name.localeCompare(b.name, 'de')),
    );
  }

  protected schreibtIn(k: Konto, layer: string): boolean {
    return (k.layers ?? []).some((l) => l.id === layer);
  }

  /** Ein Konto in einer Ebene schreiben lassen (T-098). */
  protected async ebeneDazu(k: Konto, wahl: HTMLSelectElement): Promise<void> {
    const layer = wahl.value;
    wahl.value = '';
    if (!layer) return;
    await this.tun(() => this.api.addLayerEditor(layer, { user: k.id }));
    await this.tun(() => this.ladeKonten());
  }

  protected async ebeneWeg(k: Konto, layer: string): Promise<void> {
    await this.tun(() => this.api.dropLayerEditor(layer, k.id));
    await this.tun(() => this.ladeKonten());
  }

  private async neuLaden(): Promise<void> {
    await this.ladeKampagne();
    if (this.kampagnen()?.isAdmin) await this.ladeKonten();
  }

  protected async waehlen(id: string): Promise<void> {
    this.gewaehlt.set(id);
    this.link.set(null);
    void this.router.navigate([], { queryParams: { c: id }, queryParamsHandling: 'merge', replaceUrl: true });
    await this.tun(() => this.ladeKampagne());
  }

  protected async rolleSetzen(p: Mitglied, role: TableRole): Promise<void> {
    const c = this.gewaehlt();
    if (!c) return;
    await this.tun(() => this.api.setRole(c, p.id, role));
    await this.tun(() => this.neuLaden());
    /* Die eigene Rolle (Verwaltung) ändert, was die Kopfleiste zeigt. */
    if (p.self) await this.session.load(true);
  }

  protected async entfernen(p: Mitglied): Promise<void> {
    const c = this.gewaehlt();
    if (!c) return;
    if (!confirm(`Remove ${p.name} from ${this.mitglieder()?.campaign.name}? The account stays.`))
      return;
    await this.tun(() => this.api.removeMember(c, p.id));
    await this.tun(() => this.neuLaden());
  }

  protected async figurDazu(p: Mitglied, id: string): Promise<void> {
    const c = this.gewaehlt();
    if (!c || !id) return;
    await this.tun(() => this.api.setActors(c, p.id, [...p.actors.map((a) => a.id), id]));
    await this.tun(() => this.neuLaden());
  }

  protected async figurWeg(p: Mitglied, id: string): Promise<void> {
    const c = this.gewaehlt();
    if (!c) return;
    await this.tun(() =>
      this.api.setActors(
        c,
        p.id,
        p.actors.map((a) => a.id).filter((x) => x !== id),
      ),
    );
    await this.tun(() => this.neuLaden());
  }

  protected async kontenVorschlagen(text: string): Promise<void> {
    const c = this.gewaehlt();
    const q = text.trim();
    const nr = ++this.kontoFrage;
    if (!c || q.length < 2) {
      this.kontoVorschlaege.set([]);
      return;
    }
    try {
      const r = await this.api.suggestMembers(c, q);
      if (nr === this.kontoFrage) this.kontoVorschlaege.set(r.accounts);
    } catch {
      if (nr === this.kontoFrage) this.kontoVorschlaege.set([]);
    }
  }

  protected async kontoDazu(): Promise<void> {
    const c = this.gewaehlt();
    if (!c || !this.kontoName.trim()) return;
    if (
      await this.tun(() => this.api.addMember(c, { name: this.kontoName.trim() }, this.kontoRolle))
    ) {
      this.kontoName = '';
    }
    await this.tun(() => this.neuLaden());
  }

  protected async kontoAufnehmen(k: Konto): Promise<void> {
    const c = this.gewaehlt();
    if (!c) return;
    await this.tun(() => this.api.addMember(c, { user: k.id }, 'player'));
    await this.tun(() => this.neuLaden());
  }

  protected async einladen(): Promise<void> {
    const c = this.gewaehlt();
    if (!c) return;
    this.kopiert.set(false);
    await this.tun(async () => {
      const { code } = await this.api.createInvite({
        campaignId: c,
        role: this.neu.role,
        actorId: this.neu.actorId || undefined,
        label: this.neu.label.trim() || undefined,
        uses: this.neu.uses || undefined,
        days: this.neu.days || undefined,
      });
      /* Der Link führt auf die Anmeldung, die mit dem Code die
         Registrierung zeigt. Er steht nur jetzt da. */
      this.link.set(`${location.origin}/login?invite=${encodeURIComponent(code)}`);
      this.neu.label = '';
      this.einladungen.set(await this.api.invites());
    });
  }

  protected async kopieren(l: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(l);
      this.kopiert.set(true);
    } catch {
      this.fehler.set('Copying is blocked here — select the link and copy it by hand.');
    }
  }

  protected async widerrufen(i: Einladung): Promise<void> {
    await this.tun(() => this.api.dropInvite(i.handle));
    await this.tun(async () => this.einladungen.set(await this.api.invites()));
  }

  protected async kampagneAnlegen(): Promise<void> {
    const name = this.kampagneName.trim();
    if (!name) return;
    let id: string | null = null;
    const ok = await this.tun(async () => {
      id = (await this.api.createCampaign(name, this.selbstLeiten)).id;
    });
    if (!ok) return;
    this.kampagneName = '';
    if (this.selbstLeiten) await this.session.load(true);
    /* Die Kopfleiste bietet sie gleich zum Wechseln an (T-411), nicht erst nach dem Neuladen. */
    void this.stapel.laden();
    if (id) void this.router.navigate([], { queryParams: { c: id }, queryParamsHandling: 'merge', replaceUrl: true });
    await this.laden(id);
  }
}
