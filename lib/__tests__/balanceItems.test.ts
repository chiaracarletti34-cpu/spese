import { describe, test, expect } from '@jest/globals';
import { balanceItems, type Movement } from '../balance';

const M = (p: Partial<Movement>): Movement => ({ id: 1, kind: 'expense', amountCents: 100, date: '2026-12-10', status: 'done', isEstimate: false, ...p });

describe('com è calcolato il saldo', () => {
  test('ultimo saldo e movimenti dopo, anche quelli tolti, in ordine', () => {
    const r = balanceItems([
      M({ id: 1, kind: 'balance', amountCents: 50000, date: '2026-12-01' }),
      M({ id: 2, date: '2026-11-30' }),                              // prima del saldo: no
      M({ id: 3, kind: 'balance', amountCents: 20000, date: '2026-12-18' }),
      M({ id: 4, date: '2026-12-30', status: 'planned' }),
      M({ id: 5, date: '2026-12-19', inForecast: false }),
      M({ id: 6, date: '2027-01-02' }),                              // dopo fine mese: no
      M({ id: 7, date: '2026-12-15' }),                              // prima dell'ultimo saldo: no
    ], '2026-12-31');
    expect(r.anchor?.id).toBe(3);
    expect(r.items.map((m) => m.id)).toEqual([5, 4]);
  });
  test('senza saldo', () => {
    expect(balanceItems([M({})], '2026-12-31')).toEqual({ anchor: null, items: [] });
  });
});
