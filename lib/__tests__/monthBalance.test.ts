import { describe, test, expect } from '@jest/globals';
import { monthBalance, type BalanceLine } from '../monthBalance';

const L = (p: Partial<BalanceLine>): BalanceLine => ({ kind: 'expense', amountCents: 1000, isEstimate: false, status: 'done', ...p });

describe('bilancio del mese', () => {
  test('separa già speso, fisse da pagare, previste, entrate', () => {
    const d = monthBalance([
      L({ amountCents: 2000, tag: 'spesa' }),                                  // fatta
      L({ amountCents: 600, recurringId: 1 }),                                 // fissa pagata
      L({ amountCents: 3000, recurringId: 2, status: 'planned' }),             // fissa da pagare
      L({ amountCents: 6000, status: 'planned', isEstimate: true, rangeCents: [5000, 6000], tag: 'regali' }),
      L({ kind: 'income', amountCents: -50000 }),
      L({ kind: 'income', amountCents: -3000, status: 'planned' }),
      L({ amountCents: 999, inForecast: false }),                              // esclusa
      L({ kind: 'note', amountCents: null }),
    ]);
    expect(d.spent).toBe(2600);
    expect(d.fixedDue).toBe(3000);
    expect(d.fixedTotal).toBe(3600);
    expect(d.planned).toBe(6000);
    expect(d.plannedLo).toBe(5000);
    expect(d.out).toBe(11600);
    expect(d.income).toBe(50000);
    expect(d.incomePlanned).toBe(3000);
    expect(d.net).toBe(53000 - 11600);
    expect(d.excluded).toBe(1);
    expect(d.approx).toBe(true);
    expect(d.tags[0]).toEqual({ tag: 'regali', spent: 6000 });
    expect(d.tags.find((t) => t.tag === null)?.spent).toBe(3600);
  });
});
