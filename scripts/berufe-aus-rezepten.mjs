#!/usr/bin/env node
/**
 * **Berufe aus den Rezepten anlegen** (Handwerk 2, Leitung 30.11.): ein
 * Regelwerk bringt Rezepte, die ihren Beruf beim Namen nennen
 * (`Recipe.trade`), aber keine `Trade`-Artikel — dann bleibt die
 * Berufsübersicht leer, und kein Werkzeug verbindet die Rezepte. Der Lauf
 * legt je fehlendem Beruf einen Artikel an: Name wie in den Rezepten,
 * Werkzeuge aus den Rezepten (`Recipe.tool`), Quelle wie die Rezepte, in
 * der Ebene der Rezepte, Stand `ready`. Danach gehören die Rezepte ihren
 * Berufen von selbst (`tradesOfRecipe`, gerechnet beim Lesen).
 *
 *   node scripts/berufe-aus-rezepten.mjs            # Probelauf: sagt, was er anlegen würde
 *   node scripts/berufe-aus-rezepten.mjs --write    # legt an
 *
 * Gelesen wird über `GET /api/crafting/overview` — was die laufende
 * Kampagne des Kontos im Stapel hat. Es kommt **kein Text aus dem Buch**
 * herein, nur Namen und Werkzeuge, die schon in den Rezepten stehen; eine
 * Beschreibung des Berufs bringt, wer das Paket hat (`scripts/regelwerk.mjs`).
 * Ausgegeben werden Namen und Zahlen. Nur dev, wie `scripts/regelwerk.mjs`:
 * `ATLAS_URL`, `ATLAS_DEV_TOKEN` oder das Network secret der Sitzung.
 */
import { spawnSync } from 'node:child_process';
import { URL } from 'node:url';

if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
  const r = spawnSync(process.execPath, process.argv.slice(1), {
    stdio: 'inherit',
    env: { ...process.env, NODE_USE_ENV_PROXY: '1', NODE_NO_WARNINGS: '1' },
  });
  process.exit(r.status ?? 1);
}

const BASE = (process.env.ATLAS_URL || 'https://dev.ttrpg.fuchsbau.io').replace(/\/+$/, '');
const TOKEN = process.env.ATLAS_DEV_TOKEN || '';
const schreiben = process.argv.includes('--write');

function stirb(text, code = 1) {
  console.error(text);
  process.exit(code);
}
if (/prod/i.test(new URL(BASE).hostname) && !/dev/i.test(new URL(BASE).hostname)) stirb(`Nur dev: ${BASE}`);

async function api(p, body) {
  const res = await fetch(`${BASE}${p}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { error: text.slice(0, 200) };
  }
  if (res.status < 200 || res.status >= 300) stirb(`${p}: HTTP ${res.status} ${json?.error ?? ''} ${JSON.stringify(json?.issues ?? '').slice(0, 400)}`);
  return json;
}

const sicht = await api('/api/crafting/overview');
const da = new Set(sicht.trades.map((t) => t.name.toLowerCase()));
/** Je fehlendem Beruf: Werkzeuge, Quellen, ein Rezept (für die Ebene). */
const fehlt = new Map();
for (const r of sicht.recipes) {
  const name = (r.trade ?? '').trim();
  if (!name || da.has(name.toLowerCase())) continue;
  const x = fehlt.get(name.toLowerCase()) ?? { name, tools: new Set(), sources: new Set(), recipes: 0, beispiel: r.id };
  /* Ohne Beruf als Artikel sind `tools` genau das eigene Werkzeug des Rezepts. */
  for (const w of r.tools ?? []) if (w) x.tools.add(w);
  if (r.source) x.sources.add(r.source);
  x.recipes += 1;
  fehlt.set(name.toLowerCase(), x);
}
console.log(`Kampagne: ${sicht.campaign?.name ?? '—'} · Rezepte ${sicht.recipes.length} · Berufe als Artikel ${sicht.trades.length} · fehlend ${fehlt.size}`);
for (const x of [...fehlt.values()].sort((a, b) => a.name.localeCompare(b.name))) {
  console.log(`  ${x.name}: ${x.recipes} Rezepte · Werkzeuge ${[...x.tools].join(', ') || '—'} · Quelle ${[...x.sources].join(', ') || '—'}`);
}
if (!schreiben) {
  console.log('Probelauf: nichts geschrieben. Mit --write anlegen.');
  process.exit(0);
}

let angelegt = 0;
for (const x of fehlt.values()) {
  const rezept = await api(`/api/entities/${encodeURIComponent(x.beispiel)}`);
  const ebene = (rezept.relations ?? []).find((k) => k.type === 'inLayer')?.to;
  const quelle = x.sources.size === 1 ? [...x.sources][0] : '';
  const r = await api('/api/entities', {
    type: 'Trade',
    name: x.name,
    fields: {
      'Status.status': 'ready',
      ...(x.tools.size ? { 'Trade.tools': [...x.tools].sort() } : {}),
      ...(quelle ? { 'Source.publication': quelle } : {}),
    },
    relations: ebene ? [{ type: 'inLayer', to: ebene }] : [],
  });
  angelegt += 1;
  console.log(`  angelegt: ${x.name} (${r.id})${ebene ? '' : ' — ohne Ebene des Rezepts'}`);
}
console.log(`Angelegt: ${angelegt}.`);
