// La schermata vera: scrivo le righe come sul telefono e controllo cosa si vede.
import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';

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
    }),
    __db: d,
  };
});

jest.mock('expo-clipboard', () => ({ setStringAsync: async () => {} }));
jest.mock('../../lib/sharePdf', () => {
  const sent: string[][] = [];
  return { __sent: sent, sharePdf: async (html: string, name: string) => void sent.push([html, name]) };
});
jest.mock('../../lib/backupFile', () => ({ shareBackup: jest.fn(async () => {}), pickBackup: jest.fn() }));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: require('react-native').View,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../lib/notifications', () => ({
  cancelAllReminders: jest.fn(async () => {}), cancelReminder: () => {}, onReminderOpened: () => () => {}, resyncAll: async () => {}, syncReminder: async () => 'ok',
}));

import { act } from 'react';
import { TextInput } from 'react-native';
import { createRoot } from 'test-renderer';
import * as db from '../../db';
import NoteScreen from '../NoteScreen';
import { groupLines, tagLabel } from '../../lib/tags';

// 10 dicembre 2026, a mezzogiorno
const NOW = new Date(2026, 11, 10, 12);
const DIC = { y: 2026, m: 12 };

type Root = ReturnType<typeof createRoot>;
let root: Root;
const inst = () => root.container.queryAll((i: any) => i.type === 'TextInput') as any[];
const run = async (f: () => void) => {
  await act(async () => {
    f();
    jest.advanceTimersByTime(50);
  });
};
/** Campo in fondo alla nota. */
const bottom = () => inst().filter((i) => i.props.submitBehavior === 'submit').pop();
/** Campo della riga aperta (sta sopra a quello in fondo). */
const row = () => inst().filter((i) => i.props.submitBehavior === 'submit').slice(0, -1)[0];
const enter = async (...texts: string[]) => {
  for (const t of texts) {
    if (t) await run(() => bottom().props.onChangeText(t));
    await run(() => bottom().props.onSubmitEditing?.({ nativeEvent: { text: t } }));
  }
};
const texts = (i: any): string => (typeof i === 'string' ? i : (i.children ?? []).map(texts).join(''));
/** Tocca il testo esatto (il primo elemento premibile che lo contiene). */
const tap = async (label: string) => {
  const hits = root.container.queryAll((i: any) => typeof i.props?.onClick === 'function' && texts(i).startsWith(label)) as any[];
  if (!hits.length) throw new Error(`"${label}" non c'è`);
  await run(() => hits[hits.length - 1].props.onClick({ stopPropagation() {}, nativeEvent: { pageY: 0 } }));
};
const editTitle = async (label: string, next: string) => {
  await tap(label);
  const field = inst().find((i) => i.props.submitBehavior === 'blurAndSubmit');
  await run(() => field.props.onChangeText(next));
  await run(() => inst().find((i) => i.props.submitBehavior === 'blurAndSubmit').props.onBlur({}));
};
/** La nota come si vede: titoli in maiuscolo, "" = riga vuota. */
const note = (m = DIC) =>
  groupLines(db.listMonth(m), new Set(), {}, db.getTagTitles(`${m.y}-${String(m.m).padStart(2, '0')}`)).flatMap((i) =>
    i.type === 'header' ? [`${tagLabel(i.tag).toUpperCase()}${i.date ? ` ${i.date.slice(8)}` : ''}`]
      : i.type === 'line' ? [i.line.raw && `${i.line.description}${i.line.status === 'planned' ? ` (${i.line.date.slice(8)})` : ''}`] : []);

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  db.initDb();
  (jest.requireMock('expo-sqlite') as any).__db
    .exec('DELETE FROM lines; DELETE FROM recurring; DELETE FROM recurring_log; DELETE FROM tag_titles; DELETE FROM tag_colors; DELETE FROM settings; DELETE FROM trash;');
  db.setSetting('tour', '4');
  root = createRoot();
  await run(() => root.render(<NoteScreen />));
});
afterEach(async () => {
  await run(() => root.unmount());
  jest.useRealTimers();
});

describe('scrivere sotto una categoria', () => {
  test('le voci entrano da sole; dopo una riga vuota no, e restano lì sotto', async () => {
    await enter('pizza 12', '#regali', 'libro 12', 'sciarpa 40', '', 'caffè 1', 'pane 3');
    expect(note()).toEqual(['pizza', 'REGALI', 'libro', 'sciarpa', '', 'caffè', 'pane']);
  });

  test('con la data nel titolo sono tutte previste per quel giorno', async () => {
    await enter('#regali 28-12', 'libro 12', 'profumo 40 il 26', '', 'caffè 1');
    expect(note()).toEqual(['REGALI 28', 'profumo (26)', 'libro (28)', '', 'caffè']);
  });

  test('più categorie, una sotto l\'altra', async () => {
    await enter('#regali', 'libro 12', '', '#casa', 'lampada 30', '', 'caffè 1', 'sciarpa 40 #regali', 'tè 2');
    expect(note()).toEqual(['REGALI', 'libro', 'sciarpa', '', 'CASA', 'lampada', '', 'caffè', 'tè']);
  });

  test('riscrivo un titolo che c\'è già più su: le voci nuove vanno lì', async () => {
    await enter('#regali', 'libro 12', '#casa', 'lampada 30', '#regali', 'sciarpa 40', '', 'caffè 1');
    expect(note()).toEqual(['REGALI', 'libro', 'sciarpa', 'CASA', 'lampada', '', 'caffè']);
  });

  test('anche le righe senza cifra', async () => {
    await enter('#regali', 'chiedere la taglia', 'libro 12');
    expect(note()).toEqual(['REGALI', 'chiedere la taglia', 'libro']);
  });

  test('tolta la riga vuota, quello che c\'era sotto resta sotto', async () => {
    await enter('#regali', 'libro 12', '', 'caffè 1');
    db.deleteLine(db.listMonth(DIC).find((l) => l.raw === '')!.id);
    expect(note()).toEqual(['REGALI', 'libro', 'caffè']);
  });

  test('senza categorie non cambia niente', async () => {
    await enter('pizza 12', 'regalo 20 il 28', 'pane 3');
    expect(note()).toEqual(['pizza', 'pane', 'regalo (28)']);
  });
});

describe('cambiare il titolo', () => {
  test('nome nuovo, in tutti i mesi, e ci scrivo ancora sotto', async () => {
    await enter('#regali', 'libro 12', 'sciarpa 40 il 10 gennaio #regali');
    await editTitle('Regali', 'Regali di Natale');
    await enter('profumo 30');
    expect(note()).toEqual(['REGALI DI NATALE', 'libro', 'profumo']);
    expect(note({ y: 2027, m: 1 })).toEqual(['REGALI DI NATALE', 'sciarpa (10)']);
  });

  test('data scritta accanto al nome: vale per tutte le voci sotto; cancellata, si toglie', async () => {
    await enter('#regali', 'libro 12', 'sciarpa 40');
    await editTitle('Regali', 'Regali 28-12');
    expect(note()).toEqual(['REGALI 28', 'libro (28)', 'sciarpa (28)']);
    await editTitle('Regali', 'Regali');
    expect(note()).toEqual(['REGALI', 'libro', 'sciarpa']);
  });

  test('nome e data insieme, poi Annulla', async () => {
    await enter('#regali', 'libro 12');
    await editTitle('Regali', 'Natale 24/12');
    expect(note()).toEqual(['NATALE 24', 'libro (24)']);
    await tap('Annulla');
    expect(note()).toEqual(['REGALI', 'libro']);
  });

  test('il colore resta quello di prima, e un nome non valido non cambia niente', async () => {
    await enter('#regali', 'libro 12');
    await editTitle('Regali', '123');
    expect(note()).toEqual(['REGALI', 'libro']);
    const { tagColor } = require('../../lib/tags');
    await editTitle('Regali', 'Doni');
    expect(db.getTagColors().doni).toBe(tagColor('regali'));
  });
});

test('nome che c\'è già: diventano una categoria sola, e Annulla le divide', async () => {
  await enter('pane 3 #spesa', 'libro 12 #regali');
  const before = note();
  await editTitle('Regali', 'Spesa');
  expect(note()).toEqual(['SPESA', 'pane', 'libro']);
  await tap('Annulla');
  expect(note()).toEqual(before);
});

test('una voce cambiata resta nella sua categoria', async () => {
  await enter('#regali 28-12', 'libro 12');
  await tap('libro');
  await run(() => row().props.onChangeText('libro bello 15'));
  await run(() => row().props.onBlur({}));
  expect(note()).toEqual(['REGALI 28', 'libro bello (28)']);
});

describe('data su qualsiasi riga', () => {
  /** Tocca la voce, poi la sua data, e scrive il giorno sotto il calendario. */
  const setDay = async (label: string, day: string) => {
    await tap(label);
    const btn = root.container.queryAll((i: any) => i.props?.accessibilityLabel === 'Data' && typeof i.props.onClick === 'function') as any[];
    await run(() => btn[0].props.onClick({ stopPropagation() {}, nativeEvent: {} }));
    const typed = () => inst().find((i) => String(i.props.placeholder ?? '').startsWith('oppure scrivi'));
    await run(() => typed().props.onChangeText(day));
    await run(() => typed().props.onSubmitEditing({ nativeEvent: {} }));
  };

  test('una spesa di oggi diventa prevista, e torna spesa fatta', async () => {
    await enter('libro 12');
    await setDay('libro', '28/12');
    expect(note()).toEqual(['libro (28)']);
    await setDay('libro', '10/12');
    expect(note()).toEqual(['libro']);
    await setDay('libro', '3/12');
    expect(db.listMonth(DIC)[0]).toMatchObject({ date: '2026-12-03', status: 'done' });
  });

  test('un\'entrata, e un giorno di un altro mese con Annulla', async () => {
    await enter('+50 nonna');
    await setDay('nonna', '10/1/2027');
    expect(note()).toEqual([]);
    expect(note({ y: 2027, m: 1 })).toEqual(['nonna (10)']);
    await tap('Annulla');
    expect(note()).toEqual(['nonna']);
  });

  test('il giorno scelto vince sulla data della categoria, anche se poi la cambio', async () => {
    await enter('#regali 28-12', 'libro 12', 'sciarpa 40');
    await setDay('libro', '10/12');
    expect(note()).toEqual(['REGALI 28', 'libro', 'sciarpa (28)']);
    await editTitle('Regali', 'Regali 27-12');
    expect(note()).toEqual(['REGALI 27', 'libro', 'sciarpa (27)']);
  });

  test('anche le fisse, con o senza cifra', async () => {
    await enter('luce 40 ogni mese', 'chiamare idraulico ogni mese');
    await setDay('luce', '20/12');
    await setDay('chiamare', '22/12');
    const days = (m: typeof DIC) => db.listMonth(m).map((l) => `${l.description} ${l.date.slice(8)}`);
    expect(days(DIC)).toEqual(['luce 20', 'chiamare idraulico 22']);
    expect(days({ y: 2027, m: 1 })).toEqual(['luce 20', 'chiamare idraulico 22']);
  });

  test('le righe senza cifra non hanno la data', async () => {
    await enter('chiedere la taglia');
    await tap('chiedere');
    expect(root.container.queryAll((i: any) => i.props?.accessibilityLabel === 'Data')).toHaveLength(0);
  });
});

describe('stime: ogni riga conta la più alta, la più bassa o la media', () => {
  const month = (m = DIC) => db.monthSummaries().find((x) => x.ym === `${m.y}-${String(m.m).padStart(2, '0')}`);
  const spent = (m = DIC) => month(m)?.spent;
  const GEN = { y: 2027, m: 1 };

  test('la scritta c\'è solo sulla riga aperta, e gira solo la sua', async () => {
    await enter('libri 12-20', 'abbonamento 20-25', 'pizza 12');
    expect(spent()).toBe(5700);
    expect(texts(root.container)).not.toContain('conto la');
    await tap('libri');
    await tap('conto la più alta: 20 €');
    expect(spent()).toBe(4900);
    await tap('conto la più bassa: 12 €');
    expect(spent()).toBe(5300);
    await tap('conto la media: 16 €');
    expect(spent()).toBe(5700);
    await tap('abbonamento');
    expect(texts(root.container)).toContain('conto la più alta: 25 €');
    expect(texts(root.container)).not.toContain('di cui stimati');
  });

  test('le entrate partono dalla più bassa', async () => {
    await enter('saldo 500', '+30-50 nonna');
    const { balanceAt } = require('../../lib/balance');
    const saldo = () => balanceAt(db.listMovements(), '2026-12-31', true).value;
    expect(saldo()).toBe(53000);
    await tap('nonna');
    await tap('conto la più bassa: 30 €');
    expect(saldo()).toBe(54000);
    await tap('conto la media: 40 €');
    expect(saldo()).toBe(55000);
    await tap('conto la più alta: 50 €');
    expect(saldo()).toBe(53000);
  });

  test('modificando la riga la scelta resta', async () => {
    await enter('libri 30-50');
    await tap('libri');
    await tap('conto la');
    const field = row;
    await run(() => field().props.onChangeText('libri usati 20-60'));
    await run(() => field().props.onBlur({}));
    expect(spent()).toBe(2000);
  });

  test('una fissa cambia da quel mese in poi', async () => {
    await enter('luce 40-60 ogni mese');
    expect([spent(), spent(GEN)]).toEqual([6000, 6000]);
    await tap('luce');
    await tap('conto la');
    await tap('conto la');
    expect([spent(), spent(GEN)]).toEqual([5000, 5000]);
    db.ensureRecurring('2027-03');
    db.settleEstimates();
    expect(spent({ y: 2027, m: 3 })).toBe(5000);
  });

  test('con una sola cifra non c\'è la scritta', async () => {
    await enter('cena ~30', 'pizza 12');
    await tap('cena');
    expect(texts(root.container)).not.toContain('conto la');
  });
});

describe('scrivere come in Note', () => {
  const type = (t: string) => run(() => row().props.onChangeText(t));
  const ret = () => run(() => row().props.onSubmitEditing({ nativeEvent: {} }));
  const back = () => run(() => row().props.onKeyPress({ nativeEvent: { key: 'Backspace' } }));
  const leave = () => run(() => row().props.onBlur({}));

  test('invio apre una riga subito sotto, anche in mezzo alla nota', async () => {
    await enter('pizza 12', 'cinema 9');
    await tap('pizza');
    await ret();
    expect(note()).toEqual(['pizza', '', 'cinema']);
    await type('gelato 3');
    await ret();
    await type('birra 5');
    await leave();
    expect(note()).toEqual(['pizza', 'gelato', 'birra', 'cinema']);
    await enter('treno 20');
    expect(note()).toEqual(['pizza', 'gelato', 'birra', 'cinema', 'treno']);
  });

  test('salva anche il testo della riga su cui ero', async () => {
    await enter('pizza 12', 'cinema 9');
    await tap('pizza');
    await type('pizza grande 15');
    await ret();
    expect(note()).toEqual(['pizza grande', '', 'cinema']);
    expect(db.listMonth(DIC)[0].amountCents).toBe(1500);
  });

  test('in una categoria la riga nuova ci entra, con la sua data', async () => {
    await enter('#regali 28-12', 'libro 12', 'sciarpa 40');
    await tap('libro');
    await ret();
    await type('tazza 8');
    await leave();
    expect(note()).toEqual(['REGALI 28', 'libro (28)', 'tazza (28)', 'sciarpa (28)']);
  });

  test('riga saltata in fondo alla categoria: da lì non è più in regali', async () => {
    await enter('#regali', 'libro 12', 'sciarpa 40', '#casa', 'luce 30');
    await tap('sciarpa');
    await ret();
    await ret();
    await type('pizza 12');
    await leave();
    expect(note()).toEqual(['REGALI', 'libro', 'sciarpa', '', 'pizza', 'CASA', 'luce']);
    expect(db.listMonth(DIC).find((l) => l.description === 'pizza')!.tag).toBeNull();
  });

  test('riga saltata in mezzo alla categoria: resta tutto dentro', async () => {
    await enter('#regali', 'libro 12', 'sciarpa 40');
    await tap('libro');
    await ret();
    await ret();
    await type('tazza 8');
    await leave();
    expect(note()).toEqual(['REGALI', 'libro', '', 'tazza', 'sciarpa']);
    expect(db.listMonth(DIC).find((l) => l.description === 'tazza')!.tag).toBe('regali');
  });

  test('cancella su una riga vuota la toglie e torna a quella sopra, con il suo testo', async () => {
    await enter('pizza 12', 'cinema 9');
    await tap('pizza');
    await type('pizza 14');
    await ret();
    await back();
    expect(note()).toEqual(['pizza', 'cinema']);
    expect(row().props.children.map((c: any) => c.props.children).join('')).toBe('pizza 14');
    await back(); // c'è del testo: cancella non toglie la riga
    expect(note()).toEqual(['pizza', 'cinema']);
    await type('pizza 16');
    await ret();
    expect(note()).toEqual(['pizza', '', 'cinema']);
  });

  test('una voce svuotata e cancellata si recupera con Annulla', async () => {
    await enter('pizza 12', 'cinema 9');
    await tap('cinema');
    await type('');
    await back();
    expect(note()).toEqual(['pizza']);
    await tap('Annulla');
    expect(note()).toEqual(['pizza', 'cinema']);
  });

  test('dalla riga in fondo, vuota, cancella torna all\'ultima voce', async () => {
    await enter('pizza 12', '');
    await run(() => bottom().props.onKeyPress({ nativeEvent: { key: 'Backspace' } }));
    await back();
    expect(note()).toEqual(['pizza']);
    expect(row()).toBeDefined();
  });

  test('invio su una fissa: la riga nuova è la prima sotto le fisse', async () => {
    await enter('pizza 12', 'luce 40 ogni mese', 'gas 30 ogni mese');
    await tap('luce');
    await ret();
    await type('gelato 3');
    await leave();
    expect(note().slice(2)).toEqual(['gelato', 'pizza']);
  });

  test('vale anche negli altri mesi', async () => {
    await enter('pizza 12', 'viaggio 100 il 10/1/2027', 'hotel 50 il 12/1/2027');
    await tap('›');
    await tap('viaggio');
    await ret();
    await type('museo 15');
    await ret();
    await back();
    await leave();
    const names = db.listMonth({ y: 2027, m: 1 }).map((l) => l.description);
    expect(names).toEqual(['viaggio', 'museo', 'hotel']);
    expect(note()).toEqual(['pizza']);
  });
});

const H = 50;
const ym = (m: typeof DIC) => `${m.y}-${String(m.m).padStart(2, '0')}`;
/** Righe e titoli come si vedono, uno sotto l'altro. */
const shown = (m: typeof DIC) => groupLines(db.listMonth(m), new Set(), {}, db.getTagTitles(ym(m))).filter((i) => i.type !== 'fixedHeader');
const wrap = () => root.container.queryAll((i: any) => typeof i.props?.onTouchCancel === 'function')[0] as any;

/** Nei test non c'è un vero schermo: do io le misure, ogni riga alta 50. */
const layout = (m: typeof DIC) => {
  const its = shown(m);
  for (const v of root.container.queryAll((i: any) => i.type === 'View') as any[]) {
    const inst = v.unstable_fiber?.return?.stateNode;
    if (!inst || !('measureInWindow' in inst)) continue;
    const kid: any = [inst.props.children].flat().find((c: any) => c?.props?.line || c?.props?.tag);
    const at = its.findIndex((i) => (i.type === 'line' ? i.line.id === kid?.props.line?.id : i.type === 'header' && !!kid && !kid.props.line && i.tag === kid.props.tag));
    inst.measureInWindow = (cb: any) => (at < 0 ? cb(0, 100, 400, 2000) : cb(0, 100 + at * H, 400, H));
  }
  return (name: string) => 100 + H / 2 + H * its.findIndex((i) =>
    (i.type === 'header' ? [tagLabel(i.tag), tagLabel(i.tag).toUpperCase()].includes(name) : i.type === 'line' && (i.line.description === name)));
};

/** Tiene premuta la riga "name" e la lascia subito sotto "under" (null = in cima). */
const dragTo = async (name: string, under: string | null, m = DIC) => {
  const mid = layout(m);
  const y = mid(name.replace('✓', ''));
  const hit = (root.container.queryAll((i: any) => typeof i.props?.onClick === 'function' && texts(i).startsWith(name)) as any[])[0];
  await act(async () => {
    hit.props.onResponderGrant({ persist() {}, nativeEvent: { pageX: 50, pageY: y }, currentTarget: null });
    jest.advanceTimersByTime(600);
  });
  await run(() => {});
  await run(() => wrap().props.onResponderMove({ nativeEvent: { pageY: under === null ? 101 : mid(under) + 5 } }));
  await run(() => wrap().props.onResponderRelease({ nativeEvent: {} }));
};
/** Tiene premuto e lascia: seleziona. */
const hold = (name: string, m = DIC) => dragTo(name, name.replace('✓', ''), m);

describe('trascinare una riga', () => {
  test('cambia l\'ordine, in su e in giù', async () => {
    await enter('pizza 12', 'cinema 9', 'treno 20');
    await dragTo('pizza', 'cinema');
    expect(note()).toEqual(['cinema', 'pizza', 'treno']);
    await dragTo('treno', null);
    expect(note()).toEqual(['treno', 'cinema', 'pizza']);
    await dragTo('cinema', 'cinema');
    expect(note()).toEqual(['treno', 'cinema', 'pizza']);
  });

  test('in un\'altra categoria: ne prende il nome e la data, e Annulla la rimette', async () => {
    await enter('pizza 12', '#regali 28-12', 'libro 12', 'sciarpa 40');
    const before = db.listMonth(DIC);
    await dragTo('pizza', 'libro');
    expect(note()).toEqual(['REGALI 28', 'libro (28)', 'pizza (28)', 'sciarpa (28)']);
    expect(texts(root.container)).toContain('Spostata in Regali, per il 28/12');
    await tap('Annulla');
    expect(db.listMonth(DIC)).toEqual(before);
    // subito sotto il titolo
    await dragTo('pizza', 'REGALI');
    expect(note()).toEqual(['REGALI 28', 'pizza (28)', 'libro (28)', 'sciarpa (28)']);
  });

  test('fuori dalla categoria: torna libera, anche se avevo scritto il #', async () => {
    await enter('pizza 12', 'libro 12 #regali', 'sciarpa 40');
    await dragTo('libro', 'pizza');
    expect(note()).toEqual(['pizza', 'libro', 'REGALI', 'sciarpa']);
    const l = db.listMonth(DIC).find((x) => x.description === 'libro')!;
    expect([l.tag, l.raw]).toEqual([null, 'libro 12']);
    // e se poi la modifico non torna dentro
    await tap('libro');
    await run(() => row().props.onChangeText('libro 15'));
    await run(() => row().props.onBlur({}));
    expect(note()).toEqual(['pizza', 'libro', 'REGALI', 'sciarpa']);
  });

  test('le fisse restano in alto', async () => {
    await enter('luce 40 ogni mese', 'gas 30 ogni mese', 'pizza 12', 'cinema 9');
    await dragTo('cinema', null);
    expect(note()).toEqual(['luce', 'gas', 'cinema', 'pizza']);
    await dragTo('luce', 'pizza');
    expect(note()).toEqual(['gas', 'luce', 'cinema', 'pizza']);
  });

  test('vale anche negli altri mesi, e le frecce non ci sono più', async () => {
    await enter('viaggio 100 il 10/1/2027', 'hotel 50 il 12/1/2027');
    await tap('›');
    await dragTo('hotel', null, { y: 2027, m: 1 });
    expect(db.listMonth({ y: 2027, m: 1 }).map((l) => l.description)).toEqual(['hotel', 'viaggio']);
    await hold('hotel', { y: 2027, m: 1 });
    expect(texts(root.container)).toContain('1 selezionata');
    expect(texts(root.container)).not.toMatch(/[↑↓]/);
  });

  test('più voci selezionate si spostano insieme, e Annulla le rimette', async () => {
    await enter('pizza 12', 'cinema 9', 'treno 20', '#regali 28-12', 'libro 12', 'sciarpa 40');
    const before = db.listMonth(DIC);
    await hold('pizza');
    await tap('treno');
    await dragTo('✓treno', 'libro');
    expect(note()).toEqual(['cinema', 'REGALI 28', 'libro (28)', 'pizza (28)', 'treno (28)', 'sciarpa (28)']);
    expect(texts(root.container)).toContain('2 voci spostate in Regali, per il 28/12');
    await tap('Annulla');
    expect(db.listMonth(DIC)).toEqual(before);
  });

  test('tocco sul titolo: tutta la categoria, e la porto in un\'altra', async () => {
    await enter('pizza 12', '#regali', 'libro 12', 'sciarpa 40', '', '#casa', 'sedia 30');
    await hold('pizza');
    await tap('Regali');
    expect(texts(root.container)).toContain('3 selezionate');
    await tap('✓pizza');
    await tap('✓Regali'); // tolta l'ultima, la selezione si chiude
    expect(texts(root.container)).not.toContain('selezionat');
    await hold('Regali');
    await dragTo('✓libro', 'sedia');
    expect(db.listMonth(DIC).filter((l) => l.tag === 'casa').map((l) => l.description)).toEqual(['sedia', 'libro', 'sciarpa']);
  });

  test('mentre seleziono, da una riga non scelta continuo a selezionare', async () => {
    await enter('pizza 12', 'cinema 9', 'treno 20');
    await hold('treno');
    await dragTo('pizza', 'cinema');
    expect(note()).toEqual(['pizza', 'cinema', 'treno']);
    expect(texts(root.container)).toContain('3 selezionate');
  });

  describe('una categoria intera, dal titolo', () => {
    const three = ['pizza 12', '#regali', 'libro 12', 'sciarpa 40', '#casa', 'sedia 30', 'luce 8'];

    test('va sotto un\'altra, mai dentro', async () => {
      await enter(...three);
      await dragTo('Regali', 'luce');
      expect(note()).toEqual(['pizza', 'CASA', 'sedia', 'luce', 'REGALI', 'libro', 'sciarpa']);
      await dragTo('Regali', 'CASA'); // in mezzo a casa: si ferma prima
      expect(note()).toEqual(['pizza', 'REGALI', 'libro', 'sciarpa', 'CASA', 'sedia', 'luce']);
      expect(db.listMonth(DIC).find((l) => l.description === 'libro')!.tag).toBe('regali');
    });

    test('in cima: le voci libere sotto restano libere, staccate da uno spazio', async () => {
      await enter(...three);
      await dragTo('Regali', null);
      expect(note()).toEqual(['REGALI', 'libro', 'sciarpa', '', 'pizza', 'CASA', 'sedia', 'luce']);
      expect(db.listMonth(DIC).find((l) => l.description === 'pizza')!.tag).toBeNull();
    });

    test('lasciata dov\'era non cambia niente, e non si apre la modifica del nome', async () => {
      await enter(...three);
      const before = db.listMonth(DIC);
      await dragTo('Regali', 'libro');
      expect(db.listMonth(DIC)).toEqual(before);
      expect(inst().filter((i) => i.props.submitBehavior === 'blurAndSubmit')).toHaveLength(0);
    });

    test('anche un titolo ancora vuoto, e le fisse restano in alto', async () => {
      await enter('gas 30 ogni mese', '#regali', 'libro 12', '#viaggi 28-12');
      await dragTo('Viaggi', null);
      expect(note()).toEqual(['gas', 'VIAGGI 28', '', 'REGALI', 'libro']);
    });
  });

  test('tenuta premuta e lasciata: si seleziona, e poi le selezionate si spostano', async () => {
    await enter('pizza 12', 'cinema 9', 'treno 20');
    await dragTo('pizza', 'pizza');
    expect(texts(root.container)).toContain('1 selezionata');
    await tap('cinema');
    await dragTo('✓cinema', 'treno');
    expect(note()).toEqual(['treno', 'pizza', 'cinema']);
  });

  test('titolo tenuto premuto e lasciato: si seleziona tutta la categoria', async () => {
    await enter('pizza 12', '#regali', 'libro 12', 'sciarpa 40');
    await dragTo('Regali', 'Regali');
    expect(texts(root.container)).toContain('2 selezionate');
  });
});

describe('eliminare una categoria, ordine per data, annulla e ripeti', () => {
  const { GroupHeader } = require('../../components/GroupHeader');
  /** Proprietà del titolo, dallo schermo (lo swipe vero si prova sul telefono). */
  const header = (tag: string) => {
    let f = (root.container.queryAll((i: any) => typeof i.props?.onClick === 'function' && texts(i).startsWith(tagLabel(tag)))[0] as any).unstable_fiber;
    while (f && f.type !== GroupHeader) f = f.return;
    return f.memoizedProps;
  };
  const has = (t: string) => texts(root.container).includes(t);
  const byLabel = (l: string) => root.container.queryAll((i: any) => i.props?.accessibilityLabel === l)[0] as any;
  const press = (l: string) => run(() => byLabel(l).props.onClick({ stopPropagation() {}, nativeEvent: {} }));
  /** La freccia si può toccare? */
  const on = (l: string) => byLabel(l).props.accessibilityState?.disabled !== true && byLabel(l).props['aria-disabled'] !== true;

  test('swipe sul titolo: via la categoria e le sue voci, Annulla la rimette', async () => {
    await enter('pizza 12', '#regali 28-12', 'libro 12', 'sciarpa 40', '#casa', 'luce 8', 'gas 30 ogni mese #casa');
    db.setCheckbox(db.listMonth(DIC).find((l) => l.description === 'libro')!.id, 1);
    const before = db.snapshot();
    await run(() => header('regali').onDelete());
    expect(note()).toEqual(['gas', 'pizza', 'CASA', 'luce']);
    expect(has('Regali eliminata con 2 voci')).toBe(true);
    await tap('Annulla');
    expect(db.snapshot()).toBe(before);
    await run(() => header('casa').onDelete());
    expect(note()).toEqual(['gas', 'pizza', 'REGALI 28', 'libro (28)', 'sciarpa (28)']);
  });

  test('ordina per data: ogni categoria per conto suo, gli spazi restano', async () => {
    await enter('treno 20 il 9/12/2026', '', 'pizza 12 il 3/12/2026', 'sciarpa 40 il 8/12/2026 #regali', 'libro 12 il 2/12/2026 #regali');
    // ordine messo a mano
    const id = (d: string) => db.listMonth(DIC).find((l) => l.description === d)!.id;
    db.setPositions(['treno', '', 'pizza', 'sciarpa', 'libro'].map(id));
    await tap('›');
    await tap('‹');
    expect(note()).toEqual(['treno', '', 'pizza', 'REGALI', 'sciarpa', 'libro']);
    expect(has('Riordina')).toBe(false); // solo mentre seleziono
    await hold('treno');
    await tap('Riordina');
    expect(note()).toEqual(['pizza', '', 'treno', 'REGALI', 'libro', 'sciarpa']);
    await tap('Annulla');
    expect(note()).toEqual(['treno', '', 'pizza', 'REGALI', 'sciarpa', 'libro']);
  });

  test('le frecce tornano indietro e avanti di più passi', async () => {
    expect([on('Annulla l\'ultima modifica'), on('Ripeti la modifica')]).toEqual([false, false]);
    await enter('pizza 12', 'cinema 9', '#regali', 'libro 12');
    await run(() => header('regali').onDelete());
    await press('Annulla l\'ultima modifica');
    expect(note()).toEqual(['pizza', 'cinema', 'REGALI', 'libro']);
    await press('Annulla l\'ultima modifica');
    await press('Annulla l\'ultima modifica');
    expect(note()).toEqual(['pizza', 'cinema']);
    await press('Ripeti la modifica');
    await press('Ripeti la modifica');
    expect(note()).toEqual(['pizza', 'cinema', 'REGALI', 'libro']);
    // modifica nuova: non c'è più niente da ripetere
    await enter('treno 20 #casa');
    expect(on('Ripeti la modifica')).toBe(false);
  });

  test('Annulla dell\'avviso e frecce vanno d\'accordo; la riga aperta si salva prima', async () => {
    await enter('pizza 12', '#regali', 'libro 12');
    await run(() => header('regali').onDelete());
    await tap('Annulla');
    await press('Annulla l\'ultima modifica'); // toglie libro, non rifà l'eliminazione
    expect(note()).toEqual(['pizza', 'REGALI']);
    await tap('pizza');
    await run(() => row().props.onFocus({}));
    await run(() => row().props.onChangeText('pizza 15'));
    await press('Annulla l\'ultima modifica');
    expect(db.listMonth(DIC).find((l) => l.description === 'pizza')!.amountCents).toBe(1200);
    await press('Ripeti la modifica');
    expect(db.listMonth(DIC).find((l) => l.description === 'pizza')!.amountCents).toBe(1500);
  });

  test('cambiare mese non è una modifica, e la freccia torna nel mese giusto', async () => {
    await enter('gas 30 ogni mese', 'pizza 12');
    for (const _ of [1, 2, 3]) await tap('›');
    await press('Annulla l\'ultima modifica');
    expect(note()).toEqual(['gas']);
    expect(has('Dicembre')).toBe(true);
    await press('Annulla l\'ultima modifica');
    expect(note()).toEqual([]);
    expect(db.listMonth({ y: 2027, m: 1 })).toEqual([]);
    expect(on('Annulla l\'ultima modifica')).toBe(false);
    await press('Ripeti la modifica');
    expect(note({ y: 2027, m: 1 })).toEqual(['gas (10)']);
  });
});

describe('cerca nel calendario', () => {
  const field = () => inst().find((i) => i.props.placeholder === 'Cerca in tutti i mesi');

  test('trova in tutti i mesi, per nome, categoria o testo, e il tocco porta alla riga', async () => {
    await enter('pizza 12', 'caffè 2', 'pizza al taglio 5 il 10/1/2027', 'libro 12 #regali', 'chiedere la taglia');
    await tap('Dicembre');
    const see = () => texts(root.container);
    await run(() => field().props.onChangeText('PIZZA'));
    expect(see()).toMatch(/Gennaio 2027pizza al taglio.*Dicembre 2026pizza/);
    await run(() => field().props.onChangeText('caffe'));
    expect(see()).toContain('Dicembre 2026caffè');
    await run(() => field().props.onChangeText('regali'));
    expect(see()).toMatch(/Dicembre 2026chiedere la taglia.*libro/);
    await run(() => field().props.onChangeText('taglia'));
    expect(see()).toContain('Dicembre 2026chiedere la taglia');
    await run(() => field().props.onChangeText('zzz'));
    expect(see()).toContain('Nessun risultato');
    await run(() => field().props.onChangeText('pizza taglio'));
    await tap('pizza al taglio');
    expect(field()).toBeUndefined();
    expect(see()).toContain('Gennaio');
    expect(see()).toContain('pizza al taglio');
  });
});

describe('elenco delle fisse', () => {
  const JAN = { y: 2027, m: 1 };
  const names = (m = DIC) => db.listMonth(m).filter((l) => l.recurringId !== null).map((l) => l.description);

  test.each(['Fisse', 'fisse:', 'spese fisse', '#fisse'])('"%s" da solo: le voci sotto si ripetono, fino alla riga vuota', async (t) => {
    await enter(t, 'luce 40', '+500 stipendio', 'chiamare idraulico', '', 'pizza 12');
    expect(names()).toEqual(['luce', 'stipendio', 'chiamare idraulico']);
    expect(names(JAN)).toEqual(['luce', 'stipendio', 'chiamare idraulico']);
    expect(note()).toEqual(['luce', 'stipendio', 'chiamare idraulico', '', 'pizza']);
    expect(note(JAN)).toHaveLength(3);
  });

  test('un titolo di categoria chiude l\'elenco', async () => {
    await enter('fisse', 'luce 40', '#regali', 'libro 12');
    expect(names()).toEqual(['luce']);
    expect(note()).toEqual(['luce', 'REGALI', 'libro']);
  });

  test('incollato da Note', async () => {
    await run(() => bottom().props.onChangeText('Fisse\nluce 40\ngas 30\n\npizza 12'));
    expect(names()).toEqual(['luce', 'gas']);
    expect(note()).toEqual(['luce', 'gas', 'pizza']);
    await run(() => bottom().props.onChangeText('Fisse\u2028acqua 20\u2028\u2028cinema 9'));
    expect(names()).toEqual(['luce', 'gas', 'acqua']);
  });

  test('scritto dentro una riga, in mezzo alla nota', async () => {
    await enter('pizza 12', 'cinema 9');
    await tap('pizza');
    await run(() => row().props.onSubmitEditing({ nativeEvent: {} }));
    await run(() => row().props.onChangeText('Fisse'));
    await run(() => row().props.onSubmitEditing({ nativeEvent: {} }));
    await enter('luce 40');
    expect(note()).toEqual(['luce', 'pizza', 'cinema']);
    expect(names(JAN)).toEqual(['luce']);
  });

  test('"ogni mese" senza dire cosa non crea una riga invisibile', async () => {
    await enter('ogni mese');
    expect(db.listMonth(DIC)).toEqual([]);
    expect(db.listRecurring()).toEqual([]);
    expect(texts(root.container)).toContain('Scrivi anche cosa');
  });

  test('le righe invisibili create prima spariscono all\'aggiornamento', async () => {
    const { parseLine } = require('../../lib/parser');
    await enter('luce 40 ogni mese');
    db.createRecurring(parseLine('fisse', NOW, DIC), 10);
    db.ensureRecurring('2027-01');
    expect(db.listMonth(DIC)).toHaveLength(2);
    (jest.requireMock('expo-sqlite') as any).__db.exec('PRAGMA user_version = 18');
    db.initDb();
    expect(db.listMonth(DIC).map((l) => l.description)).toEqual(['luce']);
    expect(db.listMonth(JAN).map((l) => l.description)).toEqual(['luce']);
    expect(db.listRecurring()).toHaveLength(1);
  });
});

describe('categoria chiusa', () => {
  const byLabel = (l: string) => root.container.queryAll((i: any) => i.props?.accessibilityLabel === l) as any[];
  const chevron = (l: string, n = 0) => run(() => byLabel(l)[n].props.onClick({ stopPropagation() {}, nativeEvent: {} }));
  const has = (t: string) => texts(root.container).includes(t);
  const start = async () => {
    await enter('pizza 12', '#regali', 'libro 12', 'sciarpa 40', '#casa', 'sedia 30');
    await chevron('Chiudi la categoria', 0);
  };

  test('restano titolo e totale, i conti non cambiano, e ogni mese ha la sua scelta', async () => {
    await start();
    expect([has('libro'), has('sciarpa'), has('sedia'), has('Regali52,00')]).toEqual([false, false, true, true]);
    expect(has('Speso94,00')).toBe(true);
    await tap('›');
    await enter('fiori 9 #regali');
    expect(has('fiori')).toBe(true);
    await tap('‹');
    expect(has('libro')).toBe(false);
    await chevron('Apri la categoria');
    expect(has('libro')).toBe(true);
  });

  test('senza voci sotto non c\'è la freccina', async () => {
    await enter('#regali');
    expect(byLabel('Chiudi la categoria')).toHaveLength(0);
  });

  test('se ci scrivo dentro si riapre', async () => {
    await start();
    await enter('tazza 8 #regali');
    expect([has('tazza'), has('libro')]).toEqual([true, true]);
  });

  test('cambiando nome resta chiusa', async () => {
    await start();
    await editTitle('Regali', 'Natale');
    expect([has('Natale'), has('libro')]).toEqual([true, false]);
  });

  test('riordino e spostamenti tengono anche le voci nascoste al loro posto', async () => {
    await start();
    // sotto il titolo chiuso = in fondo a regali
    await hold('sedia');
    await tap('Riordina');
    expect(note()).toEqual(['pizza', 'REGALI', 'libro', 'sciarpa', 'CASA', 'sedia']);
    await dragTo('pizza', 'REGALI');
    expect(note()).toEqual(['REGALI', 'libro', 'sciarpa', 'pizza', 'CASA', 'sedia']);
    expect(has('pizza')).toBe(false);
    await dragTo('Regali', 'sedia');
    expect(note()).toEqual(['CASA', 'sedia', 'REGALI', 'libro', 'sciarpa', 'pizza']);
  });
});

describe('eliminati di recente', () => {
  const see = () => texts(root.container);
  const clear = async (label: string) => {
    await tap(label);
    await run(() => row().props.onChangeText(''));
    await run(() => row().props.onKeyPress({ nativeEvent: { key: 'Backspace' } }));
  };

  test('la voce cancellata si ritrova e torna nel suo mese, com\'era', async () => {
    await enter('pizza 12', '#regali 28-12', 'libro 12', 'viaggio 100 il 10/1/2027');
    const libro = db.listMonth(DIC).find((l) => l.description === 'libro')!;
    db.setCheckbox(libro.id, 1);
    await clear('pizza');
    await clear('libro');
    await tap('›');
    await clear('viaggio');
    expect(db.listTrash().map((t) => [t.line.description, t.days])).toEqual([['viaggio', 30], ['libro', 30], ['pizza', 30]]);
    await tap('Gennaio');
    await tap('Eliminati di recente');
    expect(see()).toContain('dicembre 2026 · Regali · 30 giorni');
    await tap('libro');
    expect(note()).toEqual(['REGALI 28', 'libro (28)']);
    expect(db.getLine(libro.id)).toEqual({ ...libro, checkbox: 1 });
    expect(see()).toContain('Dicembre 2026');
    expect(db.listTrash().map((t) => t.line.description)).toEqual(['viaggio', 'pizza']);
  });

  test('con Annulla non resta tra gli eliminati; gli spazi vuoti non ci vanno', async () => {
    await enter('pizza 12', '', 'cinema 9');
    await clear('pizza');
    expect(db.listTrash()).toHaveLength(1);
    await tap('Annulla');
    expect(db.listTrash()).toEqual([]);
    db.trashLine(db.listMonth(DIC).find((l) => l.raw === '')!.id);
    expect(db.listTrash()).toEqual([]);
    await tap('Dicembre');
    await tap('Eliminati di recente');
    expect(see()).toContain('Nessuna voce eliminata');
  });

  test('i giorni calano e dopo 30 sparisce', async () => {
    await enter('pizza 12');
    await clear('pizza');
    jest.setSystemTime(new Date(2027, 0, 8, 13));
    expect(db.listTrash()[0].days).toBe(1);
    jest.setSystemTime(new Date(2027, 0, 9, 13));
    expect(db.listTrash()).toEqual([]);
  });

  test('una fissa torna fissa, o voce normale se la fissa non c\'è più', async () => {
    await enter('luce 40 ogni mese');
    const l = db.listMonth(DIC)[0];
    await clear('luce');
    db.restoreFromTrash(l.id);
    expect(db.getLine(l.id)!.recurringId).toBe(l.recurringId);
    db.trashLine(l.id);
    (jest.requireMock('expo-sqlite') as any).__db.exec('DELETE FROM recurring');
    db.restoreFromTrash(l.id);
    expect(db.getLine(l.id)!.recurringId).toBeNull();
  });
});

describe('estratto conto in PDF', () => {
  const sent = () => (jest.requireMock('../../lib/sharePdf') as any).__sent as [string, string][];
  beforeEach(() => void sent().splice(0));
  /** Le celle di ogni riga di tabella, separate da "|". */
  const cells = (html: string) => (html.match(/<tr[^>]*>.*?<\/tr>/gs) ?? []).map((r) =>
    (r.match(/<t[dh][^>]*>.*?<\/t[dh]>/gs) ?? []).map((c) => c.replace(/<[^>]+>/g, '').trim()).join('|'));

  test('dal bilancio del mese: tutte le voci in ordine di data, senza saldo, note e voci non contate', async () => {
    await enter('saldo 500', 'luce 40 ogni mese', 'cena <Da Gino> 12', 'telefonare a Marco', '+300 ripetizioni', '#regali', 'sciarpa 40 il 28', 'libro 12 ieri', 'cinema 9 #svago');
    db.setInForecast(db.listMonth(DIC).find((l) => l.description === 'cinema')!.id, false);
    await tap('Dicembre');
    expect(texts(root.container)).not.toContain('Condividi');
    await tap('Bilancio');
    await tap('Condividi');
    const [html, name] = sent()[0];
    expect(name).toBe('Spicci dicembre 2026');
    expect(cells(html).slice(2)).toEqual([
      '09/12|libro|Regali|12,00|',
      '10/12|luce|Fisse|40,00|',
      '10/12|cena &lt;Da Gino&gt;||12,00|',
      '10/12|ripetizioni|||300,00',
      '28/12|sciarpa prevista|Regali|40,00|',
      '|Totale||104,00|300,00',
      'Regali|52,00 €|50%',
      'Senza categoria|52,00 €|50%',
    ]);
    expect(html).not.toMatch(/saldo|500|telefonare|cinema/i);
  });

  test('dal bilancio di fine anno: tutti i mesi, comprese le fisse che arrivano', async () => {
    await enter('pizza 12', 'viaggio 100-200 il 10/3/2027');
    await tap('Dicembre');
    await tap('‹ 2026');
    // un bilancio per ogni anno in elenco: tocco quello del 2026
    const years = root.container.queryAll((i: any) => typeof i.props?.onClick === 'function' && texts(i).startsWith('Bilancio di fine anno')) as any[];
    for (const y of years) {
      await run(() => y.props.onClick({ stopPropagation() {}, nativeEvent: {} }));
      if (texts(root.container).includes('Bilancio di fine anno 2026')) break;
      await tap('‹ Calendario');
    }
    await tap('Condividi');
    const [html, name] = sent()[0];
    expect(name).toBe('Spicci 2026');
    expect(html).toContain('<h1>Anno 2026</h1>');
    expect(cells(html)).toContain('Dicembre|12,00||−12,00');
    expect(cells(html)).toContain('10/12|pizza||12,00|');
    expect(html).not.toContain('viaggio');
  });

  test('i totali sono gli stessi del bilancio, anche in un mese lontano', async () => {
    await enter('luce 40 ogni mese', 'netflix 12 ogni mese s.d.', 'viaggio 100-200 il 10/3/2027');
    for (const _ of [1, 2, 3]) await tap('›');
    await tap('Marzo');
    await tap('Bilancio');
    await tap('Condividi');
    expect(cells(sent()[0][0]).slice(2)).toEqual([
      '|netflix prevista|Fisse|12,00|', '10/03|viaggio prevista||≈ 200,00|', '10/03|luce prevista|Fisse|40,00|', '|Totale||≈ 252,00|',
    ]);
  });

  test('mese e anno vuoti', () => {
    const { monthStatement, yearStatement } = require('../../lib/statement');
    expect(monthStatement(2027, { m: 5, lines: [] })).toContain('Nessun movimento');
    expect(yearStatement(2027, [{ m: 5, lines: [] }])).toContain('Nessun movimento');
  });
});

describe('copia dei dati', () => {
  const { Alert } = require('react-native');
  const files = jest.requireMock('../../lib/backupFile') as { shareBackup: any; pickBackup: any };
  let alert: any;
  beforeEach(() => {
    files.shareBackup.mockClear();
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });
  afterEach(() => alert.mockRestore());
  const open = async () => {
    await tap('Dicembre');
    await tap('Copia dei dati');
  };
  const save = async (): Promise<string> => {
    await open();
    await tap('Salva una copia');
    return files.shareBackup.mock.calls[0][0];
  };
  const pick = async (text: string | null) => {
    files.pickBackup.mockResolvedValue(text);
    await tap('Rimetti una copia');
  };
  const confirm = () => run(() => alert.mock.calls[0][2][1].onPress());
  const all = () => {
    const d = (jest.requireMock('expo-sqlite') as any).__db;
    return ['lines', 'recurring', 'recurring_log', 'tag_titles', 'tag_colors', 'settings', 'trash'].map((t) => d.prepare(`SELECT * FROM ${t}`).all());
  };

  test('salvo, cambio tutto, rimetto: torna identico', async () => {
    await enter('saldo 500', 'luce 40 ogni mese', '#regali 28-12', 'libro 10-20', '', 'pizza 12', 'cinema 9');
    db.setTagColor('regali', '#ff0000');
    db.setTagClosed('2026-12', 'regali', true);
    db.trashLine(db.listMonth(DIC).find((l) => l.description === 'cinema')!.id);
    const before = all();
    const text = await save();
    expect(files.shareBackup.mock.calls[0][1]).toBe('Spicci copia 2026-12-10');
    await tap('Fine');
    await enter('altro 99', 'gas 30 ogni mese');
    await open();
    await pick(text);
    expect(alert.mock.calls[0][1]).toMatch(/^È del 10 dicembre 2026, con \d+ voci\. .*\(\d+ voci\)/);
    expect(note()).toContain('altro'); // finché non confermo non cambia niente
    await confirm();
    expect(all()).toEqual(before);
    expect(texts(root.container)).toContain('Copia rimessa');
    expect(texts(root.container)).not.toContain('altro');
    await enter('dopo 5');
    expect(note()).toContain('dopo');
  });

  test('su un telefono nuovo', async () => {
    await enter('pizza 12', 'luce 40 ogni mese');
    const text = await save();
    (jest.requireMock('expo-sqlite') as any).__db.exec('DELETE FROM lines; DELETE FROM recurring; DELETE FROM recurring_log;');
    await pick(text);
    await confirm();
    expect(note()).toEqual(['luce', 'pizza']);
    expect(note({ y: 2027, m: 1 })).toEqual(['luce (10)']);
  });

  test('file sbagliati, rovinati o annullati: non si perde niente', async () => {
    await enter('pizza 12');
    const good = JSON.parse(await save());
    const before = all();
    await pick(null);
    expect(alert).not.toHaveBeenCalled();
    for (const bad of ['ciao', '{}', 'null', '[]', JSON.stringify({ ...good, app: 'altra' }), JSON.stringify({ ...good, tables: { lines: [{ raw: {} }] } })]) {
      await pick(bad);
      expect(alert.mock.calls.pop()[0]).toBe('Non è una copia di Spicci');
    }
    await pick(JSON.stringify({ ...good, version: 999 }));
    expect(alert.mock.calls.pop()[0]).toBe('Copia di una versione più nuova');
    // riga senza i campi obbligatori: si ferma a metà e torna tutto com'era
    await pick(JSON.stringify({ ...good, tables: { ...good.tables, lines: [...good.tables.lines, { id: 99 }] } }));
    await confirm();
    expect(alert.mock.calls.pop()[0]).toBe('Copia non rimessa');
    expect(all()).toEqual(before);
    // colonne e tabelle sconosciute: ignorate
    await pick(JSON.stringify({ ...good, tables: { ...good.tables, 'x; DROP TABLE lines': [{ a: 1 }], lines: good.tables.lines.map((l: any) => ({ ...l, 'id) --': 1 })) } }));
    await confirm();
    expect(all()).toEqual(before);
  });
});

describe('tutorial guidato', () => {
  const see = () => texts(root.container);
  const wait = (ms: number) => act(async () => { jest.advanceTimersByTime(ms); });
  const clear = async (label: string) => {
    await tap(label);
    await run(() => row().props.onChangeText(''));
    await run(() => row().props.onKeyPress({ nativeEvent: { key: 'Backspace' } }));
  };
  const sql = (q: string) => (jest.requireMock('expo-sqlite') as any).__db.exec(q);
  const reopen = async () => {
    await run(() => root.unmount());
    root = createRoot();
    await run(() => root.render(<NoteScreen />));
    await wait(1000);
  };
  const lesson = async (title: string) => {
    await tap('Dicembre');
    await tap('Tutorial');
    await tap(title);
  };
  afterEach(() => act(async () => require('../../lib/tour').endTour()));

  test('una lezione a ogni apertura per le prime 4, poi basta', async () => {
    sql("DELETE FROM settings WHERE key = 'tour'");
    const first = ['Scrivi pizza 12', 'Scrivi regalo 30 domani', 'Tieni premuta', 'Tocca il nome del mese'];
    for (const [i, t] of first.entries()) {
      await reopen();
      expect(see()).toContain(t);
      if (i === 0) await enter('pizza 12'); // da qui in poi c'è già una spesa, ma continua
      await tap(i === 0 ? 'Ho capito' : 'Salta');
      expect(see()).not.toContain(t);
    }
    await reopen();
    expect(see()).not.toContain('Avanti');
    expect(see()).not.toContain('Ho capito');
  });

  test('chi ha già delle spese non lo vede, nemmeno se poi le cancella', async () => {
    await enter('pizza 12');
    sql("DELETE FROM settings WHERE key = 'tour'");
    await reopen();
    expect(see()).not.toContain('Salta');
    db.deleteLine(db.listMonth(DIC)[0].id);
    await reopen();
    expect(see()).not.toContain('Salta');
  });

  test('passa da solo quando faccio quello che dice', async () => {
    await lesson('Scrivere una spesa');
    await enter('pizza 12');
    expect(see()).toContain('Il conto si fa da solo');
    await tap('Ho capito');

    await lesson('Previste e fisse');
    await enter('pane 3'); // non è una prevista: aspetta
    expect(see()).toContain('Scrivi regalo 30 domani');
    await enter('regalo 30 domani');
    expect(see()).toContain('Le spese future finiscono qui');
    await tap('Avanti');
    await enter('luce 40 ogni mese');
    expect(see()).toContain('tornano da sole');
    await tap('Ho capito');

    await lesson('Spostare ed eliminare');
    expect(see()).not.toContain('Scrivi caffè');
    await dragTo('pizza', 'pane');
    expect(see()).toContain('Scorrila verso sinistra');
    await clear('pane');
    expect(see()).toContain('Ci hai ripensato?');
    await run(() => (root.container.queryAll((i: any) => i.props?.accessibilityLabel === "Annulla l'ultima modifica")[0] as any).props.onClick({ stopPropagation() {}, nativeEvent: {} }));
    expect(see()).not.toContain('Ci hai ripensato?');
    expect(note()).toContain('pane');

    await lesson('Categorie');
    await enter('#regali');
    expect(see()).toContain('Ora scrivi libro 12');
    await enter('libro 12');
    expect(db.listMonth(DIC).find((l) => l.description === 'libro')!.tag).toBe('regali');
    expect(see()).toContain('Tocca il titolo');
    await tap('Ho capito');

    await lesson('Saldo del conto');
    await enter('saldo 500');
    expect(see()).toContain('Questo è quanto ti resta');
    await tap('Ho capito');
    expect(see()).not.toContain('Questo è quanto');
  });

  test('nota vuota: prima fa scrivere una voce da spostare', async () => {
    await lesson('Spostare ed eliminare');
    expect(see()).toContain('Scrivi caffè 1,20');
    await enter('caffè 1,20');
    expect(see()).toContain('Tieni premuta');
  });

  test('nel calendario; chiuderlo a metà finisce la lezione', async () => {
    await lesson('Calendario e bilancio');
    await tap('Dicembre');
    expect(see()).toContain('Qui cerchi in tutti i mesi');
    await tap('Avanti');
    await tap('Bilancio del mese');
    expect(see()).toContain('Condividi crea un PDF');
    await tap('Fine');
    expect(see()).not.toContain('Ho capito');
    await tap('Dicembre');
    expect(see()).not.toContain('Condividi crea un PDF');
  });
});

describe('"Fine" sopra la tastiera', () => {
  const openKeyboard = async () => {
    const { Keyboard } = require('react-native');
    const spy = jest.spyOn(Keyboard, 'addListener').mockImplementation(((name: string, cb: any) => {
      if (/Show$/.test(name)) shows.push(cb);
      return { remove() {} };
    }) as any);
    const shows: ((e: any) => void)[] = [];
    await run(() => root.unmount());
    root = createRoot();
    await run(() => root.render(<NoteScreen />));
    spy.mockRestore();
    await run(() => shows.forEach((cb) => cb({ endCoordinates: { height: 300 } })));
  };

  test('salva la riga nuova; senza testo chiude e basta', async () => {
    await openKeyboard();
    await run(() => bottom().props.onFocus({}));
    await tap('Fine');
    expect(db.listMonth(DIC)).toHaveLength(0);
    await run(() => bottom().props.onChangeText('pizza 12'));
    await tap('Fine');
    expect(db.listMonth(DIC).map((l) => [l.description, l.amountCents])).toEqual([['pizza', 1200]]);
    await tap('Fine'); // il campo è vuoto: niente doppioni
    expect(db.listMonth(DIC)).toHaveLength(1);
  });

  test('mentre cambio una riga già scritta non tocca quella nuova', async () => {
    await enter('pane 3');
    await openKeyboard();
    await run(() => bottom().props.onFocus({}));
    await run(() => bottom().props.onChangeText('pizza 12'));
    await tap('pane');
    await run(() => row().props.onFocus({}));
    await tap('Fine');
    expect(db.listMonth(DIC).map((l) => l.description)).toEqual(['pane']);
  });

  test('nel tutorial fa passare al fumetto dopo', async () => {
    await openKeyboard();
    await act(async () => require('../../lib/tour').startLesson(0, true));
    await run(() => bottom().props.onFocus({}));
    await run(() => bottom().props.onChangeText('pizza 12'));
    await tap('Fine');
    expect(texts(root.container)).toContain('Il conto si fa da solo');
    await act(async () => require('../../lib/tour').endTour());
  });
});
