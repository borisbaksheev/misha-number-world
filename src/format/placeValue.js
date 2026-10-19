// @ts-check
/**
 * Place-value breakdowns: 4,503 → 4 thousands + 5 hundreds + 3 ones, and for
 * bigger numbers short-scale periods: 262,144 → 262 thousand + 144.
 */

import { abs } from '../math/bigint.js';
import { SHORT_SCALE } from './names.js';

const DIGIT_PLACES = [
  { singular: 'one', plural: 'ones' },
  { singular: 'ten', plural: 'tens' },
  { singular: 'hundred', plural: 'hundreds' },
  { singular: 'thousand', plural: 'thousands' },
];

/**
 * @typedef {{
 *   count: bigint,         // how many of this unit (1–999)
 *   exponent: number,      // unit is 10^exponent
 *   unit: string | null,   // "thousand", "tens"…; null when the unit has no name
 * }} PlacePart
 */

/**
 * Non-zero parts, largest first. Numbers below 10,000 split by digit;
 * larger ones split into groups of three digits.
 * @param {bigint} n
 * @returns {PlacePart[]}
 */
export function placeValueParts(n) {
  const digits = abs(n).toString();
  /** @type {PlacePart[]} */
  const parts = [];
  if (digits.length <= 4) {
    for (let i = 0; i < digits.length; i++) {
      const d = Number(digits[i]);
      const exponent = digits.length - 1 - i;
      if (d === 0) continue;
      const place = DIGIT_PLACES[exponent];
      parts.push({ count: BigInt(d), exponent, unit: d === 1 ? place.singular : place.plural });
    }
    return parts;
  }
  for (let end = digits.length, k = 0; end > 0; end -= 3, k++) {
    const count = BigInt(digits.slice(Math.max(0, end - 3), end));
    if (count === 0n) continue;
    parts.unshift({ count, exponent: 3 * k, unit: k === 0 ? null : SHORT_SCALE[k] ?? null });
  }
  return parts;
}
