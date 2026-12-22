import { expect, it } from 'vitest';
import { parseAmountToCents } from '../src/shared/money';

it.each([
  ['12', 1200],
  ['12.5', 1250],
  ['$1,234.56', 123456],
  ['19.99', 1999],
  ['0.29', 29],
])('reads %s as %i cents', (text, cents) => {
  expect(parseAmountToCents(text)).toBe(cents);
});

it.each(['', '0', '-5', '12,50', '1.234', 'abc'])('rejects "%s"', (text) => {
  expect(parseAmountToCents(text)).toBeNull();
});
