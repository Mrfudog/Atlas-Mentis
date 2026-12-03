#!/usr/bin/env node
/**
 * Ebenen von dev nach prod übernehmen, Ebene für Ebene (T-477), über die
 * Übernahme der Werkbank (T-130, `POST /api/transfer/preview|run`).
 *
 *   node scripts/uebernahme-ebenen.mjs                      # Probelauf: zählt, schreibt nichts
 *   node scripts/uebernahme-ebenen.mjs --run                # übernimmt, Ebene für Ebene
 *   node scripts/uebernahme-ebenen.mjs --layers e5_book_wdh,e5_book_phb [--run]
 *   node scripts/uebernahme-ebenen.mjs --out bericht.json   # Zählung als Datei
 *   node scripts/uebernahme-ebenen.mjs --konflikte dev [--run]  # E-219 a: Konflikte nehmen dev
 *   node scripts/uebernahme-ebenen.mjs --ohne e_1,e_2 [--run]   # diese Artikel nie schicken (privat, Test)
 *   node scripts/uebernahme-ebenen.mjs --konflikte dev --dev-gilt   # dev gilt in jeder Ebene der Auswahl
 *
 * Gesprochen wird nur mit **dev** (`ATLAS_URL`, Vorgabe
 * https://dev.ttrpg.fuchsbau.io). dev fragt prod selbst, über die
 * Server-Einstellung `ATLAS_PEER_URL`/`ATLAS_PEER_TOKEN`; prod nimmt nur an,
 * solange dort `ATLAS_TRANSFER_ACCEPT=1` steht (docs/Betrieb.md ›
 * Übernahme dev ↔ prod). Auslösen darf nur die **Verwaltung** von dev: das
 * Token (`ATLAS_DEV_TOKEN` oder Network secret) muss einem Konto mit
 * `is_admin` gehören.
 *
 * Was es tut:
 *  1. Gerüst: die gewählten Ebenen samt ihren Gruppen und Herausgebern
 *     (`partOf`, eine Stufe), damit jede Ebene auf prod an ihrer Stelle hängt.
 *  2. Je Ebene: Vorschau mit Abhängigkeiten (Statblock, Kreatur, Bilder,
 *     Kantenziele einen Schritt). Gezählt werden neu, geändert,
 *     unverändert, Konflikt und „nur auf prod geändert".
 *  3. **Verlustliste:** alles, was auf prod einen anderen Stand
 *     überschreiben würde (geändert, Konflikt, nur auf prod geändert).
 *     Ist sie für eine Ebene nicht leer, wird diese Ebene **nicht**
 *     übernommen. Dann entscheidet die Leitung in der Werkbank, Artikel
 *     für Artikel. Mit `--run` wird also nur angelegt, was es auf prod noch
 *     nicht gibt, und was gleich steht, bleibt, wie es ist.
 *  4. **`--konflikte dev`** (E-219 a, 2.12.2026): für Artikel, die ganz in
 *     5e.tools-Ebenen liegen, nimmt jeder Konflikt den Stand von dev;
 *     Felder, die nur prod hat oder nur prod geändert hat, bleiben
 *     (`scripts/uebernahme-wahl.mjs`). Was überschrieben wird, steht als
 *     `overwritten` im Bericht; die alten Fassungen sichert prod vor dem
 *     Schreiben. Ein Konflikt ausserhalb von 5e.tools hält die Ebene an.
 *
 * Nicht dabei: Kampagnenebenen, Spielerebenen, Konten, Rollen (REQ-199).
 * Die Vorgabeliste unten enthält nur Ebenen aus 5e.tools.
 * Zurück: Werkbank › Transfer › Lauf › Undo, oder die Sicherung, die prod
 * vor jedem Lauf schreibt (`backups/uebernahme/…-vor-uebernahme-von-dev.json`).
 */

/* global AbortSignal */
import { writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { wahl } from './uebernahme-wahl.mjs';

/* Wie scripts/atlas.mjs: hinter einem Proxy braucht Nodes fetch NODE_USE_ENV_PROXY. */
if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
  const r = spawnSync(process.execPath, process.argv.slice(1), {
    stdio: 'inherit',
    env: { ...process.env, NODE_USE_ENV_PROXY: '1', NODE_NO_WARNINGS: '1' },
  });
  process.exit(r.status ?? 1);
}

const BASE = (process.env.ATLAS_URL || 'https://dev.ttrpg.fuchsbau.io').replace(/\/+$/, '');
const TOKEN = process.env.ATLAS_DEV_TOKEN || '';
const args = process.argv.slice(2);
const option = (n) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : undefined;
};
const RUN = args.includes('--run');
const KONFLIKTE = option('--konflikte') ?? null;
/* --batch N: der Lauf geht in Teilen zu höchstens N Artikeln, nach jedem Teil neu gezählt.
   Ein ganzes Buch samt Bildern in einer Anfrage brachte dev am 3.12. zum Absturz (502). */
const BATCH = Number(option('--batch') ?? 0) || 0;
const OHNE = new Set((option('--ohne') ?? '').split(',').map((x) => x.trim()).filter(Boolean));
if (KONFLIKTE !== null && KONFLIKTE !== 'dev') {
  console.error('--konflikte kennt nur „dev“ (E-219 a).');
  process.exit(1);
}

/** T-477: Dragon Heist und die 2014er Quellen, die auf dev liegen. */
const VORGABE = [
  'e5_book_wdh', 'e5_book_phb', 'e5_book_mm', 'e5_book_dmg', 'e5_book_xge', 'e5_book_tce',
  'e5_book_vgm', 'e5_book_mtf', 'e5_book_mpmm', 'e5_book_ftd', 'e5_book_scag', 'e5_book_erlw',
  'e5_book_gos', 'e5_book_wdmm', 'e5_book_aag', 'e5_book_bmt', 'e5_book_scc', 'e5_book_screen',
  'e5_book_screendungeonkit',
];
const EBENEN = (option('--layers') ?? VORGABE.join(',')).split(',').map((s) => s.trim()).filter(Boolean);

/** dev fiel am 3.12. unter grossen Läufen kurz aus (502) und stand nach 20–60 s wieder: warten statt aufgeben. */
async function wiederDa() {
  for (let i = 0; i < 36; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const h = await fetch(`${BASE}/api/health`).then((r) => r.status).catch(() => 0);
    if (h === 200) return true;
  }
  return false;
}

async function api(pfad, body, versuch = 0) {
  const r = await api1(pfad, body);
  if ([502, 503, 504, 599].includes(r.status) && versuch < 3 && (await wiederDa())) {
    console.log(`    (${pfad}: ${r.status}, dev wieder da — noch einmal)`);
    return api(pfad, body, versuch + 1);
  }
  return r;
}

async function api1(pfad, body) {
  return api2(pfad, body).catch((e) => ({ status: 599, json: { error: `keine Antwort (${e?.name ?? e})` } }));
}

async function api2(pfad, body) {
  const res = await fetch(`${BASE}${pfad}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    /* Ein Lauf von 200 Artikeln braucht unter einer Minute; was 5 Minuten hängt, hängt (3.12.: 20 Minuten Stillstand). */
    signal: AbortSignal.timeout(5 * 60 * 1000),
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { error: text.slice(0, 300) };
  }
  return { status: res.status, json };
}

function stirb(text) {
  console.error(text);
  process.exit(1);
}

/** Namen der 5e.tools-Ebenen: nur dort gilt `--konflikte dev` (E-219 a). */
const E5_NAMEN = new Set();
/* --dev-gilt: dev gilt für jeden Artikel der Auswahl, nicht nur in 5e.tools (Basil, 3.12.: „Dev counts for now“).
   Was nur prod geändert hat (`target-ahead`), bleibt trotzdem stehen. */
const DEV_GILT = args.includes('--dev-gilt');
const erlaubt = (i) => DEV_GILT || ((i.layers ?? []).length > 0
  ? i.layers.every((n) => E5_NAMEN.has(n))
  /* Ebenen, Gruppen und Herausgeber selbst liegen in keiner Ebene. */
  : String(i.id).startsWith('e5_'));

/** Vorschau und, mit --run und leerer Verlustliste, der Lauf. */
async function uebernimm(name, auftrag) {
  const v = await api('/api/transfer/preview', auftrag);
  if (v.status !== 200) return { name, error: `${v.status}: ${v.json?.error ?? '?'}` };
  const items = v.json.items ?? [];
  const nachArt = {};
  for (const i of items) {
    const z = (nachArt[i.type] ??= { new: 0, changed: 0, unchanged: 0, conflict: 0, 'target-ahead': 0 });
    z[i.status] = (z[i.status] ?? 0) + 1;
  }
  const w = wahl(items, { konflikte: KONFLIKTE, erlaubt, ohne: OHNE });
  const ergebnis = { name, counts: v.json.counts, byType: nachArt, loss: w.verlust, overwritten: w.ueberschrieben, left: w.ausgelassen, written: 0 };
  if (!RUN) return ergebnis;
  if (w.verlust.length) return { ...ergebnis, skipped: 'Verlustliste nicht leer — in der Werkbank entscheiden' };
  if (!w.apply.length) return ergebnis;
  if (!BATCH) {
    const lauf = await api('/api/transfer/run', {
      ...auftrag,
      apply: w.apply,
      ...(Object.keys(w.choices).length ? { choices: w.choices } : {}),
      expect: w.expect,
    });
    if (lauf.status !== 200) return { ...ergebnis, error: `Lauf ${lauf.status}: ${lauf.json?.error ?? '?'}`, rejected: lauf.json?.rejected ?? [] };
    return { ...ergebnis, written: w.apply.length, run: lauf.json?.id ?? lauf.json?.run ?? null };
  }
  /* In Teilen: was andere braucht, zuerst (Bilder, dann Bausteine wie Aktionen, dann Statblöcke, dann der Rest),
     und vor jedem Teil eine frische Vorschau — ein Lauf zieht auf dev Nummern nach, und ein alter Stand wäre `stale`. */
  const rang = (t) => (t === 'Layer' ? 0 : ['Chapter', 'Arc', 'Book', 'Adventure'].includes(t) ? 1 : t === 'Asset' ? 2 : ['Statblock', 'Creature', 'PlayerCharacter'].includes(t) ? 4 : 3);
  /* Was prod ablehnt, weil sein Ziel noch fehlt, kommt nach hinten; ein Teil nur aus Zurückgestelltem, der wieder scheitert, hält an. */
  const zurueck = new Set();
  const laeufe = [];
  let geschrieben = 0;
  let staleInFolge = 0;
  for (let runde = 0; runde < 500; runde++) {
    const v2 = runde === 0 && !staleInFolge ? v : await api('/api/transfer/preview', auftrag);
    if (v2.status !== 200) return { ...ergebnis, written: geschrieben, runs: laeufe, error: `Vorschau ${v2.status}: ${v2.json?.error ?? '?'}` };
    const it = v2.json.items ?? [];
    const w2 = wahl(it, { konflikte: KONFLIKTE, erlaubt, ohne: OHNE });
    if (w2.verlust.length) return { ...ergebnis, written: geschrieben, runs: laeufe, skipped: 'Verlustliste nicht leer (zwischen den Teilen) — angehalten' };
    if (!w2.apply.length) break;
    const typ = new Map(it.map((i) => [i.id, i.type]));
    const vorn = w2.apply.filter((id) => !zurueck.has(id));
    const nurZurueck = vorn.length === 0;
    const teil = (nurZurueck ? [...w2.apply] : vorn).sort((a, b) => rang(typ.get(a)) - rang(typ.get(b))).slice(0, BATCH);
    const lauf = await api('/api/transfer/run', {
      ...auftrag,
      apply: teil,
      ...(Object.keys(w2.choices).length ? { choices: Object.fromEntries(teil.filter((id) => w2.choices[id]).map((id) => [id, w2.choices[id]])) } : {}),
      expect: Object.fromEntries(teil.map((id) => [id, w2.expect[id]])),
    });
    /* 409: dev hat seit der Vorschau nachgezogen (Nummern) — neue Vorschau, höchstens dreimal hintereinander. */
    if (lauf.status === 409 && staleInFolge++ < 3) continue;
    if (lauf.status === 422 && (lauf.json?.rejected ?? []).length && !nurZurueck) {
      for (const a of lauf.json.rejected) zurueck.add(a.id);
      continue;
    }
    if (lauf.status === 422 && nurZurueck && (lauf.json?.rejected ?? []).length < teil.length) {
      /* Auch unter den Zurückgestellten geht, was jetzt sein Ziel hat. */
      zurueck.clear();
      for (const a of lauf.json.rejected) zurueck.add(a.id);
      continue;
    }
    if (lauf.status !== 200) return { ...ergebnis, written: geschrieben, runs: laeufe, error: `Lauf (Teil ${runde + 1}) ${lauf.status}: ${lauf.json?.error ?? '?'}`, rejected: lauf.json?.rejected ?? [] };
    staleInFolge = 0;
    geschrieben += teil.length;
    laeufe.push(lauf.json?.id ?? lauf.json?.run ?? null);
    console.log(`    ${name}: Teil ${runde + 1}, ${teil.length} Artikel, Lauf ${laeufe.at(-1)}`);
  }
  return { ...ergebnis, written: geschrieben, runs: laeufe, run: laeufe.join(',') };
}

const stand = await api('/api/transfer');
if (stand.status !== 200) stirb(`/api/transfer: ${stand.status} ${stand.json?.error ?? ''} — das Token muss der Verwaltung von dev gehören.`);
if (!stand.json?.peer) stirb('Auf dev ist keine Gegenstelle eingerichtet (ATLAS_PEER_URL, ATLAS_PEER_TOKEN in /srv/atlas/dev/.env).');
console.log(`${RUN ? 'Lauf' : 'Probelauf'}: ${BASE} → ${stand.json.peer.name}, ${EBENEN.length} Ebenen\n`);

/* 1. Gerüst: Ebenen, Gruppen, Herausgeber. */
const geruest = new Set(EBENEN);
for (const id of EBENEN) {
  const e = await api(`/api/entities/${encodeURIComponent(id)}`);
  if (e.status !== 200) {
    console.log(`  ${id}: auf dev nicht gefunden (${e.status}) — übersprungen`);
    geruest.delete(id);
    continue;
  }
  if (id.startsWith('e5_')) E5_NAMEN.add(e.json.name);
  for (const r of e.json.relations ?? []) if (r.type === 'partOf') geruest.add(r.to);
}
if (KONFLIKTE === 'dev') {
  /* Abhängigkeiten liegen auch in 5e.tools-Ebenen ausserhalb der Liste. */
  const k = await api('/api/campaigns');
  const c = k.json?.current?.id;
  const l = c ? await api(`/api/campaigns/${encodeURIComponent(c)}/layers`) : null;
  for (const x of l?.json?.layers ?? []) if (String(x.id).startsWith('e5_')) E5_NAMEN.add(x.name);
  console.log(`--konflikte dev: gilt in ${E5_NAMEN.size} 5e.tools-Ebenen\n`);
}
const ergebnisse = [await uebernimm('Gerüst (Ebenen, Gruppen, Herausgeber)', { direction: 'push', select: { ids: [...geruest] } })];

/* 2. Je Ebene mit Abhängigkeiten. */
for (const id of EBENEN.filter((x) => geruest.has(x))) {
  ergebnisse.push(await uebernimm(id, { direction: 'push', select: { layer: id }, dependencies: true }));
}

for (const r of ergebnisse) {
  if (r.error) {
    console.log(`✗ ${r.name}: ${r.error}`);
    /* Was prod ablehnt, mit Grund — sonst ist „14 Artikel bestehen die Prüfung nicht" nicht zu beheben. */
    for (const a of (r.rejected ?? []).slice(0, 10)) console.log(`    abgelehnt: ${a.id} ${a.name} (${a.type}): ${(a.issues ?? []).join('; ')}`);
    if ((r.rejected ?? []).length > 10) console.log(`    … und ${r.rejected.length - 10} weitere`);
    continue;
  }
  const c = r.counts ?? {};
  console.log(`${r.skipped ? '!' : '✓'} ${r.name}: neu ${c.new} · geändert ${c.changed} · unverändert ${c.unchanged} · Konflikt ${c.conflict} · nur prod ${c.targetAhead}${RUN ? ` · geschrieben ${r.written}` : ''}${r.skipped ? ` — ${r.skipped}` : ''}`);
  if (r.overwritten?.length) console.log(`    E-219 a: ${r.overwritten.length} Artikel nehmen in Konfliktfeldern dev`);
  for (const l of r.left ?? []) console.log(`    ausgelassen (--ohne): ${l.number || l.id} ${l.name} (${l.type})`);
  for (const l of r.loss.slice(0, 10)) console.log(`    Verlust? ${l.status} ${l.number || l.id} ${l.name} (${l.type}) ${l.fields.join(', ')}`);
  if (r.loss.length > 10) console.log(`    … und ${r.loss.length - 10} weitere`);
}
const verlustGesamt = ergebnisse.reduce((s, r) => s + (r.loss?.length ?? 0), 0);
console.log(`\nVerlustliste gesamt: ${verlustGesamt}${verlustGesamt ? ' — diese Artikel wurden nicht geschrieben' : ' (leer)'}`);
const out = option('--out');
if (out) await writeFile(out, JSON.stringify({ at: new Date().toISOString(), base: BASE, run: RUN, results: ergebnisse }, null, 2));
if (ergebnisse.some((r) => r.error)) process.exit(1);
