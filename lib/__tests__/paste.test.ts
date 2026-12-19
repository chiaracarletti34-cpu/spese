import { describe, test, expect } from '@jest/globals';
import { splitPasted } from '../paste';
import { parseLine } from '../parser';

describe('testo incollato', () => {
  test('una riga per voce, senza righe vuote', () => {
    expect(splitPasted('pizza 12\n\naffitto 400 il 5\r\nlatte')).toEqual(['pizza 12', 'affitto 400 il 5', 'latte']);
  });

  test('separatori di Note di iPhone (U+2029, U+2028)', () => {
    expect(splitPasted('pizza 12\u2029cena 30\u2028latte')).toEqual(['pizza 12', 'cena 30', 'latte']);
  });

  test('toglie i segni d\'elenco ma non i rimborsi con il meno', () => {
    expect(splitPasted('- bollo 180\n• cena 30\n☐ regalo\n1. palestra 35\n2) treno 20\n-20 rimborso Giulia'))
      .toEqual(['bollo 180', 'cena 30', 'regalo', 'palestra 35', 'treno 20', '-20 rimborso Giulia']);
  });

  test('ogni riga viene interpretata come se l\'avessi scritta', () => {
    const lines = splitPasted('- conad ~50 #spesa\n- devo pagare bollo 180 il 20');
    expect(lines.map((l) => parseLine(l, new Date(2026, 11, 16)).amountCents)).toEqual([5000, 18000]);
  });
});
