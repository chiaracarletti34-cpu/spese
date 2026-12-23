import { describe, expect, test } from '@jest/globals';
import { followsTitle, parseTagTitle } from '../tagTitle';

const NOW = new Date(2026, 11, 23);
const DIC = { y: 2026, m: 12 };
const title = (t: string, view = DIC) => parseTagTitle(t, NOW, view);

describe('titolo di categoria scritto da solo', () => {
  test.each([
    ['#regali', null],
    ['#Regali', null],
    ['**#regali**', null],
    ['#regali domani', '2026-12-24'],
    ['domani #regali', '2026-12-24'],
    ['#regali il 28', '2026-12-28'],
    ['#regali 28/12', '2026-12-28'],
    ['#regali 28-12', '2026-12-28'],
    ['#regali 28.12', '2026-12-28'],
    ['#regali 28 dicembre', '2026-12-28'],
    ['#regali il 10 gennaio', '2027-01-10'],
    ['#regali oggi', '2026-12-23'],
  ])('%s', (t, date) => expect(title(t)).toEqual({ tag: 'regali', date }));

  test('nella pagina di un altro mese il giorno è di quel mese', () => {
    expect(title('#regali il 5', { y: 2027, m: 2 })).toEqual({ tag: 'regali', date: '2027-02-05' });
  });

  test.each(['libro 12 #regali', '#regali 12', '#regali 12,50 domani', 'libro #regali', '#spesa #casa', 'regali domani', '#', '# regali', '#regali ogni mese', '#regali ~50', '#regali 30-50'])(
    '"%s" non è un titolo', (t) => expect(title(t)).toBeNull());
});

describe('chi segue la data del titolo', () => {
  const l = (raw: string, date: string) => ({ raw, date, createdAt: NOW.toISOString() });
  test('senza data sì, con una data sua no', () => {
    expect(followsTitle(l('libro 12 #regali', '2026-12-23'), null)).toBe(true);
    expect(followsTitle(l('libro 12 #regali', '2026-12-28'), '2026-12-28')).toBe(true);
    expect(followsTitle(l('profumo 40 il 26 #regali', '2026-12-26'), '2026-12-28')).toBe(false);
    expect(followsTitle(l('sciarpa 40 #regali', '2026-12-26'), '2026-12-28')).toBe(false); // giorno scelto dal calendario
    expect(followsTitle(l('', '2026-12-23'), null)).toBe(false);
  });
});
