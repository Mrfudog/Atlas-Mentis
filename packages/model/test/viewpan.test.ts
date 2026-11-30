import { describe, expect, it } from 'vitest';
import { handKey, pinchZoom, scrollAfterZoom, wheelZoom } from '../src/viewpan.js';

describe('scrollAfterZoom — der Punkt unter dem Zeiger bleibt stehen', () => {
  it('doppelter Zoom um die Mitte', () => {
    // Zeiger bei 100/50 im Kasten, gescrollt 200/100 → Leinwandpunkt 300/150
    expect(
      scrollAfterZoom({
        zoom: 1,
        next: 2,
        scrollLeft: 200,
        scrollTop: 100,
        ox: 100,
        oy: 50,
      }),
    ).toEqual({ left: 500, top: 250 });
  });
  it('herauszoomen bleibt nicht unter null', () => {
    expect(
      scrollAfterZoom({
        zoom: 2,
        next: 0.5,
        scrollLeft: 10,
        scrollTop: 10,
        ox: 300,
        oy: 300,
      }),
    ).toEqual({ left: 0, top: 0 });
  });
  it('ein Zoom von 0 oder Unsinn ändert den Scroll nicht', () => {
    expect(
      scrollAfterZoom({
        zoom: 0,
        next: 1,
        scrollLeft: 7,
        scrollTop: 8,
        ox: 1,
        oy: 1,
      }),
    ).toEqual({ left: 7, top: 8 });
    expect(
      scrollAfterZoom({
        zoom: 1,
        next: Number.NaN,
        scrollLeft: 7,
        scrollTop: 8,
        ox: 1,
        oy: 1,
      }),
    ).toEqual({ left: 7, top: 8 });
  });
});

describe('pinchZoom', () => {
  it('Finger doppelt so weit auseinander: doppelter Zoom', () => {
    expect(pinchZoom(1, 100, 200, 0.2, 3)).toBe(2);
  });
  it('hält die Grenzen', () => {
    expect(pinchZoom(1, 100, 1000, 0.2, 3)).toBe(3);
    expect(pinchZoom(1, 100, 1, 0.2, 3)).toBe(0.2);
  });
  it('ein Abstand von null ändert nichts', () => {
    expect(pinchZoom(1.5, 0, 100, 0.2, 3)).toBe(1.5);
    expect(pinchZoom(1.5, 100, 0, 0.2, 3)).toBe(1.5);
  });
});

describe('wheelZoom', () => {
  it('nach oben hinein, nach unten hinaus, gerundet', () => {
    expect(wheelZoom(1, -1, 0.2, 3)).toBe(1.1);
    expect(wheelZoom(1, 1, 0.2, 3)).toBe(0.91);
  });
  it('ohne Ausschlag bleibt der Zoom', () => {
    expect(wheelZoom(1.23, 0, 0.2, 3)).toBe(1.23);
  });
  it('hält die Grenzen', () => {
    expect(wheelZoom(3, -1, 0.2, 3)).toBe(3);
    expect(wheelZoom(0.2, 1, 0.2, 3)).toBe(0.2);
  });
});

describe('handKey', () => {
  it('H wählt die Hand, gross wie klein', () => {
    expect(handKey({ type: 'keydown', key: 'h' })).toBe('select');
    expect(handKey({ type: 'keydown', key: 'H' })).toBe('select');
  });
  it('nicht mit Strg, ⌘, Alt oder Umschalt, nicht beim Loslassen', () => {
    expect(handKey({ type: 'keydown', key: 'h', ctrlKey: true })).toBeNull();
    expect(handKey({ type: 'keydown', key: 'h', metaKey: true })).toBeNull();
    expect(handKey({ type: 'keydown', key: 'h', altKey: true })).toBeNull();
    expect(handKey({ type: 'keydown', key: 'H', shiftKey: true })).toBeNull();
    expect(handKey({ type: 'keyup', key: 'h' })).toBeNull();
  });
  it('Leertaste hält vorübergehend, Wiederholung zählt nicht, Loslassen gibt zurück', () => {
    expect(handKey({ type: 'keydown', key: ' ' })).toBe('holdStart');
    expect(handKey({ type: 'keydown', key: ' ', repeat: true })).toBeNull();
    expect(handKey({ type: 'keydown', key: ' ', ctrlKey: true })).toBeNull();
    expect(handKey({ type: 'keyup', key: ' ' })).toBe('holdEnd');
  });
  it('beim Tippen nie', () => {
    expect(handKey({ type: 'keydown', key: 'h', typing: true })).toBeNull();
    expect(handKey({ type: 'keydown', key: ' ', typing: true })).toBeNull();
  });
  it('andere Tasten nicht', () => {
    expect(handKey({ type: 'keydown', key: 'g' })).toBeNull();
    expect(handKey({ type: 'keydown', key: 'Enter' })).toBeNull();
  });
});
