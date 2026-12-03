/**
 * **Auf dem Tisch** (#542): die Sitzungsseite zeigt Karte, Szene und Kampf
 * am Tisch, auch wenn die Felder leer sind, und die Leitung legt dort eine
 * Karte als Instanz auf den Tisch. Spielende sehen nur, was da ist, und
 * fragen `GET /api/play` nicht (P1).
 */
import { describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import type { Entity } from '@nw/model';
import { AufDemTisch } from '../src/app/artikel/auf-dem-tisch';
import { Api, type Tisch } from '../src/app/kern/api';
import { Bestand } from '../src/app/kern/bestand';
import { Session } from '../src/app/kern/session';

const sitzung = (stand: Record<string, unknown> = {}): Entity => ({
  id: 's_1',
  interfaces: ['Session'],
  name: 'Evening 1',
  components: { Identity: { name: 'Evening 1' }, Session: stand },
  relations: [],
});

const TISCH = (extra: Partial<Tisch> = {}): Tisch => ({
  campaign: { id: 'c', name: 'Round' },
  sessions: [{ id: 's_1', name: 'Evening 1', activeMap: null, mapName: null, inPlay: false }],
  session: 's_1',
  map: null,
  inPlay: false,
  encounter: null,
  maps: [{ id: 'm_crypt', name: 'Crypt' }, { id: 'm_tower', name: 'Tower' }],
  ...extra,
});

const NAMEN: Record<string, string> = { m_inst: 'Crypt', m_crypt: 'Crypt', sc_1: 'The gate', enc_1: 'Ambush' };

function aufbau(opt: { leitung: boolean; stand?: Record<string, unknown>; tisch?: Tisch }) {
  const api = {
    play: vi.fn(async () => opt.tisch ?? TISCH()),
    takeIntoPlay: vi.fn(async () => ({ map: 'm_inst', encounter: null, session: 's_1' })),
  };
  const bestand = { name: signal((id: string) => NAMEN[id]), holen: vi.fn(async () => undefined), oeffnen: vi.fn(async () => undefined) };
  const session = { leitung: signal(opt.leitung), load: vi.fn(async () => undefined) };
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: Api, useValue: api }, { provide: Bestand, useValue: bestand }, { provide: Session, useValue: session }],
  });
  const f = TestBed.createComponent(AufDemTisch);
  /* JIT kennt `input()` nicht (text.test.ts): Eingaben als Signale. */
  Object.assign(f.componentInstance, { sitzung: signal(sitzung(opt.stand)) });
  f.detectChanges();
  return { f, api, session, el: f.nativeElement as HTMLElement };
}

async function fertig(f: ReturnType<typeof aufbau>['f']) {
  await f.whenStable();
  f.detectChanges();
}

describe('nw-auf-dem-tisch (#542)', () => {
  it('shows the section with an empty table, and the GM can choose a map', async () => {
    const { f, el, api } = aufbau({ leitung: true });
    await fertig(f);
    expect(el.textContent).toContain('On the table');
    expect(el.textContent).toContain('No map on the table.');
    expect(api.play).toHaveBeenCalledTimes(1);
    expect(api.play).toHaveBeenCalledWith('s_1');
    const wahl = el.querySelector('select[aria-label="Put a map on the table"]') as HTMLSelectElement;
    expect([...wahl.options].map((o) => o.textContent?.trim())).toEqual(['', 'Crypt', 'Tower']);
  });

  it('puts a chosen template on the table as a map in play', async () => {
    const { f, el, api, session } = aufbau({ leitung: true });
    await fertig(f);
    const wahl = el.querySelector('select[aria-label="Put a map on the table"]') as HTMLSelectElement;
    wahl.value = 'm_crypt';
    wahl.dispatchEvent(new Event('change'));
    await fertig(f);
    expect(api.takeIntoPlay).toHaveBeenCalledWith({ session: 's_1', map: 'm_crypt' });
    expect(session.load).toHaveBeenCalled();
    expect(el.textContent).toContain('The map is on the table, in play');
  });

  it('marks the map in play and whether it is released', async () => {
    const { f, el } = aufbau({
      leitung: true,
      stand: { activeMap: 'm_inst', activeScene: 'sc_1', activeEncounter: 'enc_1' },
      tisch: TISCH({ map: 'm_inst', inPlay: true, released: false }),
    });
    await fertig(f);
    expect(el.querySelector('a[href="/artikel/m_inst"]')?.textContent).toBe('Crypt');
    expect(el.textContent).toContain('in play');
    expect(el.textContent).toContain('not released');
    expect(el.textContent).toContain('The gate');
    expect(el.textContent).toContain('Ambush');
    expect(el.textContent).toContain('Change map');
  });

  it('names no map a player cannot see — a map in play before its release', async () => {
    const { f, el } = aufbau({ leitung: false, stand: { activeMap: 'm_geheim' } });
    await fertig(f);
    expect(el.textContent).toContain('No map on the table.');
    expect(el.textContent).not.toContain('m_geheim');
  });

  it('shows players what is on the table, without a chooser and without asking /api/play', async () => {
    const { f, el, api } = aufbau({ leitung: false, stand: { activeMap: 'm_inst' } });
    await fertig(f);
    expect(el.querySelector('a[href="/artikel/m_inst"]')?.textContent).toBe('Crypt');
    expect(el.querySelector('select')).toBeNull();
    expect(api.play).not.toHaveBeenCalled();
  });
});
