import { describe, test, expect } from '@jest/globals';
import { choiceIndex, customRule, ruleLabel } from '../repeat';

describe('menu del ↻', () => {
  test('voce scelta', () => {
    expect(choiceIndex({ every: 1, unit: 'month' })).toBe(2);
    expect(choiceIndex({ every: 12, unit: 'month' })).toBe(5);
    expect(choiceIndex({ every: 4, unit: 'month' })).toBe(-1);
  });
  test.each([
    [{ every: 1, unit: 'week' as const }, 'Ogni settimana'],
    [{ every: 3, unit: 'week' as const }, 'Ogni 3 settimane'],
    [{ every: 4, unit: 'month' as const }, 'Ogni 4 mesi'],
    [{ every: 24, unit: 'month' as const }, 'Ogni 2 anni'],
  ])('%o → %s', (r, out) => {
    expect(ruleLabel(r)).toBe(out);
  });
  test('personalizza', () => {
    expect(customRule('2', 'year')).toEqual({ every: 24, unit: 'month' });
    expect(customRule(' 4 ', 'month')).toEqual({ every: 4, unit: 'month' });
    expect(customRule('3', 'week')).toEqual({ every: 3, unit: 'week' });
    expect(customRule('0', 'month')).toBeNull();
    expect(customRule('due', 'month')).toBeNull();
  });
});
