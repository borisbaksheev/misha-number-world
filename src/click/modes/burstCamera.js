// @ts-check
/**
 * Burst Camera: a dark viewfinder with a big yellow number. Each click drops
 * one small photo card with its number onto the pile. Every element here is
 * created once and reused, so a long burst costs the same as a single click.
 */

import { h } from '../../ui/dom.js';

const CARDS = 14;
const HISTORY = 5;

/** @param {{ calm: () => boolean }} options */
export function createBurstCamera({ calm }) {
  const digits = h('div', { class: 'cw-digits', role: 'status', 'aria-live': 'off' });
  const history = h('div', { class: 'cw-history', 'aria-hidden': 'true' });
  const pile = h('div', { class: 'cw-pile', 'aria-hidden': 'true' });
  const finder = h('div', { class: 'cw-finder' }, [
    ...['tl', 'tr', 'bl', 'br'].map((c) => h('i', { class: `cw-corner ${c}` })),
    history,
    digits,
    pile,
  ]);
  const el = h('div', { class: 'cw-mode cw-burst' }, [finder]);

  // Six digit places plus one comma, filled from the right.
  const cells = Array.from({ length: 7 }, (_, i) => {
    const node = h('span', { class: i === 3 ? 'cw-comma' : 'cw-digit' });
    digits.append(node);
    /** @type {Animation | null} */
    const roll = i !== 3 && typeof node.animate === 'function'
      ? node.animate([{ transform: 'translateY(16%)', opacity: 0.55 }, { transform: 'none', opacity: 1 }], { duration: 110, easing: 'cubic-bezier(.2,.8,.3,1)' })
      : null;
    roll?.cancel();
    return { node, roll, shown: '' };
  });
  const past = Array.from({ length: HISTORY }, () => {
    const node = h('span');
    history.append(node);
    return node;
  });
  /** @type {number[]} */
  let recent = [];

  const cards = Array.from({ length: CARDS }, (_, i) => {
    const text = h('b');
    const node = h('div', { class: 'cw-card' }, [h('i', { class: 'cw-photo' }), text]);
    // A fixed, natural-looking scatter: the same place for each card.
    const angle = ((i * 47) % 23) - 11;
    const x = ((i * 61) % 101) / 100;
    const y = ((i * 37) % 11) - 5;
    node.style.setProperty('--x', String(x));
    const rest = `translate(-50%, ${y}px) rotate(${angle}deg)`;
    node.style.transform = rest;
    pile.append(node);
    /** @type {Animation | null} */
    const fly = typeof node.animate === 'function'
      ? node.animate(
        [
          { transform: `translate(-50%, -130%) rotate(${angle * 0.2}deg) scale(1.35)`, opacity: 0 },
          { opacity: 1, offset: 0.35 },
          { transform: rest, opacity: 1 },
        ],
        { duration: 240, easing: 'cubic-bezier(.2,.75,.3,1)' },
      )
      : null;
    fly?.cancel();
    return { node, text, fly };
  });
  let nextCard = 0;
  let depth = 1;

  /** @param {number} value @param {boolean} still */
  function showDigits(value, still) {
    const text = String(value).padStart(6, ' ');
    for (let i = 0; i < 7; i++) {
      const cell = cells[i];
      const char = i === 3 ? (value > 999 ? ',' : '') : text[i > 3 ? i - 1 : i].trim();
      if (char === cell.shown) continue;
      cell.shown = char;
      cell.node.textContent = char;
      cell.node.classList.toggle('on', char !== '');
      if (!still && cell.roll && char) {
        cell.roll.currentTime = 0;
        cell.roll.play();
      }
    }
    digits.dataset.length = String(String(value).length);
    digits.setAttribute('aria-label', String(value));
  }

  function showHistory() {
    history.classList.toggle('long', (recent[recent.length - 1] ?? 0) > 9999);
    past.forEach((node, i) => {
      const n = recent[recent.length - HISTORY + i];
      node.textContent = n === undefined ? '' : n.toLocaleString('en-US');
    });
  }

  function clearCards() {
    for (const c of cards) {
      c.fly?.cancel();
      c.node.classList.remove('on');
    }
    recent = [];
    showHistory();
  }

  let shown = 0;
  return {
    el,
    /** @param {number} value @param {{ jump?: boolean, rate?: number }} how */
    setValue(value, { jump = false, rate = 10 } = {}) {
      const still = jump || calm();
      if (jump) clearCards();
      else {
        recent.push(shown);
        if (recent.length > HISTORY) recent.shift();
        showHistory();
        const card = cards[nextCard++ % CARDS];
        card.text.textContent = value.toLocaleString('en-US');
        card.node.style.setProperty('--hue', String((value % 10) * 36));
        card.node.classList.toggle('long', value > 9999);
        card.node.style.zIndex = String(depth++);
        card.node.classList.add('on');
        if (!still && card.fly) {
          card.fly.currentTime = 0;
          card.fly.play();
        }
      }
      shown = value;
      // At high speed the roll is shorter than a click, so digits stay sharp.
      for (const c of cells) if (c.roll) c.roll.playbackRate = Math.max(1, rate / 7);
      showDigits(value, still);
    },
    draw() {},
    resize() {},
    press() {},
    show() {},
  };
}
