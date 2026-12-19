import { describe, test, expect } from '@jest/globals';
import { addMonths, monthLabel, monthOf } from '../months';

describe('mesi', () => {
  test('mese di una data', () => {
    expect(monthOf(new Date(2026, 11, 19))).toEqual({ y: 2026, m: 12 });
  });

  test('avanti e indietro, anche a cavallo d’anno', () => {
    expect(addMonths({ y: 2026, m: 12 }, 1)).toEqual({ y: 2027, m: 1 });
    expect(addMonths({ y: 2026, m: 1 }, -1)).toEqual({ y: 2025, m: 12 });
    expect(addMonths({ y: 2026, m: 5 }, -17)).toEqual({ y: 2024, m: 12 });
  });

  test('titolo', () => {
    expect(monthLabel({ y: 2026, m: 12 })).toBe('Dicembre 2026');
  });
});
