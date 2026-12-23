// Righe vuote su un database vero (SQLite in memoria), in più mesi.
import { beforeEach, describe, expect, jest, test } from '@jest/globals';

jest.mock('expo-sqlite', () => {
  const { DatabaseSync } = require('node:sqlite');
  const d = new DatabaseSync(':memory:');
  const args = (a: unknown[]) => (a.length === 1 && Array.isArray(a[0]) ? a[0] : a);
  return {
    openDatabaseSync: () => ({
      execSync: (s: string) => d.exec(s),
      runSync: (s: string, ...a: unknown[]) => ({ lastInsertRowId: Number(d.prepare(s).run(...args(a)).lastInsertRowid) }),
      getAllSync: (s: string, ...a: unknown[]) => d.prepare(s).all(...args(a)),
      getFirstSync: (s: string, ...a: unknown[]) => d.prepare(s).get(...args(a)) ?? null,
      withTransactionSync: (f: () => void) => f(),
    }),
    __db: d,
  };
});

import * as db from '../index';
import { blankSpot, isBlank } from '../../lib/blank';
import { reparse, statusForNew } from '../../lib/entries';
import { parseLine, type MonthRef } from '../../lib/parser';
import { groupLines } from '../../lib/tags';
import { monthTotals } from '../../lib/totals';

const NOW = new Date(2026, 11, 23);
const TODAY = '2026-12-23';
const shown = (m: MonthRef) => groupLines(db.listMonth(m), new Set()).flatMap((it) => (it.type === 'line' ? [it.line] : []));
const view = (m: MonthRef) => shown(m).map((l) => l.raw);
const write = (text: string, m: MonthRef) => {
  const p = parseLine(text, NOW, m);
  return db.insertLine(p, statusForNew(p, TODAY));
};
// gli stessi passi di "invio" su riga vuota
const blank = (m: MonthRef) => {
  const ls = shown(m);
  const { tag, index } = blankSpot(ls);
  const id = db.insertBlank(parseLine('', NOW, m).date, tag);
  const order = ls.map((l) => l.id);
  order.splice(index, 0, id);
  db.setPositions(order);
  return id;
};

beforeEach(() => {
  db.initDb();
  (jest.requireMock('expo-sqlite') as { __db: { exec: (s: string) => void } }).__db.exec('DELETE FROM lines; DELETE FROM recurring; DELETE FROM recurring_log;');
});

const months: [string, MonthRef][] = [
  ['passato', { y: 2026, m: 3 }],
  ['attuale', { y: 2026, m: 12 }],
  ['futuro', { y: 2027, m: 2 }],
];

describe.each(months)('righe vuote, mese %s', (_, m) => {
  test('resta dove la metto, anche se scrivo voci con altre date', () => {
    write('pizza 12', m);
    write('regali 60 il 28', m);
    blank(m);
    write('caffè 1 il 25', m);
    blank(m);
    blank(m);
    write('pane 3', m);
    expect(view(m)).toEqual(['pizza 12', 'regali 60 il 28', '', 'caffè 1 il 25', '', '', 'pane 3']);
  });

  test('non cambia i totali e non compare tra i movimenti', () => {
    write('pizza 12', m);
    const before = monthTotals(db.listMonth(m));
    blank(m);
    expect(monthTotals(db.listMonth(m))).toEqual(before);
    expect(db.listMovements()).toHaveLength(1);
  });

  test('sta solo nel suo mese', () => {
    blank(m);
    for (const [, o] of months) expect(view(o)).toEqual(o === m ? [''] : []);
  });

  test('eliminata e annullata torna al suo posto', () => {
    write('pizza 12', m);
    const id = blank(m);
    write('pane 3', m);
    blank(m);
    const l = db.getLine(id)!;
    db.deleteLine(id);
    expect(view(m)).toEqual(['pizza 12', 'pane 3', '']);
    db.restoreLine(l);
    expect(view(m)).toEqual(['pizza 12', '', 'pane 3', '']);
  });

  test('ci scrivo dentro: diventa una voce normale nello stesso posto', () => {
    write('pizza 12', m);
    const id = blank(m);
    write('pane 3', m);
    const l = db.getLine(id)!;
    expect(isBlank(l)).toBe(true);
    const p = reparse(l, 'caffè 1,20');
    db.updateLine(id, p, 'done');
    expect(view(m)).toEqual(['pizza 12', 'caffè 1,20', 'pane 3']);
    expect(monthTotals(db.listMonth(m)).spent + monthTotals(db.listMonth(m)).planned).toBe(1620);
  });
});

describe('righe vuote e categorie', () => {
  const m = { y: 2026, m: 12 };
  test('va sotto l\'ultima riga scritta, libera o in una categoria', () => {
    write('pizza 12', m);
    write('pane 3 #spesa', m);
    blank(m);
    write('latte 2 #spesa', m);
    expect(view(m)).toEqual(['pizza 12', 'pane 3 #spesa', '', 'latte 2 #spesa']);
    write('caffè 1', m);
    blank(m);
    write('tè 2', m);
    expect(view(m)).toEqual(['pizza 12', 'caffè 1', '', 'tè 2', 'pane 3 #spesa', '', 'latte 2 #spesa']);
  });

  test('se nella categoria restano solo spazi, il titolo sparisce', () => {
    const id = write('pane 3 #spesa', m);
    blank(m);
    db.deleteLine(id);
    expect(groupLines(db.listMonth(m), new Set()).map((i) => i.type)).toEqual(['line']);
  });

  test('con sole fisse nel mese va sotto le fisse', () => {
    db.createRecurring({ ...parseLine('affitto 300 il 5 ogni mese', NOW, m), date: '2026-12-05' }, 5, TODAY);
    db.ensureRecurring('2026-12');
    blank(m);
    const ls = shown(m);
    expect(ls).toHaveLength(2);
    expect(isBlank(ls[1])).toBe(true);
  });
});
