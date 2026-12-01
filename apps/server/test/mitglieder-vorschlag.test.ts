/**
 * **Vorschläge beim Dazunehmen eines Mitglieds** (REQ-241): die Leitung
 * tippt einen Namen und bekommt passende Konten — ohne die, die schon am
 * Tisch sitzen, ohne gesperrte, ab zwei Zeichen. Ein Mitleiter und eine
 * Spielerin bekommen nichts: die Kontoliste bleibt bei der Verwaltung.
 */
import { describe, expect, it } from 'vitest';
import type { Entity } from '@nw/model';
import { tisch } from './hilfen/tisch.js';

const runde: Entity = {
  id: 'camp_nebel',
  interfaces: ['Campaign'],
  name: 'Nebelwacht',
  components: { Identity: { name: 'Nebelwacht', id: 'campaign-0001', aliases: [] } },
  relations: [],
};

async function aufbau() {
  return tisch({
    kampagne: 'camp_nebel',
    artikel: [runde],
    konten: {
      Mira: { roles: { camp_nebel: 'gm' } },
      Ugo: { roles: { camp_nebel: 'co-gm' } },
      Sela: { roles: { camp_nebel: 'player' } },
      Selina: {},
      Marisa: {},
      Tom: {},
    },
  });
}
type T = Awaited<ReturnType<typeof aufbau>>;
const vorschlag = (t: T, wer: string, q: string) => t.als(wer, 'GET', `/api/campaigns/camp_nebel/members/suggest?q=${encodeURIComponent(q)}`);

describe('GET /api/campaigns/:c/members/suggest', () => {
  it('nennt passende Konten, Wortanfang zuerst, ohne Mitglieder', async () => {
    const t = await aufbau();
    const r = await vorschlag(t, 'Mira', 'se');
    expect(r.statusCode).toBe(200);
    /* Sela sitzt schon am Tisch. */
    expect((r.json() as { accounts: { name: string }[] }).accounts.map((a) => a.name)).toEqual(['Selina']);
    expect((await vorschlag(t, 'Mira', 'ri')).json()).toEqual({ accounts: [{ id: t.ids.get('Marisa'), name: 'Marisa' }] });
  });

  it('unter zwei Zeichen nichts', async () => {
    const t = await aufbau();
    expect((await vorschlag(t, 'Mira', 's')).json()).toEqual({ accounts: [] });
  });

  it('nur die Leitung, die Mitglieder ändern darf', async () => {
    const t = await aufbau();
    expect((await vorschlag(t, 'Ugo', 'se')).statusCode).toBe(403);
    expect((await vorschlag(t, 'Sela', 'se')).statusCode).toBe(403);
  });
});
