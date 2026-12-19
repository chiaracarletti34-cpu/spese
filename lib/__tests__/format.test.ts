import { describe, test, expect } from '@jest/globals';
import { formatAmount, formatEuro, formatNumber, formatShortDate } from '../format';
import { shiftMonth } from '../dates';

describe('format', () => {
  test.each([
    [0, '0,00 €'], [5, '0,05 €'], [1250, '12,50 €'], [123456, '1.234,56 €'],
    [100000000, '1.000.000,00 €'], [-2000, '−20,00 €'],
  ])('%i → %s', (c, s) => expect(formatEuro(c)).toBe(s));

  test('stime e range', () => {
    expect(formatAmount(5000, true, null)).toBe('≈ 50 €');
    expect(formatAmount(5050, true, null)).toBe('≈ 50,50 €');
    expect(formatAmount(3500, true, [3000, 4000])).toBe('≈ 30–40 €');
    expect(formatAmount(2000, false, null)).toBe('20,00 €');
  });

  test('compact', () => expect(formatNumber(150000, true)).toBe('1.500'));
  test('data breve', () => expect(formatShortDate('2027-01-05')).toBe('05/01'));

  test('shiftMonth', () => {
    expect(shiftMonth({ y: 2026, m: 12 }, 1)).toEqual({ y: 2027, m: 1 });
    expect(shiftMonth({ y: 2027, m: 1 }, -1)).toEqual({ y: 2026, m: 12 });
    expect(shiftMonth({ y: 2026, m: 5 }, -17)).toEqual({ y: 2024, m: 12 });
  });
});
