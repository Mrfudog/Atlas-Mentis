/**
 * **Inspiration nach Arcadia am Tisch** (REQ-407; Logik in
 * `packages/model/src/inspiration.ts`).
 *
 * - `GET /api/inspiration` — gilt die Mechanik, die Figuren der Gruppe mit
 *   Punkten, Potenz und Grenze (für alle am Tisch sichtbar), offene
 *   Angebote, natürliche Einsen seit Sitzungsbeginn, die Optionen mit ihrem
 *   Regelartikel und das Protokoll.
 * - `POST /api/inspiration/session-start` — Leitung: je Figur ein Punkt
 *   und eine Potenz (nach `Campaign.inspirationStart`), mit Protokoll.
 * - `POST /api/inspiration/spend` `{actor, use, note?}` — eigene Figur oder
 *   Leitung: ein Punkt weg.
 * - `POST /api/inspiration/offer` `{from, to}` — eigene Figur: die Potenz
 *   anbieten. Bietet die Leitung an, gilt es sofort.
 * - `POST /api/inspiration/decide` `{from, accept}` — Leitung bestätigt
 *   oder legt ein Veto ein; die Spielerin zieht ihr eigenes Angebot zurück.
 * - `POST /api/inspiration/nat1` `{roll, accept}` — eigene Figur oder
 *   Leitung: die natürliche 1 bringt einen Punkt (oder nicht).
 * - `POST /api/inspiration/award` `{actor, points?, potency?, rest?, note?}`
 *   — Leitung: für heldenhafte Taten, Korrekturen, die lange Rast.
 *
 * Geschrieben wird `Vitals` an der Figur durch `validateEntity` wie jede
 * Änderung; der Live-Kanal meldet sie. Jede Buchung steht im Protokoll
 * (`event_log`, `name: 'inspiration'`, `subject` die Figur).
 */

import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  INSPIRATION_EVENT,
  INSPIRATION_REFUSALS,
  INSPIRATION_RULE_KEY,
  INSPIRATION_USES,
  atSessionStart,
  entityName,
  gainPoints,
  inspirationApplies,
  campaignsOf,
  capFor,
  primaryInterface,
  inspirationEventText,
  inspirationRulesOf,
  inspirationStateOf,
  inspirationUsesFor,
  isNat1Candidate,
  offerPotency,
  partiesOf,
  partyMembers,
  settleOffer,
  spendInspiration,
  statblockOfCreature,
  tableRole,
  type Entity,
  type InspirationEvent,
  type InspirationPatch,
  type InspirationRules,
  type InspirationRefusal,
  type InspirationState,
  type RollPayload,
  type validateEntity,
} from '@nw/model';
import type { User } from './auth.js';
import type { ChangeFeed } from './live.js';
import type { Repository, StoredEvent } from './repo.js';
import { kontoKampagne } from './kampagne.js';
import { leitetTisch, tischSitzung } from './wuerfe.js';

interface Stand {
  alle: Entity[];
  map: Map<string, Entity>;
}

export interface InspirationDeps {
  repo: Repository;
  viewerOf: (request: FastifyRequest) => Promise<User | null>;
  roh: () => Promise<Stand>;
  sieve: (request: FastifyRequest, entities: Entity[], bestand?: Map<string, Entity>) => Promise<Entity[]>;
  schreibeGeprueft: (entity: Entity) => Promise<{ stored: Entity } | { issues: ReturnType<typeof validateEntity> }>;
  /** Der Live-Kanal: von hier hört der Sitzungsbeginn von selbst (`inspirationAuto: session`). */
  feed?: ChangeFeed;
}

/** So weit zurück liest das Protokoll Würfe und Einträge. */
const FENSTER = 500;

/** Der Stand einer Figur, mit ihrer Grenze nach der Regel der Kampagne (REQ-410). */
function stand(map: Map<string, Entity>, figur: Entity, rules: Pick<InspirationRules, 'max'>): InspirationState {
  return inspirationStateOf(figur, capFor(rules, figur, statblockOfCreature(figur, map)));
}

/** Läuft an dieser Sitzung etwas (Karte, Kampf, Szene)? Dieselbe Frage wie `tischSitzung`. */
export function sitzungLaeuft(e: Entity): boolean {
  const st = (e.components?.['Session'] ?? e.components?.['SessionState'] ?? {}) as Record<string, unknown>;
  return ['activeMap', 'activeEncounter', 'activeScene'].some((k) => typeof st[k] === 'string' && st[k]);
}

/** `Vitals` mit dem Patch — `undefined` leert das Feld. */
export function mitVitals(figur: Entity, patch: InspirationPatch): Entity {
  const v: Record<string, unknown> = { ...((figur.components?.['Vitals'] ?? {}) as Record<string, unknown>) };
  for (const [k, w] of Object.entries(patch)) {
    if (w === undefined || w === false) delete v[k];
    else v[k] = w;
  }
  return { ...figur, components: { ...figur.components, Vitals: v } };
}

/** Die Figuren der Gruppe(n) der Kampagne, nach Namen. */
export function gruppenFiguren(map: Map<string, Entity>, kampagne: Entity | null): Entity[] {
  if (!kampagne) return [];
  const raus = new Map<string, Entity>();
  for (const p of partiesOf(map, kampagne.id)) for (const f of partyMembers(map, p.id)) raus.set(f.id, f);
  return [...raus.values()].sort((a, b) => entityName(a).localeCompare(entityName(b)));
}

const ref = (e: Entity): { id: string; name: string } => ({ id: e.id, name: entityName(e) });

export function registerInspiration(app: FastifyInstance, deps: InspirationDeps): void {
  const { repo, viewerOf, roh, sieve, schreibeGeprueft } = deps;

  /** Was jede Route braucht: Konto, Kampagne, ob sie gilt, wer leitet. */
  async function lage(request: FastifyRequest) {
    const user = await viewerOf(request);
    if (!user) return null;
    const st = await roh();
    const kampagne = kontoKampagne(st.map, (await repo.getRegistry()).settings ?? null);
    const kid = kampagne?.id ?? null;
    const lead = leitetTisch(user, kid);
    const rolle = kid ? tableRole({ roles: user.roles ?? {} }, kid) : null;
    const applies = inspirationApplies(st.map, kampagne);
    const figuren = gruppenFiguren(st.map, kampagne);
    const eigene = new Set(user.actorIds ?? []);
    const rules = inspirationRulesOf(kampagne);
    return { user, st, kampagne, kid, lead, rolle, applies, figuren, eigene, rules };
  }
  type Lage = NonNullable<Awaited<ReturnType<typeof lage>>>;

  async function protokoll(l: Lage, subject: string | undefined, e: Omit<InspirationEvent, 'campaign' | 'by'>): Promise<void> {
    const sitzung = tischSitzung(l.st.alle);
    const payload: InspirationEvent = { ...e, campaign: l.kid, session: sitzung?.id ?? null, by: { id: l.user.id, name: l.user.name } };
    await repo.appendEvent(INSPIRATION_EVENT, subject, payload);
  }

  /** Schreibt eine Figur; gibt bei einem Fehler die Antwort zurück. */
  async function schreib(figur: Entity, patch: InspirationPatch): Promise<string | null> {
    const r = await schreibeGeprueft(mitVitals(figur, patch));
    return 'issues' in r ? r.issues.map((i) => i.message).join('; ') : null;
  }

  const absage = (reply: { code: (n: number) => { send: (b: unknown) => unknown } }, r: InspirationRefusal) =>
    reply.code(r === 'not_allowed' ? 403 : 409).send({ error: INSPIRATION_REFUSALS[r], code: r });

  /** Die Figur aus der Gruppe, die das Konto führen darf (eigene) oder die Leitung. */
  function figurFuer(l: Lage, id: unknown, eigenNoetig = true): Entity | null {
    const f = typeof id === 'string' ? l.figuren.find((x) => x.id === id) : undefined;
    if (!f) return null;
    if (eigenNoetig && !l.lead && !l.eigene.has(f.id)) return null;
    return f;
  }

  /** Die natürlichen Einsen seit dem letzten Sitzungsbeginn, die noch niemand entschieden hat. */
  async function offeneEinsen(l: Lage, protokollEintraege: StoredEvent[]) {
    const seit = protokollEintraege.find((e) => (e.payload as InspirationEvent | undefined)?.kind === 'sessionStart')?.at ?? null;
    const entschieden = new Set(
      protokollEintraege.flatMap((e) => {
        const p = e.payload as InspirationEvent | undefined;
        return p?.roll && (p.kind === 'nat1' || p.kind === 'nat1Declined') ? [p.roll] : [];
      }),
    );
    const ids = new Set(l.figuren.map((f) => f.id));
    const wuerfe = await repo.listEvents({ name: 'roll', limit: FENSTER });
    return wuerfe
      .filter((w) => !seit || w.at >= seit)
      .filter((w) => !entschieden.has(w.id))
      .flatMap((w) => {
        const p = (w.payload ?? {}) as RollPayload;
        if (p.campaign && p.campaign !== l.kid) return [];
        if (!isNat1Candidate(p) || !ids.has(p.actor!.id)) return [];
        /* Verdeckte Würfe sieht nur die Leitung — und wer gewürfelt hat. */
        if (p.hidden && !l.lead && p.by?.id !== l.user.id) return [];
        return [{ roll: w.id, at: w.at, actor: p.actor!, label: p.label ?? null, expr: p.expr, mine: l.eigene.has(p.actor!.id) }];
      });
  }

  app.get('/api/inspiration', async (request, reply) => {
    const l = await lage(request);
    if (!l) return reply.code(401).send({ error: 'Nicht angemeldet' });
    const rules = inspirationRulesOf(l.kampagne);
    if (!l.applies) return { applies: false, rules, lead: l.lead, characters: [], uses: [], nat1: [], log: [] };
    /* Die Gruppe sieht, wer wie viel hat — gesiebt nur, ob die Figur überhaupt da ist. */
    const sichtbar = new Set((await sieve(request, l.figuren, l.st.map)).map((e) => e.id));
    const figuren = l.figuren.filter((f) => sichtbar.has(f.id) || l.eigene.has(f.id));
    const name = (id: string | null) => (id ? entityName(l.st.map.get(id)) || null : null);
    const characters = figuren.map((f) => {
      const s = stand(l.st.map, f, l.rules);
      return { id: f.id, name: entityName(f), ...s, offerToName: name(s.offerTo), mine: l.eigene.has(f.id) };
    });
    /* Die Regelartikel der Optionen (`Rule.key`), gesiebt wie jeder Artikel. */
    const schluessel = new Set<string>([INSPIRATION_RULE_KEY, ...INSPIRATION_USES.map((u) => u.key)]);
    const regelRoh = l.st.alle.filter((e) => {
      const k = (e.components?.['Rule'] as { key?: unknown } | undefined)?.key;
      return typeof k === 'string' && schluessel.has(k);
    });
    const regeln = new Map<string, Entity>();
    for (const e of (regelRoh.length ? await sieve(request, regelRoh, l.st.map) : []).sort((a, b) => a.id.localeCompare(b.id))) {
      const k = String((e.components?.['Rule'] as { key?: unknown }).key);
      if (!regeln.has(k)) regeln.set(k, e);
    }
    const regelRef = (k: string) => {
      const e = regeln.get(k);
      if (!e) return undefined;
      /* Der Text: die Beschreibung, sonst die Absätze des Prosafelds (wie die Regelartikel der Bücher). */
      const d = (e.components?.['Description'] as { description?: unknown } | undefined)?.description;
      const prosa = (e.components?.['Prose'] as { paragraph?: unknown } | undefined)?.paragraph;
      const absaetze = Array.isArray(prosa) ? prosa.map((x) => (x && typeof x === 'object' ? String((x as { value?: unknown }).value ?? '') : '')).filter(Boolean) : [];
      return { id: e.id, name: entityName(e), text: typeof d === 'string' && d.trim() ? d : absaetze.join('\n\n') };
    };
    const uses = inspirationUsesFor(rules).map((u) => ({ ...u, ...(regelRef(u.key) ? { rule: regelRef(u.key) } : {}) }));
    const eintraege = await repo.listEvents({ name: INSPIRATION_EVENT, limit: FENSTER });
    const eigeneKampagne = eintraege.filter((e) => (e.payload as InspirationEvent | undefined)?.campaign === l.kid);
    const nat1 = await offeneEinsen(l, eigeneKampagne);
    const sitzung = tischSitzung(l.st.alle);
    return {
      applies: true,
      rules,
      lead: l.lead,
      session: sitzung ? ref(sitzung) : null,
      rule: regelRef(INSPIRATION_RULE_KEY) ?? null,
      characters,
      uses,
      nat1,
      lastStart: eigeneKampagne.find((e) => (e.payload as InspirationEvent).kind === 'sessionStart')?.at ?? null,
      log: eigeneKampagne.slice(0, 40).map((e) => ({ id: e.id, at: e.at, kind: (e.payload as InspirationEvent).kind, text: inspirationEventText(e.payload as InspirationEvent) })),
    };
  });

  /**
   * **Der Sitzungsbeginn**, vom Knopf und von selbst: je Figur der Gruppe
   * Punkte und Potenz nach der Regel, ein Eintrag im Protokoll mit vorher
   * und nachher und der Sitzung, für die er gilt.
   */
  async function sitzungsbeginn(
    map: Map<string, Entity>,
    kampagne: Entity,
    sitzung: Entity | null,
    by: { id: string; name: string },
  ): Promise<{ changes: NonNullable<InspirationEvent['changes']> } | { fehler: string }> {
    const rules = inspirationRulesOf(kampagne);
    const changes: NonNullable<InspirationEvent['changes']> = [];
    for (const f of gruppenFiguren(map, kampagne)) {
      const s = stand(map, f, rules);
      const patch = atSessionStart(s, rules);
      const fehler = await schreib(f, patch);
      if (fehler) return { fehler: `${entityName(f)} could not be written: ${fehler}` };
      changes.push({ id: f.id, name: entityName(f), before: { points: s.points, potency: s.potency }, after: { points: patch.inspirationPoints ?? s.points, potency: patch.inspirationPotency ?? s.potency } });
    }
    const payload: InspirationEvent = { kind: 'sessionStart', campaign: kampagne.id, session: sitzung?.id ?? null, by, changes };
    await repo.appendEvent(INSPIRATION_EVENT, kampagne.id, payload);
    return { changes };
  }

  app.post('/api/inspiration/session-start', async (request, reply) => {
    const l = await lage(request);
    if (!l) return reply.code(401).send({ error: 'Nicht angemeldet' });
    if (!l.applies || !l.kampagne) return reply.code(409).send({ error: 'Inspiration (Arcadia) is not switched on in this campaign. Turn on the rule system Inspiration in the campaign’s layers.' });
    if (!l.lead) return reply.code(403).send({ error: 'Only the GM starts the session.' });
    const r = await sitzungsbeginn(l.st.map, l.kampagne, tischSitzung(l.st.alle), { id: l.user.id, name: l.user.name });
    if ('fehler' in r) return reply.code(422).send({ error: r.fehler });
    return r;
  });

  /**
   * **Sitzungsbeginn von selbst** (REQ-410, `Campaign.inspirationAuto:
   * session`): meldet der Live-Kanal eine Sitzung, an der jetzt etwas läuft,
   * und hat die Kampagne, der sie gehört, für diese Sitzung noch keinen
   * Sitzungsbeginn im Protokoll, wird er einmal gebucht — von „Atlas“, mit
   * der Sitzung. Ein Knopfdruck für dieselbe Sitzung zählt auch: dann
   * geschieht nichts mehr.
   */
  const laufend = new Set<string>();
  async function vonSelbst(sitzungId: string): Promise<void> {
    if (laufend.has(sitzungId)) return;
    laufend.add(sitzungId);
    try {
      const sitzung = await repo.getEntity(sitzungId);
      if (!sitzung || primaryInterface(sitzung) !== 'Session' || !sitzungLaeuft(sitzung)) return;
      const st = await roh();
      const kampagnen = [...(campaignsOf(st.map, sitzung) ?? [])].flatMap((id) => st.map.get(id) ?? []);
      for (const k of kampagnen) {
        if (!inspirationRulesOf(k).auto || !inspirationApplies(st.map, k)) continue;
        const bisher = await repo.listEvents({ name: INSPIRATION_EVENT, limit: FENSTER });
        const schon = bisher.some((e) => {
          const p = e.payload as InspirationEvent | undefined;
          return p?.kind === 'sessionStart' && p.campaign === k.id && p.session === sitzung.id;
        });
        if (schon) continue;
        await sitzungsbeginn(st.map, k, sitzung, { id: 'atlas', name: 'Atlas (session start)' });
      }
    } finally {
      laufend.delete(sitzungId);
    }
  }
  deps.feed?.subscribe((buendel) => {
    for (const m of buendel) {
      if (m.kind !== 'entity' || ('deleted' in m && m.deleted)) continue;
      void vonSelbst(m.id).catch(() => {
        /* Ein Fehler hier hält den Live-Kanal nicht auf; der Knopf bleibt. */
      });
    }
  });


  app.post<{ Body: { actor?: unknown; use?: unknown; note?: unknown } | null }>('/api/inspiration/spend', async (request, reply) => {
    const l = await lage(request);
    if (!l) return reply.code(401).send({ error: 'Nicht angemeldet' });
    if (!l.applies) return reply.code(409).send({ error: 'Inspiration (Arcadia) is not switched on in this campaign.' });
    const b = request.body ?? {};
    const f = figurFuer(l, b.actor);
    if (!f) return reply.code(403).send({ error: 'Choose one of your own characters in the party.' });
    const use = INSPIRATION_USES.find((u) => u.key === b.use);
    if (!use) return reply.code(422).send({ error: `Choose how to spend it: ${INSPIRATION_USES.map((u) => u.key).join(', ')}.` });
    const r = spendInspiration(stand(l.st.map, f, l.rules), use, inspirationRulesOf(l.kampagne));
    if ('refused' in r) return absage(reply, r.refused);
    const fehler = await schreib(f, r.patch);
    if (fehler) return reply.code(422).send({ error: fehler });
    const note = typeof b.note === 'string' ? b.note.trim().slice(0, 200) : '';
    await protokoll(l, f.id, { kind: 'spend', actor: ref(f), use: use.key, points: -1, ...(note ? { note } : {}) });
    return { ok: true };
  });

  app.post<{ Body: { from?: unknown; to?: unknown } | null }>('/api/inspiration/offer', async (request, reply) => {
    const l = await lage(request);
    if (!l) return reply.code(401).send({ error: 'Nicht angemeldet' });
    if (!l.applies) return reply.code(409).send({ error: 'Inspiration (Arcadia) is not switched on in this campaign.' });
    const b = request.body ?? {};
    const von = figurFuer(l, b.from);
    if (!von) return reply.code(403).send({ error: 'Choose one of your own characters in the party.' });
    const an = figurFuer(l, b.to, false);
    if (!an) return reply.code(422).send({ error: 'Choose another character in the party to give your potency to.' });
    const sv = stand(l.st.map, von, l.rules);
    const sa = stand(l.st.map, an, l.rules);
    const r = offerPotency({ id: von.id, state: sv }, { id: an.id, state: sa });
    if ('refused' in r) return absage(reply, r.refused);
    /* Die Leitung muss sich nicht selbst fragen: ihr Angebot gilt sofort. */
    if (l.lead) {
      const fertig = settleOffer({ ...sv, offerTo: an.id }, sa, true);
      if ('refused' in fertig) return absage(reply, fertig.refused);
      const f1 = await schreib(von, fertig.giver);
      if (f1) return reply.code(422).send({ error: f1 });
      const f2 = await schreib(an, fertig.receiver!);
      if (f2) return reply.code(422).send({ error: f2 });
      await protokoll(l, von.id, { kind: 'accept', actor: ref(von), to: ref(an), potency: -1, points: 1 });
      return { ok: true, settled: true };
    }
    const fehler = await schreib(von, r.patch);
    if (fehler) return reply.code(422).send({ error: fehler });
    await protokoll(l, von.id, { kind: 'offer', actor: ref(von), to: ref(an) });
    return { ok: true, settled: false };
  });

  app.post<{ Body: { from?: unknown; accept?: unknown } | null }>('/api/inspiration/decide', async (request, reply) => {
    const l = await lage(request);
    if (!l) return reply.code(401).send({ error: 'Nicht angemeldet' });
    if (!l.applies) return reply.code(409).send({ error: 'Inspiration (Arcadia) is not switched on in this campaign.' });
    const b = request.body ?? {};
    const accept = b.accept === true;
    /* Bestätigen und Veto: die Leitung. Zurückziehen: auch, wer anbot. */
    const von = figurFuer(l, b.from, false);
    if (!von) return reply.code(404).send({ error: 'There is no such character in the party.' });
    if (!l.lead && (accept || !l.eigene.has(von.id))) return reply.code(403).send({ error: 'Only the GM confirms or vetoes a potency. You can withdraw your own offer.' });
    const sv = stand(l.st.map, von, l.rules);
    const an = sv.offerTo ? l.figuren.find((x) => x.id === sv.offerTo) ?? null : null;
    const r = settleOffer(sv, an ? stand(l.st.map, an, l.rules) : null, accept && !!an);
    if ('refused' in r) return absage(reply, r.refused);
    const f1 = await schreib(von, r.giver);
    if (f1) return reply.code(422).send({ error: f1 });
    if (r.receiver && an) {
      const f2 = await schreib(an, r.receiver);
      if (f2) return reply.code(422).send({ error: f2 });
    }
    const zu = an ? ref(an) : { id: sv.offerTo ?? '', name: '?' };
    await protokoll(l, von.id, accept && an ? { kind: 'accept', actor: ref(von), to: zu, potency: -1, points: 1 } : { kind: l.lead ? 'veto' : 'withdraw', actor: ref(von), to: zu });
    return { ok: true };
  });

  app.post<{ Body: { roll?: unknown; accept?: unknown } | null }>('/api/inspiration/nat1', async (request, reply) => {
    const l = await lage(request);
    if (!l) return reply.code(401).send({ error: 'Nicht angemeldet' });
    if (!l.applies) return reply.code(409).send({ error: 'Inspiration (Arcadia) is not switched on in this campaign.' });
    const b = request.body ?? {};
    const ev = typeof b.roll === 'string' ? await repo.getEvent(b.roll) : undefined;
    const p = (ev?.payload ?? {}) as RollPayload;
    if (!ev || ev.name !== 'roll' || !isNat1Candidate(p)) return reply.code(404).send({ error: 'This roll is no natural 1 on a d20 for a character.' });
    const f = figurFuer(l, p.actor!.id);
    if (!f) return reply.code(403).send({ error: 'Only the character’s player or the GM decides about this natural 1.' });
    const bisher = await repo.listEvents({ name: INSPIRATION_EVENT, limit: FENSTER });
    if (bisher.some((e) => (e.payload as InspirationEvent | undefined)?.roll === ev.id)) return reply.code(409).send({ error: 'This natural 1 has already been decided.' });
    if (b.accept !== true) {
      await protokoll(l, f.id, { kind: 'nat1Declined', actor: ref(f), roll: ev.id });
      return { ok: true, gained: 0 };
    }
    const g = gainPoints(stand(l.st.map, f, l.rules), 1);
    if (g.gained) {
      const fehler = await schreib(f, g.patch);
      if (fehler) return reply.code(422).send({ error: fehler });
    }
    await protokoll(l, f.id, { kind: 'nat1', actor: ref(f), roll: ev.id, points: g.gained, ...(g.gained ? {} : { note: 'Already at the cap.' }) });
    return { ok: true, gained: g.gained };
  });

  app.post<{ Body: { actor?: unknown; points?: unknown; potency?: unknown; rest?: unknown; note?: unknown } | null }>(
    '/api/inspiration/award',
    async (request, reply) => {
      const l = await lage(request);
      if (!l) return reply.code(401).send({ error: 'Nicht angemeldet' });
      if (!l.applies) return reply.code(409).send({ error: 'Inspiration (Arcadia) is not switched on in this campaign.' });
      if (!l.lead) return reply.code(403).send({ error: 'Only the GM awards inspiration or potency.' });
      const b = request.body ?? {};
      const f = figurFuer(l, b.actor, false);
      if (!f) return reply.code(404).send({ error: 'Choose a character in the party.' });
      const s = stand(l.st.map, f, l.rules);
      const dp = Math.trunc(Number(b.points) || 0);
      const dq = Math.trunc(Number(b.potency) || 0);
      const patch: InspirationPatch = {};
      if (dp) patch.inspirationPoints = gainPoints(s, dp).patch.inspirationPoints!;
      if (dq) patch.inspirationPotency = Math.max(0, s.potency + dq);
      if (b.rest === true) patch.legendaryActionUsed = undefined;
      if (!Object.keys(patch).length) return reply.code(422).send({ error: 'Say what changes: points, potency (+1 or −1) or rest.' });
      const fehler = await schreib(f, patch);
      if (fehler) return reply.code(422).send({ error: fehler });
      const note = typeof b.note === 'string' ? b.note.trim().slice(0, 200) : '';
      const echt = { points: (patch.inspirationPoints ?? s.points) - s.points, potency: (patch.inspirationPotency ?? s.potency) - s.potency };
      if (echt.points || echt.potency) await protokoll(l, f.id, { kind: 'award', actor: ref(f), ...(echt.points ? { points: echt.points } : {}), ...(echt.potency ? { potency: echt.potency } : {}), ...(note ? { note } : {}) });
      if (b.rest === true) await protokoll(l, f.id, { kind: 'rest', actor: ref(f) });
      return { ok: true, ...echt };
    },
  );
}
