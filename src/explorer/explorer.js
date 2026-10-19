// @ts-check
/** Pure navigation state for the Big Number Explorer. */

import { digitCount, pow10 } from '../math/bigint.js';
import { MAGNITUDES } from './magnitudes.js';

/** @typedef {import('./magnitudes.js').Magnitude} Magnitude */
/** @typedef {{ open: boolean, index: number }} ExplorerState */

const DEFAULT_ID = 'thousand';

/** @param {readonly Magnitude[]} [list] @returns {ExplorerState} */
export function createExplorer(list = MAGNITUDES) {
  return { open: false, index: Math.max(0, list.findIndex((m) => m.id === DEFAULT_ID)) };
}

/** @param {number} index @param {readonly Magnitude[]} [list] */
export function clampIndex(index, list = MAGNITUDES) {
  return Math.min(Math.max(0, Math.trunc(index)), list.length - 1);
}

/**
 * The largest magnitude not bigger than |value|, so opening the explorer
 * starts near the number already on the calculator.
 * @param {bigint} value
 * @param {readonly Magnitude[]} [list]
 */
export function nearestIndex(value, list = MAGNITUDES) {
  if (value === 0n || value === 1n || value === -1n) return createExplorer(list).index;
  const exponent = digitCount(value) - 1;
  let best = createExplorer(list).index;
  for (let i = 0; i < list.length; i++) if (list[i].exponent <= exponent) best = i;
  return best;
}

/** @param {ExplorerState} s @param {readonly Magnitude[]} [list] */
export function selected(s, list = MAGNITUDES) {
  return list[clampIndex(s.index, list)];
}

/** @param {ExplorerState} s @param {readonly Magnitude[]} [list] */
export function selectedValue(s, list = MAGNITUDES) {
  return pow10(selected(s, list).exponent);
}
