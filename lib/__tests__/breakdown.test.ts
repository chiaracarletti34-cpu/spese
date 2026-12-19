import { describe, test, expect } from '@jest/globals';
import { monthBreakdown } from '../breakdown';

const TODAY = new Date(2026, 11, 20, 12);
const DEC = { y: 2026, m: 12 };
const W = '2026-12-20';
const lines = [
  { text: 'pizza 12', written: W, seriesId: null },
  { text: 'cena 30 il 28', written: W, seriesId: null },
  { text: 'affitto 400 il 5 ogni mese', written: W, seriesId: 1 },
  { text: 'netflix 13 il 30 ogni mese', written: W, seriesId: 2 },
  { text: 'stipendio 1200 il 27', written: W, seriesId: null },
  { text: 'comprare il latte', written: W, seriesId: null },
  { text: 'spesa 20 il 3', written: W, seriesId: null },
];

describe('dettaglio del mese', () => {
  test('Totale: tre gruppi, in ordine di data, senza entrate né note', () => {
    const g = monthBreakdown(lines, DEC, TODAY, 'total');
    expect(g.map((x) => [x.title, x.total])).toEqual([['Spese', 3200], ['Previste', 3000], ['Fisse', 41300]]);
    expect(g[0].items.map((i) => i.description)).toEqual(['spesa', 'pizza']);
    expect(g[2].items.map((i) => [i.description, i.planned])).toEqual([['affitto', false], ['netflix', true]]);
  });
  test('Speso: solo le pagate', () => {
    const g = monthBreakdown(lines, DEC, TODAY, 'spent');
    expect(g.map((x) => [x.title, x.total])).toEqual([['Spese', 3200], ['Fisse', 40000]]);
  });
  test('Da pagare: solo le previste', () => {
    const g = monthBreakdown(lines, DEC, TODAY, 'toPay');
    expect(g.map((x) => [x.title, x.total])).toEqual([['Previste', 3000], ['Fisse', 1300]]);
  });
  test('pagina vuota → nessun gruppo', () => {
    expect(monthBreakdown([], DEC, TODAY, 'total')).toEqual([]);
  });
});
