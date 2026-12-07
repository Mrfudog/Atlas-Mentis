/**
 * **Handwerk im Web** (T-128, REQ-184): der Fertigungsauftrag.
 *
 * Ein Auftrag ist eine **Instanz des Rezepts** (`CraftingOrder`,
 * `instanceOf` aufs Rezept): er liest Werkzeug, SG, Zeit, Material und
 * Ertrag beim Rezept und hält selbst Ausgang, gearbeitete Tage und die
 * Proben als **Kreise** (T-165, `checks`) — was sie bewirken, rechnet
 * `tallyChecks` beim Lesen, darum nimmt ein Zurückklicken eine Regel
 * zurück, solange der Auftrag läuft; abgerechnet wird bei `finish`. Wer
 * fertigt, sagt die Kante `crafting` vom Fertigenden zum Auftrag. Das
 * Material bleibt in den Inventaren von Figur und Gruppe und ist für den
 * Auftrag **reserviert** (`holds.props.reservedFor`, T-127).
 *
 * Geschrieben wird nur hier und nicht über `PUT`: ein Ausgang, den jemand
 * in der Maske setzt, hätte kein Material abgerechnet. Die Routen prüfen
 * selbst, wer darf — die eigene Figur fertigt, die Leitung bestätigt und
 * entscheidet; die Regeln stehen an der Kampagne (`craftRulesOf`).
 * Was sich ändert, geht über das Repository und damit über den Live-Kanal
 * (T-116) an jeden, der es sehen darf.
 */
import { getRandomValues, randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  checkBonus,
  creatureStats,
  d20Expr,
  diceModifier,
  naturalD20,
  rollDice,
  type DiceRoll,
  baseArticle,
  applySettlement,
  coverage,
  craftCheck,
  craftRuleSentences,
  enumOptions,
  MATERIAL_GROUP,
  materialFit,
  materialGroupOf,
  materialProfile,
  substitutionsOf,
  substitutionText,
  craftRulesOf,
  CRAFTING_RELATION,
  entityName,
  insideOf,
  knows,
  materialsOf,
  nextId,
  ORDER_COMPONENT,
  orderChecks,
  orderNeed,
  RECIPE_COMPONENT,
  recipeLearned,
  recipeTools,
  recipeTrade,
  recipesOfTool,
  recipesOfTrade,
  reserveIn,
  reservedPieces,
  blueprintKnown,
  hasProficiency,
  proficienciesOf,
  proficiencyNames,
  recipeRarity,
  resolveInstance,
  rollResult,
  setCheck,
  settlePieces,
  STATUS_COMPONENT,
  tableRole,
  tallyChecks,
  templateOf,
  TRADE_COMPONENT,
  tradeOfRecipe,
  tradesOfTool,
  tradeTools,
  typeChain,
  primaryInterface,
  type CraftRules,
  type Entity,
  type FitContext,
  type OrderCheck,
  type OrderOutcome,
  type ReservedPiece,
  type Return,
  type RollPayload,
  type RollResult,
  type validateEntity,
  developmentOf,
  bundleIndex,
  craftRulesFor,
  recipeInformations,
  recipeLearningApplies,
  tradesOfRecipe,
  infoApplies,
  INFO_COMPONENT,
  KNOWN_BY_RELATION,
  LAYER_RELATION,
  materialBalance,
  materialSubkind,
  resourceMix,
  craftTableSection,
  isCraftingTable,
  tidyTableRows,
  rollTableOf,
  rangeText,
  CRAFT_TABLE_SECTIONS,
  CRAFTING_TABLE_KIND,
  CRAFTING_TAG,
  ITEMS_CATEGORY,
  type CraftTableSection,
  type MixNeed,
  isRawMaterial,
  recipeHours,
  resolvedStack,
  introExcerpt,
  partiesOf as gruppenDerKampagne,
  workshopTrades,
  type BoardHolding,
  economyRulesOf,
  roundGold,
} from '@nw/model';
import type { User } from './auth.js';
import type { Repository } from './repo.js';
import { stueckWerkstatt } from './stueck.js';
import { kontoKampagne } from './kampagne.js';

const ORDER_TYPE = 'CraftingOrder';
const PARTY_RELATION = 'memberOfParty';

interface Stand {
  alle: Entity[];
  map: Map<string, Entity>;
}

export interface HandwerkDeps {
  repo: Repository;
  viewerOf: (request: FastifyRequest) => Promise<User | null>;
  roh: () => Promise<Stand>;
  sieve: (request: FastifyRequest, entities: Entity[], bestand?: Map<string, Entity>) => Promise<Entity[]>;
  schreibeGeprueft: (entity: Entity) => Promise<{ stored: Entity } | { issues: ReturnType<typeof validateEntity> }>;
  kampagnenEbene: (map: Map<string, Entity>, kampagne: Entity | null) => Promise<Entity | null>;
  /** Die Schreibebene des Kontos (T-161) — Ersatz, wo eine Kampagne keine eigene Ebene hat (REQ-419). */
  vorgabeEbene?: (user: User | null, map: Map<string, Entity>, kampagne: Entity | null) => Promise<Entity | null>;
  /** Eine eingetragene Probe ins Log des Auftrags (T-172, `wurfEintragen`). */
  wurf?: (subject: Entity, payload: RollPayload) => Promise<unknown>;
}


const carriesOf = (e: Entity | undefined): string | null => (e?.relations ?? []).find((r) => r.type === 'carries')?.to ?? null;
const partiesOf = (e: Entity): string[] => (e.relations ?? []).filter((r) => r.type === PARTY_RELATION).map((r) => r.to);
const neueKante = (inv: string, art: string) => `${inv}~${art}-${randomUUID().slice(0, 8)}`;

/** Zufall aus `crypto`, wie `Math.random` in [0, 1). */
function zufall(): number {
  return getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;
}

/**
 * **Der Bonus der Figur auf die Handwerksprobe** (T-181): Attribut aus
 * ihrem Statblock (aufgelöst, mit Wirkungen — `creatureStats`), dazu der
 * Übungsbonus, wenn sie mit dem Werkzeug geübt ist, doppelt mit
 * Expertise; eine feste Buchzahl geht vor (`checkBonus`). `null` ohne
 * Statblock oder ohne Wert für das Attribut.
 */
export function handwerksBonus(actor: Entity, map: ReadonlyMap<string, Entity>, ability: string, tool: string): number | null {
  const st = creatureStats(actor, map);
  if (!st.statblock) return null;
  const score = (st.abilities as Record<string, { value: number | null } | undefined>)[ability.toLowerCase()]?.value ?? null;
  if (score === null) return null;
  const pr = (st.statblock.components?.['Proficiencies'] ?? {}) as Record<string, unknown>;
  const sb = (st.statblock.components?.['Statblock'] ?? {}) as Record<string, unknown>;
  return checkBonus({ proficient: pr['proficient'], expertise: pr['expertise'], prof: st.prof.value, bonuses: sb['bonuses'], score }, tool);
}

export function registerHandwerk(app: FastifyInstance, deps: HandwerkDeps): void {
  const { repo, viewerOf, roh, sieve, schreibeGeprueft, kampagnenEbene } = deps;

  /**
   * **Wohin eine Crafting-Tabelle gespeichert wird** (REQ-419): in die Ebene
   * der Kampagne; hat die Kampagne keine eigene (ihre Ebenen liegen in einer
   * Gruppe, wie die Demo), in die Schreibebene des Kontos, sofern sie im
   * Stapel steht — eine Tabelle ausserhalb stünde auf keinem Reiter.
   * `eigene`: in diesen Ebenen ändert die Leitung eine Tabelle direkt.
   */
  async function tabellenEbene(user: User | null, map: Map<string, Entity>, kampagne: Entity | null): Promise<{ ziel: Entity | null; eigene: Set<string> }> {
    const k = kampagne ? await kampagnenEbene(map, kampagne) : null;
    const v = deps.vorgabeEbene && kampagne ? await deps.vorgabeEbene(user, map, kampagne) : null;
    const imStapel = new Set(kampagne ? resolvedStack(map, kampagne).map((l) => l.id) : []);
    const schreib = v && imStapel.has(v.id) ? v : null;
    return { ziel: k ?? schreib, eigene: new Set([k?.id, schreib?.id].filter((x): x is string => !!x)) };
  }

  /** Wer am Tisch leitet: Verwaltung, `gm` und `co-gm` der laufenden Kampagne. */
  function leitet(user: User, kampagne: Entity | null): boolean {
    if (user.isAdmin) return true;
    const rolle = kampagne ? tableRole({ roles: user.roles ?? {} }, kampagne.id) : null;
    return rolle === 'gm' || rolle === 'co-gm';
  }

  /**
   * **Die Inventare, aus denen eine Figur Material nimmt:** ihr eigenes und
   * das ihrer Gruppen (T-127), dazu die Behälter darin. Ein Stück im
   * Rucksack der Gruppe ist so gut wie eines lose in der Truhe.
   */
  function inventareVon(actor: Entity, map: Map<string, Entity>): string[] {
    const traeger = [actor, ...partiesOf(actor).map((p) => map.get(p)).filter((x): x is Entity => !!x)];
    const raus = new Set<string>();
    for (const t of traeger) {
      const inv = carriesOf(t);
      if (!inv) continue;
      raus.add(inv);
      for (const h of map.get(inv)?.relations ?? []) if (h.type === 'holds') for (const i of insideOf(h.to, map)) raus.add(i);
    }
    return [...raus];
  }

  /** Wem ein Inventar gehört (der Träger), mit Namen. */
  function besitzer(map: Map<string, Entity>): Map<string, { id: string; name: string }> {
    const raus = new Map<string, { id: string; name: string }>();
    for (const e of map.values()) {
      for (const r of e.relations ?? []) if (r.type === 'carries') raus.set(r.to, { id: e.id, name: entityName(e) });
    }
    return raus;
  }

  /**
   * Was das Rezept braucht: je Bestandteil Menge und ob er verbraucht wird.
   * `key` ist die `needs`-Kante — unter ihr wird reserviert (T-197);
   * `group`, wenn sie auf eine Materialgruppe zeigt statt auf einen Gegenstand.
   */
  function bedarf(rezept: Entity, map: Map<string, Entity>) {
    return (rezept.relations ?? [])
      .filter((r) => r.type === 'needs')
      .map((r, i) => ({
        key: r.id || `needs-${i}`,
        item: r.to,
        name: entityName(map.get(r.to)) || r.to,
        group: (map.get(r.to)?.interfaces ?? []).includes(MATERIAL_GROUP),
        qty: Math.max(1, Number(r.props?.['qty']) || 1),
        consumed: r.props?.['consumed'] !== false,
      }));
  }

  type Bedarf = ReturnType<typeof bedarf>[number];

  /** Für welchen Bestandteil ein reserviertes Stück steht: genannt (T-197), sonst nach Grundartikel. */
  function bestandteil(bed: readonly Bedarf[], piece: ReservedPiece, map: Map<string, Entity>): Bedarf | undefined {
    return (piece.forNeed ? bed.find((b) => b.key === piece.forNeed) : undefined) ?? bed.find((b) => b.item === baseArticle(map, piece.item));
  }

  /** Was die Passprüfung braucht: die Seltenheiten des Registers und die Ersatzregeln der Kampagne. */
  async function passKontext(kampagne: Entity | null, map: Map<string, Entity>): Promise<FitContext> {
    const registry = await repo.getRegistry();
    const prop = registry.interfaces['Item']?.schema?.properties?.['rarity'] as Parameters<typeof enumOptions>[1];
    return { rarities: enumOptions(registry, prop) ?? [], substitutions: substitutionsOf(kampagne, (id) => map.get(id)) };
  }

  /** Der Auftrag aufgelöst, sein Rezept, wer fertigt. */
  function auftrag(order: Entity, map: Map<string, Entity>) {
    const aufgeloest = resolveInstance(map, order);
    const rezept = templateOf(map, order);
    const actor = [...map.values()].find((e) => (e.relations ?? []).some((r) => r.type === CRAFTING_RELATION && r.to === order.id)) ?? null;
    const karte = order.components?.[ORDER_COMPONENT] ?? {};
    return {
      aufgeloest,
      rezept,
      actor,
      /** Gearbeitete Tage (nur bei Rezepten in Tagen). */
      worked: Math.max(0, Number(karte['progress']) || 0),
      outcome: (typeof karte['outcome'] === 'string' ? karte['outcome'] : 'open') as OrderOutcome,
      started: typeof karte['started'] === 'string' ? karte['started'] : '',
      checks: orderChecks(karte),
    };
  }

  /** Was die Kreise eines Auftrags nach den Regeln der Kampagne bewirken (T-165). */
  function zaehlen(a: ReturnType<typeof auftrag>, rules: CraftRules) {
    const need = orderNeed(a.aufgeloest);
    return { need, tally: tallyChecks(a.checks, need, rules, need.unit === 'days' ? a.worked : 0) };
  }

  /** Die Kampagne, an der die Regeln stehen — für den Link „Campaign rules". */
  function regelSicht(kampagne: Entity | null, map: Map<string, Entity>) {
    const rules = craftRulesFor(map, kampagne);
    return { ...rules, sentences: craftRuleSentences(rules), campaign: kampagne ? { id: kampagne.id, name: entityName(kampagne) } : null };
  }

  /** Die für diesen Auftrag reservierten Stücke, in allen Inventaren. */
  function reserviert(orderId: string, map: Map<string, Entity>): ReservedPiece[] {
    const raus: ReservedPiece[] = [];
    for (const e of map.values()) if (primaryInterface(e) === 'Inventory') raus.push(...reservedPieces(e, orderId));
    return raus;
  }

  async function istAuftrag(e: Entity | undefined): Promise<boolean> {
    if (!e) return false;
    return typeChain(await repo.getRegistry(), primaryInterface(e)).includes(ORDER_TYPE);
  }

  /** Der Auftrag mit allem, was die Seite zeigt. */
  function auftragsSicht(order: Entity, stand: Stand, user: User, kampagne: Entity | null) {
    const a = auftrag(order, stand.map);
    const { need, tally } = zaehlen(a, craftRulesOf(kampagne));
    const check = craftCheck(a.aufgeloest, { get: (id) => stand.map.get(id), campaign: kampagne, actor: a.actor });
    const namen = besitzer(stand.map);
    const bed = bedarf(a.aufgeloest, stand.map);
    const leitung = leitet(user, kampagne);
    const eigen = !!a.actor && (user.actorIds ?? []).includes(a.actor.id);
    const offen = a.outcome === 'open';
    const ertrag = (a.aufgeloest.relations ?? []).find((r) => r.type === 'yields');
    const stuecke = reserviert(order.id, stand.map);
    /* Was die Regel mit dem Material täte (T-165): angewandt wird beim Abschluss, gezeigt sofort. */
    const vorschau = offen && tally.settle
      ? settlePieces(stuecke, (_, p) => bestandteil(bed, p, stand.map)?.consumed ?? true, tally.settle)
      : [];
    const darf = offen && (leitung || eigen);
    return {
      id: order.id,
      name: entityName(order),
      actor: a.actor ? { id: a.actor.id, name: entityName(a.actor) } : null,
      recipe: a.rezept ? { id: a.rezept.id, name: entityName(a.rezept) } : null,
      progress: tally.progress,
      needed: need.needed,
      unit: need.unit,
      daysLeft: tally.daysLeft,
      outcome: a.outcome,
      /** Wie er beim Abschluss ausginge, solange er läuft. */
      result: offen ? tally.outcome : a.outcome,
      settle: offen ? tally.settle : null,
      started: a.started,
      circles: tally.circles.map((c) => ({
        index: c.index,
        mark: c.mark,
        pending: c.pending,
        ignored: c.ignored,
        open: c.open,
        ...(c.check ? { by: c.check.by ?? '', total: c.check.total, nat: c.check.nat, dc: c.check.dc } : {}),
      })),
      lines: tally.lines,
      waiting: tally.waiting,
      check: { tool: check.tool, ability: check.ability, dc: check.dc },
      yields: ertrag
        ? { id: ertrag.to, name: entityName(stand.map.get(ertrag.to)) || ertrag.to, count: Math.max(1, Number(a.aufgeloest.components?.[RECIPE_COMPONENT]?.['yieldCount']) || 1) }
        : null,
      reserved: stuecke.map((p) => {
        const v = vorschau.find((x) => x.piece.edge === p.edge);
        const b = bestandteil(bed, p, stand.map);
        return {
          ...p,
          name: entityName(stand.map.get(p.item)) || p.item,
          owner: namen.get(p.inventory)?.name ?? '',
          consumed: b?.consumed ?? true,
          /* Steht für einen anderen Bestandteil (Gruppe oder Ersatz, T-197): dessen Name. */
          ...(b && b.item !== baseArticle(stand.map, p.item) ? { for: b.name } : {}),
          /** Was beim Abschluss verloren ginge (verbraucht oder nach der Regel). */
          ...(v ? { lost: p.qty - v.keep } : {}),
        };
      }),
      sourceFailure: typeof a.aufgeloest.components?.[RECIPE_COMPONENT]?.['onFailure'] === 'string' ? String(a.aufgeloest.components[RECIPE_COMPONENT]['onFailure']) : '',
      may: {
        mark: darf,
        roll: darf && tally.outcome === 'open' && tally.circles.some((c) => c.open && !c.mark),
        work: darf && need.unit === 'days' && tally.daysLeft > 0 && tally.outcome === 'open',
        confirm: offen && tally.waiting > 0 && leitung,
        finish: darf && tally.outcome !== 'open',
        abort: darf,
        fail: offen && leitung,
      },
    };
  }

  /**
   * **Was an einem Rezept oder Auftrag zum Handwerk gehört.** Am Rezept:
   * die Regeln, wer es fertigen kann (eigene Figuren; die Leitung jede
   * Figur ihrer Gruppen), ob gelernt, und das freie Material je Figur in
   * ihren Inventaren und denen ihrer Gruppe; dazu die Aufträge darauf. Am
   * Auftrag: Fortschritt, Proben, Reserviertes und was jetzt geht.
   */
  app.get<{ Params: { id: string } }>('/api/crafting/:id', async (request, reply) => {
    const user = await viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Nicht angemeldet' });
    const stand = await roh();
    const registry = await repo.getRegistry();
    const roh1 = stand.map.get(request.params.id);
    const [e] = roh1 ? await sieve(request, [roh1], stand.map) : [];
    if (!e || !roh1) return reply.code(404).send({ error: 'Nicht gefunden' });
    const kampagne = kontoKampagne(stand.map, registry.settings ?? null);
    const rules = regelSicht(kampagne, stand.map);
    const leitung = leitet(user, kampagne);
    if (await istAuftrag(roh1)) {
      return { kind: 'order', rules, leitet: leitung, order: auftragsSicht(roh1, stand, user, kampagne) };
    }
    const kette = typeChain(registry, primaryInterface(roh1));
    /* Beruf, Werkzeug und Figur (T-196): was man womit fertigt. */
    if (kette.includes(TRADE_COMPONENT)) return { kind: 'trade', ...(await berufSicht(request, roh1, stand, registry)) };
    if (kette.includes('Item')) return await werkzeugSicht(request, roh1, stand, registry);
    if (kette.includes('Creature')) return { kind: 'actor', ...(await figurSicht(request, roh1, stand, registry, user, leitung)) };
    if (!kette.includes(RECIPE_COMPONENT)) {
      return reply.code(404).send({ error: 'Kein Rezept.' });
    }
    const bed = bedarf(roh1, stand.map);
    const need = orderNeed(roh1);
    /* Wer fertigen kann: die eigenen Figuren; die Leitung dazu jede Figur in einer Gruppe der Kampagne. */
    const ids = new Set(user.actorIds ?? []);
    if (leitung && kampagne) {
      const gruppen = new Set(
        stand.alle.filter((g) => (g.relations ?? []).some((r) => r.type === 'partyOf' && r.to === kampagne.id)).map((g) => g.id),
      );
      for (const f of stand.alle) if (partiesOf(f).some((p) => gruppen.has(p))) ids.add(f.id);
    }
    const figuren = await sieve(request, [...ids].map((i) => stand.map.get(i)).filter((x): x is Entity => !!x), stand.map);
    const namen = besitzer(stand.map);
    const items = new Set(bed.map((b) => b.item));
    const actors = figuren.map((f) => {
      const roheFigur = stand.map.get(f.id) ?? f;
      const stock = inventareVon(roheFigur, stand.map).flatMap((inv) =>
        (stand.map.get(inv)?.relations ?? [])
          /* Gezählt nach Grundartikel (T-150): der gekaufte Barren ist eine Instanz des Barrens. */
          .filter((r) => r.type === 'holds' && items.has(baseArticle(stand.map, r.to)) && !r.props?.['reservedFor'])
          .map((r) => ({
            item: baseArticle(stand.map, r.to),
            inventory: inv,
            owner: namen.get(inv)?.name ?? '',
            edge: r.id,
            qty: Math.max(1, Number(r.props?.['qty']) || 1),
          })),
      );
      const check = craftCheck(roh1, { get: (id) => stand.map.get(id), campaign: kampagne, actor: roheFigur });
      return {
        id: f.id,
        name: entityName(f),
        learned: kenntnis(roheFigur, stand, registry, kampagne, handwerksArtikel(stand, registry).berufe)(roh1),
        check: { tool: check.tool, ability: check.ability, dc: check.dc },
        stock,
      };
    });
    /* Die Aufträge auf dieses Rezept, die dieser Betrachter sieht. */
    const auftraege = stand.alle.filter((o) => (o.relations ?? []).some((r) => r.type === 'instanceOf' && r.to === roh1.id));
    const sichtbar = (await sieve(request, auftraege, stand.map)).filter((o) => primaryInterface(o) === ORDER_TYPE);
    const orders = sichtbar.map((o) => {
      const a = auftrag(stand.map.get(o.id) ?? o, stand.map);
      const { tally } = zaehlen(a, rules);
      return { id: o.id, name: entityName(o), actor: a.actor ? entityName(a.actor) : '', progress: tally.progress, outcome: a.outcome };
    });
    const ertrag = (roh1.relations ?? []).find((r) => r.type === 'yields');
    return {
      kind: 'recipe',
      rules,
      leitet: leitung,
      recipe: {
        id: roh1.id,
        name: entityName(roh1),
        unit: need.unit,
        needed: need.needed,
        sourceFailure: typeof roh1.components?.[RECIPE_COMPONENT]?.['onFailure'] === 'string' ? String(roh1.components[RECIPE_COMPONENT]['onFailure']) : '',
        yields: ertrag ? { id: ertrag.to, name: entityName(stand.map.get(ertrag.to)) || ertrag.to } : null,
      },
      needs: bed,
      actors,
      orders,
    };
  });

  // ---------------------------------------------------------- Übersicht (T-196)

  type Registry = Awaited<ReturnType<Repository['getRegistry']>>;

  /** Rezepte und Berufe im Bestand, roh — ohne Aufträge und Instanzen. */
  function handwerksArtikel(stand: Stand, registry: Registry) {
    const rezepte: Entity[] = [];
    const berufe: Entity[] = [];
    for (const e of stand.alle) {
      const kette = typeChain(registry, primaryInterface(e));
      if (kette.includes(TRADE_COMPONENT)) berufe.push(e);
      else if (kette.includes(RECIPE_COMPONENT) && !kette.includes(ORDER_TYPE) && !(e.relations ?? []).some((r) => r.type === 'instanceOf')) {
        rezepte.push(e);
      }
    }
    return { rezepte, berufe };
  }

  /**
   * **Die Zeilen einer Rezeptliste** — gebaut aus dem **Gesiebten**: was
   * eine Information zurückhält (Beruf, SG, Material eines unbekannten
   * Rezepts), steht hier nicht, und Material oder Ertrag, die dieser
   * Betrachter nicht sieht, fehlen ganz. `learned` rechnet die Figur am
   * Rohbestand — ob sie es kann, ist ihr Wissen, nicht das des Betrachters.
   */
  async function rezeptZeilen(
    request: FastifyRequest,
    rezepte: Entity[],
    berufe: Entity[],
    stand: Stand,
    gelernt?: (rezept: Entity) => boolean,
  ) {
    const ziele = new Set<string>();
    for (const r of rezepte) for (const k of r.relations ?? []) if (k.type === 'needs' || k.type === 'yields') ziele.add(k.to);
    const sichtbar = new Map(
      (await sieve(request, [...ziele].map((i) => stand.map.get(i)).filter((x): x is Entity => !!x), stand.map)).map((e) => [e.id, e]),
    );
    const name = (id: string) => entityName(sichtbar.get(id));
    return rezepte
      .map((r) => {
        const karte = r.components?.[RECIPE_COMPONENT] ?? {};
        const ertrag = (r.relations ?? []).find((k) => k.type === 'yields' && sichtbar.has(k.to));
        const beruf = tradeOfRecipe(berufe, r);
        const zahlOder = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
        const roh_ = stand.map.get(r.id);
        return {
          id: r.id,
          name: entityName(r),
          trade: recipeTrade(r),
          ...(beruf ? { tradeId: beruf.id } : {}),
          /* Alle Berufe des Rezepts (Handwerk 2): der genannte und die mit seinem Werkzeug. */
          tradeIds: tradesOfRecipe(berufe, r).map((t) => t.id),
          tools: recipeTools(r, berufe),
          ability: typeof karte['ability'] === 'string' ? karte['ability'] : '',
          dc: zahlOder(karte['dc']),
          time: typeof karte['time'] === 'string' ? karte['time'] : '',
          days: zahlOder(karte['days']),
          checks: zahlOder(karte['checks']),
          yields: ertrag
            ? {
                id: ertrag.to,
                name: name(ertrag.to) || ertrag.to,
                rarity: String(sichtbar.get(ertrag.to)?.components?.['Item']?.['rarity'] ?? ''),
                /* Was das Ergebnis ist (Handwerk 3, Gruppe „Effect"): Gegenstandstyp, sonst die Art. */
                kind: ergebnisArt(sichtbar.get(ertrag.to)),
              }
            : null,
          needs: (r.relations ?? [])
            .filter((k) => k.type === 'needs' && sichtbar.has(k.to))
            .map((k) => ({ item: k.to, name: name(k.to) || k.to, qty: Math.max(1, Number(k.props?.['qty']) || 1) })),
          ...(gelernt && roh_ ? { learned: gelernt(roh_) } : {}),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Was ein Ergebnis ist: `Item.itemType` (Trank, Werkzeug …), sonst die Art, wenn sie mehr sagt als „Item". */
  function ergebnisArt(e: Entity | undefined): string {
    if (!e) return '';
    const t = e.components?.['Item']?.['itemType'];
    if (typeof t === 'string' && t.trim()) return t.trim();
    const art = primaryInterface(e);
    return art === 'Item' ? '' : art;
  }

  /**
   * **Ein eigentliches Material** (Handwerk 3): die Art `Material` ohne den
   * Typ `component` — Reagenzien, Tinte, Baumaterial, Häute; dazu eine
   * Materialgruppe (T-197), die für jedes passende Stück steht. Waffen,
   * Seile und Flaschen, die ein Rezept als Bestandteil verlangt, nicht.
   */
  function echtesMaterial(registry: Registry, e: Entity | undefined): boolean {
    if (!e) return false;
    const kette = typeChain(registry, primaryInterface(e));
    if (kette.includes(MATERIAL_GROUP)) return true;
    if (!kette.includes('Material')) return false;
    const typ = e.components?.['Material']?.['materialType'];
    return isRawMaterial(typeof typ === 'string' ? typ : '');
  }

  /** Werkzeuge beim Namen, mit Id, wo dieser Betrachter einen Artikel dazu sieht. */
  async function werkzeugVerweise(request: FastifyRequest, namen: string[], stand: Stand, registry: Registry) {
    const gesucht = new Set(namen.map((n) => n.toLowerCase()));
    const treffer = stand.alle.filter(
      (e) => gesucht.has(entityName(e).toLowerCase()) && typeChain(registry, primaryInterface(e)).includes('Item'),
    );
    const sichtbar = await sieve(request, treffer, stand.map);
    return namen.map((n) => {
      const t = sichtbar.find((e) => entityName(e).toLowerCase() === n.toLowerCase());
      return { name: n, ...(t ? { id: t.id } : {}) };
    });
  }

  /** **Ein Beruf:** seine Werkzeuge, seine Rezepte und was sie an Material brauchen. */
  /**
   * **Ausbaustufen als Rezepte eines Berufs** (Handwerk 3b, Leitung 1.12.):
   * eine Stufe (`BuildingStage`, REQ-400), die mit `partOf` an einem Beruf
   * hängt, steht in seiner Rezeptliste — mit ihrem Material (`needs`) und
   * ihrem Gold, ohne Probe und Ergebnis. Die Stufe bleibt die eine Stelle
   * für Kosten und Voraussetzungen; ein Rezept daneben wäre die zweite.
   */
  async function stufenZeilen(request: FastifyRequest, berufe: Entity[], stand: Stand, registry: Registry) {
    const ids = new Set(berufe.map((b) => b.id));
    const roh_ = stand.alle.filter(
      (e) => typeChain(registry, primaryInterface(e)).includes('BuildingStage') && (e.relations ?? []).some((r) => r.type === 'partOf' && ids.has(r.to)),
    );
    const stufen = await sieve(request, roh_, stand.map);
    const ziele = new Set<string>();
    for (const st of stufen) for (const k of st.relations ?? []) if (k.type === 'needs') ziele.add(k.to);
    const sichtbar = new Map(
      (await sieve(request, [...ziele].map((i) => stand.map.get(i)).filter((x): x is Entity => !!x), stand.map)).map((e) => [e.id, e]),
    );
    const geld = economyRulesOf(kontoKampagne(stand.map, registry.settings ?? null));
    return stufen.map((st) => {
      const tradeIds = (st.relations ?? []).filter((r) => r.type === 'partOf' && ids.has(r.to)).map((r) => r.to);
      const beruf = berufe.find((b) => b.id === tradeIds[0]);
      const karte = (st.components?.['BuildingStage'] ?? {}) as Record<string, unknown>;
      /* Der Preis ist Grundwert × Geldniveau der Kampagne (REQ-417) — dieselbe Zahl wie in der Besitzübersicht. */
      const gold = typeof karte['gold'] === 'number' ? roundGold(karte['gold'] * geld.factor) : null;
      return {
        id: st.id,
        name: entityName(st),
        trade: beruf ? entityName(beruf) : '',
        ...(beruf ? { tradeId: beruf.id } : {}),
        tradeIds,
        tools: beruf ? tradeTools(beruf) : [],
        ability: '',
        dc: null as number | null,
        time: '',
        days: null as number | null,
        checks: null as number | null,
        yields: null,
        needs: (st.relations ?? [])
          .filter((k) => k.type === 'needs' && sichtbar.has(k.to))
          .map((k) => ({ item: k.to, name: entityName(sichtbar.get(k.to)) || k.to, qty: Math.max(1, Number(k.props?.['qty']) || 1) })),
        /** Eine Ausbaustufe, kein Rezept: ohne Probe, mit Gold. */
        stage: true as const,
        ...(gold !== null ? { gold } : {}),
      };
    });
  }

  /**
   * **Wie der Beruf funktioniert** (Handwerk 3b, nach dem Aufbau des KCC):
   * die Regel, aus der er stammt (`variantOf` auf einen Regelartikel, etwa
   * das Kapitel des Buchs), und was seine Rezepte verlangen — Attribute,
   * Spanne des DC, Spanne der Dauer. Gerechnet aus den gezeigten Zeilen.
   */
  async function berufAnleitung(request: FastifyRequest, beruf: Entity, zeilen: { ability: string; dc: number | null; time: string; days: number | null }[], stand: Stand) {
    const quelleId = (beruf.relations ?? []).find((r) => r.type === 'variantOf')?.to;
    const [quelle] = quelleId && stand.map.get(quelleId) ? await sieve(request, [stand.map.get(quelleId)!], stand.map) : [];
    const dcs = zeilen.map((z) => z.dc).filter((x): x is number => x !== null);
    const stunden = zeilen.map((z) => recipeHours(z)).filter((x): x is number => x !== null);
    return {
      ...(quelle ? { rule: { id: quelle.id, name: entityName(quelle) } } : {}),
      abilities: [...new Set(zeilen.map((z) => z.ability).filter(Boolean))].sort(),
      dc: dcs.length ? { min: Math.min(...dcs), max: Math.max(...dcs) } : null,
      hours: stunden.length ? { min: Math.min(...stunden), max: Math.max(...stunden) } : null,
    };
  }

  async function berufSicht(request: FastifyRequest, beruf: Entity, stand: Stand, registry: Registry) {
    const { rezepte, berufe } = handwerksArtikel(stand, registry);
    const gesiebt = await sieve(request, recipesOfTrade(rezepte, beruf), stand.map);
    const zeilen = [
      ...(await rezeptZeilen(request, recipesOfTrade(gesiebt, beruf), berufe, stand)),
      ...(await stufenZeilen(request, [beruf], stand, registry)),
    ];
    /* Das Material aus dem, was die Zeilen zeigen — nicht aus dem Rohbestand. */
    const namen = new Map(zeilen.flatMap((z) => z.needs.map((n) => [n.item, n.name] as const)));
    /* Nur eigentliche Materialien (Handwerk 3); ein Schwert als Bestandteil steht in der Zutatenliste des Rezepts. */
    const materials = materialsOf(gesiebt)
      .filter((m) => namen.has(m.item) && echtesMaterial(registry, stand.map.get(m.item)))
      .map((m) => ({ ...m, name: namen.get(m.item) ?? m.item }));
    /* Das Material der Ausbaustufen zählt mit (Handwerk 3b). */
    const stufenStoffe = new Map<string, { item: string; name: string; recipes: number; qty: number }>();
    for (const z of zeilen) {
      if (!('stage' in z)) continue;
      for (const n of z.needs) {
        if (!echtesMaterial(registry, stand.map.get(n.item))) continue;
        const m = materials.find((x) => x.item === n.item) ?? stufenStoffe.get(n.item) ?? { item: n.item, name: n.name, recipes: 0, qty: 0 };
        m.recipes += 1;
        m.qty += n.qty;
        if (!materials.includes(m as (typeof materials)[number])) stufenStoffe.set(n.item, m);
      }
    }
    return {
      trade: { id: beruf.id, name: entityName(beruf), tools: await werkzeugVerweise(request, tradeTools(beruf), stand, registry) },
      guide: await berufAnleitung(request, beruf, zeilen, stand),
      recipes: zeilen,
      materials: [...materials, ...stufenStoffe.values()].sort((a, b) => b.recipes - a.recipes || a.name.localeCompare(b.name)),
    };
  }

  /**
   * **Ein Werkzeug:** seine Berufe und die Rezepte, die es möglich macht.
   * An jedem anderen Gegenstand `none` — und zwar bevor gesiebt wird: wenn
   * kein Rezept und kein Beruf den Namen nennt, ist nichts zu zeigen.
   */
  async function werkzeugSicht(request: FastifyRequest, werkzeug: Entity, stand: Stand, registry: Registry) {
    const name = entityName(werkzeug);
    const { rezepte, berufe } = handwerksArtikel(stand, registry);
    const roheRezepte = recipesOfTool(rezepte, berufe, name);
    if (!roheRezepte.length && !tradesOfTool(berufe, name).length) return { kind: 'none' as const };
    /* Gerechnet über die Berufe, die er sieht — ein verborgener Beruf
       verrät sich nicht über seine Rezepte. */
    const sichtbareBerufe = await sieve(request, berufe, stand.map);
    const gesiebt = await sieve(request, roheRezepte, stand.map);
    return {
      kind: 'tool' as const,
      tool: { id: werkzeug.id, name },
      trades: tradesOfTool(sichtbareBerufe, name).map((b) => ({ id: b.id, name: entityName(b) })),
      recipes: await rezeptZeilen(request, recipesOfTool(gesiebt, sichtbareBerufe, name), sichtbareBerufe, stand),
    };
  }

  /**
   * **Kennt die Figur das Rezept?** (T-280, REQ-349) Nach der Regel der
   * Kampagne (`craftLearning`): alle, nur Beigebrachtes (`recipeLearned`),
   * oder bis zu einer Seltenheit, wenn sie das Werkzeug beherrscht. Die
   * Übungen werden einmal je Figur gerechnet, nicht je Rezept.
   */
  function kenntnis(figur: Entity, stand: Stand, registry: Registry, kampagne: Entity | null, berufe: Entity[]): (rezept: Entity) => boolean {
    /* Die Ebene „Recipe learning" (Handwerk 2) lernt nach Seltenheit, sonst die Kampagnenregel. */
    const rules = craftRulesFor(stand.map, kampagne);
    const reihe = registry.interfaces['Item']?.schema?.properties?.['rarity']?.enum;
    const order = Array.isArray(reihe) ? reihe.map(String) : undefined;
    const block = stand.alle.find((e) => (e.relations ?? []).some((r) => r.type === 'belongsTo' && r.to === figur.id));
    let uebungen: ReturnType<typeof proficienciesOf> | null = null;
    /* Die Bündel einmal je Figur, nicht je Rezept (P4): ohne Index suchte
       `knows` für jedes der 698 Rezepte den ganzen Bestand ab (133 s für
       die Leitung auf dev). Lazy: ohne Information kein Durchlauf. */
    let buendel: Map<string, Entity[]> | undefined;
    const imBuendel = () => (buendel ??= bundleIndex(stand.alle));
    return (rezept) => {
      const taught = recipeLearned(stand.map, rezept, (info) => knows(stand.map, info, figur.id, imBuendel()));
      if (rules.learning !== 'rarity') return blueprintKnown(rules, { taught, toolOk: false, rarity: '' }, order);
      uebungen ??= proficienciesOf(figur, block ? resolveInstance(stand.map, block) : undefined, stand.map);
      const tools = recipeTools(rezept, berufe);
      const toolOk = !tools.length || tools.some((w) => hasProficiency(uebungen!, w));
      return blueprintKnown(rules, { taught, toolOk, rarity: recipeRarity(stand.map, rezept) }, order);
    };
  }

  /**
   * **Eine Figur:** je Werkzeug, in dem sie geübt ist (`proficienciesOf`:
   * Statblock, Klasse, Hintergrund, Talente, Wahlen), die Rezepte, die es möglich
   * macht — und ob sie sie gelernt hat (REQ-218). Gelernt zeigt sich nur
   * der Leitung und dem, der die Figur führt.
   */
  async function figurSicht(request: FastifyRequest, figur: Entity, stand: Stand, registry: Registry, user: User, leitung: boolean) {
    const block = stand.alle.find((e) => (e.relations ?? []).some((r) => r.type === 'belongsTo' && r.to === figur.id));
    const [gesiebterBlock] = block ? await sieve(request, [block], stand.map) : [];
    /* Geübt ist, was Statblock, Klasse, Hintergrund, Talente und Wahlen
       zusammen bringen (T-239) — nicht nur die Karte am Statblock. */
    const geuebt = proficiencyNames(proficienciesOf(figur, gesiebterBlock ? resolveInstance(stand.map, gesiebterBlock) : undefined, stand.map));
    const { rezepte, berufe } = handwerksArtikel(stand, registry);
    const sichtbareBerufe = await sieve(request, berufe, stand.map);
    const gesiebt = await sieve(request, rezepte, stand.map);
    const darf = leitung || (user.actorIds ?? []).includes(figur.id);
    const gelernt = darf ? kenntnis(figur, stand, registry, kontoKampagne(stand.map, registry.settings ?? null), berufe) : undefined;
    const tools = [];
    for (const w of geuebt) {
      const liste = recipesOfTool(gesiebt, sichtbareBerufe, w);
      if (!liste.length && !tradesOfTool(sichtbareBerufe, w).length) continue;
      const [verweis] = await werkzeugVerweise(request, [w], stand, registry);
      tools.push({
        ...verweis!,
        trades: tradesOfTool(sichtbareBerufe, w).map((b) => ({ id: b.id, name: entityName(b) })),
        recipes: await rezeptZeilen(request, liste, sichtbareBerufe, stand, gelernt),
      });
    }
    /* **Der Reiter Crafting an der Figur** (T-247): alle Blaupausen, nicht
       nur die ihrer Werkzeuge — mit der Angabe, ob sie das Werkzeug kann —,
       das freie Material in ihren Inventaren und denen ihrer Gruppe (nach
       Grundartikel, wie die Werkbank zählt, T-150), und ihre Aufträge.
       Nur für sie selbst und die Leitung: fremdes Material zählt niemand. */
    const geuebtKlein = new Set(geuebt.map((w) => w.toLowerCase()));
    const alle = (await rezeptZeilen(request, gesiebt, sichtbareBerufe, stand, gelernt)).map((r) => ({
      ...r,
      toolOk: !r.tools.length || r.tools.some((w) => geuebtKlein.has(w.toLowerCase())),
    }));
    const namen = besitzer(stand.map);
    const stock: Record<string, { qty: number; where: string[] }> = {};
    const orders: { id: string; name: string; recipe: { id: string; name: string } | null; progress: number; needed: number; outcome: string }[] = [];
    if (darf) {
      for (const inv of inventareVon(figur, stand.map)) {
        for (const r of stand.map.get(inv)?.relations ?? []) {
          if (r.type !== 'holds' || r.props?.['reservedFor']) continue;
          const item = baseArticle(stand.map, r.to);
          const x = (stock[item] ??= { qty: 0, where: [] });
          x.qty += Math.max(1, Number(r.props?.['qty']) || 1);
          const wer = namen.get(inv)?.name ?? '';
          if (wer && !x.where.includes(wer)) x.where.push(wer);
        }
      }
      const kampagne = kontoKampagne(stand.map, registry.settings ?? null);
      const rules = craftRulesOf(kampagne);
      const eigene = stand.alle.filter((o) => primaryInterface(o) === ORDER_TYPE && (figur.relations ?? []).some((r) => r.type === CRAFTING_RELATION && r.to === o.id));
      for (const o of await sieve(request, eigene, stand.map)) {
        const a = auftrag(stand.map.get(o.id) ?? o, stand.map);
        const { need, tally } = zaehlen(a, rules);
        orders.push({
          id: o.id,
          name: entityName(o),
          recipe: a.rezept ? { id: a.rezept.id, name: entityName(a.rezept) } : null,
          progress: tally.progress,
          needed: need.needed,
          outcome: a.outcome,
        });
      }
    }
    return { actor: { id: figur.id, name: entityName(figur) }, statblock: !!gesiebterBlock, tools, recipes: alle, stock, orders };
  }

  /**
   * **Die Gruppe im Handwerk** (REQ-419): je Figur am Tisch ihre Berufe
   * (aus den Werkzeugen, in denen sie geübt ist, und den Berufen ihrer
   * gelernten Rezepte), die gelernten Rezepte und woraus sie bestehen
   * (`resourceMix`: Anteil je Materialart und Unterart). Dazu die Summe
   * über alle gezeigten Figuren, jedes Rezept einmal.
   *
   * **Wer was sieht:** die Leitung jede Figur der Gruppen ihrer Kampagne;
   * Spielende ihre Figuren ganz und die Mitglieder ihrer Gruppe mit den
   * Berufen — welche Rezepte eine fremde Figur gelernt hat, zeigt sich nur
   * der Leitung und dem, der sie führt (wie der Reiter Crafting, T-247).
   * Jede Figur und jeder Statblock geht durch `sieve`. Ein Durchlauf über
   * den Bestand für Mitglieder und Statblöcke zusammen (P1).
   */
  async function gruppeImHandwerk(
    request: FastifyRequest,
    x: {
      stand: Stand;
      registry: Registry;
      kampagne: Entity | null;
      leitung: boolean;
      rules: ReturnType<typeof craftRulesFor>;
      berufe: Entity[];
      sichtbareBerufe: Entity[];
      figuren: Set<string>;
      eigene: Set<string>;
      rezepte: { id: string; name: string; tradeIds: string[]; tools: string[]; needs: { item: string; qty: number }[] }[];
    },
  ) {
    const { stand, registry, kampagne, leitung, rules } = x;
    const mitglieder = new Set(x.figuren);
    const eigeneGruppen = new Set([...x.eigene].flatMap((id) => partiesOf(stand.map.get(id)!)));
    const bloecke = new Map<string, Entity>();
    for (const e of stand.alle) {
      if (!leitung && eigeneGruppen.size && partiesOf(e).some((p) => eigeneGruppen.has(p))) mitglieder.add(e.id);
      for (const r of e.relations ?? []) if (r.type === 'belongsTo') bloecke.set(r.to, e);
    }
    const sichtbar = await sieve(request, [...mitglieder].map((i) => stand.map.get(i)).filter((f): f is Entity => !!f), stand.map);
    const berufNamen = new Map(x.sichtbareBerufe.map((b) => [b.id, entityName(b)]));

    /* Ein Bestandteil eingeordnet: einmal je Gegenstand gerechnet. Werkzeuge (`consumed: false`) sind keine Ressource. */
    const arten = new Map<string, { category: string; sub?: string }>();
    const einordnen = (item: string) => {
      let c = arten.get(item);
      if (!c) {
        const e = stand.map.get(item);
        if (echtesMaterial(registry, e)) {
          const t = String(e!.components?.['Material']?.['materialType'] ?? '').trim().toLowerCase();
          const sub = materialSubkind(entityName(e), t);
          c = { category: t || 'material', ...(sub ? { sub } : {}) };
        } else c = { category: ITEMS_CATEGORY };
        arten.set(item, c);
      }
      return c;
    };
    const verbraucht = (rezeptId: string) => {
      const werkzeug = new Set(
        (stand.map.get(rezeptId)?.relations ?? []).filter((k) => k.type === 'needs' && k.props?.['consumed'] === false).map((k) => k.to),
      );
      return werkzeug;
    };
    const bestandteile = new Map<string, MixNeed[]>();
    const mixVon = (ids: string[]) =>
      resourceMix(
        ids.map((id) => {
          let n = bestandteile.get(id);
          if (!n) {
            const z = x.rezepte.find((r) => r.id === id);
            const werkzeug = verbraucht(id);
            n = (z?.needs ?? []).filter((b) => !werkzeug.has(b.item)).map((b) => ({ ...einordnen(b.item), qty: b.qty }));
            bestandteile.set(id, n);
          }
          return n;
        }),
      );

    const characters = [];
    const alleGelernt = new Set<string>();
    for (const fig of sichtbar.sort((a, b) => entityName(a).localeCompare(entityName(b)))) {
      const block = bloecke.get(fig.id);
      const [sb] = block ? await sieve(request, [block], stand.map) : [];
      const geuebt = proficiencyNames(proficienciesOf(fig, sb ? resolveInstance(stand.map, sb) : undefined, stand.map));
      const geuebtKlein = new Set(geuebt.map((w) => w.toLowerCase()));
      const tradeIds = new Set(geuebt.flatMap((w) => tradesOfTool(x.sichtbareBerufe, w).map((b) => b.id)));
      const darf = leitung || x.eigene.has(fig.id);
      let gelernt: typeof x.rezepte | null = null;
      if (darf) {
        if (rules.learning === 'all') {
          /* Jeder kennt jedes Rezept: gezählt wird, was zu ihren Werkzeugen und Berufen passt. */
          gelernt = x.rezepte.filter((r) => r.tools.some((w) => geuebtKlein.has(w.toLowerCase())) || r.tradeIds.some((t) => tradeIds.has(t)));
        } else {
          const k = kenntnis(stand.map.get(fig.id) ?? fig, stand, registry, kampagne, x.berufe);
          gelernt = x.rezepte.filter((r) => {
            const roh_ = stand.map.get(r.id);
            return !!roh_ && k(roh_);
          });
        }
        for (const r of gelernt) {
          alleGelernt.add(r.id);
          for (const t of r.tradeIds) if (berufNamen.has(t)) tradeIds.add(t);
        }
      }
      characters.push({
        id: fig.id,
        name: entityName(fig),
        own: x.eigene.has(fig.id),
        trades: [...tradeIds].filter((t) => berufNamen.has(t)).map((t) => ({ id: t, name: berufNamen.get(t)! })).sort((a, b) => a.name.localeCompare(b.name)),
        ...(gelernt
          ? { recipes: gelernt.map((r) => ({ id: r.id, name: r.name })), mix: mixVon(gelernt.map((r) => r.id)) }
          : {}),
      });
    }
    return { characters, total: mixVon([...alleGelernt]) };
  }

  /**
   * **Die Crafting-Tabellen** (REQ-419): jede Tabelle im Stapel mit
   * `Table.kind: crafting` oder der Marke `crafting`, gesiebt, je
   * Abschnitt (Looting, Gathering, Harvesting, sonst Other —
   * `craftTableSection`), dazu je Abschnitt die Regel, die ihn erklärt
   * (aus einer Ebene, die Crafting nach Play bringt). Ein Durchlauf.
   */
  async function craftingTabellen(request: FastifyRequest, user: User, stand: Stand, registry: Registry, regeln: Map<CraftTableSection, Entity>) {
    const roh_ = stand.alle.filter((e) => {
      if (!typeChain(registry, primaryInterface(e)).includes('Table')) return false;
      return isCraftingTable(e.components?.['Table']?.['kind'], tagsOf(e));
    });
    const tabellen = await sieve(request, roh_, stand.map);
    const kampagne = kontoKampagne(stand.map, registry.settings ?? null);
    const { eigene } = await tabellenEbene(user, stand.map, kampagne);
    const text = (e: Entity) => {
      const d = e.components?.['Description']?.['description'];
      return typeof d === 'string' ? d.trim() : '';
    };
    const sections = [];
    for (const key of CRAFT_TABLE_SECTIONS) {
      const regel = regeln.get(key as CraftTableSection);
      const [gesiebteRegel] = regel ? await sieve(request, [regel], stand.map) : [];
      const hier = tabellen
        .filter((t) => craftTableSection(entityName(t), tagsOf(t)) === key)
        .sort((a, b) => entityName(a).localeCompare(entityName(b)))
        .map((t) => {
          const k = (t.components?.['Table'] ?? {}) as Record<string, unknown>;
          const rt = rollTableOf(t);
          return {
            id: t.id,
            name: entityName(t),
            die: typeof k['die'] === 'string' && k['die'] ? k['die'] : '1d100',
            columns: Array.isArray(k['columns']) ? k['columns'].map(String) : [],
            rows: rt ? rt.rows.map((z) => ({ cells: rt.counted ? [rangeText(z.lo, z.hi), ...z.cells] : z.cells })) : [],
            /* Gespeichert für die Kampagne (`tabellenEbene`): dort ändert die Leitung sie direkt. */
            campaign: (t.relations ?? []).some((r) => r.type === LAYER_RELATION && eigene.has(r.to)),
          };
        });
      if (key === 'other' && !hier.length) continue;
      sections.push({
        key,
        tables: hier,
        ...(gesiebteRegel
          ? { rule: { id: gesiebteRegel.id, name: entityName(gesiebteRegel), text: introExcerpt(text(gesiebteRegel), '', 700) } }
          : {}),
      });
    }
    return { sections };
  }

  /** Die Marken eines Artikels. */
  function tagsOf(e: Entity): string[] {
    const t = e.components?.['Tags']?.['tags'];
    return Array.isArray(t) ? t.map(String) : [];
  }

  /**
   * **Eine Crafting-Tabelle speichern** (REQ-419): `POST /api/crafting/tables`
   * legt eine neue an („Save as new crafting table"), `PUT
   * /api/crafting/tables/:id` ändert eine, die schon in der Ebene der
   * Kampagne liegt. Body `{ name, section, die, columns, rows, from? }`.
   * Die neue Tabelle ist ein Artikel `Table` mit `kind: crafting`, den
   * Marken `crafting` und dem Abschnitt, in der Ebene der Kampagne, mit
   * `variantOf` auf die Vorlage, wenn es eine gab. Nur die Leitung (sie
   * schreibt die Kampagnenebene); geschrieben wird über `validateEntity`.
   */
  type TabellenBody = { name?: unknown; section?: unknown; die?: unknown; columns?: unknown; rows?: unknown; from?: unknown } | null;
  function tabellenEingabe(body: TabellenBody): { name: string; section: CraftTableSection; die: string; columns: string[]; rows: { cells: string[] }[] } | string {
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    if (!name) return 'Give the table a name.';
    const section = CRAFT_TABLE_SECTIONS.includes(body?.section as CraftTableSection) ? (body!.section as CraftTableSection) : 'other';
    const die = typeof body?.die === 'string' && body.die.trim() ? body.die.trim() : '1d100';
    const columns = Array.isArray(body?.columns) ? body.columns.map((c) => String(c ?? '').trim()) : [];
    const rohZeilen = Array.isArray(body?.rows) ? (body.rows as { cells?: unknown }[]) : [];
    const rows = tidyTableRows(
      columns,
      rohZeilen.map((r) => ({ cells: Array.isArray(r?.cells) ? r.cells.map((c) => String(c ?? '')) : [] })),
    );
    if (!rows.length) return 'The table has no rows — add at least one row with a range and a result.';
    return { name, section, die, columns, rows };
  }

  app.post<{ Body: TabellenBody }>('/api/crafting/tables', async (request, reply) => {
    const user = await viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Nicht angemeldet' });
    const stand = await roh();
    const registry = await repo.getRegistry();
    const kampagne = kontoKampagne(stand.map, registry.settings ?? null);
    if (!leitet(user, kampagne)) return reply.code(403).send({ error: 'Crafting tables are saved by the GM. Ask your GM to save this table for the campaign.' });
    const ebene = (await tabellenEbene(user, stand.map, kampagne)).ziel;
    if (!ebene) return reply.code(409).send({ error: 'There is no layer in this campaign you can save into. Choose a write layer in the header, or turn on the campaign’s own layer.' });
    const ein = tabellenEingabe(request.body);
    if (typeof ein === 'string') return reply.code(400).send({ error: ein });
    const vorlageRoh = typeof request.body?.from === 'string' ? stand.map.get(request.body.from) : undefined;
    const [vorlage] = vorlageRoh ? await sieve(request, [vorlageRoh], stand.map) : [];
    const id = `e_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const neu: Entity = {
      id,
      interfaces: ['Table'],
      name: ein.name,
      components: {
        Identity: { name: ein.name, id: nextId(stand.alle, 'Table') },
        Table: { kind: CRAFTING_TABLE_KIND, die: ein.die, columns: ein.columns, rows: ein.rows },
        Tags: { tags: [CRAFTING_TAG, ...(ein.section === 'other' ? [] : [ein.section])] },
        Status: { status: 'ready' },
      },
      relations: [
        { id: `${id}~inLayer`, type: LAYER_RELATION, to: ebene.id, props: {} },
        ...(vorlage && vorlage.id !== id ? [{ id: `${id}~variantOf`, type: 'variantOf', to: vorlage.id, props: {} }] : []),
      ],
    };
    const f = await schreib(neu);
    if (f) return reply.code(422).send({ error: f });
    return reply.code(201).send({ id, name: ein.name, section: ein.section });
  });

  app.put<{ Params: { id: string }; Body: TabellenBody }>('/api/crafting/tables/:id', async (request, reply) => {
    const user = await viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Nicht angemeldet' });
    const stand = await roh();
    const registry = await repo.getRegistry();
    const kampagne = kontoKampagne(stand.map, registry.settings ?? null);
    if (!leitet(user, kampagne)) return reply.code(403).send({ error: 'Crafting tables are changed by the GM. Save your version as a suggestion to your GM instead.' });
    const { eigene } = await tabellenEbene(user, stand.map, kampagne);
    const alt = stand.map.get(request.params.id);
    const [sichtbar] = alt ? await sieve(request, [alt], stand.map) : [];
    if (!alt || !sichtbar || !typeChain(registry, primaryInterface(alt)).includes('Table')) {
      return reply.code(404).send({ error: 'No such table — reload the page.' });
    }
    if (!(alt.relations ?? []).some((r) => r.type === LAYER_RELATION && eigene.has(r.to))) {
      return reply.code(409).send({ error: 'This table belongs to a rulebook. Use “Save as new crafting table” to keep your changes in the campaign.' });
    }
    const ein = tabellenEingabe(request.body);
    if (typeof ein === 'string') return reply.code(400).send({ error: ein });
    const andereMarken = tagsOf(alt).filter((t) => !(CRAFT_TABLE_SECTIONS as readonly string[]).includes(t.toLowerCase()) && t.toLowerCase() !== CRAFTING_TAG);
    const f = await schreib({
      ...alt,
      name: ein.name,
      components: {
        ...alt.components,
        Identity: { ...(alt.components?.['Identity'] ?? {}), name: ein.name },
        Table: { ...(alt.components?.['Table'] ?? {}), kind: CRAFTING_TABLE_KIND, die: ein.die, columns: ein.columns, rows: ein.rows },
        Tags: { ...(alt.components?.['Tags'] ?? {}), tags: [CRAFTING_TAG, ...(ein.section === 'other' ? [] : [ein.section]), ...andereMarken] },
      },
    });
    if (f) return reply.code(422).send({ error: f });
    return { id: alt.id, name: ein.name, section: ein.section };
  });

  /**
   * **Das Handwerks-Dashboard** (REQ-401, vorgeschlagen; F-047):
   * `GET /api/crafting/overview` — ein Abruf für die ganze Seite „Crafting"
   * (P1). Berufe als Kacheln, die Rezepte zur Suche, die laufenden
   * Aufträge, die Werkstätten der Allee mit Bonus (REQ-400) und — nur für
   * die Leitung — Material: Bestand von Gruppe und Figuren gegen den Bedarf
   * der Rezepte (`materialBalance`).
   *
   * **Gesiebt wie jede Route:** Berufe, Rezepte, Material, Aufträge und
   * Gebäude gehen durch `sieve`. Spielende sehen dazu nur Rezepte, die
   * eine ihrer Figuren kennt (`kenntnis`, nach der Regel der Kampagne),
   * und nur Aufträge ihrer Figuren; fremdes Material zählt niemand für sie
   * (wie der Reiter Crafting, T-247). Gerechnet beim Lesen (D8).
   */
  app.get('/api/crafting/overview', async (request, reply) => {
    const user = await viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Nicht angemeldet' });
    const stand = await roh();
    const registry = await repo.getRegistry();
    const kampagne = kontoKampagne(stand.map, registry.settings ?? null);
    const leitung = leitet(user, kampagne);
    const rules = craftRulesFor(stand.map, kampagne);
    const { rezepte, berufe } = handwerksArtikel(stand, registry);
    const sichtbareBerufe = await sieve(request, berufe, stand.map);
    const gesiebt = await sieve(request, rezepte, stand.map);

    /* Die Figuren am Tisch: die eigenen; die Leitung dazu jede in einer Gruppe der Kampagne. */
    const gruppen = kampagne ? gruppenDerKampagne(stand.map, kampagne.id) : [];
    const gruppenIds = new Set(gruppen.map((g) => g.id));
    const eigene = new Set((user.actorIds ?? []).filter((id) => stand.map.has(id)));
    const figuren = new Set(eigene);
    if (leitung) for (const f of stand.alle) if (partiesOf(f).some((p) => gruppenIds.has(p))) figuren.add(f.id);

    /* Spielende: nur, was eine eigene Figur kennt (REQ-218, T-280). */
    const kenner = leitung
      ? null
      : [...eigene].map((id) => kenntnis(stand.map.get(id)!, stand, registry, kampagne, berufe));
    const bekannt = kenner ? gesiebt.filter((r) => kenner.some((k) => k(stand.map.get(r.id) ?? r))) : gesiebt;

    /* Die Quelle eines Rezepts: die Veröffentlichung, sonst der Name seiner (sichtbaren) Ebene. */
    const ebenenIds = new Set<string>();
    for (const r of bekannt) for (const k of r.relations ?? []) if (k.type === LAYER_RELATION) ebenenIds.add(k.to);
    const ebenen = new Map(
      (await sieve(request, [...ebenenIds].map((i) => stand.map.get(i)).filter((x): x is Entity => !!x), stand.map)).map((e) => [e.id, e]),
    );
    const quelle = (r: Entity): string => {
      const pub = r.components?.['Source']?.['publication'];
      if (typeof pub === 'string' && pub.trim()) return pub.trim();
      const l = (r.relations ?? []).find((k) => k.type === LAYER_RELATION && ebenen.has(k.to));
      return l ? entityName(ebenen.get(l.to)) : '';
    };
    const nachId = new Map(bekannt.map((r) => [r.id, r]));
    /* Wer welches Rezept kennt (Handwerk 2) — nur für die Leitung, je Figur am Tisch einmal gerechnet. */
    const kennerDerLeitung = leitung && rules.learning !== 'all'
      ? [...figuren].map((id) => ({ id, k: kenntnis(stand.map.get(id)!, stand, registry, kampagne, berufe) }))
      : [];
    const recipes = [
      ...(await rezeptZeilen(request, bekannt, sichtbareBerufe, stand)).map((z) => {
        const roh_ = stand.map.get(z.id) ?? nachId.get(z.id)!;
        return {
          ...z,
          source: quelle(nachId.get(z.id)!),
          ...(leitung && rules.learning !== 'all' ? { knownBy: kennerDerLeitung.filter((x) => x.k(roh_)).map((x) => x.id) } : {}),
        };
      }),
      /* Ausbaustufen eines Berufs (Handwerk 3b): man lernt sie nicht, man baut sie. */
      ...(await stufenZeilen(request, sichtbareBerufe, stand, registry)).map((z) => ({ ...z, source: '' })),
    ];

    const beschreibung = (e: Entity): string => {
      const d = e.components?.['Description']?.['description'];
      const t = typeof d === 'string' ? d.replace(/\s+/g, ' ').trim() : '';
      return t.length > 160 ? `${t.slice(0, 157)}…` : t;
    };
    const trades = sichtbareBerufe
      .map((b) => ({
        id: b.id,
        name: entityName(b),
        tools: tradeTools(b),
        description: beschreibung(b),
        recipes: recipes.filter((r) => r.tradeIds.includes(b.id)).length,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    /* Die Aufträge: der Leitung die der Figuren am Tisch, Spielenden die ihrer Figuren. */
    const fertigt = new Map<string, Entity>();
    for (const f of figuren) {
      const fig = stand.map.get(f);
      for (const r of fig?.relations ?? []) if (r.type === CRAFTING_RELATION) fertigt.set(r.to, fig!);
    }
    const auftraege = stand.alle.filter((o) => primaryInterface(o) === ORDER_TYPE && fertigt.has(o.id));
    const orders = (await sieve(request, auftraege, stand.map))
      .map((o) => {
        const a = auftrag(stand.map.get(o.id) ?? o, stand.map);
        const { need, tally } = zaehlen(a, rules);
        return {
          id: o.id,
          name: entityName(o),
          actor: a.actor ? { id: a.actor.id, name: entityName(a.actor) } : null,
          recipe: a.rezept ? { id: a.rezept.id, name: entityName(a.rezept) } : null,
          progress: tally.progress,
          needed: need.needed,
          unit: need.unit,
          outcome: a.outcome,
          waiting: tally.waiting,
          started: a.started,
        };
      })
      .sort((x, y) => Number(x.outcome !== 'open') - Number(y.outcome !== 'open') || y.started.localeCompare(x.started) || x.name.localeCompare(y.name));

    /* Werkstätten der Allee (REQ-400): Gebäude mit Stufe und Bonus, die der Gruppe oder einer Figur am Tisch gehören. */
    const traeger = new Set<string>([...figuren, ...gruppenIds]);
    for (const f of eigene) for (const p of partiesOf(stand.map.get(f)!)) traeger.add(p);
    const gebaeude = stand.alle.filter((e) => (e.relations ?? []).some((r) => r.type === 'ownedBy' && traeger.has(r.to)));
    const ziele = new Set<string>();
    for (const g of gebaeude) for (const r of g.relations ?? []) ziele.add(r.to);
    for (const z of [...ziele]) for (const r of stand.map.get(z)?.relations ?? []) ziele.add(r.to);
    const sichtbar = new Map(
      (await sieve(request, [...gebaeude, ...[...ziele].map((i) => stand.map.get(i)).filter((x): x is Entity => !!x)], stand.map)).map((e) => [e.id, e]),
    );
    const berufWoerter = trades.map((t) => ({ id: t.id, name: t.name, tools: t.tools }));
    const workshops = gebaeude
      .filter((g) => sichtbar.has(g.id))
      .flatMap((g) => {
        const info = developmentOf(sichtbar.get(g.id)!, (id) => sichtbar.get(id), entityName);
        const bonus = info?.current?.bonus;
        if (!info || !bonus) return [];
        const w = { id: g.id, name: entityName(g), stage: info.stage, bonus, ...(info.business?.name ? { business: info.business.name } : {}) };
        return [{ ...w, trades: workshopTrades(w, berufWoerter) }];
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    /* Material — nur die Leitung (Auftrag der Leitung, 30.11.2026). */
    let materials: ReturnType<typeof materialBalance> & { groups: string[] } | undefined;
    if (leitung) {
      const inventare = new Set<string>();
      for (const f of figuren) for (const i of inventareVon(stand.map.get(f)!, stand.map)) inventare.add(i);
      for (const g of gruppen) {
        const inv = carriesOf(g);
        if (!inv) continue;
        inventare.add(inv);
        for (const h of stand.map.get(inv)?.relations ?? []) if (h.type === 'holds') for (const i of insideOf(h.to, stand.map)) inventare.add(i);
      }
      const bedarfe = gesiebt.map((r) => ({ id: r.id, name: entityName(r), needs: bedarf(stand.map.get(r.id) ?? r, stand.map) }));
      /* Nur eigentliche Materialien (Handwerk 3): ein Schwert als Bestandteil zählt hier nicht. */
      const gebraucht = new Set(bedarfe.flatMap((b) => b.needs.map((n) => n.item)).filter((i) => echtesMaterial(registry, stand.map.get(i))));
      const sichtbareStoffe = new Set(
        (await sieve(request, [...gebraucht].map((i) => stand.map.get(i)).filter((x): x is Entity => !!x), stand.map)).map((e) => e.id),
      );
      const namen = besitzer(stand.map);
      const holdings: BoardHolding[] = [];
      for (const inv of inventare) {
        const wer = namen.get(inv);
        if (!wer) continue;
        for (const r of stand.map.get(inv)?.relations ?? []) {
          if (r.type !== 'holds' || r.props?.['reservedFor']) continue;
          const item = baseArticle(stand.map, r.to);
          if (!sichtbareStoffe.has(item)) continue;
          holdings.push({ item, owner: wer, qty: Math.max(1, Number(r.props?.['qty']) || 1), inventory: inv });
        }
      }
      const rec = bedarfe.map((b) => ({ ...b, needs: b.needs.filter((n) => sichtbareStoffe.has(n.item)) }));
      const bilanz = materialBalance(rec, holdings);
      /* Eine Materialgruppe (T-197) erfüllt jedes passende Stück — ob es reicht, sagt erst die Wahl beim Start. */
      const groups = [...new Set(rec.flatMap((b) => b.needs.filter((n) => n.group).map((n) => n.item)))];
      for (const z of bilanz.rows) if (groups.includes(z.item)) z.short = false;
      const missing = bilanz.missing
        .map((m) => ({ ...m, lacks: m.lacks.filter((l) => !groups.includes(l.item)) }))
        .filter((m) => m.lacks.length);
      materials = { rows: bilanz.rows, missing, groups };
    }

    /* **Die Materialien** (Handwerk 2, 3): jedes eigentliche Material im
       Stapel — Reagenzien, Tinte, Baumaterial, Häute; keine Waffe, die ein
       Rezept als Bestandteil nennt (`echtesMaterial`) — mit Seltenheit,
       Materialart, den Rezepten, die es brauchen, und deren Berufen. Für
       jeden, gesiebt; wie viel davon da ist, sieht nur die Leitung (oben). */
    const stoffIds = new Set<string>();
    for (const e of stand.alle) {
      if ((e.relations ?? []).some((k) => k.type === 'instanceOf')) continue;
      if (typeChain(registry, primaryInterface(e)).includes('Material') && echtesMaterial(registry, e)) stoffIds.add(e.id);
    }
    const stoffe = await sieve(request, [...stoffIds].map((i) => stand.map.get(i)).filter((x): x is Entity => !!x), stand.map);
    const brauchen = new Map<string, { recipes: string[]; trades: Set<string> }>();
    for (const r of recipes) {
      for (const n of r.needs) {
        const x = brauchen.get(n.item) ?? { recipes: [], trades: new Set<string>() };
        if (!x.recipes.includes(r.id)) x.recipes.push(r.id);
        for (const t of r.tradeIds) x.trades.add(t);
        brauchen.set(n.item, x);
      }
    }
    const berufNachName = new Map(trades.map((t) => [t.name.toLowerCase(), t.id]));
    const catalog = stoffe
      .map((e) => {
        const item = (e.components?.['Item'] ?? {}) as Record<string, unknown>;
        const mat = (e.components?.['Material'] ?? {}) as Record<string, unknown>;
        const x = brauchen.get(e.id);
        const genannt = Array.isArray(mat['trades']) ? mat['trades'].map((t) => berufNachName.get(String(t).toLowerCase())).filter((t): t is string => !!t) : [];
        return {
          item: e.id,
          name: entityName(e),
          ...(typeof item['rarity'] === 'string' && item['rarity'] ? { rarity: item['rarity'] } : {}),
          ...(typeof mat['materialType'] === 'string' && mat['materialType'] ? { kind: mat['materialType'] } : {}),
          recipes: x?.recipes ?? [],
          trades: [...new Set([...(x?.trades ?? []), ...genannt])],
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name))
      /* Gleicher Name, gleiche Art: ein Eintrag (Handwerk 3b) — ein Regelwerk bringt „Parts" zweimal. */
      .reduce<{ item: string; name: string; rarity?: string; kind?: string; recipes: string[]; trades: string[]; also?: string[] }[]>((raus, m) => {
        const da = raus.find((x) => x.name.toLowerCase() === m.name.toLowerCase() && (x.kind ?? '') === (m.kind ?? '') && (x.rarity ?? '') === (m.rarity ?? ''));
        if (!da) return [...raus, m];
        da.recipes = [...new Set([...da.recipes, ...m.recipes])];
        da.trades = [...new Set([...da.trades, ...m.trades])];
        da.also = [...(da.also ?? []), m.item];
        return raus;
      }, []);

    /* **Das Konzept zuerst** (Handwerk 3b, Aufbau wie das KCC): je Ebene im
       Stapel, die Crafting nach Play bringt, ihre Einleitung — die Regel,
       deren Name „Introduction" oder „Overview" sagt — und ihre übrigen
       Regeln als Verweise. Der Text kommt aus der Ebene (auf dev das
       Regelwerk), nie aus dem Repository. */
    const konzept = [];
    const tabellenRegeln = new Map<CraftTableSection, Entity>();
    for (const ebene of kampagne ? resolvedStack(stand.map, kampagne) : []) {
      const play = ebene.components?.['Layer']?.['play'];
      if (!Array.isArray(play) || !play.includes('crafting')) continue;
      const regelnRoh = stand.alle.filter(
        (e) => primaryInterface(e) === 'Rule' && (e.relations ?? []).some((r) => r.type === LAYER_RELATION && r.to === ebene.id),
      );
      const regeln = (await sieve(request, regelnRoh, stand.map)).sort((a, b) => entityName(a).localeCompare(entityName(b)));
      const intro = regeln.find((r) => /introduction|overview/i.test(entityName(r)));
      /* Die Regeln zu Looting, Gathering und Harvesting (REQ-419): ihr Text erklärt die Tabellen. */
      for (const r of regeln) {
        const abschnitt = craftTableSection(entityName(r).replace(/^.*:\s*/, ''));
        if (abschnitt !== 'other' && !tabellenRegeln.has(abschnitt)) tabellenRegeln.set(abschnitt, r);
      }
      const text = (e: Entity | undefined) => {
        const d = e?.components?.['Description']?.['description'];
        return typeof d === 'string' ? d.trim() : '';
      };
      if (!intro && !text(ebene) && !regeln.length) continue;
      konzept.push({
        layer: { id: ebene.id, name: entityName(ebene) },
        /* Eine kurze Einführung (Handwerk 4); das Ganze liest man im Buch (`/read/:layer`). */
        text: introExcerpt(text(intro) || text(ebene), intro ? entityName(intro).replace(/^.*:\s*/, '') : ''),
        ...(intro ? { intro: { id: intro.id, name: entityName(intro) } } : {}),
        rules: regeln.filter((r) => r !== intro).map((r) => ({ id: r.id, name: entityName(r) })),
      });
    }

    const party = await gruppeImHandwerk(request, {
      stand, registry, kampagne, leitung, rules, berufe, sichtbareBerufe, figuren, eigene,
      rezepte: recipes.filter((r) => nachId.has(r.id)),
    });
    const craftTables = await craftingTabellen(request, user, stand, registry, tabellenRegeln);

    return {
      campaign: kampagne ? { id: kampagne.id, name: entityName(kampagne) } : null,
      party,
      craftTables,
      concept: konzept,
      leitet: leitung,
      learning: rules.learning,
      /** Gilt die Ebene „Recipe learning"? (Handwerk 2) */
      learningLayer: recipeLearningApplies(stand.map, kampagne),
      catalog,
      actors: [...eigene].map((id) => ({ id, name: entityName(stand.map.get(id)) })),
      /** Die Figuren am Tisch — wem die Leitung ein Rezept beibringen kann. */
      ...(leitung ? { table: [...figuren].map((id) => ({ id, name: entityName(stand.map.get(id)) })).sort((a, b) => a.name.localeCompare(b.name)) } : {}),
      trades,
      recipes,
      orders,
      workshops,
      ...(materials ? { materials } : {}),
    };
  });

  /**
   * **Ein Rezept beibringen oder wieder nehmen** (Handwerk 2):
   * `POST /api/crafting/:id/teach` mit `{ actor, learned }`. Die Leitung
   * teilt der Figur eine Information zu, die das ganze Rezept meint
   * (`fields: ['Recipe']`, `applies.article`) — liegt sie schon da, nur
   * die Zuteilung `knownBy`; `learned: false` nimmt die Zuteilung weg. Die
   * Information liegt in der Ebene der Kampagne; das Rezept, oft in einem
   * fremden Regelwerk, bleibt unverändert. Wer es dann kennt, rechnet
   * `kenntnis` wie immer — beigebracht schlägt jede Lernregel.
   */
  app.post<{ Params: { id: string }; Body: { actor?: unknown; learned?: unknown } | null }>('/api/crafting/:id/teach', async (request, reply) => {
    const user = await viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Nicht angemeldet' });
    const stand = await roh();
    const registry = await repo.getRegistry();
    const kampagne = kontoKampagne(stand.map, registry.settings ?? null);
    if (!leitet(user, kampagne)) return reply.code(403).send({ error: 'Recipes are taught by the GM. Ask your GM to teach this recipe to your character.' });
    const rezept = stand.map.get(request.params.id);
    const [sichtbar] = rezept ? await sieve(request, [rezept], stand.map) : [];
    if (!rezept || !sichtbar || !typeChain(registry, primaryInterface(rezept)).includes(RECIPE_COMPONENT) || (await istAuftrag(rezept))) {
      return reply.code(404).send({ error: 'No such recipe — reload the page.' });
    }
    const actor = stand.map.get(String(request.body?.actor ?? ''));
    if (!actor || !typeChain(registry, primaryInterface(actor)).includes('Creature')) {
      return reply.code(400).send({ error: 'Choose a character to teach the recipe to.' });
    }
    const lernen = request.body?.learned !== false;
    const ganz = (i: Entity) => {
      const f = i.components?.[INFO_COMPONENT]?.['fields'];
      return !Array.isArray(f) || f.length === 0 || f.includes(RECIPE_COMPONENT);
    };
    const vorhanden = recipeInformations(stand.map, rezept).filter((i) => ganz(i) && infoApplies(i)?.article === rezept.id);
    if (!lernen) {
      for (const i of vorhanden) {
        const ohne = (i.relations ?? []).filter((r) => !(r.type === KNOWN_BY_RELATION && r.to === actor.id));
        if (ohne.length === (i.relations ?? []).length) continue;
        const f = await schreib({ ...i, relations: ohne });
        if (f) return reply.code(422).send({ error: f });
      }
      return { recipe: rezept.id, actor: actor.id, learned: false };
    }
    if (vorhanden.some((i) => (i.relations ?? []).some((r) => r.type === KNOWN_BY_RELATION && r.to === actor.id))) {
      return { recipe: rezept.id, actor: actor.id, learned: true };
    }
    let info = vorhanden[0];
    if (!info) {
      const ebene = await kampagnenEbene(stand.map, kampagne);
      const id = `e_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
      const name = `${entityName(rezept)}: recipe`;
      info = {
        id,
        interfaces: [INFO_COMPONENT],
        name,
        components: {
          Identity: { name, id: nextId(stand.alle, INFO_COMPONENT) },
          [INFO_COMPONENT]: { fields: [RECIPE_COMPONENT], tier: 'secret', applies: { article: rezept.id } },
          Status: { status: 'ready' },
        },
        relations: ebene ? [{ id: `${id}~inLayer`, type: 'inLayer', to: ebene.id, props: {} }] : [],
      };
    }
    const f = await schreib({
      ...info,
      relations: [...(info.relations ?? []), { id: `${info.id}~knownBy-${randomUUID().slice(0, 8)}`, type: KNOWN_BY_RELATION, to: actor.id, props: {} }],
    });
    if (f) return reply.code(422).send({ error: f });
    return { recipe: rezept.id, actor: actor.id, learned: true };
  });

  /** Schreiben, oder mit den Gründen abweisen. */
  async function schreib(e: Entity): Promise<string | null> {
    const r = await schreibeGeprueft(e);
    return 'issues' in r ? r.issues.map((i) => i.message).join('; ') : null;
  }

  /**
   * **Die Materialwahl** (T-197): je Bestandteil des Rezepts die freien
   * Stücke in den Inventaren der Figur und ihrer Gruppe, die passen — der
   * genannte Gegenstand, ein Stück der Gruppe, ein Ersatz nach einer Regel
   * der Kampagne (`materialFit`) —, und die naheliegenden, die nicht
   * passen, mit dem Grund. Naheliegend heisst: dieselbe Materialart (ein
   * Reagenz anderer Seltenheit) oder eine, die nach einer Regel der
   * Kampagne einspringen dürfte; bei einer Gruppe ohne Materialart jedes
   * Material. Was der Betrachter nicht sieht, steht nicht da.
   */
  async function materialWahl(request: FastifyRequest, rezept: Entity, actor: Entity, stand: Stand, kampagne: Entity | null) {
    const registry = await repo.getRegistry();
    const ctx = await passKontext(kampagne, stand.map);
    const bed = bedarf(rezept, stand.map);
    const namen = besitzer(stand.map);
    const istMaterial = (e: Entity) => typeChain(registry, primaryInterface(e)).includes('Material');
    const frei = inventareVon(actor, stand.map).flatMap((inv) =>
      (stand.map.get(inv)?.relations ?? [])
        .filter((r) => r.type === 'holds' && !r.props?.['reservedFor'])
        .map((r) => ({ inventory: inv, owner: namen.get(inv)?.name ?? '', edge: r.id, item: baseArticle(stand.map, r.to), qty: Math.max(1, Number(r.props?.['qty']) || 1) })),
    );
    const grund = new Map<string, Entity>();
    for (const f of frei) {
      const e = stand.map.get(f.item);
      if (e) grund.set(e.id, e);
    }
    const sichtbar = new Map((await sieve(request, [...grund.values()], stand.map)).map((e) => [e.id, e]));
    return {
      needs: bed.map((b) => {
        const ziel = stand.map.get(b.item);
        const options: (typeof frei[number] & { name: string; ratio: number; via?: { id: string; name: string } })[] = [];
        const rejected: (typeof frei[number] & { name: string; reason: string })[] = [];
        if (ziel) {
          const original = materialProfile(ziel);
          const arten = b.group ? materialGroupOf(ziel).materialTypes : [original.materialType];
          /* Naheliegend: dieselbe Materialart oder eine, die nach einer Regel einspringen dürfte. */
          const nahe = new Set(arten.filter(Boolean));
          for (const r of ctx.substitutions) if (r.replaces.some((t) => arten.includes(t))) for (const t of r.with) nahe.add(t);
          const marken = ctx.substitutions.filter((r) => r.replaces.some((t) => arten.includes(t))).flatMap((r) => r.withTags);
          for (const f of frei) {
            const e = sichtbar.get(f.item);
            if (!e) continue;
            const fit = materialFit(ziel, e, ctx, b.group);
            if (fit.ok) {
              options.push({ ...f, name: entityName(e), ratio: fit.ratio, ...(fit.via ? { via: fit.via } : {}) });
              continue;
            }
            const p = materialProfile(e);
            const nah = (b.group && !arten.length) ? istMaterial(e) : nahe.has(p.materialType) || marken.some((t) => p.tags.includes(t));
            if (nah) rejected.push({ ...f, name: entityName(e), reason: fit.reason });
          }
        }
        return { ...b, options, rejected };
      }),
      substitutions: ctx.substitutions.map((s) => ({ id: s.id, name: s.name, does: substitutionText(s) })),
    };
  }

  /** Darf dieser Betrachter für diese Figur fertigen? Die eigene; die Leitung jede. */
  function fuerFigur(user: User, actor: Entity, leitung: boolean): boolean {
    return leitung || (user.actorIds ?? []).includes(actor.id);
  }

  /**
   * **Die Materialwahl beim Start** (T-197): `GET /api/crafting/:id/materials?actor=`.
   * Erst „Start crafting" fragt, welche Stücke genommen werden — vorher ist
   * nichts gewählt und nichts reserviert.
   */
  app.get<{ Params: { id: string }; Querystring: { actor?: string } }>('/api/crafting/:id/materials', async (request, reply) => {
    const user = await viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Nicht angemeldet' });
    const stand = await roh();
    const registry = await repo.getRegistry();
    const rezept = stand.map.get(request.params.id);
    const [sichtbar] = rezept ? await sieve(request, [rezept], stand.map) : [];
    if (!rezept || !sichtbar || !typeChain(registry, primaryInterface(rezept)).includes(RECIPE_COMPONENT) || (await istAuftrag(rezept))) {
      return reply.code(404).send({ error: 'Kein Rezept.' });
    }
    const kampagne = kontoKampagne(stand.map, registry.settings ?? null);
    const actor = stand.map.get(String(request.query.actor ?? ''));
    if (!actor) return reply.code(404).send({ error: 'Diese Figur gibt es nicht.' });
    if (!fuerFigur(user, actor, leitet(user, kampagne))) return reply.code(403).send({ error: 'Nur für die eigene Figur.' });
    return { actor: { id: actor.id, name: entityName(actor) }, ...(await materialWahl(request, rezept, actor, stand, kampagne)) };
  });

  /**
   * **Einen Auftrag starten** (T-128): `recipe`, `actor`, `materials` als
   * `{ inventory, edge, qty, need? }` — `need` ist die `needs`-Kante, für
   * die das Stück steht (T-197; ohne: die, deren Gegenstand es ist). Jedes
   * Stück muss zu seinem Bestandteil passen (`materialFit`), ein Ersatz
   * zählt nach seiner Regel (`coverage`). Spielende starten für ihre Figur und nur
   * gelernte Rezepte (REQ-218), mit allem Material, das verbraucht wird;
   * die Leitung startet für jede Figur und auch mit Lücken (D55).
   */
  app.post<{ Body: { recipe?: unknown; actor?: unknown; materials?: unknown } | null }>('/api/crafting', async (request, reply) => {
    const user = await viewerOf(request);
    if (!user) return reply.code(401).send({ error: 'Nicht angemeldet' });
    const stand = await roh();
    const registry = await repo.getRegistry();
    const kampagne = kontoKampagne(stand.map, registry.settings ?? null);
    const leitung = leitet(user, kampagne);
    const rezept = stand.map.get(String(request.body?.recipe ?? ''));
    const [sichtbar] = rezept ? await sieve(request, [rezept], stand.map) : [];
    if (!rezept || !sichtbar || !typeChain(registry, primaryInterface(rezept)).includes(RECIPE_COMPONENT) || (await istAuftrag(rezept))) {
      return reply.code(404).send({ error: 'Kein Rezept.' });
    }
    const actor = stand.map.get(String(request.body?.actor ?? ''));
    if (!actor) return reply.code(404).send({ error: 'Diese Figur gibt es nicht.' });
    if (!fuerFigur(user, actor, leitung)) return reply.code(403).send({ error: 'Nur für die eigene Figur.' });
    if (!leitung && !kenntnis(actor, stand, registry, kampagne, handwerksArtikel(stand, registry).berufe)(rezept)) {
      return reply.code(403).send({ error: 'Dieses Rezept hat die Figur noch nicht gelernt.' });
    }

    const roh2 = Array.isArray(request.body?.materials) ? (request.body.materials as unknown[]) : [];
    const wahl = roh2
      .filter((m): m is Record<string, unknown> => !!m && typeof m === 'object')
      .map((m) => ({
        inventory: String(m['inventory'] ?? ''),
        edge: String(m['edge'] ?? ''),
        qty: Math.trunc(Number(m['qty']) || 0),
        need: typeof m['need'] === 'string' ? m['need'] : '',
      }))
      .filter((m) => m.qty > 0);
    const erlaubt = new Set(inventareVon(actor, stand.map));
    const bed = bedarf(rezept, stand.map);
    const ctx = await passKontext(kampagne, stand.map);
    /* Je Stück: für welchen Bestandteil, und wie viele ein Original ersetzen (T-197). */
    const geprueft: { m: (typeof wahl)[number]; need: string; ratio: number }[] = [];
    for (const m of wahl) {
      if (!erlaubt.has(m.inventory)) return reply.code(403).send({ error: 'Material nur aus dem Inventar der Figur und ihrer Gruppe.' });
      const kante = (stand.map.get(m.inventory)?.relations ?? []).find((r) => r.id === m.edge && r.type === 'holds');
      const stueck = kante ? stand.map.get(baseArticle(stand.map, kante.to)) : undefined;
      if (!kante || !stueck) return reply.code(409).send({ error: 'Das Stück ist weg — neu laden.' });
      /* Ohne genannten Bestandteil: der, dessen Gegenstand es ist (wie vor T-197). */
      const b = m.need ? bed.find((x) => x.key === m.need) : bed.find((x) => x.item === stueck.id);
      if (!b) return reply.code(422).send({ error: 'Das braucht dieses Rezept nicht.' });
      const ziel = stand.map.get(b.item);
      const fit = ziel ? materialFit(ziel, stueck, ctx, b.group) : ({ ok: false, reason: 'the recipe’s material is missing' } as const);
      if (!fit.ok) return reply.code(422).send({ error: `${entityName(stueck)} passt nicht zu ${b.name}: ${fit.reason}.` });
      geprueft.push({ m, need: b.key, ratio: fit.ratio });
    }
    const deckung = coverage(bed, geprueft.map((g) => ({ need: g.need, qty: g.m.qty, ratio: g.ratio })));
    const fehlt = bed.filter((b) => b.consumed && (deckung.find((d) => d.key === b.key)?.short ?? 0) > 0);
    if (fehlt.length && !leitung) {
      return reply.code(422).send({ error: `Es fehlt: ${fehlt.map((b) => `${+(deckung.find((d) => d.key === b.key)?.short ?? 0).toFixed(2)} × ${b.name}`).join(', ')}.` });
    }
    const zuViel = bed.find((b) => deckung.find((d) => d.key === b.key)?.over);
    if (zuViel) return reply.code(422).send({ error: `Mehr ${zuViel.name} als das Rezept braucht.` });

    const neueId = (): string => `e_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
    let id = neueId();
    while (stand.map.has(id)) id = neueId();

    /* Zuerst reservieren (im Speicher): sagt ein Stück nein, ist noch nichts geschrieben. */
    const inventare = new Map<string, Entity>();
    for (const { m, need } of geprueft) {
      const inv = inventare.get(m.inventory) ?? stand.map.get(m.inventory);
      if (!inv) return reply.code(404).send({ error: 'Dieses Inventar gibt es nicht.' });
      const r = reserveIn(inv, m.edge, m.qty, id, neueKante(inv.id, 'holds'), need);
      if ('refused' in r) {
        const warum = { missing: 'Das Stück ist weg — neu laden.', reserved: 'Das Stück ist schon reserviert.', short: 'So viele liegen dort nicht.' };
        return reply.code(409).send({ error: warum[r.refused] });
      }
      inventare.set(inv.id, r.inventory);
    }

    const name = `${entityName(rezept)} (${entityName(actor)})`;
    const ebene = await kampagnenEbene(stand.map, kampagne);
    const order: Entity = {
      id,
      interfaces: [ORDER_TYPE],
      name,
      components: {
        Identity: { name, id: nextId(stand.alle, ORDER_TYPE) },
        [ORDER_COMPONENT]: { progress: 0, outcome: 'open', started: new Date().toISOString().slice(0, 10), checks: [] },
        /* Ein Auftrag ist ein Stand am Tisch, keine Vorbereitung. */
        [STATUS_COMPONENT]: { status: 'ready' },
      },
      relations: [
        { id: `${id}~instanceOf`, type: 'instanceOf', to: rezept.id, props: {} },
        ...(ebene ? [{ id: `${id}~inLayer`, type: 'inLayer', to: ebene.id, props: {} }] : []),
      ],
    };
    const fehler = await schreib(order);
    if (fehler) return reply.code(422).send({ error: fehler });
    if (!user.isAdmin && !leitung) await repo.addAuthored(user.id, id);
    for (const inv of inventare.values()) {
      const f = await schreib(inv);
      if (f) return reply.code(422).send({ error: f });
    }
    const f2 = await schreib({
      ...actor,
      relations: [...(actor.relations ?? []), { id: neueKante(actor.id, CRAFTING_RELATION), type: CRAFTING_RELATION, to: id, props: {} }],
    });
    if (f2) return reply.code(422).send({ error: f2 });
    await repo.appendEvent('crafting.started', id, { recipe: rezept.id, actor: actor.id, materials: wahl, by: user.id });
    return { id };
  });

  /**
   * **Abrechnen** (T-128): das reservierte Material nach `how` — bei Erfolg
   * verbraucht (was nicht verbraucht wird, kommt zurück) und der Ertrag ins
   * Inventar der Figur (sonst ihrer Gruppe); beim Abbruch alles zurück;
   * beim Misserfolg nach der Regel.
   */
  async function abrechnen(order: Entity, map: Map<string, Entity>, how: 'success' | Return, kampagne: Entity | null): Promise<string | null> {
    const a = auftrag(order, map);
    const bed = bedarf(a.aufgeloest, map);
    const stuecke = reserviert(order.id, map);
    const ergebnis = settlePieces(stuecke, (_, p) => bestandteil(bed, p, map)?.consumed ?? true, how);
    const jeInventar = new Map<string, Map<string, number>>();
    for (const { piece, keep } of ergebnis) {
      const m = jeInventar.get(piece.inventory) ?? new Map<string, number>();
      m.set(piece.edge, keep);
      jeInventar.set(piece.inventory, m);
    }
    const neu = new Map<string, Entity>();
    const werkstatt = stueckWerkstatt(
      { repo, schreibeGeprueft: (e) => schreibeGeprueft(e), kampagnenEbene },
      { alle: [...map.values()], map },
      kampagne,
    );
    for (const [inv, keep] of jeInventar) {
      const e = map.get(inv);
      if (e) neu.set(inv, applySettlement(e, keep));
    }
    if (how === 'success' && a.actor) {
      const ertrag = (a.aufgeloest.relations ?? []).find((r) => r.type === 'yields');
      const anzahl = Math.max(1, Number(a.aufgeloest.components?.[RECIPE_COMPONENT]?.['yieldCount']) || 1);
      const ziel = carriesOf(a.actor) ?? partiesOf(a.actor).map((p) => carriesOf(map.get(p))).find((x) => !!x) ?? null;
      const inv = ziel ? (neu.get(ziel) ?? map.get(ziel)) : undefined;
      /* Der Ertrag entsteht als Instanz (T-150), wie ein gekauftes Stück. */
      if (ertrag && inv) {
        const r = await werkstatt.geben(inv, ertrag.to, anzahl);
        if ('issues' in r) return r.issues.map((i) => i.message).join('; ');
        neu.set(inv.id, r.inventory);
      }
    }
    for (const inv of neu.values()) {
      const f = await schreib(inv);
      if (f) {
        await werkstatt.zuruecknehmen();
        return f;
      }
    }
    await repo.appendEvent('crafting.settled', order.id, { how, pieces: ergebnis.map((x) => ({ item: x.piece.item, qty: x.piece.qty, keep: x.keep })) });
    return null;
  }

  /** Den Auftrag mit neuer Karte schreiben (nur die eigene Karte ändert sich). */
  async function setzeAuftrag(order: Entity, karte: Record<string, unknown>): Promise<string | null> {
    return schreib({ ...order, components: { ...(order.components ?? {}), [ORDER_COMPONENT]: { ...(order.components?.[ORDER_COMPONENT] ?? {}), ...karte } } });
  }

  /** Für die Aktionen: der Auftrag, wer fragt, ob er leitet oder fertigt. */
  async function vorbereiten(request: FastifyRequest<{ Params: { id: string } }>) {
    const user = await viewerOf(request);
    if (!user) return { ok: false, code: 401, error: 'Nicht angemeldet' } as const;
    const stand = await roh();
    const registry = await repo.getRegistry();
    const order = stand.map.get(request.params.id);
    const [sichtbar] = order ? await sieve(request, [order], stand.map) : [];
    if (!order || !sichtbar || !(await istAuftrag(order))) return { ok: false, code: 404, error: 'Kein Auftrag.' } as const;
    const kampagne = kontoKampagne(stand.map, registry.settings ?? null);
    const a = auftrag(order, stand.map);
    const leitung = leitet(user, kampagne);
    const eigen = !!a.actor && (user.actorIds ?? []).includes(a.actor.id);
    if (!leitung && !eigen) return { ok: false, code: 403, error: 'Das ist nicht dein Auftrag.' } as const;
    if (a.outcome !== 'open') return { ok: false, code: 409, error: 'Dieser Auftrag ist abgeschlossen.' } as const;
    return { ok: true, user, stand, order, kampagne, a, leitung, rules: craftRulesOf(kampagne) } as const;
  }

  /**
   * **Einen Kreis setzen** (T-165) und zurückgeben, was jetzt gilt. Wer
   * nicht leitet, setzt unter `craftConfirm: 'gm'` einen wartenden Kreis.
   * Gesetzt werden darf jeder Kreis, den die Seite zeigt, auch einer, der
   * nach dem Ende nicht mehr zählt (zum Leeren).
   */
  async function setzeKreis(
    v: Extract<Awaited<ReturnType<typeof vorbereiten>>, { ok: true }>,
    index: number,
    wert: Omit<OrderCheck, 'by' | 'at' | 'pending'> | null,
  ): Promise<{ error: string; code: number } | { tally: ReturnType<typeof tallyChecks> }> {
    const { tally } = zaehlen(v.a, v.rules);
    const kreis = tally.circles[index];
    if (!kreis) return { code: 409, error: 'Diesen Kreis gibt es nicht (mehr) — neu laden.' };
    if (wert && !kreis.open) return { code: 409, error: 'Erst die Tage arbeiten.' };
    const eintrag: OrderCheck | null = wert
      ? { ...wert, by: v.user.name, at: new Date().toISOString(), ...(!v.leitung && v.rules.confirm === 'gm' ? { pending: true } : {}) }
      : null;
    const checks = setCheck(v.a.checks, index, eintrag);
    const f = await setzeAuftrag(v.order, { checks });
    if (f) return { code: 422, error: f };
    const nach = zaehlen({ ...v.a, checks }, v.rules).tally;
    await repo.appendEvent('crafting.check', v.order.id, { index, mark: eintrag?.mark ?? null, pending: !!eintrag?.pending, by: v.user.id });
    return { tally: nach };
  }

  /**
   * **Ein Kreis per Klick** (T-165): `mark` ist `success`, `failure` oder
   * `null` (leer). Die Oberfläche rechnet den Zyklus (`nextMark`) und
   * schickt den Zielstand — zwei schnelle Klicks sind so zwei Stände und
   * nicht zweimal „weiter".
   */
  app.put<{ Params: { id: string; index: string }; Body: { mark?: unknown } | null }>('/api/crafting/:id/checks/:index', async (request, reply) => {
    const v = await vorbereiten(request);
    if (!v.ok) return reply.code(v.code).send({ error: v.error });
    const index = Number(request.params.index);
    if (!Number.isInteger(index) || index < 0) return reply.code(400).send({ error: 'Kein Kreis.' });
    const m = request.body?.mark ?? null;
    if (m !== null && m !== 'success' && m !== 'failure') return reply.code(400).send({ error: 'Ein Kreis ist leer, ✓ oder ✗.' });
    const r = await setzeKreis(v, index, m ? { mark: m as RollResult } : null);
    if ('error' in r) return reply.code(r.code).send({ error: r.error });
    return { outcome: r.tally.outcome, progress: r.tally.progress };
  });

  /**
   * **Eine Probe würfeln** (`total`, `nat` für die natürliche 20 oder 1):
   * setzt den ersten freien Kreis, mit Summe und SG daran. Wartet unter
   * `craftConfirm: 'gm'` auf die Leitung wie ein Klick.
   */
  app.post<{ Params: { id: string }; Body: { total?: unknown; nat?: unknown; roll?: unknown } | null }>('/api/crafting/:id/roll', async (request, reply) => {
    const v = await vorbereiten(request);
    if (!v.ok) return reply.code(v.code).send({ error: v.error });
    const amServer = request.body?.roll === true;
    if (!amServer && !Number.isFinite(Number(request.body?.total))) return reply.code(400).send({ error: 'Das Ergebnis der Probe fehlt.' });
    const { tally } = zaehlen(v.a, v.rules);
    if (tally.outcome !== 'open') return reply.code(409).send({ error: 'Der Auftrag ist entschieden — abschliessen.' });
    const frei = tally.circles.find((c) => !c.mark && c.open);
    if (!frei) return reply.code(409).send({ error: need0(tally) });
    const check = craftCheck(v.a.aufgeloest, { get: (id) => v.stand.map.get(id), campaign: v.kampagne, actor: v.a.actor });
    const dc = check.dc;

    /* **Am Server würfeln** (T-181): ein W20 plus der Bonus der Figur aus
       ihrem Statblock — Attribut, Übung mit dem Werkzeug, feste Buchzahl
       (`checkBonus`, dieselbe Rechnung wie die Probe am Bogen). Ohne
       Statblock keine Zahl: dann bleibt das Eintragen. */
    let gewuerfelt: DiceRoll | null = null;
    if (amServer) {
      const bonus = v.a.actor ? handwerksBonus(v.a.actor, v.stand.map, check.ability, check.tool) : null;
      if (bonus === null) return reply.code(422).send({ error: 'Die Figur hat keinen Statblock mit diesem Attribut — die Probe eintragen.' });
      gewuerfelt = rollDice(`1d20${d20Expr(bonus)}`, zufall);
      if (!gewuerfelt) return reply.code(500).send({ error: 'Würfeln ging nicht.' });
    }
    const total = gewuerfelt ? gewuerfelt.total : Number(request.body?.total);
    const natRoh = gewuerfelt ? (naturalD20(gewuerfelt)?.nat ?? NaN) : Number(request.body?.nat);
    const nat = natRoh === 1 || natRoh === 20 ? natRoh : undefined;
    const result = rollResult(total, dc, nat);
    const r = await setzeKreis(v, frei.index, { mark: result, total, ...(nat ? { nat } : {}), dc });
    if ('error' in r) return reply.code(r.code).send({ error: r.error });
    /* Die Probe steht auch im Log des Auftrags (T-172) — eingetragen
       (`entered`), wenn am Tisch gewürfelt, sonst mit ihren Würfeln. */
    const label = gewuerfelt
      ? `Crafting check (${check.ability.toUpperCase()}${check.tool ? `, ${check.tool}` : ''}) vs DC ${dc}`
      : `Crafting check${dc !== undefined ? ` vs DC ${dc}` : ''}`;
    const roll = await deps.wurf?.(v.order, {
      expr: gewuerfelt ? gewuerfelt.expr : String(total),
      total,
      rolls: gewuerfelt ? gewuerfelt.rolls : [{ flat: total }],
      modifier: gewuerfelt ? diceModifier(gewuerfelt) : 0,
      ...(nat ? { nat, crit: nat === 20 ? 'crit' : 'fumble' } : {}),
      label,
      by: { id: v.user.id, name: v.user.name },
      ...(v.a.actor ? { actor: { id: v.a.actor.id, name: entityName(v.a.actor) } } : {}),
      campaign: v.kampagne?.id ?? null,
      session: null,
      ...(gewuerfelt ? {} : { entered: true as const }),
    });
    return { pending: !v.leitung && v.rules.confirm === 'gm', result, ...(gewuerfelt && roll ? { roll } : {}) };
  });

  /** Warum kein Kreis frei ist. */
  function need0(t: ReturnType<typeof tallyChecks>): string {
    if (t.daysLeft > 0) return 'Erst die Tage arbeiten.';
    if (t.waiting > 0) return 'Eine Probe wartet noch auf die Leitung.';
    return 'Kein Kreis ist frei.';
  }

  /**
   * **Die Leitung nimmt die wartenden Kreise an** (`accept: true`) oder
   * verwirft sie (sie werden leer).
   */
  app.post<{ Params: { id: string }; Body: { accept?: unknown } | null }>('/api/crafting/:id/confirm', async (request, reply) => {
    const v = await vorbereiten(request);
    if (!v.ok) return reply.code(v.code).send({ error: v.error });
    if (!v.leitung) return reply.code(403).send({ error: 'Proben bestätigt die Leitung.' });
    if (!v.a.checks.some((c) => c?.pending)) return reply.code(409).send({ error: 'Keine Probe wartet.' });
    const annehmen = request.body?.accept !== false;
    const checks = v.a.checks.map((c): OrderCheck | null => {
      if (!c?.pending) return c;
      if (!annehmen) return null;
      const { pending: _weg, ...rest } = c;
      return rest;
    });
    /* Verworfene am Ende fallen weg; die leeren Kreise stehen ohnehin da. */
    while (checks.length && checks[checks.length - 1] === null) checks.pop();
    const f = await setzeAuftrag(v.order, { checks });
    if (f) return reply.code(422).send({ error: f });
    await repo.appendEvent('crafting.confirmed', v.order.id, { accept: annehmen, by: v.user.id });
    return { ok: true };
  });

  /**
   * **Abschliessen** (T-165): wenn die Kreise den Auftrag entschieden
   * haben — bei Erfolg kommt der Ertrag ins Inventar, beim Misserfolg
   * wird das Material nach der Regel abgerechnet. Erst hier ist es
   * endgültig; bis dahin nimmt ein Zurückklicken alles zurück.
   */
  app.post<{ Params: { id: string } }>('/api/crafting/:id/finish', async (request, reply) => {
    const v = await vorbereiten(request);
    if (!v.ok) return reply.code(v.code).send({ error: v.error });
    const { tally } = zaehlen(v.a, v.rules);
    if (tally.outcome === 'open' || !tally.settle) return reply.code(409).send({ error: 'Der Auftrag läuft noch.' });
    const f = (await abrechnen(v.order, v.stand.map, tally.settle, v.kampagne)) ?? (await setzeAuftrag(v.order, { outcome: tally.outcome }));
    return f ? reply.code(422).send({ error: f }) : { ok: true, outcome: tally.outcome };
  });

  /** **Einen Arbeitstag** (oder mehrere) eintragen — nur, wo das Rezept in Tagen zählt. */
  app.post<{ Params: { id: string }; Body: { days?: unknown } | null }>('/api/crafting/:id/work', async (request, reply) => {
    const v = await vorbereiten(request);
    if (!v.ok) return reply.code(v.code).send({ error: v.error });
    const { need, tally } = zaehlen(v.a, v.rules);
    if (need.unit !== 'days') return reply.code(409).send({ error: 'Dieses Rezept zählt Proben, nicht Tage.' });
    if (tally.daysLeft <= 0) return reply.code(409).send({ error: 'Die Tage sind gearbeitet — jetzt die Probe.' });
    /* Gezählt werden die Tage insgesamt: ein Verlust des Fortschritts verlangt einen neuen Anlauf (`tallyChecks`). */
    const tage = Math.min(tally.daysLeft, Math.max(1, Math.trunc(Number(request.body?.days) || 1)));
    const f = await setzeAuftrag(v.order, { progress: v.a.worked + tage });
    return f ? reply.code(422).send({ error: f }) : { ok: true };
  });

  /** **Abbrechen:** alles Reservierte kommt zurück. */
  app.post<{ Params: { id: string } }>('/api/crafting/:id/abort', async (request, reply) => {
    const v = await vorbereiten(request);
    if (!v.ok) return reply.code(v.code).send({ error: v.error });
    const f = (await abrechnen(v.order, v.stand.map, 'all', v.kampagne)) ?? (await setzeAuftrag(v.order, { outcome: 'aborted' }));
    return f ? reply.code(422).send({ error: f }) : { ok: true };
  });

  /**
   * **Die Leitung erklärt den Auftrag für misslungen** — für die Regel
   * `custom` und für alles, was am Tisch anders kam: `return` sagt, was
   * zurückkommt (`all`, `half`, `none`).
   */
  app.post<{ Params: { id: string }; Body: { return?: unknown } | null }>('/api/crafting/:id/fail', async (request, reply) => {
    const v = await vorbereiten(request);
    if (!v.ok) return reply.code(v.code).send({ error: v.error });
    if (!v.leitung) return reply.code(403).send({ error: 'Das entscheidet die Leitung.' });
    const r = String(request.body?.return ?? 'none');
    const how: Return = r === 'all' || r === 'half' ? r : 'none';
    const f = (await abrechnen(v.order, v.stand.map, how, v.kampagne)) ?? (await setzeAuftrag(v.order, { outcome: 'failed' }));
    return f ? reply.code(422).send({ error: f }) : { ok: true };
  });
}
