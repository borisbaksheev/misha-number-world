// @ts-check
/** Display formatting for exact integers. Formatting never changes the value. */

import { abs, powerOfTenExponent } from '../math/bigint.js';

export const MINUS = '−'; // typographic minus sign

const SUPERSCRIPT = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'];

/**
 * English digit grouping: 1234567 → "1,234,567".
 * @param {bigint} n
 * @param {string} [separator]
 */
export function groupDigits(n, separator = ',') {
  const digits = abs(n).toString();
  const head = digits.length % 3 || 3;
  let out = digits.slice(0, head);
  for (let i = head; i < digits.length; i += 3) out += separator + digits.slice(i, i + 3);
  return (n < 0n ? MINUS : '') + out;
}

/** @param {number | bigint} n e.g. 100 → "¹⁰⁰" */
export function superscript(n) {
  return String(n)
    .split('')
    .map((c) => (c === '-' ? '⁻' : SUPERSCRIPT[Number(c)]))
    .join('');
}

/**
 * Short, honest preview for tight spaces such as the expression line.
 * Up to `maxDigits` digits are shown in full; longer numbers become
 * "10¹⁰⁰", "3 × 10⁴⁰" or "1.234… × 10⁷⁹" (the ellipsis marks dropped digits).
 * @param {bigint} n
 * @param {number} [maxDigits]
 */
export function compactNumber(n, maxDigits = 15) {
  const digits = abs(n).toString();
  if (digits.length <= maxDigits) return groupDigits(n);
  const sign = n < 0n ? MINUS : '';
  const exponent = digits.length - 1;
  if (powerOfTenExponent(abs(n)) !== null) return `${sign}10${superscript(exponent)}`;
  const significant = digits.replace(/0+$/, '');
  if (significant.length === 1) return `${sign}${significant} × 10${superscript(exponent)}`;
  const shown = significant.slice(0, 4);
  const mantissa = `${shown[0]}.${shown.slice(1)}${significant.length > 4 ? '…' : ''}`;
  return `${sign}${mantissa} × 10${superscript(exponent)}`;
}
