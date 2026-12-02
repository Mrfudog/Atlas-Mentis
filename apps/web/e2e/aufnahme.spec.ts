/**
 * **Die Aufnahme der Sitzung** (REQ-196): die Leitung nimmt in Play
 * mit dem Fake-Mikrofon von Chromium auf, die Spielerin sieht „This
 * session is being recorded", ein Neuladen macht in einem neuen Abschnitt
 * weiter, Pause und Stopp kommen beim Tisch an, und die Datei bekommt nur
 * die Leitung. Erfundene Sitzung, kein Kampagneninhalt.
 *
 * Eine Kampagne hat höchstens eine laufende Aufnahme — Desktop und
 * Telefon laufen darum nacheinander (eigene Sperre).
 */
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { APIRequestContext } from '@playwright/test';
import { test, expect } from './hilfen';

const SPERRE = join(tmpdir(), 'atlas-e2e-aufnahme-sperre');
async function nacheinander<T>(fn: () => Promise<T>): Promise<T> {
  const bis = Date.now() + 240_000;
  for (;;) {
    try {
      mkdirSync(SPERRE);
      break;
    } catch {
      try {
        if (Date.now() - statSync(SPERRE).mtimeMs > 240_000) rmSync(SPERRE, { recursive: true, force: true });
      } catch {
        /* schon weg */
      }
      if (Date.now() > bis) throw new Error('Aufnahmesperre nicht frei');
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  try {
    return await fn();
  } finally {
    rmSync(SPERRE, { recursive: true, force: true });
  }
}

interface Stand {
  active: { id: string; state: string; segments?: { n: number; chunks: number; bytes: number }[] } | null;
  leads: boolean;
}

async function stand(ctx: APIRequestContext): Promise<Stand> {
  return (await (await ctx.get('/api/recording')).json()) as Stand;
}

test('the GM records the session in Play; players see that it runs, never the file', async ({ leitung, spielerin, api, eindeutig }) => {
  test.setTimeout(300_000);
  await nacheinander(async () => {
    const gm = await api.als('leitung');
    const spieler = await api.als('spielerin');
    /* Was ein abgebrochener Lauf stehen liess, beenden. */
    const alt = await stand(gm);
    if (alt.active) await gm.put(`/api/recording/${alt.active.id}`, { data: { state: 'ended' } });

    const sitzung = await api.anlegen('leitung', 'Session', eindeutig('Recorded evening'), { fields: { 'Status.status': 'ready' } });
    for (const p of [leitung, spielerin]) p.on('dialog', (d) => void d.accept());

    /* Die Spielerin hat Play schon offen: was dort darunter steht, darf nicht springen, wenn die Aufnahme anfängt. */
    await spielerin.goto('/play');
    const spielLeiste = spielerin.locator('nw-play-leiste');
    await expect(spielerin.getByRole('navigation', { name: 'Play dashboards' })).toBeVisible();
    const hoeheVorher = (await spielLeiste.boundingBox())!.height;

    /* Die Leitung: Sitzung und Mikrofon wählen, starten. */
    await leitung.goto(`/play?session=${sitzung.id}`);
    const leiste = leitung.getByRole('region', { name: 'Session recording' });
    await leiste.getByRole('button', { name: 'Record session' }).click();
    const form = leitung.getByRole('form', { name: 'Start recording' });
    await form.getByLabel('Session').selectOption(sitzung.id);
    await form.getByRole('button', { name: 'Find microphones' }).click();
    await expect(form.getByLabel('Microphone').locator('option')).not.toHaveCount(1);
    await form.getByRole('button', { name: '● Start recording' }).click();
    await expect(leiste.getByTestId('recording-time')).toContainText('REC');
    await expect(leiste.getByRole('meter', { name: 'Input level' })).toBeVisible();

    /* Die Spielerin: nur der Hinweis (über den Live-Kanal), keine Bedienung — und nichts verschiebt sich. */
    await expect(spielerin.getByTestId('recording-banner')).toContainText('This session is being recorded');
    await expect(spielerin.getByRole('region', { name: 'Session recording' })).toHaveCount(0);
    expect((await spielLeiste.boundingBox())!.height).toBe(hoeheVorher);

    /* Das erste Stück kommt nach zehn Sekunden am Server an. */
    await expect.poll(async () => (await stand(gm)).active?.segments?.[0]?.chunks ?? 0, { timeout: 30_000 }).toBeGreaterThan(0);
    const rid = (await stand(gm)).active!.id;

    /* Neu geladen: die Aufnahme geht in einem neuen Abschnitt weiter. */
    await leitung.reload();
    await expect(leiste.getByTestId('recording-time')).toContainText('REC', { timeout: 15_000 });
    await expect(leitung.getByRole('status').filter({ hasText: 'new segment' })).toBeVisible();

    /* Pause kommt beim Tisch an, weiter, dann Stopp. */
    await leiste.getByRole('button', { name: 'Pause' }).click();
    await expect(leiste.getByTestId('recording-time')).toContainText('Paused');
    await expect(spielerin.getByTestId('recording-banner')).toContainText('Recording paused');
    await leiste.getByRole('button', { name: 'Resume' }).click();
    await expect(spielerin.getByTestId('recording-banner')).toContainText('This session is being recorded');
    await leiste.getByRole('button', { name: 'Stop' }).click();
    await expect(leitung.getByRole('status').filter({ hasText: 'Recording ended' })).toBeVisible({ timeout: 30_000 });
    await expect(spielerin.getByTestId('recording-banner')).toHaveCount(0);

    /* Zwei Abschnitte, jeder ein WebM mit Kopf; die Liste nennt sie. */
    const liste = (await (await gm.get(`/api/recordings?session=${sitzung.id}`)).json()) as { recordings: { id: string; state: string; segments: { n: number; bytes: number }[] }[] };
    const rec = liste.recordings.find((r) => r.id === rid)!;
    expect(rec.state).toBe('ended');
    expect(rec.segments.length).toBeGreaterThanOrEqual(2);
    for (const s of rec.segments) {
      expect(s.bytes).toBeGreaterThan(0);
      const datei = await gm.get(`/api/recording/${rid}/segments/${s.n}`);
      expect(datei.status()).toBe(200);
      expect(datei.headers()['content-type']).toContain('audio/');
      const kopf = (await datei.body()).subarray(0, 4).toString('hex');
      expect(kopf).toBe('1a45dfa3');
    }
    await leiste.getByRole('button', { name: 'Recordings' }).click();
    await expect(leitung.getByRole('link', { name: 'Part 2' }).first()).toBeVisible();

    /* Die Spielerin bekommt keine Datei und keine Liste. */
    expect((await spieler.get(`/api/recording/${rid}/segments/0`)).status()).toBe(404);
    expect(((await (await spieler.get('/api/recordings')).json()) as { recordings: unknown[] }).recordings).toEqual([]);

    /* Aufräumen: die Probeaufnahme löschen. */
    expect((await gm.delete(`/api/recording/${rid}`)).ok()).toBe(true);
  });
});
