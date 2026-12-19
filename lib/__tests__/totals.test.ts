import { describe, test, expect } from '@jest/globals';
import { monthTotals } from '../totals';

const TODAY = new Date(2026, 11, 19, 15, 0);
const DEC = { y: 2026, m: 12 };
const w = (text: string) => ({ text, written: '2026-12-19' });

describe('totali del mese', () => {
  test('pagina vuota: tutto a zero', () => {
    expect(monthTotals([], DEC, TODAY)).toEqual({ spent: 0, toPay: 0, total: 0 });
  });

  test('speso e da pagare', () => {
    const t = monthTotals([w('pizza 12'), w('affitto 400 il 5'), w('bolletta 80,50 il 27')], DEC, TODAY);
    expect(t.spent).toBe(41200);
    expect(t.toPay).toBe(8050);
    expect(t.total).toBe(49250);
  });

  test('le entrate non contano', () => {
    const t = monthTotals([w('stipendio +1200 il 27'), w('rimborso +30 il 3'), w('pizza 12')], DEC, TODAY);
    expect(t).toEqual({ spent: 1200, toPay: 0, total: 1200 });
  });

  test('note e saldo non contano', () => {
    const t = monthTotals([w('ricordarsi il regalo'), w('saldo 2340'), w('')], DEC, TODAY);
    expect(t).toEqual({ spent: 0, toPay: 0, total: 0 });
  });

  test('il giorno dopo la data, da pagare diventa speso', () => {
    const t = monthTotals([w('bolletta 80 il 20')], DEC, new Date(2026, 11, 21, 9));
    expect(t).toEqual({ spent: 8000, toPay: 0, total: 8000 });
  });
});
