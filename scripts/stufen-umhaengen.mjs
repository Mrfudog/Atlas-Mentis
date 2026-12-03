#!/usr/bin/env node
/**
 * **Ausbaustufen generisch machen und Gebäude umhängen** (REQ-417, D117).
 *
 * Eine Strasse hatte je Laden eigene Stufen („<Ladenname>: Stufe 2“). Die
 * Leitung will sie je **Gebäudetyp** (Schmiede, Schreinerei …): eine Stufe
 * für jede Schmiede, mit Grundwerten für das Kostenmodell. Dieser Lauf
 * legt die generischen Stufen an und hängt die Gebäude um.
 *
 *   node scripts/stufen-umhaengen.mjs <plan.json>            # Probelauf, schreibt nichts
 *   node scripts/stufen-umhaengen.mjs <plan.json> --apply    # schreibt
 *   node scripts/stufen-umhaengen.mjs <plan.json> --apply --detach-old   # und löst die alten Stufen vom Beruf
 *   node scripts/stufen-umhaengen.mjs <plan.json> --revert   # hängt zurück (aus dem Zustand)
 *
 * Der Plan liegt **ausserhalb des Repositorys** (er nennt Läden einer
 * Kampagne), daneben der Zustand `<plan>.state.json`: welche Stufe
 * angelegt wurde und welche `hasStage`-Kanten ein Gebäude vorher trug.
 *
 * Plan:
 *   { "layer": "<Ebene>",
 *     "types": [ { "key": "smithy", "stages": [
 *        { "level": 1, "name": "…", "bonus": "…",
 *          "base": { "gold": 1450, "workers": 3, "days": 5, "jobs": 4, "wealth": 2 },
 *          "copyFrom": "<alte Stufe>" } ] } ],
 *     "buildings": [ { "id": "<Gebäude>", "type": "smithy", "yield": { "2": "…" } } ] }
 *
 * `copyFrom` übernimmt von der alten Stufe die Kanten `needs`, `requires`
 * und `partOf` sowie Stand und Sichtbarkeit. `yield` je Stufe ist, was nur
 * dieses Gebäude bringt (der Satz, der seine Leute nennt): er steht an der
 * Kante `hasStage`, nicht an der Stufe.
 *
 * **Nichts wird gelöscht:** die alten Stufen bleiben stehen, nur hängt
 * kein Gebäude mehr an ihnen. Hängen sie mit `partOf` an einem Beruf,
 * stünden sie neben den neuen in dessen Rezeptliste — `--detach-old`
 * nimmt ihnen diese Kante (und `--revert` gibt sie zurück). Wiederholbar: eine Stufe gleichen Namens in
 * der Ebene wird nicht doppelt angelegt. Ausgegeben werden Schlüssel, Ids
 * und Zahlen, kein Text aus dem Plan.
 *
 * Wie `scripts/regelwerk.mjs`: `ATLAS_URL`, `ATLAS_DEV_TOKEN` oder das
 * Network secret der Cloud-Sitzung. Nie gegen prod.
 */

import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

const BASE = (process.env.ATLAS_URL || 'https://dev.ttrpg.fuchsbau.io').replace(/\/+$/, '');
const TOKEN = process.env.ATLAS_DEV_TOKEN || '';
const REPO = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
const BASE_FIELDS = ['gold', 'workers', 'days', 'housing', 'jobs', 'food', 'morale', 'wealth'];
const COPIED = ['needs', 'requires', 'partOf'];

function stirb(text) {
  console.error(text);
  process.exit(1);
}

/** Aufruf lesen und prüfen: Plan ausserhalb des Repos, Ziel nur dev oder lokal. */
function eingabe() {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  const revert = args.includes('--revert');
  const detach = args.includes('--detach-old');
  const datei = args.find((a) => !a.startsWith('--'));
  if (!datei) stirb('Aufruf: node scripts/stufen-umhaengen.mjs <plan.json> [--apply | --revert]');
  if (apply && revert) stirb('Entweder --apply oder --revert, nicht beides.');
  if (!existsSync(datei)) stirb(`Den Plan gibt es nicht: ${datei}`);
  const pfad = realpathSync(datei);
  if (pfad === REPO || pfad.startsWith(REPO + sep)) stirb('Der Plan nennt Inhalt einer Kampagne und gehört ausserhalb des Repositorys. Lege ihn woanders ab.');
  const host = new URL(BASE).hostname;
  if (!(host.startsWith('dev.') || host === 'localhost' || host === '127.0.0.1')) stirb(`Dieser Lauf schreibt nur nach dev oder lokal, nicht nach ${host}. Setze ATLAS_URL auf dev.`);
  return { apply, revert, detach, pfad, zustandPfad: `${pfad}.state.json` };
}

/** Den Plan prüfen, bevor irgendetwas gefragt wird; gibt die Fehler als Sätze zurück. */
export function planFehler(plan) {
  const f = [];
  if (!plan || typeof plan !== 'object') return ['Der Plan ist kein Objekt.'];
  if (typeof plan.layer !== 'string' || !plan.layer) f.push('layer fehlt: die Ebene, in der die Stufen angelegt werden.');
  const typen = new Map();
  for (const t of plan.types ?? []) {
    if (!t.key) f.push('Ein Typ ohne key.');
    if (typen.has(t.key)) f.push(`Typ ${t.key} steht zweimal da.`);
    typen.set(t.key, t);
    const stufen = new Set();
    for (const s of t.stages ?? []) {
      if (!Number.isInteger(s.level) || s.level < 1 || s.level > 10) f.push(`Typ ${t.key}: Stufe ohne gültige Nummer (1–10).`);
      if (stufen.has(s.level)) f.push(`Typ ${t.key}: Stufe ${s.level} steht zweimal da.`);
      stufen.add(s.level);
      if (typeof s.name !== 'string' || !s.name.trim()) f.push(`Typ ${t.key}, Stufe ${s.level}: name fehlt.`);
      for (const [k, v] of Object.entries(s.base ?? {})) {
        if (!BASE_FIELDS.includes(k)) f.push(`Typ ${t.key}, Stufe ${s.level}: ${k} ist kein Grundwert (${BASE_FIELDS.join(', ')}).`);
        else if (typeof v !== 'number' || !Number.isFinite(v)) f.push(`Typ ${t.key}, Stufe ${s.level}: ${k} ist keine Zahl.`);
      }
    }
    if (!stufen.size) f.push(`Typ ${t.key} hat keine Stufen.`);
  }
  if (!typen.size) f.push('types ist leer.');
  const gesehen = new Set();
  for (const b of plan.buildings ?? []) {
    if (!b.id) f.push('Ein Gebäude ohne id.');
    if (gesehen.has(b.id)) f.push(`Gebäude ${b.id} steht zweimal da.`);
    gesehen.add(b.id);
    if (!typen.has(b.type)) f.push(`Gebäude ${b.id}: Typ ${b.type} steht nicht unter types.`);
  }
  return f;
}

/** Die `hasStage`-Kanten eines Gebäudes nach dem Umhängen; die übrigen Kanten bleiben, wie sie sind. */
export function umgehaengt(entity, typ, stufenIds, ertrag = {}) {
  const rest = (entity.relations ?? []).filter((r) => r.type !== 'hasStage');
  const neu = typ.stages
    .filter((s) => stufenIds[s.level])
    .sort((a, b) => a.level - b.level)
    .map((s) => ({
      id: `${entity.id}~hasStage~${stufenIds[s.level]}`,
      type: 'hasStage',
      to: stufenIds[s.level],
      props: { level: s.level, ...(ertrag[String(s.level)] ? { yield: ertrag[String(s.level)] } : {}) },
    }));
  return [...rest, ...neu];
}

async function api(p, body, method) {
  for (let versuch = 0; ; versuch += 1) {
    let res;
    try {
      res = await fetch(`${BASE}${p}`, {
        method: method ?? (body === undefined ? 'GET' : 'POST'),
        headers: { ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch (error) {
      if (versuch >= 4) throw error;
      await new Promise((r) => setTimeout(r, 1000 * (versuch + 1)));
      continue;
    }
    if ((res.status === 429 || res.status >= 502) && versuch < 4) {
      await new Promise((r) => setTimeout(r, 1000 * (versuch + 1)));
      continue;
    }
    const text = await res.text();
    if (!res.ok) throw new Error(`${method ?? (body === undefined ? 'GET' : 'POST')} ${p}: ${res.status} ${text.slice(0, 300)}`);
    return text ? JSON.parse(text) : null;
  }
}

function ohneRefs(e) {
  const kopie = { ...e };
  delete kopie.refs;
  return kopie;
}

async function lauf() {
  const { apply, revert, detach, pfad, zustandPfad } = eingabe();
  const plan = JSON.parse(readFileSync(pfad, 'utf8'));
  const fehler = planFehler(plan);
  if (fehler.length) stirb(`Der Plan stimmt nicht:\n- ${fehler.join('\n- ')}`);
  const zustand = existsSync(zustandPfad) ? JSON.parse(readFileSync(zustandPfad, 'utf8')) : { stages: {}, before: {}, detached: {} };
  zustand.detached ??= {};
  const merke = () => writeFileSync(zustandPfad, `${JSON.stringify(zustand, null, 2)}\n`);

  if (revert) {
    let n = 0;
    for (const [id, kanten] of Object.entries(zustand.before ?? {})) {
      const e = ohneRefs(await api(`/api/entities/${encodeURIComponent(id)}`));
      e.relations = [...(e.relations ?? []).filter((r) => r.type !== 'hasStage'), ...kanten];
      await api(`/api/entities/${encodeURIComponent(id)}`, e, 'PUT');
      n += 1;
      console.log(`zurück  ${id}: ${kanten.length} Stufen wie vorher`);
    }
    for (const [id, kanten] of Object.entries(zustand.detached ?? {})) {
      const e = ohneRefs(await api(`/api/entities/${encodeURIComponent(id)}`));
      const fehlen = kanten.filter((k) => !(e.relations ?? []).some((r) => r.type === k.type && r.to === k.to));
      if (fehlen.length) await api(`/api/entities/${encodeURIComponent(id)}`, { ...e, relations: [...(e.relations ?? []), ...fehlen] }, 'PUT');
      console.log(`zurück  ${id}: ${fehlen.length} Kanten zum Beruf wieder da`);
    }
    zustand.before = {};
    zustand.detached = {};
    merke();
    console.log(`${n} Gebäude zurückgehängt. Die generischen Stufen bleiben stehen.`);
    return;
  }

  /* Was es in der Ebene schon gibt: nach Namen, damit ein zweiter Lauf nichts doppelt anlegt. */
  const liste = await api(`/api/list?type=BuildingStage&limit=1000&allLayers=1`);
  const vorhanden = new Map();
  for (const r of liste.rows ?? []) vorhanden.set(r.name, r.id);

  let angelegt = 0;
  let geaendert = 0;
  const ids = {};
  for (const t of plan.types) {
    ids[t.key] = {};
    for (const s of t.stages) {
      const schluessel = `${t.key}:${s.level}`;
      const da = zustand.stages[schluessel] ?? vorhanden.get(s.name);
      const karte = { ...(s.bonus ? { bonus: s.bonus } : {}), ...(s.requirements ? { requirements: s.requirements } : {}), ...(s.base ?? {}) };
      const alt = s.copyFrom ? await api(`/api/entities/${encodeURIComponent(s.copyFrom)}`) : null;
      const kanten = (alt?.relations ?? []).filter((r) => COPIED.includes(r.type)).map((r) => ({ type: r.type, to: r.to, props: r.props ?? {} }));
      if (da) {
        ids[t.key][s.level] = da;
        const e = ohneRefs(await api(`/api/entities/${encodeURIComponent(da)}`));
        const neu = { ...(e.components?.BuildingStage ?? {}), ...karte };
        const gleich = JSON.stringify(neu) === JSON.stringify(e.components?.BuildingStage ?? {});
        console.log(`${gleich ? 'gleich ' : 'ändern '} ${schluessel} → ${da}`);
        if (!gleich) {
          geaendert += 1;
          if (apply) await api(`/api/entities/${encodeURIComponent(da)}`, { ...e, components: { ...e.components, BuildingStage: neu } }, 'PUT');
        }
        continue;
      }
      angelegt += 1;
      console.log(`anlegen ${schluessel}: ${Object.keys(karte).length} Felder, ${kanten.length} Kanten${s.copyFrom ? ` von ${s.copyFrom}` : ''}`);
      if (!apply) continue;
      const fields = Object.fromEntries(Object.entries(karte).map(([k, v]) => [`BuildingStage.${k}`, v]));
      const stand = alt?.components?.Status?.status;
      const sicht = alt?.components?.Visibility?.audience;
      if (stand) fields['Status.status'] = stand;
      if (sicht) fields['Visibility.audience'] = sicht;
      const e = await api('/api/entities', { type: 'BuildingStage', name: s.name, fields, relations: [{ type: 'inLayer', to: plan.layer, props: {} }, ...kanten] });
      ids[t.key][s.level] = e.id;
      zustand.stages[schluessel] = e.id;
      merke();
    }
  }

  let gehaengt = 0;
  for (const b of plan.buildings ?? []) {
    const typ = plan.types.find((t) => t.key === b.type);
    const e = ohneRefs(await api(`/api/entities/${encodeURIComponent(b.id)}`));
    const vorher = (e.relations ?? []).filter((r) => r.type === 'hasStage');
    const fehlt = typ.stages.filter((s) => !ids[typ.key][s.level]).length;
    console.log(`umhängen ${b.id} (${b.type}): ${vorher.length} Stufen → ${typ.stages.length}${fehlt ? ` (${fehlt} noch nicht angelegt)` : ''}`);
    gehaengt += 1;
    if (!apply) continue;
    if (fehlt) stirb(`Gebäude ${b.id}: ${fehlt} Stufen fehlen noch. Nichts umgehängt; lass den Lauf noch einmal laufen.`);
    /* Was das Gebäude vorher trug, einmal merken — ein zweiter Lauf überschreibt es nicht. */
    if (!zustand.before[b.id]) {
      zustand.before[b.id] = vorher;
      merke();
    }
    await api(`/api/entities/${encodeURIComponent(b.id)}`, { ...e, relations: umgehaengt(e, typ, ids[typ.key], b.yield ?? {}) }, 'PUT');
  }

  /* Die alten Stufen vom Beruf lösen, damit die Rezeptliste jede Stufe einmal zeigt. */
  let geloest = 0;
  if (detach) {
    for (const t of plan.types) {
      for (const s of t.stages) {
        if (!s.copyFrom) continue;
        const e = ohneRefs(await api(`/api/entities/${encodeURIComponent(s.copyFrom)}`));
        const weg = (e.relations ?? []).filter((r) => r.type === 'partOf');
        if (!weg.length) continue;
        geloest += 1;
        console.log(`lösen   ${s.copyFrom}: ${weg.length} Kanten zum Beruf`);
        if (!apply) continue;
        if (!zustand.detached[s.copyFrom]) {
          zustand.detached[s.copyFrom] = weg;
          merke();
        }
        await api(`/api/entities/${encodeURIComponent(s.copyFrom)}`, { ...e, relations: (e.relations ?? []).filter((r) => r.type !== 'partOf') }, 'PUT');
      }
    }
    console.log(`${geloest} alte Stufen vom Beruf ${apply ? 'gelöst' : 'zu lösen'}.`);
  }

  console.log(`${apply ? 'Geschrieben' : 'Probelauf, nichts geschrieben'}: ${angelegt} Stufen anlegen, ${geaendert} ändern, ${gehaengt} Gebäude umhängen. Die alten Stufen bleiben stehen.`);
  if (!apply) console.log('Schreiben mit --apply; zurück mit --revert.');
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  /* Hinter dem Proxy der Sitzung: derselbe Aufruf noch einmal, mit dem Proxy aus der Umgebung. */
  if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
    const r = spawnSync(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: { ...process.env, NODE_USE_ENV_PROXY: '1', NODE_NO_WARNINGS: '1' } });
    process.exit(r.status ?? 1);
  }
  lauf().catch((e) => stirb(e instanceof Error ? e.message : String(e)));
}
