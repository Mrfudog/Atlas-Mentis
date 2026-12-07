import { signal } from '@angular/core';

/** Was ein Klick während des Speicherns sagt (#540). */
export const BUSY_TEXT = 'Still saving the last change — try again in a moment.';

/**
 * **Eine Schreibwache** (#540): ein Schreiben nach dem anderen, und was
 * dazwischen kommt, wird gesagt statt still verworfen. Das Inventar schrieb
 * und lud danach neu; dazwischen ging jeder Klick (Ablegen, Ausrüsten,
 * Verschieben) ohne Meldung verloren — bei einem Server, der Sekunden
 * brauchte, sah das aus wie „geht nicht mehr“. Eine Warteschlange, die den
 * Klick später anwendet, gibt es bewusst nicht: er wäre auf dem alten Stand
 * gerechnet und käme als Konflikt zurück.
 */
export class Schreibwache {
  /** Läuft gerade ein Schreiben? Die Oberfläche zeigt dann „Saving…“. */
  readonly laeuft = signal(false);

  /** Führt `lauf` aus, wenn nichts läuft; sonst `false` und die Meldung an `melde`. */
  async fuehre(lauf: () => Promise<void>, melde?: (text: string) => void): Promise<boolean> {
    if (this.laeuft()) {
      melde?.(BUSY_TEXT);
      return false;
    }
    this.laeuft.set(true);
    try {
      await lauf();
      return true;
    } finally {
      this.laeuft.set(false);
    }
  }
}
