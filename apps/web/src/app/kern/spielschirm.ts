import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { Api, type PlayDashboards } from './api';
import { Stapel } from './stapel';

/**
 * **Was Play zeigt** (D106, REQ-409 vorgeschlagen): die Dashboards, die
 * die aufgeschalteten Ebenen der laufenden Kampagne bringen. Einmal je
 * Kampagne und Stapelstand geholt (P2) — die Leiste steht auf mehreren
 * Seiten (Play, Crafting, Boards, Maps, Holdings), und ein Wechsel
 * zwischen ihnen fragt nicht neu. Ändert sich der Stapel (Häkchen im
 * Popup, Live-Kanal), zählt `Stapel.stand` weiter, und es wird neu geholt.
 */
@Injectable({ providedIn: 'root' })
export class Spielschirm {
  private readonly api = inject(Api);
  private readonly stapel = inject(Stapel);
  private readonly _da = signal<PlayDashboards | null>(null);
  private readonly _fehler = signal<string | null>(null);
  readonly da = this._da.asReadonly();
  readonly fehler = this._fehler.asReadonly();
  /** Für welchen Stand zuletzt geholt wurde — je Stand einmal. */
  private geholtFuer: string | null = null;
  private readonly gebraucht = signal(false);

  constructor() {
    /* Erst holen, wenn die laufende Kampagne feststeht: vorher hiesse die
       Antwort „keine Kampagne", und nach dem Laden fragte die Leiste ein
       zweites Mal (abrufe.spec.ts). Ohne Kampagne steht nur der Tisch da. */
    effect(() => {
      if (!this.gebraucht()) return;
      const id = this.stapel.laufend()?.id;
      if (!id) return;
      const k = `${id}:${this.stapel.stand()}`;
      if (k === untracked(() => this.geholtFuer)) return;
      this.geholtFuer = k;
      void this.hole();
    });
  }

  /** Von der Leiste gerufen: holt beim ersten Mal, danach nur bei neuem Stand. */
  brauche(): void {
    this.gebraucht.set(true);
  }

  private async hole(): Promise<void> {
    try {
      this._da.set(await this.api.playDashboards());
      this._fehler.set(null);
    } catch (e) {
      this._fehler.set(e instanceof Error ? e.message : String(e));
    }
  }
}
