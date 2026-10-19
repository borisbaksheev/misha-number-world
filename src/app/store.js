// @ts-check
/**
 * Application state: calculator + explorer + whether speech is playing.
 * No DOM here. Speech is a side effect of exactly one action, 'speak', which
 * the UI dispatches only from the speaker button.
 */

import { createCalculator, press, setValue } from '../math/calculator.js';
import { createExplorer, clampIndex, nearestIndex, selectedValue } from '../explorer/explorer.js';
import { MAGNITUDES } from '../explorer/magnitudes.js';
import { describe } from '../format/describe.js';

/** @typedef {import('../math/calculator.js').CalcState} CalcState */
/** @typedef {import('../math/calculator.js').Key} Key */
/** @typedef {import('../math/bigint.js').Result} Result */
/** @typedef {import('../audio/speech.js').Speaker} Speaker */

/**
 * @typedef {'init' | 'input' | 'operator' | 'result' | 'clear' | 'limit' | 'none' | 'explore' | 'transfer'} AppEvent
 *
 * @typedef {{
 *   calc: CalcState,
 *   explorer: import('../explorer/explorer.js').ExplorerState,
 *   speaking: boolean,
 *   event: { type: AppEvent, seq: number },
 * }} AppState
 *
 * @typedef {{ type: 'key', key: Key }
 *   | { type: 'explorer/open' } | { type: 'explorer/close' } | { type: 'explorer/toggle' }
 *   | { type: 'explorer/select', index: number }
 *   | { type: 'explorer/next' } | { type: 'explorer/prev' }
 *   | { type: 'explorer/transfer' }
 *   | { type: 'speak' } | { type: 'speak/ended' }} Action
 */

/**
 * What the stage and info panel show right now.
 * @param {AppState} s
 * @returns {{ source: 'calculator' | 'explorer', result: Result }}
 */
export function shownOf(s) {
  if (s.explorer.open) return { source: 'explorer', result: { type: 'value', value: selectedValue(s.explorer) } };
  return { source: 'calculator', result: s.calc.shown };
}

/** @param {{ speaker: Speaker, magnitudes?: typeof MAGNITUDES }} deps */
export function createStore({ speaker, magnitudes = MAGNITUDES }) {
  /** @type {AppState} */
  let state = {
    calc: createCalculator(),
    explorer: createExplorer(magnitudes),
    speaking: false,
    event: { type: 'init', seq: 0 },
  };
  /** @type {Set<(s: AppState) => void>} */
  const listeners = new Set();

  /** @param {AppState} next @param {AppEvent} type */
  function commit(next, type) {
    const before = shownOf(state).result;
    next = { ...next, event: { type, seq: state.event.seq + 1 } };
    // Speech always describes what is on screen; if that changes, stop talking.
    if (next.speaking && !sameResult(before, shownOf(next).result)) {
      speaker.stop();
      next = { ...next, speaking: false };
    }
    state = next;
    listeners.forEach((fn) => fn(state));
  }

  /** @param {Action} action */
  function dispatch(action) {
    const s = state;
    switch (action.type) {
      case 'key': {
        const { state: calc, event } = press(s.calc, action.key);
        commit({ ...s, calc, explorer: { ...s.explorer, open: false } }, event);
        return;
      }
      case 'explorer/open':
      case 'explorer/toggle': {
        if (s.explorer.open && action.type === 'explorer/toggle') {
          commit({ ...s, explorer: { ...s.explorer, open: false } }, 'explore');
          return;
        }
        if (s.explorer.open) return;
        const current = s.calc.shown.type === 'error' ? 0n : s.calc.shown.value;
        commit({ ...s, explorer: { open: true, index: nearestIndex(current, magnitudes) } }, 'explore');
        return;
      }
      case 'explorer/close':
        if (s.explorer.open) commit({ ...s, explorer: { ...s.explorer, open: false } }, 'explore');
        return;
      case 'explorer/select':
      case 'explorer/next':
      case 'explorer/prev': {
        const target =
          action.type === 'explorer/select' ? action.index
          : action.type === 'explorer/next' ? s.explorer.index + 1
          : s.explorer.index - 1;
        const index = clampIndex(target, magnitudes);
        if (index === s.explorer.index && s.explorer.open) return;
        commit({ ...s, explorer: { open: true, index } }, 'explore');
        return;
      }
      case 'explorer/transfer': {
        const { state: calc } = setValue(s.calc, selectedValue(s.explorer, magnitudes));
        commit({ ...s, calc, explorer: { ...s.explorer, open: false } }, 'transfer');
        return;
      }
      case 'speak': {
        if (s.speaking) {
          speaker.stop();
          commit({ ...s, speaking: false }, 'none');
          return;
        }
        const text = describe(shownOf(s).result).speech;
        let committed = false;
        let endedEarly = false;
        const started = speaker.speak(text, () => {
          if (committed) dispatch({ type: 'speak/ended' });
          else endedEarly = true;
        });
        committed = true;
        commit({ ...s, speaking: started && !endedEarly }, 'none');
        return;
      }
      case 'speak/ended':
        if (s.speaking) commit({ ...s, speaking: false }, 'none');
        return;
      default:
        throw new RangeError(`Unknown action: ${/** @type {any} */ (action).type}`);
    }
  }

  return {
    getState: () => state,
    dispatch,
    /** @param {(s: AppState) => void} fn */
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

/** @param {Result} a @param {Result} b */
export function sameResult(a, b) {
  if (a.type !== b.type) return false;
  if (a.type === 'error' || b.type === 'error') return a.type === b.type && /** @type {any} */ (a).code === /** @type {any} */ (b).code;
  if (a.value !== b.value) return false;
  if (a.type === 'remainder' && b.type === 'remainder') return a.remainder === b.remainder;
  return true;
}
