/**
 * **Die Aufnahme der Sitzung im Browser** (REQ-196).
 *
 * Ein Dienst an der Wurzel und kein Teil einer Seite: wer während der
 * Aufnahme von Play auf einen Artikel wechselt, nimmt weiter auf. Der
 * `MediaRecorder` liefert alle `STUECK_MS` ein Stück; jedes geht **zuerst
 * in IndexedDB** und dann an den Server (`PUT /api/recording/:id/chunks/…`).
 * Erst wenn der Server es hat, fällt es aus der Warteschlange. So kostet
 * ein Netzloch nichts (es wird nachgeschickt), und ein abgestürzter Tab
 * höchstens das Stück, das gerade entstand — beim nächsten Öffnen geht der
 * Rest hinaus, und die Aufnahme läuft in einem neuen Abschnitt weiter.
 *
 * Die Wachsperre (`navigator.wakeLock`) hält den Bildschirm an, solange
 * aufgenommen wird; ein verdeckter Tab gibt sie ab und holt sie beim
 * Zurückkommen wieder.
 */
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { recordingMs, type Recording, type RecordingState } from '@nw/model';
import { Api, type AufnahmeStand } from './api';
import { Live } from './live';

/** So lang ist ein Stück: was beim Absturz höchstens verloren geht. */
export const STUECK_MS = 10_000;
/** Opus mit 64 kbit/s: 4 h ≈ 115 MB, Sprache bleibt klar. */
const BITRATE = 64_000;
const GERAET_KEY = 'nw-aufnahme-geraet';
const DIESES_GERAET_KEY = 'nw-aufnahme-hier';
const DB_NAME = 'nw-aufnahme';
const STORE = 'stuecke';

export type Lokal = 'aus' | 'startet' | 'nimmt' | 'pausiert' | 'stoppt';

interface Stueck {
  key: string;
  rid: string;
  seg: number;
  seq: number;
  ms: number;
  blob: Blob;
}

const schluessel = (rid: string, seg: number, seq: number): string => `${rid}|${String(seg).padStart(4, '0')}|${String(seq).padStart(6, '0')}`;

/** Welches Format der Browser kann — Opus zuerst. */
export function aufnahmeFormat(kann: (t: string) => boolean = (t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)): string {
  for (const t of ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/webm', 'audio/mp4']) if (kann(t)) return t;
  return '';
}

function lies(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function merk(key: string, wert: string | null): void {
  try {
    if (wert === null) localStorage.removeItem(key);
    else localStorage.setItem(key, wert);
  } catch {
    /* Privates Fenster: dann eben ohne Gedächtnis. */
  }
}

@Injectable({ providedIn: 'root' })
export class Aufnahme {
  private readonly api = inject(Api);
  private readonly live = inject(Live);

  /** Was der Server sagt (`GET /api/recording`). */
  readonly stand = signal<AufnahmeStand | null>(null);
  /** Was dieses Gerät gerade tut. */
  readonly lokal = signal<Lokal>('aus');
  readonly pegel = signal(0);
  readonly laufzeitMs = signal(0);
  /** Stücke, die noch nicht beim Server sind. */
  readonly offen = signal(0);
  readonly fehler = signal<string | null>(null);
  readonly hinweis = signal<string | null>(null);
  readonly geraete = signal<{ id: string; label: string }[]>([]);
  readonly geraet = signal<string>(lies(GERAET_KEY) ?? '');
  readonly wachsperre = signal<'an' | 'aus' | 'fehlt'>('aus');

  readonly aktiv = computed(() => this.stand()?.active ?? null);
  readonly leitet = computed(() => this.stand()?.leads === true);
  /** Läuft auf dem Server eine, die dieses Gerät gerade nicht aufnimmt (nach Neuladen, anderem Gerät)? */
  readonly verwaist = computed(() => {
    const a = this.aktiv();
    return !!a && this.leitet() && a.state === 'recording' && this.lokal() === 'aus';
  });

  private rec: Recording | null = null;
  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private seg = 0;
  private seq = 0;
  /** Zeit dieses Abschnitts bis zur letzten Pause, und seit wann er wieder läuft. */
  private segAcc = 0;
  private segSeit: number | null = null;
  private basisMs = 0;
  private uhr: ReturnType<typeof setInterval> | null = null;
  private ctx: AudioContext | null = null;
  private raf = 0;
  private sperre: WakeLockSentinel | null = null;

  private schlange: Stueck[] = [];
  private pumpt = false;
  private pause = 1000;
  private db: Promise<IDBDatabase | null> | null = null;
  private geladen = false;

  constructor() {
    const ab = this.live.onAufnahme(() => void this.laden());
    const online = (): void => void this.pumpe();
    const sichtbar = (): void => {
      if (document.visibilityState === 'visible' && this.lokal() === 'nimmt') void this.sperreHolen();
    };
    const weg = (ev: BeforeUnloadEvent): void => {
      if (this.lokal() === 'nimmt' || this.lokal() === 'pausiert' || this.offen() > 0) {
        ev.preventDefault();
        ev.returnValue = '';
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('online', online);
      document.addEventListener('visibilitychange', sichtbar);
      window.addEventListener('beforeunload', weg);
    }
    inject(DestroyRef).onDestroy(() => {
      ab();
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', online);
        document.removeEventListener('visibilitychange', sichtbar);
        window.removeEventListener('beforeunload', weg);
      }
    });
  }

  /** Einmal je Seitenaufbau fragen; danach hält der Live-Kanal den Stand (P1: keine doppelte Frage). */
  brauche(): Promise<void> {
    this.erst ??= this.laden();
    return this.erst;
  }
  private erst: Promise<void> | null = null;

  /** Den Stand holen; beim ersten Mal auch liegengebliebene Stücke nachschicken und, wenn dieses Gerät aufnahm, weitermachen. */
  async laden(): Promise<void> {
    try {
      const s = await this.api.recording();
      this.stand.set(s);
      if (s.leads && s.active && 'segments' in s.active && s.active.segments) this.rec = s.active as Recording;
    } catch {
      return;
    }
    if (!this.geladen) {
      this.geladen = true;
      await this.schlangeLaden();
      const a = this.aktiv();
      if (a && this.leitet() && a.state === 'recording' && lies(DIESES_GERAET_KEY) === a.id && this.lokal() === 'aus') {
        this.hinweis.set('The page was reloaded — recording continues in a new segment.');
        await this.abschnitt().catch(() => this.hinweis.set('The page was reloaded. Press “Continue recording” to go on.'));
      }
    }
  }

  /** Die Eingabegeräte; mit `fragen` erst die Erlaubnis, sonst haben sie keine Namen. */
  async geraeteLaden(fragen = false): Promise<void> {
    if (!navigator.mediaDevices?.enumerateDevices) {
      this.fehler.set('This browser cannot record audio. Use Chrome, Edge or Firefox — or record locally with Audacity.');
      return;
    }
    try {
      if (fragen) (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach((t) => t.stop());
      const alle = await navigator.mediaDevices.enumerateDevices();
      this.geraete.set(
        alle.filter((d) => d.kind === 'audioinput').map((d, i) => ({ id: d.deviceId, label: d.label || `Microphone ${i + 1}` })),
      );
    } catch (e) {
      this.fehler.set(mikroFehler(e));
    }
  }

  waehle(id: string): void {
    this.geraet.set(id);
    merk(GERAET_KEY, id || null);
  }

  /** Anfangen — oder, läuft schon eine, in ihr weitermachen. */
  async starten(session: string): Promise<void> {
    if (this.lokal() !== 'aus') return;
    this.fehler.set(null);
    this.hinweis.set(null);
    if (!aufnahmeFormat()) {
      this.fehler.set('This browser cannot record audio. Use Chrome, Edge or Firefox — or record locally with Audacity.');
      return;
    }
    this.lokal.set('startet');
    try {
      this.rec = await this.api.startRecording(session);
      if (this.rec.state === 'paused') this.rec = await this.api.setRecordingState(this.rec.id, 'recording');
      await this.abschnitt();
      await this.laden();
    } catch (e) {
      this.lokal.set('aus');
      this.fehler.set(e instanceof Error ? e.message : String(e));
    }
  }

  /** Nach einem Neuladen oder abgezogenen Mikrofon: weiter in einem neuen Abschnitt. */
  async fortsetzen(): Promise<void> {
    const a = this.aktiv();
    if (!a || this.lokal() !== 'aus') return;
    this.fehler.set(null);
    this.lokal.set('startet');
    try {
      if (!this.rec || this.rec.id !== a.id) this.rec = (await this.api.recording()).active as Recording;
      if (this.rec.state !== 'recording') this.rec = await this.api.setRecordingState(this.rec.id, 'recording');
      await this.abschnitt();
      this.hinweis.set(null);
      await this.laden();
    } catch (e) {
      this.lokal.set('aus');
      this.fehler.set(e instanceof Error ? e.message : String(e));
    }
  }

  async pausieren(): Promise<void> {
    if (this.lokal() !== 'nimmt' || !this.recorder || !this.rec) return;
    this.recorder.requestData();
    this.recorder.pause();
    this.segAcc += this.segSeit ? Date.now() - this.segSeit : 0;
    this.segSeit = null;
    this.lokal.set('pausiert');
    await this.sperreLassen();
    await this.zustand('paused');
  }

  async weiter(): Promise<void> {
    if (this.lokal() !== 'pausiert' || !this.recorder) return;
    this.recorder.resume();
    this.segSeit = Date.now();
    this.lokal.set('nimmt');
    await this.sperreHolen();
    await this.zustand('recording');
  }

  /** Beenden: letztes Stück abholen, Warteschlange leeren, dann am Server schliessen. */
  async beenden(): Promise<void> {
    const rid = this.rec?.id ?? this.aktiv()?.id;
    if (!rid) return;
    this.lokal.set('stoppt');
    await this.recorderStoppen();
    await this.leeren(20_000);
    merk(DIESES_GERAET_KEY, null);
    try {
      await this.api.setRecordingState(rid, 'ended');
    } catch (e) {
      this.fehler.set(e instanceof Error ? e.message : String(e));
    }
    this.lokal.set('aus');
    this.rec = null;
    this.hinweis.set(this.offen() ? `Recording ended. ${this.offen()} chunk(s) are still waiting to upload — keep this tab open.` : 'Recording ended and saved.');
    await this.laden();
  }

  // ---------------------------------------------------------------- Abschnitt

  private async abschnitt(): Promise<void> {
    const rec = this.rec;
    if (!rec) throw new Error('No recording.');
    const id = this.geraet();
    const audio: MediaTrackConstraints = {
      /* Die Telefonspinne rechnet selbst; der Browser soll nichts wegfiltern. */
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      ...(id ? { deviceId: { exact: id } } : {}),
    };
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio });
    } catch (e) {
      /* Das gemerkte Gerät ist weg — dann das Standardgerät, mit Hinweis. */
      if (id && (e as DOMException)?.name === 'OverconstrainedError') {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { ...audio, deviceId: undefined } });
        this.hinweis.set('The chosen microphone is not connected — recording with the default one.');
      } else {
        throw new Error(mikroFehler(e));
      }
    }
    this.stream = stream;
    /* Ein neuer Abschnitt nach allem, was der Server hat und was hier noch wartet. */
    const wartend = this.schlange.filter((s) => s.rid === rec.id).map((s) => s.seg + 1);
    this.seg = Math.max(rec.segments.length, ...wartend, 0);
    this.seq = 0;
    this.basisMs = recordingMs({ segments: rec.segments.filter((s) => s.n < this.seg) }) + this.wartendMs(rec.id);
    this.segAcc = 0;
    this.segSeit = Date.now();
    const mime = aufnahmeFormat();
    const r = new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: BITRATE });
    /* `this.seg`, nicht festgehalten: weist der Server den Abschnitt ab, nummeriert die Schlange um, und es geht dort weiter. */
    r.ondataavailable = (ev) => {
      if (!ev.data || ev.data.size === 0) return;
      const ms = this.segAcc + (this.segSeit ? Date.now() - this.segSeit : 0);
      const seg = this.seg;
      void this.einreihen({ key: schluessel(rec.id, seg, this.seq), rid: rec.id, seg, seq: this.seq++, ms, blob: ev.data });
    };
    for (const t of stream.getAudioTracks()) {
      t.onended = () => {
        if (this.recorder !== r) return;
        this.fehler.set('The microphone was disconnected. Plug it back in and press “Continue recording”.');
        void this.recorderStoppen().then(() => this.lokal.set('aus'));
      };
    }
    this.recorder = r;
    r.start(STUECK_MS);
    merk(DIESES_GERAET_KEY, rec.id);
    this.lokal.set('nimmt');
    this.pegelStarten(stream);
    this.uhrStarten();
    await this.sperreHolen();
  }

  private wartendMs(rid: string): number {
    const je = new Map<number, number>();
    for (const s of this.schlange) if (s.rid === rid) je.set(s.seg, Math.max(je.get(s.seg) ?? 0, s.ms));
    const aufServer = new Set(this.rec?.segments.map((s) => s.n) ?? []);
    let summe = 0;
    for (const [seg, ms] of je) if (!aufServer.has(seg)) summe += ms;
    return summe;
  }

  private async recorderStoppen(): Promise<void> {
    const r = this.recorder;
    if (r && r.state !== 'inactive') {
      const fertig = new Promise<void>((res) => {
        const alt = r.onstop;
        r.onstop = (ev) => {
          if (typeof alt === 'function') alt.call(r, ev);
          res();
        };
      });
      r.stop();
      await Promise.race([fertig, new Promise((res) => setTimeout(res, 3000))]);
    }
    this.recorder = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.pegelStoppen();
    if (this.uhr) clearInterval(this.uhr);
    this.uhr = null;
    await this.sperreLassen();
  }

  private async zustand(state: RecordingState): Promise<void> {
    if (!this.rec) return;
    try {
      this.rec = await this.api.setRecordingState(this.rec.id, state);
      await this.laden();
    } catch (e) {
      this.fehler.set(e instanceof Error ? e.message : String(e));
    }
  }

  private uhrStarten(): void {
    if (this.uhr) clearInterval(this.uhr);
    const tick = (): void => this.laufzeitMs.set(this.basisMs + this.segAcc + (this.segSeit ? Date.now() - this.segSeit : 0));
    tick();
    this.uhr = setInterval(tick, 500);
  }

  // ---------------------------------------------------------------- Pegel

  private pegelStarten(stream: MediaStream): void {
    this.pegelStoppen();
    try {
      const ctx = new AudioContext();
      const quelle = ctx.createMediaStreamSource(stream);
      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      quelle.connect(an);
      const puffer = new Float32Array(an.fftSize);
      const schritt = (): void => {
        an.getFloatTimeDomainData(puffer);
        let s = 0;
        for (const x of puffer) s += x * x;
        /* RMS auf eine Skala, auf der Sprache sichtbar ausschlägt. */
        this.pegel.set(Math.min(1, Math.sqrt(s / puffer.length) * 4));
        this.raf = requestAnimationFrame(schritt);
      };
      this.ctx = ctx;
      schritt();
    } catch {
      /* Ohne Pegel nimmt es trotzdem auf. */
    }
  }

  private pegelStoppen(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.pegel.set(0);
  }

  // ---------------------------------------------------------------- Wachsperre

  private async sperreHolen(): Promise<void> {
    const wl = (navigator as Navigator & { wakeLock?: WakeLock }).wakeLock;
    if (!wl) {
      this.wachsperre.set('fehlt');
      return;
    }
    try {
      if (this.sperre && !this.sperre.released) return;
      this.sperre = await wl.request('screen');
      this.wachsperre.set('an');
      this.sperre.addEventListener('release', () => this.wachsperre.set('aus'));
    } catch {
      this.wachsperre.set('aus');
    }
  }

  private async sperreLassen(): Promise<void> {
    try {
      await this.sperre?.release();
    } catch {
      /* schon weg */
    }
    this.sperre = null;
    this.wachsperre.set('aus');
  }

  // ---------------------------------------------------------------- Warteschlange

  private oeffneDb(): Promise<IDBDatabase | null> {
    this.db ??= new Promise((res) => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'key' });
        req.onsuccess = () => res(req.result);
        req.onerror = () => res(null);
      } catch {
        res(null);
      }
    });
    return this.db;
  }

  private async dbTu(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest | void): Promise<unknown> {
    const db = await this.oeffneDb();
    if (!db) return null;
    return new Promise((res) => {
      try {
        const tx = db.transaction(STORE, mode);
        const r = fn(tx.objectStore(STORE));
        tx.oncomplete = () => res(r ? r.result : null);
        tx.onerror = () => res(null);
      } catch {
        res(null);
      }
    });
  }

  private async schlangeLaden(): Promise<void> {
    const alle = ((await this.dbTu('readonly', (s) => s.getAll())) as Stueck[] | null) ?? [];
    const da = new Set(this.schlange.map((s) => s.key));
    for (const s of alle) if (!da.has(s.key)) this.schlange.push(s);
    this.ordnen();
    void this.pumpe();
  }

  private async einreihen(s: Stueck): Promise<void> {
    this.schlange.push(s);
    this.ordnen();
    /* Erst gesichert, dann geschickt — und ohne IndexedDB eben nur im Speicher. */
    await this.dbTu('readwrite', (st) => st.put(s));
    void this.pumpe();
  }

  private ordnen(): void {
    this.schlange.sort((a, b) => a.key.localeCompare(b.key));
    this.offen.set(this.schlange.length);
  }

  private async raus(s: Stueck): Promise<void> {
    this.schlange = this.schlange.filter((x) => x !== s);
    this.offen.set(this.schlange.length);
    await this.dbTu('readwrite', (st) => st.delete(s.key));
  }

  /** Bis die Schlange leer ist oder die Zeit um. */
  private async leeren(maxMs: number): Promise<void> {
    const bis = Date.now() + maxMs;
    while (this.schlange.length && Date.now() < bis) {
      void this.pumpe();
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  private async pumpe(): Promise<void> {
    if (this.pumpt) return;
    this.pumpt = true;
    try {
      while (this.schlange.length) {
        const s = this.schlange[0]!;
        let antwort: { status: number; body: Record<string, unknown> | null };
        try {
          antwort = await this.api.sendRecordingChunk(s.rid, s.seg, s.seq, s.blob, s.ms);
        } catch {
          antwort = { status: 0, body: null };
        }
        const { status, body } = antwort;
        if (status === 200) {
          this.pause = 1000;
          await this.raus(s);
          if (this.fehler()?.startsWith('Upload')) this.fehler.set(null);
          continue;
        }
        if (status === 409 && typeof body?.['expected'] === 'number') {
          const erwartet = body['expected'];
          if (erwartet > s.seq) {
            await this.raus(s);
          } else {
            /* Ein Stück davor ist verloren (IndexedDB weg): lieber eine Lücke im Ton als alles danach. */
            this.umnummern(s.rid, s.seg, (x) => ({ seg: x.seg, seq: x.seq - (s.seq - erwartet) }));
          }
          continue;
        }
        if (status === 409 && typeof body?.['nextSegment'] === 'number') {
          const n = body['nextSegment'];
          this.umnummern(s.rid, s.seg, (x) => ({ seg: n, seq: x.seq }));
          continue;
        }
        if (status === 404 || status === 409 || status === 403 || status === 413 || status === 415) {
          /* Die Aufnahme ist gelöscht oder beendet: was noch wartet, hat kein Ziel mehr. */
          this.fehler.set(`A chunk could not be saved (${String(body?.['error'] ?? status)}).`);
          for (const x of this.schlange.filter((x) => x.rid === s.rid && (status !== 409 || x.seg === s.seg))) await this.raus(x);
          continue;
        }
        /* Netz weg, Server startet neu, abgemeldet: warten und wieder. */
        this.fehler.set(
          status === 401
            ? 'Upload paused: you were signed out. Sign in again in another tab — nothing is lost while this tab stays open.'
            : `Upload paused (${status ? `server ${status}` : 'no connection'}). ${this.schlange.length} chunk(s) are kept and will be sent automatically.`,
        );
        await new Promise((r) => setTimeout(r, this.pause));
        this.pause = Math.min(this.pause * 2, 30_000);
      }
    } finally {
      this.pumpt = false;
    }
  }

  private umnummern(rid: string, seg: number, fn: (s: Stueck) => { seg: number; seq: number }): void {
    for (const x of this.schlange) {
      if (x.rid !== rid || x.seg !== seg) continue;
      const alt = x.key;
      const neu = fn(x);
      x.seg = neu.seg;
      x.seq = neu.seq;
      x.key = schluessel(rid, neu.seg, neu.seq);
      void this.dbTu('readwrite', (st) => {
        st.delete(alt);
        return st.put(x);
      });
    }
    if (this.recorder && this.rec?.id === rid && this.seg === seg) {
      const letzte = this.schlange.filter((x) => x.rid === rid && x.seg === seg).at(-1);
      if (letzte) {
        this.seg = letzte.seg;
        this.seq = letzte.seq + 1;
      }
    }
    this.ordnen();
  }
}

function mikroFehler(e: unknown): string {
  const name = (e as DOMException)?.name;
  if (name === 'NotAllowedError') return 'The browser may not use the microphone. Allow it in the address bar (the camera/microphone icon) and try again.';
  if (name === 'NotFoundError') return 'No microphone found. Plug in the conference microphone and choose it under Microphone.';
  if (name === 'NotReadableError') return 'The microphone is busy in another program (Zoom, Teams, Audacity?). Close it there and try again.';
  return e instanceof Error ? e.message : String(e);
}
