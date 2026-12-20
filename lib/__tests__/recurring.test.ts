import { describe, test, expect } from '@jest/globals';
import { instanceDate, instanceRaw, monthsBetween, ymAdd } from '../recurring';
import { parseLine } from '../parser';

describe('spese fisse', () => {
  test('mesi', () => {
    expect(ymAdd('2026-12', 1)).toBe('2027-01');
    expect(ymAdd('2027-01', -1)).toBe('2026-12');
    expect(monthsBetween('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
    expect(monthsBetween('2027-01', '2026-12')).toEqual([]);
  });

  test('giorno che non esiste → ultimo del mese', () => {
    expect(instanceDate('2027-02', 31)).toBe('2027-02-28');
    expect(instanceDate('2027-03', 31)).toBe('2027-03-31');
    expect(instanceDate('2027-01', 5)).toBe('2027-01-05');
  });

  test.each([
    [{ kind: 'expense', description: 'affitto', amountCents: 40000, isEstimate: false, rangeCents: null, tag: 'casa' }, 'affitto 400 #casa'],
    [{ kind: 'expense', description: 'luce', amountCents: 6000, isEstimate: true, rangeCents: [5000, 6000] }, 'luce 50-60'],
    [{ kind: 'expense', description: 'spesa', amountCents: 5000, isEstimate: true, rangeCents: null }, 'spesa ~50'],
    [{ kind: 'income', description: 'stipendio', amountCents: -120000, isEstimate: false, rangeCents: null }, 'stipendio +1.200'],
  ] as const)('testo della riga: %o', (rule, raw) => {
    const r = { tag: null, ...rule } as Parameters<typeof instanceRaw>[0];
    expect(instanceRaw(r)).toBe(raw);
    // e il parser lo rilegge uguale
    const p = parseLine(raw);
    expect(p).toMatchObject({ kind: r.kind, amountCents: r.amountCents, isEstimate: r.isEstimate, tag: r.tag ?? null });
  });
});

import { monthsDue, ruleLabel } from '../recurring';

describe('frequenze', () => {
  test('ogni 3 mesi da gennaio', () => {
    expect(monthsDue('2027-01', '2027-12', 3)).toEqual(['2027-01', '2027-04', '2027-07', '2027-10']);
  });
  test('ogni anno', () => expect(monthsDue('2027-01', '2029-06', 12)).toEqual(['2027-01', '2028-01', '2029-01']));
  test('ogni mese', () => expect(monthsDue('2026-12', '2027-02', 1)).toEqual(['2026-12', '2027-01', '2027-02']));
  test('etichette', () => {
    expect(ruleLabel(5)).toBe('il 5 di ogni mese');
    expect(ruleLabel(10, 3, '2027-01')).toBe('il 10, ogni 3 mesi (da gennaio)');
    expect(ruleLabel(15, 12, '2027-01')).toBe('il 15 gennaio, ogni anno');
  });
});

describe('fisse senza data (s.d.)', () => {
  test('giorno 0 → fine mese, etichetta "senza data"', () => {
    expect(instanceDate('2027-02', 0)).toBe('2027-02-28');
    expect(ruleLabel(0)).toBe('senza data, ogni mese');
    expect(ruleLabel(0, 12)).toBe('senza data, ogni anno');
  });
  test.each(['affitto 400 ogni mese s.d.', 'affitto 400 ogni mese senza data', 'affitto 400 sd ogni mese', 'Affitto 400 Ogni Mese S.D.', 'affitto 400 ogni mese, data da definire'])('%s', (s) => {
    expect(parseLine(s, new Date(2026, 11, 18))).toMatchObject({ recurring: true, noDate: true, amountCents: 40000, description: expect.stringMatching(/^affitto$/i) });
  });
  test('senza "s.d." → noDate false', () => expect(parseLine('affitto 400 il 5 ogni mese').noDate).toBe(false));
});

describe('ogni N giorni', () => {
  const { ruleOccurrences: occ, ruleLabel: label, perMonthOf: perMonth } = require('../recurring');
  test('date ogni 10 giorni dalla partenza', () => {
    expect(occ({ unit: 'day', startYm: '2026-12', startDate: '2026-12-20', every: 10, day: 20 }, '2027-01').map((o: { date: string }) => o.date))
      .toEqual(['2026-12-20', '2026-12-30', '2027-01-09', '2027-01-19', '2027-01-29']);
  });
  test('ogni giorno arriva fino a fine mese', () => {
    const d = occ({ unit: 'day', startYm: '2026-12', startDate: '2026-12-28', every: 1, day: 28 }, '2026-12');
    expect(d.map((o: { date: string }) => o.date)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31']);
  });
  test('etichette', () => {
    expect(label(20, 1, '2026-12', 'day', '2026-12-20')).toBe('ogni giorno');
    expect(label(20, 10, '2026-12', 'day', '2026-12-20')).toBe('ogni 10 giorni');
  });
  test('costo al mese', () => {
    expect(perMonth({ amountCents: 1200, every: 1, unit: 'day' })).toBe(36500);
  });
});
