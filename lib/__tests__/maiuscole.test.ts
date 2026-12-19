import { describe, test, expect } from '@jest/globals';
import { parseLine } from '../parser';

const TODAY = new Date(2026, 11, 16);
const p = (s: string) => parseLine(s, TODAY);

describe('maiuscole: stesso risultato delle minuscole', () => {
  test.each([
    'affitto 400 il 5 ogni mese',
    'affitto 400 ogni 15 del mese',
    'affitto 400 tutti i 20',
    'stipendio +1200 il primo di ogni mese',
    'mutuo 500 ogni fine mese',
    'condominio 150 ogni trimestre il 1',
    'bolletta 80 ogni due mesi il 10',
    'bollo 180 il 15/1 di ogni anno',
    'devo pagare bollo 180 il 20',
    'mi devono dare 50 Giulia',
    'ho speso 20 pizza',
    'ho ricevuto 1200 stipendio',
    'spesa conad circa 50',
    'spesa conad 50 circa',
    'cena tra 20 e 30',
    'regali 30-40 sabato',
    'dentista 60 domani',
    'treno 40 dopodomani',
    'saldo 2.340',
    'conad 45 #spesa',
    'caffè 1,20 euro',
    'palestra 35 mensile',
    'netflix 13 al mese il 20',
    "mutuo 500 l'ultimo di ogni mese",
    'corso 10 mercoledì',
    'spesa ~50 il 3',
    'aperitivo 10/20',
  ])('%s', (s) => {
    const lower = p(s);
    for (const variant of [s.toUpperCase(), s.replace(/(^|\s)(\p{L})/gu, (m) => m.toUpperCase())]) {
      const r = p(variant);
      expect({ v: variant, kind: r.kind, amount: r.amountCents, date: r.date, recurring: r.recurring, every: r.every, pending: r.pending, est: r.isEstimate, range: r.rangeCents, tag: r.tag })
        .toEqual({ v: variant, kind: lower.kind, amount: lower.amountCents, date: lower.date, recurring: lower.recurring, every: lower.every, pending: lower.pending, est: lower.isEstimate, range: lower.rangeCents, tag: lower.tag });
    }
  });
});
