import { describe, expect, it } from 'vitest';
import { seedRegistry } from '@nw/registry';
import { CAMPAIGN_SETTING, type Entity } from '@nw/model';
import { buildApp } from '../src/app.js';
import { InMemoryRepository } from '../src/repo.js';
import { hashPassword } from '../src/auth.js';

/* Das Handwerks-Dashboard für die Leitung (1.12.): auf dev 133 s, weil
   „Known by" je Figur und Rezept `knows` fragte und `knows` je Frage den
   ganzen Bestand nach Bündeln absuchte. Hier im Kleinen: 5 Figuren, 400
   Rezepte mit je einer Information, 60 000 weitere Artikel mit Kanten. Erfundene
   Artikel. */

const PW = 'nebel-wacht-am-tor';
const art = (id: string, typ: string, name: string, extra: Partial<Entity> = {}): Entity => ({
  id, interfaces: [typ], name, components: { Identity: { name, id }, ...(extra.components ?? {}) }, relations: extra.relations ?? [],
});

describe('Handwerks-Dashboard der Leitung bei viel Bestand', () => {
  it('antwortet in wenigen Sekunden und sagt richtig, wer was kennt — auch über ein Bündel', async () => {
    const bestand: Entity[] = [
      art('k', 'Campaign', 'Run'),
      art('g', 'Party', 'Band', { relations: [{ id: 'g~1', type: 'partyOf', to: 'k' }] }),
    ];
    for (let f = 0; f < 5; f++) bestand.push(art(`f${f}`, 'Creature', `Hero ${f}`, { relations: [{ id: `f${f}~1`, type: 'memberOfParty', to: 'g' }] }));
    for (let r = 0; r < 400; r++) {
      bestand.push(art(`i${r}`, 'Information', `Lore ${r}`, { relations: r === 7 ? [{ id: 'i7~k', type: 'knownBy', to: 'f1' }] : [] }));
      bestand.push(art(`r${r}`, 'Recipe', `Recipe ${r}`, { relations: [{ id: `r${r}~k`, type: 'knowledge', to: `i${r}` }] }));
    }
    /* Ein Bündel, das Information 9 enthält und Figur 3 bekannt ist. */
    bestand.push(art('b', 'Knowledge', 'Bundle', { relations: [{ id: 'b~1', type: 'includes', to: 'i9' }, { id: 'b~2', type: 'knownBy', to: 'f3' }] }));
    /* Viel Bestand mit Kanten, wie ein eingelesenes Regelwerk: jede Frage nach
       Bündeln über alles kostet hier Sekunden, ein Index einen Durchlauf. */
    for (let x = 0; x < 60000; x++) {
      bestand.push(art(`x${x}`, 'Item', `Filler ${x}`, { relations: [0, 1, 2, 3].map((n) => ({ id: `x${x}~${n}`, type: 'inLayer', to: `l${n}` })) }));
    }

    const registry = { ...seedRegistry, settings: { ...(seedRegistry.settings ?? {}), [CAMPAIGN_SETTING]: 'k' } };
    const repo = new InMemoryRepository(registry, bestand);
    const app = buildApp({ repo });
    await repo.putUser({ id: 'u_l', name: 'leitung', passwordHash: await hashPassword(PW), isAdmin: false, actorIds: [], roles: { k: 'gm' } });
    const login = await app.inject({ method: 'POST', url: '/api/login', payload: { name: 'leitung', password: PW } });
    const cookie = `nw_session=${login.cookies.find((c) => c.name === 'nw_session')?.value ?? ''}`;
    /* Einmal warm: der Stand wird gelesen und gecacht. */
    await app.inject({ method: 'GET', url: '/api/me', headers: { cookie } });

    const start = performance.now();
    const res = await app.inject({ method: 'GET', url: '/api/crafting/overview', headers: { cookie } });
    const dauer = performance.now() - start;
    expect(res.statusCode, res.body).toBe(200);
    const s = res.json();
    expect(s.recipes.find((x: { id: string }) => x.id === 'r7').knownBy).toEqual(['f1']);
    expect(s.recipes.find((x: { id: string }) => x.id === 'r9').knownBy).toEqual(['f3']);
    expect(s.recipes.find((x: { id: string }) => x.id === 'r8').knownBy).toEqual([]);
    expect(dauer, `${Math.round(dauer)} ms`).toBeLessThan(3000);
  }, 120_000);
});
