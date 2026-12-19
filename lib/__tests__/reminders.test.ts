import { describe, test, expect } from '@jest/globals';
import { DEFAULT_REMINDER, parseReminderConfig, remindersFor, timeLabel } from '../reminders';

const NOW = new Date(2026, 11, 20, 10, 0);
const W = '2026-12-20';
const dec = (lines: string[]) => [{ view: { y: 2026, m: 12 }, lines: lines.map((text) => ({ text, written: W })) }];

describe('notifiche', () => {
  test('giorno prima alle 9, solo spese previste', () => {
    const r = remindersFor(dec(['affitto 400 il 28', 'pizza 12', 'stipendio 1200 il 27', 'comprare il latte il 29']), DEFAULT_REMINDER, NOW);
    expect(r).toEqual([{ at: new Date(2026, 11, 27, 9, 0), body: 'Domani: affitto – 400,00 €' }]);
  });
  test('avviso già passato → niente (spesa di domani, avviso oggi alle 9)', () => {
    expect(remindersFor(dec(['cena 30 domani']), DEFAULT_REMINDER, NOW)).toEqual([]);
  });
  test('il giorno stesso alle 18:30', () => {
    const r = remindersFor(dec(['cena 30 domani']), { days: 0, hour: 18, minute: 30 }, NOW);
    expect(r).toEqual([{ at: new Date(2026, 11, 21, 18, 30), body: 'Oggi: cena – 30,00 €' }]);
  });
  test('una settimana prima, anche nel mese dopo; in ordine', () => {
    const pages = [
      ...dec(['bollo 120 il 31']),
      { view: { y: 2027, m: 1 }, lines: [{ text: 'affitto 400 il 5', written: '2027-01-05' }] },
    ];
    const r = remindersFor(pages, { days: 7, hour: 9, minute: 0 }, NOW);
    expect(r.map((x) => [x.at.getDate(), x.body])).toEqual([
      [24, 'Tra una settimana: bollo – 120,00 €'],
      [29, 'Tra una settimana: affitto – 400,00 €'],
    ]);
  });
  test('impostazione salvata', () => {
    expect(parseReminderConfig(null)).toEqual(DEFAULT_REMINDER);
    expect(parseReminderConfig('{"days":7,"hour":8,"minute":15}')).toEqual({ days: 7, hour: 8, minute: 15 });
    expect(parseReminderConfig('{"days":5,"hour":8,"minute":0}')).toEqual(DEFAULT_REMINDER);
    expect(timeLabel({ days: 1, hour: 9, minute: 5 })).toBe('9:05');
  });
});
