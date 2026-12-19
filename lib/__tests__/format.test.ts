import { describe, test, expect } from '@jest/globals';
import { formatEuro } from '../format';

describe('formato euro', () => {
  test.each([
    [0, '0,00 €'],
    [5, '0,05 €'],
    [1200, '12,00 €'],
    [120050, '1.200,50 €'],
    [123456789, '1.234.567,89 €'],
    [-1200, '-12,00 €'],
  ])('%i → %s', (cents, out) => {
    expect(formatEuro(cents)).toBe(out);
  });
});
