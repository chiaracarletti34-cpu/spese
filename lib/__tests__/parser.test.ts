import { describe, test, expect } from '@jest/globals';
import { parseLine, parseCents } from '../parser';

// Oggi fisso: mercoledì 16 dicembre 2026
const TODAY = new Date(2026, 11, 16);
const p = (s: string, today = TODAY, view?: { y: number; m: number }) => parseLine(s, today, view);

describe('esempi della specifica', () => {
  test('regalo viola 20', () => {
    expect(p('regalo viola 20')).toMatchObject({
      kind: 'expense', description: 'regalo viola', amountCents: 2000,
      isEstimate: false, date: '2026-12-16', hasExplicitDate: false,
    });
  });

  test('pizza 12,50', () => {
    expect(p('pizza 12,50')).toMatchObject({ description: 'pizza', amountCents: 1250, date: '2026-12-16' });
  });

  test('palestra 35 il 5 → mese prossimo se il 5 è passato', () => {
    expect(p('palestra 35 il 5')).toMatchObject({ description: 'palestra', amountCents: 3500, date: '2027-01-05' });
  });

  test('palestra 35 il 5 → questo mese se non è ancora passato', () => {
    expect(p('palestra 35 il 5', new Date(2026, 11, 3)).date).toBe('2026-12-05');
  });

  test('palestra 35 il 5 → oggi se è oggi', () => {
    expect(p('palestra 35 il 5', new Date(2026, 11, 5)).date).toBe('2026-12-05');
  });

  test('bollo auto 180 15/1', () => {
    expect(p('bollo auto 180 15/1')).toMatchObject({ description: 'bollo auto', amountCents: 18000, date: '2027-01-15' });
  });

  test('dentista 60 domani', () => {
    expect(p('dentista 60 domani')).toMatchObject({ description: 'dentista', amountCents: 6000, date: '2026-12-17' });
  });

  test('cena 30 sabato', () => {
    expect(p('cena 30 sabato')).toMatchObject({ description: 'cena', amountCents: 3000, date: '2026-12-19' });
  });

  test('-20 → spesa (soldi in meno), +20 → entrata', () => {
    expect(p('-20 regalo Giulia')).toMatchObject({ kind: 'expense', description: 'regalo Giulia', amountCents: 2000 });
    expect(p('+20 rimborso Giulia')).toMatchObject({ kind: 'income', description: 'rimborso Giulia', amountCents: -2000 });
  });
});

describe('stime', () => {
  test.each(['spesa conad ~50', 'spesa conad circa 50', 'spesa conad 50 circa', 'spesa conad 50?'])('%s', (s) => {
    expect(p(s)).toMatchObject({ description: 'spesa conad', amountCents: 5000, isEstimate: true, rangeCents: null });
  });

  test('regali 30-40 → conta il massimo (prudente) e conserva il range', () => {
    expect(p('regali 30-40')).toMatchObject({ description: 'regali', amountCents: 4000, isEstimate: true, rangeCents: [3000, 4000] });
  });

  test('regali 30 - 40 con spazi', () => {
    expect(p('regali 30 - 40')).toMatchObject({ description: 'regali', amountCents: 4000, rangeCents: [3000, 4000] });
  });

  test('entrata con range → conta il minimo (prudente)', () => {
    expect(p('mi devono dare 50-60 Giulia')).toMatchObject({ kind: 'income', amountCents: -5000, rangeCents: [5000, 6000] });
  });

  test('range: niente media', () => {
    expect(p('cena 25-30').amountCents).toBe(3000);
  });

  test('~ staccato', () => {
    expect(p('spesa ~ 50')).toMatchObject({ description: 'spesa', amountCents: 5000, isEstimate: true });
  });
});

describe('casi limite richiesti', () => {
  test('2 pizze 16 → importo è l\'ultimo numero', () => {
    expect(p('2 pizze 16')).toMatchObject({ description: '2 pizze', amountCents: 1600 });
  });

  test('regalo 20 il 25/12', () => {
    expect(p('regalo 20 il 25/12')).toMatchObject({ description: 'regalo', amountCents: 2000, date: '2026-12-25' });
  });

  test('ricarica 10,5', () => {
    expect(p('ricarica 10,5').amountCents).toBe(1050);
  });

  test('spesa ~50 il 3', () => {
    expect(p('spesa ~50 il 3')).toMatchObject({ description: 'spesa', amountCents: 5000, isEstimate: true, date: '2027-01-03' });
  });

  test('regali 30-40 sabato', () => {
    expect(p('regali 30-40 sabato')).toMatchObject({ amountCents: 4000, rangeCents: [3000, 4000], date: '2026-12-19' });
  });

  test('50? benzina', () => {
    expect(p('50? benzina')).toMatchObject({ description: 'benzina', amountCents: 5000, isEstimate: true });
  });

  test.each(['comprare il latte', 'chiamare la banca domani', ''])('nota senza numeri: "%s"', (s) => {
    expect(p(s)).toMatchObject({ kind: 'note', amountCents: null, description: s.trim() });
  });
});

describe('altri casi', () => {
  test.each([
    ['caffè €1,20', 120],
    ['caffè 1,20€', 120],
    ['caffè 1,20 €', 120],
    ['caffè 1,20 euro', 120],
    ['caffè 1.20', 120],
    ['affitto 1.500', 150000],
    ['tv 1.234,56', 123456],
  ])('%s', (s, cents) => {
    expect(p(s)).toMatchObject({ description: s.split(' ')[0], amountCents: cents });
  });

  test("l'8 come data", () => {
    expect(p("palestra 35 l'8")).toMatchObject({ description: 'palestra', date: '2027-01-08' });
  });

  test('15/01 con zero', () => {
    expect(p('bollo 180 15/01').date).toBe('2027-01-15');
  });

  test('data completa 3/2/2027', () => {
    expect(p('visita 80 3/2/2027').date).toBe('2027-02-03');
  });

  test('dd/mm recente nel passato resta quest\'anno', () => {
    expect(p('pizza 12 14/12').date).toBe('2026-12-14');
  });

  test('20/12 scritto a gennaio → dicembre scorso', () => {
    expect(p('regalo 30 20/12', new Date(2027, 0, 10)).date).toBe('2026-12-20');
  });

  test('dopodomani e ieri', () => {
    expect(p('treno 40 dopodomani').date).toBe('2026-12-18');
    expect(p('pranzo 15 ieri').date).toBe('2026-12-15');
  });

  test('mercoledì (oggi) → oggi', () => {
    expect(p('corso 10 mercoledì').date).toBe('2026-12-16');
  });

  test('il 31 in un mese corto → ultimo giorno', () => {
    expect(p('affitto 500 il 31', new Date(2027, 1, 10)).date).toBe('2027-02-28');
  });

  test('31/2 non è una data: resta testo, importo diverso', () => {
    expect(p('boh 31/2 10')).toMatchObject({ amountCents: 1000, description: 'boh 31/2', hasExplicitDate: false });
  });

  test('numeri attaccati a lettere non sono importi', () => {
    expect(p('4x4 noleggio 2pz').kind).toBe('note');
  });

  test('maiuscole nella descrizione preservate', () => {
    expect(p('Regalo Viola 20 Domani')).toMatchObject({ description: 'Regalo Viola', date: '2026-12-17' });
  });
});

describe('parseCents', () => {
  test.each([
    ['20', 2000], ['12,50', 1250], ['10,5', 1050], ['0,99', 99], ['1.500', 150000],
    ['1.234,56', 123456], ['1,234.56', 123456], ['12.5', 1250],
  ])('%s → %i', (s, c) => expect(parseCents(s)).toBe(c));

  test.each(['1,234', '12,345', '1.2.3', '1,2,3'])('%s non valido o ambiguo', (s) => {
    // "1,234" ha 3 decimali → rifiutato, non indovinato
    expect(parseCents(s)).toBeNull();
  });
});

describe('mese visualizzato diverso da oggi', () => {
  const MARZO = { y: 2027, m: 3 };
  test('senza data → giorno 1 del mese visualizzato', () => {
    expect(p('pizza 12', TODAY, MARZO).date).toBe('2027-03-01');
  });
  test('"il 5" → il 5 del mese visualizzato', () => {
    expect(p('affitto 500 il 5', TODAY, MARZO).date).toBe('2027-03-05');
  });
  test('date assolute e relative non cambiano', () => {
    expect(p('treno 40 domani', TODAY, MARZO).date).toBe('2026-12-17');
    expect(p('bollo 180 15/1', TODAY, MARZO).date).toBe('2027-01-15');
  });
  test('stesso mese di oggi → regole normali', () => {
    expect(p('pizza 12', TODAY, { y: 2026, m: 12 }).date).toBe('2026-12-16');
  });
});

describe('entrate e saldo', () => {
  test('+1200 stipendio → entrata', () => {
    expect(p('+1200 stipendio')).toMatchObject({ kind: 'income', description: 'stipendio', amountCents: -120000 });
  });
  test('stipendio +1.200 il 27 → entrata prevista', () => {
    expect(p('stipendio +1.200 il 27')).toMatchObject({ kind: 'income', amountCents: -120000, date: '2026-12-27' });
  });
  test('saldo 2.340,50 → saldo del conto', () => {
    expect(p('saldo 2.340,50')).toMatchObject({ kind: 'balance', description: 'saldo', amountCents: 234050 });
  });
  test('saldo conto -200 → saldo negativo', () => {
    expect(p('saldo conto -200')).toMatchObject({ kind: 'balance', description: 'saldo conto', amountCents: -20000 });
  });
  test('Saldo: 1500 ieri', () => {
    expect(p('Saldo: 1500 ieri')).toMatchObject({ kind: 'balance', amountCents: 150000, date: '2026-12-15' });
  });
  test('saldo senza cifra → nota', () => expect(p('saldo da controllare').kind).toBe('note'));
  test('"saldi" non è un saldo', () => expect(p('saldi maglione 30').kind).toBe('expense'));
});

describe('frasi al posto di + e -', () => {
  test.each([
    ['ho speso 20 pizza', 'expense', 2000, 'pizza', false],
    ['pizza 20 pagato', 'expense', 2000, 'pizza', false],
    ['devo pagare bollo 180', 'expense', 18000, 'bollo', true],
    ['devo spendere 50 regali', 'expense', 5000, 'regali', true],
    ['devo dare a Marco 15', 'expense', 1500, 'a Marco', true],
    ['assicurazione da pagare 300', 'expense', 30000, 'assicurazione', true],
    ['mi devono dare 50 Giulia', 'income', -5000, 'Giulia', true],
    ['Giulia mi deve 30', 'income', -3000, 'Giulia', true],
    ['ho ricevuto 1200 stipendio', 'income', -120000, 'stipendio', false],
    ['Marco mi ha restituito 20', 'income', -2000, 'Marco', false],
    ['devo ricevere ~100 rimborso', 'income', -10000, 'rimborso', true],
    ['Mi devono dare, 40', 'income', -4000, '', true],
  ] as const)('%s', (s, kind, cents, desc, pending) => {
    expect(p(s)).toMatchObject({ kind, amountCents: cents, description: desc, pending });
  });

  test('frase + data futura', () => {
    expect(p('mi devono dare 50 sabato')).toMatchObject({ kind: 'income', date: '2026-12-19', pending: true });
  });

  test('il segno esplicito vince sulla frase', () => {
    expect(p('+30 ho speso')).toMatchObject({ kind: 'income', amountCents: -3000 });
  });

  test('senza frase resta una spesa normale', () => {
    expect(p('stipendio colf 500')).toMatchObject({ kind: 'expense', pending: false });
  });

  test('frase senza importo → nota', () => expect(p('devo pagare il bollo').kind).toBe('note'));

  test('"spesa" non è "speso"', () => expect(p('spesa conad 40')).toMatchObject({ description: 'spesa conad', pending: false }));
});

describe('categorie e range a parole', () => {
  test('#spesa → categoria, tolta dalla descrizione', () => {
    expect(p('pane e latte 6,40 #spesa')).toMatchObject({ description: 'pane e latte', amountCents: 640, tag: 'spesa' });
  });
  test('categoria all\'inizio e con maiuscole', () => {
    expect(p('#Casa bolletta luce 80 il 20')).toMatchObject({ description: 'bolletta luce', tag: 'casa', date: '2026-12-20' });
  });
  test('accenti nella categoria', () => expect(p('cena 30 #università').tag).toBe('università'));
  test('senza # nessuna categoria', () => expect(p('spesa conad 40').tag).toBeNull());
  test('"#2" non è una categoria', () => expect(p('regalo #2 20')).toMatchObject({ tag: null, description: 'regalo #2' }));
  test.each([
    ['benzina tra 40 e 60', [4000, 6000]],
    ['regali da 10 a 20', [1000, 2000]],
    ['cena fra 25 e 35 sabato', [2500, 3500]],
    ['uscita 10/20', [1000, 2000]],
    ['uscita 10 / 20', [1000, 2000]],
  ])('%s', (s, range) => {
    expect(p(s)).toMatchObject({ isEstimate: true, rangeCents: range });
  });
  test('"10/12" resta una data, non un range', () => {
    expect(p('pizza 15 10/12')).toMatchObject({ amountCents: 1500, date: '2026-12-10', rangeCents: null });
  });
  test('"da pagare" non è un range', () => {
    expect(p('assicurazione da pagare 300')).toMatchObject({ amountCents: 30000, rangeCents: null, pending: true });
  });
});

describe('spese fisse', () => {
  test.each([
    ['affitto 400 il 5 ogni mese', 'affitto', 40000, '2027-01-05'],
    ['netflix 13 al mese il 20', 'netflix', 1300, '2026-12-20'],
    ['palestra 35 mensile', 'palestra', 3500, '2026-12-16'],
    ['abbonamento bus 30 fisso il 1', 'abbonamento bus', 3000, '2027-01-01'],
    ['telefono 10 tutti i mesi il 16', 'telefono', 1000, '2026-12-16'],
  ])('%s', (s, desc, cents, date) => {
    expect(p(s)).toMatchObject({ recurring: true, description: desc, amountCents: cents, date });
  });

  test('entrata fissa', () => {
    expect(p('+1200 stipendio il 27 ogni mese')).toMatchObject({ recurring: true, kind: 'income', amountCents: -120000 });
  });

  test('senza parole di ripetizione → non fissa', () => expect(p('affitto 400 il 5').recurring).toBe(false));
  test('"spesa conad" non è fissa', () => expect(p('spesa conad 40').recurring).toBe(false));
});

describe('frequenza delle spese fisse', () => {
  test.each([
    ['bolletta 80 il 10 ogni 2 mesi', 2, 8000],
    ['bolletta 80 il 10 bimestrale', 2, 8000],
    ['condominio 150 il 1 ogni 3 mesi', 3, 15000],
    ['condominio 150 trimestrale il 1', 3, 15000],
    ['assicurazione 400 il 20 ogni 6 mesi', 6, 40000],
    ['bollo 180 il 15/1 ogni anno', 12, 18000],
    ['amazon prime 50 annuale il 3', 12, 5000],
    ['affitto 400 il 5 ogni mese', 1, 40000],
  ])('%s', (s, every, cents) => {
    expect(p(s)).toMatchObject({ recurring: true, every, amountCents: cents });
  });
});

describe('ricorrenze dette in tanti modi (oggi 16/12/2026)', () => {
  test.each([
    ['affitto 400 ogni 15 del mese', 1, '2027-01-15', 'affitto'],
    ['affitto 400 tutti i 20', 1, '2026-12-20', 'affitto'],
    ['affitto 400 tutti i 20 del mese', 1, '2026-12-20', 'affitto'],
    ['affitto 400 il 5 di ogni mese', 1, '2027-01-05', 'affitto'],
    ['stipendio +1200 il primo di ogni mese', 1, '2027-01-01', 'stipendio'],
    ['mutuo 500 ogni fine mese', 1, '2026-12-31', 'mutuo'],
    ['mutuo 500 l\'ultimo di ogni mese', 1, '2026-12-31', 'mutuo'],
    ['condominio 150 ogni trimestre il 1', 3, '2027-01-01', 'condominio'],
    ['bolletta 80 ogni due mesi il 10', 2, '2027-01-10', 'bolletta'],
    ['tasse 300 ogni 4 mesi il 30', 4, '2026-12-30', 'tasse'],
    ['spotify 11 ricorrente il 3', 1, '2027-01-03', 'spotify'],
    ['bollo 180 il 15/1 di ogni anno', 12, '2027-01-15', 'bollo'],
  ])('%s', (s, every, date, desc) => {
    expect(p(s)).toMatchObject({ recurring: true, every, date, description: desc });
  });

  test('"ogni 15 del mese" non scambia 15 per l\'importo', () => {
    expect(p('palestra 35 ogni 15 del mese').amountCents).toBe(3500);
  });
});

describe('ricorrenze: casi segnalati', () => {
  test('"ogni 15 regali 50" e "regali 50 ogni 15" → fissa il 15, importo 50', () => {
    expect(p('ogni 15 regali 50')).toMatchObject({ recurring: true, every: 1, amountCents: 5000, date: '2027-01-15', description: 'regali' });
    expect(p('regali 50 ogni 15')).toMatchObject({ recurring: true, amountCents: 5000, description: 'regali' });
  });
  test('"ogni 3 mesi" resta una frequenza', () => {
    expect(p('bolletta 80 ogni 3 mesi il 10')).toMatchObject({ every: 3, amountCents: 8000 });
  });
  test('ricorrenza senza importo → nota, ma segnata come ricorrente (l\'app avvisa)', () => {
    expect(p('ogni 15 del mese regali')).toMatchObject({ kind: 'note', recurring: true, amountCents: null });
  });
});

test('"ogni 15 del mese regali" senza cifra: giorno 15 già pronto per il pannello', () => {
  expect(p('ogni 15 del mese regali')).toMatchObject({ kind: 'note', recurring: true, date: '2027-01-15', description: 'regali' });
});

describe('giorno della ricorrenza detto in altri modi (oggi 16/12)', () => {
  test.each([
    ['regali 50 il giorno 15 di ogni mese'],
    ['regali 50 ogni mese il giorno 15'],
    ['regali 50 15 di ogni mese'],
    ['regali 50 al 15 di ogni mese'],
    ['regali 50 ogni giorno 15'],
    ['regali 50 ogni 15esimo del mese'],
    ['regali 50 ogni 15° del mese'],
    ['regali 50 tutti i mesi il 15'],
    ['Regali 50 Il Giorno 15 Di Ogni Mese'],
  ])('%s → fissa il 15, 50 €', (s) => {
    expect(p(s)).toMatchObject({ recurring: true, every: 1, amountCents: 5000, date: '2027-01-15' });
    expect(p(s).description.toLowerCase()).toBe('regali');
  });

  test.each(['ogni 15 del mese regali', 'regali ogni 15 del mese', 'regali il giorno 15 di ogni mese'])(
    '%s → promemoria fisso senza cifra', (s) => {
      expect(p(s)).toMatchObject({ kind: 'note', recurring: true, date: '2027-01-15', description: 'regali' });
    });
});

describe('date dette a parole (oggi mercoledì 16/12/2026)', () => {
  test.each([
    ['cena 30 il 3 gennaio', '2027-01-03', 'cena'],
    ['cena 30 3 gennaio', '2027-01-03', 'cena'],
    ['cena 30 il 20 dicembre', '2026-12-20', 'cena'],
    ['cena 30 15 marzo 2027', '2027-03-15', 'cena'],
    ['treno 40 tra 3 giorni', '2026-12-19', 'treno'],
    ['treno 40 fra una settimana', '2026-12-23', 'treno'],
    ['treno 40 tra due settimane', '2026-12-30', 'treno'],
    ['visita 80 tra 2 mesi', '2027-02-16', 'visita'],
    ['affitto 400 la settimana prossima', '2026-12-23', 'affitto'],
    ['affitto 400 il mese prossimo', '2027-01-16', 'affitto'],
    ['affitto 400 a fine mese', '2026-12-31', 'affitto'],
    ['affitto 400 inizio mese', '2027-01-01', 'affitto'],
    ["pizza 12 l'altro ieri", '2026-12-14', 'pizza'],
    ['pizza 12 stasera', '2026-12-16', 'pizza'],
    ['corso 10 mercoledì prossimo', '2026-12-23', 'corso'],
    ['corso 10 prossimo venerdì', '2026-12-18', 'corso'],
  ])('%s', (s, date, desc) => {
    expect(p(s)).toMatchObject({ date, description: desc });
  });

  test('"2 set di bicchieri 15" non è una data', () => {
    expect(p('2 set di bicchieri 15')).toMatchObject({ amountCents: 1500, date: '2026-12-16' });
  });
  test('"ogni fine mese" resta una fissa a fine mese', () => {
    expect(p('mutuo 500 ogni fine mese')).toMatchObject({ recurring: true, date: '2026-12-31', amountCents: 50000 });
  });
});

describe('frasi di spesa ed entrata in più modi', () => {
  test.each([
    ['mi hanno pagato 200 lavoro', 'income', false, -20000, 'lavoro'],
    ['mi ha fatto un bonifico 50 Marco', 'income', false, -5000, 'Marco'],
    ['ho venduto 80 giacca', 'income', false, -8000, 'giacca'],
    ['mi arriverà 300 rimborso il 20', 'income', true, -30000, 'rimborso'],
    ['devo comprare 25 regalo', 'expense', true, 2500, 'regalo'],
    ['ho preso 4 caffè', 'expense', false, 400, 'caffè'],
    ['ho prelevato 50', 'expense', false, 5000, ''],
    ['assicurazione 300 scade il 20', 'expense', true, 30000, 'assicurazione'],
    ['Mi Hanno Pagato 200 Lavoro', 'income', false, -20000, 'Lavoro'],
  ])('%s', (s, kind, pending, cents, desc) => {
    expect(p(s)).toMatchObject({ kind, pending, amountCents: cents, description: desc });
  });
});

test('parole comuni restano nella descrizione', () => {
  expect(p('uscita con amici 30')).toMatchObject({ kind: 'expense', description: 'uscita con amici' });
  expect(p("biglietto d'entrata 10")).toMatchObject({ kind: 'expense', description: "biglietto d'entrata" });
});

describe('più numeri: vince quello con euro o € (gli altri restano nel nome)', () => {
  test.each([
    ['Palestra 30 euro 12', 'Palestra 12', 3000],
    ['Palestra 30€ 12', 'Palestra 12', 3000],
    ['Palestra 30 € 12', 'Palestra 12', 3000],
    ['Palestra €30 12', 'Palestra 12', 3000],
  ])('%s → %s, %i', (s, desc, cents) => {
    const r = p(s);
    expect(r.description).toBe(desc);
    expect(r.amountCents).toBe(cents);
  });
  test('senza euro resta l\'ultimo numero', () => {
    expect(p('pizza 2 persone 12').amountCents).toBe(1200);
  });
});

describe('entrata stimata con il "+"', () => {
  test.each(['+30-50 nonna', 'nonna +30-50', '+30 - 50 nonna', '+30-50€ nonna', '+30-50 euro nonna', '+50-30 nonna'])('%s', (t) => {
    // conta la più bassa: meglio aspettarsi di meno
    expect(parseLine(t, new Date(2026, 11, 10))).toMatchObject({
      kind: 'income', amountCents: -3000, rangeCents: [3000, 5000], isEstimate: true, description: 'nonna',
    });
  });

  test('con data e categoria', () => {
    expect(parseLine('+30-50 nonna il 24 #regali', new Date(2026, 11, 10))).toMatchObject({
      kind: 'income', amountCents: -3000, date: '2026-12-24', tag: 'regali', description: 'nonna',
    });
  });

  test('il resto non cambia', () => {
    const p = (t: string) => parseLine(t, new Date(2026, 11, 10));
    expect(p('+40 nonna')).toMatchObject({ kind: 'income', amountCents: -4000, rangeCents: null });
    expect(p('libri 30-50')).toMatchObject({ kind: 'expense', amountCents: 5000, rangeCents: [3000, 5000] });
    expect(p('mi devono dare 30-50')).toMatchObject({ kind: 'income', amountCents: -3000 });
  });
});
