/**
 * **Kein Klick geht still verloren** (#540): solange das Inventar schreibt
 * und neu lädt, warf `schreiben()` jeden weiteren Klick ohne Wort weg — am
 * Tisch mit einem langsamen Server hiess das „Ablegen geht nicht mehr“.
 * Die Wache sagt jetzt, dass sie beschäftigt ist, und zeigt es an.
 */

import { describe, expect, it } from 'vitest';
import { BUSY_TEXT, Schreibwache } from '../src/app/artikel/schreibwache';

describe('Schreibwache (#540)', () => {
  it('runs a write and shows that it is saving meanwhile', async () => {
    const w = new Schreibwache();
    let lass!: () => void;
    const lauf = w.fuehre(() => new Promise<void>((r) => (lass = r)));
    expect(w.laeuft()).toBe(true);
    lass();
    expect(await lauf).toBe(true);
    expect(w.laeuft()).toBe(false);
  });

  it('refuses a second write while one runs and says so', async () => {
    const w = new Schreibwache();
    const meldungen: string[] = [];
    let lass!: () => void;
    const erste = w.fuehre(() => new Promise<void>((r) => (lass = r)));
    let zweiteLief = false;
    const zweite = await w.fuehre(async () => {
      zweiteLief = true;
    }, (m) => meldungen.push(m));
    expect(zweite).toBe(false);
    expect(zweiteLief).toBe(false);
    expect(meldungen).toEqual([BUSY_TEXT]);
    lass();
    await erste;
    /* Danach geht es wieder. */
    expect(await w.fuehre(async () => undefined)).toBe(true);
  });

  it('frees itself when the write fails', async () => {
    const w = new Schreibwache();
    await expect(w.fuehre(async () => Promise.reject(new Error('409')))).rejects.toThrow('409');
    expect(w.laeuft()).toBe(false);
  });
});
