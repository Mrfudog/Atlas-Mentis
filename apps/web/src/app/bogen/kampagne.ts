import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CAMPAIGN_PART_LAYERS, partLayerId, type Entity } from '@nw/model';
import { Api, type ListenFrage, type ListenZeile } from '../kern/api';
import { KurzLink } from '../kern/kurzansicht';
import { Session } from '../kern/session';
import { Stapel } from '../kern/stapel';
import { bildAdresse } from '../artikel/bild';

/** Ein Abschnitt des Reiters: was er fragt und wie er heisst. */
interface Abschnitt {
  id: string;
  label: string;
  /** Eine oder mehrere Listenfragen; ihre Zeilen stehen zusammen. */
  fragen: ListenFrage[];
  /** Nur Zeilen, die die Figur kennt (`knownBy` an ihr oder ihrer Gruppe). */
  gewusst?: boolean;
  /** **Nur, was der Figur begegnet ist** (REQ-346): die Kampagnenebene allein
   *  zählt nicht — eine vorbereitete Person ist noch niemandem begegnet. */
  begegnet?: boolean;
}

const ABSCHNITTE: readonly Abschnitt[] = [
  /* Handouts (Die Leitung): Bilder, Karten, Briefe — Assets —, dazu Wissen
     und Artikel, die zugeteilt wurden. */
  { id: 'handouts', label: 'Handouts', fragen: [{ type: 'Asset' }, { type: 'Information', rel: ['knownBy'] }, { type: 'Knowledge', rel: ['knownBy'] }], gewusst: true },
  { id: 'sessions', label: 'Sessions', fragen: [{ type: 'Session' }] },
  { id: 'quests', label: 'Quests', fragen: [{ type: 'Quest' }] },
  /* Getroffen heisst: eine gespielte Sitzung nennt sie (`features`), oder
     die Leitung hat sie der Figur oder ihrer Gruppe gezeigt (REQ-346). Die
     Frage nach `kind: npc` liess jede Kreatur ohne Sorte weg und jede aus
     einem Abenteuerbuch herein. */
  { id: 'people', label: 'People you met', fragen: [{ type: 'Creature', notype: ['PlayerCharacter'] }], begegnet: true },
  { id: 'encounters', label: 'Encounters', fragen: [{ type: 'Encounter' }] },
  { id: 'maps', label: 'Maps', fragen: [{ type: 'Map' }] },
  { id: 'places', label: 'Places', fragen: [{ type: 'Place' }] },
];

/**
 * **Der Reiter Campaign für Spielende** (T-247, REQ-346, Element `campaign`):
 * **Was an den Tisch kam, nicht was sichtbar wäre** (REQ-346): jede Frage
 * geht mit `shared` — die Figur, ihre Gruppen und die Ebene der Kampagne.
 * Ein offenes Regelwerk oder Abenteuerbuch bringt so keine Orte, Bilder
 * und Personen mehr herein; was daraus gespielt wurde, kommt über die
 * Sitzung oder eine Freigabe (`revealedTo`).
 * Handouts (Assets wie Karten, Briefe, Bilder; Wissen, das die Figur
 * kennt), Sitzungen mit ihrem Rückblick in der Kurzansicht, Quests,
 * Personen, Begegnungen, Karten, Orte. **Gesiebt am Server**: jede
 * Abfrage geht über `GET /api/list`, die Sichtbarkeit, Stand und Stapel
 * rechnet — was hier ankommt, darf gezeigt werden (`redactEntity`), und
 * eine zweite Prüfung in der Maske gibt es nicht. Wissen zählt nur, wenn
 * es an der Figur oder ihrer Gruppe hängt (`knownBy`, ein Schritt).
 */
@Component({
  selector: 'nw-figur-kampagne',
  imports: [RouterLink, KurzLink],
  template: `
    <section class="kampagne" aria-label="Campaign">
      <nav class="abschnitte" aria-label="Campaign sections">
        @for (a of abschnitte; track a.id) {
          <button type="button" [class.an]="a.id === aktiv()" (click)="aktiv.set(a.id)">
            {{ a.label }} <small>{{ zeilen()[a.id]?.length ?? '…' }}</small>
          </button>
        }
        <small class="fuss">{{ leitung() ? 'What this character knows — as its player sees it, without what only the GM sees.' : 'Only what your character has seen or been given.' }}</small>
      </nav>
      <div class="inhalt">
        @let liste = zeilen()[aktiv()];
        @if (liste === undefined) {
          <p class="leer">Loading…</p>
        } @else if (aktiv() === 'handouts') {
          <div class="kacheln">
            @for (z of liste; track z.id) {
              <a class="kachel" [routerLink]="['/artikel', z.id]" [nwQuick]="z.id">
                @if (bild(z.image); as src) {
                  <img [src]="src" alt="" loading="lazy" />
                } @else {
                  <span class="platzhalter" aria-hidden="true">{{ marke(z) }}</span>
                }
                <span class="marke">{{ marke(z) }}</span>
                <b>{{ z.name }}</b>
              </a>
            } @empty {
              <p class="leer">No handouts yet.</p>
            }
          </div>
        } @else {
          <ul class="zeilen">
            @for (z of liste; track z.id) {
              <li><a [routerLink]="['/artikel', z.id]" [nwQuick]="z.id">{{ z.name }}</a> <small>{{ z.type }}</small></li>
            } @empty {
              <li class="leer">Nothing here yet.</li>
            }
          </ul>
        }
      </div>
    </section>
  `,
  styles: `
    .kampagne { display: grid; grid-template-columns: 14rem minmax(0, 1fr); gap: .75rem; margin: 1rem 0; }
    .abschnitte { display: flex; flex-direction: column; gap: .3rem; }
    .abschnitte button { display: flex; justify-content: space-between; min-height: 40px; text-align: left; }
    .abschnitte button.an { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); font-weight: 700; }
    small, .leer, .fuss { color: var(--dim); font-size: .85rem; }
    .kacheln { display: grid; grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr)); gap: .6rem; }
    .kachel { display: flex; flex-direction: column; gap: .2rem; padding: .5rem; border: 1px solid var(--line); border-radius: 6px; background: var(--surface); text-decoration: none; color: var(--ink); min-width: 0; }
    .kachel img, .platzhalter { width: 100%; height: 96px; object-fit: cover; border-radius: 4px; background: var(--chip); }
    .platzhalter { display: flex; align-items: center; justify-content: center; font-family: var(--caps); color: var(--dim); }
    .marke { font-size: .75rem; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--accent); }
    .kachel b { font-family: var(--caps); color: var(--heading); overflow-wrap: anywhere; }
    .zeilen { list-style: none; margin: 0; padding: 0; }
    .zeilen li { padding: .45rem 0; border-bottom: 1px solid var(--line2); }
    @media (max-width: 760px) {
      .kampagne { grid-template-columns: 1fr; }
      .abschnitte { flex-direction: row; flex-wrap: wrap; }
      .abschnitte button { flex: 1 1 9rem; }
      .kacheln { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
  `,
})
export class FigurKampagne {
  readonly artikel = input.required<Entity>();

  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly stapel = inject(Stapel);

  protected readonly abschnitte = ABSCHNITTE;
  protected readonly aktiv = signal('handouts');
  protected readonly zeilen = signal<Record<string, ListenZeile[]>>({});
  /** Die Leitung sieht mehr — der Hinweis sagt es, damit sie nicht meint, die Spielerin sähe dasselbe. */
  protected readonly leitung = this.session.leitung;

  /** Wer als „die Figur" zählt: sie selbst und ihre Gruppen. */
  private readonly traeger = computed(() => {
    const e = this.artikel();
    return new Set([e.id, ...(e.relations ?? []).filter((r) => r.type === 'memberOfParty').map((r) => r.to)]);
  });

  /** Die Ebene der laufenden Kampagne: was darin liegt, ist Kampagne und nicht Buch. */
  private readonly kampagnenEbene = computed(() => this.stapel.laufend()?.campaignLayer?.id ?? null);
  /** Dazu ihre Teilebenen Aufbau und Boards (D106): Sitzungen liegen im Aufbau. */
  private readonly teilEbenen = computed(() => {
    const id = this.stapel.laufend()?.id;
    return id ? CAMPAIGN_PART_LAYERS.map((t) => partLayerId(id, t.part)) : [];
  });

  constructor() {
    effect(() => {
      const traeger = this.traeger();
      const ebene = this.kampagnenEbene();
      const teile = this.teilEbenen();
      untracked(() => void this.laden(traeger, ebene ? [ebene, ...teile] : []));
    });
  }

  private async laden(traeger: ReadonlySet<string>, ebenen: readonly string[]): Promise<void> {
    const raus: Record<string, ListenZeile[]> = {};
    /* **In der Sicht der Figur** (REQ-346): die Leitung sähe sonst alles,
       auch was `audience: gm` trägt — der Reiter zeigt aber, was *diese
       Figur* kennt. Der Server rechnet die Sicht ihres Kontos, oder eines
       Spielers, der nur sie führt. */
    const sicht: RequestInit = this.leitung() ? { headers: { 'x-view-as': `actor:${this.artikel().id}` } } : {};
    await Promise.all(
      ABSCHNITTE.map(async (a) => {
        const shared = [...traeger, ...(a.begegnet ? [] : ebenen)];
        try {
          const listen = await Promise.all(a.fragen.map((f) => this.api.list({ limit: 60, ...f, shared }, sicht)));
          raus[a.id] = listen.flatMap((l, i) =>
            a.gewusst && a.fragen[i]!.rel?.includes('knownBy')
              ? l.rows.filter((z) => (z.rels?.['knownBy'] ?? []).some((t) => traeger.has(t)))
              : l.rows,
          );
        } catch {
          raus[a.id] = [];
        }
      }),
    );
    this.zeilen.set(raus);
  }

  protected marke(z: ListenZeile): string {
    if (z.type === 'Asset') return 'Image';
    return z.type === 'Information' || z.type === 'Knowledge' ? 'Knowledge' : z.type;
  }

  protected bild(wert: string | undefined): string | null {
    return wert ? bildAdresse(wert, 'thumb') : null;
  }
}
