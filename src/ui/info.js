// @ts-check
/** Number information card: name, notation, digits, place value, full form. */

import { groupDigits, superscript } from '../format/digits.js';
import { h, power } from './dom.js';

/** @typedef {import('../format/describe.js').NumberFacts} NumberFacts */
/** @typedef {import('../format/placeValue.js').PlacePart} PlacePart */

const MAX_PLACE_CHIPS = 6;

/** The English name to display (not necessarily what is spoken). @param {NumberFacts} f */
export function displayName(f) {
  if (f.kind === 'error') return f.message ?? '';
  if (!f.name) return '';
  const base = f.name.kind === 'unnamed' ? `${f.name.text} (too long to name in words)` : f.name.text;
  if (f.kind === 'remainder' && f.remainder) return `${base} remainder ${f.remainder.words}`;
  return base;
}

/** @param {NumberFacts} f */
export function factChips(f) {
  /** @type {HTMLElement[]} */
  const chips = [];
  if (f.kind === 'error') return chips;
  const p = f.power;
  if (p) {
    const minus = p.negative ? '−' : '';
    if (p.kind === 'power') {
      chips.push(h('span', { class: 'chip chip-power' }, ['= ', minus, power(10, p.exponent)]));
      chips.push(h('span', { class: 'chip' }, [`1 followed by ${p.zeros} zero${p.zeros === 1 ? '' : 's'}`]));
    } else if (p.kind === 'multiple' || f.digits >= 5) {
      chips.push(h('span', { class: 'chip chip-power', title: p.exact ? 'exactly' : 'about' }, [
        p.exact ? '= ' : '≈ ', minus, p.mantissa, ' × ', power(10, p.exponent),
      ]));
    }
  }
  if (f.digits > 1) chips.push(h('span', { class: 'chip' }, [`${groupDigits(BigInt(f.digits))} digits`]));
  if (f.remainder) {
    chips.push(h('span', { class: 'chip chip-power' }, [f.remainder.decimalExact ? '= ' : '≈ ', f.remainder.decimal]));
  }
  return chips;
}

/** @param {PlacePart} part */
export function placeLabel(part) {
  const count = groupDigits(part.count);
  if (part.exponent === 0 && part.unit === null) return count;
  if (part.unit) return `${count} ${part.unit}`;
  return `${count} × 10${superscript(part.exponent)}`;
}

/** @param {NumberFacts} f */
export function placeChips(f) {
  if (f.kind === 'error' || f.places.length < 2) return [];
  const parts = f.places;
  const shown = parts.length > MAX_PLACE_CHIPS ? parts.slice(0, MAX_PLACE_CHIPS - 1) : parts;
  /** @type {(HTMLElement | string)[]} */
  const out = [];
  shown.forEach((part, i) => {
    if (i) out.push(h('span', { class: 'plus', 'aria-hidden': 'true' }, ['+']));
    out.push(h('span', { class: 'chip chip-place' }, [placeLabel(part)]));
  });
  if (shown.length < parts.length) {
    out.push(h('span', { class: 'plus', 'aria-hidden': 'true' }, ['+']));
    out.push(h('span', { class: 'chip chip-more' }, [`${parts.length - shown.length} more groups`]));
  }
  return out;
}

/**
 * Full digits with line breaks allowed only between groups of three.
 * @param {string} grouped e.g. "1,000,000"
 */
export function breakableDigits(grouped) {
  return grouped.replace(/,/g, ',​');
}
