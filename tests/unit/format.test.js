// @ts-check
import { test, assert } from '../harness.js';
import { pow10 } from '../../src/math/bigint.js';
import { groupDigits, compactNumber, superscript } from '../../src/format/digits.js';
import { integerToWords, nameNumber, powerName, MAX_NAMED_DIGITS } from '../../src/format/names.js';
import { powerNotation } from '../../src/format/notation.js';
import { placeValueParts } from '../../src/format/placeValue.js';
import { describe, describeValue } from '../../src/format/describe.js';

test('digit grouping', () => {
  assert.equal(groupDigits(0n), '0');
  assert.equal(groupDigits(999n), '999');
  assert.equal(groupDigits(1000n), '1,000');
  assert.equal(groupDigits(262144n), '262,144');
  assert.equal(groupDigits(-1234567n), '−1,234,567');
  assert.equal(groupDigits(pow10(100)), '10' + ',000'.repeat(33));
});

test('words for small numbers', () => {
  assert.equal(integerToWords(0n), 'zero');
  assert.equal(integerToWords(7n), 'seven');
  assert.equal(integerToWords(13n), 'thirteen');
  assert.equal(integerToWords(21n), 'twenty-one');
  assert.equal(integerToWords(100n), 'one hundred');
  assert.equal(integerToWords(101n), 'one hundred one');
  assert.equal(integerToWords(999n), 'nine hundred ninety-nine');
  assert.equal(integerToWords(-5n), 'minus five');
});

test('words with short-scale periods', () => {
  assert.equal(integerToWords(1000n), 'one thousand');
  assert.equal(integerToWords(1001n), 'one thousand, one');
  assert.equal(integerToWords(262144n), 'two hundred sixty-two thousand, one hundred forty-four');
  assert.equal(integerToWords(1000000n), 'one million');
  assert.equal(integerToWords(1000000000n), 'one billion');
  assert.equal(integerToWords(pow10(12) + 5n), 'one trillion, five');
});

test('10^12 is a trillion', () => assert.equal(integerToWords(pow10(12)), 'one trillion'));
test('10^15 is a quadrillion', () => assert.equal(integerToWords(pow10(15)), 'one quadrillion'));
test('10^18 quintillion, 10^21 sextillion', () => {
  assert.equal(integerToWords(pow10(18)), 'one quintillion');
  assert.equal(integerToWords(pow10(21)), 'one sextillion');
  assert.equal(integerToWords(pow10(63)), 'one vigintillion');
});

test('10^100 is a googol', () => {
  assert.equal(nameNumber(pow10(100)), { kind: 'special', text: 'one googol', exponent: 100 });
  assert.equal(powerName(100), 'googol');
  assert.equal(describeValue(pow10(100)).speech, 'one googol');
});

test('no invented names beyond the naming range', () => {
  const largestNamed = pow10(MAX_NAMED_DIGITS) - 1n;
  assert.ok(integerToWords(largestNamed)?.startsWith('nine hundred ninety-nine vigintillion'));
  assert.equal(integerToWords(pow10(MAX_NAMED_DIGITS)), null);
  assert.equal(nameNumber(pow10(66)), { kind: 'power', text: 'ten to the power of sixty-six', exponent: 66 });
  assert.equal(nameNumber(3n * pow10(80)).text, 'three times ten to the power of eighty');
  assert.equal(nameNumber(pow10(100) + 1n), { kind: 'unnamed', text: 'a number with one hundred one digits', digits: 101 });
  assert.equal(powerName(66), null);
  assert.equal(powerName(7), null);
});

test('speech for unnamed numbers says "about" before rounding', () => {
  const speech = describeValue(pow10(100) + pow10(99) * 2n + 7n).speech;
  assert.equal(speech, 'a number with one hundred one digits. About one point two times ten to the power of one hundred');
});

test('power-of-ten notation is exact or marked approximate', () => {
  assert.equal(powerNotation(5n), null);
  assert.equal(powerNotation(1000n), { kind: 'power', negative: false, mantissa: '1', exponent: 3, exact: true, zeros: 3 });
  assert.equal(powerNotation(3000000n), { kind: 'multiple', negative: false, mantissa: '3', exponent: 6, exact: true, zeros: 6 });
  assert.equal(powerNotation(262144n), { kind: 'scientific', negative: false, mantissa: '2.62144', exponent: 5, exact: true, zeros: 0 });
  const rounded = powerNotation(123456789n);
  assert.equal([rounded?.mantissa, rounded?.exponent, rounded?.exact], ['1.23457', 8, false]);
  const carry = powerNotation(9999999n);
  assert.equal([carry?.mantissa, carry?.exponent, carry?.exact], ['1', 7, false], '9,999,999 ≈ 1 × 10⁷, never "exact"');
  assert.equal(powerNotation(-2000n)?.negative, true);
});

test('place-value parts', () => {
  assert.equal(placeValueParts(4503n), [
    { count: 4n, exponent: 3, unit: 'thousands' },
    { count: 5n, exponent: 2, unit: 'hundreds' },
    { count: 3n, exponent: 0, unit: 'ones' },
  ]);
  assert.equal(placeValueParts(11n), [
    { count: 1n, exponent: 1, unit: 'ten' },
    { count: 1n, exponent: 0, unit: 'one' },
  ]);
  assert.equal(placeValueParts(262144n), [
    { count: 262n, exponent: 3, unit: 'thousand' },
    { count: 144n, exponent: 0, unit: null },
  ]);
  assert.equal(placeValueParts(pow10(9) + 7n * pow10(6)), [
    { count: 1n, exponent: 9, unit: 'billion' },
    { count: 7n, exponent: 6, unit: 'million' },
  ]);
  assert.equal(placeValueParts(5n * pow10(66))[0], { count: 5n, exponent: 66, unit: null });
  assert.equal(placeValueParts(0n), []);
});

test('long numbers: compact previews never lie', () => {
  assert.equal(compactNumber(123456789n), '123,456,789');
  assert.equal(compactNumber(pow10(100)), '10¹⁰⁰');
  assert.equal(compactNumber(3n * pow10(40)), '3 × 10⁴⁰');
  assert.equal(compactNumber(-pow10(30)), '−10³⁰');
  assert.equal(compactNumber(pow10(30) + 1n), '1.000… × 10³⁰');
  assert.equal(compactNumber(12345n * pow10(30)), '1.234… × 10³⁴');
  assert.equal(compactNumber(1234n * pow10(30)), '1.234 × 10³³', 'no ellipsis when nothing is dropped');
  assert.equal(superscript(100), '¹⁰⁰');
});

test('long numbers: full form keeps every digit', () => {
  const n = BigInt('9'.repeat(1500));
  const facts = describeValue(n);
  assert.equal(facts.digits, 1500);
  assert.equal(facts.full.replace(/,/g, ''), '9'.repeat(1500));
  assert.equal(facts.name?.kind, 'unnamed');
});

test('describe: remainder and errors', () => {
  const r = describe({ type: 'remainder', value: 3n, remainder: 1n, dividend: 7n, divisor: 2n });
  assert.equal([r.kind, r.full, r.remainder?.full, r.remainder?.decimal, r.remainder?.decimalExact], ['remainder', '3', '1', '3.5', true]);
  assert.equal(r.speech, 'three, remainder one');
  const third = describe({ type: 'remainder', value: 0n, remainder: 1n, dividend: 1n, divisor: 3n });
  assert.equal(third.remainder?.decimal, '0.3333333333…');
  assert.equal(describe({ type: 'error', code: 'divideByZero' }).speech, "You can't divide by zero.");
  assert.ok(describe({ type: 'error', code: 'tooBig', digits: 2345 }).message?.includes('2,345 digits'));
});

test('describe: speech matches the name for named numbers', () => {
  assert.equal(describeValue(pow10(9)).speech, 'one billion');
  assert.equal(describeValue(-7n).speech, 'minus seven');
  assert.equal(describeValue(pow10(70)).speech, 'ten to the power of seventy');
});
