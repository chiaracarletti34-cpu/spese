import { describe, test, expect } from '@jest/globals';
import { balanceAt, type Movement } from '../balance';
import { formatLineAmount } from '../format';
import { monthEnd } from '../dates';

let id = 0;
const mv = (kind: Movement['kind'], amountCents: number, date: string, status: Movement['status'] = 'done', isEstimate = false): Movement =>
  ({ id: ++id, kind, amountCents, date, status, isEstimate });

const items: Movement[] = [
  mv('expense', 5000, '2026-11-30'),             // prima del saldo: non conta
  mv('balance', 200000, '2026-12-01'),            // ho 2.000 € sul conto
  mv('expense', 1250, '2026-12-03'),              // pizza
  mv('income', -2000, '2026-12-05'),              // rimborso
  mv('expense', 5000, '2026-12-10', 'done', true), // spesa ~50
  mv('expense', 3500, '2026-12-20', 'planned'),   // palestra prevista
  mv('income', -120000, '2026-12-27', 'planned'), // stipendio previsto
  mv('expense', 18000, '2027-01-15', 'planned'),  // bollo a gennaio
];

describe('saldo', () => {
  test('saldo reale oggi: solo i movimenti fatti dopo il saldo', () => {
    expect(balanceAt(items, '2026-12-16', false)).toMatchObject({ value: 200000 - 1250 + 2000 - 5000, approx: true });
  });

  test('previsione a fine dicembre: include le previste del mese', () => {
    expect(balanceAt(items, '2026-12-31', true)!.value).toBe(195750 - 3500 + 120000);
  });

  test('a fine gennaio entra anche il bollo', () => {
    expect(balanceAt(items, '2027-01-31', true)!.value).toBe(312250 - 18000);
  });

  test('simulazione: escludo lo stipendio', () => {
    const stipendio = items.find((m) => m.amountCents === -120000)!;
    expect(balanceAt(items, '2026-12-31', true, new Set([stipendio.id]))!.value).toBe(192250);
  });

  test('prevista tolta dalla previsione → non conta', () => {
    const list = items.map((m) => (m.amountCents === -120000 ? { ...m, inForecast: false } : m));
    expect(balanceAt(list, '2026-12-31', true)!.value).toBe(192250);
  });

  test('senza nessun saldo → null', () => {
    expect(balanceAt(items.filter((m) => m.kind !== 'balance'), '2026-12-31', true)).toBeNull();
  });

  test('un saldo più recente sostituisce il precedente', () => {
    const more = [...items, mv('balance', 100000, '2026-12-15')];
    expect(balanceAt(more, '2026-12-16', false)).toMatchObject({ value: 100000, approx: false });
  });

  test('movimento lo stesso giorno del saldo ma scritto dopo → conta', () => {
    const before = mv('expense', 1000, '2026-06-01'); // scritta prima del saldo: già inclusa nel saldo
    const s = mv('balance', 10000, '2026-06-01');
    const later = mv('expense', 1000, '2026-06-01');  // scritta dopo: si sottrae
    expect(balanceAt([before, s], '2026-06-01', false)!.value).toBe(10000);
    expect(balanceAt([before, s, later], '2026-06-01', false)!.value).toBe(9000);
  });
});

describe('scenari con i range', () => {
  test('spesa 10-20 e entrata 100-150: peggiore e migliore', () => {
    const list: Movement[] = [
      { ...mv('balance', 100000, '2026-12-01') },
      { ...mv('expense', 1500, '2026-12-10', 'planned', true), range: [1000, 2000] },
      { ...mv('income', -12500, '2026-12-20', 'planned', true), range: [10000, 15000] },
      { ...mv('expense', 3000, '2026-12-05') },
    ];
    const b = balanceAt(list, '2026-12-31', true)!;
    expect(b.value).toBe(100000 - 1500 + 12500 - 3000);
    expect(b.worst).toBe(100000 - 2000 + 10000 - 3000);
    expect(b.best).toBe(100000 - 1000 + 15000 - 3000);
  });

  test('senza range: peggiore = migliore = valore', () => {
    const b = balanceAt(items, '2026-12-31', true)!;
    expect(b.worst).toBe(b.value);
    expect(b.best).toBe(b.value);
  });
});

describe('formato importi riga', () => {
  test.each([
    ['expense', 2000, false, null, '20,00 €'],
    ['income', -2000, false, null, '+20,00 €'],
    ['income', -5000, true, null, '≈ +50 €'],
    ['balance', 234050, false, null, '= 2.340,50 €'],
    ['balance', -20000, false, null, '= -200,00 €'],
    ['expense', 3500, true, [3000, 4000], '≈ 30–40 €'],
  ] as const)('%s %i', (kind, c, e, r, out) => {
    expect(formatLineAmount(kind, c, e, r as [number, number] | null)).toBe(out);
  });

  test('fine mese', () => {
    expect(monthEnd({ y: 2027, m: 2 })).toBe('2027-02-28');
    expect(monthEnd({ y: 2028, m: 2 })).toBe('2028-02-29');
  });
});
