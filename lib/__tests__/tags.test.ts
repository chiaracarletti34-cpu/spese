import { describe, test, expect } from '@jest/globals';
import { groupLines, tagColor, tagLabel } from '../tags';

const L = (id: number, tag: string | null, amountCents: number | null, kind: 'expense' | 'income' | 'note' = 'expense', isEstimate = false) =>
  ({ id, tag, amountCents, kind, isEstimate });

describe('macro titoli', () => {
  const lines = [
    L(1, null, 1200),
    L(2, 'spesa', 4000),
    L(3, 'casa', 8000),
    L(4, 'spesa', 640, 'expense', true),
    L(5, null, null, 'note'),
    L(6, 'spesa', -1000, 'income'),
  ];

  test('righe libere prima, poi i gruppi nell\'ordine in cui compaiono', () => {
    const items = groupLines(lines, new Set());
    expect(items.map((i) => (i.type === 'header' ? `#${i.tag}` : i.type === 'line' ? i.line.id : '↻'))).toEqual([1, 5, '#spesa', 2, 4, 6, '#casa', 3]);
  });

  test('totale del titolo: spese meno entrate, ≈ se c\'è una stima', () => {
    const h = groupLines(lines, new Set()).find((i) => i.type === 'header' && i.tag === 'spesa');
    expect(h).toMatchObject({ total: 4000 + 640 - 1000, approx: true });
  });

  test('le righe escluse dalla simulazione non contano nel totale', () => {
    const h = groupLines(lines, new Set([2])).find((i) => i.type === 'header' && i.tag === 'spesa');
    expect(h).toMatchObject({ total: 640 - 1000 });
  });

  test('il colore scelto a mano vince su quello automatico', () => {
    const h = groupLines(lines, new Set(), { spesa: '#123456' }).find((i) => i.type === 'header' && i.tag === 'spesa');
    expect(h).toMatchObject({ color: '#123456' });
    expect(tagColor('casa', { spesa: '#123456' })).toBe(tagColor('casa'));
  });

  test('colore stabile e nome con maiuscola', () => {
    expect(tagColor('spesa')).toBe(tagColor('spesa'));
    expect(tagLabel('università')).toBe('Università');
  });
});

describe('fisse in alto', () => {
  test('le righe fisse vanno in una sezione in cima, con il totale delle spese', () => {
    const ls = [
      { id: 1, tag: null, amountCents: 1200, kind: 'expense' as const, isEstimate: false },
      { id: 2, tag: 'casa', amountCents: 40000, kind: 'expense' as const, isEstimate: false, recurringId: 7 },
      { id: 3, tag: null, amountCents: null, kind: 'note' as const, isEstimate: false, recurringId: 8 },
      { id: 4, tag: 'spesa', amountCents: 4000, kind: 'expense' as const, isEstimate: false },
    ];
    const items = groupLines(ls, new Set());
    expect(items.map((i) => (i.type === 'line' ? i.line.id : i.type === 'header' ? `#${i.tag}` : '↻'))).toEqual(['↻', 2, 3, 1, '#spesa', 4]);
    expect(items[0]).toMatchObject({ type: 'fixedHeader', total: 40000 });
  });
});
