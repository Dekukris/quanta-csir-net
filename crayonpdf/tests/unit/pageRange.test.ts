import { describe, expect, it } from 'vitest';
import { parseRanges, rangeToIndices } from '../../src/lib/pageRange';

const pages = (text: string, count = 10) => parseRanges(text, count).map((r) => rangeToIndices(r).map((i) => i + 1));

describe('parseRanges', () => {
  it.each([
    ['3', [[3]]],
    ['1-3, 5', [[1, 2, 3], [5]]],
    [' 2 – 4 ;6 ', [[2, 3, 4], [6]]],
    ['8-', [[8, 9, 10]]],
    ['-2', [[1, 2]]],
    ['3-1', [[3, 2, 1]]],
    ['1,,2,', [[1], [2]]],
  ])('reads %j', (text, expected) => expect(pages(text)).toEqual(expected));

  it.each([
    ['', /Enter the pages/],
    ['abc', /isn’t a page range/],
    ['1-2-3', /isn’t a page range/],
    ['1 2', /isn’t a page range/],
    ['-', /isn’t a page range/],
    ['0', /start at 1/],
    ['4-99', /no page 99/],
  ])('rejects %j', (text, message) => expect(() => pages(text)).toThrow(message));
});
