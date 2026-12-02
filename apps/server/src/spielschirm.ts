/**
 * **Was Play zeigt** (D106, REQ-409).
 *
 * `GET /api/play/dashboards` — je Dashboard, das eine aufgeschaltete Ebene
 * der laufenden Kampagne in ihrem Manifest nennt (`Layer.play`), ein
 * Eintrag mit den Ebenen, die es bringen. Der Tisch (Karte, Initiative)
 * ist Play selbst und steht nicht in der Liste.
 *
 * Bringt eine Ebene die Besitzübersicht (`holdings`), kommen die Orte mit,
 * an denen Gebäude mit Ausbau oder Besitzer hängen — die Strassen,
 * Distrikte und Siedlungen, die die Übersicht zeigen kann. So braucht
 * Play keinen zweiten Abruf, um zu sagen, wohin es geht (P1).
 *
 * **Gesiebt wie jede Route:** eine Ebene, die jemand nicht sieht, bringt
 * ihm nichts, und ein Ort, den er nicht sieht, steht nicht da. Ein Sieb
 * für die Ebenen, eines für die Orte (P4).
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { User } from './auth.js';
import type { Repository } from './repo.js';
import {
  tavernInputs,
  OWNED_BY_RELATION,
  PARTY_RELATION,
  STAGE_RELATION,
  entityName,
  isLayer,
  partiesOf,
  playDashboards,
  sessionState,
  primaryInterface,
  typeChain,
  campaignStateOf,
  campaignBoardOf,
  CAMPAIGN_MODES,
  CAMPAIGN_STATE_CARD,
  type Entity,
  type PlayDashboardEntry,
  type CampaignMode,
  type validateEntity,
} from '@nw/model';
import { leitetTisch } from './wuerfe.js';
import { kontoKampagne } from './kampagne.js';

interface Stand {
  alle: Entity[];
  map: Map<string, Entity>;
}

type Sieb = (request: FastifyRequest, entities: Entity[], bestand?: Map<string, Entity>) => Promise<Entity[]>;

type Schreiben = (entity: Entity) => Promise<{ stored: Entity } | { issues: ReturnType<typeof validateEntity> }>;

export interface SpielschirmDeps {
  repo: Repository;
  /** Für den Stand der Kampagne (REQ-411): geschrieben wird durch `validateEntity`. */
  schreibeGeprueft?: Schreiben;
  viewerOf: (request: FastifyRequest) => Promise<User | null>;
  roh: () => Promise<Stand>;
  sieve: Sieb;
}

export interface PlayDashboards {
  campaign: { id: string; name: string } | null;
  dashboards: PlayDashboardEntry[];
  /** Nur, wenn eine Ebene `holdings` bringt: die Orte mit Gebäuden. */
  holdings?: { id: string; name: string; buildings: number }[];
}

/** Ein Artikel am Spieltisch: Id und Name, nichts darüber hinaus. */
interface Kurz {
  id: string;
  name: string;
}

/**
 * **Der Spieltisch** (Auftrag der Leitung 01.12.2026, REQ-409):
 * alles, was eine Sitzung am Tisch braucht, in **einem** Abruf (P1) —
 * die laufende Sitzung mit Karte, Begegnung, Szene und Boards, die eigenen
 * Figuren, die Gruppe mit allen Mitgliedern und ihrem Inventar und was der
 * Gruppe gehört (Allee). Gezeichnet wird mit den Teilen der Artikelseite
 * (Bogen, Zug, Inventar, Kurzansicht); die holt die Oberfläche erst, wenn
 * ein Bereich offen ist.
 */
export interface PlayTable {
  campaign: Kurz | null;
  leads: boolean;
  session: (Kurz & { map: Kurz | null; encounter: Kurz | null; scene: Kurz | null }) | null;
  /**
   * Boards der Sitzung zuerst (`of: 'session'`), dann das der Kampagne —
   * die Bühne von Play nimmt das erste. **Die Leitung** bekommt das der
   * Kampagne auch ohne Sitzung und dazu die weiteren aus
   * `CampaignState.playBoards` (`of: 'extra'`, REQ-412); Spielende nicht.
   */
  boards: (Kurz & { of: 'session' | 'campaign' | 'extra' })[];
  /**
   * **Der Stand der Kampagne** (REQ-411): aktuelle Sitzung und Modus — für
   * alle (Spielende sehen „noch nicht begonnen"); die Liste der Sitzungen
   * zur Wahl und die weiteren Boards nur die Leitung.
   */
  state: { session: Kurz | null; mode: CampaignMode | null; sessions?: Kurz[]; playBoards?: Kurz[] };
  /** Die Figuren dieses Kontos in dieser Kampagne. */
  characters: Kurz[];
  parties: (Kurz & { inventory: Kurz | null; members: (Kurz & { own: boolean; type: string })[] })[];
  /** Orte, die der Gruppe oder einer ihrer Figuren gehören (REQ-400), mit Stufe. */
  holdings: (Kurz & { stage: number; owner: string; street: Kurz | null })[];
}

export function registerSpielschirm(app: FastifyInstance, deps: SpielschirmDeps): void {
  const { repo, viewerOf, roh, sieve } = deps;

  /**
   * **Den Stand der Kampagne setzen** (REQ-411, REQ-412): aktuelle Sitzung,
   * Modus `prep`/`play` und die weiteren Boards der Leitung in Play
   * (`boards` ganz, oder `addBoard`/`removeBoard` einzeln). Nur
   * die Leitung dieser Kampagne (oder die Verwaltung); was nicht genannt
   * ist, bleibt, `null` leert. Sitzung und Boards müssen der Leitung
   * sichtbar und von der richtigen Art sein; geschrieben wird durch
   * `validateEntity` — die Änderung geht über den Live-Kanal an jeden
   * Schirm, der der Kampagne folgt.
   */
  app.put<{ Params: { c: string }; Body: { session?: unknown; mode?: unknown; boards?: unknown; addBoard?: unknown; removeBoard?: unknown } | null }>('/api/campaigns/:c/state', async (request, reply) => {
    const user = await viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Sign in first.' });
    if (!deps.schreibeGeprueft) return reply.code(503).send({ error: 'The campaign state cannot be set here.' });
    const stand = await roh();
    const registry = await repo.getRegistry();
    const kampagne = stand.map.get(request.params.c);
    if (!kampagne || !typeChain(registry, primaryInterface(kampagne)).includes('Campaign'))
      return reply.code(404).send({ error: 'There is no such campaign. Choose the running campaign in the header.' });
    if (!leitetTisch(user, kampagne.id)) return reply.code(403).send({ error: 'Only the GM of this campaign sets its current session and mode. Ask the GM.' });
    const body = request.body ?? {};
    const k = { ...((kampagne.components?.[CAMPAIGN_STATE_CARD] as Record<string, unknown> | undefined) ?? {}) };
    const art = (id: string, t: string) => {
      const e = stand.map.get(id);
      return e && typeChain(registry, primaryInterface(e)).includes(t) ? e : null;
    };
    if ('session' in body) {
      if (body.session === null || body.session === '') delete k['currentSession'];
      else if (typeof body.session === 'string' && art(body.session, 'Session') && (await sieve(request, [art(body.session, 'Session')!], stand.map)).length)
        k['currentSession'] = body.session;
      else return reply.code(400).send({ error: 'That is not a session of this campaign. Choose one from the list.' });
    }
    if ('mode' in body) {
      if (body.mode === null) delete k['mode'];
      else if (!(CAMPAIGN_MODES as readonly unknown[]).includes(body.mode)) return reply.code(400).send({ error: 'The mode is either prep or play. Choose one of the two buttons.' });
      else k['mode'] = body.mode;
    }
    if ('boards' in body) {
      const ids = Array.isArray(body.boards) ? [...new Set(body.boards.filter((b): b is string => typeof b === 'string'))] : null;
      const bretter = (ids ?? []).map((id) => art(id, 'Board'));
      if (!ids || bretter.some((b) => !b)) return reply.code(400).send({ error: 'Only boards can be added to Play. Choose boards from the list.' });
      if ((await sieve(request, bretter as Entity[], stand.map)).length !== bretter.length) return reply.code(400).send({ error: 'Only boards you can see can be added to Play.' });
      if (ids.length) k['playBoards'] = ids;
      else delete k['playBoards'];
    }
    /* Ein Board dazu oder weg, ohne die ganze Liste zu schicken: zwei Schirme
       der Leitung überschreiben einander so nicht. */
    if ('addBoard' in body || 'removeBoard' in body) {
      let liste = campaignStateOf({ ...kampagne, components: { ...kampagne.components, [CAMPAIGN_STATE_CARD]: k } }).boards;
      if (typeof body.removeBoard === 'string') liste = liste.filter((b) => b !== body.removeBoard);
      if (body.addBoard !== undefined) {
        const b = typeof body.addBoard === 'string' ? art(body.addBoard, 'Board') : null;
        if (!b) return reply.code(400).send({ error: 'Only boards can be added to Play. Choose a board from the list.' });
        if (!(await sieve(request, [b], stand.map)).length) return reply.code(400).send({ error: 'Only boards you can see can be added to Play.' });
        if (!liste.includes(b.id)) liste = [...liste, b.id];
      }
      if (liste.length) k['playBoards'] = liste;
      else delete k['playBoards'];
    }
    const w = await deps.schreibeGeprueft({ ...kampagne, components: { ...kampagne.components, [CAMPAIGN_STATE_CARD]: k } });
    if ('issues' in w) return reply.code(422).send({ error: `The campaign was not changed: ${w.issues.map((i) => i.message ?? i.code).join('; ')}.` });
    return reply.send(campaignStateOf(w.stored));
  });

  app.get('/api/play/dashboards', async (request, reply) => {
    const user = await viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Sign in first.' });
    const stand = await roh();
    const registry = await repo.getRegistry();
    const kampagne = kontoKampagne(stand.map, registry.settings ?? null);
    if (!kampagne) return reply.send({ campaign: null, dashboards: [] } satisfies PlayDashboards);

    const ebenen = stand.alle.filter((e) => isLayer(e));
    const sicht = new Set((await sieve(request, ebenen, stand.map)).map((e) => e.id));
    const dashboards = playDashboards(stand.map, kampagne, (l) => sicht.has(l.id));
    const out: PlayDashboards = { campaign: { id: kampagne.id, name: entityName(kampagne) }, dashboards };

    if (dashboards.some((d) => d.key === 'holdings')) {
      const ort = (e: Entity) => typeChain(registry, primaryInterface(e)).includes('Place');
      /* Ein Gebäude zählt, wenn es eine Stufe, einen Ausbau oder einen
         Besitzer nennt oder eine Taverne ist (Play › Alley, REQ-406) —
         dieselbe Frage wie die Zeilen der Übersicht. */
      const gebaeude = stand.alle.filter(
        (e) => ort(e) && (!!tavernInputs(e) || (e.relations ?? []).some((r) => r.type === STAGE_RELATION || r.type === OWNED_BY_RELATION)),
      );
      const je = new Map<string, Entity[]>();
      for (const g of gebaeude) {
        for (const r of g.relations ?? []) {
          if (r.type !== 'partOf') continue;
          const ziel = stand.map.get(r.to);
          if (ziel && ort(ziel)) (je.get(ziel.id) ?? je.set(ziel.id, []).get(ziel.id)!).push(g);
        }
      }
      const kandidaten = [...je.keys()].map((id) => stand.map.get(id)!);
      const gesiebt = await sieve(request, [...kandidaten, ...gebaeude], stand.map);
      const sieht = new Set(gesiebt.map((e) => e.id));
      out.holdings = kandidaten
        .filter((o) => sieht.has(o.id))
        .map((o) => ({ id: o.id, name: entityName(o), buildings: je.get(o.id)!.filter((g) => sieht.has(g.id)).length }))
        .filter((o) => o.buildings > 0)
        .sort((a, b) => a.name.localeCompare(b.name, 'de'));
    }
    return reply.send(out);
  });

  /**
   * `GET /api/play/table` — der Spieltisch (siehe `PlayTable`). Welche
   * Sitzung läuft, sagt `?session=`; sonst die jüngste mit Karte oder
   * Begegnung, sonst die jüngste überhaupt (nach Weltzeit, dann Nummer) —
   * dieselbe Regel wie `GET /api/play`. **Gesiebt wie jede Route**: ein
   * Sieb über alles, was die Antwort nennt; was jemand nicht sieht, steht
   * nicht da, auch nicht als Name.
   */
  app.get<{ Querystring: { session?: string } }>('/api/play/table', async (request, reply) => {
    const user = await viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Sign in first.' });
    const stand = await roh();
    const registry = await repo.getRegistry();
    const kampagne = kontoKampagne(stand.map, registry.settings ?? null);
    const rolle = kampagne ? user.roles?.[kampagne.id] : undefined;
    const leads = !!user.isAdmin || rolle === 'gm' || rolle === 'co-gm';
    const leer: PlayTable = { campaign: null, leads, session: null, boards: [], characters: [], parties: [], holdings: [], state: { session: null, mode: null } };
    if (!kampagne) return reply.send(leer);

    const typ = (e: Entity) => typeChain(registry, primaryInterface(e));
    const zeit = (e: Entity) => {
      const t = Number((e.components?.['Time'] as { sort?: unknown } | undefined)?.sort);
      return Number.isFinite(t) ? t : Number.NEGATIVE_INFINITY;
    };
    const nummer = (e: Entity) => String((e.components?.['Identity'] as { id?: unknown } | undefined)?.id ?? '');

    /* Die Kandidaten, roh: Gruppen der Kampagne, ihre Mitglieder, Inventare, Sitzungen, Boards, Besitz. */
    const gruppen = partiesOf(stand.map, kampagne.id);
    const gruppenIds = new Set(gruppen.map((g) => g.id));
    const mitglieder = stand.alle.filter((e) => (e.relations ?? []).some((r) => r.type === PARTY_RELATION && gruppenIds.has(r.to)));
    const mitgliedIds = new Set(mitglieder.map((m) => m.id));
    const inventare = gruppen.map((g) => carries(g)).filter((x): x is string => !!x).map((i) => stand.map.get(i)).filter((x): x is Entity => !!x);
    const sitzungen = stand.alle.filter((e) => typ(e).includes('Session'));
    const traeger = new Set([...gruppenIds, ...mitgliedIds]);
    const besitz = stand.alle.filter((e) => typ(e).includes('Place') && (e.relations ?? []).some((r) => r.type === OWNED_BY_RELATION && traeger.has(r.to)));
    const strassen = besitz.flatMap((b) => (b.relations ?? []).filter((r) => r.type === 'partOf').map((r) => stand.map.get(r.to))).filter((x): x is Entity => !!x);

    const gesiebt = await sieve(request, [...gruppen, ...mitglieder, ...inventare, ...sitzungen, ...besitz, ...strassen], stand.map);
    const sieht = new Map(gesiebt.map((e) => [e.id, e]));
    const kurz = (e: Entity | undefined): Kurz | null => (e && sieht.has(e.id) ? { id: e.id, name: entityName(e) } : null);

    /* Die Sitzung am Tisch. */
    const sichtbareSitzungen = sitzungen.filter((e) => sieht.has(e.id)).sort((a, b) => zeit(b) - zeit(a) || nummer(b).localeCompare(nummer(a)) || a.id.localeCompare(b.id));
    const laeuft = (e: Entity) => {
      const st = sessionState(e) as { activeMap?: unknown; activeEncounter?: unknown };
      return typeof st.activeMap === 'string' || typeof st.activeEncounter === 'string';
    };
    /* REQ-411: die aktuelle Sitzung der Kampagne geht vor „jüngste, die läuft". */
    const stand0 = campaignStateOf(kampagne);
    const sitzung =
      sichtbareSitzungen.find((e) => e.id === request.query.session) ??
      sichtbareSitzungen.find((e) => e.id === stand0.session) ??
      sichtbareSitzungen.find(laeuft) ??
      sichtbareSitzungen[0] ??
      null;
    let session: PlayTable['session'] = null;
    let boards: PlayTable['boards'] = [];
    /* REQ-412: die Leitung hat das Board der Kampagne immer und dazu die weiteren aus `playBoards`. */
    let extra: Kurz[] = [];
    if (leads) {
      const kandidaten = [campaignBoardOf(stand.map, kampagne.id), ...stand0.boards.map((id) => stand.map.get(id))].filter(
        (e): e is Entity => !!e && typ(e).includes('Board'),
      );
      const gesehen = new Map((await sieve(request, kandidaten, stand.map)).map((e) => [e.id, e]));
      const kb = campaignBoardOf(stand.map, kampagne.id);
      if (!sitzung && kb && gesehen.has(kb.id)) boards = [{ id: kb.id, name: entityName(kb), of: 'campaign' }];
      extra = stand0.boards.filter((id) => gesehen.has(id)).map((id) => ({ id, name: entityName(gesehen.get(id)) }));
    }
    if (sitzung) {
      const st = sessionState(sitzung) as { activeMap?: unknown; activeEncounter?: unknown; activeScene?: unknown };
      const ids = [st.activeMap, st.activeEncounter, st.activeScene].filter((x): x is string => typeof x === 'string');
      /* Boards der Sitzung (`partOf`) und der Kampagne (das Startboard, T-342). */
      const bretter = stand.alle.filter(
        (e) => typ(e).includes('Board') && (e.relations ?? []).some((r) => r.type === 'partOf' && (r.to === sitzung.id || r.to === kampagne.id)),
      );
      const zweit = new Map((await sieve(request, [...ids.map((i) => stand.map.get(i)).filter((x): x is Entity => !!x), ...bretter], stand.map)).map((e) => [e.id, e]));
      const k2 = (id: unknown): Kurz | null => (typeof id === 'string' && zweit.has(id) ? { id, name: entityName(zweit.get(id)) } : null);
      session = { id: sitzung.id, name: entityName(sitzung), map: k2(st.activeMap), encounter: k2(st.activeEncounter), scene: k2(st.activeScene) };
      const vonSitzung = (b: Entity) => (b.relations ?? []).some((r) => r.type === 'partOf' && r.to === sitzung.id);
      boards = bretter
        .filter((b) => zweit.has(b.id))
        .map((b) => ({ id: b.id, name: entityName(b), of: vonSitzung(b) ? ('session' as const) : ('campaign' as const) }))
        .sort((a, b) => Number(a.of === 'campaign') - Number(b.of === 'campaign') || a.name.localeCompare(b.name, 'de'));
    }

    /* Die eigenen Figuren: die das Konto führt und die in dieser Kampagne stehen. */
    const eigene = new Set((user.actorIds ?? []).filter((id) => sieht.has(id) || stand.map.has(id)));
    const characters = [...eigene]
      .map((id) => stand.map.get(id))
      .filter((e): e is Entity => !!e && (mitgliedIds.has(e.id) || !mitgliedIds.size))
      .map((e) => ({ id: e.id, name: entityName(e) }));

    const parties = gruppen
      .filter((g) => sieht.has(g.id))
      .map((g) => ({
        id: g.id,
        name: entityName(g),
        inventory: kurz(stand.map.get(carries(g) ?? '')),
        members: mitglieder
          .filter((m) => sieht.has(m.id) && (m.relations ?? []).some((r) => r.type === PARTY_RELATION && r.to === g.id))
          .map((m) => ({ id: m.id, name: entityName(m), own: eigene.has(m.id), type: primaryInterface(m) }))
          .sort((a, b) => Number(b.own) - Number(a.own) || a.name.localeCompare(b.name, 'de')),
      }));

    const holdings = besitz
      .filter((b) => sieht.has(b.id))
      .map((b) => {
        const wem = (b.relations ?? []).find((r) => r.type === OWNED_BY_RELATION && traeger.has(r.to) && sieht.has(r.to));
        const strasse = (b.relations ?? []).find((r) => r.type === 'partOf' && sieht.has(r.to));
        const stage = Number((b.components?.['Place'] as { stage?: unknown } | undefined)?.stage);
        return {
          id: b.id,
          name: entityName(b),
          stage: Number.isFinite(stage) ? stage : 0,
          owner: wem ? entityName(stand.map.get(wem.to)) : '',
          street: strasse ? { id: strasse.to, name: entityName(stand.map.get(strasse.to)) } : null,
        };
      })
      .sort((a, b) => (a.street?.name ?? '').localeCompare(b.street?.name ?? '', 'de') || a.name.localeCompare(b.name, 'de'));

    const schon = new Set(boards.map((b) => b.id));
    boards = [...boards, ...extra.filter((b) => !schon.has(b.id)).map((b) => ({ ...b, of: 'extra' as const }))];
    const aktuell = stand0.session ? sichtbareSitzungen.find((e) => e.id === stand0.session) : undefined;
    const state: PlayTable['state'] = {
      session: aktuell ? { id: aktuell.id, name: entityName(aktuell) } : null,
      mode: stand0.mode,
      ...(leads ? { sessions: sichtbareSitzungen.map((e) => ({ id: e.id, name: entityName(e) })), playBoards: extra } : {}),
    };

    return reply.send({
      campaign: { id: kampagne.id, name: entityName(kampagne) },
      leads,
      session,
      boards,
      state,
      characters,
      parties,
      holdings,
    } satisfies PlayTable);
  });
}

const carries = (e: Entity | undefined): string | null => (e?.relations ?? []).find((r) => r.type === 'carries')?.to ?? null;
