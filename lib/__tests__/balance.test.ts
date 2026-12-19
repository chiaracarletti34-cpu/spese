import { describe, test, expect } from '@jest/globals';
import { balanceAtEnd, parseBalance } from '../balance';

const TODAY = new Date(2026, 11, 20, 12);
const W = '2026-12-20';

describe('saldo', () => {
  test.each([
    ['1.200,50', 120050],
    ['800', 80000],
    ['800 €', 80000],
    ['-30,5', -3050],
    ['ciao', null],
    ['', null],
  ])('%s → %s', (s, out) => {
    expect(parseBalance(s)).toBe(out);
  });

  test('fine mese: meno le spese previste, più le entrate previste; le pagate non contano', () => {
    const pages = [{
      view: { y: 2026, m: 12 },
      lines: [
        { text: 'pizza 12', written: W },
        { text: 'cena 30 il 28', written: W },
        { text: 'stipendio 1200 il 27', written: W },
        { text: 'comprare il latte', written: W },
      ],
    }];
    expect(balanceAtEnd(100000, pages, TODAY)).toBe(100000 - 3000 + 120000);
  });

  test('mese futuro: conta anche le pagine in mezzo', () => {
    const pages = [
      { view: { y: 2026, m: 12 }, lines: [{ text: 'cena 30 il 28', written: W }] },
      { view: { y: 2027, m: 1 }, lines: [{ text: 'affitto 400 il 5', written: '2027-01-05' }] },
    ];
    expect(balanceAtEnd(100000, pages, TODAY)).toBe(100000 - 3000 - 40000);
  });
});
