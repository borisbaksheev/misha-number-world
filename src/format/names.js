// @ts-check
/**
 * English number names, short scale (US/modern UK): a billion is 10^9.
 * Names are plain text, separate from speech playback, so the same strings can
 * later drive recorded audio.
 */

import { abs, digitCount, powerOfTenExponent } from '../math/bigint.js';

const ONES = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen',
  'seventeen', 'eighteen', 'nineteen',
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/**
 * Short-scale period names: SHORT_SCALE[k] names 10^(3k).
 * Extend this list to name larger numbers; everything else adapts.
 */
export const SHORT_SCALE = [
  '', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion',
  'sextillion', 'septillion', 'octillion', 'nonillion', 'decillion', 'undecillion',
  'duodecillion', 'tredecillion', 'quattuordecillion', 'quindecillion',
  'sexdecillion', 'septendecillion', 'octodecillion', 'novemdecillion', 'vigintillion',
];

/** Numbers with more digits than this cannot be written fully in words. */
export const MAX_NAMED_DIGITS = SHORT_SCALE.length * 3; // 66

/** Exact powers of ten that have their own dictionary name. */
export const SPECIAL_POWERS = new Map([
  [100, 'googol'],
  [303, 'centillion'],
]);

/** @param {number} n integer 0–999 */
function wordsUnderThousand(n) {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  const parts = [];
  if (hundreds) parts.push(`${ONES[hundreds]} hundred`);
  if (rest >= 20) parts.push(TENS[Math.floor(rest / 10)] + (rest % 10 ? `-${ONES[rest % 10]}` : ''));
  else if (rest) parts.push(ONES[rest]);
  return parts.join(' ');
}

/**
 * Full English words, e.g. 262144n → "two hundred sixty-two thousand, one
 * hundred forty-four". Returns null when the number is too long to name.
 * @param {bigint} n
 * @returns {string | null}
 */
export function integerToWords(n) {
  if (n === 0n) return 'zero';
  const digits = abs(n).toString();
  if (digits.length > MAX_NAMED_DIGITS) return null;
  const groups = [];
  for (let end = digits.length, k = 0; end > 0; end -= 3, k++) {
    const chunk = Number(digits.slice(Math.max(0, end - 3), end)); // ≤ 999, safe as Number
    if (chunk) groups.unshift(wordsUnderThousand(chunk) + (SHORT_SCALE[k] ? ` ${SHORT_SCALE[k]}` : ''));
  }
  return (n < 0n ? 'minus ' : '') + groups.join(', ');
}

/**
 * Name of the unit 10^exponent if it has one ("million", "googol"), else null.
 * @param {number} exponent
 */
export function powerName(exponent) {
  if (SPECIAL_POWERS.has(exponent)) return /** @type {string} */ (SPECIAL_POWERS.get(exponent));
  if (exponent === 1) return 'ten';
  if (exponent === 2) return 'hundred';
  if (exponent % 3 === 0 && exponent / 3 < SHORT_SCALE.length && exponent > 0) return SHORT_SCALE[exponent / 3];
  return null;
}

/** @param {number} exponent */
export function tenToThePowerWords(exponent) {
  return `ten to the power of ${integerToWords(BigInt(exponent))}`;
}

/** Reads digits one by one: "1.25" → "one point two five". @param {string} decimal */
function decimalWords(decimal) {
  const [whole, fraction = ''] = decimal.split('.');
  const wholeWords = /** @type {string} */ (integerToWords(BigInt(whole)));
  if (!fraction) return wholeWords;
  return `${wholeWords} point ${fraction.split('').map((d) => ONES[Number(d)]).join(' ')}`;
}

/**
 * How a number is named, from most to least specific.
 * @typedef {{ kind: 'words', text: string }
 *   | { kind: 'special', text: string, exponent: number }
 *   | { kind: 'power', text: string, exponent: number }
 *   | { kind: 'multiple', text: string, digit: number, exponent: number }
 *   | { kind: 'unnamed', text: string, digits: number }} NumberName
 */

/**
 * @param {bigint} n
 * @returns {NumberName}
 */
export function nameNumber(n) {
  const words = integerToWords(n);
  if (words !== null) return { kind: 'words', text: words };

  const minus = n < 0n ? 'minus ' : '';
  const digits = abs(n).toString();
  const exponent = digits.length - 1;
  if (powerOfTenExponent(abs(n)) !== null) {
    const special = SPECIAL_POWERS.get(exponent);
    if (special) return { kind: 'special', text: `${minus}one ${special}`, exponent };
    return { kind: 'power', text: minus + tenToThePowerWords(exponent), exponent };
  }
  const significant = digits.replace(/0+$/, '');
  if (significant.length === 1) {
    const digit = Number(significant);
    return {
      kind: 'multiple',
      text: `${minus}${ONES[digit]} times ${tenToThePowerWords(exponent)}`,
      digit,
      exponent,
    };
  }
  const count = digitCount(n);
  return {
    kind: 'unnamed',
    text: `${minus}a number with ${integerToWords(BigInt(count))} digits`,
    digits: count,
  };
}

/**
 * Words to speak for a number. Numbers too long to name are read as an
 * explicitly approximate power of ten ("about one point two three times ten to
 * the power of seventy-nine") after saying how many digits they have.
 * @param {bigint} n
 * @param {{ mantissa: string, exponent: number } | null} approx
 */
export function speechForNumber(n, approx) {
  const name = nameNumber(n);
  if (name.kind !== 'unnamed' || !approx) return name.text;
  return `${name.text}. About ${n < 0n ? 'minus ' : ''}${decimalWords(approx.mantissa)} times ${tenToThePowerWords(approx.exponent)}`;
}
