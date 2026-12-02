/**
 * Die Inspiration-Kachel (REQ-410): Punkte mit und ohne Grenze, kompakt
 * ohne eigenen Titel (Board-Widget, Spieltisch), die Knöpfe der Leitung.
 */
import { describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { InspirationKachel } from '../src/app/karten/inspiration';
import { Api, type InspirationTisch } from '../src/app/kern/api';
import { Live } from '../src/app/kern/live';

const tisch = (mehr: Partial<InspirationTisch> = {}): InspirationTisch => ({
  applies: true,
  rules: { start: 'reset', legendaryAction: false, auto: false, max: null },
  lead: true,
  session: null,
  rule: null,
  characters: [
    { id: 'a', name: 'Ada', points: 1, potency: 1, cap: 3, offerTo: null, offerToName: null, legendaryUsed: false, mine: false },
    { id: 'b', name: 'Bo', points: 4, potency: 0, cap: null, offerTo: null, offerToName: null, legendaryUsed: false, mine: false },
  ],
  uses: [],
  nat1: [],
  log: [],
  ...mehr,
});

async function aufbauen(t: InspirationTisch, kompakt: boolean) {
  const api = { inspiration: vi.fn().mockResolvedValue(t), inspirationAction: vi.fn().mockResolvedValue({ ok: true }) };
  const ab = () => () => undefined;
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: Api, useValue: api }, { provide: Live, useValue: { onArtikel: ab, onWurf: ab, onNeu: ab } }],
  });
  TestBed.overrideComponent(InspirationKachel, { set: { styles: [] } });
  const fixture = TestBed.createComponent(InspirationKachel);
  /* JIT kennt `input()` nicht (bogen.test.ts): der Eingang als Signal. */
  Object.assign(fixture.componentInstance, { kompakt: signal(kompakt) });
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { el: fixture.nativeElement as HTMLElement, api };
}

describe('nw-inspiration (REQ-410)', () => {
  it('zeigt die Grenze, ohne Grenze nur die Zahl', async () => {
    const { el } = await aufbauen(tisch(), false);
    const ada = el.querySelector('[data-figur="a"]')!;
    const bo = el.querySelector('[data-figur="b"]')!;
    expect(ada.querySelector('.zahl')?.textContent?.trim()).toBe('1/3');
    expect(ada.querySelectorAll('.punkt').length).toBe(3);
    expect(bo.querySelector('.zahl')?.textContent?.trim()).toBe('4');
    expect(bo.querySelectorAll('.punkt.an').length).toBe(4);
    expect(el.querySelector('h2')?.textContent).toContain('Inspiration');
  });

  it('kompakt ohne eigenen Titel, mit den Knöpfen der Leitung', async () => {
    const { el, api } = await aufbauen(tisch(), true);
    expect(el.querySelector('h2')).toBeNull();
    expect(el.querySelector('section')?.getAttribute('aria-label')).toBe('Inspiration');
    const plus = [...el.querySelectorAll('[data-figur="a"] button')].find((b) => b.textContent?.trim() === '+1 ✦') as HTMLButtonElement;
    plus.click();
    await Promise.resolve();
    expect(api.inspirationAction).toHaveBeenCalledWith('award', { actor: 'a', points: 0, potency: 1 });
    expect([...el.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Start session')).toBe(true);
  });

  it('ohne Regelsystem sagt sie, wo man es einschaltet', async () => {
    const { el } = await aufbauen(tisch({ applies: false, characters: [] }), true);
    expect(el.textContent).toContain('turn on the rule system');
  });
});
