import { describe, test, expect } from '@jest/globals';
import { remindersFor, rawWithAmount } from '../reminder';
import { parseLine } from '../parser';

const base = { kind: 'expense' as const, description: 'palestra', amountCents: 3500, isEstimate: false, rangeCents: null, date: '2027-01-05', status: 'planned' as const };
const NOW = new Date(2026, 11, 16, 2, 0);

const TWO = { days: [1, 0], hour: 9 }; // ora delle spese senza orario: 9
const BOTH = { time: null, alerts: [1440, 0], v: 2 }; // il giorno prima e il giorno stesso

describe('notifiche di una prevista', () => {
  test('il giorno prima e il giorno stesso, alle 9:00', () => {
    const r = remindersFor(base, NOW, TWO, BOTH);
    expect(r.map((x) => x.at)).toEqual([new Date(2027, 0, 4, 9, 0, 0), new Date(2027, 0, 5, 9, 0, 0)]);
    expect(r.map((x) => x.body)).toEqual(['Domani: palestra – 35,00 €', 'Oggi: palestra – 35,00 €']);
  });

  test('il 1° del mese: il giorno prima è l\'ultimo del mese precedente', () => {
    expect(remindersFor({ ...base, date: '2027-03-01' }, NOW, TWO, BOTH)[0].at).toEqual(new Date(2027, 1, 28, 9, 0, 0));
  });

  test('stima → "≈ 35 €"', () => {
    expect(remindersFor({ ...base, isEstimate: true }, NOW, TWO, BOTH)[1].body).toBe('Oggi: palestra – ≈ 35 €');
  });

  test('range → "≈ 30–40 €"', () => {
    expect(remindersFor({ ...base, isEstimate: true, rangeCents: [3000, 4000] }, NOW, TWO, BOTH)[1].body).toBe('Oggi: palestra – ≈ 30–40 €');
  });

  test('entrata prevista → "+1.200,00 €"', () => {
    expect(remindersFor({ ...base, kind: 'income', description: 'stipendio', amountCents: -120000 }, NOW, TWO, BOTH)[1].body)
      .toBe('Oggi entra: stipendio +1.200,00 €');
  });

  test('fatta → niente', () => expect(remindersFor({ ...base, status: 'done' }, NOW, TWO, BOTH)).toEqual([]));
  test('nota → niente', () => expect(remindersFor({ ...base, amountCents: null }, NOW, TWO, BOTH)).toEqual([]));

  test('domani: solo "Oggi" se le 9 di oggi sono passate', () => {
    const r = remindersFor({ ...base, date: '2026-12-17' }, new Date(2026, 11, 16, 14, 0), TWO, BOTH);
    expect(r.map((x) => x.body)).toEqual(['Oggi: palestra – 35,00 €']);
  });

  test('oggi dopo le 9 → niente', () => {
    expect(remindersFor({ ...base, date: '2026-12-16' }, new Date(2026, 11, 16, 10, 0), TWO, BOTH)).toEqual([]);
  });
});

describe('cifra vera al posto della stima', () => {
  test('il testo ricostruito si rilegge come importo preciso', () => {
    const raw = rawWithAmount('spesa conad', '52,30');
    expect(parseLine(raw)).toMatchObject({ description: 'spesa conad', amountCents: 5230, isEstimate: false });
  });

  test('descrizione con numeri', () => {
    expect(parseLine(rawWithAmount('2 pizze', '1.234,50')).amountCents).toBe(123450);
  });
});

describe('promemoria personalizzati', () => {
  test('una settimana prima e il giorno stesso alle 18', () => {
    const r = remindersFor(
      { kind: 'expense', description: 'bollo', amountCents: 12000, isEstimate: false, rangeCents: null, date: '2027-01-20', status: 'planned' },
      new Date(2026, 11, 19, 12),
      { days: [0, 7], hour: 18 },
      { time: null, alerts: [10080, 0], v: 2 },
    );
    expect(r.map((x) => [x.at.getDate(), x.at.getHours()])).toEqual([[13, 18], [20, 18]]);
    expect(r[0].body.startsWith('Tra una settimana: bollo')).toBe(true);
    expect(r[1].body.startsWith('Oggi: bollo')).toBe(true);
  });
  test('nessun giorno scelto = nessuna notifica', () => {
    expect(remindersFor(
      { kind: 'expense', description: 'x', amountCents: 100, isEstimate: false, rangeCents: null, date: '2027-01-20', status: 'planned' },
      new Date(2026, 11, 19), { days: [], hour: 9 },
    )).toEqual([]);
  });
});

import { parseReminder } from '../reminder';
describe('promemoria di una spesa', () => {
  test('legge quello salvato', () => {
    expect(parseReminder('{"days":[3,0],"hour":18}')).toEqual({ days: [3, 0], hour: 18 });
    expect(parseReminder('{"days":[],"hour":9}')).toEqual({ days: [], hour: 9 });
    expect(parseReminder(null)).toBeNull();
    expect(parseReminder('rotto')).toBeNull();
  });
});

describe('una sola notifica di base', () => {
  test('automatico: solo il giorno prima alle 9', () => {
    const r = remindersFor(
      { kind: 'expense', description: 'bollo', amountCents: 12000, isEstimate: false, rangeCents: null, date: '2027-01-20', status: 'planned' },
      new Date(2026, 11, 19, 12),
    );
    expect(r).toHaveLength(1);
    expect(r[0].body).toBe('Domani: bollo – 120,00 €');
  });
});
