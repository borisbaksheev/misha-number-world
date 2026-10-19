// @ts-check
import { test, assert } from '../harness.js';
import { createCalculator, press, setValue, expressionOf } from '../../src/math/calculator.js';
import { MAX_DIGITS, pow10 } from '../../src/math/bigint.js';

/** @typedef {import('../../src/math/calculator.js').Key} Key */
/** @typedef {import('../../src/math/calculator.js').CalcState} CalcState */

/**
 * Presses keys given as a string: digits, + - × ÷ =, C, < for backspace, Z for 000.
 * @param {string} keys
 * @param {CalcState} [start]
 */
function run(keys, start = createCalculator()) {
  let s = start;
  for (const ch of keys.replace(/\s+/g, '')) {
    const key = /** @type {Key} */ (ch === '<' ? 'back' : ch === 'Z' ? '000' : ch);
    s = press(s, key).state;
  }
  return s;
}

/** @param {CalcState} s */
const shown = (s) => (s.shown.type === 'error' ? s.shown.code : s.shown.value);

test('typing builds the number', () => assert.equal(shown(run('1234')), 1234n));
test('leading zeros are ignored', () => assert.equal(shown(run('0007')), 7n));
test('3 + 4 = 7', () => assert.equal(shown(run('3+4=')), 7n));
test('8 - 3 = 5', () => assert.equal(shown(run('8-3=')), 5n));
test('65536 × 4 = 262144', () => assert.equal(shown(run('65536×4=')), 262144n));
test('999999 + 1 = 1000000', () => assert.equal(shown(run('999999+1=')), 1000000n));
test('1000000 × 1000 = 1000000000', () => assert.equal(shown(run('1000000×1000=')), 1000000000n));
test('000 key: 1 000 000 × 1 000', () => assert.equal(shown(run('1ZZ×1Z=')), 1000000000n));

test('negative results', () => {
  assert.equal(shown(run('3-10=')), -7n);
  assert.equal(shown(run('3-10=×3=')), -21n);
});

test('operations run left to right like a pocket calculator', () => {
  const s = run('2+3×');
  assert.equal(shown(s), 5n, 'pressing × shows the running total');
  assert.equal(shown(run('4=', s)), 20n);
});

test('pressing another operator replaces the pending one', () => {
  assert.equal(shown(run('6+×2=')), 12n);
});

test('repeated equals repeats the last operation', () => {
  const s = run('2×=');
  assert.equal(shown(s), 4n, '2 × = squares');
  assert.equal(shown(run('=', s)), 8n);
  assert.equal(shown(run('==', s)), 16n);
  assert.equal(shown(run('1000×===')), pow10(12), '1000 × = = = is a trillion');
  assert.equal(shown(run('10+5===')), 25n);
});

test('a digit after a result starts a new calculation', () => {
  const s = run('3+4=5');
  assert.equal(shown(s), 5n);
  assert.equal(s.operator, null);
  assert.equal(shown(run('=', s)), 5n, 'no stale repeat after starting over');
});

test('an operator after a result continues from it', () => assert.equal(shown(run('3+4=×10=')), 70n));

test('clear resets everything', () => {
  const s = run('12+34=C');
  assert.equal(s, createCalculator());
  assert.equal(press(run('5×'), 'C').event, 'clear');
});

test('backspace removes the last digit', () => {
  assert.equal(shown(run('1234<')), 123n);
  assert.equal(shown(run('7<')), 0n);
  assert.equal(shown(run('7<<<')), 0n);
  assert.equal(press(run('0'), 'back').event, 'none');
});

test('backspace after an operator cancels the operator', () => {
  const s = run('12+<');
  assert.equal([s.phase, s.operator, shown(s)], ['entry', null, 12n]);
  assert.equal(shown(run('3=', s)), 123n, 'keeps editing the first number');
});

test('backspace on a result makes it editable', () => {
  assert.equal(shown(run('500+500=<')), 100n);
  assert.equal(shown(run('3-10=<')), 0n, '-7 → 0');
  assert.equal(shown(run('3-30=<')), -2n, '-27 → -2');
});

test('division edge cases', () => {
  assert.equal(shown(run('1000000÷1000=')), 1000n);
  const r = run('7÷2=');
  assert.equal(r.shown, { type: 'remainder', value: 3n, remainder: 1n, dividend: 7n, divisor: 2n });
  assert.equal(shown(run('+1=', r)), 4n, 'a remainder result continues with its quotient');
  assert.equal(shown(run('<', r)), 3n, 'backspace drops the remainder');
  assert.equal(shown(run('5÷0=')), 'divideByZero');
  assert.equal(shown(run('5÷0=7')), 7n, 'typing after an error starts fresh');
  assert.equal(shown(run('5÷0=+2=')), 2n, 'an operator after an error starts from 0');
  assert.equal(shown(run('5÷0=<')), 0n);
  assert.equal(shown(run('5÷0==')), 'divideByZero', 'equals again stays calm');
  assert.equal(shown(run('8÷0+')), 'divideByZero', 'chained division by zero is caught too');
});

test('typing stops at MAX_DIGITS without changing the number', () => {
  let s = setValue(createCalculator(), pow10(MAX_DIGITS - 1)).state;
  const before = s.shown;
  const out = press(s, '5');
  assert.equal(out.event, 'limit');
  assert.equal(out.state.shown, before);
});

test('huge results are refused, not approximated', () => {
  const s = setValue(createCalculator(), pow10(MAX_DIGITS - 1)).state;
  const r = run('×=', s);
  assert.equal(r.shown, { type: 'error', code: 'tooBig', digits: 2 * MAX_DIGITS - 1 });
});

test('setValue starts fresh, or fills the second operand', () => {
  const fresh = setValue(run('3+4='), pow10(6)).state;
  assert.equal([shown(fresh), fresh.operator], [pow10(6), null]);
  const operand = setValue(run('5×'), pow10(6)).state;
  assert.equal(shown(run('=', operand)), 5n * pow10(6));
  const typing = setValue(run('5×2'), pow10(3)).state;
  assert.equal(shown(run('=', typing)), 5000n, 'replaces the half-typed operand');
});

test('expression line parts', () => {
  assert.equal(expressionOf(run('12')), null);
  assert.equal(expressionOf(run('12+')), { left: 12n, operator: '+', right: null, complete: false });
  assert.equal(expressionOf(run('12+3')), { left: 12n, operator: '+', right: null, complete: false });
  assert.equal(expressionOf(run('12+3=')), { left: 12n, operator: '+', right: 3n, complete: true });
});

test('events tell the UI what happened', () => {
  const s = createCalculator();
  assert.equal(press(s, '4').event, 'input');
  assert.equal(press(run('4'), '+').event, 'operator');
  assert.equal(press(run('4+4'), '=').event, 'result');
  assert.equal(press(run('4+4'), '×').event, 'result', 'chaining shows a result');
});
