// @ts-check
/** The Big Number Explorer strip: one card per named magnitude. */

import { MAGNITUDES } from '../explorer/magnitudes.js';
import { h, power } from './dom.js';

/**
 * @param {HTMLElement} track
 * @param {(index: number) => void} onSelect
 * @param {readonly import('../explorer/magnitudes.js').Magnitude[]} [list]
 */
export function buildExplorerTrack(track, onSelect, list = MAGNITUDES) {
  track.replaceChildren(
    ...list.map((m, i) => {
      const card = h('button', {
        type: 'button',
        class: 'mag',
        role: 'option',
        'aria-selected': 'false',
        'data-index': String(i),
        'data-id': m.id,
      }, [h('span', { class: 'mag-name' }, [m.name]), h('span', { class: 'mag-exp' }, [power(10, m.exponent)])]);
      card.addEventListener('click', () => onSelect(i));
      return card;
    }),
  );
}

/**
 * @param {{ track: HTMLElement, prev: HTMLButtonElement, next: HTMLButtonElement }} els
 * @param {number} index
 * @param {boolean} smooth
 */
export function renderExplorerTrack(els, index, smooth) {
  const cards = /** @type {HTMLElement[]} */ (Array.from(els.track.children));
  cards.forEach((c, i) => c.setAttribute('aria-selected', String(i === index)));
  els.prev.disabled = index <= 0;
  els.next.disabled = index >= cards.length - 1;
  const card = cards[index];
  if (!card) return;
  // Centre the selected card without scrolling the whole page.
  const left = card.offsetLeft - (els.track.clientWidth - card.offsetWidth) / 2;
  if (typeof els.track.scrollTo === 'function') els.track.scrollTo({ left, behavior: smooth ? 'smooth' : 'auto' });
  else els.track.scrollLeft = left;
}
