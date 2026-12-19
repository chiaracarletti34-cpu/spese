import { describe, test, expect } from '@jest/globals';
import { richSegments, stripMarks, styledWords, wrapSelection } from '../rich';
import { parseLine } from '../parser';

describe('formattazione per parola', () => {
  test('segni tolti', () => {
    expect(stripMarks('**affitto** *casa* ~~vecchio~~ __nuovo__ 400')).toBe('affitto casa vecchio nuovo 400');
    expect(stripMarks('conad ~50')).toBe('conad ~50'); // la stima resta
  });
  test('parole con stile', () => {
    const m = styledWords('***bollo*** auto __entro__ il 5 120');
    expect(m.get('bollo')).toContain('b');
    expect(m.get('bollo')).toContain('i');
    expect(m.get('entro')).toBe('u');
    expect(m.has('auto')).toBe(false);
  });
  test('segmenti', () => {
    expect(richSegments('bollo auto', '**bollo** auto 120')).toEqual([{ text: 'bollo', style: 'b' }, { text: ' auto', style: '' }]);
  });
  test('il parser ignora i segni', () => {
    const p = parseLine('**affitto** 400 il 5', new Date(2026, 11, 1));
    expect(p.description).toBe('affitto');
    expect(p.amountCents).toBe(40000);
    expect(p.raw).toBe('**affitto** 400 il 5');
  });
  test('applica e toglie', () => {
    const a = wrapSelection('pizza 12', { start: 2, end: 2 }, 'b');
    expect(a.value).toBe('**pizza** 12');
    const b = wrapSelection(a.value, { start: a.start, end: a.end }, 'b');
    expect(b.value).toBe('pizza 12');
    expect(wrapSelection('pizza buona 12', { start: 6, end: 11 }, 'i').value).toBe('pizza *buona* 12');
  });
});
