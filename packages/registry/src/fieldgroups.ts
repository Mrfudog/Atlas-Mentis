import type { ObjectSchema } from '@nw/model';

/**
 * Feldgruppen — **ein Ordnungsmittel dieser Datei und keine Registerzeile.**
 *
 * Im Register gibt es sie nicht: eine Art trägt ihre Felder selbst
 * (`interfaces.ts` setzt sie mit `merge` zusammen). Hier stehen sie
 * gruppiert, weil 19 Felder an `Base` als eine Liste niemand liest.
 *
 * Es waren einmal Komponenten mit `name`, `label` und `engine`. `engine` las
 * keine Zeile Code; die Namen standen zweimal da; und die Bezeichnung einer
 * Gruppe war eine Überschrift, die keine Ansicht zeichnete.
 */
interface FieldGroup {
  schema: ObjectSchema;
}

/**
 * **Woraus eine Übung kommt** (M6, D50): Fertigkeiten und Sprachen als
 * Artikel, Werkzeuge als Gegenstände (nur die mit einer Werkzeugart, siehe
 * `TOOLS_ONLY`), einzelne Waffen als Artikel, Waffen- und Rüstungsgruppen
 * als die Listen zweier Felder. Einmal hier, weil drei Felder sie nennen:
 * `proficient`, `expertise` und die Wahl an Klasse, Abstammung,
 * Hintergrund.
 */
const PROFICIENCY_SOURCES = ['Skill', 'Language', 'Item', 'Weapon', 'Weapon.category', 'Armor.armorType'];
export const TOOLS_ONLY = { Item: { itemType: ['tool', 'artisan tools', 'gaming set', 'instrument'] } };

/* `satisfies` statt einer Annotation: so kennt der Übersetzer die Namen
   und `g.Vitals` ist nicht „vielleicht undefiniert". */
export const fieldGroups = {

  /* Wer der Artikel ist. Das erbt jede Artikelart — ohne Namen und ohne
     Schlüssel gibt es nichts nachzuschlagen. */
  Identity: {
    schema: {
      type: 'object',
      required: ['name', 'id'],
      properties: {
        name: { type: 'string', title: 'Name' },
        /* **Ausgegeben, nicht eingetippt** (`npc-0042`): die Artikelart und
           eine laufende Nummer darin. Es hiess einmal `key` und stand als
           `npc/volo-geddarm` da — ein Name, der ein zweites Mal derselbe
           Name war, und der beim Umbenennen entweder mitwandern musste oder
           still falsch wurde. Eine Nummer sagt nichts und bleibt deshalb
           richtig; wie der Artikel heisst, steht daneben. */
        id: { type: 'string', title: 'ID', readOnly: true },
        aliases: {
          type: 'array',
          title: 'Aliases',
          items: { type: 'string' },
          description: 'Other names this is known by; search and links find it under each.',
        },
        /* Der Deckname (REQ-178): was ein Spieler sieht, solange der echte
           Name von einer Information beansprucht wird, die er nicht kennt.
           Ohne ihn stünde dort der echte Name oder gar nichts — beides
           macht partielle Enthüllung unspielbar. */
        cover: {
          type: 'string',
          title: 'Cover name',
          description: 'The name players see while the real name is a secret they have not learned.',
        },
        /* **Das eigene Icon** (T-461, REQ-460): ein Name aus dem Katalog,
           schlägt das Icon der Art. Leer heisst: das der Art. Ein Feld, weil
           es Daten sind, die mit dem Artikel wandern — nicht ein Bild, das
           hochgeladen wird (das ist `Image`). */
        icon: {
          type: 'string',
          title: 'Icon',
          format: 'icon',
          description: 'A symbol from the icon set, shown before the name in lists, cards and the title. Empty: the icon of its type.',
        },
      },
    },
  },

  Description: {
    schema: {
      type: 'object',
      properties: {
        /* Steht beim Bearbeiten auch leer da (T-195): das Feld, das man an
           fast jedem Artikel ausfüllt, soll man nicht erst hinzufügen. */
        description: {
          type: 'string',
          format: 'long',
          title: 'Description',
          prominent: true,
          description: 'What this is, in a few sentences.',
        },
      },
    },
  },

  /**
   * Marken. Bis hierher war `tags` eine Eigenschaft der Entität selbst —
   * die einzige, die keiner Art gehörte, und damit die einzige, die man
   * nirgends weglassen konnte. Jetzt ist es ein Bestandteil wie jeder
   * andere: wer ihn erbt, hat Marken, und wer nicht, hat keine.
   *
   * Die Marken selbst sind keine Aufzählung im Register: welche es gibt,
   * sagen die Artikel. Eine feste Liste hiesse, dass eine neue Marke eine
   * Registeränderung braucht — und gemarkt wird während der Sitzung.
   */
  Tags: {
    schema: {
      type: 'object',
      properties: {
        tags: {
          type: 'array',
          format: 'tags',
          title: 'Tags',
          items: { type: 'string' },
          description: 'Free labels to group and filter articles by.',
        },
      },
    },
  },

  Status: {
    schema: {
      type: 'object',
      properties: {
        /* `default` gilt beim Anlegen, nicht rückwirkend. Bis hierher stand
           „idea" fest im Code, der Artikel anlegt — also genau die Sorte
           Wissen, die eine Registerzeile sein soll. */
        /* Die Werte stehen als Aufzählungszeile `State` im Register und
           nicht hier: derselbe Vorbereitungsstand gilt für jeden Artikel,
           und wer die Liste ändert, ändert sie an einer Stelle.

           Aus vier Wörtern sind drei geworden. `used` und `discarded`
           waren keine Zustände, sondern Ereignisse — dass eine Begegnung
           gespielt wurde, gehört ins Kampagnenlog, und nicht in ein Feld,
           das danach für immer „benutzt" sagt. */
        status: {
          type: 'string',
          title: 'Status',
          enumRef: 'State',
          default: 'idea',
          /* Steht beim Bearbeiten da, auch auf der Vorgabe (T-195): der
             Stand entscheidet, ob Spielende den Artikel sehen (D72). */
          prominent: true,
          description: 'How far the preparation is: idea, prepared or ready. Players see only what is ready.',
        },
      },
    },
  },

  /* ---------------------------------------------------------------- Prosa

     Das waren einmal **Blöcke**: `{blockType, body, anchor}` neben den
     Feldern, mit einer eigenen Liste erlaubter Arten je Artikelart. Ein
     zweiter Begriff für Text, der neben den Feldern lag — und der Preis
     dafür war, dass jede Frage zweimal beantwortet werden musste: welche
     Felder darf diese Art, *und* welche Blockarten.

     Jetzt ist die Blockart das Feld. `secret` ist ein Feld mit `many`, und
     seine Einträge tragen die Id, an der die Wissensfreigabe hängt — das
     war der Anker. Eine Art, die Geheimnisse trägt, nimmt `Secrets` dazu;
     eine, die keine hat, lässt es weg. */

  /** Fliesstext, den jeder Artikel haben darf. */
  Prose: {
    schema: {
      type: 'object',
      properties: {
        paragraph: { type: 'string', format: 'long', many: true, title: 'Text' },
      },
    },
  },

  /** Was die Spielleitung sich notiert. Steht offen — es ist keine Zusage. */
  Notes: {
    schema: {
      type: 'object',
      properties: {
        note: { type: 'string', format: 'long', many: true, title: 'Notes' },
      },
    },
  },

  /** Was man darüber weiss, wenn man sich auskennt. */
  Lore: {
    schema: {
      type: 'object',
      properties: {
        lore: { type: 'string', format: 'long', many: true, title: 'Lore' },
      },
    },
  },

  /**
   * Was nicht an den Tisch geht, solange es niemand freigibt. Steht in der
   * Einstellung `gmFields` und wird deshalb am Server zurückgehalten — ein
   * Eintrag, den eine bekannte Information freigibt, bleibt trotzdem
   * seiner.
   */
  Secrets: {
    schema: {
      type: 'object',
      properties: {
        secret: {
          type: 'string',
          format: 'long',
          many: true,
          title: 'Secrets',
          description: 'What is true and not yet known at the table. One entry per secret; each is withheld from players until you reveal it on its own.',
        },
      },
    },
  },

  /** Was man vorliest. */
  ReadAloud: {
    schema: {
      type: 'object',
      properties: {
        readaloud: { type: 'string', format: 'long', many: true, title: 'Read aloud' },
      },
    },
  },

  /** Einzelne festgestellte Tatsachen — je Eintrag freigebbar (REQ-059). */
  Facts: {
    schema: {
      type: 'object',
      properties: {
        fact: { type: 'string', format: 'long', many: true, title: 'Facts' },
      },
    },
  },

  /** Wie man es spielt. Gehört der Spielleitung wie die Geheimnisse. */
  Tactics: {
    schema: {
      type: 'object',
      properties: {
        tactics: {
          type: 'string',
          format: 'long',
          many: true,
          title: 'Tactics',
          description: 'How this one fights: what it opens with, whom it targets, when it flees. For the GM only.',
        },
      },
    },
  },

  /**
   * **Wer diesen Artikel überhaupt sehen darf.** Drei Felder, und alle drei
   * werden gelesen — das ist der Unterschied zu vorher.
   *
   * Es waren sechs: `audience`, `scope`, `revealedTo`, `hiddenFrom`,
   * `sharedUsers` und `inherit`. Sie standen da, weil zwei Entwürfe sich
   * nicht einig waren und jemand die Vereinigung nahm („full visibility
   * schema stored from day one"); gelesen wurden zwei, gefüllt war keines
   * — null von fünfundsiebzig Artikeln. Was davon weg ist und warum:
   *
   * - `scope` — nirgends erklärt und nirgends gelesen. Ein Feld, dessen
   *   Bedeutung niemand aufgeschrieben hat, füllt beim nächsten Mal jemand
   *   anders als beim letzten.
   * - `sharedUsers` — dasselbe wie `revealedTo`, nur in Konto-Ids statt in
   *   Artikel-Ids. Zwei Listen für eine Frage heissen, dass eine davon
   *   vergessen wird, und die Auswertung sah nur eine.
   * - `inherit` — eine Vererbung an die „Kinder" eines Artikels. Sie stimmt
   *   nicht: ein Haus zu kennen heisst nicht, jedes Zimmer darin zu kennen,
   *   und sobald sie stimmen soll, braucht sie eine Tiefe. Beides ist eine
   *   eigene Entscheidung und keine, die ein Haken nebenbei trifft — also
   *   **bewusst weggelassen**, bis jemand sie braucht.
   *
   * Was gilt, gilt in dieser Reihenfolge: `hiddenFrom` schlägt `revealedTo`
   * schlägt `audience`. Das ausdrückliche Verbot gewinnt, weil es die
   * Ausnahme ist, die jemand von Hand eingetragen hat — und eine Freigabe,
   * die ein Verbot aufhebt, wäre die Sorte Regel, deren Wirkung man erst
   * beim Spieler merkt.
   */
  Visibility: {
    schema: {
      type: 'object',
      properties: {
        /**
         * **Die Stufe, und `public` ist die Vorgabe:** jeder darf es sehen.
         * Ein Artikel, den niemand eingestuft hat, ist offen — wer etwas
         * verbergen will, sagt es, und nicht umgekehrt. Andersherum wäre
         * die halbe Kampagne unsichtbar, und niemand wüsste, warum.
         *
         * Die vier Stufen von aussen nach innen:
         * `public` jedes Konto · `campaign` jedes Konto mit einer Rolle am
         * Tisch · `players` die Spielenden (`player`, `co-gm`, `gm`), aber
         * keine Zuschauer · `gm` nur die Leitung (`gm`, `co-gm`).
         *
         * **Die Rolle steht am Konto, je Kampagne** (`campaign_member`), und
         * gefragt wird die Rolle in **der** Kampagne, der der Artikel
         * gehört. Wem er gehört, sagt der Ebenenstapel: eine Ebene, die
         * genau eine Kampagne aufschaltet, gehört ihr; eine, die mehrere
         * aufschalten, ist gemeinsam — dann zählt die stärkste Rolle
         * irgendwo. `app_user.is_admin` ist etwas anderes: die Verwaltung
         * der Installation, die alles sieht.
         *
         * Die vier Wörter sind die Zeile `Audience`, seit drei Felder sie
         * brauchen (T-252): dieses, die Vorgabe der Ebene und die Regeln je
         * Gruppe der Kampagne.
         */
        audience: {
          type: 'string',
          title: 'Audience',
          enumRef: 'Audience',
          default: 'public',
          description: 'Who may see this at all: everyone, the campaign, its players or the GM.',
        },
        /* Ausdrücklich freigegeben, ausdrücklich verborgen — an **Träger**
           und nicht an Konten: eine Figur, eine Gruppe, eine Fraktion, ein
           Reisetrupp. Dieselben vier, die eine `knownBy`-Kante halten, denn
           es ist dieselbe Frage: wem gehört etwas. Ein Konto spielt
           vielleicht zwei Figuren, und eine Liste von Konten wüsste nicht,
           welche davon gemeint ist.

           Ein Verweisfeld nennt seinen Zieltyp, auch als Liste: ohne das
           nähme „Revealed to" eine Rüstung.

           **Spieler bietet die Maske trotzdem an** (T-100, E-007): wer
           einen wählt, wählt seine Figuren — hier landen Träger, nie ein
           Konto (REQ-199). */
        revealedTo: {
          type: 'array',
          format: 'link',
          title: 'Revealed to',
          description: 'Characters, parties or factions that see this even where the audience would not let them.',
          items: { type: 'string' },
          target: { interfaces: ['Creature', 'Party', 'Faction'] },
          /* Wem etwas gezeigt wird, ist kein Filter für die Liste (T-174). */
          facet: false,
        },
        hiddenFrom: {
          type: 'array',
          format: 'link',
          title: 'Hidden from',
          description: 'Characters, parties or factions that never see this, whatever else says so.',
          items: { type: 'string' },
          target: { interfaces: ['Creature', 'Party', 'Faction'] },
          /* Wem etwas gezeigt wird, ist kein Filter für die Liste (T-174). */
          facet: false,
        },
      },
    },
  },


  /**
   * **Die Sichtbarkeit je Gruppe** (T-252, E-098): an der Kampagne eine
   * Regel je Gruppe — „alles aus D&D 5e → public", „mein Homebrew → gm",
   * „Inventarregeln → table". Die `id` eines Eintrags ist der Schlüssel
   * der Gruppe aus den Transformationen (`layer:…|type:…`, T-253): eine
   * Gruppe hat genau eine Regel, und der Schlüssel ist der Halt.
   *
   * Gelesen wird beim Lesen (D8), nichts wird in die Artikel geschrieben:
   * eine Regel gilt auch für den Artikel, den es morgen gibt, und eine
   * geteilte Ebene bleibt geteilt. Reihenfolge: Feld am Artikel > Regel
   * der Kampagne (die genaueste zuerst) > Vorgabe der Ebene
   * (`Layer.defaultAudience`) > public.
   *
   * `show` und `hide` nennen **Träger** wie `revealedTo`/`hiddenFrom` —
   * Figuren, Gruppen, Fraktionen, nie Konten (REQ-199, E-007).
   *
   * `editOnly`: gesetzt wird in der Übersicht der Kampagnenseite
   * (Reiter Visibility); in der Feldtabelle stünde nur eine Liste von
   * Schlüsseln.
   */
  VisibilityRules: {
    schema: {
      type: 'object',
      properties: {
        visibilityRules: {
          type: 'array',
          many: true,
          editOnly: true,
          title: 'Visibility by group',
          description: 'Who sees each group of articles in this campaign — set on the campaign page under Visibility. An article’s own setting wins.',
          items: { type: 'object' },
          facet: false,
          entry: {
            type: 'object',
            required: ['id'],
            properties: {
              /* Der Schlüssel der Gruppe, `layer:dnd|type:Spell`. */
              id: { type: 'string', title: 'Group' },
              audience: { type: 'string', title: 'Audience', enumRef: 'Audience' },
              show: {
                type: 'array',
                format: 'link',
                title: 'Show to',
                items: { type: 'string' },
                target: { interfaces: ['Creature', 'Party', 'Faction'] },
              },
              hide: {
                type: 'array',
                format: 'link',
                title: 'Hide from',
                items: { type: 'string' },
                target: { interfaces: ['Creature', 'Party', 'Faction'] },
              },
            },
          },
        },
      },
    },
  },

  Image: {
    schema: {
      type: 'object',
      properties: {
        /* `image` zeigt auf ein Asset, eine Ablage-Id oder eine fremde
           Adresse und wird vom Auflöser gelesen.

           Daneben stand einmal `url`, „Source (legacy)": die Adresse des
           Bildes aus der Zeit vor den Assets. **Woher ein Bild stammt,
           gehört ans Asset** — das ist ein Artikel und erbt `Source`. Am
           Artikel, der es zeigt, stünde dieselbe Herkunft noch einmal, und
           zwar bei jedem der fünf Orte, die dasselbe Wappen zeigen. */
        /* Angeboten werden zuerst allgemeine Bilder (T-119); eine Karte
           engt auf Kartenbilder ein (`Map.targets`). Ein Vorschlag, keine
           Regel: die Klasse ist der heutige Stand des Bildes. */
        image: {
          type: 'string',
          format: 'asset',
          title: 'Image',
          target: { where: { component: 'Asset', property: 'kind', value: 'image' } },
          description: 'A picture shown on the article and its card.',
        },
        caption: { type: 'string', title: 'Caption', description: 'A line under the picture.' },
        alt: {
          type: 'string',
          title: 'Alt text',
          description: 'Describes the picture for screen readers and when it does not load.',
        },
      },
    },
  },

  /** Entity-level defaults for {VAR} placeholders (REQ-174). */
  Vars: {
    schema: { type: 'object', properties: {
        bindings: {
          type: 'object',
          title: 'Bindings',
          description: 'Values for the {VAR} placeholders in this article’s texts.',
        },
      },
    },
  },

  CreatureInfo: {
    schema: {
      type: 'object',
      properties: {
        /* Prosa, die nur eine Kreatur hat. Ein eigener Bestandteil dafür
           wäre einer mit genau einem Nutzer — davon gab es hier schon
           achtunddreissig. */
        /* **Die Felder der Maske „Roleplay“** (T-462, REQ-461), nach dem
           Universal Roleplaying Template von The Alexandrian: Erscheinung,
           zwei bis drei Rollenspielhinweise, Hintergrund, Schlüsselinfos —
           je Feld ein Hilfetext in eigenen Worten, der beim Fokus erscheint.
           `personality` hiess bis T-462 „Personality“ und heisst jetzt
           „Roleplaying“: der Schlüssel bleibt, die Einträge auch. */
        appearance: {
          type: 'string',
          format: 'long',
          many: true,
          title: 'Appearance',
          description: 'What the players notice first: one or two things to see, hear or smell that make this one recognisable at once. (After the Universal Roleplaying Template, The Alexandrian.)',
        },
        personality: {
          type: 'string',
          format: 'long',
          many: true,
          title: 'Roleplaying',
          description: 'Two or three cues for playing them at the table — a mannerism, how they speak, what they want from a conversation. One cue per entry. (After the Universal Roleplaying Template, The Alexandrian.)',
        },
        background: {
          type: 'string',
          format: 'long',
          many: true,
          title: 'Background',
          description: 'Where they come from and what made them who they are — only as much as the table needs. A player character’s D&D background is an edge, not this field. (After the Universal Roleplaying Template, The Alexandrian.)',
        },
        keyInfo: {
          type: 'string',
          format: 'long',
          many: true,
          title: 'Key info',
          description: 'What the party can learn from or through them: the clues, favours and facts this one holds. One entry per piece, so you see what has been handed out. (After the Universal Roleplaying Template, The Alexandrian.)',
        },
        agenda: {
          type: 'string',
          format: 'long',
          title: 'Agenda',
          description: 'What they are after right now, in a sentence — it decides what they do when the party turns up.',
        },
        species: { type: 'string', suggest: true, title: 'Species', description: 'What they are — human, goblin, owlbear. The list suggests what other creatures use.' },
        /**
         * **Was für eine Kreatur das ist** — npc, companion, retainer,
         * pet, summon, follower.
         *
         * Das waren eigene Artikelarten: `NPC`, `Companion`, `Retainer`,
         * drei Zeilen, die zusammen kein einziges eigenes Feld trugen.
         * Eine Art, die nichts eigenes erklärt, erklärt nichts — und die
         * Sonderregeln, die einen Begleiter zum Begleiter machen, stehen
         * ohnehin am Statblock und an der Regel, auf die er zeigt.
         *
         * Ein freies Wort und keine Aufzählung: die Maske schlägt vor, was
         * an anderen Kreaturen schon dasteht (`suggest`), und eine neue Sorte ist ein
         * Eintrag und keine Registeränderung. `role` bleibt daneben und
         * meint etwas anderes — der Wirt, die Wache, die Händlerin.
         */
        kind: {
          type: 'string',
          suggest: true,
          title: 'Kind',
          description: 'What sort of creature this is at the table — npc, companion, retainer, pet, summon. Free text; the list suggests what other creatures use.',
        },
        role: { type: 'string', suggest: true, title: 'Role', description: 'What they are in the world: the innkeeper, the guard captain, the fence.' },
        attitude: {
          type: 'string',
          title: 'Attitude',
          enum: ['freundlich', 'neutral', 'feindlich', 'unbekannt'],
          description: 'How they meet the party right now. How they regard particular people is a “regards” relation.',
        },
        /* **Die Figur im Reiter „Worn"** (REQ-214, D54): nach Basils
           Blatt männlich, weiblich oder neutral, an der Kreatur und nicht
           am Inventar — dasselbe Inventar wechselt den Träger, die Figur
           nicht. Eine Liste mit genau einem Nutzer bleibt am Feld (F1);
           ohne Angabe zeichnet der Reiter die neutrale. */
        figure: { type: 'string', title: 'Figure', enum: ['male', 'female', 'neutral'] },
      },
    },
  },

  /**
   * **Die sechs Werte** — und was sich unmittelbar aus ihnen rechnet.
   *
   * Sie standen in `StatblockInfo`, einer Karte mit dreissig Feldern: die
   * Werte, die Rüstungsklasse, die Trefferpunkte, die Sinne, die
   * Widerstände. Ein Sammelname für alles, was an einem Statblock steht —
   * also keine Auskunft. Jetzt trägt der Statblock seine eigenen Felder und
   * nimmt `Abilities` dazu; eine andere Art, die die sechs Werte braucht,
   * nimmt dieselbe Zeile.
   *
   * Die gerechneten stehen **hier** und nicht am Statblock: `mod(dex)` löst
   * gegen die Nachbarn derselben Karte auf (D8). Ein Modifikator in einer
   * anderen Karte als sein Wert könnte nichts rechnen.
   */
  Abilities: {
    schema: {
      type: 'object',
      properties: {
        str: { type: 'number', title: 'STR' },
        strMod: { type: 'number', title: 'STR mod', derived: 'mod(str)', of: 'str', format: 'signed' },
        dex: { type: 'number', title: 'DEX' },
        dexMod: { type: 'number', title: 'DEX mod', derived: 'mod(dex)', of: 'dex', format: 'signed' },
        con: { type: 'number', title: 'CON' },
        conMod: { type: 'number', title: 'CON mod', derived: 'mod(con)', of: 'con', format: 'signed' },
        int: { type: 'number', title: 'INT' },
        intMod: { type: 'number', title: 'INT mod', derived: 'mod(int)', of: 'int', format: 'signed' },
        wis: { type: 'number', title: 'WIS' },
        wisMod: { type: 'number', title: 'WIS mod', derived: 'mod(wis)', of: 'wis', format: 'signed' },
        cha: { type: 'number', title: 'CHA' },
        chaMod: { type: 'number', title: 'CHA mod', derived: 'mod(cha)', of: 'cha', format: 'signed' },
        initiative: { type: 'number', title: 'Initiative', derived: 'mod(dex)', format: 'signed', glossary: 'Initiative' },
        /* Mit Übung und Expertise in Perception (T-275, Punkt 5): dieselbe
           Rechnung wie der Bogen (`checkBonus`). */
        passivePerception: { type: 'number', title: 'Passive perception', derived: '10+check(wis.Perception)' },
      },
    },
  },

  /**
   * Was der Statblock **selbst** festhält: Regelwerk, Grösse, Art,
   * Gesinnung, Panzerung, Trefferpunkte, Bewegung, Herausforderung,
   * Übungsbonus, Rolle, Sinne und die drei Widerstandsfelder.
   *
   * `system` war Pflicht, solange die Karte nur am Statblock hing. Als
   * geteilte Karte hiesse Pflicht: jede Kreatur, die ihre Zahlen borgt,
   * müsste trotzdem ein Regelwerk angeben. Statt der Pflicht steht ein
   * Vorgabewert.
   */
  StatblockCore: {
    schema: {
      type: 'object',
      properties: {
        system: { type: 'string', suggest: true, title: 'System', default: 'dnd5e' },
        /* Englisch wie das Regelwerk (E3), und eine Zeile, weil die
           Abstammung dieselbe Liste nennt (M5). */
        size: { type: 'string', title: 'Size', enumRef: 'Size' },
        /* Hiess `kind` und stand in der verlinkten Gruppe neben
           `Creature.kind` — zwei Felder „Kind", die nichts miteinander zu
           tun haben: dort die Sorte (npc, companion), hier der Kreaturentyp
           (Schleim, Untoter). Jetzt heisst es, was es ist (Abgleich A10,
           7.10.). Wanderung: `prototype/migration/statblock-creaturetype.mjs`. */
        creatureType: { type: 'string', suggest: true, title: 'Creature type' },
        alignment: { type: 'string', suggest: true, title: 'Alignment' },
        ac: { type: 'number', title: 'Armour class', glossary: 'Armor Class' },
        acNote: { type: 'string', title: 'AC note' },
        hp: { type: 'number', title: 'Hit points', glossary: 'Hit points' },
        hpFormula: { type: 'string', title: 'Hit dice' },
        /* `unit` ist das Ausgangsmass: die Einheit der Zahlen, die keine
           nennen. „40 ft, climb 20 ft" sagt es selbst, „40" nicht. */
        speed: { type: 'string', format: 'measure', unit: 'ft', title: 'Speed', glossary: 'Speed' },
        cr: { type: 'string', title: 'Challenge rating' },
        prof: { type: 'number', title: 'Proficiency bonus', glossary: 'Proficiency bonus' },
        /* **Das Zusatzquadrat im Tragraster** (REQ-215, D54): gerechnet
           am Statblock, der es liest, wie ein Angriff seinen Treffer aus
           Attribut und Übung rechnet — darum ein Feld mit Rechnung und
           keine Einstellung: es steht dort, wo seine Nachbarn stehen, und
           der Bogen zeigt die Zahl. Die Spanne sagt, wie weit das Quadrat
           auf dem Blatt reicht; das Inventar klemmt darauf. */
        carryExtra: { type: 'number', title: 'Extra carry square', derived: 'mod(str)', min: 0, max: 5 },
        combatRole: { type: 'string', suggest: true, title: 'Combat role', description: 'Its job in a fight — brute, skirmisher, controller, leader. Free text; the list suggests what other statblocks use.' },
        senses: { type: 'string', title: 'Senses' },
        /* `languages`, `saves` und `skills` standen hier als freier Text
           und zugleich als Listen an `Proficiencies` — dieselbe Sache
           zweimal, einmal zum Rechnen und einmal zum Lesen. Die Listen
           gewinnen: darauf rechnet der Bogen, und seit M5 nimmt der
           Statblock `Proficiencies` selbst dazu. Welche Sprachen, steht
           dort (aus den `Language`-Artikeln); was keine Sprache ist —
           „telepathy 120 ft.", „understands Common but can't speak",
           „any four languages" —, steht hier als Satz. */
        languageNote: { type: 'string', title: 'Languages, besides' },
        /* Die drei Schadensfelder bleiben Sätze: „bludgeoning, piercing,
           and slashing from nonmagical attacks" ist keine Liste von Arten. */
        resistances: { type: 'string', title: 'Resistances', glossary: 'Damage resistance' },
        vulnerabilities: { type: 'string', title: 'Vulnerabilities', glossary: 'Damage vulnerability' },
        immunities: { type: 'string', title: 'Immunities', glossary: 'Damage immunity' },
        /* **Zustandsimmunitäten zeigen auf Zustände** (M5, T-078): die Ids
           der `Condition`-Artikel, wie `Vitals.conditions`. Als Namen
           (D50) hielten sie den Stand vom Tag des Eintrags — ein
           umbenannter Zustand liess die Immunität auf nichts zeigen. Was
           kein Zustandsartikel ist („Disease"), steht als Notiz. */
        conditionImmunities: {
          type: 'array', format: 'link', title: 'Condition immunities',
          items: { type: 'string' },
          target: { interfaces: ['Condition'] },
        },
        /* Wie viele Legendäre Aktionen je Runde; die Aktionen selbst sind
           `Action`-Artikel mit der Aktionsart „Legendary Action" über
           `composedOf`. */
        legendaryActions: { type: 'number', min: 1, title: 'Legendary actions per round' },
        /* Neuere Statblöcke haben im Lair mehr („3 (4 in Lair)", T-437).
           Leer heisst: im Lair gleich viele. */
        legendaryActionsLair: { type: 'number', min: 1, title: 'Legendary actions in lair' },
        /* **Boni, die nicht aus Übung und Übungsbonus folgen** — bei Monstern
           häufig: der Goblin hat Heimlichkeit +6, wo DEX und Übung +4 ergäben.
           `{ "Stealth": 6, "dex": 4 }`: Fertigkeit oder Attribut (für den
           Rettungswurf) auf den ganzen Bonus. Was hier nicht steht, rechnet
           der Bogen. */
        bonuses: { type: 'object', title: 'Fixed bonuses' },
        /* **Ein eigener Übungsbonus für Rettungswürfe** (T-497): manche
           Statblöcke (Gefolge, Begleiter aus MCDM-Büchern) nennen für
           Rettungswürfe einen anderen Bonus als für Angriffe und
           Fertigkeiten. Leer heisst: der Übungsbonus. Eine feste Zahl je
           Wurf steht weiter unter `bonuses`. */
        saveProf: {
          type: 'number', title: 'Saving throw proficiency', format: 'signed',
          description: 'Added to proficient saving throws instead of the proficiency bonus, when the statblock names a different one. Empty: the proficiency bonus.',
          glossary: 'Saving throw',
        },
        /* **Minion** (T-497, Flee, Mortals!): stirbt an jedem Treffer und
           handelt mit seinesgleichen — beim Kampfstart würfeln Minions
           derselben Vorlage eine Initiative (`startEncounter`), der Schaden
           im Tracker setzt sie auf 0 und nennt den Überschuss, wenn die
           Kampagne „Overkill" spielt. Ein Wahrheitswert und kein Wort an
           `combatRole`: die Laufzeit liest ihn. */
        minion: {
          type: 'boolean', title: 'Minion',
          description: 'Dies to any damage from an attack or failed save, and takes its turn together with the other minions of its kind.',
          glossary: 'Minion',
        },
        /* **Gefolge und Begleiter** (T-497): Werte, die mit der Stufe des
           Gefolgsmanns oder dem Übungsbonus seines Anführers wachsen. Die
           Stufe und der Anführer stehen an der Kante `follows` der
           Kreatur; gerechnet wird beim Lesen (D8, `followerStats`). */
        primaryAbility: {
          type: 'string', title: 'Primary ability', enumRef: 'Ability',
          description: 'The ability a retainer is built around; attacks with the ability “primary” use it.',
        },
        pbFrom: {
          type: 'string', title: 'Proficiency bonus from', enum: ['leader', 'level'],
          description: 'Where the proficiency bonus comes from, instead of the number above: the leader it follows (a mount or companion), or its own level on the “follows” edge (a retainer).',
          glossary: 'Proficiency bonus',
        },
        addPb: {
          type: 'array', title: 'Adds the proficiency bonus to', items: { type: 'string' },
          enum: ['ac', 'damage', 'dc', 'hp'],
          description: 'Values written as “+ PB” in the book: armour class, the damage of its attacks, the save DCs of its actions, its hit points.',
        },
        hpPerLevel: {
          type: 'number', min: 0, title: 'Hit points per level',
          description: 'Added once per level of the follower to the hit points above.',
        },
        tempHpPerLevel: {
          type: 'number', min: 0, title: 'Temporary hit points per level',
          description: 'Temporary hit points it gains, per level of the follower — say in the text when.',
          glossary: 'Temporary hit points',
        },
        /* Das Bild auf der Karte. Ein Asset und keine URL: die Bilder von
           5e.tools kommen nicht herein (E5). */
        token: { type: 'string', format: 'asset', title: 'Token', target: { where: { component: 'Asset', property: 'kind', value: 'token' } } },
      },
    },
  },

  /* **`kind` ist nur noch für Regeln ohne Träger.** Zustand, Aktion, Merkmal,
     Talent und Fertigkeit sind eigene Arten (D48): ein Zauber braucht kein
     zweites Wort für das, was sein Typ schon sagt, und darum ist `kind` auch
     nicht mehr Pflicht. Die Wörter stehen als Aufzählungszeile `RuleKind`. */
  RuleInfo: {
    schema: {
      type: 'object',
      properties: {
        kind: { type: 'string', title: 'Rule kind', enumRef: 'RuleKind' },
        /* Ob der Name dieser Regel im Fliesstext erkannt werden darf
           (REQ-175). Ein falscher Treffer kostet mehr Vertrauen, als zehn
           richtige einbringen — deshalb lässt er sich hier abschalten. */
        autolink: { type: 'boolean', title: 'Spot it in prose', default: true, facet: false },
        /* **Regeln als Artikel** (T-270, E-102 a): ein Artikel steht für ein
           System (`kind: system`, z. B. inventory), eine Regel darin
           (`kind: rule`, z. B. craftFailure) oder eine Option dieser Regel
           (`kind: option`, z. B. materialsLost); `partOf` hängt die Option
           an die Regel und die Regel an das System. `key` sagt der Laufzeit,
           welche es ist — der Name darf sich ändern, der Schlüssel nicht. */
        key: {
          type: 'string',
          title: 'Runtime key',
          facet: false,
          description:
            'Which system, rule or option of the app this article stands for, such as inventory, craftFailure or materialsLost. Rules & options and the rule builder find the article by it; the name may change.',
        },
        /* Der Graph des Regel-Builders (Auslöser → Bedingung → Folge) am
           Artikel der Regel — wie die Formen eines Boards an ihm selbst. */
        graph: {
          type: 'object',
          title: 'Rule graph',
          facet: false,
          description: 'The nodes and connections of this rule in the rule builder: triggers, conditions and outcomes.',
        },
      },
    },
  },

  /**
   * **Ein Zustand, den man hat** (D48). Eine Kreatur bekommt ihn zugewiesen
   * (`Vitals.conditions`, `participates.conditions`) — das verlangt eine
   * Art, denn die Prüfung hält, was ein Verweisfeld nennt, und ein Filter
   * schlüge bloss vor.
   *
   * **Stufen sind eigene Zustände:** „Exhaustion 3" ist ein Artikel mit
   * `stage: 3` und der Kante `stageOf` auf den Grundzustand „Exhaustion".
   * Die Zustandsliste hält **höchstens eine Stufe je Grundzustand**; ändert
   * sich die Stufe, wird der Zustand ersetzt, nicht gezählt. Deshalb gibt es
   * `Vitals.exhaustion` nicht mehr — dieselbe Zahl an zwei Stellen läuft
   * auseinander.
   */
  ConditionInfo: {
    schema: {
      type: 'object',
      properties: {
        kind: {
          type: 'string',
          title: 'Condition kind',
          enum: ['condition', 'status'],
          default: 'condition',
        },
        /* Nur an einer Stufe gesetzt; der Grundzustand hat keine. */
        stage: { type: 'number', min: 1, title: 'Stage' },
        /* Wie er endet. `longRestStep` senkt um **eine Stufe** (ersetzen:
           gleicher `stageOf`, `stage − 1`); `save` heisst, ein Wurf löst ihn. */
        recovery: {
          type: 'string',
          title: 'Recovery',
          enum: ['none', 'shortRest', 'longRest', 'longRestStep', 'save', 'special'],
        },
      },
    },
  },

  /**
   * Eine Krankheit *hat* man, also ist sie zuweisbar wie ein Zustand und
   * erbt `Condition`; sie trägt eigene Felder. Stadien laufen über
   * `stageOf`, Spielarten über `variantOf`.
   */
  DiseaseInfo: {
    schema: {
      type: 'object',
      properties: {
        /* Frei: mundane, magical, … — eine neue Sorte ist ein Eintrag. */
        kind: { type: 'string', suggest: true, title: 'Disease kind' },
        save: { type: 'string', title: 'Saving throw', enumRef: 'Ability' },
        dc: { type: 'number', min: 1, max: 30, title: 'Save DC' },
        incubation: { type: 'string', title: 'Incubation' },
        transmission: { type: 'string', title: 'Transmission' },
      },
    },
  },

  /**
   * Aktionsart: Action, Bonus Action, Reaction, Movement, Legendary Action …
   * Vier Stellen verlangen sie als Art: `Action.actionType`, die Wirkzeit
   * eines Zaubers, die Einschränkungen eines Zustands (`affects`) und
   * später die Zonen im Inventar (heute die Zeile `DrawTime`).
   */
  ActionTypeInfo: {
    schema: {
      type: 'object',
      properties: {
        per: { type: 'string', title: 'Per', enum: ['turn', 'round'] },
        count: { type: 'number', min: 1, title: 'How often' },
      },
    },
  },

  /**
   * Eine Aktion: Dodge, Dash, und jede Aktion eines Statblocks. Die Art der
   * Aktion ist Pflicht und ein Verweis.
   *
   * **Ein Angriff trägt, worauf er rechnet** (P4, D51): Sorte, Attribut,
   * Reichweite, Würfel und Schadensart stehen als Felder und nicht nur im
   * Satz „{@hit 4} to hit, reach 5 ft." — dann kann die Initiative damit
   * würfeln, statt Text zu lesen. Trefferbonus und Schaden rechnet der
   * Statblock, der ihn benutzt; der Text sagt nur noch, was die Felder
   * nicht sagen.
   */
  ActionInfo: {
    schema: {
      type: 'object',
      required: ['actionType'],
      properties: {
        actionType: {
          type: 'string',
          format: 'link',
          title: 'Action type',
          target: { interfaces: ['ActionType'] },
        },
        recharge: { type: 'string', title: 'Recharge' },
        uses: { type: 'string', title: 'Uses' },
        /* Welche Sorte Angriff — mehrere, wenn ein Dolch geworfen und
           gestochen wird (5e.tools `{@atk mw,rw}`). Leer: kein Angriff. */
        attack: {
          type: 'array',
          title: 'Attack',
          items: { type: 'string' },
          enum: ['melee weapon', 'ranged weapon', 'melee spell', 'ranged spell'],
        },
        /* **Gerechnet am Statblock, nicht gegeben** (D51): ein Biss ist
           ein Artikel für alle, die beissen, und die Zahlen gehören dem,
           der beisst — Übung und Attribut stehen am Statblock. Hier steht,
           worauf gerechnet wird; was ein Statblock anders macht, steht an
           seiner Kante `composedOf` (`attackNumbers` im Modell).
           `finesse` nimmt das bessere von STR und DEX, `spell` das
           Zauberattribut; leer heisst Nahkampf STR, Fernkampf DEX. */
        ability: {
          type: 'string',
          title: 'Ability',
          enum: ['str', 'dex', 'con', 'int', 'wis', 'cha', 'finesse', 'spell', 'primary'],
        },
        toHitBonus: { type: 'number', title: 'To-hit bonus', format: 'signed' },
        reach: { type: 'number', min: 0, unit: 'ft', title: 'Reach' },
        /* „80/320": normal und weit, wie an der Waffe. */
        range: { type: 'string', format: 'measure', unit: 'ft', title: 'Range' },
        target: { type: 'string', title: 'Target' },
        /* Die Würfel ohne Modifikator (`2d4`) — der kommt vom Statblock. */
        damageDice: { type: 'string', title: 'Damage dice' },
        damageBonus: { type: 'number', title: 'Damage bonus', format: 'signed' },
        damageType: { type: 'string', title: 'Damage type', enumRef: 'DamageType' },
        /* Zusatzschaden („plus 7 (2d6) poison damage"): ein zweiter Wurf
           ohne Modifikator, mitgewürfelt. */
        extraDamageDice: { type: 'string', title: 'Extra damage dice' },
        extraDamageType: { type: 'string', title: 'Extra damage type', enumRef: 'DamageType' },
        /* **Ein Rettungswurf mit SG** (T-497): der Statblock rechnet ihn
           nicht, er steht im Buch — aber „+ PB" eines Begleiters kommt
           dazu (`Statblock.addPb`). */
        saveDc: { type: 'number', min: 1, title: 'Save DC', description: 'The DC of the saving throw this action asks for, as the book prints it.' },
        saveAbility: { type: 'string', title: 'Save ability', enumRef: 'Ability' },
        /* **Villain Actions** (T-497, MCDM): je Runde eine, in der
           Reihenfolge des Buchs; der Bogen ordnet danach. Die Aktionsart
           ist ein Artikel wie jede andere, hier steht nur die Runde. */
        round: {
          type: 'number', min: 1, max: 10, title: 'Round',
          description: 'For actions used once in a set round, such as villain actions: the round (1, 2, 3 …). The statblock lists them in this order.',
          glossary: 'Villain action',
        },
      },
    },
  },

  /**
   * Merkmal — alles Dauerhafte: Klassen-, Volks-, Monstermerkmal,
   * Regionaleffekt. Dieselbe Sache an verschiedenen Trägern; welcher Träger,
   * sagen Kanten (`composedOf` am Statblock, `grants` von Klasse,
   * Abstammung, Hintergrund).
   *
   * **Die Stufe steht an der Kante** (`grants.props.level`, D50), nicht
   * hier: „Ability Score Improvement" kommt beim Kämpfer auf Stufe 4, 6, 8
   * … — ein Artikel, sieben Kanten. Ein Feld `level` am Merkmal hätte eine
   * davon gewählt und die anderen verschwiegen.
   */
  FeatureInfo: {
    schema: {
      type: 'object',
      properties: {
        featureType: { type: 'string', suggest: true, title: 'Feature type' },
      },
    },
  },

  /**
   * **Gegenstandsmerkmal** (T-324, E-163): was an einen Gegenstand kommt,
   * ohne selbst einer zu sein — eine Waffeneigenschaft (Finesse,
   * Versatile) wie eine Variante (+1 Weapon, Silvered). Gemeinsam ist
   * ihnen, **woran** sie passen, **wie** sie den Namen ändern, **was** sie
   * am Preis tun und was sie am Bogen bewirken; die Werte des Einzelfalls
   * (Versatile 1d10, Thrown 20/60) stehen an der Kante, nicht hier.
   */
  ItemFeatureInfo: {
    schema: {
      type: 'object',
      properties: {
        /* **Woran es passt** („+1 Weapon" an jede Waffe): Wörter wie
           `weapon`, `armor`, `sword` oder Paare wie `weaponCategory:martial`
           (`enhancementFits`). Leer: an jeden Gegenstand. */
        appliesTo: {
          type: 'array',
          title: 'Applies to',
          items: { type: 'string' },
          description: 'Words (weapon, armor, sword) or pairs (weaponCategory:martial) an item must match; one is enough. Empty: any item.',
        },
        /* Wie das Stück dann heisst und was es kostet, wird beim Lesen
           gerechnet (`enhanceItem`, D8) — hier steht nur die Regel. */
        namePrefix: {
          type: 'string',
          title: 'Name prefix',
          description: 'Put in front of the base item\'s name on a piece with this feature, such as "+1 " or "Silvered ".',
        },
        nameSuffix: {
          type: 'string',
          title: 'Name suffix',
          description: 'Put after the base item\'s name on a piece with this feature, such as " of Warning".',
        },
        priceAdd: {
          type: 'number',
          min: 0,
          title: 'Surcharge in copper',
          description: 'What this feature adds to the base item\'s price, in copper.',
        },
        priceMult: {
          type: 'number',
          min: 0,
          title: 'Price factor',
          description: 'Multiplies the base item\'s price, before surcharges are added (2 doubles it).',
        },
        /* **Was es am Bogen bewirkt** (E-163): der Bogen fragte „heisst die
           Eigenschaft two-handed?" (T-244, PR #359). Jetzt sagt es das
           Merkmal selbst, und eine Hausregel-Eigenschaft „Long Grip" darf
           zweihändig sein, ohne so zu heissen. */
        mechanics: {
          type: 'array',
          title: 'On the sheet',
          items: { type: 'string' },
          enum: ['two-handed', 'versatile', 'light', 'finesse'],
          description: 'What the sheet does with it: two-handed takes both hands, versatile uses the two-handed damage when gripped in both, light allows a second weapon in the off hand, finesse lets Dexterity attack (and Sneak Attack).',
        },
      },
    },
  },

  /**
   * **Ein Enhancement** (T-300, T-324): +1 Weapon, Silvered, Adamantine —
   * ein Merkmal, das am Stück Seltenheit und Boni dazugibt. Die Felder
   * heissen wie am Gegenstand, stehen aber in der eigenen Karte: am Dolch
   * ist `bonusWeapon` seiner, am Enhancement das, was es jedem Stück gibt.
   */
  EnhancementInfo: {
    schema: {
      type: 'object',
      properties: {
        rarity: { type: 'string', title: 'Rarity', enumRef: 'Item.rarity' },
        attunement: { type: 'boolean', title: 'Requires attunement', glossary: 'Attunement' },
        attunementNote: { type: 'string', title: 'Attunement by' },
        bonusWeapon: { type: 'number', title: 'Attack and damage bonus', format: 'signed' },
        bonusAc: { type: 'number', title: 'AC bonus', format: 'signed' },
        bonusSpellAttack: { type: 'number', title: 'Spell attack bonus', format: 'signed' },
        bonusSave: { type: 'number', title: 'Saving throw bonus', format: 'signed' },
      },
    },
  },

  /** Finesse, Versatile, Heavy — `hasProperty` verlangt eine Art. */
  ItemPropertyInfo: {
    schema: {
      type: 'object',
      properties: {
        abbreviation: { type: 'string', title: 'Abbreviation' },
      },
    },
  },

  /**
   * **Ein Zauber (M2)** — eine Regel mit eigenen Feldern, darum eine Art
   * unter `Rule`. Wer ihn kann, steht nicht hier, sondern an der Kante
   * `casts` vom Wirkenden: derselbe Feuerball ist bei der Magierin
   * vorbereitet und im Stab drei Ladungen wert.
   *
   * **Die Wirkzeit nennt ihre Aktionsart.** Bei Aktion, Bonusaktion und
   * Reaktion zeigt `castingAction` auf den `ActionType` (D48) — dieselbe
   * Art, die eine Aktion nennt und ein Zustand einschränkt; „1 bonus
   * action" als Wort wäre die dritte Schreibweise derselben Sache. Längere
   * Wirkzeiten sind eine Zahl mit `castingUnit` (10 minutes, 8 hours).
   *
   * **Welche Zustände er bewirkt**, steht nicht als Feld da, sondern als
   * Kante `affects` (`effect: imposes`) auf die `Condition`: genau das sagt
   * die Kante schon zwischen zwei Regeln, und ein Feld daneben wäre die
   * zweite Antwort (D49).
   */
  SpellInfo: {
    schema: {
      type: 'object',
      properties: {
        /* 0 ist ein Zaubertrick: eine Stufe, kein eigenes Feld. */
        level: { type: 'number', min: 0, max: 9, title: 'Spell level' },
        school: {
          type: 'string',
          title: 'School',
          enum: [
            'abjuration', 'conjuration', 'divination', 'enchantment',
            'evocation', 'illusion', 'necromancy', 'transmutation',
          ],
        },
        castingTime: { type: 'number', min: 1, title: 'Casting time', default: 1 },
        castingAction: {
          type: 'string',
          format: 'link',
          title: 'Cast as',
          target: { interfaces: ['ActionType'] },
        },
        castingUnit: { type: 'string', title: 'Casting unit', enum: ['minute', 'hour'] },
        /* Wann eine Reaktion ausgelöst wird: „when you see a creature …". */
        castingCondition: { type: 'string', title: 'Reaction trigger' },
        /* **Die Reichweite ist eine Zahl in Fuss** und eine Form: `point`
           mit 150 ist „150 feet", `cone` mit 15 ist „Self (15-foot cone)",
           `touch` und `self` brauchen keine Zahl. */
        rangeKind: {
          type: 'string',
          title: 'Range kind',
          enum: [
            'point', 'touch', 'self', 'sight', 'unlimited', 'special',
            'radius', 'sphere', 'cone', 'line', 'cube', 'cylinder', 'hemisphere', 'emanation',
          ],
        },
        range: { type: 'number', min: 0, unit: 'ft', title: 'Range' },
        components: {
          type: 'array',
          title: 'Components',
          items: { type: 'string' },
          enum: ['v', 's', 'm'],
        },
        material: { type: 'string', title: 'Material' },
        /* In Kupfer wie `Item.copperPrice`: eine Währung, eine Zahl. */
        materialCost: { type: 'number', min: 0, title: 'Material cost in copper' },
        materialConsumed: { type: 'boolean', title: 'Material consumed' },
        duration: {
          type: 'string',
          title: 'Duration',
          enum: ['instant', 'timed', 'permanent', 'special'],
          default: 'instant',
        },
        durationAmount: { type: 'number', min: 1, title: 'Lasts' },
        durationUnit: {
          type: 'string',
          title: 'Duration unit',
          enum: ['round', 'minute', 'hour', 'day'],
        },
        concentration: { type: 'boolean', title: 'Concentration', glossary: 'Concentration' },
        ritual: { type: 'boolean', title: 'Ritual', glossary: 'Ritual' },
        /* „At Higher Levels" — ein langer Text, denn er trägt Würfel
           (`{{1d6}}`) wie der Haupttext. */
        higherLevels: { type: 'string', format: 'long', title: 'At higher levels' },
        /* Ein Rettungswurf, selten zwei (5e.tools führt eine Liste). */
        save: { type: 'array', title: 'Saving throw', items: { type: 'string' }, enumRef: 'Ability' },
        attack: { type: 'string', title: 'Spell attack', enum: ['melee', 'ranged'] },
        damageTypes: { type: 'array', title: 'Damage types', items: { type: 'string' }, enumRef: 'DamageType' },
      },
    },
  },

  /**
   * **Zauberwirken am Statblock (M2).** Was gegeben ist, steht hier:
   * welches Attribut, welche Zauberstufe, wie viele Plätze je Grad. **SG und
   * Angriffsbonus werden gerechnet** (D8) — `8+prof+modOf(spellAbility)`
   * liest `prof` aus derselben Karte und den Wert aus `Abilities`, weil
   * eine Rechnung erst die eigene Karte und dann den Artikel fragt. Was
   * davon am Tisch verbraucht ist, steht am Stand (`Vitals.slotsUsed`),
   * nicht hier: der Statblock ist die Festlegung.
   *
   * Welche Zauber, steht an den Kanten `casts` — mit `mode` (vorbereitet,
   * bekannt, angeboren) und `uses` („1/day").
   */
  Spellcasting: {
    schema: {
      type: 'object',
      properties: {
        spellAbility: { type: 'string', title: 'Spellcasting ability', enumRef: 'Ability' },
        casterLevel: { type: 'number', min: 1, max: 20, title: 'Caster level' },
        /* Ein Eintrag je Grad, der erste ist der 1. Grad: `[4, 3, 2]`. */
        spellSlots: { type: 'array', title: 'Spell slots by level', items: { type: 'number' } },
        spellDc: {
          type: 'number',
          title: 'Spell save DC',
          derived: '8+prof+modOf(spellAbility)',
        },
        spellAttack: {
          type: 'number',
          title: 'Spell attack',
          derived: 'prof+modOf(spellAbility)',
          format: 'signed',
        },
      },
    },
  },

  FeatInfo: {
    schema: {
      type: 'object',
      properties: {
        /* Ein Satz („level 4, STR 13"), als Facette zerlegt (T-180,
           `parseRequirement`) — Grundlage für „usable by". */
        prerequisite: { type: 'string', title: 'Prerequisite', facet: { as: 'requirement' } },
        repeatable: { type: 'boolean', title: 'May be taken again', default: false },
      },
    },
  },

  /**
   * **Eine Sprache (M6).** Sie stand als Wort in einer Aufzählungszeile;
   * jetzt trägt sie, was 5e.tools von ihr weiss: Sorte, Schrift, wer sie
   * spricht. Wer sie kann, steht in `Proficiencies.proficient`.
   */
  LanguageInfo: {
    schema: {
      type: 'object',
      properties: {
        languageType: {
          type: 'string',
          title: 'Language type',
          enum: ['standard', 'exotic', 'rare', 'secret'],
        },
        script: { type: 'string', suggest: true, title: 'Script' },
        typicalSpeakers: { type: 'string', title: 'Typical speakers' },
      },
    },
  },

  /**
   * **Ein Verfahren für die sechs Attributswerte** (REQ-238, E-016 a):
   * Daten und kein Code — die Leitung legt je Verfahren einen Artikel an,
   * die Kampagne nennt die erlaubten (`allowsMethod`).
   *
   * `method` sagt die Art: `array` verteilt eine feste Reihe (`scores`,
   * 15/14/13/12/10/8), `pointBuy` kauft mit einem Budget (`budget`) nach
   * einer Kostentabelle (`costs`, `{"8": 0, "15": 9}` — welche Werte es
   * gibt, sagen ihre Schlüssel), `roll` würfelt `count` Mal den Ausdruck
   * `dice` (`4d6kh3`). `scope` sagt, für wen gewürfelt wird: je Figur oder
   * **einmal für die Gruppe** — dann verteilt jede Figur der Gruppe
   * dieselben Werte selbst (der Gruppenpool, `abilityPool`).
   */
  AbilityMethodInfo: {
    schema: {
      type: 'object',
      required: ['method'],
      properties: {
        method: { type: 'string', title: 'Method', enum: ['array', 'pointBuy', 'roll'], default: 'array' },
        scores: { type: 'array', items: { type: 'number' }, title: 'Scores to assign' },
        budget: { type: 'number', min: 0, title: 'Point budget' },
        costs: { type: 'object', title: 'Cost per score' },
        dice: { type: 'string', title: 'Dice per score' },
        count: { type: 'number', min: 1, max: 12, title: 'Scores rolled', default: 6 },
        scope: { type: 'string', title: 'Rolled for', enum: ['character', 'party'], default: 'character' },
        /* T-491: Instanz einer Vorgabe und Zuschläge je Figur (der Gruppenpool). */
        template: {
          type: 'string',
          title: 'Based on',
          enum: ['standard-array', 'point-buy', 'roll', 'group-pool'],
          description: 'The built-in method this one is an instance of. Whatever this article leaves empty comes from it; set only what differs, such as the scores your table rolled.',
        },
        adjustments: {
          type: 'object',
          title: 'Adjustments per character',
          description: 'Named bonuses or penalties a character may take on top of the scores, such as {"Best rolls": 1, "Worst rolls": -1}. In the character builder the player picks the one that applies and the ability it goes to.',
        },
      },
    },
  },

  /**
   * **Ein Verfahren für die Startausrüstung** (REQ-250, T-096): Daten wie
   * die Attributsverfahren (E-016 a) — die Leitung legt je Verfahren einen
   * Artikel an, die Kampagne nennt die erlaubten (`allowsEquipment`).
   *
   * `method` sagt die Art: `rules` gibt, was Klasse und Hintergrund geben
   * (das Feste und die gewählten Varianten), `gold` einen Betrag zum
   * Einkaufen — `gold` fest (`100`) oder gewürfelt (`5d4×10`), leer das
   * Startgold der Klasse —, `free` ein Budget (`budget`, gp; leer: ohne
   * Grenze). Für `gold` und `free` gelten die Grenzen: `magic` sagt je
   * Seltenheit, wie viele magische Gegenstände es höchstens sein dürfen
   * (`{"uncommon": 1}`; was fehlt, heisst keiner, und ohne Angabe nur, was
   * einen Preis hat), `itemTypes` nennt die erlaubten Gegenstandsarten.
   */
  EquipmentMethodInfo: {
    schema: {
      type: 'object',
      required: ['method'],
      properties: {
        method: { type: 'string', title: 'Method', enum: ['rules', 'gold', 'free'], default: 'rules' },
        gold: { type: 'string', title: 'Gold (gp, fixed or rolled)' },
        budget: { type: 'number', min: 0, title: 'Budget (gp)' },
        magic: { type: 'object', title: 'Magic items per rarity' },
        itemTypes: { type: 'array', items: { type: 'string' }, enumRef: 'Item.itemType', title: 'Allowed item types' },
      },
    },
  },

  /**
   * **Was zu wählen ist** (REQ-238, E-015 a): je Eintrag eine Wahl — was
   * (`kind`), wie viele (`count`), woraus (`from`), ab welcher Stufe
   * (`level`). Klasse, Unterklasse, Abstammung, Hintergrund und Talent
   * nehmen es dazu. Was fest gewährt wird, steht nicht hier: Übungen in
   * `Proficiencies`, Merkmale an `grants`, Attributsboni der Abstammung in
   * `abilityBonus`.
   *
   * Es hiess `ProficiencyChoice` und trug genau **eine** Wahl
   * (`chooseFrom`, `chooseCount`, `chooseNote`); jede weitere — „+1 auf
   * zwei Attribute", Ausrüstung (a) oder (b), ein Talent — war ein Satz im
   * Text, aus dem kein Assistent einen Schritt bauen kann. Die Antworten
   * stehen an der Figur, an der Kante `chose`, je `id` (`choices.ts`).
   *
   * `from` ist eine von drei Formen: `values` (Namen aus Listen wie bei
   * den Übungen, `enumRef` nennt die Listen), Artikel (`interfaces` mit
   * den Filtern von `LinkTarget`, dazu `edge`: nur Unterklassen dieser
   * Klasse) oder `options` (`[{key, label}]`, die Ausrüstung a/b). Ohne
   * `from` ist die Wahl frei, und `note` sagt, was gemeint ist.
   */
  Choices: {
    schema: {
      type: 'object',
      properties: {
        choices: {
          type: 'array',
          many: true,
          title: 'Choices',
          items: { type: 'object' },
          entry: {
            type: 'object',
            required: ['id', 'kind'],
            properties: {
              id: { type: 'string', title: 'Id' },
              kind: {
                type: 'string',
                title: 'Kind',
                /* `option`: benannte Möglichkeiten, die nur steuern, welche
                   Wahlen dahinter gelten (Steigerung oder Talent, T-107). */
                enum: ['proficiency', 'ability', 'feat', 'spell', 'equipment', 'feature', 'subclass', 'option'],
              },
              level: { type: 'number', min: 1, max: 20, title: 'From level' },
              /* Nur für die erste Klasse einer Figur (`start`: Fertigkeiten,
                 Ausrüstung) oder nur beim Einstieg als weitere
                 (`multiclass`). Ohne Angabe: immer. */
              when: { type: 'string', title: 'Only when', enum: ['start', 'multiclass'] },
              from: { type: 'object', title: 'Choose from' },
              count: { type: 'number', min: 1, title: 'How many' },
              /* Bei `ability`: der Bonus je Wahl, +2 und +1 heisst [2, 1]. */
              bonus: { type: 'array', items: { type: 'number' }, title: 'Bonus per pick' },
              /* Derselbe Wert darf mehrmals gewählt werden: +1 auf zwei
                 Attribute, dasselbe zweimal heisst +2 (T-107). */
              repeat: { type: 'boolean', title: 'Same pick more than once' },
              /* Gilt nur, wenn eine Wahl davor an derselben Quelle diesen
                 Wert trägt: `{choice: 'improvement', pick: 'feat'}`. */
              onlyIf: { type: 'object', title: 'Only if' },
              /* Gilt, bis jemand anders antwortet. */
              default: { type: 'array', items: { type: 'string' }, title: 'Default' },
              /* Bei `spell` (T-309): mit welchem Attribut der gewählte Zauber
                 wirkt (sonst das der Quelle) und wie er gilt. */
              ability: { type: 'string', title: 'Spellcasting ability', enumRef: 'Ability' },
              mode: { type: 'string', title: 'How it is cast', enum: ['prepared', 'known', 'innate'] },
              /* Bei Expertise (T-303): `false` hebt auf, dass nur Geübtes
                 gewählt werden darf. Ohne Angabe verlangt sie die Übung. */
              needsProficiency: { type: 'boolean', title: 'Needs proficiency' },
              note: { type: 'string', title: 'Note' },
            },
          },
        },
      },
    },
  },

  /**
   * **Was ein Artikel an der Figur verändert** (REQ-238, REQ-063, E-025 a):
   * je Eintrag eine Wirkung — welches Ziel (`target`), welche Art (`op`),
   * welcher Wert (`value`), unter welcher Bedingung (`when`). Handschuhe
   * der Ogerstärke sind `{target: 'ability.str', op: 'set', value: 19}`,
   * ein Feuerring `{target: 'resist', op: 'grant', value: 'fire'}`.
   *
   * Dieselbe Form wie `Choices`, damit Gegenstand, Klasse, Abstammung und
   * Talent eine Rechnung teilen (`effectsAt`, beim Lesen, D8): abgelegte
   * Handschuhe nehmen die 19 sofort wieder weg. Eine neue Wirkungsart ist
   * ein neuer `target`-Wert und kein neues Feld — darum ist `target` frei.
   *
   * `op`: `add` zählt dazu, `set` setzt (bei Attributen nur, wenn es höher
   * ist; beim kritischen Treffer gilt die kleinste Schwelle), `grant`
   * gewährt ein Wort (Resistenz, Immunität; `advantage`/`disadvantage` an
   * `attack` und `attacked`, nach Abstand an `attacked.near` und
   * `attacked.far` — Prone, T-351), `limit` deckelt (ein gepacktes Ziel hat
   * Tempo höchstens 0, T-275). `when`: `worn` (getragen oder
   * in der Hand), `attuned` (eingestimmt **und** getragen), `carried`
   * (irgendwo dabei, nicht zu Hause und nicht am Boden), `self` (eine
   * Eigenschaft des Gegenstands selbst, die keiner Figur zugerechnet
   * wird: der Waffenbonus, das Fassungsvermögen). Ohne Angabe: eingestimmt,
   * wenn der Gegenstand Einstimmung verlangt, sonst getragen.
   */
  Effects: {
    schema: {
      type: 'object',
      properties: {
        effects: {
          type: 'array',
          many: true,
          title: 'Effects',
          /* Als Facette: Ziel und Art je Eintrag (T-180, `effectKeys`). */
          facet: { as: 'effect' },
          items: { type: 'object' },
          entry: {
            type: 'object',
            required: ['id', 'target', 'op'],
            properties: {
              id: { type: 'string', title: 'Id' },
              /* `ability.str`, `ac`, `ac.base` (Formel, T-355), `speed.walk`, `speed.*`, `spellSaveDc`,
                 `spellAttack`, `save`, `save.dex`, `resist`, `immune`,
                 `vulnerable`, `conditionImmune`, `critThreshold`, `carry`,
                 `capacity`, `weapon`, `weapon.attack`, `weapon.damage`, `spellDamage`,
                 `check`, `prof`, `save.concentration` — frei, siehe `EFFECT_TARGETS`. */
              target: { type: 'string', title: 'Target' },
              op: { type: 'string', title: 'Operation', enum: ['add', 'set', 'grant', 'limit'] },
              /* Eine Zahl (19, +1, 10) oder ein Wort (`fire`, `walk`). */
              value: { type: 'string', title: 'Value' },
              when: { type: 'string', title: 'Applies when', enum: ['worn', 'attuned', 'carried', 'self'] },
              note: { type: 'string', title: 'Note' },
            },
          },
        },
      },
    },
  },

  /**
   * **Eine Klasse (M3).** Was sie festlegt: Trefferwürfel, Hauptattribut,
   * Startausrüstung, die Voraussetzung für den Mehrklassen-Einstieg, wie
   * sie zaubert und wie ihre Unterklassen heissen. Rettungswürfe und
   * Startübungen nimmt sie über `Proficiencies` dazu, was zu wählen ist
   * über `Choices`.
   *
   * **Ihre Merkmale sind Kanten** (`grants` mit Stufe), ihre Stufentabelle
   * (Wutanfälle, Hinterhältiger Angriff, Plätze je Grad) ist ein
   * `Table`-Artikel über `tableFor` — beides stünde sonst als Liste hier,
   * und die Klassentabelle entstünde zweimal.
   */
  ClassInfo: {
    schema: {
      type: 'object',
      properties: {
        hitDie: { type: 'number', min: 4, max: 12, title: 'Hit die' },
        primaryAbility: {
          type: 'array',
          title: 'Primary ability',
          items: { type: 'string' },
          enumRef: 'Ability',
        },
        startingEquipment: { type: 'string', format: 'long', title: 'Starting equipment' },
        /* **Das Startgold** (T-096, REQ-250): ein Würfelausdruck mit
           Faktor (`5d4×10`) oder ein fester Betrag in gp. Das Verfahren
           „Startgold" würfelt ihn, wenn es selbst keinen Betrag nennt. */
        startingGold: { type: 'string', title: 'Starting gold (gp)' },
        /* „STR 13 or DEX 13" — ein Satz; die Regel wertet niemand aus. */
        multiclassRequirement: { type: 'string', title: 'Multiclass requirement', facet: { as: 'requirement' } },
        /* Was beim Einstieg als zweite Klasse dazukommt — weniger als beim
           Start (der Kämpfer bringt dann keine schwere Rüstung). */
        multiclassProficient: {
          type: 'array',
          title: 'Proficiencies when multiclassing',
          items: { type: 'string' },
          enumRef: PROFICIENCY_SOURCES,
          enumWhere: TOOLS_ONLY,
        },
        /* „Martial Archetype", „Divine Domain" — wie die Unterklassen
           dieser Klasse heissen. */
        subclassTitle: { type: 'string', title: 'Subclass title' },
      },
    },
  },

  /**
   * **Wie eine Klasse oder Unterklasse zaubert** (M3): voll, halb, ein
   * Drittel, Pakt — und mit welchem Attribut. Die Unterklasse trägt es
   * auch: der Eldritch Knight zaubert, der Kämpfer nicht.
   */
  ClassCasting: {
    schema: {
      type: 'object',
      properties: {
        casterProgression: {
          type: 'string',
          title: 'Caster progression',
          enum: ['full', 'half', 'third', 'pact', 'artificer'],
        },
        spellAbility: { type: 'string', title: 'Spellcasting ability', enumRef: 'Ability' },
      },
    },
  },

  /** Unterklasse (M3); zu welcher Klasse, sagt die Kante `subclassOf`. */
  SubclassInfo: {
    schema: {
      type: 'object',
      properties: {
        /* Wie sie in einer Tabelle heisst: „Champion" statt „Path of the
           Champion". */
        shortName: { type: 'string', title: 'Short name' },
      },
    },
  },

  /**
   * **Eine Abstammung (M3)** — spielbar, mit Zahlen: Grösse, Tempo,
   * Attributsboni, Alter, Dunkelsicht. Ihre Merkmale (Dwarven Resilience)
   * sind `Feature`-Artikel über `grants`, ihre Sprachen und Übungen stehen
   * in `Proficiencies`. Eine Unterart (Hill Dwarf) ist eine Abstammung mit
   * `subraceOf`.
   *
   * `Creature.species` bleibt daneben ein Wort: eine Goblinfigur ist keine
   * spielbare Abstammung.
   */
  AncestryInfo: {
    schema: {
      type: 'object',
      properties: {
        /* Eine, selten zwei (Small oder Medium nach Wahl). */
        size: { type: 'array', title: 'Size', items: { type: 'string' }, enumRef: 'Size' },
        speed: { type: 'string', format: 'measure', unit: 'ft', title: 'Speed', glossary: 'Speed' },
        /* `{ "con": 2 }` — Attribut auf Bonus, fest. Eine Wahl („two
           different +1") ist ein Eintrag in `Choices.choices` (REQ-238);
           `abilityNote` hält, was sich nicht als Wahl schreiben lässt. */
        abilityBonus: { type: 'object', title: 'Ability score increase' },
        abilityNote: { type: 'string', title: 'Ability choice' },
        /* Ein Satz: „mature at 20, live about 350 years". */
        age: { type: 'string', title: 'Age' },
        darkvision: { type: 'number', min: 0, unit: 'ft', title: 'Darkvision' },
        creatureType: { type: 'string', suggest: true, title: 'Creature type', default: 'humanoid' },
        resistances: { type: 'array', title: 'Damage resistances', items: { type: 'string' }, enumRef: 'DamageType' },
      },
    },
  },

  /**
   * **Ein Hintergrund (M3).** Übungen und Sprachen über `Proficiencies`
   * und `Choices`, das Merkmal (Shelter of the Faithful) über
   * `grants`, die vier Charakterzug-Tabellen über `tableFor`. Eigen ist ihm
   * nur die Startausrüstung.
   */
  BackgroundInfo: {
    schema: {
      type: 'object',
      properties: {
        startingEquipment: { type: 'string', format: 'long', title: 'Starting equipment' },
      },
    },
  },

  /* **Eine Fertigkeit ist ein Artikel, und ihr Attribut steht an ihr**
     (M6). Es stand in der Einstellung `skills` (`stealth:dex`), weil eine
     Zeile mit dem Wort keine Zuordnung tragen konnte. `tool` stand hier
     auch: ein Werkzeug ist seit M6 ein Gegenstand (`itemType: tool`), und
     wer mit ihm umgehen kann, steht in derselben Übungsliste. */
  SkillInfo: {
    schema: {
      type: 'object',
      properties: {
        /* Welcher der sechs Werte die Probe trägt. Die Liste steht als
           Aufzählungszeile `Ability` im Register — an `RecipeInfo.ability`
           standen dieselben sechs Wörter ein zweites Mal. */
        ability: {
          type: 'string',
          title: 'Ability',
          enumRef: 'Ability',
        },
      },
    },
  },

  LocationInfo: {
    schema: {
      type: 'object',
      properties: {
        /* **Eine Liste, die die Leitung pflegt** (T-423): die Sorten von
           Orten sind Kampagneninhalt — sie stehen als Zeile `PlaceKind` im
           Register (Registry › Lists) und nicht mehr am Feld, und mit
           `suggest` darf auch ein Wort stehen, das die Liste noch nicht
           kennt. */
        kind: {
          type: 'string',
          title: 'Place type',
          enumRef: 'PlaceKind',
          suggest: true,
        },
        environment: { type: 'string', suggest: true, title: 'Environment' },
        /* `settlementType` fiel weg: `kind` sagt es schon, mit
           `Stadt`/`Distrikt`/`Gebäude`. Zwei Felder für dieselbe Frage
           heissen, dass eines gefüllt wird und das andere gelesen. Wird
           eine Siedlung einmal genauer, ist sie ein Untertyp von `Place`
           und keine zweite Spalte. */
      },
    },
  },

  /**
   * **Ein Laden** (T-129): was er für alle ab- oder aufschlägt. Die Waren
   * stehen nicht hier, sondern an der Kante `sells` — mit Menge, eigenem
   * Preis und eigenem Abschlag je Ware. Der Preis wird beim Lesen
   * gerechnet (D8, `shopWares`) und sagt, woher jeder Abschlag kommt.
   */
  ShopInfo: {
    schema: {
      type: 'object',
      properties: {
        /* Ein Wort und keine zwei Zahlenfelder: `−10 gp` oder `−10 %` sagt
           der Leitung beim Lesen, was gemeint ist; ein Feld „Prozent" neben
           einem Feld „Gold" hiesse, dass eines davon leer steht und keiner
           weiss, welches gilt. Gelesen von `parsePriceMod`. */
        priceMod: { type: 'string', title: 'Price modifier (−10 gp, −10 %)' },
        /* Was der Laden beim Ankauf zahlt, in Prozent des Listenpreises
           (E-045 b, E-175 a); leer die Hälfte, wie 5e. Eine `buys`-Kante
           darf für ihr Ziel einen eigenen Satz nennen. */
        buyRate: {
          type: 'number',
          min: 0,
          title: 'Buy rate (% of list price)',
          description: 'What the shop pays when it buys, in per cent of the list price. Empty: 50 %. A buys edge may name its own rate; with buys edges the shop buys only what they name.',
        },
      },
    },
  },

  FactionInfo: {
    schema: {
      type: 'object',
      properties: {
        kind: { type: 'string', suggest: true, title: 'Kind' },
        /* `format: 'color'` und nicht bloss ein String: sonst steht in der
           Feldtabelle `#8b5cf6` als Text, und das Feld heisst „Colour",
           ohne je eine zu zeigen. Die Prüfung hat es nicht gesehen, weil
           sie die Feldart selbst setzt — sie prüfte den Editor, nicht die
           Zeile. */
        color: { type: 'string', format: 'color', title: 'Colour' },
        /* **Eine Fraktion weiss nichts — ihre Mitglieder wissen** (Abgleich
           A7, 7.10.; REQ-203). Die Ränge stehen hier als Leiter, der
           niedrigste zuerst; `memberOf.props.rank` sagt, auf welcher
           Sprosse jemand steht, und eine Zuteilung `knownBy` an die
           Fraktion darf einen Mindestrang nennen: was der Zirkel weiss,
           weiss der Novize noch nicht. Ohne Rang an der Zuteilung erreicht
           sie jedes Mitglied. */
        ranks: { type: 'array', items: { type: 'string' }, title: 'Ranks (lowest first)' },
        /* Wohin sie will (M7): bei einem Kult der Grund, warum es ihn gibt. */
        goal: { type: 'string', format: 'long', title: 'Goal' },
      },
    },
  },

  /**
   * **Eine Gefahr (M7):** Falle oder Gelände-/Wettergefahr. Auf der Karte
   * steht sie über `marker`; hier steht, was sie tut. Die Stufe ist eine
   * Zahl mit Grenzen (wie `Difficulty`), der Gefahrgrad eine Aufzählung.
   */
  HazardInfo: {
    schema: {
      type: 'object',
      properties: {
        kind: { type: 'string', title: 'Kind', enum: ['trap', 'hazard'], default: 'trap' },
        category: {
          type: 'string',
          title: 'Category',
          enum: ['MECH', 'MAG', 'WTH', 'ENV', 'WLD'],
        },
        tier: { type: 'number', min: 1, max: 20, title: 'Level' },
        threat: { type: 'string', title: 'Threat', enum: ['setback', 'dangerous', 'deadly'] },
        trigger: { type: 'string', format: 'long', title: 'Trigger' },
        duration: { type: 'string', title: 'Duration' },
        effect: { type: 'string', format: 'long', title: 'Effect' },
        countermeasures: { type: 'string', format: 'long', title: 'Countermeasures' },
        initiative: { type: 'number', title: 'Initiative' },
      },
    },
  },

  /**
   * **Eine Zonenart ist ein Regelartikel** (REQ-208, D56). Eis, Feuer,
   * Dornengestrüpp sind Artikel und keine Liste im Code; wo eine Zone auf
   * einer Karte liegt, sagt die Kante `zone` mit ihrer Form.
   *
   * Was die Karte **rechnet**, steht als Zahl oder Wort: Bewegungskosten,
   * Licht, Verdeckung, „versteckt bis passive Wahrnehmung n“. Was sie nur
   * **zeigt** und beim Betreten ins Protokoll schreibt, steht daneben:
   * Schaden, Rettungswurf, Zustand — und die freie Regel ist die
   * Beschreibung des Artikels. Rechnen liesse sich auch der Schaden; ihn
   * würfelt aber der Tisch, und eine Karte, die selbst würfelt, nimmt der
   * Leitung die Entscheidung, ob die Falle diesmal greift.
   */
  ZoneInfo: {
    schema: {
      type: 'object',
      properties: {
        /* Ein Faktor auf das Feld, das man betritt: 2 ist schwieriges
           Gelände, 3 Schlamm bis zur Hüfte. Unpassierbar ist keine Zone,
           sondern eine Sperre. */
        moveCost: { type: 'number', min: 1, max: 10, title: 'Movement cost ×', default: 1 },
        light: { type: 'string', title: 'Light inside', enum: ['bright', 'dim', 'dark'] },
        obscured: { type: 'string', title: 'Obscured', enum: ['none', 'light', 'heavy'], default: 'none' },
        hiddenUntil: { type: 'number', min: 1, max: 30, title: 'Hidden until passive perception' },
        damage: { type: 'string', title: 'Damage' },
        damageType: { type: 'string', suggest: true, title: 'Damage type' },
        save: { type: 'string', title: 'Saving throw', enumRef: 'Ability' },
        saveDC: { type: 'number', min: 1, max: 30, title: 'Save DC' },
        condition: {
          type: 'string', format: 'link', title: 'Condition',
          target: { interfaces: ['Condition'] },
        },
        trigger: {
          type: 'string', title: 'Applies', enum: ['enter', 'start', 'end'], default: 'enter',
        },
      },
    },
  },

  /**
   * **Eine Gottheit (M7).** Anhänger sind Kanten (`worships` von Kreatur
   * und Fraktion), kein Feld; Beinamen stehen in `aliases`.
   */
  DeityInfo: {
    schema: {
      type: 'object',
      properties: {
        pantheon: { type: 'string', suggest: true, title: 'Pantheon' },
        title: { type: 'string', title: 'Title' },
        alignment: { type: 'string', suggest: true, title: 'Alignment' },
        /* **Die Domänen zeigen auf die Unterklassen** (E-020, T-099): auf
           „Knowledge Domain“, nicht auf das Wort „Knowledge“. 777 von 778
           Werten auf dev trafen genau eine Unterklasse, über ihren
           Kurznamen; was keine trifft, steht als Notiz (`domains`). */
        domains: {
          type: 'array', format: 'link', title: 'Domains',
          items: { type: 'string' },
          target: { interfaces: ['Subclass'] },
        },
        symbol: { type: 'string', title: 'Symbol' },
        province: { type: 'string', title: 'Province' },
        plane: { type: 'string', suggest: true, title: 'Plane' },
      },
    },
  },

  // ---------------------------------------------------------------- items

  ItemInfo: {
    schema: {
      type: 'object',
      properties: {
        /* **Eine Aufzählung am Feld (M4)**, die Gegenstandsarten von
           5e.tools, englisch (E3). Sie war frei und bot an, was schon
           dastand — „Trank" und „potion" standen so nebeneinander. Eine
           Zeile wird sie, sobald ein zweites Feld sie braucht (P4: die
           Werkzeugübung); mit einem Nutzer wäre das der Umweg ohne Gewinn. */
        itemType: {
          type: 'string',
          title: 'Item type',
          enum: [
            'adventuring gear', 'ammunition', 'artisan tools', 'explosive',
            'food and drink', 'gaming set', 'instrument', 'tool', 'tack and harness',
            'light armor', 'medium armor', 'heavy armor', 'shield',
            'melee weapon', 'ranged weapon',
            'potion', 'scroll', 'ring', 'rod', 'staff', 'wand', 'wondrous item',
            'spellcasting focus', 'mount', 'vehicle', 'trade good',
            'treasure', 'art object', 'gemstone', 'coinage', 'other',
          ],
        },
        // Two different scales, deliberately kept apart: `rarity` is the 5e
        // magic-item rarity, `availability` is how hard the thing is to buy.
        /* Englisch wie das Original (E3), dazu `none` (ein Seil ist nicht
           „gewöhnlich", es ist nicht magisch) und `varies` (die Gruppe,
           deren Mitglieder verschieden selten sind). */
        rarity: { type: 'string', title: 'Rarity',
          enum: ['none', 'common', 'uncommon', 'rare', 'very rare', 'legendary', 'artifact', 'varies', 'unknown'] },
        /* DMG 2014: kleiner oder grosser Gegenstand, für die Schatztabellen. */
        tier: { type: 'string', title: 'Tier', enum: ['minor', 'major'] },
        attunement: { type: 'boolean', title: 'Requires attunement', glossary: 'Attunement' },
        /* „by a wizard", „by a cleric or paladin" — ein Satz, keine Liste. */
        /* „by a cleric or paladin" — eine Voraussetzung wie am Talent (T-180). */
        attunementNote: { type: 'string', title: 'Attunement by', facet: { as: 'requirement' } },
        /* **Ladungen sind die Festlegung**: wie viele der Stab hat, nicht
           wie viele noch übrig sind. Der Stand gehört dem Stück am Tisch
           und kommt mit dem Inventar dort (offen). */
        charges: { type: 'number', min: 0, title: 'Charges' },
        recharge: {
          type: 'string',
          title: 'Recharges at',
          enum: ['dawn', 'dusk', 'midnight', 'shortRest', 'longRest', 'special'],
        },
        /* Ein Würfelausdruck wie `1d6+1`; ohne {{…}}, denn das Feld ist
           kein Text, sondern die Angabe selbst. */
        rechargeAmount: { type: 'string', title: 'Recharge amount' },
        bonusWeapon: { type: 'number', title: 'Attack and damage bonus', format: 'signed' },
        bonusAc: { type: 'number', title: 'AC bonus', format: 'signed' },
        bonusSpellAttack: { type: 'number', title: 'Spell attack bonus', format: 'signed' },
        bonusSave: { type: 'number', title: 'Saving throw bonus', format: 'signed' },
        /* Woran eine Variante passt, ihre Namensteile und ihr Aufpreis
           stehen seit T-324 (E-163) am Gegenstandsmerkmal
           (`ItemFeatureInfo`), nicht mehr hier: „+1 Weapon" ist eine Regel,
           die an einen Gegenstand kommt, und kein Gegenstand. */
        /* **Nicht dasselbe wie `rarity`.** Die ist die Seltenheit des
           magischen Gegenstands („selten", „legendär"); das hier ist, wie
           schwer er zu *kaufen* ist — im Vault die Hausregel-Leiter
           `Kaufrarität`. Die beiden zusammenzulegen verlöre genau die
           Unterscheidung, die dort jemand sorgfältig gemacht hat. */
        availability: { type: 'string', suggest: true, title: 'Purchase rarity' },
        copperPrice: { type: 'number', title: 'Price in copper' },
        /* **Woher der Preis kommt** (T-139, E-046): leer heisst Listenpreis
           der Quelle; sonst ein Satz wie „estimated: DMG 2024 rare" oder
           „derived: base price + 100 gp (silvered)". Ein geschätzter Preis
           sieht sonst aus wie einer aus dem Buch, und wer ihn später
           ersetzen will, findet ihn nicht. Ein Satz und keine Aufzählung:
           die Regel, nach der geschätzt wird, entscheidet die Leitung. */
        priceNote: { type: 'string', title: 'Price basis' },
        /* Leer, solange das Hausregel-Inventar nicht läuft: dort sagt
           die Stapelgrösse, wie viele auf ein Feld gehen. Kein totes Feld,
           sondern ein Feld eines Moduls. */
        stackSize: { type: 'number', title: 'Stack size' },
        /* Ein Gewicht als **Zahl mit Einheit** und nicht als Text: was sich
           addieren lassen soll, muss eine Zahl sein. In welcher Einheit es
           dasteht, sagt `unit`; was der Leser sieht, entscheidet die
           Einstellung oder die Artikelart. */
        /* Ebenso: das Standardmodul rechnet mit Gewicht, das
           Kachelinventar mit `rows`. Beide dürfen dastehen, weil nur eines
           von beiden zur Zeit gilt. */
        weight: { type: 'number', unit: 'lb', title: 'Weight' },
        /* **Wie weit er leuchtet** (T-305, REQ-140), wie die Regel es
           schreibt: hell in einem Radius, dämmrig darüber hinaus. Als
           Marker auf der Karte leuchtet der Gegenstand selbst, in der Hand
           einer Figur ihr Token (`carriedLights`). In Fuss, weil das Buch
           in Fuss schreibt; umgerechnet wird beim Lesen (D8). */
        lightBright: {
          type: 'string',
          format: 'measure',
          unit: 'ft',
          title: 'Bright light',
          description: 'Radius of bright light it sheds — on the map as a marker, or in a figure\'s hand.',
        },
        lightDim: {
          type: 'string',
          format: 'measure',
          unit: 'ft',
          title: 'Dim light beyond',
          description: 'Dim light for this much further beyond the bright radius (a torch: 20 ft bright, 20 ft more dim).',
        },
      },
    },
  },

  /**
   * The grid-inventory shape. Its dimensions are derived, never stored.
   * `colCount` / `rowCount` / `cellCount` are Calculation-engine function names
   * (see `calc.ts`), not field names — they stay as the engine spells them.
   */
  Footprint: {
    schema: {
      type: 'object',
      properties: {
        /* **Die Form wird gezeichnet, nicht getippt.** `format: 'grid'`
           heisst: ein Zeichen je Feld (`#` belegt, `.` frei), und die
           Maske malt es als Raster. Als Textfeld war es eine Zeile wie
           `##.,##.` — man sah der Eingabe nicht an, was dabei herauskommt,
           und beim Abzählen verrutscht eine Spalte. */
        rows: {
          type: 'array', format: 'grid', title: 'Shape', items: { type: 'string' },
          description: 'The cells it takes in a grid inventory, one row per line: # taken, . free. Painted in the element Shape.',
        },
        width: { type: 'number', title: 'Width', derived: 'colCount(rows)' },
        height: { type: 'number', title: 'Height', derived: 'rowCount(rows)' },
        cells: { type: 'number', title: 'Cells', derived: 'cellCount(rows)' },
        /* **Das Bild im Inventar** (T-142): ohne eigenes das Bild des
           Gegenstands (`Image.image`). Ein eigenes, wenn das Buchbild ein
           Gemälde ist und im Raster ein freigestelltes Stück liegen soll. */
        inventoryImage: {
          type: 'string',
          format: 'asset',
          title: 'Inventory image',
          target: { where: { component: 'Asset', property: 'kind', value: 'image' } },
          description: 'The picture in the grid inventory; without one, the item’s image.',
        },
        /* **Wie es in der Form liegt** (T-142, `inventoryFrame()`):
           `{zoom, x, y, rot, fit}`. Gesetzt in „Adjust inventory image" am
           Element Shape, nicht getippt — darum nur in der Maske. */
        inventoryFrame: {
          type: 'object',
          title: 'Inventory image frame',
          editOnly: true,
          description: 'How the picture lies in the shape: zoom, offset, quarter turns and fit or fill. Set with Adjust inventory image.',
        },
      },
    },
  },

  WeaponInfo: {
    schema: {
      type: 'object',
      properties: {
        category: { type: 'string', title: 'Category', enum: ['simple', 'martial'] },
        damage: { type: 'string', title: 'Damage' },
        /* Der Schaden mit zwei Händen, wenn die Waffe `versatile` ist. */
        damage2: { type: 'string', title: 'Two-handed damage' },
        damageType: { type: 'string', title: 'Damage type', enumRef: 'DamageType' },
        range: { type: 'string', format: 'measure', unit: 'ft', title: 'Range' },
        /* Was sie verschiesst: ein Verweis auf den Munitionsartikel (Arrow,
           Crossbow Bolt, T-078) — das Wort davor nannte genau diesen
           Artikel, nur ohne dass man hinkam. Welcher Köcher, entscheidet
           weiter das Inventar. */
        ammoType: {
          type: 'string', format: 'link', title: 'Ammunition',
          target: { interfaces: ['Item'] },
        },
        /* **Die Eigenschaften sind Kanten**, keine Aufzählung im Text:
           `hasProperty` zeigt auf gepoolte Regelartikel. Genau darum ging
           es beim Import — „Versatil" als Text zu übernehmen kopiert, was
           geteilt gehört, und der Merkzettel am Tisch findet es nicht.
           Hier stand `Properties` mit grossem P: das einzige Feld im ganzen
           Register, das so hiess, und es war ein String. */
      },
    },
  },

  ArmorInfo: {
    schema: {
      type: 'object',
      properties: {
        ac: { type: 'number', title: 'Armour class', glossary: 'Armor Class' },
        armorType: { type: 'string', title: 'Armour type', enum: ['light', 'medium', 'heavy', 'shield'] },
        /* Die Stärke, unter der das Tempo sinkt. */
        strength: { type: 'number', min: 1, max: 30, title: 'Strength required' },
        stealthDisadvantage: { type: 'boolean', title: 'Stealth disadvantage' },
      },
    },
  },

  MaterialInfo: {
    schema: {
      type: 'object',
      properties: {
        materialType: { type: 'string', suggest: true, title: 'Material type' },
        trades: { type: 'array', title: 'Trades', items: { type: 'string' } },
      },
    },
  },

  // ---------------------------------------------------------------- story

  StoryInfo: {
    schema: {
      type: 'object',
      properties: {
        /* Welche Sprosse: adventure, prologue … — ein freies Wort mit
           Vorschlägen, wie `Creature.kind`. Es war eine Aufzählung mit fünf
           Werten, von denen drei (`campaign`, `session`, `scene`) zugleich
           Arten waren: dieselbe Einordnung zweimal (Abgleich A5). An einer
           dieser Arten bleibt das Feld leer, denn die Art sagt es schon.
           `arc` und `chapter` waren vom 7.10. bis 14.10. Wörter hier; seit
           E-026 ist der Arc eine Art mit eigenen Feldern (`ArcInfo`), und
           ein Kapitel eines Abenteuers ist ein Arc. */
        kind: { type: 'string', suggest: true, title: 'Kind' },
        played: { type: 'string', title: 'Played on' },
        /* Hier stand ein zweiter Zustand — geplant, läuft, gespielt,
           verworfen — neben `Status`. Zwei Felder für „wie weit ist das",
           und keines davon las irgendein Schirm. Was vorbereitet ist, sagt
           `Status`; dass es gespielt wurde, sagt `played` mit einem Datum,
           und das ist die Angabe, die man später wirklich sucht. */
        summary: { type: 'string', format: 'long', title: 'Recap' },
      },
    },
  },

  /**
   * **Was ein Arc trägt und eine Story nicht** (E-026, REQ-252): für welche
   * Stufen er gedacht ist, womit er die Runde hereinholt und wie er
   * ausgehen kann. Ein Kapitel eines Abenteuers ist ein Arc — damit lässt
   * es sich als Ganzes in die eigene Kampagne hängen (Kampagne › Arc ›
   * Sitzung, Szene). Die Spanne ist eine Spanne (`min`/`max`) wie die
   * Schwierigkeit, keine Aufzählung.
   */
  ArcInfo: {
    schema: {
      type: 'object',
      properties: {
        levelFrom: { type: 'number', title: 'From level', min: 1, max: 20 },
        levelTo: { type: 'number', title: 'To level', min: 1, max: 20 },
        hook: { type: 'string', format: 'long', title: 'Hook' },
        outcome: { type: 'string', format: 'long', title: 'Outcome' },
      },
    },
  },

  /**
   * **Ein Kapitel eines Buchs** (T-108, E-029): die Lesestruktur, nicht die
   * Geschichte. Was es sagt, sind seine Teile (`partOf` mit `rank`); hier
   * steht nur, wie das Buch es zählt — „Chapter 9", „Appendix A". Die
   * Nummer der Reihenfolge ist das nicht: die ist die Nummer des Artikels.
   */
  ChapterInfo: {
    schema: {
      type: 'object',
      properties: {
        ordinal: { type: 'string', title: 'Ordinal' },
      },
    },
  },

  /** Eine Überschrift im Buchtext (T-108): ihr Text ist der Name, hier steht nur die Stufe. */
  HeadingInfo: {
    schema: {
      type: 'object',
      properties: {
        level: { type: 'number', title: 'Level', min: 1, max: 6, default: 2 },
      },
    },
  },

  /**
   * Ein Absatz im Buchtext (T-108): sein Text ist `Prose.paragraph`. Die
   * Sorte sagt, wie er gesetzt wird — ein Kasten am Rand ist kein
   * Vorlesetext, und eine Tabelle im Fliesstext keine `Table`, solange
   * 5e.tools sie nicht als eine führt.
   */
  ParagraphInfo: {
    schema: {
      type: 'object',
      properties: {
        kind: { type: 'string', title: 'Kind', enum: ['text', 'list', 'table', 'sidebar', 'quote'], default: 'text' },
      },
    },
  },

  /**
   * **Ein Verweis-Teil** (T-108, E-028): ein Artikel, der für sich steht —
   * ein Monster aus dem Monster Manual, ein Zauber, eine Regel —, an einer
   * Stelle im Buchtext. Er wird nicht kopiert und bekommt keine Kante zum
   * Kapitel (die stünde in einem Artikel einer fremden Ebene); der Teil
   * hält nur den Verweis.
   */
  EmbedInfo: {
    schema: {
      type: 'object',
      required: ['target'],
      properties: {
        /* Jede Art erbt `Identity`: das Ziel darf jeder Artikel sein. */
        target: { type: 'string', format: 'link', title: 'Article', target: { interfaces: ['Identity'] } },
      },
    },
  },

  /**
   * **Wie schwer es ist — als Stufe von 1 bis 20.**
   *
   * Es stand zweimal da und zweimal anders: an der Begegnung als
   * Aufzählung von fünf Wörtern, an der Szene als freier Text, den nie
   * jemand gefüllt hat. Fünf Wörter sind fünf Stufen mit Lücken dazwischen
   * — „zwischen medium und hard" gibt es dann nicht —, und ein freier Text
   * lässt sich nicht vergleichen.
   *
   * Eine Spanne ist keine Aufzählung von zwanzig Wörtern: die Grenzen
   * sagen, was gilt, die Prüfung hält sie, und die Maske macht daraus ein
   * Zahlenfeld mit Anschlag.
   */
  Difficulty: {
    schema: {
      type: 'object',
      properties: {
        difficulty: { type: 'number', title: 'Difficulty', min: 1, max: 20 },
      },
    },
  },

  /**
   * **Gespielt** (T-289, E-039): wann und in welcher Sitzung eine Karte
   * oder Begegnung als Instanz auf den Tisch kam. Steht nur an der
   * Instanz; die Vorlage listet ihre gespielten Stände daraus („Played").
   */
  Played: {
    schema: {
      type: 'object',
      properties: {
        playedAt: { type: 'string', title: 'Played on', readOnly: true, description: 'When this map or encounter was taken into play — set on the instance, empty on the template.' },
        playedIn: {
          type: 'string', format: 'link', title: 'Played in', readOnly: true,
          description: 'The session that took this instance into play.',
          target: { interfaces: ['Session'] },
        },
      },
    },
  },

  SceneInfo: {
    schema: {
      type: 'object',
      properties: {
        mode: {
          type: 'string',
          title: 'Mode',
          enum: ['roleplay', 'encounter', 'exploration', 'downtime'],
          default: 'roleplay',
        },
        /* Der Vorlesetext stand hier als **ein** Absatz und kam mit
           `ReadAloud.readaloud` noch einmal herein, sobald die Blockarten
           Felder wurden — zwei Felder mit demselben Namen, eines davon
           heimlich. Eine Szene hat mehrere Vorlesestellen; das Feld mit
           `many` kann das, dieses konnte es nie. */
      },
    },
  },

  QuestInfo: {
    schema: {
      type: 'object',
      properties: {
        /* Wie weit der Auftrag ist — **nicht**, wie weit seine
           Vorbereitung ist. Das Feld hiess `state` wie drei andere in drei
           anderen Typen, und jedes meinte etwas anderes; `Status` ist der
           Vorbereitungsstand, dies der Gang der Sache am Tisch. */
        progress: {
          type: 'string',
          title: 'Progress',
          enum: ['rumoured', 'offered', 'accepted', 'done', 'failed', 'abandoned'],
          default: 'rumoured',
        },
        reward: { type: 'string', title: 'Reward' },
        deadline: { type: 'string', title: 'Deadline' },
        restriction: { type: 'string', title: 'Restriction' },
        /* Aufgaben liegen als Feld am Auftrag, nicht als Kanten: „bring das
           Fass zurück" zeigt auf nichts, was eine eigene ID verdiente.
           Zeigt eine Aufgabe doch auf etwas, steht das im Text als
           [[Verweis]] — und der löst sich auf wie jeder andere. */
        tasks: { type: 'array', title: 'Tasks', items: { type: 'object' } },
      },
    },
  },

  // ---------------------------------------------------------------- party

  CharacterInfo: {
    schema: {
      type: 'object',
      properties: {
        backstory: { type: 'string', format: 'long', many: true, title: 'Backstory' },
        /* **Wer die Figur spielt, steht am Konto** (`app_user_actor`,
           Abgleich A1, REQ-199). Hier stand ein Feld `player` als freier
           Text — eine Kontoangabe im Artikel, die mit jeder Ausfuhr
           wanderte, und im Bestand zweimal „—". */
        /* **Klasse, Abstammung und Hintergrund sind Kanten** (M3):
           `hasClass` mit der Stufe in `props.level` (und der Unterklasse in
           `props.subclass`), `hasAncestry`, `hasBackground`. Hier standen
           `class` und `ancestry` als freie Wörter — „Kämpfer 3 / Magier 2"
           liess sich so nur als Satz schreiben, und kein Bogen konnte daraus
           Trefferwürfel oder Rettungswürfe lesen. */
        /* **Die Stufe wird gerechnet** (D8): die Summe der Klassenstufen.
           Eingetippt wäre sie die dritte Stelle neben den Kanten und nach der
           ersten Stufe falsch. Ohne Klasse keine Stufe. */
        level: { type: 'number', title: 'Level', derived: 'sum(hasClass.level)' },
        /* **Was die Figur diese Woche tut** (Downtime, D112): eine
           Tätigkeit je Woche. Kochen, Bedienen und Unterhalten arbeiten in
           der Taverne der Gruppe — eine Stufe besser als die beste
           Angestellte, ohne Lohn. Die Liste hat einen Nutzer, also steht sie
           hier. */
        downtime: {
          type: 'string',
          title: 'Downtime this week',
          enum: ['cook', 'serve', 'entertain', 'craft', 'build', 'suppliers', 'rumours', 'reputation', 'training', 'other'],
          description: 'One activity a week. Cook, serve or entertain work in the party’s tavern — one level better than its best staff in that role, at least 1, without wage.',
        },
        downtimeNote: { type: 'string', title: 'Downtime note', description: 'What exactly — the recipe being crafted, the rumour sought, the training.' },
        /* The 5e proficiency bonus follows from the level, so it is computed
           on read (D8) and never stored — truncated, like every derived value.
           Es liest die Kanten selbst: eine Rechnung sieht gespeicherte
           Nachbarn, keinen gerechneten. */
        proficiency: {
          type: 'number',
          title: 'Proficiency',
          derived: 'profBonus(hasClass.level)',
          format: 'signed',
        },
      },
    },
  },

  PartyInfo: {
    schema: {
      type: 'object',
      properties: {
        level: { type: 'number', title: 'Party level' },
        motto: { type: 'string', title: 'Motto' },
      },
    },
  },

  InventoryInfo: {
    schema: {
      type: 'object',
      properties: {
        capacity: { type: 'number', title: 'Slots' },
        copper: { type: 'number', title: 'Purse in copper' },
        /* **Geld, das noch nicht im Beutel ist** (REQ-408): die Bilanz der
           Taverne und anderes, das ankommt, liegt erst unverstaut da, wie
           ein Gegenstand (`holds.props.unstowed`). „Stow" legt es in den
           Beutel. */
        unstowedCopper: {
          type: 'number', min: 0, title: 'Coins not stowed (copper)',
          description: 'Money that has arrived but is not in the purse yet — a tavern’s weekly balance, for one. Stow moves it into the purse.',
        },
      },
    },
  },

  /**
   * **Ein Behälter hat seine eigene Form und seine eigenen Zonen.**
   *
   * Das Raster war eine Kampagneneinstellung: zehn mal sechs, für jeden
   * Rucksack gleich. Ein Köcher ist aber kein Rechteck, und ein Bandelier
   * auch nicht — und was oben liegt, ist schneller in der Hand als was
   * unten liegt. Beides gehört dem Behälter und nicht der Kampagne.
   *
   * `grid` ist dieselbe Schreibweise wie die Kachelform eines Gegenstands
   * (`Footprint.rows`): ein Zeichen je Feld, `.` ist kein Feld. Damit ist
   * ein L, ein Schlauch und ein Dreieck ein Behälter und kein Sonderfall.
   *
   * `zones` sagt je Feld, **was es kostet**, etwas von dort zu holen —
   * `{"x,y": "action"}`, Werte aus der Zeile `DrawTime`. Eine Karte und
   * kein zweites Raster, weil ein Feld ohne Zone einfach keine hat; und
   * der Name steht im Feld und nicht als Nummer, denn eine Nummer wäre
   * beim Umsortieren der Zeile still die falsche Zone.
   */
  Container: {
    schema: {
      type: 'object',
      properties: {
        grid: { type: 'array', format: 'grid', title: 'Grid', items: { type: 'string' } },
        zones: {
          type: 'object', format: 'zones', title: 'Zones',
          /* Die **Werte** dieser Karte kommen aus der Zeile: `enumRef` sagt
             hier nicht „das Feld hält einen dieser Werte", sondern „jeder
             Eintrag hält einen". Geprüft wird genau das. */
          enumRef: 'DrawTime',
        },
      },
    },
  },

  /**
   * Wissen (A6): ein Bündel von Feldern und Textstellen eines Artikels, das
   * als Ganzes zugeteilt wird. Die Karte sagt nur, *was* das Bündel umfasst —
   * *wer* es kennt, steht an den `knownBy`-Kanten, weil ein Empfänger ein
   * Peg ist und eine Liste von IDs in einer Karte kein Rückbezug wäre.
   */
  Info: {
    schema: {
      type: 'object',
      properties: {
        /* Feldverweise in der Schreibweise der Ansichten: `Type` nimmt alle
           Felder dieser Art, `Type.field` genau eines — und `Type.field#id`
           genau einen Eintrag eines Feldes mit `many`. Die dritte Form war
           einmal der Blockanker: ein Geheimnis von dreien freizugeben
           heisst, genau dieses freizugeben. */
        fields: { type: 'array', title: 'Fields', items: { type: 'string' } },
        /* **Für welche Artikel sie gilt** (T-285, REQ-350): in der Form der
           Ansichten (`ViewApplies`: Typen, Bedingungen auf Felder und
           Kanten, auch eine Kante auf einen Artikel samt Unterarten). Ohne
           Angabe gilt sie, wo ein Artikel sie über `knowledge` nennt. */
        applies: {
          type: 'object',
          title: 'Applies to',
          description: 'A group of articles this information holds for — types and conditions, like a view. Empty: only the article that lists it.',
        },
        /* Nur Anzeige und Sortierung. Was jemand sehen darf, entscheiden die
           Kanten — ein Rang hier wäre eine zweite, widersprechende Quelle. */
        tier: {
          type: 'string',
          title: 'Guardedness',
          enum: ['open', 'rumour', 'secret'],
          default: 'secret',
        },
      },
    },
  },

  /**
   * Assets (REQ-021). Der Verweis ist der haltbare Zeiger, nicht die Adresse:
   * eine Ablage-Adresse gilt je Ansicht, die Id für immer. Wer ein Bild
   * zeigt, ruft den Auflöser und fragt nie, welche Art Verweis es ist — nur
   * so lässt sich die Ablage wechseln, ohne jeden Verbraucher anzufassen.
   */
  AssetInfo: {
    schema: {
      type: 'object',
      required: ['ref'],
      properties: {
        backend: {
          type: 'string',
          title: 'Backend',
          enum: ['app', 'nas', 'external'],
          default: 'app',
        },
        ref: { type: 'string', title: 'Reference' },
        /* **Die Klasse eines Bildes** (T-119): was es ist und darum, wo es
           angeboten wird — `map` beim Kartenbild, `token` beim Token,
           `prop` beim Platzieren auf einer Karte (Möbel, Requisiten,
           Stempel), `image` überall sonst (Porträt, Handout,
           Veranschaulichung). Ein Wort und keine Unterart: keine der vier
           trägt heute ein eigenes Feld — die Grösse eines Tokens ist die
           seiner Kreatur, das Raster gehört der Karte. Braucht eine Klasse
           eigene Felder, wird sie eine Zeile, die von `Asset` erbt. Welches
           Feld welche Klasse anbietet, sagt sein `target.where` (am Feld
           oder als `targets` am Typ) — eine Liste im Code gibt es nicht. */
        kind: {
          type: 'string',
          title: 'Class',
          enum: ['image', 'map', 'token', 'prop'],
          default: 'image',
        },
        mime: { type: 'string', title: 'Media type' },
        width: { type: 'number', title: 'Width in px' },
        height: { type: 'number', title: 'Height in px' },
        bytes: { type: 'number', title: 'Bytes' },
        /* **Ein fertiges Token** (T-297): ein rundes Bild mit eigenem Ring
           und Schatten, die Ecken durchsichtig — wie die Tokens aus
           5e.tools. Es wird gezeigt, wie es ist; ein eigener Kreis darüber
           schnitte den Ring an und schöbe den Schatten in die Mitte.
           Erkannt beim Hochladen (`aufbereiten`), änderbar in „Adjust
           token". */
        round: {
          type: 'boolean',
          title: 'Ready-made token',
          description: 'Already a round token with its own frame: shown as it is, not cut into a circle.',
        },
        /* **Der Ausschnitt eines Tokens** (T-297): wo der Kreis auf dem
           Bild sitzt — Mitte in Prozent der Breite und Höhe, Zoom ab 1.
           Am Bild und nicht am Statblock: dasselbe Token zeigen viele
           Statblöcke (jede Instanz einer Vorlage), und der Ausschnitt ist
           eine Eigenschaft des Bildes. */
        frame: {
          type: 'object',
          title: 'Token frame',
          description: 'Where the circle of a token sits on this image: centre x and y in percent, and zoom. Set with “Adjust token”.',
        },
      },
    },
  },

  /** Woher eine Angabe stammt (REQ-020) — Publikation, Seite, Anker. */
  Source: {
    schema: {
      type: 'object',
      properties: {
        publication: {
          type: 'string',
          suggest: true,
          title: 'Publication',
          description: 'The book or source this comes from.',
        },
        page: { type: 'string', title: 'Page', description: 'The page in that publication.' },
        anchor: { type: 'string', title: 'Anchor', description: 'A section of the source, to link to.' },
        url: { type: 'string', title: 'URL', description: 'A web address for the source.' },
        /* Die Lizenzflagge (E1, M9): steht der Inhalt im frei lizenzierten
           SRD? Eine spätere Demo zeigt nur das, und die Seite selbst ist
           nicht öffentlich. */
        srd: {
          type: 'boolean',
          title: 'In the SRD',
          description: 'Part of the freely licensed System Reference Document.',
        },
      },
    },
  },

  /**
   * Ein Datum in der Spielwelt (REQ-024). Zwei Felder, weil das eine sortiert
   * und das andere gelesen wird: „Mirtul 12, 1492 DR" lässt sich nicht
   * vergleichen, und `14920512` liest niemand vor.
   */
  /**
   * Wann etwas in der Welt steht. `sort` ordnet, `display` wird gelesen.
   *
   * Eine **Spanne**, nicht ein Punkt: eine Ära dauert, ein Kataklysmus hat
   * ein Ende, ein Meilenstein fällt auf einen Tag. Bliebe es bei einem
   * Datum, wäre die Weltgeschichte eine Liste von Augenblicken — und für
   * „das Dritte Zeitalter" müsste sich jemand etwas ausdenken.
   */
  Time: {
    schema: {
      type: 'object',
      properties: {
        /* Zum Ordnen, nicht zum Lesen (`editOnly`, T-126). */
        sort: { type: 'number', title: 'Sortable value', editOnly: true },
        display: { type: 'string', format: 'date', title: 'Date' },
        untilSort: { type: 'number', title: 'Sortable value of the end', editOnly: true },
        until: { type: 'string', format: 'date', title: 'Until' },
        /* `calendar` stand hier je Artikel — zwei Stellen für dieselbe
           Angabe neben der Einstellung, im Bestand nie anders als dort.
           Der Kalender hängt an der **Welt** (`World.calendar`), und alle
           Kampagnen darin lesen ihre Daten so (Abgleich A11, 7.10.). */
        duration: { type: 'string', title: 'Duration' },
      },
    },
  },

  /**
   * **Die Welt trägt den Kalender** (REQ-024, A11): alle Kampagnen darin
   * lesen ihre Weltdaten so. Es war eine Einstellung je Kampagne und ein
   * freies Feld je Artikel — drei Stellen für eine Angabe, die sich
   * nie unterschied.
   */
  WorldInfo: {
    schema: {
      type: 'object',
      properties: {
        calendar: { type: 'string', suggest: true, title: 'Calendar' },
      },
    },
  },

  /**
   * Karten (REQ-130). Das Gitter steht in Bildpunkten, nicht in Feldern: eine
   * Karte wird fotografiert oder gezeichnet, und was darauf ein Feld ist,
   * misst man am Bild. `scale` sagt, was ein Feld in der Welt bedeutet —
   * ohne das ist ein Gitter Dekoration.
   */
  MapInfo: {
    schema: {
      type: 'object',
      properties: {
        /* Das Bild der Karte ist `Image.image` und steht nicht noch einmal
           hier: eine Karte *hat* ein Bild wie jeder andere Artikel, und
           genau dieses Bild ist ihr Hintergrund. Zwei Felder dafür hiessen,
           dass eines gefüllt wird und der Zeichner das andere liest. */
        /* **Zeichenebenen** (REQ-130). Nicht zu verwechseln mit den
           Inhaltsebenen (`Layer`, der Stapel): das hier sind Bilder
           übereinander auf *einer* Karte — Gelände, Beschriftung, Ruinen,
           Schnee —, und nur die Spielleitung entscheidet, welche liegen.
           Sie heissen im Schema `sheets` (Kartenblätter), damit das Wort
           „Ebene" für die Inhaltsebenen frei bleibt; in der Kartenleiste
           steht „Layers", weil dort nichts zu verwechseln ist.

           `Image.image` bleibt das unterste Blatt: es ist die Karte selbst,
           und an ihm hängt ihre natürliche Grösse. Was in `sheets` steht,
           liegt darüber. */
        sheets: { type: 'array', title: 'Drawing layers', items: { type: 'object' } },
        /* Was am untersten Blatt einstellbar ist, steht an der Karte — es
           hat keinen eigenen Eintrag in `sheets`, weil es die Karte *ist*. */
        /* **Ebenen einer Karte** (T-307, E-108): Stockwerke, Keller,
           Turmgeschosse — eine flache Liste, keine Stapelnummer. Je Ebene
           `id`, `name`, `structure` (Gebäudeteil), `elevation`
           ({from, to} in Fuss), `gmOnly`, eigenes Bild (`image`) und die
           Felder, die die erste Ebene hier an der Karte trägt (Gitter,
           Massstab, Blätter, Sperren, Licht). Die erste Ebene ist die
           Karte selbst; was eine Ebene mit einer anderen verbindet, sind
           Übergänge (Marker `passage`), nie die Reihenfolge. */
        floors: { type: 'array', title: 'Floors', items: { type: 'object' }, description: 'Further floors of this map — each with its own image, grid, scale, walls and layers. The map itself is the first floor.' },
        /* Der Stand am Tisch je Ebene, neben den Ebenen: aufgedeckt
           (`{ebene: [Formen]}`) und zurückgehalten (`{ebene: false}`). An
           einer Instanz (T-289) kopiert ein Aufdecken so nicht alle Ebenen
           der Vorlage mit. */
        floorReveal: { type: 'object', title: 'Uncovered areas per floor' },
        floorReleased: { type: 'object', title: 'Floors held back', description: 'Floors set to false here are not shown to players until released.' },
        baseHidden: { type: 'boolean', title: 'Hide the base image' },
        baseGmOnly: { type: 'boolean', title: 'Base image is GM only' },
        kind: {
          type: 'string',
          title: 'Map kind',
          enum: ['world', 'region', 'settlement', 'district', 'building', 'battle'],
          default: 'region',
        },
        /* **Wie die Marker dieser Karte stehen** (T-214): vor der Vorgabe
           der Kartenart und der Art, hinter dem einzelnen Marker. */
        markerView: {
          type: 'string',
          title: 'Markers show as',
          enum: ['symbol', 'name', 'image', 'card'],
          description: 'How markers stand on this map: symbol, symbol with name, image, or a quick card. A marker can say otherwise. Empty: the map kind’s setting in the campaign, else the article type’s.',
        },
        gridShape: {
          type: 'string',
          title: 'Grid',
          enum: ['none', 'square', 'hex'],
          default: 'none',
        },
        gridSize: { type: 'number', title: 'Grid size in px', default: 70 },
        gridOffsetX: { type: 'number', title: 'Grid offset X', default: 0 },
        gridOffsetY: { type: 'number', title: 'Grid offset Y', default: 0 },
        /* **Wie das Gitter aussieht** (T-314): Farbe (Farbton und Sättigung
           über die Farbwahl), Deckkraft, und ob es gezeichnet wird.
           Ausgeblendet misst und rastet es weiter — es fehlt nur das Bild. */
        gridColor: { type: 'string', format: 'color', title: 'Grid colour', description: 'Colour of the grid lines; empty is the default brown.' },
        gridOpacity: { type: 'number', title: 'Grid opacity', min: 0, max: 1, default: 0.5, description: 'How strongly the grid lines show, from 0 (invisible) to 1.' },
        gridHidden: { type: 'boolean', title: 'Grid hidden', default: false, description: 'Draw no grid lines. Measuring and snapping still use the grid.' },
        /* **Tokens rasten am Gitter** (T-317): ihr Platz liegt auf ganzen
           oder halben Feldern. Aus, und sie stehen, wo man sie loslässt. */
        snapTokens: { type: 'boolean', title: 'Tokens snap to the grid', default: true, description: 'A dropped token lands so that its space covers whole (or half) squares.' },
        /* Eine Karte ist metrisch gemessen, auch wenn die Regeln in Fuss
           rechnen: das Raster steht in Metern da, und wer „1,5" schreibt,
           meint Meter. */
        scale: { type: 'string', format: 'measure', unit: 'm', title: 'One square is', default: '1,5 m' },
        // Nebel und Licht (REQ-139, 140). Aufgedecktes wird gespeichert, weil
        // es bleibt; Beleuchtetes nie, weil es sich mit jedem Zug ändert.
        lighting: {
          type: 'string',
          title: 'Lighting',
          enum: ['bright', 'dim', 'dark'],
          default: 'bright',
        },
        fog: { type: 'boolean', title: 'Fog of war', default: false },
        /* **Freigegeben** (T-289, E-041): eine Karte im Spiel (Instanz) ist
           für Spielende nicht vorhanden, bis die Leitung sie freigibt —
           gesiebt am Server (`heldBackMap`). An der Vorlage zählt es nicht. */
        released: {
          type: 'boolean',
          title: 'Released to players',
          description: 'On a map in play: players see it only once released, with the fog already on. A template map is not affected.',
        },
        /* Eine Form darf `for` tragen (T-204): die Figur, die es gesehen
           hat — zählt, wenn die Kampagne den Nebel je Figur führt. Ein
           `poly` darf `within` tragen (T-216): es gilt nur, soweit es auch
           in diesem Polygon liegt — Licht, soweit die Figur hineinsieht. */
        reveal: { type: 'array', title: 'Uncovered areas', items: { type: 'object' } },
        /* **Aufdecken beim Zug, an dieser Karte** (T-204): leer heisst, es
           gilt die Kampagne (`Campaign.revealOnMove`). */
        revealOnMove: {
          type: 'boolean',
          title: 'Moves reveal the way',
          description: 'Overrides the campaign for this map: whether a move uncovers the way the token went. Empty follows the campaign.',
        },
        /* Sperren, nicht nur Sichtblocker: eine Wand hält Blick und Schritt,
           ein Fenster nur den Schritt, ein Abgrund auch nur den Schritt, und
           eine Tür hält beides, solange sie zu ist. Was welche Sorte ist,
           steht an der Sperre (`kind`) — eine zweite Liste je Sorte hiesse,
           vier Listen zu pflegen, die dasselbe meinen. */
        walls: { type: 'array', title: 'Walls, doors, windows, chasms', items: { type: 'object' } },
        // Kacheln (REQ-138) für Scans, die als ein Stück niemand lädt.
        tiles: { type: 'string', title: 'Tile pattern ({x}, {y})' },
        tileCols: { type: 'number', title: 'Tile columns' },
        tileRows: { type: 'number', title: 'Tile rows' },
        tileSize: { type: 'number', title: 'Tile size in px', default: 256 },
      },
    },
  },

  /**
   * Was sich am Tisch ändert (REQ-051, 063). Getrennt vom Statblock,
   * weil das zwei verschiedene Sorten Zahl sind: die Rüstungsklasse ändert
   * sich einmal pro Ausrüstungswechsel, die Trefferpunkte zwanzigmal pro
   * Kampf. In einer Karte lägen sie im Weg — jede Änderung schriebe die
   * andere mit, und die Wissensgruppen könnten sie nicht trennen.
   */
  Vitals: {
    schema: {
      type: 'object',
      properties: {
        /* **Die Zahlen, die am Tisch gesetzt werden** (`alwaysEdit`):
           Trefferpunkte, zeitweilige. Erst „Bearbeiten" zu
           sagen sind drei Klicks für eine Zahl, und das mitten im Zug. Die
           Zustandsliste und die Trefferwürfel stehen nicht dabei: die eine
           ist ein Satz Häkchen, die anderen Punkte, und beides zeichnet der
           Bogen ohnehin anklickbar. */
        hp: { type: 'number', title: 'Hit points now', alwaysEdit: true, glossary: 'Hit points' },
        hpTemp: { type: 'number', title: 'Temporary HP', alwaysEdit: true, glossary: 'Temporary hit points' },
        hitDiceLeft: { type: 'number', title: 'Hit dice left', glossary: 'Hit Dice' },
        deathSuccess: { type: 'number', title: 'Death saves passed', default: 0, glossary: 'Death saving throw' },
        deathFail: { type: 'number', title: 'Death saves failed', default: 0, glossary: 'Death saving throw' },
        inspiration: { type: 'boolean', title: 'Inspiration', glossary: 'Inspiration' },
        /* **Inspiration nach Arcadia** (REQ-407): Punkte und Potenz statt des
           Häkchens, wenn die Kampagne die Mechanik aufschaltet. Die Grenze
           (Übungsbonus) wird gerechnet (`inspirationCap`), nicht gespeichert. */
        inspirationPoints: { type: 'number', title: 'Inspiration points', min: 0, glossary: 'Inspiration', description: 'Inspiration points held now, at most the proficiency bonus. Spent in Play › Inspiration.' },
        inspirationPotency: { type: 'number', title: 'Inspiration potency', min: 0, description: 'Potency to give to another character, where it becomes an inspiration point. One per session.' },
        potencyOffer: { type: 'string', format: 'link', target: { interfaces: ['Creature'] }, title: 'Potency offered to', description: 'The character this one’s potency is offered to, until the GM confirms or vetoes it.' },
        legendaryActionUsed: { type: 'boolean', title: 'Legendary action used', description: 'Inspiration (Arcadia): the legendary action was taken and comes back after a long rest.' },
        /* **Ein Zustand ist ein Artikel der Art `Condition`**, kein Wort aus
           einer Einstellung (Abgleich A3, 7.10.; D48): „prone" hat eine
           Beschreibung, die am Tisch jemand lesen will. Hier stehen die Ids;
           der Bogen zeichnet sie als Häkchen (REQ-115). **Höchstens eine
           Stufe je Grundzustand** — die Prüfung hält es (`stageOf`). Die
           Erschöpfung ist deshalb kein Zähler mehr, sondern „Exhaustion 1"
           bis „Exhaustion 6" in dieser Liste. */
        conditions: {
          type: 'array', format: 'link', title: 'Conditions', items: { type: 'string' },
          target: { interfaces: ['Condition'] },
        },
        nat1: { type: 'number', title: 'Natural 1s', default: 0 },
        /* **Verbrauchte Zauberplätze je Grad** (M2), der erste ist der 1.
           Grad. Wie viele es gibt, steht am Statblock (`spellSlots`): das
           ist die Festlegung, das hier der Stand — wie `hp` an beiden. */
        slotsUsed: { type: 'array', title: 'Spell slots used', items: { type: 'number' }, glossary: 'Spell slot' },
        /* **Woran sie sich konzentriert** (T-247, REQ-067): ein Zauber, nicht
           ein Häkchen — die Statuszeile nennt ihn, und „Failed" bei der
           Probe nach Schaden leert das Feld. Höchstens einer (PHB). */
        concentration: {
          type: 'string', format: 'link', title: 'Concentrating on', glossary: 'Concentration',
          target: { interfaces: ['Spell'] },
        },
        /* Wie lange noch: „9 min", „1 h", „until you attack". Ein Wort
           je Zustand oder `concentration`, freier Text — eine Dauer am
           Tisch wird gesagt, nicht gerechnet; die Initiative zählt Runden
           an ihrer eigenen Kante (`participates`, REQ-115). */
        durations: { type: 'object', title: 'Durations' },
        /* Versteckt ist kein Zustand des Regelwerks, sondern ein Stand. */
        hidden: { type: 'boolean', title: 'Hidden' },
        /* **Was in diesem Zug verbraucht ist** (`action`, `bonus`,
           `reaction`; T-247): an der Figur und nicht in der Maske, damit
           Telefon und Laptop dasselbe sehen. „New turn" leert es. */
        turnUsed: { type: 'array', title: 'Used this turn', items: { type: 'string' }, enum: ['action', 'bonus', 'reaction'] },
      },
    },
  },

  /**
   * Übung und Expertise als Listen, nicht als Feld je Fertigkeit. Eine
   * Kampagne mit anderen Fertigkeiten legt andere `Skill`-Artikel an — kein
   * Schemawechsel und keine Einstellung (M6).
   */
  /**
   * **Worin jemand geübt ist** — eine Gruppe und nicht sechs Felder an
   * sechs Stellen: Fertigkeiten, Sprachen, Werkzeuge, Rüstungen, Waffen
   * und (Hausregel) Wissensgebiete.
   *
   * **Seit M6 aus Artikeln** (D50): Fertigkeiten und Sprachen sind Arten,
   * Werkzeuge und einzelne Waffen sind Gegenstände, die Waffen- und
   * Rüstungsgruppen sind die Listen von `Weapon.category` und
   * `Armor.armorType`. Ein Wissensgebiet ist eine Fertigkeit mit eigenem
   * Artikel. Gespeichert wird der Name; die Prüfung hält ihn nicht fest,
   * denn ein Name ist der heutige Stand.
   *
   * Sie hiess `Skills` und trug nur die Hälfte davon. Die andere Hälfte
   * stand als freier Text am Statblock (`languages`, `saves`, `skills`) —
   * dieselbe Sache zweimal, einmal als Liste und einmal als Satz, und
   * gefüllt war fast immer nur eine davon.
   *
   * Der **Übungsbonus** steht hier bewusst nicht: an einem Statblock ist
   * er gegeben (`Statblock.prof`), an einer Figur gerechnet
   * (`CharacterInfo.proficiency` aus der Stufe). Ein drittes Feld hier
   * wäre die Zahl, die als erste veraltet.
   */
  Proficiencies: {
    schema: {
      type: 'object',
      properties: {
        /**
         * **Ein Feld für alle Übungen**, und es zieht seine Werte aus sechs
         * Listen: Fertigkeiten, Werkzeuge, Sprachen, Waffengruppen,
         * Rüstungsgruppen und (Hausregel) Wissensgebiete.
         *
         * Vorher stand je Sorte ein Feld — `proficient`, `languages`,
         * `tools`, `armor`, `weapons`, `knowledge` —, also dieselbe Frage
         * sechsmal, und die siebte Sorte hätte ein siebtes Feld gebraucht.
         * Woher ein Wert kommt, sagt die Liste, in der er steht
         * (`enumSource`); der Bogen gruppiert danach, ohne dass es im Feld
         * stünde.
         */
        proficient: {
          type: 'array',
          title: 'Proficient in',
          items: { type: 'string' },
          enumRef: PROFICIENCY_SOURCES,
          enumWhere: TOOLS_ONLY,
        },
        /* Dieselben Listen: Expertise ist eine Übung, die doppelt zählt. */
        expertise: {
          type: 'array',
          title: 'Expertise in',
          items: { type: 'string' },
          enumRef: PROFICIENCY_SOURCES,
          enumWhere: TOOLS_ONLY,
        },
        /* Rettungswürfe sind Attribute und sonst nichts — eine Liste aus
           **einer** Zeile, und genau das ist der Unterschied zur Probe am
           Rezept, die genau eines nennt. */
        saves: {
          type: 'array',
          title: 'Saving throws',
          items: { type: 'string' },
          enumRef: 'Ability',
          glossary: 'Saving throw',
        },
      },
    },
  },

  /**
   * Rezepte (REQ-184). Die Eingaben stehen nicht hier, sondern an
   * `needs`-Kanten: ein Material ist ein Artikel, und wie viel davon ein
   * Rezept braucht, gehört an die Verbindung zwischen beiden. Eine Liste
   * von Namen im Feld wäre eine zweite Wahrheit neben dem Materialartikel —
   * und die erste, die veraltet, wenn jemand den Namen ändert.
   */
  RecipeInfo: {
    schema: {
      type: 'object',
      properties: {
        /* **Der Beruf ist einer der `Trade`-Artikel**, gespeichert beim
           Namen (T-196) — wie das Werkzeug. Die Art schlägt vor, sie hält
           nicht (`enumHolds`): ein Rezept aus einem Regelwerk darf einen
           Beruf nennen, den hier noch niemand angelegt hat. Ein Beruf
           findet seine Rezepte auch über seine Aliasse. */
        trade: { type: 'string', suggest: true, title: 'Trade', enumRef: 'Trade' },
        /* **Das Werkzeug ist eines der Werkzeug-Artikel**, gespeichert
           beim Namen (E-020, T-099) — wie die Werkzeugübung, mit der es
           verglichen wird: wer am Rezept arbeitet, braucht Übung in genau
           diesem Werkzeug, und `Proficiencies.proficient` hält Namen
           (F12). Eine Id hier und ein Name dort wären zwei Formen einer
           Frage. */
        tool: { type: 'string', title: 'Tool needed', enumRef: 'Item', enumWhere: TOOLS_ONLY },
        /* Dieselbe Aufzählungszeile wie an der Fertigkeit. `titles` gibt
           ihr hier den Namen „Check", ohne dass es die Liste zweimal
           gäbe — eine Beschriftung ist kein zweites Feld. */
        ability: {
          type: 'string',
          title: 'Check',
          enumRef: 'Ability',
          default: 'int',
        },
        dc: { type: 'number', title: 'DC', default: 12 },
        time: { type: 'string', title: 'Time' },
        // Eine Zahl neben dem Text: „2 Stunden“ liest sich schön und rechnet
        // nicht. Ein Gang unter einem Tag ist eine Sitzung (REQ-184).
        days: { type: 'number', title: 'Days of work', default: 1 },
        /* **Wie viele gelungene Proben die Arbeit braucht** (T-122): manche
           Regelwerke (Kibbles’ Compendium) zählen Fortschritt in Proben je
           Zeitabschnitt statt in Tagen — zwei Stunden, eine Probe. Ohne
           Angabe gilt eine Probe am Ende, wie bisher. */
        checks: { type: 'number', title: 'Crafting checks', min: 1 },
        yieldCount: { type: 'number', title: 'Yield', default: 1 },
        /* **Was die Quelle beim Misslingen vorgibt** — als Text, und es
           gilt nicht (T-165): was ein Misserfolg kostet, ist eine Regel
           des Tisches und steht an der Kampagne (`Campaign.craftFailure`).
           Bis T-165 war es eine Auswahl, die über die Kampagnenregel
           `recipe` galt; zwei Stellen für eine Regel hiessen, dass am Tisch
           niemand wusste, welche zählt. */
        onFailure: { type: 'string', title: 'Source: on a failure' },
      },
    },
  },

  /**
   * **Ein Beruf** (T-196): Schmieden, Alchemie, Verzauberung. Er ist eine
   * Regel mit eigenem Text (die Beschreibung aus dem Regelwerk), und er
   * sagt, **mit welchen Werkzeugen** man ihn ausübt — gespeichert beim
   * Namen wie `Recipe.tool` und die Werkzeugübung, mit der beides
   * verglichen wird. Seine Rezepte nennen ihn (`Recipe.trade`); eine Liste
   * der Rezepte am Beruf wäre die zweite Stelle, die beim nächsten Rezept
   * veraltet. Ein Werkzeug zeigt so, was man damit fertigt: die Rezepte,
   * die es selbst nennen, und die seiner Berufe.
   */
  TradeInfo: {
    schema: {
      type: 'object',
      properties: {
        tools: {
          type: 'array',
          title: 'Tools',
          items: { type: 'string' },
          enumRef: 'Item',
          enumWhere: TOOLS_ONLY,
          description: 'The tools this trade is practised with. A tool lists the recipes of its trades.',
        },
      },
    },
  },

  /**
   * **Ein Material nach Eigenschaft** (T-197): „ein Reagenz, mindestens
   * ungewöhnlich" statt eines festen Gegenstands. Ein Rezept nennt die
   * Gruppe über dieselbe `needs`-Kante wie einen Gegenstand; welche Stücke
   * passen, rechnet `materialFit` aus den Feldern des Stücks
   * (`Material.materialType`, `Item.rarity`, Marken, Name). Eine Liste der
   * Mitglieder gäbe es nur, wenn jemand sie nachführt — die Eigenschaften
   * stehen am Stück ohnehin. Was leer ist, schränkt nicht ein.
   */
  CollectionInfo: {
    schema: {
      type: 'object',
      properties: {
        types: {
          type: 'array',
          title: 'Of the types',
          items: { type: 'string' },
          description: 'Every visible article of these types and their subtypes belongs to the collection, if the other conditions hold too. Empty with no other condition: only what is added by hand.',
        },
        tags: {
          type: 'array',
          title: 'Tagged',
          items: { type: 'string' },
          description: 'Only articles with all of these tags.',
        },
        fields: {
          type: 'array',
          title: 'Field conditions',
          items: { type: 'string' },
          description: 'Type.field:value|value or Type.field:1..3, as in the compendium filter — e.g. Weapon.category:simple melee.',
        },
      },
    },
  },
  MaterialGroupInfo: {
    schema: {
      type: 'object',
      properties: {
        materialTypes: {
          type: 'array',
          title: 'Material types',
          items: { type: 'string' },
          description: 'Any of these material types fits (Material › Material type), e.g. reagent. Empty: any.',
        },
        rarityMin: { type: 'string', title: 'Rarity at least', enumRef: 'Item.rarity', description: 'The least rarity a piece must have.' },
        rarityMax: { type: 'string', title: 'Rarity at most', enumRef: 'Item.rarity', description: 'The highest rarity a piece may have.' },
        tags: {
          type: 'array',
          title: 'Tagged',
          items: { type: 'string' },
          description: 'A piece must carry one of these tags. Empty: no tag needed.',
        },
        items: {
          type: 'array',
          title: 'Or one of these items',
          items: { type: 'string' },
          enumRef: 'Item',
          description: 'Items that always fit, by name — next to whatever the properties above admit.',
        },
      },
    },
  },

  /**
   * **Eine Ersatzregel** (T-197): welche Materialien für welche einspringen
   * dürfen — eine Zusatzregel eines Regelwerks („Pflanzen statt
   * Reagenzien") oder des Tisches. Sie gilt, wo die Kampagne sie nennt
   * (`allowsSubstitution`, Seite „Rules & options"); sonst zählt nur, was
   * das Rezept nennt. Der Text der Regel steht in der Beschreibung, die
   * Felder sagen, was die Rechnung prüft (`materialFit`).
   */
  SubstitutionInfo: {
    schema: {
      type: 'object',
      properties: {
        replaces: {
          type: 'array',
          title: 'Stands in for',
          items: { type: 'string' },
          description: 'The material types this rule replaces (Material › Material type), e.g. reagent.',
        },
        with: {
          type: 'array',
          title: 'Material types that may stand in',
          items: { type: 'string' },
          description: 'Pieces of these material types may be used instead, e.g. plant.',
        },
        withTags: {
          type: 'array',
          title: 'Or items tagged',
          items: { type: 'string' },
          description: 'Pieces with one of these tags may be used instead, too.',
        },
        rarity: {
          type: 'string',
          title: 'Rarity',
          enum: ['same', 'atLeast', 'any'],
          default: 'same',
          description: 'same: the substitute has the rarity the recipe asks for; atLeast: that or rarer; any: rarity does not matter.',
        },
        ratio: { type: 'number', title: 'Pieces per material', min: 1, default: 1, description: 'How many substitutes replace one of the original.' },
      },
    },
  },

  /**
   * **Ein Glossareintrag** (T-242): was ein Begriff heisst, wie er am Tisch
   * wirkt, ein Beispiel und wie er in anderen Sprachen heisst. Die
   * Definition ist `Description.description` (an der Art „Definition"
   * genannt), Aliasse stehen in `Identity` — beides gibt es schon, und eine
   * zweite Stelle dafür wäre die, die beim Umbenennen nicht mitkommt.
   *
   * Die Sorte ist eine Liste am Feld: nur dieses Feld braucht sie. Sie ist
   * der Filter im Handbuch und sagt nichts über die Regel — was ein
   * Zustand bewirkt, steht am Zustand (`explains` zeigt hin).
   */
  GlossaryTermInfo: {
    schema: {
      type: 'object',
      properties: {
        sort: {
          type: 'string',
          title: 'Sort',
          enum: ['app', 'rule', 'condition', 'property', 'action', 'other'],
          default: 'rule',
          description:
            'What kind of term this is: app (a word of Atlas Mentis itself), rule, condition, property (of a weapon or item), action (a kind of action), other. The handbook filters by it.',
        },
        effect: {
          type: 'string',
          format: 'long',
          title: 'How it affects play',
          description: 'What changes at the table when this applies — in a sentence or two.',
        },
        example: {
          type: 'string',
          format: 'long',
          many: true,
          title: 'Examples',
          description: 'A short situation that shows the term at work.',
        },
        translations: {
          type: 'array',
          many: true,
          title: 'Translations',
          description: 'The term in other languages: the word, and a definition if it differs.',
          items: { type: 'object' },
          entry: {
            type: 'object',
            required: ['id', 'lang', 'term'],
            properties: {
              id: { type: 'string', title: 'Id' },
              lang: { type: 'string', title: 'Language', description: 'A language code such as de or fr.' },
              term: { type: 'string', title: 'Term' },
              definition: { type: 'string', format: 'long', title: 'Definition' },
            },
          },
        },
      },
    },
  },

  /**
   * **Ein Fertigungsauftrag** (T-128): was am Auftrag selbst steht und nicht
   * am Rezept, dessen Instanz er ist. Fortschritt in der Einheit des Rezepts
   * (gelungene Proben oder Arbeitstage, `orderNeed`), der Ausgang und die
   * Proben mit ihrem Ergebnis. Geschrieben wird nur über die Routen des
   * Handwerks — ein Ausgang, den jemand in der Maske tippt, hätte kein
   * Material abgerechnet.
   */
  CraftingOrderInfo: {
    schema: {
      type: 'object',
      properties: {
        /* Gearbeitete Tage (Rezepte in Tagen). Der Fortschritt in Proben
           wird aus `checks` gerechnet und nicht gespeichert (T-165, D8). */
        progress: { type: 'number', title: 'Days worked', min: 0, default: 0, readOnly: true },
        outcome: {
          type: 'string',
          title: 'Outcome',
          enum: ['open', 'succeeded', 'failed', 'aborted'],
          default: 'open',
          readOnly: true,
        },
        started: { type: 'string', title: 'Started', readOnly: true },
        /* **Die Proben als Kreise** (T-165): je Kreis `{ mark, by, at,
           total?, nat?, dc?, pending? }` oder `null` (leer); `mark` ist
           `success`, `failure`, `critSuccess` oder `critFailure`. Was sie
           bewirken, rechnet `tallyChecks` beim Lesen; `pending` wartet auf
           die Leitung (`Campaign.craftConfirm`). Löste `rolls` ab
           (Migration 072). */
        checks: { type: 'array', title: 'Checks', items: { type: 'object' }, readOnly: true },
      },
    },
  },

  /**
   * Boards (REQ-111, 157 bis 166). Eine Leinwand, auf der Artikel frei
   * liegen.
   *
   * `rules` ist die Darstellungsauflösung (REQ-161): je Schnittstelle eine
   * Ansicht, die das Board vorschlägt. Die Platzierung darf sie überstimmen —
   * *dieser* Statblock hier soll voll stehen, alle anderen kurz. Priorität
   * also: Platzierung, dann Board-Regel, dann die erste Ansicht.
   *
   * `shapes` und `anchors` liegen als Felder am Board und nicht als Kanten,
   * und das ist kein Rückfall: ein Rechteck zeigt auf nichts. Ein Token zeigt
   * auf einen Artikel, deshalb ist es eine Kante; eine Linie, die zwei
   * Kästen umfasst, ist Zeichnung und gehört dem Board.
   *
   * Ein Anker ist `{ id, name, x, y, zoom? }`; mit `w` und `h` ist er ein
   * **Bereich** (T-073), den die Seite als Reiter zeigt und einklappt.
   *
   * Seit T-339 liegen in `shapes` auch Text (Markdown, mit `[[Verweisen]]`
   * und `{VAR}`, nie eingesetzt gespeichert) und Bilder neben den
   * Zeichnungen (`shapesOf`). `width`/`height` sind keine Grenze mehr,
   * sondern die Mindestgrösse: die Leinwand wächst beim Lesen mit dem
   * Inhalt (`boardExtent`, D8). Der Hintergrund ist ein Bild, eine Farbe
   * oder eine Karte (`backgroundMap`), über der die Kacheln liegen.
   */
  BoardInfo: {
    schema: {
      type: 'object',
      properties: {
        width: { type: 'number', title: 'Width in px', default: 2400 },
        height: { type: 'number', title: 'Height in px', default: 1500 },
        snap: { type: 'number', title: 'Snap to px', default: 10 },
        background: { type: 'string', format: 'asset', title: 'Background' },
        backgroundColor: { type: 'string', title: 'Background colour', description: 'A colour under everything on the board, e.g. #2b2b2b. Empty: the page paper.' },
        backgroundFit: {
          type: 'string',
          title: 'Background image',
          enum: ['stretch', 'tile', 'fixed'],
          default: 'stretch',
          description: 'How the background image lies: stretched over the canvas, tiled, or once at the top left at its own size.',
        },
        backgroundMap: {
          type: 'string',
          format: 'link',
          title: 'Background map',
          target: { interfaces: ['Map'] },
          description: 'A map that fills the canvas under the cards — players see it as in play, only what is uncovered.',
        },
        rules: { type: 'object', title: 'View per interface' },
        shapes: { type: 'array', title: 'Shapes', items: { type: 'object' } },
        anchors: { type: 'array', title: 'Anchors', items: { type: 'object' } },
      },
    },
  },

  /**
   * Begegnungen (REQ-085, 115). `round` und `turn` sind Spielzustand und
   * liegen vorläufig hier — richtig wären Sitzungszustände mit einem
   * Echtzeitkanal (REQ-116). Das ist die Stelle, die dann umzieht; sie steht
   * absichtlich beieinander, damit der Umzug eine Karte betrifft und nicht
   * ein Dutzend Felder.
   */
  EncounterInfo: {
    schema: {
      type: 'object',
      properties: {
        /* Die Schwierigkeit stand hier als Aufzählung von fünf Wörtern und
           an der Szene als freier Text. Sie ist jetzt eine Stufe von 1 bis
           20 und steht einmal, im Typ `Difficulty`. */
        /* Was für eine Begegnung (T-178): mehrere Werte, denn ein
           Gespräch kippt in einen Kampf. Leer heisst „nicht gesagt“, nicht
           „Kampf“ — die Migration 077 setzt `combat` nur, wo schon jemand
           mitkämpft. */
        /* Frei mit Vorschlag (T-423): die Liste `EncounterKind` schlägt vor,
           ein eigenes Wort (Hindernis, Rast …) darf stehen. */
        kind: { type: 'array', title: 'Kind', items: { type: 'string' }, enumRef: 'EncounterKind', suggest: true },
        xpBudget: { type: 'number', title: 'XP budget' },
        /* Wo der Kampf steht, während er läuft — die Initiative schreibt
           es. Es hiess `state`, wie drei weitere Felder in drei weiteren
           Typen; `phase` sagt, was es ist, und lässt `Status` den
           Vorbereitungsstand. */
        phase: {
          type: 'string',
          title: 'Phase',
          enum: ['planned', 'running', 'done', 'skipped'],
          default: 'planned',
        },
        round: { type: 'number', title: 'Round', default: 0 },
        turn: { type: 'number', title: 'Turn', default: 0 },
        surprise: { type: 'string', title: 'Surprise' },
        /* Felder je Art (T-184): sie stehen an der Begegnung selbst und
           nicht an einer Art je Sorte — ein Gespräch kippt in einen Kampf,
           und ein Rätsel kann eine Falle sein. Die Anordnung zeigt sie nur
           bei ihrer Art (`when`); befüllt stehen sie sonst unten in der
           Tabelle. Wer beteiligt ist (Kreaturen, eine Falle als `Hazard`),
           sagt die Kante `features`, die Haltung `regards` an der Kreatur;
           was zu holen ist, `loot` und `tableFor`. */
        /* Rätsel: die Lösung gehört der Leitung (`gmFields`), die
           Hinweise ebenso — je Eintrag freigebbar über eine Information
           (`Encounter.hint#id`), einer nach dem anderen. */
        solution: { type: 'string', format: 'long', title: 'Solution', description: 'How the puzzle is solved. Only the GM sees it.' },
        hint: { type: 'string', format: 'long', many: true, title: 'Hints', description: 'One clue per entry; each can be revealed on its own through an information.' },
        /* Gespräch: worauf es hinausläuft — was die Gegenseite will oder
           was die Gruppe erreichen kann. */
        goal: { type: 'string', format: 'long', title: 'Goal', description: 'What the other side wants, or what the party can achieve.' },
        /* Ressource (und wer will, jede andere Art): die Probe, die über
           den Ertrag entscheidet — „DC 13 Survival, 1d4 rations". */
        check: { type: 'string', title: 'Check', description: 'The check that decides the yield, e.g. DC 13 Survival.' },
      },
    },
  },

  /**
   * Wer diese Figur spielt (REQ-033, 035, 036). Die Zuordnung steht in den
   * Daten und nicht in der Sitzung, damit die Spielleitung sie ändern kann,
   * ohne dass jemand sich neu anmeldet.
   *
   * Gespeichert wird die undurchsichtige Nutzer-Id, nie ein Name: Namen
   * unterscheiden sich je Betrachter, frieren beim Schreiben ein und
   * überleben Menschen.
   */
  /**
   * Eine **Gruppe von Menschen**, nicht von Figuren (REQ-040).
   *
   * Wissen liess sich schon einer `Party` zuteilen, und jedes Mitglied
   * bekam es über `memberOfParty`. Das deckt die Abenteuergruppe ab und
   * sonst nichts: „die Spieler dieser Kampagne" ist etwas anderes. Wer
   * keine Figur hat, wer gerade eine neue baut, wer als Gast zusieht —
   * keiner davon steht in einer Party, und alle sollen dasselbe erfahren.
   *
   * Deshalb eine eigene Art, die **kein** Figurengefüge ist. Ein Konto
   * zeigt auf sie wie auf eine Figur, und `knownBy` darf sie nennen: ein
   * dritter Halter neben Figur und Party, im selben Verfahren.
   */

  /* `Access` gab es hier: `userIds` und `role` an einer Figur, für einen
     Tag auch an der Kampagne. Das sind Angaben **über ein Konto**, und sie
     stehen jetzt am Konto — am Server in `app_user_actor` (welche Figuren)
     und `campaign_member` (welche Rolle in welcher Kampagne). Der Server las
     die Karte nie, `userIds` war in keinem Artikel gefüllt, und eine
     Kontoangabe in einem Artikel wanderte beim Export mit (REQ-199). */

  /**
   * Was für ein Ereignis (REQ-106): era, cataclysm, milestone — ein freies
   * Wort mit Vorschlägen. Die drei waren Zeilen unter `Event` ohne ein
   * eigenes Feld (Abgleich A5, Regel T2); eine Sorte, die einmal eigene
   * Felder braucht, wird wieder eine Zeile, die von `Event` erbt.
   */
  EventInfo: {
    schema: {
      type: 'object',
      properties: {
        kind: { type: 'string', suggest: true, title: 'Kind' },
      },
    },
  },

  /**
   * Was gerade läuft (REQ-116). Es liegt an der Sitzung und im Speicher,
   * nicht im Echtzeitkanal: wer zehn Minuten später dazukommt, muss es auch
   * sehen, und der Kanal wiederholt nichts. Der Kanal trägt nur, was ein
   * Augenblick ist — ein Wurf, ein Zeigen auf die Karte.
   */
  SessionState: {
    schema: {
      type: 'object',
      properties: {
        /* `recap` stand hier neben `Story.summary`, das an der Sitzung
           schon „Recap“ heisst — zweimal dieselbe Frage, und im Bestand nie
           gefüllt (A14, 7.10.). Was hinterher über die Sitzung steht, steht
           in `summary`. */
        /* **Ein Verweisfeld nennt seinen Zieltyp** (`target.interfaces`,
           Untertypen eingeschlossen). Ohne das hielt „Scene in play" die
           Id von irgendetwas — und am Tisch fällt das erst auf, wenn der
           Beamer eine Rüstung zeigt. */
        activeScene: {
          type: 'string', format: 'link', title: 'Scene in play',
          target: { interfaces: ['Scene'] },
        },
        activeEncounter: {
          type: 'string', format: 'link', title: 'Fight in play',
          target: { interfaces: ['Encounter'] },
        },
        activeMap: {
          type: 'string', format: 'link', title: 'Map on the table',
          target: { interfaces: ['Map'] },
        },
        /* **Zwischen Karten wechseln** (T-308): ob Spielende in Play in eine
           Unterkarte hinein- und zur Karte darüber hinauszoomen dürfen —
           und dann nur in Karten, die die Leitung in dieser Sitzung
           freigegeben hat. Vorgabe aus: Spielende bleiben auf der Karte
           auf dem Tisch, Rahmen sind für sie Bild. Es steht an der
           Sitzung, weil es läuft, und nicht an der Karte. */
        mapNavigation: {
          type: 'boolean',
          title: 'Players may change maps',
          default: false,
          description: 'In play, players may zoom into a sub-map or out to the map above — only into maps released in this session. Off: players stay on the map on the table.',
        },
        nowPlaying: { type: 'string', title: 'Now playing' },
        /* **Der Zug auf der Karte** (REQ-206, D56): je Token das Tempo
           dieses Zuges, was davon verbraucht ist und die Parität der
           Diagonalen — `{token, turn, speed, used, parity}`. Das ist
           Sitzungszustand und gehört nicht an die Kreatur: sie ist nicht
           „schon 20 Fuss gelaufen“, nur ihr Zug ist es. `turn` nennt den
           Zug; ein Eintrag aus einem anderen gilt als frisch (D52: mit
           jedem Zug neu). */
        moves: { type: 'array', title: 'Movement this turn', items: { type: 'object' } },
        /* Was auf der Karte geschah — eine Zone betreten, ein Versteckter
           entdeckt (REQ-208, 209). `{at, text}`, neueste zuerst. Es steht
           an der Sitzung, damit wer später dazukommt es lesen kann. */
        log: { type: 'array', title: 'Table log', items: { type: 'object' } },
        partyNote: { type: 'string', format: 'long', title: 'Note for the table' },
        /* Wer schreiben darf (REQ-117). `gm` ist die Vorgabe; `table` heisst,
           dass auch die Spieler die Notiz führen dürfen. Feiner wird es
           erst, wenn jemand den Bedarf zeigt. */
        stewardship: {
          type: 'string',
          title: 'Who may write',
          enum: ['gm', 'table'],
          default: 'gm',
        },
      },
    },
  },

  /**
   * Tabellen (REQ-085, 125, 172, 186). Einträge, die auf einen Artikel
   * zeigen, sind Kanten (`entry`); Einträge, die auf nichts zeigen — ein
   * Name, ein Satz, ein Wetter — stehen in `rows`. Dieselbe Trennlinie wie
   * bei den Formen auf dem Board und den Aufgaben im Auftrag.
   *
   * Gewichte statt Bereiche: „1–3, 4–5, 6" von Hand zu führen bricht, sobald
   * jemand eine Zeile einfügt. Die Bereiche rechnet die Seite aus, der
   * Würfel steht daneben und heisst, womit gewürfelt wird, wenn jemand am
   * Tisch selbst würfeln will.
   */
  TableInfo: {
    schema: {
      type: 'object',
      properties: {
        kind: {
          type: 'string',
          title: 'Kind',
          /* `deck` (T-087): ein Kartendeck — eine Karte ziehen heisst auf
             ihm würfeln, je Karte ein `entry` mit ihrer Anzahl als Gewicht.
             `crafting` (REQ-437): eine Tabelle für Looting, Gathering oder
             Harvesting — sie steht unter Play › Crafting, der Abschnitt
             kommt aus ihrer Marke oder ihrem Namen (`craftTableSection`). */
          enum: ['loot', 'encounter', 'name', 'shop', 'event', 'generic', 'deck', 'crafting'],
          default: 'generic',
          description: 'What the table is for. Crafting tables (looting, gathering, harvesting) show on Play › Crafting; tag them looting, gathering or harvesting to pick the section.',
        },
        die: { type: 'string', suggest: true, title: 'Die', default: '1d100' },
        /* **Spalten (M8):** die Beschriftungen einer Nachschlagetabelle. Mit
           ihnen ist eine Zeile in `rows` eine Liste von Zellen (`cells`),
           nicht nur ein Satz mit Gewicht; ohne sie bleibt die Tabelle ein
           Würfeltopf. Die gewichteten Einträge, die auf Artikel zeigen,
           bleiben `entry`-Kanten. */
        columns: { type: 'array', title: 'Columns', items: { type: 'string' } },
        rows: { type: 'array', title: 'Plain entries', items: { type: 'object' } },
        /* Eine Notiz zur Tabelle ist eine Notiz — `Notes.note` kann mehrere
           und lange. Zwei Felder namens „Note" untereinander hiesse, beide
           durchsuchen zu müssen. */
      },
    },
  },

  /**
   * Was an einem Artikel noch zu tun ist (REQ-189, 190). Einträge, die auf
   * nichts zeigen — dieselbe Regel wie bei den Aufgaben im Auftrag. Der
   * Unterschied zum Auftrag ist der Adressat: eine Quest-Aufgabe ist für die
   * Gruppe, ein Todo für die Spielleitung.
   *
   * `at` ist die Zeit der Notiz, nicht der Erledigung: „das habe ich mir
   * mitten in der Sitzung notiert" ist die Angabe, die hilft.
   */
  Todos: {
    schema: {
      type: 'object',
      properties: {
        items: { type: 'array', title: 'Items', items: { type: 'object' } },
      },
    },
  },

  /**
   * Erkundungsstand eines Ortes (REQ-169). Drei Stufen, nicht zwei:
   * „verborgen" heisst, die Gruppe weiss nicht einmal, dass es ihn gibt;
   * „entdeckt" heisst, sie weiss davon und war nicht dort; „erkundet"
   * heisst, sie war da. Zwei Stufen könnten „wir haben davon gehört" nicht
   * abbilden, und genau daraus entsteht das Reisen.
   *
   * Das ist nicht dasselbe wie Sichtbarkeit und nicht dasselbe wie Wissen:
   * ein Ort kann bekannt und trotzdem unerkundet sein.
   */
  /**
   * **Ausbau eines Gebäudes** (T-479, REQ-397; vorbereitet in T-470): die
   * Stufe, auf der ein Betrieb steht, und als was ein Bauplatz betrieben
   * wird, nachdem die Leitung die Wahl der Gruppe bestätigt hat. Was eine
   * Stufe bringt und kostet, steht nicht hier, sondern an den Kanten
   * `hasStage` — am Ort selbst oder an der Regel, als die er betrieben
   * wird. Gerechnet wird beim Lesen (`developmentOf`, D8).
   */
  Development: {
    schema: {
      type: 'object',
      properties: {
        stage: {
          type: 'number',
          min: 0,
          max: 10,
          title: 'Stage',
          description: 'The stage this building is developed to. 0: an empty lot or a building not yet run. What each stage brings and costs is on the stages (has stage edges) of the place or of what it is run as.',
        },
        business: {
          type: 'string',
          format: 'link',
          title: 'Run as',
          target: { interfaces: ['Rule'] },
          description: 'What this building is run as — one of the build options of the lot, chosen by the group and confirmed by the GM. Its stages apply when the place has none of its own.',
        },
      },
    },
  },

  /**
   * **Eine Ausbaustufe als eigener Artikel** (REQ-400, D104; Grundlage
   * T-479): was die Stufe bringt (`bonus`), was sie in Gold kostet
   * (`gold`) und was vorher gelten muss (`requirements`, als Satz). Die
   * Materialien hängen mit `needs` an (Menge an der Kante, wie am Rezept),
   * eine Stufe, die erreicht sein muss, mit `requires`. Nummer, Kosten im
   * Einzelfall und Ertrag bleiben an `hasStage`: dieselbe Stufe darf an
   * zwei Gebäuden verschieden stehen.
   */
  BuildingStageInfo: {
    schema: {
      type: 'object',
      properties: {
        bonus: {
          type: 'string',
          title: 'Bonus',
          description: 'What a building at this stage brings, in one line — a workshop bonus, a discount, a new service. Without it the description of the stage is the bonus.',
        },
        /* **Grundwerte** (REQ-417, D117): `gold` ist der Preis am
           Bezugsniveau; gezeigt wird Grundwert × Geldniveau der Kampagne
           (`Campaign.weeklyIncome`, `stageEconomy`). Nichts davon wird
           umgerechnet gespeichert (D8). */
        gold: {
          type: 'number',
          min: 0,
          title: 'Base cost (gp)',
          description: 'What developing to this stage costs at the reference money level (a party earning 500 gp a week). The price shown is this times the campaign’s money level; without one it is shown as written. A later stage without a base cost takes half of stage 1. Paying with materials instead: the resources on its needs edges.',
        },
        workers: {
          type: 'number',
          min: 0,
          title: 'Builders',
          description: 'How many workers are bound while this stage is built. Empty: estimated from the base cost.',
        },
        days: {
          type: 'number',
          min: 0,
          title: 'Build time (days)',
          description: 'How many days building this stage takes. Empty: estimated from the base cost. Time does not change with the money level.',
        },
        housing: {
          type: 'number',
          min: 0,
          title: 'Housing',
          description: 'Settlement value: how many residents a building at this stage houses.',
        },
        jobs: {
          type: 'number',
          min: 0,
          title: 'Labour needed',
          description: 'Settlement value: how many workers a building at this stage needs to run.',
        },
        food: {
          type: 'number',
          title: 'Food',
          description: 'Settlement value: food a building at this stage produces (+) or uses (−) each cycle.',
        },
        morale: {
          type: 'number',
          title: 'Morale',
          description: 'Settlement value: what a building at this stage adds to (+) or takes from (−) morale.',
        },
        wealth: {
          type: 'number',
          title: 'Wealth',
          description: 'Settlement value: wealth points each cycle. A point is 100 gp a week at the reference money level — positive is yield, negative is upkeep; both follow the campaign’s money level.',
        },
        requirements: {
          type: 'string',
          format: 'long',
          title: 'Requirements',
          description: 'What must hold before this stage can be built, as a sentence (a mason in the street, the group’s standing with the owner). A stage that must be reached first is a requires edge — that one is checked.',
        },
      },
    },
  },

  /**
   * **Die Werte einer Taverne** (REQ-400, D104; nach „Akt 3 - Taverne“):
   * die Eingaben, aus denen der Server Ansehen, Verpflegung, Unterhaltung
   * und den Erfolg eines Abends rechnet (`tavernAccount`, D8 — nichts davon
   * wird gespeichert). `alley` bleibt leer, solange die Strasse ihn rechnen
   * soll: die mittlere Stufe der betriebenen Gebäude daneben.
   */
  TavernInfo: {
    schema: {
      type: 'object',
      properties: {
        cook: {
          type: 'number',
          min: 0,
          max: 5,
          title: 'Cook (recipe level)',
          description: 'The recipe level the cooks work at, 0 to 5 — 0 while nobody cooks. Fare is cook × kitchen bonus + drinks.',
        },
        kitchen: {
          type: 'number',
          min: 0,
          max: 3,
          default: 1,
          title: 'Kitchen bonus',
          description: 'What the kitchen adds to the cooking, 1 to 2: pots, utensils, a butcher’s block. Multiplies the recipe level.',
        },
        drinks: {
          type: 'number',
          min: 0,
          max: 5,
          title: 'Drinks',
          description: 'What the drinks add to the fare, 0 to 3: standard ale 1, sourced wine and beer more.',
        },
        appeal: {
          type: 'number',
          min: 0,
          max: 1000,
          title: 'Appeal',
          description: 'How the tavern looks, 0 to 1000 points from its furnishings and displays. Adds appeal ÷ 100 to both standing and entertainment.',
        },
        reputation: {
          type: 'number',
          min: 0,
          max: 10,
          title: 'Reputation',
          description: 'The tavern’s reputation in the city, 0 to 10, set by the GM. Adds reputation ÷ 10 to its standing.',
        },
        contentment: {
          type: 'number',
          min: -5,
          max: 10,
          title: 'Contentment bonus',
          description: 'Performances, exhibitions and how content the guests were last week. Added to the entertainment.',
        },
        alley: {
          type: 'number',
          min: 0,
          max: 10,
          title: 'Alley (by hand)',
          description: 'Leave empty: the street computes it — the average stage of the buildings run beside the tavern. Set it only to override that. Adds alley ÷ 10 to the standing.',
        },
        seats: {
          type: 'number',
          min: 0,
          title: 'Seats',
          description: 'How many guests the tavern seats. Shown with the evening; not yet part of the reckoning.',
        },
        evenings: {
          type: 'number',
          min: 0,
          max: 7,
          default: 7,
          title: 'Evenings open',
          description: 'How many evenings a week the tavern is open, 0 to 7. The week’s income is the success of an evening times this.',
        },
        supplies: {
          type: 'number',
          min: 0,
          max: 100,
          default: 20,
          title: 'Supplies (% of income)',
          description: 'What restocking food and drink costs each week, as a percentage of the income. Subtracted in the weekly balance.',
        },
        wage: {
          type: 'number',
          min: 0,
          default: 0.1,
          title: 'Wage per level (gp)',
          description: 'What each member of staff earns per level and evening, in gold — 0.1 is one silver. Staff are creatures that “work at” the tavern.',
        },
        license: {
          type: 'number',
          min: 0,
          default: 1,
          title: 'Licences per week (gp)',
          description: 'What the guild licences cost each week, in gold. Subtracted in the weekly balance.',
        },
        /* **Die Zustände dieser Woche** (D112): wie `Vitals.conditions` an
           einer Kreatur, die Ids von `Condition`-Artikeln, deren Wirkungen
           auf `tavern.*` zielen. „Roll the week" setzt sie aus der Zeile der
           Ereignistabelle; die Leitung darf sie auch von Hand setzen. */
        conditions: {
          type: 'array', format: 'link', title: 'Conditions this week',
          items: { type: 'string' },
          target: { interfaces: ['Condition'] },
          description: 'What holds for the tavern this week — conditions whose effects target tavern values (tavern.drinks add -1, tavern.income add 50). Rolling the week sets them from the event row.',
        },
      },
    },
  },

  Explored: {
    schema: {
      type: 'object',
      properties: {
        state: {
          type: 'string',
          title: 'State',
          enum: ['hidden', 'discovered', 'explored'],
          default: 'hidden',
        },
        /* `since` fiel weg — seit wann es den Ort gibt, ist ein Datum,
           und `Time` führt Daten. */
        /* Was beim Ankommen vorgelesen wird — an den Ort, nicht an die
           Kante: man kommt auf mehreren Wegen an und sieht dasselbe. */
        arrival: { type: 'string', format: 'long', title: 'On arrival' },
      },
    },
  },

  /**
   * Wo die Gruppe gerade ist und was die Reise bisher gekostet hat
   * (REQ-170). Die Zehrung zählt Knoten, nicht Stunden: ein Punktreise-Zug
   * ist die Einheit, in der am Tisch gerechnet wird.
   */
  TravelInfo: {
    schema: {
      type: 'object',
      properties: {
        /* Der Knoten, auf dem die Gruppe steht — ein Ort, wie jeder
           Punktreise-Knoten (`partOf` unter dem Ort, der die Reise
           trägt). */
        /* Hier stand `at`, ein Verweis auf einen Ort, den die Punktreise
           schrieb — neben dem Gruppen-Token auf der Karte eine zweite
           Wahrheit (Abgleich A6, 7.10.). **Das Token sagt, wo die Gruppe
           ist**; die Karte bildet es ab, jede gröbere durch den Rahmen
           ihrer Unterkarte, und die Punktreise setzt es um, statt ein Feld
           zu schreiben. Wanderung: `prototype/migration/ort-am-token.mjs`. */
        /* **Zähler, die am Tisch gesetzt werden** (`alwaysEdit`): Tag,
           Wache und die beiden Zehrungen ändern sich an jedem Knoten. Erst
           „Bearbeiten" zu sagen sind drei Klicks für eine Zahl, und das
           mitten im Marsch. Am Feld und nicht am Typ: das Motto einer
           Gruppe ist keine, die sich unterwegs ändert. */
        day: { type: 'number', title: 'Day', default: 1, alwaysEdit: true },
        watch: { type: 'number', title: 'Watch', default: 1, alwaysEdit: true },
        sinceRation: { type: 'number', title: 'Nodes since rations', default: 0, alwaysEdit: true },
        sinceLight: { type: 'number', title: 'Nodes since light', default: 0, alwaysEdit: true },
        /* Was jede Figur an diesem Knoten tut (REQ-171): Figur-Id →
           Id eines Regelartikels mit `kind: travel`. Wird beim Weiterziehen
           geleert, weil eine Handlung zum Knoten gehört und nicht zur
           Figur. Die Handlungen selbst sind Artikel, keine Einstellung
           (Abgleich A3). */
        actions: { type: 'object', title: 'Actions at this node' },
      },
    },
  },

  /**
   * Eine Ebene (REQ-004). Sie ist ein Artikel, kein Registereintrag: sie
   * trägt einen Namen, eine Beschreibung, eine Quellenangabe und — vor
   * allem — Kanten. „Welche Ebene bringt diesen Artikel mit?" ist damit ein
   * Rückbezug wie jeder andere.
   *
   * `order` ist die Spezifität: höher schlägt niedriger, wenn zwei Ebenen
   * dasselbe anfassen. Das Grundregelwerk steht unten, die Kampagne oben.
   *
   * `book` ist ein Buch aus 5e.tools (T-081, E-017): je Buch eine Ebene,
   * damit eine Kampagne die Bücher aufschaltet, die sie nutzt. Wie jedes
   * `kind` beschreibt es nur — die Kampagnenseite gruppiert danach, die
   * Ausfuhr lässt es als Regelwerk weg; wer was sieht, sagt es nicht.
   *
   * `adventure` ist ein Abenteuer aus 5e.tools (T-082, REQ-240): seine
   * Kapitel, Abschnitte, Begegnungen und Karten, dazu die NSC, die es
   * mitbringt. Die Kampagne schaltet es auf wie ein Buch und passt es über
   * `overrides` in ihrer eigenen Ebene an (E-018) — das Original bleibt.
   */
  /**
   * **Wer die Vergleichsebenen einer Kampagne sieht** (T-092, E-021 d).
   * Vergleichsebenen sind nicht im Spiel; ihre Fassungen stehen auf Wunsch
   * an den Feldern. Vorgabe: nur die Leitung — ein Spieler, der die
   * 2024-Fassung eines Zaubers sieht, den die Runde nach 2014 spielt, sieht
   * etwas, das am Tisch nicht gilt. Die Leitung kann es freigeben.
   */
  /**
   * **Der Stand der Kampagne** (REQ-411, REQ-412): ein eigener Typ und
   * keine Felder von `CampaignInfo` — die sind Regeloptionen (T-190), und
   * welche Sitzung gerade läuft ist keine Regel. Eigene Karte
   * `CampaignState` an der Kampagne.
   */
  CampaignState: {
    schema: {
      type: 'object',
      properties: {
        /* **Der Stand der Kampagne** (REQ-411, 02.12.2026): welche Sitzung
           gerade dran ist und ob die Leitung vorbereitet oder spielt. Gesetzt
           in der Leitungsansicht von Play; Play nimmt die Sitzung, wenn die
           Adresse keine nennt, und die Leitung sieht im Modus `prep` zuerst
           das Kampagnenboard. **Ohne Vorgabe:** nicht gesetzt verhält sich
           Play wie vorher (Karte zuerst, kein Hinweis). Gelesen über
           `campaignStateOf`. */
        currentSession: {
          type: 'string',
          format: 'link',
          title: 'Current session',
          description: 'The session at the table now. Play opens it for everyone unless a link names another session.',
          target: { interfaces: ['Session'] },
        },
        mode: {
          type: 'string',
          title: 'Mode',
          description: 'Preparing or playing. While preparing, the GM’s Play opens on the campaign board and players see that the session has not started.',
          enum: ['prep', 'play'],
        },
        /* **Weitere Boards in Play** (REQ-412): Boards, die die Leitung in
           Play zur Wahl hat, neben denen der Sitzung und der Kampagne. Nur
           für die Leitung — die Spieleransicht bleibt, wie sie ist. */
        playBoards: {
          type: 'array',
          format: 'link',
          title: 'Boards in Play (GM)',
          description: 'More boards the GM can switch to in Play, besides the session’s and the campaign’s. Players do not see this choice.',
          items: { type: 'string' },
          target: { interfaces: ['Board'] },
        },
      },
    },
  },
  CampaignInfo: {
    schema: {
      type: 'object',
      properties: {
        compareFor: {
          type: 'string',
          title: 'Compare layers visible to',
          enum: ['gm', 'players'],
          default: 'gm',
        },
        /* **Wo Spielende landen** (T-342): auf dem Kampagnenboard (Vorgabe)
           oder im Kompendium. Die Leitung behält ihren Start; gelesen über
           `playerStartOf`. */
        playerStart: {
          type: 'string',
          title: 'Players start on',
          description: 'Where players of this campaign land after signing in: the campaign board or the compendium.',
          enum: ['board', 'compendium'],
          default: 'board',
        },
        /* **Die Sprachen dieser Kampagne** (REQ-251, T-095): welche
           Sprachen am Tisch sinnvoll oder möglich sind. Sprachwahlen im
           Assistenten bieten nur diese an; leer heisst jede. Namen von
           `Language`-Artikeln, wie eine Übung sie hält — die Art schlägt
           vor, die Liste hält nicht (M6). */
        languages: { type: 'array', items: { type: 'string' }, enumRef: ['Language'], title: 'Languages in play' },
        /* **Talente am Tisch** (T-107): nein nimmt das Talent als Ausweg
           einer Wahl weg („Steigerung oder Talent" wird „Steigerung").
           Ohne Angabe ja. */
        feats: { type: 'boolean', title: 'Feats allowed', default: true },
        /* **Trefferpunkte je Stufe** (T-194): würfeln, den Durchschnitt
           nehmen, oder je Stufe selbst wählen (5e). Ohne Angabe wählen.
           Gelesen über `hitPointRuleOf`; wandert mit T-132 in ein Modul. */
        hitPoints: {
          type: 'string',
          title: 'Hit points per level',
          description: 'How a level beyond the first adds hit points in the character builder: roll the hit die, take its average, or either.',
          enum: ['either', 'average', 'roll'],
          default: 'either',
        },
        /* **Wie diese Kampagne Inventar zählt** (T-127): im Raster nach
           Basils Blatt, nach Gewicht mit Tragestufen, oder nach Slots.
           Gelesen über `inventoryRulesOf`; wandert mit T-132 in ein Modul. */
        inventory: {
          type: 'string',
          title: 'Inventory rules',
          enum: ['grid', 'weight', 'slots'],
          default: 'grid',
        },
        /* **Wie Gegenstände mit Enhancements kosten** (T-300, E-107):
           Grundpreis und Aufpreise zusammen, nur der Grundpreis, oder gar
           nicht gerechnet (dann setzt die Leitung ihn von Hand). Gelesen
           über `itemPricingOf`. */
        itemPricing: {
          type: 'string',
          title: 'Item prices',
          description: 'How the price of a piece with enhancements (+1, silvered …) is worked out: base price plus surcharges, base price only, or not calculated.',
          enum: ['combined', 'base', 'none'],
          default: 'combined',
        },
        /* **Wer Enhancements anhängt** (T-300 Punkt 4): vorbereitet für
           das Handwerk; heute hängt nur die Leitung an. Gelesen über
           `enhancementsByOf`. */
        enhancementsBy: {
          type: 'string',
          title: 'Enhancements added by',
          description: 'Who may put an enhancement on a piece. Players only once crafting offers it; until then, the GM.',
          enum: ['gm', 'players'],
          default: 'gm',
        },
        /* **Wie lange Unverstautes liegen darf** (T-140): beliebig lange,
           bis die Sitzung endet, oder bis der Tisch weiterzieht (Szene,
           Kampf oder Karte der Sitzung wechseln). Danach bleibt es als
           `leftBehind` an der Sitzung. Gelesen über `stowingRuleOf`;
           wandert mit T-132 in ein Modul. */
        stowing: {
          type: 'string',
          title: 'Unstowed items',
          enum: ['anytime', 'bySessionEnd', 'immediately'],
          default: 'anytime',
        },
        /* **Die Regeln des Handwerks** (T-128, T-165): was eine misslungene
           Probe tut, was eine natürliche 20 und 1, und ob eine Probe der
           Spielenden erst mit der Leitung gilt. Gelesen über
           `craftRulesOf`; wandert mit T-132 in ein Modul. **Nur hier** —
           das Rezept nennt die Vorgabe seiner Quelle als Text, und sie
           gilt nicht; die Auswahl `recipe` gibt es seit T-165 nicht mehr. */
        craftFailure: {
          type: 'string',
          title: 'Crafting: on a failed check',
          enum: ['noProgress', 'progressLost', 'materialsLost', 'halfLost', 'nothingLost', 'custom'],
          default: 'halfLost',
        },
        craftCritSuccess: {
          type: 'string',
          title: 'Crafting: on a natural 20',
          enum: ['asSuccess', 'double'],
          default: 'asSuccess',
        },
        craftCritFailure: {
          type: 'string',
          title: 'Crafting: on a natural 1',
          enum: ['asFailure', 'progressLost', 'materialsLost'],
          default: 'asFailure',
        },
        craftConfirm: {
          type: 'string',
          title: 'Crafting: player checks count',
          enum: ['gm', 'player'],
          default: 'gm',
        },
        /* **Wie Blaupausen gelernt werden** (T-280, REQ-349): alle (Kibbles),
           nur Beigebrachtes, oder bis zu einer Seltenheit je Werkzeugübung.
           Gelesen über `craftRulesOf`, gerechnet in `blueprintKnown`. */
        craftLearning: {
          type: 'string',
          title: 'Crafting: known blueprints',
          enum: ['all', 'taught', 'rarity'],
          default: 'taught',
        },
        craftLearnRarity: {
          type: 'string',
          title: 'Crafting: blueprints up to',
          enum: ['none', 'common', 'uncommon', 'rare', 'very rare', 'legendary'],
          default: 'common',
        },
        /* **Wer die Würfe der Spielenden sieht** (T-172): der Tisch oder
           nur die Leitung (dann ist jeder Wurf einer Spielerin verdeckt,
           wie ein verdeckter der Leitung). Gilt ab dem Wurf — ein späteres
           Umstellen deckt nichts auf. */
        playerRolls: {
          type: 'string',
          title: 'Player rolls visible to',
          enum: ['table', 'gm'],
          default: 'table',
        },
        /* **Inspiration nach Arcadia** (REQ-407): gilt nur mit der Mechanik
           `inspiration` (Regelsystem „Inspiration"). Gelesen über
           `inspirationRulesOf`. */
        inspirationStart: {
          type: 'string',
          title: 'Inspiration at session start',
          enum: ['reset', 'carry'],
          default: 'reset',
          description: 'With Inspiration (Arcadia): reset — every character starts the session with one inspiration point; carry — one more, up to the proficiency bonus. Potency is always one.',
        },
        /* REQ-410 (Leitung 2.12.): Sitzungsbeginn von selbst oder per Knopf,
           und die Grenze der Punkte — leer der Übungsbonus, 0 keine. */
        inspirationAuto: {
          type: 'string',
          title: 'Inspiration: session start',
          enum: ['manual', 'session'],
          default: 'manual',
          description: 'With Inspiration (Arcadia): manual — the GM presses Start session; session — it happens by itself once a session of this campaign is running at the table (a map, scene or fight set), once per session.',
        },
        /* **Das Geldniveau** (REQ-417, D117): was die Gruppe in einer Woche
           an Gold erwarten darf. Daraus der Faktor für jeden Grundpreis
           eines Gebäudes (`economyRulesOf`); leer heisst Faktor 1. */
        weeklyIncome: {
          type: 'number',
          title: 'Money level (gp per week)',
          min: 0,
          description: 'How much gold the party can expect in a week, all in. Building costs, upkeep and yield are base values times this ÷ 500; empty shows the base values as written. Build time and workers do not change.',
        },
        inspirationMax: {
          type: 'number',
          title: 'Inspiration: maximum points',
          min: 0,
          description: 'With Inspiration (Arcadia): the most inspiration points a character may hold. Empty: their proficiency bonus; 0: no maximum.',
        },
        inspirationLegendary: {
          type: 'string',
          title: 'Inspiration: legendary action',
          enum: ['off', 'on'],
          default: 'off',
          description: 'With Inspiration (Arcadia): whether characters may spend inspiration and a reaction for an extra action at the end of a turn, once per long rest.',
        },
        /* **Regeln am Tisch** (REQ-357): laufen die Regelgraphen im
           Zugplan? An führt der Graph — auch die Gelegenheitsattacke kommt
           dann aus ihrer Regel. Gelesen über `ruleGraphsOn`. */
        ruleGraphs: {
          type: 'string',
          title: 'Rules from graphs',
          enum: ['off', 'on'],
          default: 'off',
        },
        /* **Der Initiative-Tracker** (T-022): ein eigenes System des
           Kampfes. `combat` schaltet ihn ab; die übrigen sagen, was
           Spielende von der Reihe sehen (gesiebt am Server,
           `redactParticipants`), welche Spalten stehen und welche Knöpfe
           die Leitung je Zeile hat. Gelesen über `initiativeRulesOf`.
           Seit T-334 ist `combat` das Initiative-System (E-100): `on` heisst
           „D&D 5e (standard)", weitere Systeme kommen als Werte dazu (T-336). */
        combat: { type: 'string', title: 'Initiative', enum: ['on', 'off'], default: 'on' },
        initNames: { type: 'string', title: 'Unidentified foes shown as', enum: ['cover', 'real'], default: 'cover' },
        initHealth: { type: 'string', title: 'Foes’ health shown to players', enum: ['none', 'coarse', 'exact'], default: 'coarse' },
        initEffects: { type: 'string', title: 'Effects shown to players', enum: ['all', 'party', 'none'], default: 'all' },
        initActions: { type: 'string', title: 'Foes’ actions shown to players', enum: ['hidden', 'shown'], default: 'hidden' },
        /* **Overkill** (T-497, Flee, Mortals!): Schaden über das hinaus,
           was ein Minion noch hatte, nennt der Tracker als Rest für den
           nächsten in Reichweite. Gelesen über `initiativeRulesOf`. */
        overkill: { type: 'string', title: 'Overkill', enum: ['off', 'on'], default: 'off' },
        initColumns: {
          type: 'array',
          title: 'Tracker columns',
          description: 'Which columns the initiative tracker shows, for the GM and the players alike.',
          items: { type: 'string' },
          enum: ['init', 'ac', 'hp', 'effects', 'actions'],
        },
        initQuickActions: {
          type: 'array',
          title: 'Tracker quick actions',
          description: 'Which buttons the GM has on each row of the initiative tracker.',
          items: { type: 'string' },
          enum: ['damage', 'heal', 'effect', 'delay', 'reroll', 'remove'],
        },
        /* **Der Zugplan** (T-325): was Spielende im Kampf über „Plan turn"
           zurechtlegen — aus, nur Bewegung, Bewegung und Aktionen, oder voll
           mit Reaktionen. Gelesen über `turnPlannerOf`. */
        turnPlanner: {
          type: 'string',
          title: 'Turn planner',
          description: 'What players plan on the map during an encounter: off, movement only, movement and actions, or full with reactions.',
          enum: ['off', 'move', 'actions', 'full'],
          default: 'full',
        },
        /* **Die Karte am Tisch** (T-204). `fog`: ein Nebel für die ganze
           Gruppe, oder je Figur — dann sieht jede, was sie selbst (oder
           ihre Gruppe) aufgedeckt hat, und die Leitung die Vereinigung.
           `moves`: ziehen Spielende ausserhalb eines Kampfes frei, oder
           ist ihr Zug ein Vorschlag, den die Leitung bestätigt (im Kampf
           gilt der Zugplan, T-198). `revealOnMove`: deckt ein Zug den Weg
           auf; die Karte darf es überschreiben (`Map.revealOnMove`).
           Gelesen über `mapRulesOf`; wandert mit T-132 in ein Modul. */
        fog: {
          type: 'string',
          title: 'Fog of war',
          description: 'Whether the whole party shares what is revealed, or each character sees only what it revealed itself.',
          enum: ['party', 'player'],
          default: 'party',
        },
        moves: {
          type: 'string',
          title: 'Player moves',
          description: 'Outside an encounter: players move their tokens freely, or a move waits for the GM to confirm it.',
          enum: ['free', 'confirm'],
          default: 'free',
        },
        /* **Wer Tokens zieht** (T-290, E-040): ausser der Leitung niemand,
           die eigenen Figuren, die der Gruppe, dazu die Verbündeten
           (`participates.props.ally`) oder jedes Token. Ob ein Zug sofort
           gilt, sagt weiter `moves`. Gelesen über `mapRulesOf`/`mayMoveToken`. */
        tokenMove: {
          type: 'string',
          title: 'Who moves tokens',
          description: 'Which tokens players may move on a map: none, their own characters, the party, the party and its allies, or every token. The GM always moves everything.',
          enum: ['none', 'own', 'party', 'allies', 'all'],
          default: 'own',
        },
        revealOnMove: {
          type: 'boolean',
          title: 'Moves reveal the way',
          description: 'On a fogged map, a move uncovers the way the token went. A map may say otherwise.',
          default: false,
        },
        /* **Türen** (T-118): öffnen Spielende eine Tür in Reichweite ihrer
           Figur selbst, oder nur die Leitung. Verschlossene bleiben zu. */
        doors: {
          type: 'string',
          title: 'Doors',
          description: 'Who opens and closes doors on the map: players at a door next to their character, or only the GM. Locked doors stay shut either way.',
          enum: ['players', 'gm'],
          default: 'players',
        },
        /* **Platz eines Tokens nach Grösse** (T-317): wie viele Felder ein
           Token einnimmt, wenn es selbst nichts sagt. */
        tokenSizes: {
          type: 'string',
          title: 'Token sizes',
          description: 'How many squares a token covers by the size of its statblock, unless the token says otherwise.',
          enum: ['rules', 'tinyHalf'],
          default: 'rules',
        },
        /* **Übergänge** (T-326): wer Tokens durch Treppen und Portale
           schickt, wann im Kampf, was es kostet und ob die Leitung
           bestätigt. Vorgabe für jeden Übergang, der es nicht selbst sagt
           (`props.rules` am Marker); gelesen über `passageRulesOf`. */
        passageTrigger: {
          type: 'string',
          title: 'Passages: who sends tokens through',
          description: 'Who moves tokens through stairs, ladders and portals: only the GM, players with their own token in the passage, or both.',
          enum: ['gm', 'players', 'both'],
          default: 'both',
        },
        passageWhen: {
          type: 'string',
          title: 'Passages: when in an encounter',
          description: 'During an encounter, when a player may take a passage: any time, only on their own turn, or only in the last turn of the round.',
          enum: ['any', 'turn', 'roundEnd'],
          default: 'any',
        },
        passageMove: {
          type: 'string',
          title: 'Passages: movement it costs',
          description: 'How much movement going through costs during an encounter: nothing, one square, half the speed, or all of it.',
          enum: ['none', 'square', 'half', 'all'],
          default: 'none',
        },
        passageAction: {
          type: 'string',
          title: 'Passages: action it costs',
          description: 'Whether going through costs an action or a bonus action during an encounter.',
          enum: ['none', 'action', 'bonus'],
          default: 'none',
        },
        passageConfirm: {
          type: 'string',
          title: 'Passages: GM confirms',
          description: 'Whether the GM confirms a player going through: like any move (Player moves), always, or never.',
          enum: ['moves', 'always', 'never'],
          default: 'moves',
        },
        /* **Kartenverknüpfungen** (T-327, `mapLinkDefaultsOf`): wie eine
           verlinkte Unterkarte auf der Karte darüber steht — für die
           Leitung und die Spielenden getrennt —, und ob die Unterkarte die
           Karte darüber blass als Rand zeigt. Eine Verknüpfung darf es
           selbst sagen (Kante `insideMap`). */
        mapLinkShow: {
          type: 'string',
          title: 'Sub-map links: shown to the GM',
          description: 'How a linked sub-map appears on the map above for the GM: a frame you click to jump in, only the frame, an icon, or nothing (zoom in to enter).',
          enum: ['jump', 'frame', 'icon', 'hidden'],
          default: 'jump',
        },
        mapLinkShowPlayers: {
          type: 'string',
          title: 'Sub-map links: shown to players',
          description: 'How a linked sub-map appears on the map above for players: a frame you click to jump in, only the frame, an icon, or nothing (zoom in to enter).',
          enum: ['jump', 'frame', 'icon', 'hidden'],
          default: 'jump',
        },
        mapLinkOuter: {
          type: 'string',
          title: 'Sub-map links: map above as border',
          description: 'Whether a sub-map shows the map above, faded, around its own image — as far as the map above is released and revealed.',
          enum: ['faded', 'none'],
          default: 'none',
        },
        /* **Werkzeuge je Kartentyp** (T-320): je `Map.kind` die Gruppen
           der Werkzeugleiste. Fehlt eine Art, gilt die Vorgabe
           (`defaultMapTools`); gelesen über `mapToolsOf`. */
        mapTools: {
          type: 'object',
          title: 'Map tools',
          description: 'Which tool groups the map shows for each map kind. A kind left out keeps the default: walls, fog, light, grid, tokens, assets and markers on battle maps; sub-map links, markers and assets on the others.',
        },
        /* **Markeransicht je Kartentyp** (T-214): `{ world: 'symbol' }`;
           gelesen über `kindMarkerViewOf`. Fehlt eine Art, gilt die
           Vorgabe der Artikelart. */
        markerViews: {
          type: 'object',
          title: 'Marker view by map kind',
          description: 'How markers stand on maps of each kind: symbol, name, image or quick card. A kind left out follows the article type; a map or a single marker can say otherwise.',
        },
      },
    },
  },

  /**
   * **Eine Ebene beschreibt sich selbst** (T-088, REQ-245): voller Titel
   * ist ihr Name, dazu das Kürzel, unter dem ihre Artikel ihre Quelle
   * nennen („XGE"), Erscheinen, Autor und Regelstand (`version`); bei
   * einem Abenteuer die Stufen und der Handlungsstrang. Der Importer
   * füllt sie, die Leitung darf sie ändern. Was sie enthält, wird
   * gerechnet und nicht gespeichert (D8).
   *
   * `kind: 'group'` (E-022 b): die Ebene enthält andere Ebenen, die mit
   * `partOf` an ihr hängen; schaltet eine Kampagne sie auf, sind alle
   * Mitglieder im Spiel.
   *
   * `groupBy` an einer Gruppe (T-094): `publisher` heisst, sie ordnet nach
   * Herausgeber (Official, Partnered …), sonst nach Kategorie. Der
   * Herausgeber einer Ebene ist die Herausgeber-Gruppe, an der sie hängt,
   * und wird gerechnet (`publisherOf`), nicht gespeichert.
   */
  /**
   * **Ein Regelsystem ist eine Ebene** (E-166, E-078, E-100): Inventory,
   * später Crafting, Travel … — der Bereich, in dem Regelmechaniken
   * stecken. `sort` sagt, welcher Bereich der Regeloptionen (`RULE_SORTS`)
   * es ist. Als Gruppe (`Layer.kind: 'group'`) bringt es aufgeschaltet
   * seine Mechaniken mit; jede lässt sich einzeln ausnehmen und umsortieren
   * (E-091).
   */
  RuleSystemInfo: {
    schema: {
      type: 'object',
      properties: {
        sort: {
          type: 'string',
          title: 'Rule area',
          enum: ['inventory', 'partyInventory', 'items', 'crafting', 'abilities', 'equipment', 'character', 'magic', 'creatures', 'travel', 'units', 'map', 'combat', 'table'],
          description: 'Which area of Rules & options this rule system covers, such as inventory. A rule system is a module; its rule mechanics are the systems a campaign picks from.',
        },
      },
    },
  },

  /**
   * **Eine Regelmechanik ist eine Ebene** (E-166): Grid, Weight, Slots,
   * Default shapes — eine Option eines Regelsystems (`partOf`), die sagt,
   * mit welchen anderen sie zusammen gilt (Kante `compatibleWith`), welche
   * sie erweitert (`extendsMechanic`) und welche sie ausschliesst
   * (`excludesMechanic`, E-100). Was gilt, rechnet `mechanicSelection`.
   * `method` ist das Wort, das die Laufzeit ausführt; was am Tisch zählt,
   * wählt vorerst `Campaign.inventory`.
   */
  RuleMechanicInfo: {
    schema: {
      type: 'object',
      properties: {
        method: {
          type: 'string',
          title: 'Mechanic',
          enum: ['weight', 'slots', 'grid', 'shapes', 'crafting', 'recipeLearning', 'inspiration'],
          description: 'What the app runs for this mechanic: weight, slots, the grid, default shapes for items, crafting with recipes, learning recipes (common ones known from the start, others taught), or inspiration after Arcadia (points and potency).',
        },
        /* **Was liegen bleibt** (REQ-408, D115): eine Einstellung der
           Raster-Mechanik. Ohne Angabe `party`. */
        leftOver: {
          type: 'string',
          title: 'Left lying',
          enum: ['party', 'floor'],
          description: 'Grid: what happens to items not stowed when the session ends or the table moves on (the campaign’s stowing rule). party — they go into the party inventory, still not stowed; floor — they are left behind where the session is. Empty: party.',
        },
      },
    },
  },

  /**
   * **Vorgabeformen** (T-394, E-165): Gruppen und Werte je Gegenstand,
   * beim Lesen aufgelöst (`defaultShapeOf`, D8). Gesetzt in der Übersicht
   * Rules & options › Inventory › Shapes und am Element Shape — in der
   * Feldtabelle stünden nur Listen von Schlüsseln (`editOnly`).
   */
  ShapeDefaults: {
    schema: {
      type: 'object',
      properties: {
        shapeGroups: {
          type: 'array',
          many: true,
          editOnly: true,
          facet: false,
          title: 'Shape groups',
          description: 'Groups of items that share a shape and stack size, unless an item says otherwise.',
          items: { type: 'object' },
          entry: {
            type: 'object',
            required: ['id', 'name'],
            properties: {
              id: { type: 'string', title: 'Key' },
              name: { type: 'string', title: 'Name' },
              section: { type: 'string', title: 'Section' },
              rows: { type: 'array', format: 'grid', title: 'Shape', items: { type: 'string' } },
              stackSize: { type: 'number', min: 1, title: 'Stack size' },
              carryable: { type: 'boolean', title: 'Carried in the inventory', default: true },
              ref: { type: 'string', format: 'link', title: 'Reference item', target: { interfaces: ['Item'] } },
              rule: { type: 'string', title: 'Which items' },
              note: { type: 'string', title: 'Note' },
              rank: { type: 'number', title: 'Order' },
              shapes: { type: 'array', title: 'Shapes by price', items: { type: 'object' } },
              tiers: { type: 'array', title: 'Price tiers (gp)', items: { type: 'number' } },
            },
          },
        },
        shapeItems: {
          type: 'array',
          many: true,
          editOnly: true,
          facet: false,
          title: 'Item shapes',
          description: 'Per item: its group, its reference item, its own shape or stack size, and the inventory image that fits the shape.',
          items: { type: 'object' },
          entry: {
            type: 'object',
            required: ['id'],
            properties: {
              id: { type: 'string', format: 'link', title: 'Item', target: { interfaces: ['Item'] } },
              group: { type: 'string', title: 'Group' },
              ref: { type: 'string', format: 'link', title: 'Reference item', target: { interfaces: ['Item'] } },
              rows: { type: 'array', format: 'grid', title: 'Shape', items: { type: 'string' } },
              stackSize: { type: 'number', min: 1, title: 'Stack size' },
              /* Das Inventarbild als Beitrag dieser Ebene (Basil, 01.12.2026). */
              image: { type: 'string', format: 'asset', title: 'Inventory image', description: 'An image that fits the shape; shown in the grid unless the item names its own.' },
            },
          },
        },
      },
    },
  },

  LayerInfo: {
    schema: {
      type: 'object',
      properties: {
        kind: {
          type: 'string',
          title: 'Kind',
          /* `player`: die Spielerebene eines Kontos in einer Kampagne (T-164) —
             Beschreibung wie jedes Wort hier; wessen sie ist, steht am Server.
             `test`: eine Ebene zum Ausprobieren, die man wieder leert (T-176). */
          enum: ['system', 'expansion', 'book', 'adventure', 'world', 'pack', 'campaign', 'player', 'test', 'overrides', 'group'],
          default: 'pack',
        },
        order: { type: 'number', title: 'Specificity', default: 10 },
        abbreviation: { type: 'string', title: 'Abbreviation' },
        published: { type: 'string', title: 'Published' },
        author: { type: 'string', title: 'Author' },
        version: { type: 'string', title: 'Rules version' },
        levels: { type: 'string', title: 'Levels' },
        storyline: { type: 'string', title: 'Storyline', suggest: true },
        groupBy: { type: 'string', title: 'Groups by', enum: ['category', 'publisher'] },
        /* **Was die Ebene in Play bringt** (D106, REQ-409):
           ihr Manifest für den Spielschirm. Play zeigt die Dashboards der
           Ebenen, die die laufende Kampagne aufschaltet — das Handwerk aus
           einem Handwerksbuch, die Besitzübersicht aus einem Regelwerk für
           Strassen und Siedlungen, die Boards aus der Board-Ebene. Ein
           Wert ist ein Dashboard, das die Seite kennt; das Brett zeichnet
           Code, ob es da ist, sagt die Ebene. */
        play: {
          type: 'array',
          items: { type: 'string' },
          enum: ['story', 'maps', 'boards', 'crafting', 'holdings', 'inspiration'],
          title: 'In Play',
          description: 'The dashboards this layer brings to Play while a campaign has it in play: story (arcs, sessions, scenes), boards, maps, crafting, holdings, inspiration. Empty: it brings none.',
          facet: false,
        },
        /* **Was hier angelegt wird** (D106): Arten, die ohne genannte
           und ohne gewählte Schreibebene in diese Ebene kommen — eine
           Sitzung in den Aufbau der Kampagne, ein Board in ihre Boards.
           Gilt die `extends`-Kette hoch. */
        takes: {
          type: 'array',
          items: { type: 'string' },
          title: 'New articles of',
          description: 'Kinds of article that are created in this layer when nobody names or chooses another — a session in the campaign’s structure, a board in its boards. Subtypes count.',
          facet: false,
        },
        /* **Die Vorgabe der Ebene für ihre Artikel** (T-252, E-098) — nicht
           zu verwechseln mit `Visibility.audience` der Ebene selbst (wer die
           Ebene sieht). Gilt überall, wo die Kampagne nichts sagt; liegt
           ein Artikel in mehreren Ebenen, gilt die engste Vorgabe. */
        defaultAudience: {
          type: 'string',
          title: 'Articles visible to',
          enumRef: 'Audience',
          description: 'Who sees the articles of this layer, unless the campaign or the article says otherwise. Empty: everyone.',
          facet: false,
        },
      },
    },
  },

} satisfies Record<string, FieldGroup>;
