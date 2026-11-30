import { describe, expect, it } from 'vitest';
import { abschnittId, HILFE, ueberschriftAnker } from '../src/app/kern/hilfe';

/* Deeplinks in die Hilfe (Handwerk 2, Leitung 30.11.): ein stabiler Anker je Überschrift. */
describe('ueberschriftAnker', () => {
  it('Präfix, zwei Striche, die Überschrift klein mit Strichen', () => {
    expect(ueberschriftAnker('page-crafting', 'Materials')).toBe('page-crafting--materials');
    expect(ueberschriftAnker('workflows', 'Crafting from the dashboard')).toBe('workflows--crafting-from-the-dashboard');
    expect(ueberschriftAnker('x', 'Giving a character a +1 dagger')).toBe('x--giving-a-character-a-1-dagger');
  });
  it('Apostroph und Akzente fallen weg, Ränder auch; leer heisst kein Anker', () => {
    expect(ueberschriftAnker('x', "  What's new — Übersicht! ")).toBe('x--whats-new-ubersicht');
    expect(ueberschriftAnker('x', '')).toBeNull();
    expect(ueberschriftAnker('x', '—')).toBeNull();
    expect(ueberschriftAnker('x', undefined)).toBeNull();
  });
  it('die Überschriften der Seite Crafting, auf die das Dashboard verlinkt, gibt es', () => {
    const s = HILFE.find((x) => x.routes.includes('crafting'))!;
    const da = s.sections.map((a) => ueberschriftAnker(abschnittId(s), a.heading));
    for (const h of ['Trades', 'Crafting orders', 'Recipes', 'Learning recipes', 'Materials', 'Material stock']) {
      expect(da).toContain(ueberschriftAnker('page-crafting', h));
    }
  });
  it('keine Seite hat zwei Überschriften mit demselben Anker', () => {
    for (const s of HILFE) {
      const anker = s.sections.map((a) => ueberschriftAnker(abschnittId(s), a.heading)).filter(Boolean);
      expect(new Set(anker).size, s.title).toBe(anker.length);
    }
  });
});
