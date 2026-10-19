// @ts-check
/**
 * Power-of-ten notation. Exact forms are labelled exact; anything rounded is
 * labelled approximate, so a number is never passed off as a power of ten.
 */

import { abs } from '../math/bigint.js';

/**
 * @typedef {{
 *   kind: 'power' | 'multiple' | 'scientific',
 *   negative: boolean,
 *   mantissa: string,   // "1", "3", "2.62144", "1.23457"
 *   exponent: number,
 *   exact: boolean,
 *   zeros: number,      // trailing zeros of the integer
 * }} PowerNotation
 */

/**
 * @param {bigint} n
 * @param {number} [maxSignificant] digits kept before rounding
 * @returns {PowerNotation | null} null for |n| < 10
 */
export function powerNotation(n, maxSignificant = 6) {
  const digits = abs(n).toString();
  if (digits.length < 2) return null;
  const negative = n < 0n;
  const exponent = digits.length - 1;
  const significant = digits.replace(/0+$/, '');
  const zeros = digits.length - significant.length;

  if (significant === '1') return { kind: 'power', negative, mantissa: '1', exponent, exact: true, zeros };
  if (significant.length === 1) return { kind: 'multiple', negative, mantissa: significant, exponent, exact: true, zeros };
  if (significant.length <= maxSignificant) {
    return { kind: 'scientific', negative, mantissa: withPoint(significant), exponent, exact: true, zeros };
  }
  // Round half up to maxSignificant digits using exact integer arithmetic.
  let kept = BigInt(significant.slice(0, maxSignificant));
  if (significant[maxSignificant] >= '5') kept += 1n;
  let keptDigits = kept.toString();
  let e = exponent;
  if (keptDigits.length > maxSignificant) {
    keptDigits = keptDigits.slice(0, maxSignificant); // 999… rounded up to 1000…
    e += 1;
  }
  const mantissa = withPoint(keptDigits.replace(/0+$/, '') || '1');
  return { kind: 'scientific', negative, mantissa, exponent: e, exact: false, zeros };
}

/** "262144" → "2.62144" @param {string} digits */
function withPoint(digits) {
  return digits.length === 1 ? digits : `${digits[0]}.${digits.slice(1)}`;
}
