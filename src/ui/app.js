// @ts-check
/**
 * Wires the static page (index.html) to the store. Rendering is plain DOM
 * updates; every visible change comes from the current store state.
 */

import { sameResult, shownOf } from '../app/store.js';
import { describe } from '../format/describe.js';
import { groupDigits } from '../format/digits.js';
import { MAX_DIGITS } from '../math/bigint.js';
import { MAGNITUDES } from '../explorer/magnitudes.js';
import { BlockCharacter } from '../visual/character.js';
import { pieceIcon } from '../visual/blockSvg.js';
import { blockScene } from '../visual/blockModel.js';
import { powerName } from '../format/names.js';
import { ICONS, byId, h, power, replay } from './dom.js';
import { fitReadout, renderDisplay, updateFades } from './display.js';
import { breakableDigits, displayName, factChips, placeChips } from './info.js';
import { buildExplorerTrack, renderExplorerTrack } from './explorerPanel.js';

/** @typedef {ReturnType<typeof import('../app/store.js').createStore>} Store */
/** @typedef {import('../app/store.js').AppState} AppState */
/** @typedef {import('../audio/speech.js').Speaker} Speaker */
/** @typedef {import('../format/describe.js').NumberFacts} NumberFacts */

const KEYBOARD = /** @type {Record<string, string>} */ ({
  '+': '+', '-': '-', '*': '×', x: '×', X: '×', '/': '÷', ':': '÷',
  '=': '=', Enter: '=', Backspace: 'back', Delete: 'C', Escape: 'C', c: 'C', C: 'C',
});

/**
 * @param {{ store: Store, speaker: Speaker, reducedMotion?: () => boolean }} deps
 */
export function mountApp({ store, speaker, reducedMotion }) {
  const motionQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reduced = reducedMotion ?? (() => Boolean(motionQuery?.matches));

  const els = {
    app: byId('app'),
    exploreToggle: /** @type {HTMLButtonElement} */ (byId('explore-toggle')),
    explorer: byId('explorer'),
    track: byId('explorer-track'),
    prev: /** @type {HTMLButtonElement} */ (byId('explore-prev')),
    next: /** @type {HTMLButtonElement} */ (byId('explore-next')),
    canvas: byId('stage-canvas'),
    legend: byId('legend'),
    trail: byId('trail'),
    transfer: /** @type {HTMLButtonElement} */ (byId('transfer')),
    speakerBtn: /** @type {HTMLButtonElement} */ (byId('speaker')),
    name: byId('name'),
    facts: byId('facts'),
    full: byId('full'),
    fullDigits: byId('full-digits'),
    places: byId('places'),
    expression: byId('expression'),
    readout: byId('readout'),
    readoutText: byId('readout-text'),
    keypad: byId('keypad'),
    details: byId('details'),
    detailsBody: byId('details-body'),
    toast: byId('toast'),
  };

  // Static icons.
  els.speakerBtn.innerHTML = speaker.supported ? ICONS.speaker : ICONS.muted;
  els.speakerBtn.classList.toggle('unsupported', !speaker.supported);
  byId('explore-icon').innerHTML = ICONS.blocks;
  els.prev.innerHTML = ICONS.prev;
  els.next.innerHTML = ICONS.next;
  byId('transfer-icon').innerHTML = ICONS.arrow;
  byId('full-expand').innerHTML = ICONS.expand;
  byId('details-close').innerHTML = ICONS.close;
  byId('key-back').innerHTML = ICONS.back;

  const character = new BlockCharacter(els.canvas, { reducedMotion: reduced });
  buildExplorerTrack(els.track, (index) => store.dispatch({ type: 'explorer/select', index }));

  // ---- Input -------------------------------------------------------------

  els.keypad.addEventListener('click', (e) => {
    const btn = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-key]'));
    if (!btn) return;
    store.dispatch({ type: 'key', key: /** @type {any} */ (btn.dataset.key) });
  });
  // Instant visual press feedback on touch, independent of the click.
  els.keypad.addEventListener('pointerdown', (e) => {
    const btn = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-key]'));
    if (btn) replay(btn, 'tapped');
  });

  els.exploreToggle.addEventListener('click', () => store.dispatch({ type: 'explorer/toggle' }));
  els.prev.addEventListener('click', () => store.dispatch({ type: 'explorer/prev' }));
  els.next.addEventListener('click', () => store.dispatch({ type: 'explorer/next' }));
  els.transfer.addEventListener('click', () => store.dispatch({ type: 'explorer/transfer' }));

  els.speakerBtn.addEventListener('click', () => {
    if (!speaker.supported) {
      showToast("This device can't speak right now. The name is written above.");
      replay(els.name, 'glow');
      return;
    }
    store.dispatch({ type: 'speak' });
  });

  els.full.addEventListener('click', () => openDetails());
  byId('details-close').addEventListener('click', () => closeDetails());
  els.details.addEventListener('click', (e) => {
    if (e.target === els.details) closeDetails();
  });

  els.readout.addEventListener('scroll', () => updateFades(els.readout), { passive: true });

  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!els.details.hidden) {
      if (e.key === 'Escape') closeDetails();
      return;
    }
    const state = store.getState();
    if (state.explorer.open && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      store.dispatch({ type: e.key === 'ArrowLeft' ? 'explorer/prev' : 'explorer/next' });
      e.preventDefault();
      return;
    }
    const key = /^[0-9]$/.test(e.key) ? e.key : KEYBOARD[e.key];
    if (!key) return;
    e.preventDefault();
    const btn = els.keypad.querySelector(`[data-key="${CSS.escape(key)}"]`);
    if (btn) replay(btn, 'tapped');
    store.dispatch({ type: 'key', key: /** @type {any} */ (key) });
  });

  // Prevent pinch-zoom and double-tap zoom from fighting quick taps.
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  addEventListener('resize', () => fitReadout({ readout: els.readout, text: els.readoutText }, store.getState().calc.phase === 'entry'));

  // ---- Rendering ---------------------------------------------------------

  /** @type {AppState | null} */
  let last = null;
  /** @type {NumberFacts | null} */
  let facts = null;

  /** @param {AppState} state */
  function render(state) {
    const prev = last;
    last = state;
    const event = state.event.type;
    const shown = shownOf(state);
    const prevShown = prev ? shownOf(prev) : null;
    const newEvent = !prev || prev.event.seq !== state.event.seq;
    const shownChanged =
      !prevShown ||
      prevShown.source !== shown.source ||
      !sameResult(prevShown.result, shown.result) ||
      (event === 'result' && newEvent);

    if (!prev || prev.calc !== state.calc) renderDisplay({ expression: els.expression, readout: els.readout, text: els.readoutText }, state.calc);
    renderOperatorKeys(state);

    // Explorer chrome.
    const open = state.explorer.open;
    els.app.classList.toggle('exploring', open);
    els.explorer.hidden = !open;
    els.transfer.hidden = !open;
    els.exploreToggle.setAttribute('aria-expanded', String(open));
    const toggleLabel = els.exploreToggle.querySelector('.label');
    if (toggleLabel) toggleLabel.textContent = open ? 'Close' : 'Big Numbers';
    if (open) renderExplorerTrack({ track: els.track, prev: els.prev, next: els.next }, state.explorer.index, Boolean(prev?.explorer.open) && !reduced());

    if (shownChanged) {
      facts = describe(shown.result);
      renderInfo(facts, shown.source);
      const value = facts.kind === 'error' ? 0n : facts.value;
      const big = value >= 10n ** 12n || value <= -(10n ** 12n);
      const base = facts.kind === 'error' ? 'curious' : big ? 'wow' : 'smile';
      const reason = !prev ? 'init' : event === 'result' ? 'result' : event === 'explore' ? 'explore' : 'input';
      character.show(value, { reason, base });
      renderLegend(value, facts);
      if (!els.details.hidden) fillDetails(facts);
    }

    els.speakerBtn.classList.toggle('speaking', state.speaking);
    els.speakerBtn.setAttribute('aria-pressed', String(state.speaking));
    els.speakerBtn.setAttribute('aria-label', state.speaking ? 'Stop speaking' : 'Hear this number');

    if (event === 'limit' && newEvent) {
      replay(els.readout, 'wiggle');
      showToast(`That's ${groupDigits(BigInt(MAX_DIGITS))} digits, the most this calculator can hold!`);
    }
    if (event === 'transfer' && newEvent) replay(els.readout, 'arrive');
  }

  /** @param {AppState} state */
  function renderOperatorKeys(state) {
    const active = state.calc.phase === 'operator' ? state.calc.operator : null;
    els.keypad.querySelectorAll('[data-op]').forEach((k) => k.classList.toggle('active', k.getAttribute('data-key') === active));
  }

  /** @param {NumberFacts} f @param {'calculator' | 'explorer'} source */
  function renderInfo(f, source) {
    const name = displayName(f);
    els.name.textContent = name;
    els.name.classList.toggle('long', name.length > 60);
    els.name.classList.toggle('very-long', name.length > 140);
    els.name.classList.toggle('is-message', f.kind === 'error');
    els.facts.replaceChildren(...factChips(f));
    els.places.replaceChildren(...placeChips(f));
    const showFull = f.kind !== 'error' && (source === 'explorer' || f.digits > 12 || name.length > 140);
    els.full.hidden = !showFull;
    if (showFull) {
      els.fullDigits.textContent = breakableDigits(f.full) + (f.remainder ? ` r ${f.remainder.full}` : '');
    }
    replay(els.name, 'fresh');
  }

  /** @param {bigint} value @param {NumberFacts} f */
  function renderLegend(value, f) {
    if (f.kind === 'error') {
      els.legend.replaceChildren();
      els.trail.replaceChildren();
      return;
    }
    const scene = blockScene(value);
    renderTrail(scene.mode === 'level' ? scene.level : 0, scene.legend[0]?.color);
    /** @type {(Node | string)[]} */
    const items = [];
    const below = scene.sign < 0 ? ' below zero' : '';
    if (scene.mode === 'zero') items.push(h('span', { class: 'legend-text' }, ['zero blocks']));
    if (scene.mode === 'formation') {
      const n = Number(scene.leading);
      items.push(h('span', { class: 'legend-text' }, [`${n} block${n === 1 ? '' : 's'}${below}`]));
    }
    if (scene.mode === 'place') {
      for (const item of scene.legend) {
        const sample = { kind: item.kind, x: 0, y: 0, w: 1, h: 1, d: 1, color: item.color, style: item.kind === 'block' ? 'solid' : 'tint', textured: false };
        if (item.kind === 'rod') sample.h = 10;
        if (item.kind === 'flat') Object.assign(sample, { w: 10, h: 10 });
        if (item.kind === 'cube') Object.assign(sample, { w: 10, h: 10, d: 10 });
        items.push(h('span', { class: 'legend-item' }, [pieceIcon(/** @type {any} */ (sample), 28), `= ${item.label}`]));
      }
    }
    if (scene.mode === 'level') {
      const item = scene.legend[0];
      const sample = { kind: 'block', x: 0, y: 0, w: 1, h: 1, d: 1, color: item.color, style: 'solid', textured: true };
      const label = scene.unitExponent && !/^one /.test(item.label) ? power(10, scene.unitExponent) : item.label;
      items.push(h('span', { class: 'legend-item' }, ['each ', pieceIcon(/** @type {any} */ (sample), 30), ' = ', label]));
      if (scene.rest > 0n) {
        items.push(h('span', { class: 'legend-rest' }, [`+ ${groupDigits(scene.rest)} more`]));
      }
    }
    if (below && scene.mode !== 'formation') items.push(h('span', { class: 'legend-text' }, ['see-through: below zero']));
    if (f.remainder) items.push(h('span', { class: 'legend-rest' }, [`${f.remainder.full} left over`]));
    els.legend.replaceChildren(...items);
  }

  /**
   * "1 › thousand › million › …": each step is a cube made of 1,000 of the
   * previous ones, ending at the level the blocks are drawn in.
   * @param {number} level @param {string | undefined} color
   */
  function renderTrail(level, color) {
    const stage = /** @type {HTMLElement} */ (els.trail.parentElement);
    if (stage.classList.contains('has-trail') !== level >= 1) {
      stage.classList.toggle('has-trail', level >= 1);
      character.fitAll();
    }
    if (level < 1) {
      els.trail.replaceChildren();
      return;
    }
    const steps = Array.from({ length: level + 1 }, (_, k) => k);
    const shown = steps.length > 7 ? [0, 1, 2, -1, level - 2, level - 1, level] : steps;
    /** @type {Node[]} */
    const items = [];
    shown.forEach((k, i) => {
      if (i) items.push(h('span', { class: 'trail-sep' }, ['›']));
      if (k < 0) {
        items.push(h('span', { class: 'trail-gap' }, [`${level - 5} more`]));
        return;
      }
      const current = k === level;
      const label = k === 0 ? '1' : powerName(3 * k) ?? null;
      const cube = { kind: 'block', x: 0, y: 0, w: 1, h: 1, d: 1, color: current && color ? color : '#b9b4cf', style: 'solid', textured: k > 0 };
      items.push(h('span', { class: `trail-step${current ? ' current' : ''}` }, [
        pieceIcon(/** @type {any} */ (cube), Math.min(30, 12 + Math.min(k, 6) * 3)),
        h('span', null, [label ?? power(10, 3 * k)]),
      ]));
    });
    items.push(h('span', { class: 'trail-note' }, ['each step × 1,000']));
    els.trail.replaceChildren(...items);
  }

  // ---- Details sheet (full number) ---------------------------------------

  function openDetails() {
    if (!facts || facts.kind === 'error') return;
    fillDetails(facts);
    els.details.hidden = false;
    replay(els.details, 'open');
    /** @type {HTMLElement | null} */ (els.details.querySelector('.sheet'))?.focus();
  }

  function closeDetails() {
    els.details.hidden = true;
  }

  /** @param {NumberFacts} f */
  function fillDetails(f) {
    if (f.kind === 'error') {
      closeDetails();
      return;
    }
    els.detailsBody.replaceChildren(
      h('p', { class: 'details-label' }, [`${groupDigits(BigInt(f.digits))} digit${f.digits === 1 ? '' : 's'}`]),
      h('p', { class: 'details-digits' }, [breakableDigits(f.full), f.remainder ? ` r ${f.remainder.full}` : '']),
      h('p', { class: 'details-label' }, ['Name']),
      h('p', { class: 'details-name' }, [displayName(f)]),
      ...(f.places.length > 1
        ? [h('p', { class: 'details-label' }, ['Place value']), h('div', { class: 'details-places' }, placeChips({ ...f, places: f.places.slice(0, 40) }))]
        : []),
    );
  }

  // ---- Toast --------------------------------------------------------------

  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let toastTimer;
  /** @param {string} text */
  function showToast(text) {
    els.toast.textContent = text;
    els.toast.hidden = false;
    replay(els.toast, 'show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, 3200);
  }

  store.subscribe(render);
  render(store.getState());

  return { els, character, magnitudes: MAGNITUDES };
}
