// @ts-check
/**
 * Everything the info panel and the speaker need to know about what is on
 * screen, derived from one calculator Result. Pure: no DOM, no audio.
 */

import { decimalExpansion, digitCount } from '../math/bigint.js';
import { groupDigits, MINUS } from './digits.js';
import { integerToWords, nameNumber, speechForNumber } from './names.js';
import { powerNotation } from './notation.js';
import { placeValueParts } from './placeValue.js';

/** @typedef {import('../math/bigint.js').Result} Result */
/** @typedef {import('./names.js').NumberName} NumberName */
/** @typedef {import('./notation.js').PowerNotation} PowerNotation */
/** @typedef {import('./placeValue.js').PlacePart} PlacePart */

/**
 * @typedef {{
 *   kind: 'value' | 'remainder' | 'error',
 *   value: bigint,              // the integer drawn as blocks
 *   full: string,               // grouped digits, e.g. "1,000,000"
 *   digits: number,
 *   name: NumberName | null,
 *   power: PowerNotation | null,
 *   places: PlacePart[],
 *   remainder: { value: bigint, full: string, words: string, decimal: string, decimalExact: boolean } | null,
 *   message: string | null,     // friendly text for error states
 *   speech: string,             // what the speaker says, in English words
 * }} NumberFacts
 */

/**
 * @param {Result} result
 * @returns {NumberFacts}
 */
export function describe(result) {
  if (result.type === 'error') {
    const message =
      result.code === 'divideByZero'
        ? "You can't divide by zero."
        : `That number would have ${groupDigits(BigInt(result.digits))} digits. It's too big for this calculator!`;
    const speech =
      result.code === 'divideByZero'
        ? "You can't divide by zero."
        : `That number would have ${integerToWords(BigInt(result.digits))} digits. It's too big for this calculator!`;
    return {
      kind: 'error', value: 0n, full: '', digits: 0, name: null, power: null, places: [],
      remainder: null, message, speech,
    };
  }

  const value = result.value;
  const facts = describeValue(value);
  if (result.type === 'value') return facts;

  const { remainder, dividend, divisor } = result;
  const dec = decimalExpansion(dividend, divisor, 10);
  const decimal = `${dec.negative ? MINUS : ''}${groupDigits(dec.integer)}.${dec.fraction}${dec.exact ? '' : '…'}`;
  return {
    ...facts,
    kind: 'remainder',
    remainder: { value: remainder, full: groupDigits(remainder), words: nameNumber(remainder).text, decimal, decimalExact: dec.exact },
    speech: `${facts.speech}, remainder ${speechForNumber(remainder, approxOf(remainder))}`,
  };
}

/** @param {bigint} value @returns {NumberFacts} */
export function describeValue(value) {
  const power = powerNotation(value);
  return {
    kind: 'value',
    value,
    full: groupDigits(value),
    digits: digitCount(value),
    name: nameNumber(value),
    power,
    places: placeValueParts(value),
    remainder: null,
    message: null,
    speech: speechForNumber(value, approxOf(value)),
  };
}

/** @param {bigint} n */
function approxOf(n) {
  const p = powerNotation(n, 3);
  return p ? { mantissa: p.mantissa, exponent: p.exponent } : null;
}

