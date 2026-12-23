// Categorie previste su un database vero (SQLite in memoria), in più mesi.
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
import { todayIso } from '../../lib/dates';
import { statusForNew } from '../../lib/entries';
import { parseLine, type MonthRef } from '../../lib/parser';
import { parseTagTitle } from '../../lib/tagTitle';
import { groupLines } from '../../lib/tags';
import { monthTotals } from '../../lib/totals';

const TODAY = todayIso();
const NOW = new Date(Number(TODAY.slice(0, 4)), Number(TODAY.slice(5, 7)) - 1, Number(TODAY.slice(8, 10)), 12);
const ym = (m: MonthRef) => `${m.y}-${String(m.m).padStart(2, '0')}`;
const next = (n: number): MonthRef => {
  const d = new Date(NOW.getFullYear(), NOW.getMonth() + n, 1);
  return { y: d.getFullYear(), m: d.getMonth() + 1 };
};
const write = (text: string, m: MonthRef) => {
  const p = parseLine(text, NOW, m);
  return db.insertLine(p, statusForNew(p, TODAY));
};
const title = (text: string, m: MonthRef) => db.applyTagTitle(ym(m), parseTagTitle(text, NOW, m)!, TODAY);
const see = (m: MonthRef) => db.listMonth(m).map((l) => `${l.description} ${l.date.slice(8)} ${l.status}`);

beforeEach(() => {
  db.initDb();
  (jest.requireMock('expo-sqlite') as { __db: { exec: (s: string) => void } }).__db
    .exec('DELETE FROM lines; DELETE FROM recurring; DELETE FROM recurring_log; DELETE FROM tag_titles;');
});

describe.each([['prossimo', next(1)], ['tra tre mesi', next(3)]] as [string, MonthRef][])('mese %s', (_, m) => {
  test('le voci senza data prendono quella del titolo, le altre no', () => {
    write('libro 12 #regali', m);
    write('sciarpa 40 #regali', m);
    write('profumo 40 il 26 #regali', m);
    write('pane 3 #spesa', m);
    title('#regali il 28', m);
    expect(see(m).sort()).toEqual(['libro 28 planned', 'pane 01 planned', 'profumo 26 planned', 'sciarpa 28 planned']);
    expect(db.tagTitleDate(ym(m), 'regali', TODAY)).toBe(`${ym(m)}-28`);
    expect(monthTotals(db.listMonth(m)).planned).toBe(9500);
  });

  test('cambio la data del titolo: lo seguono, tranne chi ha la sua', () => {
    const id = write('libro 12 #regali', m);
    write('profumo 40 il 26 #regali', m);
    title('#regali il 28', m);
    title('#regali il 20', m);
    expect(see(m).sort()).toEqual(['libro 20 planned', 'profumo 26 planned']);
    db.setDate(id, `${ym(m)}-15`, 'planned', 'libro 12 #regali'); // giorno scelto dal calendario
    title('#regali il 21', m);
    expect(see(m).sort()).toEqual(['libro 15 planned', 'profumo 26 planned']);
  });

  test('annulla rimette tutto', () => {
    write('libro 12 #regali', m);
    const before = see(m);
    const { undo } = title('#regali il 28', m);
    undo();
    expect(see(m)).toEqual(before);
    expect(db.getTagTitles(ym(m)).size).toBe(0);
  });

  test('titolo da solo: si vede vuoto, solo in quel mese, e si toglie', () => {
    title('#regali', m);
    const items = groupLines(db.listMonth(m), new Set(), {}, db.getTagTitles(ym(m)));
    expect(items).toMatchObject([{ type: 'header', tag: 'regali', total: 0, date: null, empty: true }]);
    expect(db.getTagTitles(ym(next(2))).size).toBe(0);
    db.deleteTagTitle(ym(m), 'regali');
    expect(db.getTagTitles(ym(m)).size).toBe(0);
  });

  test('"#regali" quando ha già una data non la toglie', () => {
    title('#regali il 28', m);
    title('#regali', m);
    expect(db.tagTitleDate(ym(m), 'regali', TODAY)).toBe(`${ym(m)}-28`);
  });

  test('le fisse restano al loro giorno', () => {
    db.createRecurring({ ...parseLine('netflix 10 il 5 ogni mese #regali', NOW, m), date: `${ym(m)}-05` }, 5, TODAY);
    db.ensureRecurring(ym(m));
    title('#regali il 28', m);
    expect(see(m)).toEqual(['netflix 05 planned']);
  });
});

test('mese attuale: domani diventano previste, con "oggi" tornano spese fatte', () => {
  const m = next(0);
  write('libro 12 #regali', m);
  title('#regali domani', m);
  const t = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() + 1);
  const there = { y: t.getFullYear(), m: t.getMonth() + 1 };
  expect(db.listMonth(there)[0].status).toBe('planned');
  title('#regali oggi', there);
  expect(db.listMonth(m)[0]).toMatchObject({ date: TODAY, status: 'done' });
  expect(db.tagTitleDate(ym(m), 'regali', TODAY)).toBeNull();
});

test('data di un altro mese: titolo e voci passano di là, annulla li riporta', () => {
  const m = next(1), far = next(2);
  write('libro 12 #regali', m);
  const { undo } = db.applyTagTitle(ym(m), { tag: 'regali', date: `${ym(far)}-10` }, TODAY);
  expect([see(m), see(far)]).toEqual([[], ['libro 10 planned']]);
  expect([db.getTagTitles(ym(m)).size, db.getTagTitles(ym(far)).size]).toEqual([0, 1]);
  undo();
  expect([see(m).length, see(far).length]).toEqual([1, 0]);
});

test('giorno arrivato: il titolo non dà più la data, e una data nuova non sposta le voci già spese', () => {
  const m = next(1);
  write('libro 12 #regali', m);
  title('#regali il 20', m);
  const later = `${ym(m)}-22`;
  db.settlePlanned(later);
  expect(db.listMonth(m)[0].status).toBe('done');
  expect(db.tagTitleDate(ym(m), 'regali', later)).toBeNull();
  db.applyTagTitle(ym(m), { tag: 'regali', date: `${ym(m)}-27` }, later);
  expect(see(m)).toEqual(['libro 20 done']);
});
