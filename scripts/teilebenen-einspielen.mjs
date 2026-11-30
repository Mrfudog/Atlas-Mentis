#!/usr/bin/env node
/**
 * **Aufbau und Boards einer Kampagne in ihre Teilebenen** (D106).
 *
 * Migration 176 legt je Kampagne die Teilebenen `ly_<kampagne>_structure`
 * und `ly_<kampagne>_boards` an, hängt aber nichts um — welche Artikel
 * dorthin gehören, entscheidet die Leitung. Dieses Skript tut es für eine
 * Kampagne über die API: was in der **Ebene der Kampagne** liegt (und nur
 * dort) und eine Art ist, die die Teilebene nimmt (`Layer.takes`), geht
 * über `POST /api/entities/move-layer` hinüber — mit dem, was dazugehört
 * (Teile, wie in der Oberfläche vorgewählt), als **eine Massenänderung je
 * Bündel**, also zurück über Workbench › Bulk › Undo.
 *
 * Vorher wird gesichert: jeder betroffene Artikel ganz, als JSON in eine
 * Datei **ausserhalb des Repos** (`--backup <verzeichnis>`). Ohne `--apply`
 * nur Probelauf. Nie gegen prod: das Skript bricht ab, wenn die Adresse
 * nicht nach dev aussieht (ausser mit `--not-dev`, das niemand braucht).
 *
 *   ATLAS_URL=https://dev.… ATLAS_DEV_TOKEN=… \
 *   node scripts/teilebenen-einspielen.mjs --campaign <id> --backup ~/sicherung [--apply]
 *
 * In den Sitzungen setzt der Proxy das Token für dev selbst ein; Nodes
 * fetch geht nur mit `NODE_USE_ENV_PROXY=1` über ihn.
 */
/* global URL, URLSearchParams */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const wert = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const BASE = (wert('--base') ?? process.env.ATLAS_URL ?? 'https://dev.ttrpg.fuchsbau.io').replace(/\/$/, '');
const TOKEN = process.env.ATLAS_DEV_TOKEN || '';
const KAMPAGNE = wert('--campaign');
const SICHERUNG = wert('--backup');
const ECHT = args.includes('--apply');
const BUENDEL = 100;

if (!KAMPAGNE || !SICHERUNG) {
  console.error('Aufruf: node scripts/teilebenen-einspielen.mjs --campaign <id> --backup <verzeichnis ausserhalb des Repos> [--apply]');
  process.exit(2);
}
if (!/\bdev\b|localhost|127\.0\.0\.1/.test(BASE) && !args.includes('--not-dev')) {
  console.error(`${BASE} sieht nicht nach dev aus — abgebrochen (prod nie).`);
  process.exit(2);
}
if (resolve(SICHERUNG).startsWith(resolve(new URL('..', import.meta.url).pathname))) {
  console.error('Die Sicherung gehört nicht ins Repository (Kampagneninhalt). Wähle ein Verzeichnis ausserhalb.');
  process.exit(2);
}

async function api(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : null;
}

/** Alle Zeilen einer Liste, Blatt für Blatt (höchstens 200 je Blatt). */
async function liste(params) {
  const raus = [];
  for (let offset = 0; ; offset += 200) {
    const q = new URLSearchParams({ ...params, limit: '200', offset: String(offset) });
    const r = await api('GET', `/api/list?${q}`);
    raus.push(...r.rows);
    if (raus.length >= r.total || !r.rows.length) return raus;
  }
}

const kampagnenEbene = `ly_${KAMPAGNE}`;
const kampagne = await api('GET', `/api/entities/${KAMPAGNE}`);
const ebeneName = (await api('GET', `/api/entities/${kampagnenEbene}`)).name;
console.log(`Kampagne: ${kampagne.name} (${KAMPAGNE}) auf ${BASE}${ECHT ? '' : ' — Probelauf'}`);

const plan = [];
for (const part of ['structure', 'boards']) {
  const id = `ly_${KAMPAGNE}_${part}`;
  let teil;
  try {
    teil = await api('GET', `/api/entities/${id}`);
  } catch {
    console.error(`Die Teilebene ${id} fehlt — ist Migration 176 auf ${BASE} schon gelaufen?`);
    process.exit(1);
  }
  const takes = teil.components?.Layer?.takes ?? [];
  if (!takes.length) {
    console.log(`${teil.name}: nimmt keine Art (Layer.takes leer) — nichts zu tun.`);
    continue;
  }
  const zeilen = await liste({ of: takes.join(','), layer: kampagnenEbene });
  /* Nur, was allein in der Kampagnenebene liegt: ein Artikel, der auch in
     einer anderen Ebene steht, bleibt — das entscheidet die Leitung selbst. */
  /* Die Kampagne selbst ist eine Story, liegt aber in ihrer eigenen Ebene (E-183). */
  const allein = zeilen.filter((z) => z.layers.length === 1 && z.layers[0] === ebeneName && z.type !== 'Campaign' && z.id !== KAMPAGNE);
  const andere = zeilen.filter((z) => z.type !== 'Campaign' && z.id !== KAMPAGNE).length - allein.length;
  console.log(`${teil.name} nimmt ${takes.join(', ')}: ${allein.length} Artikel${andere ? ` (${andere} in mehreren Ebenen bleiben)` : ''}`);
  for (const z of allein) console.log(`  ${z.type.padEnd(10)} ${z.name}`);
  plan.push({ teil, ids: allein.map((z) => z.id) });
}

const ids = plan.flatMap((p) => p.ids);
if (!ids.length) {
  console.log('Nichts umzuhängen.');
  process.exit(0);
}

/* Sichern: jeder betroffene Artikel ganz, wie ihn die API liefert. */
mkdirSync(SICHERUNG, { recursive: true });
const datei = join(SICHERUNG, `teilebenen-${KAMPAGNE}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
const gesichert = [];
for (const id of ids) gesichert.push(await api('GET', `/api/entities/${id}`));
writeFileSync(datei, JSON.stringify({ base: BASE, campaign: KAMPAGNE, at: new Date().toISOString(), entities: gesichert }, null, 2));
console.log(`Gesichert: ${gesichert.length} Artikel in ${datei}`);

/* Was selbst umgehängt wird, geht nicht als Teil eines anderen mit — ein
   Board an einer Szene gehört in die Boards, nicht erst in den Aufbau. */
const selbst = new Set(ids);
for (const { teil, ids: liste_ } of plan) {
  for (let i = 0; i < liste_.length; i += BUENDEL) {
    const stueck = liste_.slice(i, i + BUENDEL);
    const probe = await api('POST', '/api/entities/move-layer', { ids: stueck, layer: teil.id, dryRun: true });
    const include = (probe.moving ?? []).filter((id) => !selbst.has(id));
    /* Was mitgeht (Teile, Statblock, Inventar), mit Namen — zum Nachsehen. */
    for (const f of probe.followers ?? []) if (include.includes(f.id)) console.log(`  mit: ${f.type ?? ''} ${f.name ?? f.id}`);
    const r = ECHT ? await api('POST', '/api/entities/move-layer', { ids: stueck, layer: teil.id, include }) : probe;
    console.log(
      `${ECHT ? 'Verschoben' : 'Würde verschieben'}: ${stueck.length} nach ${teil.name}${include.length ? ` (+${include.length} Teile)` : ''}${ECHT && r.id ? ` — Massenänderung ${r.id}` : ''}`,
    );
  }
}
if (!ECHT) console.log('Probelauf. Mit --apply wird geschrieben (rückgängig über Workbench › Bulk).');
