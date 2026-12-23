import { expect, test } from '@jest/globals';
import { GUIDE, WELCOME } from '../guide';
import { parseLine } from '../parser';
import { isFixedTitle, parseTagTitle } from '../tagTitle';

// 10 dicembre 2026
const NOW = new Date(2026, 11, 10, 12);
const what = (t: string) => {
  if (isFixedTitle(t)) return 'elenco fisse';
  const title = parseTagTitle(t, NOW, { y: 2026, m: 12 });
  if (title) return `titolo ${title.tag} ${title.date ?? ''}`.trim();
  const p = parseLine(t, NOW, { y: 2026, m: 12 });
  return [p.kind, p.description, p.amountCents, p.date.slice(5), p.isEstimate && '≈', p.tag && `#${p.tag}`, p.recurring && 'fissa'].filter((x) => x !== false && x !== null).join(' ');
};

test('ogni esempio della guida viene capito come dice la guida', () => {
  const found = [...WELCOME.flatMap((w) => w.example ?? []), ...GUIDE.flatMap((s) => s.items.flatMap((i) => i.examples ?? []))];
  expect(Object.fromEntries(found.map((e) => [e, what(e)]))).toEqual({
    'pizza 12': 'expense pizza 1200 12-10',
    'luce 40 ogni mese': 'expense luce 4000 12-10 fissa',
    'regalo 30 il 28': 'expense regalo 3000 12-28',
    'pizza 12,50': 'expense pizza 1250 12-10',
    '+1200 stipendio': 'income stipendio -120000 12-10',
    'cinema 9 ieri': 'expense cinema 900 12-09',
    'cena 30 sabato': 'expense cena 3000 12-12',
    'bollo 180 15/1': 'expense bollo 18000 01-15',
    'conad ~50': 'expense conad 5000 12-10 ≈',
    'regali 30-50': 'expense regali 5000 12-10 ≈',
    'comprare il latte': 'note comprare il latte 12-10',
    '#regali': 'titolo regali',
    'libro 12 #regali': 'expense libro 1200 12-10 #regali',
    '#regali 28/12': 'titolo regali 2026-12-28',
    'dentista 60 domani': 'expense dentista 6000 12-11',
    'palestra 35 ogni 5 del mese': 'expense palestra 3500 01-05 fissa',
    Fisse: 'elenco fisse',
    'saldo 2.340': 'balance saldo 234000 12-10',
  });
});
