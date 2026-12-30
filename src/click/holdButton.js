// @ts-check
/**
 * Press-and-hold input that cannot get stuck: every way a touch can end
 * (lift, cancel, lost capture) ends the hold exactly once.
 */

/**
 * @param {HTMLElement} el
 * @param {{ down: () => void, up: () => void, click?: () => void }} on
 *   click: activation without a pointer (VoiceOver, switch control)
 */
export function holdButton(el, { down, up, click }) {
  /** @type {number | null} */
  let pointer = null;

  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (pointer !== null) return;
    pointer = e.pointerId;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic events have no pointer to capture */
    }
    down();
  });
  const end = (/** @type {PointerEvent} */ e) => {
    if (e.pointerId !== pointer) return;
    pointer = null;
    up();
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('lostpointercapture', end);
  // iOS: no magnifier, callout, double-tap zoom or scrolling from this button.
  el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  el.addEventListener('click', (e) => {
    if (e.detail === 0) click?.();
  });

  return {
    /** Forget the current touch (used when the app stops everything itself). */
    reset() { pointer = null; },
  };
}
