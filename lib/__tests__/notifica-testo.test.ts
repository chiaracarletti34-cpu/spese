import { describe, test, expect } from '@jest/globals';
import { reminderBody } from '../reminder';
import { REPEAT_OPTIONS, labelOf, perMonthOf, ruleOccurrences, weeklyDates } from '../recurring';
import { parseLine } from '../parser';

const base = { isEstimate: false, rangeCents: null, date: '2026-12-20', status: 'planned' as const };

describe('testo delle notifiche', () => {
  test('spesa con saldo', () => {
    expect(reminderBody({ ...base, kind: 'expense', description: 'bollo auto', amountCents: 12000 }, 'Domani', 37000))
      .toBe('Domani: bollo auto – 120,00 € · poi ti restano 370 €');
  });
  test('fissa', () => {
    expect(reminderBody({ ...base, kind: 'expense', description: 'affitto', amountCents: 40000, recurringId: 3 }, 'Oggi', 9040))
      .toBe('Oggi: affitto – 400,00 € (fissa) · poi ti restano 90 €');
  });
  test('senza saldo impostato', () => {
    expect(reminderBody({ ...base, kind: 'expense', description: 'dentista', amountCents: 8000 }, 'Tra 1 ora', null))
      .toBe('Tra 1 ora: dentista – 80,00 €');
  });
  test('conto sotto zero', () => {
    expect(reminderBody({ ...base, kind: 'expense', description: 'tasse', amountCents: 50000 }, 'Domani', -5000))
      .toBe('Domani: tasse – 500,00 € · il conto va a −50 €');
  });
  test('entrata', () => {
    expect(reminderBody({ ...base, kind: 'income', description: 'stipendio', amountCents: -120000 }, 'Domani', 999))
      .toBe('Domani entra: stipendio +1.200,00 €');
  });
});

describe('ripeti settimanale', () => {
  test('date ogni settimana e ogni 2 settimane', () => {
    expect(weeklyDates('2026-12-19', 1, '2027-01')).toEqual(['2026-12-19', '2026-12-26', '2027-01-02', '2027-01-09', '2027-01-16', '2027-01-23', '2027-01-30']);
    expect(weeklyDates('2026-12-19', 2, '2027-01')).toEqual(['2026-12-19', '2027-01-02', '2027-01-16', '2027-01-30']);
  });
  test('occorrenze mensili invariate', () => {
    expect(ruleOccurrences({ startYm: '2026-12', every: 3, day: 31 }, '2027-03').map((o) => o.date)).toEqual(['2026-12-31', '2027-03-31']);
  });
  test('parser', () => {
    const now = new Date(2026, 11, 19);
    for (const [t, every] of [['spesa 50 ogni settimana', 1], ['pulizie 30 ogni 2 settimane', 2], ['palestra 10 settimanale', 1]] as const) {
      const p = parseLine(t, now);
      expect(p.recurring).toBe(true);
      expect(p.unit).toBe('week');
      expect(p.every).toBe(every);
      expect(p.description).not.toMatch(/ogni|settiman/);
    }
    expect(parseLine('affitto 400 ogni mese', now).unit).toBe('month');
  });
  test('etichette e media mensile', () => {
    expect(labelOf({ day: 19, every: 1, startYm: '2026-12', unit: 'week', startDate: '2026-12-19' })).toBe('ogni settimana, di sabato');
    expect(labelOf({ day: 5, every: 1, startYm: '2026-12' })).toBe('il 5 di ogni mese');
    expect(Math.round(perMonthOf({ amountCents: 1200, every: 1, unit: 'week' }))).toBe(5200);
    expect(REPEAT_OPTIONS.map((o) => o.label)).toEqual(['Ogni settimana', 'Ogni 2 settimane', 'Ogni mese', 'Ogni 2 mesi', 'Ogni 3 mesi', 'Ogni 6 mesi', 'Ogni anno']);
  });
});
