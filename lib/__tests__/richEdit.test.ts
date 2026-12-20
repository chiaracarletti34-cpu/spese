import { describe, test, expect } from '@jest/globals';
import { applyEdit, parseMarked, runs, serialize, toggleRange, toggleTyping } from '../richEdit';
import { stripMarks } from '../rich';

const type = (s: ReturnType<typeof parseMarked>, add: string, typing: string | null) => applyEdit(s, s.text + add, typing);

describe('scrittura con stili visibili', () => {
  test.each([
    'pizza 12',
    '**Chiara** ha speso 10',
    '~~vecchia~~ spesa *forse* 30',
    '__sottolineato__ e **grassetto**',
    '**~~tutte e due~~** 5',
    '**a***b*',
    'caffè ☕ 2',
  ])('andata e ritorno: %s', (raw) => {
    const s = parseMarked(raw);
    expect(s.text).toBe(stripMarks(raw));
    expect(serialize(s)).toBe(raw);
  });

  test('B, scrivo Chiara, B, scrivo " ha speso" → solo Chiara in grassetto', () => {
    let s = parseMarked('');
    let typing: string | null = toggleTyping('', 'b');
    s = type(s, 'C', typing);
    typing = null; // dopo la prima lettera si continua con lo stile della lettera prima
    for (const c of 'hiara') s = type(s, c, typing);
    typing = toggleTyping('b', 'b');
    s = type(s, ' ', typing);
    typing = null;
    for (const c of 'ha speso 10') s = type(s, c, typing);
    expect(runs(s)).toEqual([{ text: 'Chiara', st: 'b' }, { text: ' ha speso 10', st: '' }]);
    expect(serialize(s)).toBe('**Chiara** ha speso 10');
  });

  test('cancello e scrivo in mezzo: le lettere nuove prendono lo stile di quella prima', () => {
    const s = parseMarked('**Chiara** ha speso');
    const e = applyEdit(s, 'Chiarina ha speso', null);
    expect(serialize(e)).toBe('**Chiarina** ha speso');
    expect(serialize(applyEdit(s, 'Chiara speso', null))).toBe('**Chiara** speso');
  });

  test('selezione: metto e tolgo il grassetto', () => {
    const s = parseMarked('Chiara ha speso');
    const on = toggleRange(s, 0, 6, 'b');
    expect(serialize(on)).toBe('**Chiara** ha speso');
    expect(serialize(toggleRange(on, 0, 6, 'b'))).toBe('Chiara ha speso');
    expect(serialize(toggleRange(on, 0, 6, 'i'))).toBe('***Chiara*** ha speso');
  });

  test('stili combinati restano leggibili dal resto dell\'app', () => {
    const raw = serialize(toggleRange(toggleRange(parseMarked('Chiara 10'), 0, 6, 'b'), 0, 6, 's'));
    expect(stripMarks(raw)).toBe('Chiara 10');
    expect(parseMarked(raw).st.slice(0, 6)).toEqual(Array(6).fill('bs'));
  });
});
