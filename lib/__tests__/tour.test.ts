import { expect, test } from '@jest/globals';
import { parseLine } from '../parser';
import { parseTagTitle } from '../tagTitle';
import { AUTO_LESSONS, bubbleAt, lessonAtOpening, LESSONS } from '../tour';

const box = { boxW: 390, boxH: 800 };

test('il fumetto sta sotto il punto, o sopra se sotto non c\'è posto', () => {
  expect(bubbleAt({ x: 20, y: 60, w: 80, h: 40, ...box }, 0)).toEqual({ box: { top: 112 }, arrow: 'up', arrowX: 37 });
  expect(bubbleAt({ x: 20, y: 700, w: 350, h: 44, ...box }, 0)).toMatchObject({ box: { bottom: 112 }, arrow: 'down' });
  // con la tastiera aperta la riga a metà schermo ha il fumetto sopra
  expect(bubbleAt({ x: 0, y: 380, w: 390, h: 44, ...box }, 340)).toMatchObject({ box: { bottom: 432 }, arrow: 'down' });
});
test('punto fuori dallo schermo o mai trovato', () => {
  expect(bubbleAt({ x: 100, y: 900, w: 100, h: 44, ...box }, 0)).toMatchObject({ box: { bottom: 24 }, arrow: 'down' });
  expect(bubbleAt({ x: 0, y: -80, w: 100, h: 44, ...box }, 0).arrow).toBeNull();
  expect(bubbleAt(null, 300)).toEqual({ box: { bottom: 324 }, arrow: null, arrowX: 0 });
});
test('la freccia non esce dal fumetto, nemmeno per le frecce in alto a destra', () => {
  for (const x of [0, 360, 389]) {
    const { arrowX } = bubbleAt({ x, y: 60, w: 24, h: 24, ...box }, 0);
    expect(arrowX).toBeGreaterThanOrEqual(14);
    expect(arrowX).toBeLessThanOrEqual(390 - 32 - 28);
  }
});

test('una lezione per apertura, 4 in tutto', () => {
  let saved: string | null = null;
  const seen: (number | null)[] = [];
  for (let i = 0; i < 6; i++) {
    const r = lessonAtOpening(saved, i > 0);
    seen.push(r.lesson);
    saved = r.save;
  }
  expect(seen).toEqual([0, 1, 2, 3, null, null]);
  expect(lessonAtOpening(null, true)).toEqual({ lesson: null, save: String(AUTO_LESSONS) });
  expect(lessonAtOpening('boh', false).lesson).toBeNull();
});

test('quello che il tutorial fa scrivere viene capito dall\'app', () => {
  const now = new Date(2026, 11, 10, 12);
  const dic = { y: 2026, m: 12 };
  const asked = LESSONS.flatMap((l) => l.steps).flatMap((s) => /[Ss]crivi (.+?)(?: e premi invio|: va|$)/.exec(s.target === 'input' ? s.text : '')?.[1] ?? []);
  expect(asked).toEqual(['pizza 12', 'regalo 30 domani', 'luce 40 ogni mese', 'caffè 1,20', '#regali', 'libro 12']);
  expect(parseLine(asked[1], now, dic)).toMatchObject({ kind: 'expense', amountCents: 3000, date: '2026-12-11' });
  expect(parseLine(asked[2], now, dic)).toMatchObject({ amountCents: 4000, recurring: true });
  expect(parseLine(asked[3], now, dic)).toMatchObject({ description: 'caffè', amountCents: 120 });
  expect(parseTagTitle(asked[4], now, dic)).toMatchObject({ tag: 'regali' });
});
