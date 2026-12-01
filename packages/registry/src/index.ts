import type { Registry } from '@nw/model';
import { interfaces as grundtypen } from './interfaces.js';
import { typeViews } from './ansichten.js';
import { relations } from './relations.js';
import { views } from './views.js';
import { units } from './units.js';
import { enums } from './enums.js';
import { tokens } from './tokens.js';

/* Die Ansichten je Art (T-110 Schritt 7) an ihre Art gehängt — was eine
   Art in `interfaces.ts` selbst sagt, bleibt und geht vor. */
const interfaces: Registry['interfaces'] = Object.fromEntries(
  Object.entries(grundtypen).map(([name, def]) => {
    const dazu = typeViews[name];
    return [name, dazu ? { ...def, views: { ...dazu, ...(def.views ?? {}) } } : def];
  }),
);

export { interfaces, relations, views, units, enums, typeViews };
export { APP_TERMS, GAME_TERMS, type AppTerm } from './glossar.js';

/** Campaign-wide defaults, the last scope {VAR} resolution falls back to. */
export const vars: Record<string, string> = {
  /* Die Namen sind englisch wie jede Registerzeile. Sie standen hier noch
     deutsch, nachdem die Oberfläche umgestellt war — gemerkt hat es
     niemand, weil Paket und Prototyp jedes für sich stimmten. Genau dafür
     gibt es jetzt `emit-seed`. */
  ATK: '+4',
  DMG: '4 (1d6)',
  DMG2: '(5 1d8)',
  DMGTYP: 'bludgeoning',
  DMGTYP2: 'piercing',
  RNG: '5 ft.',
};

/**
 * Kampagneneinstellungen (REQ-043). Jeder Bereich liest die Schlüssel, die
 * er kennt, und lässt den Rest liegen — deshalb steht hier kein Schema.
 */
export const settings: Record<string, string> = {
  gridSize: '70',
  gridUnit: '1,5 m',
  inventoryCols: '10',
  inventoryRows: '6',
  /* **Basils Blatt** (REQ-214–216, D54). Das Tragraster einer Kreatur
     ohne eigene Form: Seitenlänge des Grundquadrats je Grösse (eine
     Grösse, die hier fehlt, behält das Rechteck oben), und die Zonen nach
     Spalten. Das Zusatzquadrat rechnet der Statblock (`carryExtra`). */
  /* **Das Tragblatt aus Bausteinen** (REQ-356): JSON, gemalt unter Rules &
     options › Inventory. Leer heisst noch nicht gemalt — dann gilt das
     Blatt aus den beiden Zeilen darunter (`legacyCarrySheet`). */
  carrySheet: '',
  carrySquares: 'tiny:3, small:4, medium:5, large:6',
  carryZones: '0-1:bonus action, 2-4:action, 5-8:turn, 9-10:round',
  /* Wie schnell etwas von einem Körperplatz kommt — und ein Behälter an
     diesem Platz gibt seinem Inhalt eine Stufe dazu. Ein Platz, der hier
     fehlt, hat keine Stufe. */
  /* Der Gurt ist eine freie Aktion (REQ-225, D58), wie die Holster.
     **Ein Rüstungsplatz** statt Kopf, Torso, Handschuhen und Stiefeln
     (T-365, E-153 V5): die Kleidung einzeln kommt mit T-388; `-` heisst,
     von dort wird nichts gezogen. Die Schultern bleiben, bis T-367 den
     Rücken bringt — ein Rucksack dort gibt seinem Inhalt eine Stufe. */
  slotDraw: 'mainHand:free action, offHand:free action, holster1:free action, holster2:free action, '
    + 'belt:free action, shoulders:bonus action, armor:-, '
    + 'legs:action, ringR1:action, ringR2:action, ringR3:action, ringR4:action, '
    + 'ringL1:action, ringL2:action, ringL3:action, ringL4:action, '
    + 'neck1:action, neck2:action, neck3:action, neck4:action',
  /* Was die Gegenrichtung kostet (REQ-225, D58): **Fallenlassen** (was in
     der Hand ist, liegt danach am Boden) und **Verstauen** (aus der Hand
     an einen freien Platz oder ins Raster) — egal wohin. Eine Einstellung
     wie `slotDraw` und keine Zeile: sie ist das Blatt der Kampagne und
     rechnet nichts; die Werte kommen aus `DrawTime`. */
  handActions: 'drop:free action, stow:bonus action',
  /* Wie viele Plätze eine Gruppe am Körper hat (Basil, 01.12.2026):
     `neck:1` — eine Halskette, auch wenn `slotDraw` vier nennt. Eine
     Hausregel ist eine andere Zahl; ohne Angabe gilt `slotDraw`. */
  slotLimits: 'neck:1',
  /* Wie viele Stücke eine Figur zugleich eingestimmt haben darf
     (T-365, E-153 V5) — 3 in 5e; eine Hausregel ist eine andere Zahl. */
  attunementLimit: '3',
  /* Vorlagen beim Anlegen eines Behälters, `container:<Name>`: Zeilen mit
     `/`, nach dem Strich die Zonen nach Spalten. Eine neue Vorlage ist
     eine neue Einstellung. */
  'container:Backpack': '.###../######/######/######/.###.. | 0-1:action, 2-3:turn, 4-5:round',
  'container:Bag of Holding': '####/####/####/####/####/####/####/####',
  /* `calendar` stand hier: der Kalender hängt seit dem 7.10. an der Welt
     (`World.calendar`, Kante `inWorld` von der Kampagne), A11. */
  /* Der Tag, an dem die Kampagne steht. Leer heisst: das jüngste benutzte
     Ereignis. Gruppenstufe und Gruppen-Aufenthaltsort stehen hier
     ausdrücklich NICHT — sie werden gerechnet (B3, D8), und eine
     eingetippte Gruppenstufe ist nach der ersten Stufe falsch. */
  today: '',
  /* `skills` stand hier: Fertigkeit zu Attribut (`stealth:dex`). Seit M6
     ist eine Fertigkeit ein Artikel und trägt ihr Attribut selbst
     (`Skill.ability`) — die Einstellung wäre die zweite Stelle dafür. */
  /* Felder, die ein Spieler nicht sieht, solange keine bekannte
     Information sie ausdrücklich freigibt. Als Einstellung, weil eine
     Kampagne das anders halten darf. Es hiess `gmBlockTypes` und nannte
     Blockarten — die gibt es nicht mehr, es sind Felder. */
  gmFields: 'Secrets.secret,Tactics.tactics,Encounter.solution,Encounter.hint',
  /* Welches Mass-System die Seite zeigt: `imperial`, `metric` oder `both`.
     Eine Artikelart darf es überschreiben (`InterfaceDef.units`) — eine
     Kreatur darf imperial bleiben, weil ihre Zahlen aus dem Regelwerk
     kommen, während der Rest der Kampagne metrisch dasteht. */
  units: 'both',
  /* Reisezehrung (REQ-170): alle wie viele Knoten eine Ration und ein
     Licht fällig werden. Null schaltet die Zählung ab. */
  travelRationEvery: '3',
  travelLightEvery: '4',
  travelWatchesPerDay: '3',
  /* `travelActions` und `conditions` standen hier als Wortlisten. Beides
     sind seit dem 7.10. Regelartikel (`Rule.kind` travel bzw. seit D48 die Art `Condition`,
     Abgleich A3): ein Wort hat keine Beschreibung und keine Quelle, ein
     Artikel schon. Wanderung: `prototype/migration/zustaende-als-regeln.mjs`. */
};

/** The rows a fresh database is seeded with. */
export const seedRegistry: Registry = { interfaces, relations, views, units, enums, tokens, vars, settings };
export { RULE_SYSTEM_LAYERS } from './regelsysteme.js';
export { START_LAYERS, UNASSIGNED_LAYER_ROW } from './startebenen.js';
