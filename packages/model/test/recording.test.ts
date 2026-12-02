/** Die Rechnung der Sitzungsaufnahme (REQ-196): Reihenfolge, Doppel, Lücke, Dauer. */
import { describe, expect, it } from 'vitest';
import { chunkDecision, formatDuration, recordingBytes, recordingMs, stateChangeAllowed, type RecordingSegment } from '../src/recording.js';

const abschnitt = (n: number, chunks: number, ms = 10_000, bytes = 100): RecordingSegment => ({ n, chunks, bytes, ms, mime: 'audio/webm', startedAt: '2026-12-03T18:00:00Z' });

describe('chunkDecision', () => {
  it('nimmt das erste Stück des ersten Abschnitts', () => {
    expect(chunkDecision({ state: 'recording', segments: [] }, 0, 0)).toEqual({ kind: 'append' });
  });
  it('ein neuer Abschnitt fängt bei Stück 0 an', () => {
    expect(chunkDecision({ state: 'recording', segments: [] }, 0, 1)).toEqual({ kind: 'gap', expected: 0 });
  });
  it('nur der nächste Abschnitt darf neu sein', () => {
    expect(chunkDecision({ state: 'recording', segments: [abschnitt(0, 3)] }, 2, 0)).toEqual({ kind: 'no-segment', next: 1 });
    expect(chunkDecision({ state: 'recording', segments: [abschnitt(0, 3)] }, 1, 0)).toEqual({ kind: 'append' });
  });
  it('ein schon angenommenes Stück ist ein Doppel', () => {
    expect(chunkDecision({ state: 'recording', segments: [abschnitt(0, 3)] }, 0, 2)).toEqual({ kind: 'duplicate' });
    expect(chunkDecision({ state: 'recording', segments: [abschnitt(0, 3)] }, 0, 0)).toEqual({ kind: 'duplicate' });
  });
  it('eine Lücke nennt das erwartete Stück', () => {
    expect(chunkDecision({ state: 'recording', segments: [abschnitt(0, 3)] }, 0, 5)).toEqual({ kind: 'gap', expected: 3 });
  });
  it('das nächste Stück wird angehängt — auch pausiert und als Nachzügler nach dem Beenden', () => {
    expect(chunkDecision({ state: 'paused', segments: [abschnitt(0, 3)] }, 0, 3)).toEqual({ kind: 'append' });
    expect(chunkDecision({ state: 'ended', segments: [abschnitt(0, 3)] }, 0, 3)).toEqual({ kind: 'append' });
  });
  it('nach dem Beenden kein neuer Abschnitt', () => {
    expect(chunkDecision({ state: 'ended', segments: [abschnitt(0, 3)] }, 1, 0)).toEqual({ kind: 'ended' });
  });
  it('Unsinn ist kein Abschnitt', () => {
    expect(chunkDecision({ state: 'recording', segments: [] }, -1, 0).kind).toBe('no-segment');
    expect(chunkDecision({ state: 'recording', segments: [] }, Number.NaN, 0).kind).toBe('no-segment');
    expect(chunkDecision({ state: 'recording', segments: [] }, 0, 1.5).kind).toBe('no-segment');
  });
});

describe('Dauer und Grösse', () => {
  it('zählt alle Abschnitte, leer ist null', () => {
    expect(recordingMs({ segments: [] })).toBe(0);
    expect(recordingMs({ segments: [abschnitt(0, 1, 60_000), abschnitt(1, 1, 30_000)] })).toBe(90_000);
    expect(recordingMs({ segments: [abschnitt(0, 1, Number.NaN), abschnitt(1, 1, -5)] })).toBe(0);
    expect(recordingBytes({ segments: [abschnitt(0, 1, 0, 10), abschnitt(1, 1, 0, 32)] })).toBe(42);
  });
  it('formatiert Minuten und Stunden', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(65_000)).toBe('1:05');
    expect(formatDuration(3_723_000)).toBe('1:02:03');
    expect(formatDuration(Number.NaN)).toBe('0:00');
  });
});

describe('stateChangeAllowed', () => {
  it('pausieren und weiter, beenden ist endgültig', () => {
    expect(stateChangeAllowed('recording', 'paused')).toBe(true);
    expect(stateChangeAllowed('paused', 'recording')).toBe(true);
    expect(stateChangeAllowed('paused', 'ended')).toBe(true);
    expect(stateChangeAllowed('ended', 'recording')).toBe(false);
  });
});
