import { expect, test } from '@jest/globals';
import { coveredBottom } from '../keyboard';

test('iPhone: l\'altezza della tastiera così com\'è', () => {
  expect(coveredBottom({ ios: true, keyboard: 336, inset: 34, full: 844, now: 844 })).toBe(336);
});
test('Android: più i tasti di sistema, meno quanto lo schermo si è già accorciato', () => {
  expect(coveredBottom({ ios: false, keyboard: 280, inset: 48, full: 900, now: 900 })).toBe(328);
  expect(coveredBottom({ ios: false, keyboard: 280, inset: 48, full: 900, now: 572 })).toBe(0);
  expect(coveredBottom({ ios: false, keyboard: 280, inset: 0, full: 900, now: 620 })).toBe(0);
});
test('Android: tastiera staccata su tablet', () => {
  expect(coveredBottom({ ios: false, keyboard: -48, inset: 48, full: 900, now: 900 })).toBe(48);
});
