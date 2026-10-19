// @ts-check
/**
 * Pure calculator state machine, modelled on a simple pocket / iPad calculator:
 * operations run left to right, an operator pressed twice replaces the first,
 * and pressing "=" again repeats the last operation (2 × = = = → 4, 8, 16).
 *
 * `press(state, key)` never mutates `state`; it returns the next state plus an
 * event name the UI can use to choose an animation.
 */

import { compute, appendDigits, dropLastDigit } from './bigint.js';

/** @typedef {import('./bigint.js').Operator} Operator */
/** @typedef {import('./bigint.js').Result} Result */

/**
 * @typedef {'0'|'1'|'2'|'3'|'4'|'5'|'6'|'7'|'8'|'9'|'000'|Operator|'='|'C'|'back'} Key
 *
 * @typedef {'input' | 'operator' | 'result' | 'clear' | 'limit' | 'none'} CalcEvent
 *
 * @typedef {{
 *   phase: 'entry' | 'operator' | 'result',
 *   shown: Result,
 *   accumulator: bigint | null,
 *   operator: Operator | null,
 *   repeat: { operator: Operator, operand: bigint } | null,
 *   history: { left: bigint, operator: Operator, right: bigint } | null,
 * }} CalcState
 */

export const OPERATORS = /** @type {const} */ (['+', '-', '×', '÷']);

/** @returns {CalcState} */
export function createCalculator() {
  return {
    phase: 'entry',
    shown: { type: 'value', value: 0n },
    accumulator: null,
    operator: null,
    repeat: null,
    history: null,
  };
}

/**
 * The integer a result contributes to further arithmetic.
 * A remainder result continues with its whole-number quotient (the expression
 * line then shows that quotient, so nothing changes silently).
 * @param {Result} r
 */
export function resultValue(r) {
  return r.type === 'error' ? 0n : r.value;
}

/** @param {Key} key */
export function isDigitKey(key) {
  return key === '000' || (key.length === 1 && key >= '0' && key <= '9');
}

/**
 * @param {CalcState} s
 * @param {Key} key
 * @returns {{ state: CalcState, event: CalcEvent }}
 */
export function press(s, key) {
  if (isDigitKey(key)) return typeDigits(s, key);
  if (key === 'C') return { state: createCalculator(), event: 'clear' };
  if (key === 'back') return backspace(s);
  if (key === '=') return equals(s);
  if (OPERATORS.includes(/** @type {Operator} */ (key))) return operator(s, /** @type {Operator} */ (key));
  throw new RangeError(`Unknown key: ${key}`);
}

/**
 * Puts an exact value into the calculator as if it had been typed.
 * If an operator is waiting, the value becomes its second operand.
 * @param {CalcState} s
 * @param {bigint} value
 * @returns {{ state: CalcState, event: CalcEvent }}
 */
export function setValue(s, value) {
  const keepOperation = s.operator !== null && s.phase !== 'result';
  const base = keepOperation ? s : createCalculator();
  return {
    state: { ...base, phase: 'entry', shown: { type: 'value', value }, history: null },
    event: 'input',
  };
}

/** @param {CalcState} s @param {string} digits */
function typeDigits(s, digits) {
  if (s.phase === 'result') {
    return { state: { ...createCalculator(), shown: valueOf(appendDigits(0n, digits)) }, event: 'input' };
  }
  if (s.phase === 'operator') {
    return { state: { ...s, phase: 'entry', shown: valueOf(appendDigits(0n, digits)) }, event: 'input' };
  }
  const current = resultValue(s.shown);
  const next = appendDigits(current, digits);
  if (next === null) return { state: s, event: 'limit' };
  if (next === current) return { state: s, event: 'none' };
  return { state: { ...s, shown: valueOf(next) }, event: 'input' };
}

/** @param {bigint | null} v @returns {Result} */
function valueOf(v) {
  return { type: 'value', value: v ?? 0n };
}

/** @param {CalcState} s @param {Operator} op */
function operator(s, op) {
  if (s.phase === 'operator') {
    return { state: { ...s, operator: op }, event: 'operator' };
  }
  if (s.phase === 'entry' && s.operator !== null && s.accumulator !== null) {
    // Chained operation: finish the pending step first (2 + 3 × → shows 5).
    const left = s.accumulator;
    const right = resultValue(s.shown);
    const r = compute(left, s.operator, right);
    if (r.type === 'error') {
      return {
        state: {
          ...createCalculator(),
          phase: 'result',
          shown: r,
          history: { left, operator: s.operator, right },
        },
        event: 'result',
      };
    }
    return {
      state: { ...s, phase: 'operator', shown: r, accumulator: r.value, operator: op, repeat: null, history: null },
      event: 'result',
    };
  }
  const acc = resultValue(s.shown);
  return {
    state: {
      ...s,
      phase: 'operator',
      shown: { type: 'value', value: acc },
      accumulator: acc,
      operator: op,
      repeat: null,
      history: null,
    },
    event: 'operator',
  };
}

/** @param {CalcState} s */
function equals(s) {
  if (s.operator !== null && s.accumulator !== null) {
    const left = s.accumulator;
    // "5 × =" uses 5 as both operands, like the iPad calculator.
    const right = s.phase === 'entry' ? resultValue(s.shown) : left;
    const r = compute(left, s.operator, right);
    return {
      state: {
        phase: 'result',
        shown: r,
        accumulator: null,
        operator: null,
        repeat: r.type === 'error' ? null : { operator: s.operator, operand: right },
        history: { left, operator: s.operator, right },
      },
      event: 'result',
    };
  }
  if (s.phase === 'result' && s.repeat && s.shown.type !== 'error') {
    const left = s.shown.value;
    const { operator: op, operand } = s.repeat;
    const r = compute(left, op, operand);
    return {
      state: {
        ...s,
        shown: r,
        repeat: r.type === 'error' ? null : s.repeat,
        history: { left, operator: op, right: operand },
      },
      event: 'result',
    };
  }
  if (s.phase === 'entry') {
    return { state: { ...s, phase: 'result', history: null, repeat: null }, event: 'none' };
  }
  return { state: s, event: 'none' };
}

/** @param {CalcState} s */
function backspace(s) {
  if (s.phase === 'entry') {
    const current = resultValue(s.shown);
    if (current === 0n) return { state: s, event: 'none' };
    return { state: { ...s, shown: valueOf(dropLastDigit(current)) }, event: 'input' };
  }
  if (s.phase === 'operator') {
    // Undo the operator and go back to editing the number before it.
    return {
      state: { ...s, phase: 'entry', shown: valueOf(s.accumulator), accumulator: null, operator: null },
      event: 'input',
    };
  }
  // Result: a plain value becomes editable; "3 r 1" drops its remainder; an error clears.
  const r = s.shown;
  const next =
    r.type === 'value' ? dropLastDigit(r.value) : r.type === 'remainder' ? r.value : 0n;
  return {
    state: { ...createCalculator(), shown: valueOf(next) },
    event: 'input',
  };
}

/**
 * Text for the small expression line above the main display.
 * Returns structured parts so the UI decides how to format numbers.
 * @param {CalcState} s
 * @returns {{ left: bigint, operator: Operator, right: bigint | null, complete: boolean } | null}
 */
export function expressionOf(s) {
  if (s.operator !== null && s.accumulator !== null) {
    return { left: s.accumulator, operator: s.operator, right: null, complete: false };
  }
  if (s.phase === 'result' && s.history) {
    return { ...s.history, complete: true };
  }
  return null;
}
