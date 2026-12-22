// Le fisse su un database vero (SQLite in memoria), con le stesse funzioni dell'app.
import { beforeEach, describe, expect, jest, test } from '@jest/globals';

jest.mock('expo-sqlite', () => {
  const { DatabaseSync } = require('node:sqlite');
  const d = new DatabaseSync(':memory:');
  const open = () => {
    const args = (a: unknown[]) => (a.length === 1 && Array.isArray(a[0]) ? a[0] : a);
    return {
      execSync: (s: string) => d.exec(s),
      runSync: (s: string, ...a: unknown[]) => ({ lastInsertRowId: Number(d.prepare(s).run(...args(a)).lastInsertRowid) }),
      getAllSync: (s: string, ...a: unknown[]) => d.prepare(s).all(...args(a)),
      getFirstSync: (s: string, ...a: unknown[]) => d.prepare(s).get(...args(a)) ?? null,
      withTransactionSync: (f: () => void) => {
        d.exec('BEGIN');
        try {
          f();
          d.exec('COMMIT');
        } catch (e) {
          d.exec('ROLLBACK');
          throw e;
        }
      },
    };
  };
  return { openDatabaseSync: open, __db: d };
});

import * as db from '../index';
import { fixedStartDate } from '../../lib/entries';
import { parseLine, type MonthRef } from '../../lib/parser';

const TODAY = '2026-12-22';
const NOW = new Date(2026, 11, 22);
let ruleId = 0;

const write = (text: string, view: MonthRef) => {
  const p = parseLine(text, NOW, view);
  ruleId = db.createRecurring({ ...p, date: fixedStartDate(text, p, NOW, view) }, Number(p.date.slice(8, 10)), TODAY);
  refresh('2027-04');
};
const refresh = (upTo: string) => {
  db.ensureRecurring(upTo);
  db.settleFixed(TODAY);
};
/** Le date che si vedono nelle pagine, da gennaio 2026 ad aprile 2027. */
const pages = () =>
  Array.from({ length: 16 }, (_, i) => ({ y: 2026 + Math.floor(i / 12), m: (i % 12) + 1 }))
    .flatMap((m) => db.listMonth(m))
    .filter((l) => l.recurringId === ruleId)
    .map((l) => l.date);
const rowOf = (ym: string) => {
  const l = db.listMonth({ y: Number(ym.slice(0, 4)), m: Number(ym.slice(5)) }).find((x) => x.recurringId === ruleId);
  if (!l) throw new Error(`nessuna riga in ${ym}`);
  return l;
};
const startFrom = (ym: string, date: string) => {
  db.startRuleFrom(ruleId, rowOf(ym).id, date, TODAY);
  refresh('2027-04');
};
const tail = ['2026-11-10', '2026-12-10', '2027-01-10', '2027-02-10', '2027-03-10', '2027-04-10'];

let ready = false;
beforeEach(() => {
  if (!ready) db.initDb();
  ready = true;
  // si parte senza fisse: quelle uguali dei test prima si unirebbero
  for (let id = 1; id <= ruleId; id++) db.removeRecurrence(id, '2026-12', TODAY);
});

describe('sposto indietro la data di una fissa: parte da lì', () => {
  test('scritta a dicembre, in realtà dal 10 ottobre: ottobre e tutti i mesi dopo', () => {
    write('palestra 29 euro il 10 di ogni mese', { y: 2026, m: 12 });
    expect(pages()).toEqual(tail.slice(1));
    startFrom('2026-12', '2026-10-10');
    expect(pages()).toEqual(['2026-10-10', ...tail]);
    // passate = già spese, future = da pagare
    expect(rowOf('2026-11').status).toBe('done');
    expect(rowOf('2027-01').status).toBe('planned');
    // il calendario legge le stesse righe
    expect(db.listRecurring().find((r) => r.id === ruleId)).toMatchObject({ startYm: '2026-10', day: 10 });
  });

  test('anche toccando la riga di un mese futuro', () => {
    write('palestra 29 euro il 10 di ogni mese', { y: 2026, m: 12 });
    startFrom('2027-02', '2026-10-10');
    expect(pages()).toEqual(['2026-10-10', ...tail]);
  });

  test('anche verso l\'anno prima e con un altro giorno', () => {
    write('palestra 29 euro il 10 di ogni mese', { y: 2027, m: 2 });
    startFrom('2027-02', '2026-11-05');
    expect(pages()).toEqual(['2026-11-05', '2026-12-05', '2027-01-05', '2027-02-05', '2027-03-05', '2027-04-05']);
  });

  test('se i mesi prima ci sono già, niente doppioni', () => {
    write('palestra 29 euro il 10 di ogni mese', { y: 2026, m: 9 });
    startFrom('2026-12', '2026-10-12');
    const p = pages();
    expect(new Set(p.map((d) => d.slice(0, 7))).size).toBe(p.length);
    expect(p.slice(0, 2)).toEqual(['2026-09-10', '2026-10-12']);
  });

  test('riga già spostata con la versione di prima: riscegliendo la data si sistema', () => {
    write('palestra 29 euro il 10 di ogni mese', { y: 2026, m: 12 });
    const l = rowOf('2026-12');
    db.setDate(l.id, '2026-10-10', 'done', l.raw);
    expect(pages()).toEqual(['2026-10-10', ...tail.slice(2)]);
    startFrom('2026-10', '2026-10-10');
    expect(pages()).toEqual(['2026-10-10', ...tail]);
  });

  test('ogni 3 mesi e ogni settimana: conta dalla nuova data', () => {
    write('condominio 150 il 10 dicembre ogni 3 mesi', { y: 2026, m: 12 });
    startFrom('2026-12', '2026-10-10');
    expect(pages()).toEqual(['2026-10-10', '2027-01-10', '2027-04-10']);

    write('pulizie 20 il 10 dicembre ogni settimana', { y: 2026, m: 12 });
    startFrom('2026-12', '2026-11-27');
    const p = pages();
    expect(p.slice(0, 5)).toEqual(['2026-11-27', '2026-12-04', '2026-12-11', '2026-12-18', '2026-12-25']);
    expect(new Set(p).size).toBe(p.length);
  });

  test('Annulla rimette tutto com\'era', () => {
    write('palestra 29 euro il 10 di ogni mese', { y: 2026, m: 12 });
    const before = pages();
    const undo = db.snapshotRule(ruleId);
    startFrom('2026-12', '2026-10-10');
    undo();
    refresh('2027-04');
    expect(pages()).toEqual(before);
  });
});

describe('fissa ferma: cambiando la data riparte', () => {
  /** Riga cancellata e fissa fermata. */
  const remove = (ym: string) => {
    db.deleteLine(rowOf(ym).id);
    db.stopRecurring(ruleId, TODAY);
    refresh('2027-04');
  };

  test('ferma da gennaio, nuova data a dicembre: ricompare a gennaio e nei mesi dopo', () => {
    write('palestra 29 euro il 10 di ogni mese', { y: 2026, m: 12 });
    remove('2027-01');
    expect(pages()).toEqual(['2026-12-10']);
    startFrom('2026-12', '2026-12-15');
    expect(pages()).toEqual(['2026-12-15', '2027-01-15', '2027-02-15', '2027-03-15', '2027-04-15']);
    expect(db.listRecurring().some((r) => r.id === ruleId)).toBe(true);
  });

  test('stessa data riscelta, o portata a ottobre', () => {
    write('palestra 29 euro il 10 di ogni mese', { y: 2026, m: 12 });
    remove('2027-02');
    startFrom('2026-12', '2026-12-10');
    expect(pages()).toEqual(tail.slice(1));
    remove('2027-01');
    startFrom('2026-12', '2026-10-10');
    expect(pages()).toEqual(['2026-10-10', ...tail]);
  });

  test('portata a un mese dopo: riparte da quello', () => {
    write('palestra 29 euro il 10 di ogni mese', { y: 2026, m: 12 });
    remove('2027-01');
    startFrom('2026-12', '2027-02-10');
    expect(pages()).toEqual(['2027-02-10', '2027-03-10', '2027-04-10']);
  });

  test('Annulla: resta ferma come prima', () => {
    write('palestra 29 euro il 10 di ogni mese', { y: 2026, m: 12 });
    remove('2027-01');
    const undo = db.snapshotRule(ruleId);
    startFrom('2026-12', '2026-12-15');
    undo();
    refresh('2027-04');
    expect(pages()).toEqual(['2026-12-10']);
  });
});

describe('cancellare e fermare', () => {
  test('cancellata a gennaio: sparisce solo gennaio e non torna riaprendo i mesi', () => {
    write('palestra 29 euro il 10 di ogni mese', { y: 2026, m: 12 });
    const before = db.fixedForCalendar().filter((f) => f.ym === '2027-01' && f.description === 'palestra').length;
    db.deleteLine(rowOf('2027-01').id);
    refresh('2027-04');
    expect(pages()).toEqual(['2026-12-10', '2027-02-10', '2027-03-10', '2027-04-10']);
    // nemmeno nel calendario e nelle previsioni
    expect(db.fixedForCalendar().filter((f) => f.ym === '2027-01' && f.description === 'palestra').length)
      .toBe(before - 1);
    expect(db.projectedFixed('2027-04')).toEqual([]);
  });

  test('cancellata in un mese passato: gli altri restano', () => {
    write('palestra 29 euro il 10 di ogni mese', { y: 2026, m: 10 });
    db.deleteLine(rowOf('2026-11').id);
    refresh('2027-04');
    expect(pages()).toEqual(['2026-10-10', ...tail.slice(1)]);
  });

  test('ferma da dicembre: resta dicembre, poi basta', () => {
    write('palestra 29 euro il 10 di ogni mese', { y: 2026, m: 12 });
    db.stopRecurring(ruleId, rowOf('2026-12').date);
    refresh('2027-04');
    expect(pages()).toEqual(['2026-12-10']);
  });

  test('ferma da febbraio: resta fino a febbraio', () => {
    write('palestra 29 euro il 10 di ogni mese', { y: 2026, m: 12 });
    db.stopRecurring(ruleId, rowOf('2027-02').date);
    refresh('2027-04');
    expect(pages()).toEqual(['2026-12-10', '2027-01-10', '2027-02-10']);
  });
});

describe('cancellata in un mese, poi cambio la data in un mese prima: ricompare', () => {
  test.each([
    ['2027-01', '2026-12-15', ['2026-12-15', '2027-01-15', '2027-02-15', '2027-03-15', '2027-04-15']],
    ['2027-03', '2026-12-15', ['2026-12-15', '2027-01-15', '2027-02-15', '2027-03-15', '2027-04-15']],
    ['2027-01', '2026-10-10', ['2026-10-10', ...tail]],
  ])('cancellata in %s, nuova data %s', (deleted, date, expected) => {
    write('palestra 29 euro il 10 di ogni mese', { y: 2026, m: 12 });
    const dec = rowOf('2026-12');
    expect(db.hasDeletedAfter(ruleId, dec.date)).toBe(false);
    db.deleteLine(rowOf(deleted).id);
    refresh('2027-04');
    expect(db.hasDeletedAfter(ruleId, dec.date)).toBe(true);
    startFrom('2026-12', date);
    expect(pages()).toEqual(expected);
    expect(db.hasDeletedAfter(ruleId, date)).toBe(false);
  });

  test('una riga solo spostata a un altro mese non è cancellata', () => {
    write('palestra 29 euro il 10 di ogni mese', { y: 2026, m: 12 });
    const jan = rowOf('2027-01');
    db.setDate(jan.id, '2027-02-03', 'planned', jan.raw);
    expect(db.hasDeletedAfter(ruleId, '2026-12-10')).toBe(false);
  });

  test('cancellata in un mese prima di quello che cambio: resta cancellata', () => {
    write('palestra 29 euro il 10 di ogni mese', { y: 2026, m: 10 });
    db.deleteLine(rowOf('2026-11').id);
    expect(db.hasDeletedAfter(ruleId, '2026-12-10')).toBe(false);
  });
});

describe('3 dicembre, cancello gennaio, metto il 9 e poi il 2', () => {
  const months = (day: string) => ['2026-12', '2027-01', '2027-02', '2027-03', '2027-04'].map((m) => `${m}-${day}`);

  test('riga per riga', () => {
    write('palestra 29 euro 3 dicembre ogni mese', { y: 2026, m: 12 });
    expect(pages()).toEqual(months('03'));
    db.deleteLine(rowOf('2027-01').id);
    refresh('2027-04');
    expect(pages()).toEqual(months('03').filter((d) => d !== '2027-01-03')); // manca solo gennaio
    startFrom('2026-12', '2026-12-09');
    expect(pages()).toEqual(months('09')); // gennaio è tornato
    startFrom('2026-12', '2026-12-02');
    expect(pages()).toEqual(months('02')); // tutti seguono
    db.stopRecurring(ruleId, rowOf('2026-12').date); // Ferma
    refresh('2027-04');
    expect(pages()).toEqual(['2026-12-02']);
    startFrom('2026-12', '2026-12-09'); // e riparte
    expect(pages()).toEqual(months('09'));
  });

  test('vale partendo da qualsiasi mese', () => {
    for (let m = 1; m <= 12; m++) {
      const mm = String(m).padStart(2, '0');
      write('palestra 29 euro il 3 di ogni mese', { y: 2026, m });
      const next = m === 12 ? '2027-01' : `2026-${String(m + 1).padStart(2, '0')}`;
      const all = pages();
      db.deleteLine(rowOf(next).id);
      refresh('2027-04');
      expect(pages()).toEqual(all.filter((d) => !d.startsWith(next)));
      startFrom(`2026-${mm}`, `2026-${mm}-09`);
      expect(pages()).toEqual(all.map((d) => `${d.slice(0, 8)}09`));
    }
  });

  test('un importo cambiato in un mese dopo resta', () => {
    write('palestra 29 euro il 3 di ogni mese', { y: 2026, m: 12 });
    const feb = rowOf('2027-02');
    db.updateLine(feb.id, { ...parseLine('palestra 35 euro', NOW, { y: 2027, m: 2 }), date: feb.date }, 'planned');
    startFrom('2026-12', '2026-12-09');
    expect(rowOf('2027-02')).toMatchObject({ date: '2027-02-09', amountCents: 3500 });
  });
});

describe('mai due volte la stessa fissa nello stesso mese', () => {
  /** Tutte le righe con quel nome, di qualsiasi regola. */
  const all = (name: string) =>
    Array.from({ length: 16 }, (_, i) => ({ y: 2026 + Math.floor(i / 12), m: (i % 12) + 1 }))
      .flatMap((m) => db.listMonth(m))
      .filter((l) => l.description.toLowerCase() === name && l.recurringId !== null)
      .map((l) => l.date);
  const from = (ym: string, day: string) =>
    ['2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04'].filter((m) => m >= ym).map((m) => `${m}-${day}`);

  test('10 ottobre, poi 2 da dicembre, poi 2 da ottobre', () => {
    write('gym 29 euro 10 ottobre ogni mese', { y: 2026, m: 10 });
    startFrom('2026-12', '2026-12-02');
    expect(all('gym')).toEqual(['2026-10-10', '2026-11-10', ...from('2026-12', '02')]);
    startFrom('2026-10', '2026-10-02');
    expect(all('gym')).toEqual(from('2026-10', '02'));
  });

  test('scritta a ottobre e riscritta a dicembre (o al contrario): una sola', () => {
    write('yoga 29 euro 10 ottobre ogni mese', { y: 2026, m: 10 });
    write('Yoga 29 euro 2 dicembre ogni mese', { y: 2026, m: 12 });
    expect(all('yoga')).toEqual(['2026-10-10', '2026-11-10', ...from('2026-12', '02')]);
    startFrom('2026-10', '2026-10-02');
    expect(all('yoga')).toEqual(from('2026-10', '02'));

    write('nuoto 29 euro 2 dicembre ogni mese', { y: 2026, m: 12 });
    write('nuoto 29 euro 10 ottobre ogni mese', { y: 2026, m: 10 });
    expect(all('nuoto')).toEqual(from('2026-10', '10'));
  });

  test('la riga di ottobre portata al 2 dicembre: a dicembre resta una sola', () => {
    write('judo 29 euro 10 ottobre ogni mese', { y: 2026, m: 10 });
    startFrom('2026-10', '2026-12-02');
    expect(all('judo').filter((d) => d.startsWith('2026-12'))).toEqual(['2026-12-02']);
  });

  test('doppie nate con la versione di prima: cambiando la data diventano una, e Annulla le rimette', () => {
    write('danza 29 euro 10 ottobre ogni mese', { y: 2026, m: 10 });
    write('danza2 29 euro 2 dicembre ogni mese', { y: 2026, m: 12 });
    // stesso nome senza passare dall'unione, come i dati già sul telefono
    const { __db } = require('expo-sqlite') as { __db: { exec: (s: string) => void } };
    __db.exec("UPDATE recurring SET description = 'danza' WHERE description = 'danza2'; UPDATE lines SET description = 'danza' WHERE description = 'danza2';");
    const before = all('danza');
    expect(before.filter((d) => d.startsWith('2026-12'))).toHaveLength(2);
    const undo = db.snapshotRule(ruleId);
    startFrom('2026-12', '2026-12-03');
    expect(all('danza')).toEqual(['2026-10-10', '2026-11-10', ...from('2026-12', '03')]);
    undo();
    expect(all('danza').sort()).toEqual(before.sort());
  });

  test('importo o frequenza diversi: restano due spese', () => {
    write('corso 29 euro 10 dicembre ogni mese', { y: 2026, m: 12 });
    write('corso 50 euro 10 dicembre ogni mese', { y: 2026, m: 12 });
    expect(all('corso').filter((d) => d.startsWith('2026-12'))).toHaveLength(2);
  });
});

test('cambio frequenza con due righe nello stesso mese: nessun errore', () => {
  write('scherma 29 euro 10 ottobre ogni mese', { y: 2026, m: 10 });
  const oct = rowOf('2026-10');
  db.setDate(oct.id, '2026-11-20', 'done', oct.raw);
  expect(() => db.setRuleSchedule(ruleId, 'month', 2, '2026-12-10', TODAY)).not.toThrow();
});

describe('previste: quando arriva il giorno diventano spese', () => {
  const add = (date: string, createdAt: string) => {
    const p = parseLine('dentista 60', NOW, { y: 2026, m: 12 });
    const id = db.insertLine({ ...p, date }, 'planned');
    const { __db } = require('expo-sqlite') as { __db: { exec: (s: string) => void } };
    __db.exec(`UPDATE lines SET created_at = '${createdAt}' WHERE id = ${id}`);
    return id;
  };
  const yesterday = new Date(2026, 11, 21, 12).toISOString();
  const thisMorning = new Date(2026, 11, 22, 0, 30).toISOString();

  test('prima del giorno prevista, quel giorno spesa', () => {
    const id = add('2026-12-23', yesterday);
    db.settlePlanned('2026-12-22');
    expect(db.getLine(id)?.status).toBe('planned');
    db.settlePlanned('2026-12-23');
    expect(db.getLine(id)?.status).toBe('done');
  });

  test('scritta oggi per oggi: resta prevista fino a domani', () => {
    const id = add('2026-12-22', thisMorning);
    db.settlePlanned('2026-12-22');
    expect(db.getLine(id)?.status).toBe('planned');
    db.settlePlanned('2026-12-23');
    expect(db.getLine(id)?.status).toBe('done');
  });

  test('scritta ieri per oggi: oggi è spesa', () => {
    const id = add('2026-12-22', yesterday);
    db.settlePlanned('2026-12-22');
    expect(db.getLine(id)?.status).toBe('done');
  });
});

describe('menu ↻: Spesa o Prevista a mano, in tutti i mesi', () => {
  const months = Array.from({ length: 16 }, (_, i) => `${2026 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`);

  test.each(months)('%s', (ym) => {
    const date = `${ym}-15`;
    const id = db.insertLine({ ...parseLine('tablet 20', NOW, { y: 2026, m: 12 }), date }, 'done');
    // a mano prevista, con il giorno già arrivato: resta, anche nei giorni dopo
    db.setStatus(id, 'planned', date);
    db.settlePlanned(date);
    db.settlePlanned('2030-01-01');
    expect(db.getLine(id)?.status).toBe('planned');
    // cancellata e rimessa con Annulla: resta prevista
    const saved = db.getLine(id)!;
    db.deleteLine(id);
    db.restoreLine(saved);
    db.settlePlanned('2030-01-01');
    expect(db.getLine(id)?.status).toBe('planned');
    // le do un'altra data: arrivato quel giorno diventa spesa da sola
    db.setDate(id, '2030-02-10', 'planned', saved.raw);
    db.settlePlanned('2030-02-09');
    expect(db.getLine(id)?.status).toBe('planned');
    db.settlePlanned('2030-02-11');
    expect(db.getLine(id)?.status).toBe('done');
    // e di nuovo spesa a mano
    db.setStatus(id, 'planned', '2030-02-10');
    db.setStatus(id, 'done');
    expect(db.getLine(id)?.status).toBe('done');
  });
});
