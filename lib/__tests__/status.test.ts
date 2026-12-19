import { describe, test, expect } from '@jest/globals';
import { parseLine } from '../parser';
import { isPlanned, todayIso } from '../status';

// Oggi: sabato 19 dicembre 2026
const TODAY = new Date(2026, 11, 19, 15, 0);
const DEC = { y: 2026, m: 12 };
const planned = (s: string, view = DEC, today = TODAY) => isPlanned(parseLine(s, today, view), today);

describe('prevista o pagata', () => {
  test('oggi in formato ISO', () => {
    expect(todayIso(TODAY)).toBe('2026-12-19');
  });

  test('senza data: pagata oggi', () => {
    expect(planned('pizza 12')).toBe(false);
  });

  test('data passata: pagata', () => {
    expect(planned('affitto 400 il 5')).toBe(false);
  });

  test('data futura: prevista', () => {
    expect(planned('stipendio +1200 il 27')).toBe(true);
    expect(planned('bolletta 80 il 20')).toBe(true);
  });

  test('il giorno stesso è ancora prevista, il giorno dopo diventa pagata', () => {
    expect(planned('bolletta 80 il 20', DEC, new Date(2026, 11, 20, 23, 59))).toBe(true);
    expect(planned('bolletta 80 il 20', DEC, new Date(2026, 11, 21, 0, 1))).toBe(false);
  });

  test('pagina di un mese futuro: prevista anche senza data', () => {
    expect(planned('pizza 12', { y: 2027, m: 1 })).toBe(true);
  });

  test('pagina di un mese passato: pagata', () => {
    expect(planned('pizza 12', { y: 2026, m: 11 })).toBe(false);
  });

  test('note senza importo: mai previste', () => {
    expect(planned('ricordarsi il regalo il 24')).toBe(false);
  });
});
