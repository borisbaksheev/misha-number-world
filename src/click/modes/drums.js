// @ts-check
/**
 * Motion of the odometer's six drums (pure). Each drum is a wheel on a spring:
 * its target is the whole number of turns, so a carry moves every affected
 * drum by one digit at the same moment, exactly like the real gears.
 */

export const DRUMS = 6;
const OMEGA = 34;
const ZETA = 0.58;

export function createDrums() {
  const pos = new Float64Array(DRUMS);
  const vel = new Float64Array(DRUMS);
  const target = new Float64Array(DRUMS);

  return {
    pos,
    target,
    /** @param {number} value @param {boolean} snap */
    set(value, snap) {
      for (let i = 0; i < DRUMS; i++) {
        const next = Math.floor(value / 10 ** i);
        if (snap) {
          pos[i] = next;
          vel[i] = 0;
        } else if (Math.abs(next - pos[i]) > 10) {
          // A long way (reset): turn at most once around, in the right direction.
          const away = (((pos[i] - next) % 10) + 10) % 10;
          pos[i] = next + (pos[i] > next ? away : away - 10);
          vel[i] = 0;
        }
        target[i] = next;
      }
    },
    /** @param {number} seconds @returns {boolean} still moving */
    step(seconds) {
      const total = Math.min(0.05, seconds);
      const parts = Math.max(1, Math.ceil(total / 0.006));
      const dt = total / parts;
      let moving = false;
      for (let i = 0; i < DRUMS; i++) {
        for (let k = 0; k < parts; k++) {
          vel[i] += ((target[i] - pos[i]) * OMEGA * OMEGA - vel[i] * 2 * ZETA * OMEGA) * dt;
          pos[i] += vel[i] * dt;
        }
        if (Math.abs(target[i] - pos[i]) < 0.0004 && Math.abs(vel[i]) < 0.004) {
          pos[i] = target[i];
          vel[i] = 0;
        } else moving = true;
      }
      return moving;
    },
    /** Digits at rest, left to right. */
    digits: () => Array.from(target, (t) => ((t % 10) + 10) % 10).reverse().join(''),
  };
}
