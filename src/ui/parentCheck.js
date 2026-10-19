// @ts-check
/**
 * Hidden way for a parent to open the offline check page from inside the
 * installed app (which has no address bar): press and hold the calculator
 * display for three seconds without moving. Nothing changes in the game.
 */

const HOLD_MS = 3000;
const MOVE_TOLERANCE = 12;

/**
 * @param {HTMLElement} target
 * @param {() => void} onHold
 * @param {number} [holdMs]
 */
export function onLongHold(target, onHold, holdMs = HOLD_MS) {
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  let startX = 0;
  let startY = 0;
  const cancel = () => clearTimeout(timer);

  target.addEventListener('pointerdown', (e) => {
    startX = e.clientX;
    startY = e.clientY;
    cancel();
    timer = setTimeout(onHold, holdMs);
  });
  target.addEventListener('pointermove', (e) => {
    if (Math.abs(e.clientX - startX) > MOVE_TOLERANCE || Math.abs(e.clientY - startY) > MOVE_TOLERANCE) cancel();
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) target.addEventListener(type, cancel);
}
