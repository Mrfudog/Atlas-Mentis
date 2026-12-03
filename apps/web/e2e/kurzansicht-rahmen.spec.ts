/**
 * **Der Rahmen der Kurzansicht ist so gross wie ihr Papier** (Wunsch der
 * Leitung vom 03.12.2026, Folge von REQ-403): seit der Popup-Kasten selbst
 * das Papier trägt, sass der Rahmen noch an der Karte darin, die in der
 * Spalte nachgibt — bei langem Text lief der Text unten aus dem Rahmen,
 * und das Papier ging darunter weiter.
 *
 * Geprüft: der Rahmen ist der Kasten mit dem Papier und umschliesst den
 * ganzen Inhalt, auch nach Scrollen bis ganz unten, bei 1360 px (Popup am Verweis) und 390 px (Blatt von
 * unten), als Leitung und Spielerin. Bilder hängen am Bericht.
 */
import { test, expect } from './hilfen';
import type { Page } from '@playwright/test';

const LANG = Array.from({ length: 14 }, (_, i) => `Paragraph ${i + 1}: the lamps along the pier burn through the fog until dawn.`).join('\n\n');

/** Der Abstand zwischen dem Ende des Inhalts und dem Rahmen, der ihn umgibt — negativ, wo der Inhalt hinausragt. */
async function rahmenLuecke(seite: Page): Promise<{ unten: number; rahmen: string }> {
  return seite.getByRole('dialog', { name: 'Quick view' }).evaluate((kasten) => {
    kasten.scrollTop = kasten.scrollHeight;
    const texte = Array.from(kasten.querySelectorAll('p, li, nw-text')).filter((t) => t.getBoundingClientRect().height > 0);
    const letzter = texte[texte.length - 1]!;
    /* Der Rahmen: das nächste Element über dem Text, das eine Linie unten trägt. */
    let r: Element | null = letzter.parentElement;
    while (r && parseFloat(getComputedStyle(r).borderBottomWidth) === 0) r = r.parentElement;
    const rahmen = r ?? kasten;
    return {
      unten: rahmen.getBoundingClientRect().bottom - letzter.getBoundingClientRect().bottom,
      rahmen: rahmen === kasten ? 'kasten' : rahmen.className,
    };
  });
}

test('the quick view frame encloses all of its paper and text', async ({ leitung, spielerin, api, eindeutig }, info) => {
  const fertig = { 'Status.status': 'ready' };
  const lang = await api.anlegen('leitung', 'Place', eindeutig('Long pier'), {
    fields: { ...fertig, 'Description.description': LANG },
  });
  const hier = await api.anlegen('leitung', 'Place', eindeutig('Harbour'), {
    fields: { ...fertig, 'Description.description': `See [[${lang.id}|the long pier]].` },
  });
  for (const [rolle, seite] of [['leitung', leitung], ['spielerin', spielerin]] as const) {
    await seite.goto(`/artikel/${hier.id}`);
    await seite.getByText('the long pier', { exact: true }).click();
    const kurz = seite.getByRole('dialog', { name: 'Quick view' });
    await expect(kurz.getByText('Paragraph 14:')).toBeAttached();
    const { unten, rahmen } = await rahmenLuecke(seite);
    expect(unten, `Rahmen (${rahmen}) endet vor dem Text`).toBeGreaterThanOrEqual(0);
    /* Der Rahmen ist der Kasten, der das Papier trägt — kein Papier ausserhalb. */
    expect(rahmen).toBe('kasten');
    await info.attach(`kurzansicht-${rolle}-${info.project.name}`, { body: await kurz.screenshot(), contentType: 'image/png' });
    await seite.keyboard.press('Escape');
  }
});
