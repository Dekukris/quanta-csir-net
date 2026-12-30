import { expect, it } from 'vitest';
import { evenParts, togglePage, toRanges } from '../../src/lib/pageRange';

it('writes chosen pages as short ranges', () => {
  expect(toRanges([4, 0, 1, 2, 4])).toBe('1-3, 5');
  expect(toRanges([])).toBe('');
});

it('adds and removes a tapped page', () => {
  expect(togglePage('1-3', 4, 5)).toBe('1-3, 5');
  expect(togglePage('1-3', 1, 5)).toBe('1, 3');
  expect(togglePage('1', 0, 5)).toBe('');
  expect(togglePage('oops', 2, 5)).toBe('3');
});

it('cuts a file into even parts that cover every page', () => {
  expect(evenParts(10, 3)).toEqual([{ from: '1', to: '3' }, { from: '4', to: '6' }, { from: '7', to: '10' }]);
  expect(evenParts(4, 4).map((p) => `${p.from}-${p.to}`)).toEqual(['1-1', '2-2', '3-3', '4-4']);
  expect(evenParts(1, 2)).toEqual([{ from: '1', to: '1' }]);
});
