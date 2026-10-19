// @ts-check
/**
 * Named magnitudes shown in the Big Number Explorer, smallest first.
 * To add one, append { id, name, exponent } in order; names must match the
 * number-name formatter (a test checks this).
 */

/** @typedef {{ id: string, name: string, exponent: number }} Magnitude */

/** @type {readonly Magnitude[]} */
export const MAGNITUDES = Object.freeze([
  { id: 'ten', name: 'ten', exponent: 1 },
  { id: 'hundred', name: 'hundred', exponent: 2 },
  { id: 'thousand', name: 'thousand', exponent: 3 },
  { id: 'million', name: 'million', exponent: 6 },
  { id: 'billion', name: 'billion', exponent: 9 },
  { id: 'trillion', name: 'trillion', exponent: 12 },
  { id: 'quadrillion', name: 'quadrillion', exponent: 15 },
  { id: 'quintillion', name: 'quintillion', exponent: 18 },
  { id: 'sextillion', name: 'sextillion', exponent: 21 },
  { id: 'septillion', name: 'septillion', exponent: 24 },
  { id: 'octillion', name: 'octillion', exponent: 27 },
  { id: 'nonillion', name: 'nonillion', exponent: 30 },
  { id: 'decillion', name: 'decillion', exponent: 33 },
  { id: 'vigintillion', name: 'vigintillion', exponent: 63 },
  { id: 'googol', name: 'googol', exponent: 100 },
  { id: 'centillion', name: 'centillion', exponent: 303 },
]);
