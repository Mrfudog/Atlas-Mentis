/**
 * **Aufdecken ist kein neues Bild** (#541): für Spielende trägt das
 * Kartenbild den Nebelstand in der Adresse (`fog=`, `kartenbild.ts`). Die
 * Karte verglich die ganze Adresse und mass bei jedem Aufdecken neu — die
 * Nebelfläche verschwand, und die Karte stand ganz verdeckt, bis das neu
 * beschnittene Bild geladen war.
 */
import { describe, expect, it } from 'vitest';
import { gleichesKartenbild } from '../src/app/karten/nebel';

describe('map image identity ignores the fog stamp (#541)', () => {
  const adresse = (fog: string, sheet = 's1') => `/api/maps/m1/image?sheet=${sheet}&fog=${fog}`;

  it('treats a new fog stamp on the same sheet as the same image', () => {
    expect(gleichesKartenbild(adresse('a1b2'), adresse('c3d4'))).toBe(true);
  });

  it('keeps fog stamps in the middle or with more parameters apart from the rest', () => {
    expect(gleichesKartenbild('/api/maps/m1/image?fog=a&sheet=s1&v=3', '/api/maps/m1/image?fog=b&sheet=s1&v=3')).toBe(true);
    expect(gleichesKartenbild('/api/maps/m1/image?fog=a&sheet=s1&v=3', '/api/maps/m1/image?fog=b&sheet=s1&v=4')).toBe(false);
  });

  it('sees another sheet or another map as another image', () => {
    expect(gleichesKartenbild(adresse('a', 's1'), adresse('a', 's2'))).toBe(false);
    expect(gleichesKartenbild('/api/maps/m1/image?sheet=s1&fog=a', '/api/maps/m2/image?sheet=s1&fog=a')).toBe(false);
  });

  it('compares plain asset addresses as they are', () => {
    expect(gleichesKartenbild('/api/assets/x?v=1', '/api/assets/x?v=1')).toBe(true);
    expect(gleichesKartenbild('/api/assets/x?v=1', '/api/assets/x?v=2')).toBe(false);
    expect(gleichesKartenbild('', '')).toBe(true);
    expect(gleichesKartenbild('', '/api/assets/x')).toBe(false);
  });

  it('does not mistake a parameter that merely ends in fog for the stamp', () => {
    expect(gleichesKartenbild('/x?nofog=1', '/x?nofog=2')).toBe(false);
  });
});
