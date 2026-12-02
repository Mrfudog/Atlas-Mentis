/**
 * **Die Aufnahme einer Sitzung** (REQ-196): die Leitung nimmt im
 * Browser auf, und der Ton wandert **stückweise** an den Server — alle
 * paar Sekunden ein Stück, damit ein abgestürzter Tab oder ein Netzloch
 * höchstens das letzte Stück kostet.
 *
 * Eine Aufnahme besteht aus **Abschnitten** (`segments`): jeder Lauf eines
 * `MediaRecorder` ist einer. Ein WebM-Strom trägt seinen Kopf nur im ersten
 * Stück, also ist ein Abschnitt eine Datei, und ein Neuladen fängt einen
 * neuen Abschnitt an, statt Stücke zweier Ströme aneinanderzuhängen. Die
 * Stücke eines Abschnitts kommen **lückenlos in Reihenfolge**: was schon
 * da ist, ist ein harmloses Doppel (die Antwort ging verloren), was eine
 * Lücke liesse, wird abgewiesen und sagt, welches Stück erwartet wird.
 *
 * Hier steht nur die Rechnung, ohne Dateisystem — der Server
 * (`apps/server/src/aufnahme.ts`) und die Oberfläche lesen dieselbe.
 */

export type RecordingState = 'recording' | 'paused' | 'ended';

export interface RecordingSegment {
  /** Laufende Nummer ab 0 — zugleich der Dateiname `seg-<n>.webm`. */
  n: number;
  /** Wie viele Stücke angenommen sind; das nächste trägt diese Nummer. */
  chunks: number;
  bytes: number;
  /** Aufgenommene Zeit dieses Abschnitts ohne Pausen, in ms (vom Gerät). */
  ms: number;
  mime: string;
  startedAt: string;
}

export interface Recording {
  id: string;
  campaign: string | null;
  session: string;
  sessionName: string;
  state: RecordingState;
  startedAt: string;
  startedBy: string;
  endedAt: string | null;
  updatedAt: string;
  segments: RecordingSegment[];
}

/** Was mit einem eingehenden Stück geschieht. */
export type ChunkDecision =
  | { kind: 'append' }
  /** Schon da — die Antwort ging verloren, das Gerät schickt es noch einmal. */
  | { kind: 'duplicate' }
  /** Es fehlt etwas davor: `expected` ist die Nummer, die kommen muss. */
  | { kind: 'gap'; expected: number }
  /** Den Abschnitt gibt es nicht (und er ist nicht der nächste). */
  | { kind: 'no-segment'; next: number }
  /** Die Aufnahme ist beendet; es kommt nichts mehr dazu. */
  | { kind: 'ended' };

/**
 * Darf Stück `seq` an Abschnitt `seg`? Ein Abschnitt entsteht mit seinem
 * ersten Stück (`seg` = Zahl der Abschnitte, `seq` = 0).
 */
export function chunkDecision(rec: Pick<Recording, 'state' | 'segments'>, seg: number, seq: number): ChunkDecision {
  if (!Number.isInteger(seg) || !Number.isInteger(seq) || seg < 0 || seq < 0) return { kind: 'no-segment', next: rec.segments.length };
  const abschnitt = rec.segments.find((s) => s.n === seg);
  if (!abschnitt) {
    if (rec.state === 'ended') return { kind: 'ended' };
    if (seg !== rec.segments.length) return { kind: 'no-segment', next: rec.segments.length };
    return seq === 0 ? { kind: 'append' } : { kind: 'gap', expected: 0 };
  }
  if (seq < abschnitt.chunks) return { kind: 'duplicate' };
  /* Nachzügler nach „Beenden" nimmt der Server noch an: die Stücke lagen
     schon im Gerät, als die Leitung beendete, und gehören zur Aufnahme. */
  if (seq > abschnitt.chunks) return { kind: 'gap', expected: abschnitt.chunks };
  return { kind: 'append' };
}

/** Die aufgenommene Zeit aller Abschnitte in ms. */
export function recordingMs(rec: Pick<Recording, 'segments'>): number {
  return rec.segments.reduce((s, a) => s + (Number.isFinite(a.ms) ? Math.max(0, a.ms) : 0), 0);
}

/** Die Grösse aller Abschnitte in Bytes. */
export function recordingBytes(rec: Pick<Recording, 'segments'>): number {
  return rec.segments.reduce((s, a) => s + a.bytes, 0);
}

/** `1:02:03` bzw. `2:03` — für Laufzeit und Liste. */
export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sek = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sek}` : `${m}:${sek}`;
}

/**
 * Welche Zustandswechsel gelten: aufnehmen ↔ pausieren, beide → beenden.
 * Beendet ist beendet — eine neue Aufnahme ist eine neue.
 */
export function stateChangeAllowed(from: RecordingState, to: RecordingState): boolean {
  if (from === 'ended') return false;
  return to === 'recording' || to === 'paused' || to === 'ended';
}
