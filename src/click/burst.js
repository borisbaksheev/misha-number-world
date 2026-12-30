// @ts-check
/**
 * The counting engine: one press = one click now, then a steady run of clicks
 * until release. Pure logic; the clock and the sound come in from outside.
 *
 * Sound and number can never disagree:
 *  - clicks are placed a moment ahead on the audio clock (exact spacing), and
 *    the number changes when the clock reaches each one;
 *  - on release, clicks that have not sounded are cancelled and never counted;
 *  - times are start + n × interval, so there is no drift;
 *  - after a stall the rhythm restarts from "now", so clicks never pile up.
 */

/**
 * @typedef {{ cancel: () => void }} Handle
 * @typedef {{
 *   wake: () => void,
 *   running: () => boolean,      // is the audio clock moving?
 *   now: () => number,           // audio clock, seconds
 *   play: (when: number | null, click: { direction: 1 | -1, carry: number }) => Handle | null,
 * }} ClickSound
 */

/** A press shorter than this is a single tap and counts exactly once. */
export const TAP_SECONDS = 0.24;
/** How far ahead clicks are handed to the audio clock. */
export const LOOKAHEAD = 0.12;
/** The click that turns a tap into a hold is decided late, so that a page
 *  stutter during a quick tap can never make it count twice. */
const HOLD_LOOKAHEAD = 0.03;
/** A click this close is already on its way to the speaker: count it. */
const COMMITTED = 0.006;
const STALL = 0.03;

/** How many lower places roll over when arriving at `value` (…99 → …00 is 2). @param {number} value @param {1 | -1} direction */
export function carries(value, direction) {
  let v = direction > 0 ? value : value + 1;
  if (v === 0) return 0;
  let n = 0;
  while (v % 10 === 0) {
    n++;
    v /= 10;
  }
  return n;
}

/**
 * @param {{
 *   sound: ClickSound, perfNow: () => number, min: number, max: number,
 *   getValue: () => number,
 *   commit: (value: number, info: { direction: 1 | -1, rate: number }) => void,
 *   onLimit?: (direction: 1 | -1) => void,
 *   onStop?: () => void,
 * }} deps
 */
export function createBurst({ sound, perfNow, min, max, getValue, commit, onLimit, onStop }) {
  let active = false;
  /** @type {1 | -1} */
  let direction = 1;
  let rate = 10;
  let anchor = 0;
  let step = 0;
  let onAudio = false;
  let lastNow = 0;
  let limitShown = false;
  let holding = false; // past the first click after the tap
  /** @type {{ t: number, handle: Handle | null }[]} */
  let queue = [];

  const now = () => (onAudio ? sound.now() : perfNow());
  const inRange = (/** @type {number} */ v) => v >= min && v <= max;

  function countOne() {
    commit(getValue() + direction, { direction, rate });
  }

  function hitLimit() {
    if (limitShown) return;
    limitShown = true;
    onLimit?.(direction);
  }

  /** The audio clock started, or froze: carry the rhythm over to the other clock. */
  function followClock() {
    if (sound.running() === onAudio) return;
    const pending = queue;
    queue = [];
    let wait = Math.max(0, anchor + step / rate - lastNow);
    for (const click of pending) {
      if (click.t <= lastNow) countOne();
      else {
        click.handle?.cancel();
        wait = Math.min(wait, click.t - lastNow);
      }
    }
    onAudio = !onAudio;
    lastNow = now();
    anchor = lastNow + wait;
    step = 0;
  }

  function pump() {
    if (!active) return;
    followClock();
    const t = now();
    lastNow = t;
    while (queue.length && queue[0].t <= t) {
      queue.shift();
      countOne();
      if (!active) return; // a listener stopped the burst
    }
    if (anchor + step / rate < t - STALL) {
      anchor = t;
      step = 0;
    }
    for (;;) {
      const next = anchor + step / rate;
      if (next > t + (holding ? LOOKAHEAD : HOLD_LOOKAHEAD)) break;
      const target = getValue() + direction * (queue.length + 1);
      if (!inRange(target)) {
        if (!queue.length) hitLimit();
        break;
      }
      queue.push({ t: next, handle: onAudio ? sound.play(next, { direction, carry: carries(target, direction) }) : null });
      step++;
      holding = true;
    }
  }

  function release() {
    if (!active) return;
    const t = now();
    const cutoff = onAudio ? t + COMMITTED : t;
    const pending = queue;
    queue = [];
    active = false;
    for (const click of pending) {
      if (click.t <= cutoff) countOne();
      else click.handle?.cancel();
    }
    onStop?.();
  }

  /**
   * Counts once immediately and starts the run. A second press takes over from
   * the first. Returns false at the end of the number range.
   * @param {1 | -1} dir @param {number} clicksPerSecond
   */
  function press(dir, clicksPerSecond) {
    release();
    sound.wake();
    direction = dir;
    rate = clicksPerSecond;
    limitShown = false;
    holding = false;
    active = true;
    onAudio = sound.running();
    const target = getValue() + dir;
    lastNow = now();
    if (!inRange(target)) {
      hitLimit();
      anchor = lastNow;
      step = 0;
      return false;
    }
    if (onAudio) sound.play(null, { direction, carry: carries(target, direction) });
    anchor = lastNow + Math.max(1 / rate, TAP_SECONDS);
    step = 0;
    countOne();
    return true;
  }

  return { press, release, pump, isActive: () => active, direction: () => direction };
}
