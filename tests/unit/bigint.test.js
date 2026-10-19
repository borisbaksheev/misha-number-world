// @ts-check
import { test, assert } from '../harness.js';
import {
  MAX_DIGITS, appendDigits, compute, decimalExpansion, digitCount, dropLastDigit,
  parseInteger, pow10, powerOfTenExponent,
} from '../../src/math/bigint.js';

/** @param {import('../../src/math/bigint.js').Result} r */
const value = (r) => {
  if (r.type !== 'value') throw new Error(`expected a value, got ${r.type}`);
  return r.value;
};

test('3 + 4 = 7', () => assert.equal(value(compute(3n, '+', 4n)), 7n));
test('8 - 3 = 5', () => assert.equal(value(compute(8n, '-', 3n)), 5n));
test('65,536 × 4 = 262,144', () => assert.equal(value(compute(65536n, '×', 4n)), 262144n));
test('999,999 + 1 = 1,000,000', () => assert.equal(value(compute(999999n, '+', 1n)), 1000000n));
test('1,000,000 × 1,000 = 1,000,000,000', () => assert.equal(value(compute(1000000n, '×', 1000n)), 1000000000n));

test('negative results: 3 - 10 = -7', () => assert.equal(value(compute(3n, '-', 10n)), -7n));
test('negative × negative is positive', () => assert.equal(value(compute(-12n, '×', -12n)), 144n));

test('exact beyond Number.MAX_SAFE_INTEGER', () => {
  const max = BigInt(Number.MAX_SAFE_INTEGER); // 9,007,199,254,740,991
  assert.equal(value(compute(max, '+', 2n)).toString(), '9007199254740993');
  assert.equal(value(compute(max, '×', max)).toString(), '81129638414606663681390495662081');
  // A Number would round this; BigInt keeps every digit.
  assert.ok(Number(max + 2n) === Number(max + 1n), 'sanity: Number loses precision here');
});

test('googol arithmetic stays exact', () => {
  const googol = pow10(100);
  const plusOne = value(compute(googol, '+', 1n));
  assert.equal(plusOne.toString(), '1' + '0'.repeat(99) + '1');
  assert.equal(value(compute(plusOne, '-', googol)), 1n);
  assert.equal(value(compute(googol, '×', googol)), pow10(200));
  assert.equal(value(compute(googol, '÷', pow10(97))), 1000n);
});

test('division: exact quotient', () => assert.equal(value(compute(1000000n, '÷', 1000n)), 1000n));

test('division: quotient and remainder', () => {
  const r = compute(7n, '÷', 2n);
  assert.equal(r, { type: 'remainder', value: 3n, remainder: 1n, dividend: 7n, divisor: 2n });
});

test('division: negative dividend keeps q × d + r = n', () => {
  const r = compute(-7n, '÷', 2n);
  if (r.type !== 'remainder') throw new Error('expected remainder');
  assert.equal(r.value * 2n + r.remainder, -7n);
  assert.equal([r.value, r.remainder], [-3n, -1n]);
});

test('division: divisor larger than dividend', () => {
  assert.equal(compute(2n, '÷', 5n), { type: 'remainder', value: 0n, remainder: 2n, dividend: 2n, divisor: 5n });
});

test('division by zero is reported, not thrown', () => {
  assert.equal(compute(5n, '÷', 0n), { type: 'error', code: 'divideByZero' });
  assert.equal(compute(0n, '÷', 0n), { type: 'error', code: 'divideByZero' });
});

test('0 ÷ 5 = 0', () => assert.equal(value(compute(0n, '÷', 5n)), 0n));

test('results longer than MAX_DIGITS are refused with their size', () => {
  const big = pow10(MAX_DIGITS - 1); // MAX_DIGITS digits
  assert.equal(compute(big, '×', big), { type: 'error', code: 'tooBig', digits: 2 * MAX_DIGITS - 1 });
  assert.equal(value(compute(big, '+', 1n)), big + 1n);
});

test('decimal expansion is exact when it terminates', () => {
  assert.equal(decimalExpansion(7n, 2n), { negative: false, integer: 3n, fraction: '5', exact: true });
  assert.equal(decimalExpansion(-1n, 8n), { negative: true, integer: 0n, fraction: '125', exact: true });
  const third = decimalExpansion(1n, 3n, 6);
  assert.equal([third.fraction, third.exact], ['333333', false]);
});

test('appendDigits and dropLastDigit', () => {
  assert.equal(appendDigits(12n, '3'), 123n);
  assert.equal(appendDigits(0n, '000'), 0n);
  assert.equal(appendDigits(5n, '000'), 5000n);
  assert.equal(appendDigits(-5n, '2'), -52n);
  assert.equal(dropLastDigit(123n), 12n);
  assert.equal(dropLastDigit(-52n), -5n);
  assert.equal(dropLastDigit(7n), 0n);
  assert.equal(appendDigits(pow10(MAX_DIGITS - 1), '0'), null, 'refuses the digit past the limit');
});

test('powerOfTenExponent recognises only exact powers', () => {
  assert.equal(powerOfTenExponent(1n), 0);
  assert.equal(powerOfTenExponent(1000n), 3);
  assert.equal(powerOfTenExponent(pow10(100)), 100);
  assert.equal(powerOfTenExponent(2000n), null);
  assert.equal(powerOfTenExponent(1001n), null);
  assert.equal(powerOfTenExponent(0n), null);
  assert.equal(powerOfTenExponent(-100n), null);
});

test('helpers: digitCount, parseInteger, pow10 guards', () => {
  assert.equal(digitCount(0n), 1);
  assert.equal(digitCount(-12345n), 5);
  assert.equal(digitCount(pow10(100)), 101);
  assert.equal(parseInteger('-42'), -42n);
  assert.throws(() => parseInteger('4.2'));
  assert.throws(() => pow10(-1));
  assert.throws(() => pow10(1e9));
});
