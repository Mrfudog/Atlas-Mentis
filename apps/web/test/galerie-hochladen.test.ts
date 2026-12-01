/**
 * Mehrere Bilder hochladen (Basil, 01.12.): eine Datei, die scheitert,
 * hält die übrigen nicht auf; je Datei steht ihr Stand da; die Ebene geht
 * als `layer` mit; „Retry failed" schickt nur die gescheiterten.
 * Vorher brach die erste Ablehnung den Lauf ab, und von allen Bildern kam
 * nur das erste an.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Api, ApiError } from '../src/app/kern/api';
import { Session } from '../src/app/kern/session';
import { Loeschen } from '../src/app/kern/loeschen';
import { Stapel } from '../src/app/kern/stapel';
import { Galerie, hochladeFehler, type Hochladung } from '../src/app/bilder/galerie';

const LEER = { total: 0, rows: [], facets: { fields: [], tags: [], layers: [], addedBy: [] } };

function galerie(upload: (d: File, f: Record<string, unknown>) => Promise<unknown>) {
  const api = {
    list: vi.fn().mockResolvedValue(LEER),
    uploadAsset: vi.fn(upload),
  };
  const schreib = signal({
    layer: { id: 'ly_schreib', name: 'Write' },
    options: [
      { id: 'ly_schreib', name: 'Write', selectable: true, inPlay: true },
      { id: 'ly_inventar', name: 'Inventory', selectable: true, inPlay: true },
      { id: 'ly_zu', name: 'Locked', selectable: false },
    ],
  });
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: Api, useValue: api },
      { provide: Session, useValue: { darfAnlegen: signal(true), leitung: signal(true) } },
      { provide: Loeschen, useValue: {} },
      { provide: Stapel, useValue: { schreib } },
    ],
  });
  TestBed.overrideComponent(Galerie, { set: { styleUrl: undefined, styleUrls: [], styles: [], template: '' } });
  const g = TestBed.createComponent(Galerie).componentInstance as unknown as {
    hochladen: (ev: Event) => Promise<void>;
    nochmal: () => Promise<void>;
    hochladungen: () => Hochladung[];
    ebenenZiel: () => { id: string }[];
    zielEbene: { (): string; set: (v: string) => void };
    ergebnis: () => { text: string } | null;
  };
  return { g, api };
}

const datei = (name: string) => new File([new Uint8Array([1, 2, 3])], name, { type: 'image/png' });
const auswahl = (dateien: File[]) => ({ target: { files: dateien, value: 'x' } }) as unknown as Event;

describe('uploading several images', () => {
  beforeEach(() => vi.unstubAllGlobals());

  it('goes on after a file fails, and says per file what happened', async () => {
    const { g, api } = galerie(async (d) => {
      if (d.name.startsWith('Beschlagsset')) throw new TypeError('Failed to fetch');
      return { id: `e_${d.name}` };
    });
    await new Promise((r) => setTimeout(r));
    await g.hochladen(auswahl([datei('Bastardschwert-Base.png'), datei('Beschlagsset-Base.png'), datei('Bodkinpfeil-Basis.png')]));
    expect(api.uploadAsset).toHaveBeenCalledTimes(3);
    expect(g.hochladungen().map((h) => h.stand)).toEqual(['done', 'failed', 'done']);
    expect(g.hochladungen()[1]!.fehler).toMatch(/OneDrive/);
    expect(g.ergebnis()?.text).toBe('Uploaded 2 images; 1 failed — see the list.');
  });

  it('sends the chosen layer, preselecting the write layer and offering only selectable ones', async () => {
    const { g, api } = galerie(async () => ({ id: 'e_a' }));
    await new Promise((r) => setTimeout(r));
    expect(g.ebenenZiel().map((o) => o.id)).toEqual(['ly_schreib', 'ly_inventar']);
    expect(g.zielEbene()).toBe('ly_schreib');
    g.zielEbene.set('ly_inventar');
    await g.hochladen(auswahl([datei('Salz-Basis.png')]));
    expect(api.uploadAsset.mock.calls[0]![1]).toMatchObject({ kind: 'image', layer: 'ly_inventar' });
  });

  it('retries only the failed files', async () => {
    let erstmal = true;
    const { g, api } = galerie(async (d) => {
      if (d.name === 'b.png' && erstmal) {
        erstmal = false;
        throw new ApiError(500, 'Server error');
      }
      return { id: d.name };
    });
    await new Promise((r) => setTimeout(r));
    await g.hochladen(auswahl([datei('a.png'), datei('b.png')]));
    expect(g.hochladungen().map((h) => h.stand)).toEqual(['done', 'failed']);
    await g.nochmal();
    expect(api.uploadAsset).toHaveBeenCalledTimes(3);
    expect(api.uploadAsset.mock.calls[2]![0].name).toBe('b.png');
    expect(g.hochladungen().map((h) => h.stand)).toEqual(['done', 'done']);
  });

  it('checks each file before it goes, and a file that is no image does not stop the others', async () => {
    const { g, api } = galerie(async () => ({ id: 'e_a' }));
    await new Promise((r) => setTimeout(r));
    await g.hochladen(auswahl([new File([new Uint8Array([1])], 'notiz.pdf', { type: 'application/pdf' }), datei('a.png')]));
    expect(api.uploadAsset).toHaveBeenCalledTimes(1);
    expect(g.hochladungen().map((h) => h.stand)).toEqual(['failed', 'done']);
  });
});

describe('hochladeFehler', () => {
  it('says what to do', () => {
    expect(hochladeFehler(new ApiError(413, 'x'))).toMatch(/Too large/);
    expect(hochladeFehler(new ApiError(415, 'x'))).toMatch(/JPEG or PNG/);
    expect(hochladeFehler(new ApiError(403, 'You can’t add images to that layer.'))).toBe('You can’t add images to that layer.');
    expect(hochladeFehler(new TypeError('Failed to fetch'))).toMatch(/available offline/);
  });
});

describe('Api.uploadAsset with a layer', () => {
  it('sends the layer as a form field', async () => {
    let body: FormData | undefined;
    vi.stubGlobal('fetch', async (_u: string, init: RequestInit) => {
      body = init.body as FormData;
      return { ok: true, status: 201, headers: new Headers(), json: async () => ({ id: 'e_a' }) } as unknown as Response;
    });
    TestBed.resetTestingModule();
    await TestBed.inject(Api).uploadAsset(datei('a.png'), { layer: 'ly_inventar' });
    expect(body?.get('layer')).toBe('ly_inventar');
    vi.unstubAllGlobals();
  });
});
