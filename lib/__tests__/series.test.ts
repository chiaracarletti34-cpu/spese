import { describe, test, expect } from '@jest/globals';
import { instanceDate, occurrences } from '../series';

describe('spese fisse', () => {
  test('giorno che non esiste → ultimo del mese', () => {
    expect(instanceDate('2027-02', 31)).toBe('2027-02-28');
    expect(instanceDate('2028-02', 31)).toBe('2028-02-29');
    expect(instanceDate('2027-01', 5)).toBe('2027-01-05');
  });

  test('ogni mese, anche a cavallo d’anno', () => {
    expect(occurrences({ startDate: '2026-12-05', every: 1, unit: 'month' }, '2027-02')).toEqual(['2027-01-05', '2027-02-05']);
  });

  test('ogni 3 mesi e ogni anno', () => {
    expect(occurrences({ startDate: '2026-12-10', every: 3, unit: 'month' }, '2027-07')).toEqual(['2027-03-10', '2027-06-10']);
    expect(occurrences({ startDate: '2026-12-15', every: 12, unit: 'month' }, '2028-12')).toEqual(['2027-12-15', '2028-12-15']);
  });

  test('il 31 resta a fine mese', () => {
    expect(occurrences({ startDate: '2027-01-31', every: 1, unit: 'month' }, '2027-03')).toEqual(['2027-02-28', '2027-03-31']);
  });

  test('ogni settimana, anche nello stesso mese', () => {
    expect(occurrences({ startDate: '2026-12-19', every: 1, unit: 'week' }, '2027-01')).toEqual([
      '2026-12-26', '2027-01-02', '2027-01-09', '2027-01-16', '2027-01-23', '2027-01-30',
    ]);
  });

  test('ogni 2 settimane', () => {
    expect(occurrences({ startDate: '2026-12-19', every: 2, unit: 'week' }, '2027-01')).toEqual(['2027-01-02', '2027-01-16', '2027-01-30']);
  });

  test('mese della prima volta: niente da aggiungere', () => {
    expect(occurrences({ startDate: '2026-12-05', every: 1, unit: 'month' }, '2026-12')).toEqual([]);
  });
});
