import { Component, computed, inject, signal } from '@angular/core';
import { formatDuration, recordingBytes, recordingMs, type Recording } from '@nw/model';
import { Api } from '../kern/api';
import { Aufnahme } from '../kern/aufnahme';

/**
 * **Die Aufnahme in Play** (REQ-196): steht in der Leiste jeder
 * Play-Seite. Die Leitung wählt Sitzung und Mikrofon (die Telefonspinne),
 * startet, pausiert und beendet; sie sieht Laufzeit, Pegel, die Wachsperre
 * und wie viele Stücke noch hochgehen. Alle anderen am Tisch sehen nur
 * „This session is being recorded" — und keine Datei.
 */
@Component({
  selector: 'nw-aufnahme-leiste',
  template: `
    @if (a.aktiv(); as rec) {
      @if (!a.leitet()) {
        <p class="hinweis-alle" role="status" data-testid="recording-banner">
          <span class="punkt" [class.pause]="rec.state === 'paused'" aria-hidden="true"></span>
          {{ rec.state === 'paused' ? 'Recording paused' : 'This session is being recorded' }}
          <small>· {{ rec.sessionName }} · since {{ seit(rec.startedAt) }}</small>
        </p>
      }
    }
    @if (a.leitet()) {
      <section class="aufnahme" aria-label="Session recording" [class.laeuft]="a.lokal() === 'nimmt'">
        @switch (a.lokal()) {
          @case ('nimmt') {
            <span class="punkt" aria-hidden="true"></span>
            <strong class="zeit" data-testid="recording-time">REC {{ dauer(a.laufzeitMs()) }}</strong>
            <span class="pegel" role="meter" aria-label="Input level" aria-valuemin="0" aria-valuemax="100" [attr.aria-valuenow]="pegelProzent()">
              <span [style.width.%]="pegelProzent()"></span>
            </span>
            <button type="button" (click)="a.pausieren()">Pause</button>
            <button type="button" class="stopp" (click)="beenden()">Stop</button>
          }
          @case ('pausiert') {
            <span class="punkt pause" aria-hidden="true"></span>
            <strong class="zeit" data-testid="recording-time">Paused {{ dauer(a.laufzeitMs()) }}</strong>
            <button type="button" (click)="a.weiter()">Resume</button>
            <button type="button" class="stopp" (click)="beenden()">Stop</button>
          }
          @case ('startet') {
            <span>Starting the microphone…</span>
          }
          @case ('stoppt') {
            <span>Saving the last chunks…</span>
          }
          @default {
            @if (a.verwaist()) {
              <span class="punkt pause" aria-hidden="true"></span>
              <span>A recording of <b>{{ a.aktiv()?.sessionName }}</b> is running but not on this device.</span>
              <button type="button" class="los" (click)="a.fortsetzen()">● Continue recording</button>
              <button type="button" class="stopp" (click)="beenden()">Stop</button>
            } @else if (a.aktiv()?.state === 'paused') {
              <span class="punkt pause" aria-hidden="true"></span>
              <span>The recording of <b>{{ a.aktiv()?.sessionName }}</b> is paused.</span>
              <button type="button" class="los" (click)="a.fortsetzen()">● Resume recording</button>
              <button type="button" class="stopp" (click)="beenden()">Stop</button>
            } @else {
              <button type="button" class="los" (click)="aufklappen()" [attr.aria-expanded]="offen()">● Record session</button>
            }
          }
        }
        @if (a.offen() > 0) {
          <small class="warte" data-testid="recording-pending">{{ a.offen() }} chunk(s) waiting to upload</small>
        }
        @if (a.lokal() === 'nimmt' && a.wachsperre() !== 'an') {
          <small class="warte" title="Without the wake lock the screen may lock and the browser may stop recording.">
            Screen may lock — keep this tab in front and the device plugged in.
          </small>
        }
        <button type="button" class="klein" (click)="listeZeigen()" [attr.aria-expanded]="liste() !== null">Recordings</button>
      </section>

      @if (offen() && a.lokal() === 'aus' && !a.aktiv()) {
        <form class="start" (submit)="$event.preventDefault(); starten()" aria-label="Start recording">
          <label>
            Session
            <select [value]="sitzung()" (change)="sitzung.set($any($event.target).value)" required>
              @for (s of sitzungen(); track s.id) {
                <option [value]="s.id" [selected]="s.id === sitzung()">{{ s.name }}</option>
              }
            </select>
          </label>
          <label>
            Microphone
            <select [value]="a.geraet()" (change)="a.waehle($any($event.target).value)">
              <option value="">Default microphone</option>
              @for (g of a.geraete(); track g.id) {
                <option [value]="g.id" [selected]="g.id === a.geraet()">{{ g.label }}</option>
              }
            </select>
          </label>
          <button type="button" class="klein" (click)="a.geraeteLaden(true)" title="Ask for microphone access so the devices show their names">Find microphones</button>
          <button type="submit" class="los" [disabled]="!sitzung()">● Start recording</button>
          <p class="info">
            Everyone at the table sees that the session is recorded. Audio goes to the server every {{ stueckS }} s; if the tab
            crashes, reopen Play and recording continues. Only the GM can download it.
          </p>
        </form>
      }

      @if (a.fehler(); as f) {
        <p class="fehler" role="alert">{{ f }}</p>
      }
      @if (a.hinweis(); as h) {
        <p class="info" role="status">{{ h }}</p>
      }

      @if (liste(); as l) {
        <div class="liste" aria-label="Recordings">
          @for (r of l; track r.id) {
            <div class="zeile">
              <span>{{ r.sessionName }} · {{ r.startedAt.slice(0, 16).replace('T', ' ') }} · {{ dauer(ms(r)) }} · {{ mb(r) }} MB · {{ r.state }}</span>
              @for (s of r.segments; track s.n) {
                <a [href]="segmentUrl(r, s.n)" download>Part {{ s.n + 1 }}</a>
              }
              @if (r.state === 'ended') {
                <button type="button" class="klein" (click)="loeschen(r)">Delete</button>
              }
            </div>
          } @empty {
            <p class="info">No recordings yet.</p>
          }
        </div>
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .aufnahme,
    .start,
    .hinweis-alle {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.35rem 0.6rem;
      margin: 0 0 0.5rem;
    }
    .hinweis-alle {
      padding: 0.35rem 0.6rem;
      border: 1px solid var(--line);
      border-radius: 6px;
      background: var(--chip);
      font-weight: 600;
    }
    .punkt {
      width: 0.7rem;
      height: 0.7rem;
      border-radius: 50%;
      background: #c0392b;
      animation: blink 1.2s infinite;
    }
    .punkt.pause {
      background: var(--muted, #888);
      animation: none;
    }
    @keyframes blink {
      50% {
        opacity: 0.3;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .punkt {
        animation: none;
      }
    }
    .zeit {
      font-variant-numeric: tabular-nums;
    }
    .pegel {
      display: inline-block;
      width: 6rem;
      height: 0.5rem;
      border: 1px solid var(--line);
      border-radius: 3px;
      overflow: hidden;
    }
    .pegel span {
      display: block;
      height: 100%;
      background: var(--accent, #2e7d32);
      transition: width 80ms linear;
    }
    button.los {
      font-weight: 700;
    }
    .warte,
    .info {
      color: var(--muted, #666);
    }
    .info {
      flex-basis: 100%;
      margin: 0;
      font-size: 0.85em;
    }
    .fehler {
      color: var(--danger, #b00020);
      margin: 0 0 0.5rem;
    }
    .liste {
      margin: 0 0 0.75rem;
    }
    .zeile {
      display: flex;
      flex-wrap: wrap;
      gap: 0.3rem 0.6rem;
      align-items: center;
      padding: 0.25rem 0;
      border-bottom: 1px dotted var(--line);
    }
    select {
      max-width: 14rem;
    }
  `,
})
export class AufnahmeLeiste {
  protected readonly a = inject(Aufnahme);
  private readonly api = inject(Api);

  protected readonly offen = signal(false);
  protected readonly sitzungen = signal<{ id: string; name: string }[]>([]);
  protected readonly sitzung = signal('');
  protected readonly liste = signal<Recording[] | null>(null);
  protected readonly stueckS = 10;
  protected readonly pegelProzent = computed(() => Math.round(this.a.pegel() * 100));

  constructor() {
    void this.a.brauche();
  }

  /** Erst beim Aufklappen: Sitzungen und Mikrofone fragt nur, wer aufnehmen will. */
  protected aufklappen(): void {
    this.offen.set(!this.offen());
    if (this.offen() && !this.sitzungen().length) void this.vorbereiten();
  }

  private async vorbereiten(): Promise<void> {
    try {
      const t = await this.api.play();
      this.sitzungen.set(t.sessions.map((s) => ({ id: s.id, name: s.name })));
      this.sitzung.set(t.session ?? t.sessions[0]?.id ?? '');
    } catch {
      /* ohne Liste: die Leitung wählt auf der Seite */
    }
    await this.a.geraeteLaden(false);
  }

  protected async starten(): Promise<void> {
    if (!this.sitzung()) return;
    await this.a.starten(this.sitzung());
    if (this.a.lokal() === 'nimmt') this.offen.set(false);
  }

  protected async beenden(): Promise<void> {
    if (!confirm('Stop the recording? You can start a new one afterwards, but this one is closed.')) return;
    await this.a.beenden();
    if (this.liste()) await this.listeLaden();
  }

  protected async listeZeigen(): Promise<void> {
    if (this.liste()) this.liste.set(null);
    else await this.listeLaden();
  }

  private async listeLaden(): Promise<void> {
    this.liste.set((await this.api.recordings()).recordings);
  }

  protected async loeschen(r: Recording): Promise<void> {
    if (!confirm(`Delete the recording of ${r.sessionName} (${this.dauer(this.ms(r))})? The audio cannot be restored.`)) return;
    await this.api.deleteRecording(r.id);
    await this.listeLaden();
  }

  protected segmentUrl(r: Recording, n: number): string {
    return this.api.recordingSegmentUrl(r.id, n);
  }
  protected dauer(ms: number): string {
    return formatDuration(ms);
  }
  protected ms(r: Recording): number {
    return recordingMs(r);
  }
  protected mb(r: Recording): string {
    return (recordingBytes(r) / 1024 / 1024).toFixed(1);
  }
  protected seit(iso: string): string {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
}
