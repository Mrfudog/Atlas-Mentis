/**
 * **„Take into play" auf der Kartenseite** (#542): die Leitung wählt die
 * Sitzung, vorgewählt die aktuelle der Kampagne, und bekommt danach den
 * Weg nach Play. Spielende sehen nichts und fragen nichts (P1).
 */
import { describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { InsSpiel } from '../src/app/karten/ins-spiel';
import { Api, type Tisch } from '../src/app/kern/api';
import { Session } from '../src/app/kern/session';

const TISCH: Tisch = {
  campaign: { id: 'c', name: 'Round' },
  sessions: [
    { id: 's_2', name: 'Evening 2', activeMap: null, mapName: null, inPlay: false },
    { id: 's_1', name: 'Evening 1', activeMap: 'm_x', mapName: 'Tower', inPlay: true },
  ],
  session: 's_1',
  map: 'm_x',
  inPlay: true,
  encounter: null,
  maps: [],
};

function aufbau(leitung: boolean, tisch: Tisch = TISCH) {
  const api = {
    play: vi.fn(async () => tisch),
    takeIntoPlay: vi.fn(async (b: { session?: string | null }) => ({ map: 'm_inst', encounter: null, session: b.session ?? null })),
  };
  const session = { leitung: signal(leitung), load: vi.fn(async () => undefined) };
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: Api, useValue: api }, { provide: Session, useValue: session }] });
  const f = TestBed.createComponent(InsSpiel);
  /* JIT kennt `input()` nicht (text.test.ts): Eingaben als Signale. */
  Object.assign(f.componentInstance, { karte: signal('m_crypt') });
  f.detectChanges();
  return { f, api, el: f.nativeElement as HTMLElement };
}

async function fertig(f: ReturnType<typeof aufbau>['f']) {
  await f.whenStable();
  f.detectChanges();
}

describe('nw-ins-spiel (#542)', () => {
  it('preselects the current session and takes the map onto its table', async () => {
    const { f, el, api } = aufbau(true);
    await fertig(f);
    expect(api.play).toHaveBeenCalledTimes(1);
    const wahl = el.querySelector('select') as HTMLSelectElement;
    expect(wahl.options[wahl.selectedIndex]?.value).toBe('s_1');
    (el.querySelector('button') as HTMLButtonElement).click();
    await fertig(f);
    expect(api.takeIntoPlay).toHaveBeenCalledWith({ session: 's_1', map: 'm_crypt' });
    expect(el.textContent).toContain('On the table of Evening 1');
    const link = el.querySelector('a.spielen') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/play?map=m_inst&session=s_1');
  });

  it('takes it onto another chosen session', async () => {
    const { f, el, api } = aufbau(true);
    await fertig(f);
    const wahl = el.querySelector('select') as HTMLSelectElement;
    wahl.value = 's_2';
    wahl.dispatchEvent(new Event('change'));
    (el.querySelector('button') as HTMLButtonElement).click();
    await fertig(f);
    expect(api.takeIntoPlay).toHaveBeenCalledWith({ session: 's_2', map: 'm_crypt' });
  });

  it('works without any session — the map goes into play without a table', async () => {
    const { f, el, api } = aufbau(true, { ...TISCH, sessions: [], session: null });
    await fertig(f);
    expect(el.querySelector('select')).toBeNull();
    (el.querySelector('button') as HTMLButtonElement).click();
    await fertig(f);
    expect(api.takeIntoPlay).toHaveBeenCalledWith({ session: null, map: 'm_crypt' });
    expect(el.textContent).toContain('In play without a session');
  });

  it('shows players nothing and asks nothing', async () => {
    const { f, el, api } = aufbau(false);
    await fertig(f);
    expect(api.play).not.toHaveBeenCalled();
    expect(el.querySelector('button')).toBeNull();
  });
});
