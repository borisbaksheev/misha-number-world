// @ts-check
/**
 * Exact integer arithmetic. Every value is a BigInt; nothing here converts a
 * large integer to Number. Results that would exceed MAX_DIGITS are reported
 * instead of computed further, so no key press can trigger runaway work.
 */

/** Largest number of digits the calculator holds. A googol has 101. */
export const MAX_DIGITS = 2000;

/** @typedef {'+' | '-' | '×' | '÷'} Operator */

/**
 * The outcome of one calculation step.
 * @typedef {{ type: 'value', value: bigint }
 *   | { type: 'remainder', value: bigint, remainder: bigint, dividend: bigint, divisor: bigint }
 *   | { type: 'error', code: 'divideByZero' }
 *   | { type: 'error', code: 'tooBig', digits: number }} Result
 */

/** @param {bigint} n */
export function abs(n) {
  return n < 0n ? -n : n;
}

/** @param {bigint} n @returns {-1 | 0 | 1} */
export function sign(n) {
  return n < 0n ? -1 : n > 0n ? 1 : 0;
}

/** Number of decimal digits in |n| (0 has one digit). @param {bigint} n */
export function digitCount(n) {
  return abs(n).toString().length;
}

/**
 * Parses an optionally signed string of decimal digits.
 * @param {string} text
 * @returns {bigint}
 */
export function parseInteger(text) {
  if (!/^-?\d+$/.test(text)) throw new RangeError(`Not an integer: ${text}`);
  return BigInt(text);
}

/**
 * 10 to the power of `exponent`, guarded against absurd exponents.
 * @param {number} exponent
 */
export function pow10(exponent) {
  if (!Number.isInteger(exponent) || exponent < 0 || exponent > MAX_DIGITS * 2) {
    throw new RangeError(`Unsupported exponent: ${exponent}`);
  }
  return 10n ** BigInt(exponent);
}

/**
 * If n is exactly 10^k (k ≥ 0), returns k; otherwise null.
 * @param {bigint} n
 * @returns {number | null}
 */
export function powerOfTenExponent(n) {
  if (n <= 0n) return null;
  const s = n.toString();
  return /^10*$/.test(s) ? s.length - 1 : null;
}

/**
 * Appends decimal digits to a number being typed, keeping its sign.
 * Returns null if the result would exceed MAX_DIGITS.
 * @param {bigint} n
 * @param {string} digits one or more characters 0–9
 */
export function appendDigits(n, digits) {
  if (!/^\d+$/.test(digits)) throw new RangeError(`Not digits: ${digits}`);
  const shift = 10n ** BigInt(digits.length);
  const tail = BigInt(digits);
  const next = n < 0n ? n * shift - tail : n * shift + tail;
  if (next !== 0n && digitCount(next) > MAX_DIGITS) return null;
  return next;
}

/** Removes the last digit (toward zero). @param {bigint} n */
export function dropLastDigit(n) {
  return n / 10n;
}

/** @param {bigint} value @returns {Result} */
function checked(value) {
  const digits = digitCount(value);
  if (digits > MAX_DIGITS) return { type: 'error', code: 'tooBig', digits };
  return { type: 'value', value };
}

/**
 * Applies one operator exactly.
 * Division of integers that do not divide evenly yields quotient + remainder
 * (truncated toward zero, so quotient × divisor + remainder = dividend).
 * @param {bigint} a
 * @param {Operator} op
 * @param {bigint} b
 * @returns {Result}
 */
export function compute(a, op, b) {
  switch (op) {
    case '+':
      return checked(a + b);
    case '-':
      return checked(a - b);
    case '×':
      return checked(a * b);
    case '÷': {
      if (b === 0n) return { type: 'error', code: 'divideByZero' };
      const q = a / b;
      const r = a % b;
      if (r === 0n) return checked(q);
      return { type: 'remainder', value: q, remainder: r, dividend: a, divisor: b };
    }
    default:
      throw new RangeError(`Unknown operator: ${op}`);
  }
}

/**
 * Exact decimal expansion of a / b, up to `maxFractionDigits` digits after the
 * point. `exact` is false when the expansion was cut short.
 * @param {bigint} a
 * @param {bigint} b
 * @param {number} [maxFractionDigits]
 */
export function decimalExpansion(a, b, maxFractionDigits = 12) {
  if (b === 0n) throw new RangeError('Division by zero');
  const negative = (a < 0n) !== (b < 0n) && a !== 0n;
  const n = abs(a);
  const d = abs(b);
  const integer = n / d;
  let rem = n % d;
  let fraction = '';
  while (rem !== 0n && fraction.length < maxFractionDigits) {
    rem *= 10n;
    fraction += (rem / d).toString();
    rem %= d;
  }
  return { negative, integer, fraction, exact: rem === 0n };
}
