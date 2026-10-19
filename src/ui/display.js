// @ts-check
/** The calculator's own display: expression line and main readout. */

import { expressionOf } from '../math/calculator.js';
import { compactNumber, groupDigits } from '../format/digits.js';
import { h } from './dom.js';

/** @typedef {import('../math/calculator.js').CalcState} CalcState */

const MAX_FONT = 88;
const MIN_FONT = 34;

/** @param {CalcState} calc */
export function expressionText(calc) {
  const e = expressionOf(calc);
  if (!e) return '';
  const op = e.operator === '-' ? '−' : e.operator;
  const left = compactNumber(e.left);
  if (!e.complete) return `${left} ${op}`;
  return `${left} ${op} ${compactNumber(/** @type {bigint} */ (e.right))} =`;
}

/**
 * @param {{ expression: HTMLElement, readout: HTMLElement, text: HTMLElement }} els
 * @param {CalcState} calc
 */
export function renderDisplay(els, calc) {
  els.expression.textContent = expressionText(calc) || ' ';
  const r = calc.shown;
  els.readout.classList.toggle('is-error', r.type === 'error');
  if (r.type === 'error') {
    els.text.replaceChildren(r.code === 'divideByZero' ? "Can't divide by 0" : 'Too big!');
  } else if (r.type === 'remainder') {
    els.text.replaceChildren(groupDigits(r.value), h('span', { class: 'rem' }, [' r ', groupDigits(r.remainder)]));
  } else {
    els.text.replaceChildren(groupDigits(r.value));
  }
  els.readout.setAttribute('aria-label', els.text.textContent || '');
  fitReadout(els, calc.phase === 'entry');
}

/**
 * Shrinks the font to fit; past the minimum size the readout scrolls
 * sideways (to the newest digit while typing, to the start for results).
 * @param {{ readout: HTMLElement, text: HTMLElement }} els
 * @param {boolean} typing
 */
export function fitReadout(els, typing) {
  const { readout, text } = els;
  text.style.fontSize = `${MAX_FONT}px`;
  const avail = readout.clientWidth;
  if (!avail) return;
  const needed = text.scrollWidth;
  let size = MAX_FONT;
  if (needed > avail) size = Math.max(MIN_FONT, Math.floor((MAX_FONT * avail) / needed) - 1);
  text.style.fontSize = `${size}px`;
  const overflowing = text.scrollWidth > avail + 1;
  readout.classList.toggle('scrolls', overflowing);
  readout.scrollLeft = overflowing && typing ? readout.scrollWidth : 0;
  updateFades(readout);
}

/** @param {HTMLElement} readout */
export function updateFades(readout) {
  const max = readout.scrollWidth - readout.clientWidth;
  readout.classList.toggle('fade-left', readout.scrollLeft > 2);
  readout.classList.toggle('fade-right', readout.scrollLeft < max - 2);
}
