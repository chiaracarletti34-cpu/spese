import { describe, test, expect } from '@jest/globals';
import { parseLine } from '../parser';

const today = new Date(2026, 11, 19);
const cases: [string, 'expense' | 'income', string][] = [
  ['devo ancora pagare il meccanico 200', 'expense', 'il meccanico'],
  ['da saldare dentista 80', 'expense', 'dentista'],
  ['devo ordinare scarpe 60', 'expense', 'scarpe'],
  ['mi serve un cappotto 120', 'expense', 'un cappotto'],
  ['dobbiamo pagare la cena 45', 'expense', 'la cena'],
  ['mi scaleranno 15 di commissioni', 'expense', 'di commissioni'],
  ['assicurazione in scadenza 300', 'expense', 'assicurazione'],
  ['mi daranno 50 per il compleanno', 'income', 'per il compleanno'],
  ['aspetto rimborso 30', 'income', 'rimborso'],
  ['arriva lo stipendio 1200', 'income', ''],
];

describe('vocabolario delle previste', () => {
  test.each(cases)('%s', (text, kind, desc) => {
    const p = parseLine(text, today);
    expect(p.kind).toBe(kind);
    expect(p.pending).toBe(true);
    expect(p.description).toBe(desc);
  });
});

describe('nomi delle fisse puliti', () => {
  test.each([
    ['Fitto mensile 400 ogni 20 del mese', 'Fitto'],
    ['ogni 30 di palestra 40', 'palestra'],
    ['abbonamento di palestra 40 ogni 30 del mese', 'abbonamento di palestra'],
  ])('%s', (text, desc) => {
    expect(parseLine(text, today).description).toBe(desc);
  });
});
