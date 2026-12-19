import { describe, test, expect } from '@jest/globals';
import { moveSelected, rangeIndexes } from '../selection';

describe('selezione', () => {
  test('intervallo in entrambe le direzioni', () => {
    expect(rangeIndexes(2, 4)).toEqual([2, 3, 4]);
    expect(rangeIndexes(4, 2)).toEqual([2, 3, 4]);
    expect(rangeIndexes(1, 1)).toEqual([1]);
  });
  test('su', () => {
    expect(moveSelected([1, 2, 3, 4], new Set([3, 4]), -1)).toEqual([1, 3, 4, 2]);
  });
  test('giù', () => {
    expect(moveSelected([1, 2, 3, 4], new Set([1, 2]), 1)).toEqual([3, 1, 2, 4]);
  });
  test('già in cima: resta, gli altri salgono', () => {
    expect(moveSelected([1, 2, 3, 4], new Set([1, 3]), -1)).toEqual([1, 3, 2, 4]);
    expect(moveSelected([1, 2, 3], new Set([1]), -1)).toEqual([1, 2, 3]);
  });
  test('già in fondo', () => {
    expect(moveSelected([1, 2, 3], new Set([3]), 1)).toEqual([1, 2, 3]);
  });
});
