import { describe, expect, it } from 'vitest';
import {
  RegistrySchema,
  enumGroups,
  enumHolds,
  enumOptions,
  enumRefKind,
  linkedTypes,
  linkAccepts,
  linkTargets,
  unitByCode,
  validateEntity,
  enumSource,
  fieldsOf,
  proseFields,
  typeChain,
  relationsFrom,
  layoutFor,
  viewKeys,
  PLACE_VIEWS,
} from '@nw/model';
import type { PropertySchema } from '@nw/model';
import { seedRegistry } from '../src/index.js';

/**
 * The registry is data, so nothing but a test stops a typo in it from
 * silently producing an article type with no fields. These checks are the
 * reason the "add a kind of thing without touching code" claim is safe.
 */
describe('seed registry', () => {
  it('matches the registry schema', () => {
    expect(() => RegistrySchema.parse(seedRegistry)).not.toThrow();
  });

  it('gives every required field a schema to live in', () => {
    const missing: string[] = [];
    for (const [name, def] of Object.entries(seedRegistry.interfaces)) {
      for (const key of def.schema?.required ?? []) {
        if (!def.schema?.properties[key]) missing.push(`${name} → ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('every interface an interface extends exists', () => {
    const missing: string[] = [];
    for (const [name, def] of Object.entries(seedRegistry.interfaces)) {
      for (const parent of def.extends ?? []) {
        if (!seedRegistry.interfaces[parent]) missing.push(`${name} → ${parent}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('every relation endpoint names a real interface', () => {
    const bad: string[] = [];
    for (const [type, def] of Object.entries(seedRegistry.relations)) {
      for (const end of [...(def.from ?? []), ...(def.to ?? [])]) {
        if (end === '*' || end === 'same') continue;
        if (!seedRegistry.interfaces[end]) bad.push(`${type} → ${end}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('every relation carries both labels, so backlinks read correctly', () => {
    for (const [type, def] of Object.entries(seedRegistry.relations)) {
      expect(def.label, `${type}.label`).toBeTruthy();
      expect(def.inverseLabel, `${type}.inverseLabel`).toBeTruthy();
      expect(def.inverseLabel, `${type} labels must differ`).not.toBe(def.label);
    }
  });

  it('every field a view names exists on its type', () => {
    const bad: string[] = [];
    for (const [key, view] of Object.entries(seedRegistry.views)) {
      if (!Array.isArray(view.fields)) continue;
      for (const entry of view.fields) {
        const [type, property] = entry.split('.');
        const def = type ? seedRegistry.interfaces[type] : undefined;
        if (!def) {
          bad.push(`${key}: unbekannte Art ${type}`);
          continue;
        }
        if (property && !def.schema?.properties[property]) {
          bad.push(`${key}: ${type} hat kein Feld ${property}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  /* Prosa ist ein Feld wie jedes andere — `many` und lange Eingabe. Eine
     Ansicht, die eines nennt, das keine Art erklärt, zeichnet nichts und
     sagt nicht warum. */
  it('every prose field a view names is declared by some type', () => {
    const da = new Set(
      Object.keys(seedRegistry.interfaces)
        .flatMap((name) => proseFields(seedRegistry, name).map((f) => `${f.type}.${f.key}`)),
    );
    const bad: string[] = [];
    for (const [key, view] of Object.entries(seedRegistry.views)) {
      for (const el of view.layout ?? []) {
        if (el.el !== 'prose' || !Array.isArray(el.fields)) continue;
        for (const ref of el.fields) if (!da.has(ref)) bad.push(`${key}: ${ref}`);
      }
    }
    expect(bad).toEqual([]);
  });

  /* **Es gibt keine Spieleransicht mehr.** Sie war die zweite Stelle, an
     der stand, was ein Spieler nicht sehen darf — und sie hielt einmal
     Felder zurück, sodass ein Spieler die Rüstungsklasse seiner eigenen
     Figur nicht sah. Zurückgehalten wird am Server (`redactEntity`) an den
     Daten, nicht an einer Feldliste; wer weniger sehen darf, sieht dieselbe
     Ansicht mit weniger darin. */
  it('has no player view — what is withheld is withheld at the server', () => {
    expect(seedRegistry.views['player']).toBeUndefined();
  });

  /* Vier Ansichten, nicht einundzwanzig. Vierzehn der alten gab es für
     genau eine Artikelart — das ist keine Auswahl, sondern eine Liste von
     Sonderfällen mit einem Dropdown davor. Und **die Anordnung wohnt am
     Typ**: was für eine Artikelart eigen ist, steht bei ihr. */
  it('keeps the views to how much, and the arrangement at the type', () => {
    /* Die, nach denen ein Ort fragt (seit T-110 mit dem Druck, seit T-425
       mit den Erfassungsmasken, E-169), der Handzettel als erste eigene und die Besitzübersicht (REQ-400). */
    expect(Object.keys(seedRegistry.views).sort()).toEqual(['create', 'createFull', 'fight', 'full', 'handout', 'holdings', 'overview', 'print', 'quick', 'roleplay']);
    for (const v of PLACE_VIEWS) expect(seedRegistry.views[v]).toBeDefined();
    const mitEigener = Object.keys(seedRegistry.interfaces).filter((n) => {
      const v = seedRegistry.interfaces[n]?.views?.['full'];
      return Array.isArray(v) && v.length;
    });
    expect(mitEigener).toContain('Creature');
    expect(mitEigener).toContain('Map');
    /* Und nichts liegt mehr an der Ansicht: eine Anordnung dort wäre die
       zweite Stelle, an der stünde, wie eine Art gezeichnet wird. */
    for (const v of Object.values(seedRegistry.views)) {
      expect((v as unknown as Record<string, unknown>)['byInterface']).toBeUndefined();
    }
  });

  /* Die Liste der Ansichten wächst mit jedem Bereich. Fest einzutragen,
     welche es gibt, hiesse: dieser Test wird rot, sobald eine dazukommt —
     und sagt dabei nichts über das, was er prüfen soll. Geprüft wird die
     Reihenfolge, denn die ist die Zusage: `order` bestimmt sie, nicht der
     Zufall der Einfügereihenfolge. */
  /* Die Anordnung wird die `extends`-Kette hoch gesucht. Eine an `Creature`
     deckt damit die Spielerfigur mit ab, ohne dass die sie wiederholt — und
     wer sie ändert, ändert sie für beide, was der Sinn ist und trotzdem
     dastehen muss. */
  it('resolves a layout up the chain, and says where it came from', () => {
    const pc = layoutFor(seedRegistry, 'full', 'PlayerCharacter');
    expect(pc.from).toBe('Creature');
    expect(pc.layout[0]?.el).toBe('sheet');
    /* Sagt niemand in der Kette etwas, gilt die Grundanordnung der Ansicht
       — eine neu angelegte Art fängt nicht mit einer leeren Seite an. */
    const artikel = layoutFor(seedRegistry, 'full', 'Article');
    expect(artikel.from).toBe(null);
    expect(artikel.layout.length).toBeGreaterThan(0);
  });

  it('orders the facets by their order field', () => {
    const keys = viewKeys(seedRegistry);
    expect(new Set(keys)).toEqual(new Set(Object.keys(seedRegistry.views)));
    expect(keys[0]).toBe('overview');
    const orders = keys.map((k) => seedRegistry.views[k]?.order ?? 99);
    expect(orders).toEqual([...orders].sort((a, b) => a - b));
  });
});

/* **Geteilte Aufzählungen.** Sie stehen im Register, weil mehrere Felder
   dieselbe Liste brauchen — und die Prüfung hier hält genau das fest: eine
   Zeile ohne Nutzer wäre der Umweg ohne den Gewinn, und ein Feld, das eine
   Zeile nennt, die es nicht gibt, hätte still keine Werte mehr. */
describe('shared choice lists', () => {
  /* Ein Feld darf **mehrere** Zeilen nennen, also wird flach gerechnet: je
     genannte Zeile ein Eintrag. */
  const felderMitRef = Object.entries(seedRegistry.interfaces).flatMap(([typ, def]) =>
    Object.entries(def.schema?.properties ?? {})
      .filter(([, p]) => p.enumRef)
      .flatMap(([key, p]) => {
        const refs = Array.isArray(p.enumRef) ? p.enumRef : [p.enumRef as string];
        return refs.map((nennt) => ({ ref: `${typ}.${key}`, nennt }));
      }),
  );

  /* Ein Name ist eine Zeile, eine Artikelart oder `Typ.feld` (M6) — und
     etwas davon muss es geben. */
  it('every named row exists, and every row is named', () => {
    const zeilen = new Set(Object.keys(seedRegistry.enums ?? {}));
    expect(felderMitRef.filter((f) => !enumRefKind(seedRegistry, f.nennt))).toEqual([]);
    const genannt = new Set(felderMitRef.map((f) => f.nennt));
    expect([...zeilen].filter((z) => !genannt.has(z))).toEqual([]);
  });

  /* Die sechs Attributkürzel standen wörtlich an der Fertigkeit und am
     Rezept. Dass beide jetzt dieselbe Zeile nennen, ist der ganze Punkt. */
  it('the ability list is named by the skill, the recipe, the disease, the spell, the zone, the saving throws, an action’s save and a retainer’s primary ability', () => {
    const wer = felderMitRef.filter((f) => f.nennt === 'Ability').map((f) => f.ref).sort();
    expect(wer).toEqual([
      'Action.saveAbility', 'Class.primaryAbility', 'Class.spellAbility', 'Disease.save', 'Proficiencies.saves',
      'Recipe.ability', 'Skill.ability', 'Spell.save', 'Statblock.primaryAbility', 'Statblock.spellAbility',
      'Subclass.spellAbility', 'ZoneKind.save',
    ]);
    expect(enumOptions(seedRegistry, { enumRef: 'Ability' })).toEqual([
      'str', 'dex', 'con', 'int', 'wis', 'cha',
    ]);
  });

  /* Ein Feld nennt eine Zeile **oder** trägt seine Wörter selbst. Beides
     zugleich wären zwei Antworten auf dieselbe Frage. */
  it('no field carries both its own words and a named row', () => {
    const beides = Object.entries(seedRegistry.interfaces).flatMap(([typ, def]) =>
      Object.entries(def.schema?.properties ?? {})
        .filter(([, p]) => p.enumRef && p.enum?.length)
        .map(([key]) => `${typ}.${key}`),
    );
    expect(beides).toEqual([]);
  });

  /* **Ein Feld, sechs Quellen** — und seit M6 sind es Artikel (D50):
     Fertigkeiten und Sprachen als Arten, Werkzeuge und Waffen als
     Gegenstände, die Gruppen als Listen zweier Felder. Ohne Bestand trägt
     eine Art nichts bei; mit einem kommen die Namen. */
  it('proficiencies draw on articles and field lists, saving throws on one row', () => {
    const p = seedRegistry.interfaces['Proficiencies']?.schema?.properties ?? {};
    expect(Object.keys(p)).toEqual(['proficient', 'expertise', 'saves']);
    expect(p['proficient']?.type).toBe('array');
    expect(enumGroups(seedRegistry, p['proficient']).map((g) => [g.name, g.from])).toEqual([
      ['Skill', 'type'], ['Language', 'type'], ['Item', 'type'], ['Weapon', 'type'],
      ['Weapon.category', 'field'], ['Armor.armorType', 'field'],
    ]);
    const bestand = [
      { id: 'a', interfaces: ['Skill'], name: 'Stealth', components: { Skill: { ability: 'dex' } } },
      { id: 'b', interfaces: ['Language'], name: 'Dwarvish', components: {} },
      { id: 'c', interfaces: ['Item'], name: "Thieves' tools", components: { Item: { itemType: 'tool' } } },
      { id: 'd', interfaces: ['Item'], name: 'Rope', components: { Item: { itemType: 'adventuring gear' } } },
    ];
    const alle = enumOptions(seedRegistry, p['proficient'], bestand) ?? [];
    expect(alle).toEqual(expect.arrayContaining(['Stealth', 'Dwarvish', "Thieves' tools", 'martial', 'shield']));
    expect(alle).not.toContain('Rope');
    expect(new Set(alle).size).toBe(alle.length);
    expect(enumSource(seedRegistry, p['proficient'], 'Dwarvish', bestand)).toBe('Language');
    expect(enumSource(seedRegistry, p['proficient'], 'heavy', bestand)).toBe('Armor.armorType');
    /* Die Art schlägt vor, die Zeile hält. */
    expect(enumHolds(seedRegistry, p['proficient'])).toBe(false);
    /* Rettungswürfe sind Attribute und sonst nichts. */
    expect(p['saves']?.enumRef).toBe('Ability');
    expect(p['saves']?.type).toBe('array');
    expect(enumHolds(seedRegistry, p['saves'])).toBe(true);
  });

  /* Die Fertigkeit trägt ihr Attribut selbst; die Einstellung `skills` und
     die sechs Zeilen sind weg (M6). */
  it('a skill carries its ability; the word lists and the skills setting are gone', () => {
    for (const z of ['Skill', 'Language', 'Tool', 'WeaponTraining', 'ArmorTraining', 'KnowledgeField']) {
      expect(seedRegistry.enums?.[z]).toBeUndefined();
    }
    expect(seedRegistry.settings?.['skills']).toBeUndefined();
    expect(seedRegistry.interfaces['Skill']?.schema?.properties['ability']?.enumRef).toBe('Ability');
    expect(seedRegistry.interfaces['Skill']?.schema?.properties['tool']).toBeUndefined();
    expect(seedRegistry.interfaces['Language']?.extends).toEqual(['Rule']);
  });

  /* **Der Sammelname ist weg.** `StatblockInfo` trug dreissig Felder von
     der Rüstungsklasse bis zu den Immunitäten — „alles, was an einem
     Statblock steht" ist keine Auskunft. Die sechs Werte stehen in
     `Abilities`, der Rest gehört dem Statblock selbst. */
  it('the statblock declares its own fields and takes the abilities in', () => {
    expect(seedRegistry.interfaces['StatblockInfo']).toBeUndefined();
    const sb = seedRegistry.interfaces['Statblock'];
    expect(sb?.extends).toContain('Abilities');
    const eigen = Object.keys(sb?.schema?.properties ?? {});
    expect(eigen).toContain('ac');
    expect(eigen).toContain('hp');
    expect(eigen).not.toContain('str');
    /* Und die gerechneten stehen bei ihren Werten: `mod(dex)` löst gegen
       die Nachbarn derselben Karte auf. */
    const ab = seedRegistry.interfaces['Abilities']?.schema?.properties ?? {};
    expect(ab['initiative']?.derived).toBe('mod(dex)');
    expect(Object.keys(ab)).toContain('dex');
  });

  /* Eine Spanne statt zwanzig Wörter: die Schwierigkeit ist eine Stufe. */
  it('difficulty is a range, and only one type declares it', () => {
    const feld = seedRegistry.interfaces['Difficulty']?.schema?.properties?.['difficulty'];
    expect(feld?.min).toBe(1);
    expect(feld?.max).toBe(20);
    const auch = Object.entries(seedRegistry.interfaces)
      .filter(([n, d]) => n !== 'Difficulty' && d.schema?.properties?.['difficulty'])
      .map(([n]) => n);
    expect(auch).toEqual([]);
  });
});

/* ---- Ein Verweis nennt sein Ziel, ein Mass seine Einheit ----
   Beides sagte das Register nicht: vier Verweisfelder ohne Zieltyp und
   drei Masse ohne Ausgangsmass. Ein Feld, das „link" heisst und sonst
   nichts, nimmt alles; ein Feld, das „measure" heisst und sonst nichts,
   rechnet nichts — und das sieht aus wie eine richtige Zahl. */
describe('links name their target, measures name their unit', () => {
  /* Auch die Felder an Kanten (`hasClass.subclass`): eine Auswahl ohne
     Zieltyp wäre dort wieder offen (T-068). */
  const felder = (): { art: string; feld: string; p: PropertySchema }[] => {
    const out: { art: string; feld: string; p: PropertySchema }[] = [];
    Object.entries(seedRegistry.interfaces).forEach(([art, def]) => {
      Object.entries(def.schema?.properties ?? {}).forEach(([feld, p]) => {
        out.push({ art, feld, p });
      });
    });
    Object.values(seedRegistry.relations).forEach((def) => {
      Object.entries(def.props?.properties ?? {}).forEach(([feld, p]) => {
        out.push({ art: `(${def.type})`, feld, p });
      });
    });
    return out;
  };

  it('gives every measure field the unit its numbers are in', () => {
    const ohne = felder()
      .filter(({ p }) => p.format === 'measure' && !p.unit)
      .map(({ art, feld }) => `${art}.${feld}`);
    expect(ohne).toEqual([]);
  });

  /* Eine Einheit, die keine Zeile hat, ist ein Tippfehler mit dem Aussehen
     einer Angabe: `unit: 'feet'` ginge noch (Schreibweise von `ft`),
     `unit: 'fuß'` nicht. */
  it('names only units the registry knows', () => {
    const fremd = felder()
      .filter(({ p }) => p.unit && !unitByCode(seedRegistry, p.unit))
      .map(({ art, feld, p }) => `${art}.${feld}: ${p.unit}`);
    expect(fremd).toEqual([]);
  });

  it('gives every link field a target type that exists', () => {
    const verweise = felder().filter(({ p }) => p.format === 'link');
    expect(verweise.length).toBeGreaterThan(0);
    const ohne = verweise
      .filter(({ p }) => !(p.target?.interfaces ?? []).length)
      .map(({ art, feld }) => `${art}.${feld}`);
    expect(ohne).toEqual([]);
    const fremd: string[] = [];
    verweise.forEach(({ art, feld, p }) => {
      (p.target?.interfaces ?? []).forEach((n) => {
        if (!seedRegistry.interfaces[n]) fremd.push(`${art}.${feld} → ${n}`);
      });
    });
    expect(fremd).toEqual([]);
  });

  /* Der Zieltyp gilt wie bei einer Kante die `extends`-Kette hoch: was die
     Sitzung als Karte zeigt, darf eine Unterart von `Map` sein. */
  it('accepts a subtype of the named type and refuses a stranger', () => {
    const p = seedRegistry.interfaces['Session']?.schema?.properties['activeMap'];
    expect(linkTargets(p)).toEqual(['Map']);
    expect(linkAccepts(seedRegistry, p, 'Map')).toBe(true);
    expect(linkAccepts(seedRegistry, p, 'Armor')).toBe(false);
  });

  /* Die Prüfung am Schema hält die Lücke zu: `measure` ohne `unit` kommt
     nicht durch die Speichergrenze zurück. */
  it('refuses a measure row without a unit at the storage boundary', () => {
    const kaputt = {
      ...seedRegistry,
      interfaces: {
        ...seedRegistry.interfaces,
        Probe: {
          name: 'Probe',
          schema: { type: 'object', properties: { weit: { type: 'string', format: 'measure' } } },
        },
      },
    };
    expect(RegistrySchema.safeParse(kaputt).success).toBe(false);
  });
});

/* ---- Ein Behälter hat seine eigene Form und seine eigenen Zonen ----
   Das Raster war eine Kampagneneinstellung: zehn mal sechs für jeden
   Rucksack. Ein Köcher ist aber kein Rechteck, und was oben liegt, ist
   schneller in der Hand als was unten liegt. */
describe('a container carries its grid and its zones', () => {
  const inv = seedRegistry.interfaces['Inventory'];

  it('paints its shape instead of typing it', () => {
    const grid = inv?.schema?.properties['grid'];
    expect(grid?.format).toBe('grid');
    expect(grid?.type).toBe('array');
    /* Dieselbe Schreibweise wie die Kachelform eines Gegenstands — ein
       zweites Format für dasselbe wären zwei Wege, die auseinanderlaufen. */
    expect(seedRegistry.interfaces['Item']?.schema?.properties['rows']?.format).toBe('grid');
  });

  it('names the draw times its zones may hold, and does not spell them out', () => {
    const zones = inv?.schema?.properties['zones'];
    expect(zones?.format).toBe('zones');
    expect(zones?.enumRef).toBe('DrawTime');
    expect(zones?.enum).toBeUndefined();
    expect(enumOptions(seedRegistry, zones!)).toContain('action');
    expect(enumOptions(seedRegistry, zones!)).toContain('free action');
  });

  /* Eine Zonenkarte hält `{"x,y": "action"}`: die Zeile gilt für die
     **Einträge**. Ohne diesen Zweig prüfte die Validierung das Objekt
     selbst gegen die Liste — und liess es durch, weil es keinen `value`
     trägt. Stillschweigend richtig ist dasselbe wie stillschweigend
     falsch. */
  it('checks the values inside a zone map', () => {
    const gut = validateEntity(seedRegistry, {
      id: 'i1', interfaces: ['Inventory'], name: 'Rucksack',
      components: { Identity: { name: 'Rucksack', id: 'inventory-0001' },
        Inventory: { zones: { '0,0': 'action' } } },
    });
    expect(gut.map((i) => i.code)).not.toContain('value_not_allowed');
    const schlecht = validateEntity(seedRegistry, {
      id: 'i1', interfaces: ['Inventory'], name: 'Rucksack',
      components: { Identity: { name: 'Rucksack', id: 'inventory-0001' },
        Inventory: { zones: { '0,0': 'sofort' } } },
    });
    expect(schlecht.find((i) => i.code === 'value_not_allowed')?.property).toBe('zones');
  });
});

/* ---- Was ein Stand ist, steht immer als Eingabe da ----
   Nicht vererbt: ein Haken an einem Obertyp machte die ganze Kreatur zum
   Formular. Der Typ, der ein Feld erklärt, weiss, ob es ein Stand ist. */
describe('a field says whether it is always edited', () => {
  /* **Am Feld und nur dort.** Am Typ war es ein Schalter für zwanzig
     Felder auf einmal: an `Vitals` sind die Trefferpunkte ein Stand, die
     Zustandsliste aber ein Satz Häkchen und die Trefferwürfel Punkte. Wer
     jedes Feld einzeln benennt, benennt auch die Ausnahme. */
  it('marks the state, and leaves the rest alone', () => {
    const v = seedRegistry.interfaces['Vitals']?.schema?.properties;
    expect(v?.['hp']?.alwaysEdit).toBe(true);
    expect(v?.['hpTemp']?.alwaysEdit).toBe(true);
    expect(v?.['exhaustion']).toBeUndefined();
    /* Häkchen und Punkte zeichnet der Bogen ohnehin anklickbar. */
    expect(v?.['conditions']?.alwaysEdit).toBeUndefined();
    expect(v?.['hitDiceLeft']?.alwaysEdit).toBeUndefined();
    /* Am Statblock ist `hp` das Maximum — eine Festlegung. */
    expect(seedRegistry.interfaces['Statblock']?.schema?.properties['hp']?.alwaysEdit)
      .toBeUndefined();
  });

  it('and the travel counters say it too', () => {
    const p = seedRegistry.interfaces['Party']?.schema?.properties;
    expect(p?.['day']?.alwaysEdit).toBe(true);
    expect(p?.['watch']?.alwaysEdit).toBe(true);
    /* Das Motto einer Gruppe ändert sich nicht unterwegs. */
    expect(p?.['motto']?.alwaysEdit).toBeUndefined();
  });

  /* **Keine Zeile sagt es mehr am Typ.** `InterfaceDef` kennt das Feld
     nicht, also kommt es beim Übersetzen nicht durch — und über die
     Speichergrenze wird es **stillschweigend weggelassen**: `z.object`
     streicht, was es nicht kennt, statt die Zeile abzulehnen. Das ist
     Absicht (eine Zeile aus einer neueren Fassung soll nicht ganz
     zurückgewiesen werden), heisst hier aber: was diese Prüfung hält, ist
     der Seed und nicht die Grenze. */
  it('is never said at the type any more', () => {
    const amTyp = Object.entries(seedRegistry.interfaces)
      .filter(([, d]) => (d as Record<string, unknown>)['alwaysEdit'] !== undefined)
      .map(([n]) => n);
    expect(amTyp).toEqual([]);
    const gestrichen = RegistrySchema.parse({
      ...seedRegistry,
      interfaces: { Probe: { name: 'Probe', alwaysEdit: true } },
    });
    expect((gestrichen.interfaces['Probe'] as Record<string, unknown>)['alwaysEdit'])
      .toBeUndefined();
  });

  /* Ein gerechnetes oder ausgegebenes Feld bekommt keine Eingabe — dort
     ginge sie ins Leere. Ein `alwaysEdit` daran wäre eine Angabe, die
     nichts tut. */
  it('never sits on a derived or issued field', () => {
    const falsch: string[] = [];
    Object.entries(seedRegistry.interfaces).forEach(([art, def]) => {
      Object.entries(def.schema?.properties ?? {}).forEach(([feld, p]) => {
        if (p.alwaysEdit && (p.derived || p.readOnly)) falsch.push(`${art}.${feld}`);
      });
    });
    expect(falsch).toEqual([]);
  });
});

describe('interface inheritance', () => {
  it('gathers the fields of every type up the extends chain', () => {
    const felder = fieldsOf(seedRegistry, 'Creature');
    const wo = (k: string) => felder.find((f) => f.key === k)?.type;
    expect(wo('name')).toBe('Identity'); // von Identity
    expect(wo('species')).toBe('Creature'); // von Creature
    /* **Die Zahlen wohnen am Statblock**, auch die eines
       Spielercharakters. Eine Kreatur trägt sie nicht mehr selbst: das
       waren zwei Formen für dasselbe, und wer eine Kreatur änderte, musste
       wissen, in welcher der beiden ihre Zahlen gerade standen. */
    expect(typeChain(seedRegistry, 'Creature')).not.toContain('Abilities');
    expect(typeChain(seedRegistry, 'PlayerCharacter')).not.toContain('Abilities');
    expect(typeChain(seedRegistry, 'Statblock')).toContain('Abilities');
    /* `Vitals` bleibt bei der Figur: das ist, was sich während der Sitzung
       ändert, und es gehört ihr und nicht ihrem Bogen. */
    expect(typeChain(seedRegistry, 'PlayerCharacter')).toContain('Vitals');
    /* Und die Vereinigung sammelt nicht alles ein: eine fremde Linie hat
       hier nichts verloren. */
    expect(typeChain(seedRegistry, 'Creature')).not.toContain('Map');
    expect(typeChain(seedRegistry, 'Creature')).not.toContain('Quest');
  });

  /* Was einmal `blockTypes: ['+secret']` war, ist jetzt ein Bestandteil:
     `Secrets` bringt das Feld `secret` mit, und wer Geheimnisse trägt,
     nimmt ihn dazu. Die Frage „welche Prosa hat diese Art" beantwortet
     damit dieselbe Vererbung wie jede andere Frage. */
  it('inherits its prose fields like every other field', () => {
    const npc = proseFields(seedRegistry, 'Creature').map((f) => `${f.type}.${f.key}`);
    expect(npc).toContain('Prose.paragraph'); // über Identity
    expect(npc).toContain('Secrets.secret'); // über Creature
    expect(npc).toContain('Creature.personality'); // eigenes Feld von Creature
    /* Eine Regel hat Text und Notizen und sonst nichts — kein Geheimnis,
       keine Taktik. */
    const rule = proseFields(seedRegistry, 'Rule').map((f) => `${f.type}.${f.key}`);
    expect(rule.sort()).toEqual(['Notes.note', 'Prose.paragraph']);
  });

  /* Die sieben Prosanamen sind immer ein Sack mit Einträgen. Einer davon
     als einzelner Absatz wäre ein Feld, an dem keine Freigabe hängen kann —
     und daran hing sie vorher. `Scene.readaloud` war genau das: ein
     einzelner Vorlesetext, der mit `ReadAloud.readaloud` ein zweites Mal
     hereinkam, sobald die Blockarten Felder wurden. */
  it('keeps every prose name a bag with ids', () => {
    const teile = ['Prose', 'Notes', 'Lore', 'Secrets', 'ReadAloud', 'Facts', 'Tactics'];
    const namen = new Set<string>();
    for (const t of teile) {
      const props = Object.entries(seedRegistry.interfaces[t]?.schema?.properties ?? {});
      expect(props.length).toBe(1);
      const [key, prop] = props[0] as [string, { many?: boolean; format?: string }];
      expect([t, prop.many, prop.format]).toEqual([t, true, 'long']);
      namen.add(key);
    }
    /* Und kein anderer Typ nennt denselben Namen als langen Text: das war
       `Scene.readaloud` — ein einzelner Vorlesetext, der neben dem Sack
       stand und gleich hiess. Ein kurzes `note` an einer Zugriffszeile ist
       etwas anderes und darf bleiben. */
    const doppelt: string[] = [];
    for (const [name, def] of Object.entries(seedRegistry.interfaces)) {
      if (teile.includes(name)) continue;
      for (const [key, prop] of Object.entries(def.schema?.properties ?? {})) {
        if (namen.has(key) && prop.format === 'long') doppelt.push(`${name}.${key}`);
      }
    }
    expect(doppelt).toEqual([]);
  });

  it('offers only the relations whose source matches', () => {
    const fromStatblock = relationsFrom(seedRegistry, 'Statblock').map((r) => r.type);
    expect(fromStatblock).toContain('composedOf');
    expect(fromStatblock).toContain('describedIn'); // from: ['*']
    expect(fromStatblock).not.toContain('livesIn');
  });

  /* Nebel, Licht und Gebiete trennen sich schon im Register, und genau da
     muss die Trennung halten: was bleibt, ist ein Feld der Karte; was von
     beiden Enden abhängt, steht an der Kante; was auf einen Artikel zeigt,
     ist eine eigene Kantenart. Wandert eines davon an die falsche Stelle,
     fällt es am Tisch niemandem auf — und im Modell ist es dann zu spät. */
  it('keeps fog on the map, light on the edge, territory as its own edge', () => {
    const karte = seedRegistry.interfaces.Map.schema.properties ?? {};
    expect(karte.fog?.type).toBe('boolean');
    expect(karte.reveal?.type).toBe('array'); // aufgedeckt bleibt aufgedeckt
    expect(karte.walls?.type).toBe('array');
    expect(karte.lighting?.enum).toEqual(['bright', 'dim', 'dark']);
    // Beleuchtetes wird nie gespeichert — es gibt kein Feld dafür.
    expect(Object.keys(karte)).not.toContain('lit');

    const marker = seedRegistry.relations.marker.props?.properties ?? {};
    expect(marker.light?.type).toBe('number');
    expect(marker.dim?.type).toBe('number');
    /* Drehung und Seitenverhältnis stehen an der Kante und nicht am Asset:
       dasselbe Fass steht auf einer Karte quer und auf der nächsten längs,
       und ein gedrehtes Bild als eigenes Asset wäre ein zweites Fass. */
    expect(marker.rot?.type).toBe('number');
    expect(marker.ratio?.type).toBe('number');
    expect(seedRegistry.interfaces.Asset.schema.properties ?? {})
      .not.toHaveProperty('rot');

    const terr = seedRegistry.relations.territory;
    expect(terr.from).toEqual(['Map']);
    expect(terr.props?.properties?.kind?.enum).toEqual(['rect', 'circle', 'poly']);
    expect(relationsFrom(seedRegistry, 'Map').map((r) => r.type)).toContain('territory');
  });

  /* Beziehung (REQ-030, 081). Eine Kante mit Marken, und sonst nichts.
     Die Prüfung sucht deshalb zuerst nach dem Gegenteil: einer Zahl, aus
     der jemand wieder eine Leiter bauen könnte, und der Maschinerie, die
     hier einmal stand. Gäbe es sie, wäre „simpel" nur eine Behauptung. */
  it('keeps a relationship one edge with tags, and nothing more', () => {
    const reg = seedRegistry.relations.regards;
    expect(Object.keys(reg.props?.properties ?? {})).toEqual(['tags', 'note']);
    expect(reg.props?.properties?.tags?.type).toBe('array');
    // Marken sind Worte, keine Aufzählung: was jemand denkt, ist Inhalt.
    expect(reg.props?.properties?.tags?.enum).toBeUndefined();
    // Sie steht beim Urteilenden und darf in beide Richtungen verschieden sein.
    expect(reg.from).toContain('Faction');
    expect(reg.to).toContain('Party');

    // Die Taten sind weg — mit ihnen die gerechnete Leiter.
    expect(seedRegistry.interfaces.Deed).toBeUndefined();
    expect(seedRegistry.interfaces.DeedInfo).toBeUndefined();
    ['doneBy', 'regarding'].forEach((k) => {
      expect(seedRegistry.relations[k]).toBeUndefined();
    });
    // Und keine Kante zeigt mehr auf etwas, das es nicht mehr gibt.
    Object.values(seedRegistry.relations).forEach((r) => {
      expect(r.from ?? []).not.toContain('Deed');
      expect(r.to ?? []).not.toContain('Deed');
    });
  });

  /* Ein laufender Handwerksgang (REQ-184). `put` ist die Zeile, an der
     alles hängt: ohne sie wüsste ein Fehlschlag nicht, was er kosten soll,
     und die Regel an der Kampagne wäre Zierrat. */
  it('lets a craft actually run, on an edge and not in an article', () => {
    const gang = seedRegistry.relations.crafting;
    expect(gang.to).toEqual(['Recipe']);
    expect(Object.keys(gang.props?.properties ?? {})).toEqual(['day', 'days', 'put', 'rolls']);
    expect(Object.keys(seedRegistry.interfaces)).not.toContain('CraftJob');
    // Und eine Zahl neben dem Text, weil „2 Stunden" nicht rechnet.
    const rez = seedRegistry.interfaces.Recipe.schema.properties ?? {};
    expect(rez.days?.type).toBe('number');
    // Was die Quelle beim Misslingen sagt, ist Text; es gilt die Kampagne (T-165).
    expect(rez.onFailure?.enum).toBeUndefined();
    expect(seedRegistry.interfaces.Campaign.schema.properties?.craftFailure?.enum).not.toContain('recipe');
  });

  /* Kachelkarten (REQ-138): ohne Spalten und Zeilen ist ein Muster nur eine
     Zeichenkette, und die Seite wüsste nicht, wie gross das Bild ist. */
  it('describes a tiled map completely enough to draw it', () => {
    const karte = seedRegistry.interfaces.Map.schema.properties ?? {};
    ['tiles', 'tileCols', 'tileRows', 'tileSize'].forEach((k) => {
      expect(Object.keys(karte)).toContain(k);
    });
  });
});

/**
 * Bezugstreue der Startzeilen (C4).
 *
 * Seit `emit-seed` das Register des Prototyps aus diesen Zeilen erzeugt,
 * ist das hier die einzige Quelle — und eine einzige Quelle ist nur so viel
 * wert, wie sie geprüft ist. Ein Tippfehler in einem `requires` erzeugte
 * vorher eine Artikelart, deren Pflichtfeld es nicht gibt; die Oberfläche
 * zeigte dann eine leere Maske und niemand wusste, warum.
 */
describe('seed registry, referential integrity', () => {
  const { interfaces, relations, views } = seedRegistry;
  const blockTypes = new Set<string>();
  Object.values(interfaces).forEach((i) =>
    (i.blockTypes ?? []).forEach((b) => blockTypes.add(b.replace(/^\+/, ''))),
  );

  /* Eine Art ohne eigene Felder ist in Ordnung, solange sie eine Ansicht
     oder eine Kante beisteuert (`Campaign`). Eine Art mit einem leeren
     Schema dagegen ist eine Zeile, die etwas behauptet und nichts sagt. */
  it('carries no empty schema', () => {
    const leer = Object.entries(interfaces)
      .filter(([, i]) => i.schema && Object.keys(i.schema.properties).length === 0)
      .map(([n]) => n);
    expect(leer).toEqual([]);
  });

  it('extends only interfaces that exist, and never itself', () => {
    const fehlt: string[] = [];
    Object.entries(interfaces).forEach(([n, i]) => {
      (i.extends ?? []).forEach((p) => {
        if (!interfaces[p] || p === n) fehlt.push(`${n} → ${p}`);
      });
    });
    expect(fehlt).toEqual([]);
  });

  it('points relations at interfaces that exist', () => {
    const fehlt: string[] = [];
    Object.entries(relations).forEach(([n, r]) => {
      [...(r.from ?? []), ...(r.to ?? [])].forEach((t) => {
        /* `same` heisst „die Art der Quelle" (`relationAccepts`). */
        if (t !== '*' && t !== 'same' && !interfaces[t]) fehlt.push(`${n} → ${t}`);
      });
    });
    expect(fehlt).toEqual([]);
  });

  /* Ein Layout-Element, das die Seite nicht kennt, zeichnet nichts — und
     die Ansicht ist dann leer, ohne dass irgendwo etwas schiefgeht. */
  it('uses only layout elements the schema knows, and writes them out', () => {
    expect(() => RegistrySchema.parse(seedRegistry)).not.toThrow();
    /* Keine Ansicht fällt mehr auf die alte Schalterform zurück. Die gibt
       es weiterhin, damit eine von Hand geschriebene Zeile lesbar bleibt —
       aber die Startzeilen sollen sagen, was sie meinen. */
    const ohne = Object.entries(views).filter(([, v]) => (v.layout ?? []).length === 0);
    expect(ohne.map(([n]) => n)).toEqual([]);
  });

  it('refers to fields that exist', () => {
    const fehlt: string[] = [];
    Object.entries(views).forEach(([n, v]) => {
      const refs = Array.isArray(v.fields) ? v.fields : [];
      refs.forEach((ref) => {
        const [c, f] = String(ref).split('.');
        const def = interfaces[c];
        if (!def) {
          fehlt.push(`${n} → ${ref}`);
          return;
        }
        if (f && !(def.schema?.properties ?? {})[f]) fehlt.push(`${n} → ${ref}`);
      });
    });
    expect(fehlt).toEqual([]);
  });

  it('refers to block types some interface declares', () => {
    const fehlt: string[] = [];
    Object.entries(views).forEach(([n, v]) => {
      (Array.isArray(v.blocks) ? v.blocks : []).forEach((b) => {
        if (!blockTypes.has(b)) fehlt.push(`${n} → ${b}`);
      });
      (v.layout ?? []).forEach((el) =>
        // `blocks` darf auch "all" heissen — dann steht da kein Name, der
        // falsch sein könnte.
        (Array.isArray(el.blocks) ? el.blocks : []).forEach((b) => {
          if (!blockTypes.has(b)) fehlt.push(`${n}/${el.id} → ${b}`);
        }),
      );
    });
    expect(fehlt).toEqual([]);
  });

  /* Ein abgeleiteter Wert bekommt keine Eingabe und keine Spalte (D8). Ihn
     zugleich zur Pflicht zu machen hiesse, ein Feld zu verlangen, das
     niemand ausfüllen kann. */
  it('never makes a derived property required', () => {
    const schlecht: string[] = [];
    Object.entries(interfaces).forEach(([n, c]) => {
      const req = c.schema?.required ?? [];
      Object.entries(c.schema?.properties ?? {}).forEach(([p, def]) => {
        if ((def as { derived?: string }).derived && req.includes(p)) schlecht.push(`${n}.${p}`);
      });
    });
    expect(schlecht).toEqual([]);
  });

  /* Schweizer Rechtschreibung, überall. Kein ß — auch nicht in einem
     Aufzählungswert, der Kampagneninhalt ist. */
  it('spells everything the Swiss way', () => {
    expect(JSON.stringify(seedRegistry)).not.toMatch(/ß/);
  });

  /* Und die Variablennamen bleiben bei A–Z: `{VAR}` wird mit genau diesem
     Zeichensatz gesucht, und ein Name daneben würde nie ersetzt. */
  it('keeps variable names to what {VAR} can actually match', () => {
    const schlecht = Object.keys(seedRegistry.vars ?? {}).filter((k) => !/^[A-Z0-9_]+$/.test(k));
    expect(schlecht).toEqual([]);
  });
});

/* Reiter auf dem Charakterbogen. Zwei Dinge gehen hier still schief: ein
   Reiter, dessen Inhalt woanders auch steht (dann bearbeitet man zweimal
   dasselbe), und die Zahlen im Reiter statt darüber (dann muss man am Tisch
   umschalten, um die Trefferpunkte zu sehen). */
describe('the character sheet has tabs', () => {
  const creature = seedRegistry.interfaces['Creature']?.views?.['full'] ?? [];
  const tabsEl = creature.find((x) => x.el === 'tabs');

  it('keeps the sheet above the tabs, not inside one', () => {
    expect(creature[0]?.el).toBe('sheet');
    expect(tabsEl).toBeTruthy();
    expect(creature.indexOf(tabsEl!)).toBeGreaterThan(0);
    for (const t of tabsEl?.tabs ?? []) {
      expect(t.layout.map((x) => x.el)).not.toContain('sheet');
    }
  });

  it('starts on the overview, and the overview carries the field table', () => {
    const erste = tabsEl?.tabs?.[0];
    expect(erste?.id).toBe('about');
    /* Wer etwas ändern will, soll nicht erst umschalten. Ein eigener Reiter
       für die Felder sah aufgeräumt aus und versteckte das Bearbeiten. */
    expect(erste?.layout.map((x) => x.el)).toContain('fields');
  });

  it('shows nothing twice', () => {
    const wo = new Map<string, string[]>();
    for (const t of tabsEl?.tabs ?? []) {
      for (const x of t.layout) {
        wo.set(x.el, [...(wo.get(x.el) ?? []), t.id]);
      }
    }
    for (const [el, tabs] of wo) expect(`${el}: ${tabs.join(',')}`).toBe(`${el}: ${tabs[0]}`);
  });

  it('gives every tab a label and something to draw', () => {
    for (const t of tabsEl?.tabs ?? []) {
      expect(t.label.length).toBeGreaterThan(0);
      expect(t.layout.length).toBeGreaterThan(0);
    }
  });
});

/* Beute ist nicht nur, was man einstecken kann. Was jemand erfährt, ist
   genauso ein Fund — und manchmal der einzige, den es zu machen gab. */
describe('loot is more than items', () => {
  const loot = seedRegistry.relations['loot'];

  it('reaches knowledge, feats and skills as well as items', () => {
    expect(loot.to).toEqual(expect.arrayContaining(['Item', 'Information', 'Feat', 'Skill']));
  });

  /* Eine Lauernde Aktion ist auch eine Regel. Zeigte die Kante auf `Rule`,
     dürfte man sie erbeuten, und die Auswahl im Feld wäre voller Unsinn. */
  it('does not reach every rule', () => {
    expect(loot.to).not.toContain('Rule');
  });

  it('is recordable on a quest, not only on an encounter', () => {
    expect(loot.from).toEqual(expect.arrayContaining(['Encounter', 'Story', 'Quest']));
  });

  it('lets a feat and a skill be articles of their own, below Rule', () => {
    for (const n of ['Feat', 'Skill']) {
      expect(seedRegistry.interfaces[n]?.extends).toContain('Rule');
      expect(seedRegistry.interfaces[n]?.abstract).toBeFalsy();
    }
    expect(seedRegistry.interfaces['Feat']).toBeTruthy();
    expect(seedRegistry.interfaces['Skill']).toBeTruthy();
  });

  /* D48: `Rule.kind` ist nicht mehr Pflicht und kennt kein `feat` und kein
     `skill` mehr — beides sind Arten. Die Wörter stehen als Zeile. */
  it('keeps kind for rules without a bearer, and no longer requires it', () => {
    const rule = seedRegistry.interfaces['Rule'].schema;
    expect(rule.required ?? []).not.toContain('kind');
    expect(enumOptions(seedRegistry, rule.properties['kind'])).toEqual([
      'rule', 'travel', 'sense', 'reward', 'boon', 'option',
      /* T-087: Aufrüstung eines Fahrzeugs, Raum einer Bastion, Karte eines Decks. */
      'upgrade', 'facility', 'card',
      /* T-270: ein Artikel steht für ein System der App (Inventar, Handwerk …). */
      'system',
    ]);
  });

});

/* Was der Umbau erreicht hat, als Zusicherung und nicht als Behauptung. */
describe('one registry of types', () => {
  it('has no component part left', () => {
    expect((seedRegistry as unknown as { components?: unknown }).components).toBeUndefined();
  });

  /* Der Grund, weshalb die Werte nach Art gruppiert bleiben und nicht alle
     in einen Topf wandern: `hp` heisst am Statblock das Maximum und an der
     Figur, was sie gerade noch hat. Beides ohne Umbenennung, weil es zwei
     Karten an zwei Artikeln sind — und seit die Zahlen am Statblock wohnen,
     ist die Namensgleichheit keine Falle mehr, sondern die Wahrheit. */
  it('keeps hp at the creature apart from hp at the statblock', () => {
    expect(fieldsOf(seedRegistry, 'PlayerCharacter').filter((f) => f.key === 'hp')
      .map((f) => f.type)).toEqual(['Vitals']);
    expect(fieldsOf(seedRegistry, 'Statblock').filter((f) => f.key === 'hp')
      .map((f) => f.type)).toEqual(['Statblock']);
  });

  /* **Eine Kante, die sich wie ein Feld liest.** Die Zahlen einer Kreatur
     stehen am Statblock, und der ist ein eigener Artikel — austauschbar,
     wiederverwendbar. Für die Kreatur ist er trotzdem kein Verweis auf
     etwas Fremdes, sondern der Teil von ihr, der woanders wohnt. */
  it('the statblock and the inventory read like fields at the creature', () => {
    const l = linkedTypes(seedRegistry, 'Creature');
    expect(l.map((x) => x.type).sort()).toEqual(['Inventory', 'Statblock']);
    /* Die Richtung sagt, wo die Kante **liegt**: `belongsTo` am Statblock,
       `carries` an der Kreatur. Gespeichert wird nur vorwärts. */
    expect(l.find((x) => x.type === 'Statblock')?.direction).toBe('in');
    expect(l.find((x) => x.type === 'Inventory')?.direction).toBe('out');
    /* Und am anderen Ende ist es keines: die Kreatur ist nicht der Teil
       ihres Statblocks, der woanders wohnt. */
    expect(linkedTypes(seedRegistry, 'Statblock')).toEqual([]);
  });

  /* Ein Verweis auf etwas, das für sich steht, bleibt eine Kante: den
     Gegenstand, den ein Rezept liefert, gäbe es auch ohne das Rezept. */
  it('and a reference to something that stands on its own does not', () => {
    const wie = Object.values(seedRegistry.relations).filter((r) => r.asField);
    expect(wie.map((r) => r.type).sort()).toEqual(['belongsTo', 'carries']);
    /* **Ein Feld hat einen Wert**: jede Kante mit `asField` ist `one`,
       an welchem Ende sie auch liegt. Eine Kreatur trägt ein Inventar, ein
       Statblock gehört einer Kreatur. Dreissig Wachen teilen sich keinen
       Statblock, sondern lesen je eine Instanz einer Vorlage — für einen
       Tag stand `belongsTo` auf `many`, und jede Änderung an einer Wache
       war eine an allen. */
    expect(wie.every((r) => r.cardinality === 'one')).toBe(true);
    /* Und das Element, das sie zeichnet, steht in der Grundanordnung von
       `full`: sonst stünden die Felder nirgends. */
    const voll = seedRegistry.views['full']?.layout ?? [];
    expect(voll.some((x) => x.el === 'linked')).toBe(true);
  });

  /* Die Vorlage, aus der eine Instanz liest: Statblock zu Statblock,
     Gegenstand zu Gegenstand (M4), und eine Instanz hat genau eine.
     Mehrere Vorlagen wären eine Mischung, die niemand geschrieben hat. */
  it('lets a statblock, an item, a crafting order, a map and an encounter read a template of their own kind', () => {
    const r = seedRegistry.relations['instanceOf'];
    expect(r?.from).toEqual(['Statblock', 'Item', 'CraftingOrder', 'Map', 'Encounter']);
    expect(r?.to).toEqual(['same']);
    expect(r?.cardinality).toBe('one');
    expect(r?.asField).toBeUndefined();
  });

  /* Und die Kante reicht bis zum Spielercharakter. Solange sie nur auf
     den NSC zeigte, konnte er gar keinen Statblock haben. */
  it('lets a statblock belong to any creature', () => {
    expect(seedRegistry.relations['belongsTo']?.to).toEqual(['Creature']);
  });

  /* Kein Feldname darf zweimal in derselben Karte stehen — das kann nicht
     passieren, seit eine Karte ein Schema ist. Wohl aber, dass zwei Arten
     einer Kette dasselbe Feld erklären, und dann muss klar bleiben, welche
     gemeint ist. Geprüft wird deshalb, dass die Art immer dabeisteht. */
  it('says which type declares each field', () => {
    for (const n of Object.keys(seedRegistry.interfaces)) {
      for (const f of fieldsOf(seedRegistry, n)) {
        expect(seedRegistry.interfaces[f.type]?.schema?.properties[f.key]).toBeTruthy();
      }
    }
  });

  /* Die sieben, die mehrere Arten teilen. Sie sind abstrakt, weil niemand
     einen Artikel „Zugriff" anlegt — und sie tragen Felder, sonst wären sie
     eine Zeile ohne Inhalt. */
  it('keeps the shared ones abstract and full', () => {
    for (const n of ['Vars', 'Abilities', 'Vitals', 'Proficiencies']) {
      const d = seedRegistry.interfaces[n];
      expect(d?.abstract).toBe(true);
      expect(Object.keys(d?.schema?.properties ?? {}).length).toBeGreaterThan(0);
    }
  });

  /* Marken gehören einem Bestandteil und nicht der Entität. Jede Artikelart
     muss ihn erben — sonst gäbe es Artikel, die sich nicht markieren
     lassen, ohne dass irgendwo stünde, warum. */
  it('gives every article type its tags', () => {
    const arten = Object.keys(seedRegistry.interfaces)
      .filter((n) => !seedRegistry.interfaces[n]?.abstract);
    expect(arten.length).toBeGreaterThan(20);
    for (const n of arten) {
      expect(fieldsOf(seedRegistry, n).some((f) => f.type === 'Tags' && f.key === 'tags')).toBe(true);
    }
  });
});

/* D48: die Regelfamilie. Was man einer Kreatur zuweist, ist eine Art. */
describe('the rule family', () => {
  const i = seedRegistry.interfaces;

  it('puts every rule kind below Rule, and Disease below Condition', () => {
    for (const n of ['Condition', 'ActionType', 'Action', 'Feature', 'ItemFeature']) {
      expect(i[n]?.extends).toContain('Rule');
    }
    expect(i['Disease']?.extends).toEqual(['Condition']);
  });

  it('assigns conditions by type, not by filter', () => {
    const c = i['Vitals'].schema.properties['conditions'];
    expect(c.target).toEqual({ interfaces: ['Condition'] });
  });

  it('requires the action type of an action, and carries what its attack reckons on (P4, D51)', () => {
    const a = i['Action'].schema;
    expect(a.required).toEqual(['actionType']);
    expect(Object.keys(a.properties)).toEqual(expect.arrayContaining(['attack', 'ability', 'reach', 'range', 'damageDice', 'damageType', 'extraDamageDice']));
    /* Trefferbonus und Schaden rechnet der Statblock — kein Feld dafür. */
    expect(a.properties['toHit']).toBeUndefined();
    expect(a.properties['damageType']?.enumRef).toBe('DamageType');
    expect(a.properties['range']?.unit).toBe('ft');
  });

  it('stores a stage as an edge between conditions, and effects between rules', () => {
    expect(seedRegistry.relations['stageOf']).toMatchObject({ from: ['Condition'], to: ['Condition'], cardinality: 'one' });
    expect(seedRegistry.relations['affects']).toMatchObject({ from: ['Rule'], to: ['Rule'] });
    expect(seedRegistry.relations['hasProperty']?.to).toEqual(['ItemProperty']);
    expect(seedRegistry.relations['worships']?.to).toEqual(['Deity']);
  });

  /* T-324, E-163: was an einen Gegenstand kommt, ist ein Regelartikel. */
  it('makes item properties and enhancements two sorts of one item feature', () => {
    expect(i['ItemFeature']).toMatchObject({ area: 'rules', abstract: true });
    expect(i['ItemProperty']?.extends).toEqual(['ItemFeature']);
    expect(i['Enhancement']?.extends).toEqual(['ItemFeature']);
    expect(Object.keys(i['ItemFeature'].schema.properties)).toEqual(
      expect.arrayContaining(['appliesTo', 'namePrefix', 'nameSuffix', 'priceAdd', 'priceMult', 'mechanics']),
    );
    expect(Object.keys(i['Enhancement'].schema.properties)).toEqual(expect.arrayContaining(['rarity', 'bonusWeapon', 'bonusAc']));
    /* Am Grundgegenstand steht nichts mehr davon. */
    for (const f of ['appliesTo', 'namePrefix', 'nameSuffix', 'priceAdd', 'priceMult']) expect(i['Item'].schema.properties[f]).toBeUndefined();
    expect(seedRegistry.relations['enchantedWith']?.to).toEqual(['Enhancement']);
    /* Die Werte des Einzelfalls stehen an der Kante. */
    expect(Object.keys(seedRegistry.relations['hasProperty']?.props?.properties ?? {})).toEqual(['damage', 'range', 'note']);
  });

  it('carries the licence flag, the faction goal and the table columns', () => {
    expect(i['Source'].schema.properties['srd']?.type).toBe('boolean');
    expect(i['Faction'].schema.properties['goal']).toBeTruthy();
    expect(i['Table'].schema.properties['columns']).toBeTruthy();
  });
});

describe('Ebenen-Arten (E-166)', () => {
  it('jede Art, die von Layer erbt, steht in LAYER_TYPES — sonst sähen Stapel und Rechte sie nicht als Ebene', async () => {
    const { LAYER_TYPES, typeChain } = await import('@nw/model');
    const ebenen = Object.keys(seedRegistry.interfaces).filter((n) => !seedRegistry.interfaces[n]?.abstract && typeChain(seedRegistry, n).includes('Layer'));
    expect(ebenen.sort()).toEqual([...LAYER_TYPES].sort());
  });
});

/* Ein Encounter trägt, was die Leitung vorbereitet (T-333): wo er
   stattfindet, was zu holen ist, auf welcher Karte — als Gruppen in der
   Ansicht, damit der Ansichtsdesigner sie verschieben kann. */
describe('an encounter as a prepared article (T-333)', () => {
  it('happens at a place, like a scene', () => {
    expect(seedRegistry.relations['happensAt']?.from).toEqual(expect.arrayContaining(['Story', 'Encounter']));
    expect(relationsFrom(seedRegistry, 'Encounter').map((d) => d.type)).toContain('happensAt');
  });
  it('shows place, loot and map as groups in its full view', () => {
    const full = seedRegistry.interfaces['Encounter']!.views!['full']!;
    const gruppe = (rel: string) => full.find((el) => el.el === 'collection' && el.path?.[0]?.relation === rel);
    expect(gruppe('happensAt')).toMatchObject({ text: 'Place' });
    expect(gruppe('loot')).toMatchObject({ text: 'Loot', show: 'table', props: ['qty', 'chance'] });
    expect(gruppe('onMap')).toMatchObject({ text: 'Map' });
  });
});

/* **MCDM-Formate** (T-497): was beim Einlesen von Arcadia fehlte. */
describe('MCDM-Formate (T-497)', () => {
  it('Story, Arc, Szene und Begegnung nennen ihre Quelle', () => {
    for (const t of ['Story', 'Arc', 'Scene', 'Encounter']) expect(typeChain(seedRegistry, t), t).toContain('Source');
  });

  it('der Statblock trägt Gefolge, Minion und eigenen Rettungswurfbonus — nichts davon gerechnet gespeichert', () => {
    const p = seedRegistry.interfaces['Statblock']!.schema!.properties!;
    for (const k of ['saveProf', 'minion', 'primaryAbility', 'pbFrom', 'addPb', 'hpPerLevel', 'tempHpPerLevel']) {
      expect(p[k], k).toBeDefined();
      expect(p[k]!.derived, k).toBeUndefined();
    }
    expect(p['pbFrom']!.enum).toEqual(['leader', 'level']);
    expect(p['addPb']!.enum).toEqual(['ac', 'damage', 'dc', 'hp']);
  });

  it('Aktion und composedOf kennen Primärattribut, SG, Runde und Stufe', () => {
    const a = seedRegistry.interfaces['Action']!.schema!.properties!;
    expect(a['ability']!.enum).toContain('primary');
    expect(a['round']).toMatchObject({ type: 'number', min: 1 });
    const k = seedRegistry.relations['composedOf']!.props!.properties!;
    expect(k['ability']!.enum).toContain('primary');
    expect(k['level']).toMatchObject({ type: 'number', min: 1, max: 20 });
  });

  it('follows geht von Kreatur zu Kreatur, eine je Folgendem, mit Stufe', () => {
    const f = seedRegistry.relations['follows']!;
    expect([f.from, f.to, f.cardinality]).toEqual([['Creature'], ['Creature'], 'one']);
    expect(Object.keys(f.props!.properties!)).toEqual(['as', 'level']);
  });
});
