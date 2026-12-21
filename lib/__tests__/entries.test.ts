import { describe, test, expect } from '@jest/globals';
import { parseLine } from '../parser';
import { fixedStartDate, spentDate, reparse, statusAfterEdit, statusForNew } from '../entries';
import { monthTotals } from '../totals';

const TODAY = '2026-12-16';
const created = new Date(2026, 11, 10, 12).toISOString(); // riga nata il 10 dicembre

describe('stato di una nuova riga', () => {
  test('futura → prevista', () => expect(statusForNew(parseLine('palestra 35 domani', new Date(2026, 11, 16)), TODAY)).toBe('planned'));
  test('oggi → fatta', () => expect(statusForNew(parseLine('pizza 12', new Date(2026, 11, 16)), TODAY)).toBe('done'));
  test('saldo futuro → fatto (non è una prevista)', () =>
    expect(statusForNew(parseLine('saldo 1000 domani', new Date(2026, 11, 16)), TODAY)).toBe('done'));
  test('nota → fatta', () => expect(statusForNew(parseLine('latte domani', new Date(2026, 11, 16)), TODAY)).toBe('done'));
});

describe('modifica di una riga', () => {
  const line = { raw: 'pizza 12', date: '2026-12-10', createdAt: created, amountCents: 1200, status: 'done' as const };

  test('cambio importo senza data → resta nel suo giorno', () => {
    expect(reparse(line, 'pizza 13')).toMatchObject({ amountCents: 1300, date: '2026-12-10' });
  });

  test('"domani" si legge dal giorno in cui la riga è nata', () => {
    expect(reparse(line, 'pizza 12 domani').date).toBe('2026-12-11');
  });

  test('spostata nel futuro → prevista', () => {
    const p = reparse(line, 'pizza 12 24/12');
    expect(statusAfterEdit(line, p, TODAY)).toBe('planned');
  });

  test('prevista corretta ma ancora passata → resta prevista (si segna fatta a mano)', () => {
    const planned = { ...line, status: 'planned' as const };
    expect(statusAfterEdit(planned, reparse(planned, 'pizza 15'), TODAY)).toBe('planned');
  });
});

describe('totali', () => {
  test('spese ed entrate fatte tolte dai conti: fuori dai totali, ma contate', () => {
    const t = monthTotals([
      { kind: 'expense', amountCents: 2000, isEstimate: false, status: 'done' },
      { kind: 'expense', amountCents: 9000, isEstimate: false, status: 'done', inForecast: false },
      { kind: 'income', amountCents: -5000, isEstimate: false, status: 'done', inForecast: false },
    ]);
    expect(t).toMatchObject({ spent: 2000, spentOff: 1, income: 0, incomeOff: 1 });
  });

  test('spese fisse: totale a parte; quando passano contano anche come spese fatte', () => {
    const t = monthTotals([
      { kind: 'expense', amountCents: 40000, isEstimate: false, status: 'done', recurringId: 1 },
      { kind: 'expense', amountCents: 1300, isEstimate: false, status: 'planned', recurringId: 2 },
      { kind: 'expense', amountCents: 3500, isEstimate: false, status: 'planned', recurringId: 3, inForecast: false },
      { kind: 'expense', amountCents: 2000, isEstimate: false, status: 'planned' },
    ]);
    expect(t).toMatchObject({ fixed: 41300, fixedOff: 1, spent: 40000, planned: 2000, plannedOff: 0 });
  });

  test('prevista non inclusa: fuori dai totali, ma contata', () => {
    const t = monthTotals([
      { kind: 'expense', amountCents: 3500, isEstimate: false, status: 'planned' },
      { kind: 'expense', amountCents: 9000, isEstimate: false, status: 'planned', inForecast: false },
    ]);
    expect(t).toMatchObject({ planned: 3500, plannedOff: 1 });
  });

  test('fatte, previste, rimborsi e stime', () => {
    const t = monthTotals([
      { kind: 'expense', amountCents: 2000, isEstimate: false, status: 'done' },
      { kind: 'expense', amountCents: 5000, isEstimate: true, status: 'done' },
      { kind: 'income', amountCents: -1000, isEstimate: false, status: 'done' },
      { kind: 'income', amountCents: -120000, isEstimate: false, status: 'planned' },
      { kind: 'expense', amountCents: 3500, isEstimate: true, status: 'planned' },
      { kind: 'balance', amountCents: 500000, isEstimate: false, status: 'done' },
      { kind: 'note', amountCents: null, isEstimate: false, status: 'done' },
    ]);
    expect(t).toEqual({
      spent: 7000, spentHasEstimate: true, income: 1000, incomeHasEstimate: false,
      planned: 3500, plannedHasEstimate: true, plannedLo: 3500, plannedHi: 3500, plannedOff: 0, plannedIncome: 120000, estimated: 8500, fixed: 0, fixedDue: 0, fixedOff: 0, spentOff: 0, incomeOff: 0,
    });
  });
});

describe('frasi "devo…" → prevista anche senza data', () => {
  const T = new Date(2026, 11, 16);
  test('devo pagare → prevista', () => expect(statusForNew(parseLine('devo pagare bollo 180', T), TODAY)).toBe('planned'));
  test('mi devono dare → prevista', () => expect(statusForNew(parseLine('mi devono dare 50', T), TODAY)).toBe('planned'));
  test('ho speso → fatta', () => expect(statusForNew(parseLine('ho speso 20 pizza', T), TODAY)).toBe('done'));
});

describe('importo cambiato toccando la cifra', () => {
  const line = { raw: 'spesa conad ~50 #spesa', date: '2026-12-10', createdAt: created, amountCents: 5000, status: 'done' as const };
  const rebuild = (desc: string, amount: string, income = false, tag: string | null = null) =>
    [desc, `${income ? '+' : ''}${amount}`, tag ? `#${tag}` : ''].filter(Boolean).join(' ');

  test.each([
    ['47,80', 4780, false, null],
    ['~60', 6000, true, null],
    ['60?', 6000, true, null],
    ['50-70', 7000, true, [5000, 7000]],
    ['circa 55', 5500, true, null],
  ] as const)('%s', (amount, cents, est, range) => {
    const p = reparse(line, rebuild('spesa conad', amount, false, 'spesa'));
    expect(p).toMatchObject({ amountCents: cents, isEstimate: est, rangeCents: range, date: '2026-12-10', tag: 'spesa', description: 'spesa conad' });
  });

  test('entrata resta entrata', () => {
    const p = reparse({ ...line, raw: '+50 rimborso' }, rebuild('rimborso', '60', true));
    expect(p).toMatchObject({ kind: 'income', amountCents: -6000 });
  });

  test('descrizione con numeri: conta l\'ultima cifra', () => {
    expect(reparse(line, rebuild('2 pizze', '18')).amountCents).toBe(1800);
  });
});

describe('da quando parte una fissa "ogni mese"', () => {
  const now = new Date(2026, 11, 22);
  const dic = { y: 2026, m: 12 };
  const ott = { y: 2026, m: 10 };
  const start = (t: string, view: { y: number; m: number }) => fixedStartDate(t, parseLine(t, now, view), now, view);

  test('mese scritto: parte da lì anche se guardo un altro mese', () => {
    expect(start('palestra 29 euro 5 ottobre ogni mese', dic)).toBe('2026-10-05');
    expect(start('5/10 palestra 29 ogni mese', dic)).toBe('2026-10-05');
    expect(start('palestra 29 euro 5 ottobre ogni mese', ott)).toBe('2026-10-05');
    expect(start('corso 50 5 febbraio ogni mese', dic)).toBe('2027-02-05');
  });

  test('solo il giorno: parte dal mese che guardo, anche se è già passato', () => {
    expect(start('palestra ogni 10 del mese 29 euro', dic)).toBe('2026-12-10');
    expect(start('palestra 29 euro il 5 di ogni mese', ott)).toBe('2026-10-05');
    expect(start('palestra 29 ogni mese', dic)).toBe('2026-12-22');
  });

  test('ogni anno: resta la data scritta', () => {
    expect(start('bollo 180 il 15/1 ogni anno', dic)).toBe('2027-01-15');
  });
});

describe('spesa aggiunta da "Speso"', () => {
  const now = new Date(2026, 11, 22);
  const dic = { y: 2026, m: 12 };
  const on = (t: string) => spentDate(t, parseLine(t, now, dic), now, dic);

  test('solo il giorno, già passato: questo mese', () => {
    expect(on('pizza 12 il 10')).toBe('2026-12-10');
    expect(on('pizza 12 il 22')).toBe('2026-12-22');
  });
  test('altrimenti resta la data letta', () => {
    expect(on('pizza 12')).toBe('2026-12-22');
    expect(on('cinema 9 il 30')).toBe('2026-12-30');
    expect(on('cinema 9 10 gennaio')).toBe('2027-01-10');
    expect(on('cinema 9 domani')).toBe('2026-12-23');
  });
});

describe('valgono per ogni mese, non solo quello attuale', () => {
  const now = new Date(2026, 11, 22);
  const views = Array.from({ length: 30 }, (_, i) => ({ y: 2026 + Math.floor(i / 12), m: (i % 12) + 1 })); // gen 2026 → giu 2028
  const ym = (v: { y: number; m: number }) => `${v.y}-${String(v.m).padStart(2, '0')}`;

  test.each(views)('pagina $m/$y', (v) => {
    const parse = (t: string) => parseLine(t, now, v);
    const current = ym(v) === '2026-12';
    // senza data: nel mese che guardo
    expect(parse('gatto spesa per gatto 10 euro').date.slice(0, 7)).toBe(ym(v));
    // da Speso, solo il giorno: nel mese che guardo
    expect(spentDate('pizza 12 il 10', parse('pizza 12 il 10'), now, v)).toBe(`${ym(v)}-10`);
    // fissa con solo il giorno: parte dal mese che guardo
    const f = 'palestra ogni 10 del mese 29 euro';
    expect(fixedStartDate(f, parse(f), now, v)).toBe(`${ym(v)}-10`);
    // fissa senza data
    const s = 'palestra 10 euro ogni mese';
    expect(fixedStartDate(s, parse(s), now, v)).toBe(current ? '2026-12-22' : `${ym(v)}-01`);
    // fissa con il mese scritto: parte da quel mese
    const o = 'palestra 29 euro 5 ottobre ogni mese';
    expect(fixedStartDate(o, parse(o), now, v).slice(5)).toBe('10-05');
  });
});
