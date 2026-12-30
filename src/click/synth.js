// @ts-check
/**
 * Mechanical click synthesis (pure): every sound is computed from noise bursts
 * and ringing modes, like small parts hitting each other. No recordings, no
 * beeps, nothing to download.
 *
 * A sound is a list of impacts. Each impact has noise (the contact) and modes
 * (the parts that ring): [frequency Hz, loudness, decay ms].
 */

/**
 * @typedef {{ at: number, noise?: [number, number, number, number], modes?: [number, number, number][] }} Impact
 *   noise: [loudness, decay ms, low cut Hz, high cut Hz]
 * @typedef {{ ms: number, peak: number, impacts: Impact[] }} Profile
 */

/** @type {Record<string, Profile>} */
export const PROFILES = {
  // Curtain release, a snap as it lands, a small camera body underneath.
  shutter: {
    ms: 82, peak: 0.62,
    impacts: [
      { at: 0, noise: [1, 1.5, 1800, 12000], modes: [[3150, 0.42, 3.2], [4870, 0.3, 2.2], [7200, 0.18, 1.4], [205, 0.36, 13]] },
      { at: 7, noise: [0.26, 4, 900, 6500], modes: [[1480, 0.12, 5]] },
      { at: 27, noise: [0.72, 2.4, 1200, 9500], modes: [[2380, 0.34, 4.6], [3920, 0.2, 3], [158, 0.26, 15]] },
      { at: 34, noise: [0.13, 11, 700, 5200] },
    ],
  },
  // A pawl dropping into a toothed wheel.
  counter: {
    ms: 70, peak: 0.6,
    impacts: [
      { at: 0, noise: [0.8, 1.1, 1500, 9000], modes: [[1960, 0.55, 5.5], [3340, 0.3, 3.6], [5230, 0.14, 2.4], [260, 0.42, 12]] },
      { at: 13, noise: [0.35, 1.4, 1300, 7000], modes: [[1420, 0.3, 6], [2710, 0.16, 4]] },
    ],
  },
  // Key bottoming out, then the lighter return.
  keyboard: {
    ms: 88, peak: 0.6,
    impacts: [
      { at: 0, noise: [0.55, 0.9, 2200, 10000], modes: [[2850, 0.24, 2.2]] },
      { at: 6, noise: [0.8, 3.2, 350, 4800], modes: [[640, 0.4, 9], [1180, 0.3, 6], [178, 0.5, 17]] },
      { at: 41, noise: [0.24, 1.8, 1400, 8000], modes: [[1720, 0.13, 4]] },
    ],
  },
  // Two plastic studs popping together.
  block: {
    ms: 76, peak: 0.62,
    impacts: [
      { at: 0, noise: [0.65, 1.3, 1100, 7500], modes: [[1240, 0.6, 7], [2130, 0.38, 4.6], [3480, 0.16, 2.8], [310, 0.5, 14]] },
      { at: 9, noise: [0.38, 1.2, 1600, 8200], modes: [[1610, 0.32, 5]] },
    ],
  },
  // A dial pulse: heavier relay, soft wooden case.
  rotary: {
    ms: 96, peak: 0.6,
    impacts: [
      { at: 0, noise: [0.7, 1.6, 800, 6000], modes: [[1050, 0.42, 8], [1890, 0.28, 5.5], [2960, 0.16, 3.6], [142, 0.55, 20]] },
      { at: 19, noise: [0.42, 2.2, 700, 5200], modes: [[820, 0.3, 9], [1530, 0.18, 6]] },
      { at: 24, noise: [0.1, 14, 500, 3000] },
    ],
  },
};

/** Small repeatable random generator, so every device gets the same sounds. @param {number} seed */
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * @param {string} name @param {number} sampleRate
 * @param {{ variant?: number, carry?: boolean }} [options]
 *   variant: tiny natural differences between clicks; carry: a deeper click for
 *   moments when a new ten is completed (never louder)
 * @returns {Float32Array}
 */
export function synthesize(name, sampleRate, { variant = 0, carry = false } = {}) {
  const profile = PROFILES[name];
  if (!profile) throw new RangeError(`Unknown sound: ${name}`);
  const rnd = random(1 + variant * 7919 + name.length * 104729);
  const length = Math.ceil((profile.ms / 1000) * sampleRate);
  const out = new Float32Array(length);
  const vary = (/** @type {number} */ amount) => 1 + (rnd() * 2 - 1) * amount;

  for (const impact of profile.impacts) {
    const start = Math.round((impact.at / 1000) * vary(impact.at ? 0.05 : 0) * sampleRate);
    const loud = vary(0.06);
    if (impact.noise) {
      const [amp, decayMs, low, high] = impact.noise;
      const decay = Math.exp(-1 / ((decayMs / 1000) * sampleRate));
      const hp = Math.exp((-2 * Math.PI * low) / sampleRate);
      const lp = 1 - Math.exp((-2 * Math.PI * Math.min(high, sampleRate * 0.45)) / sampleRate);
      let env = amp * loud * 2.2;
      let slow = 0;
      let smooth = 0;
      const attack = 0.0001 * sampleRate; // sharp, but not a digital step
      for (let i = start; i < length && env > 1e-5; i++) {
        const white = rnd() * 2 - 1;
        smooth += lp * (white - smooth);
        slow = hp * slow + (1 - hp) * smooth;
        out[i] += (smooth - slow) * env * Math.min(1, (i - start) / attack);
        env *= decay;
      }
    }
    for (const [freq, amp, decayMs] of impact.modes ?? []) {
      const isBody = freq < 400;
      const f = freq * vary(0.015) * (carry && isBody ? 0.84 : 1);
      const w = (2 * Math.PI * f) / sampleRate;
      const decay = Math.exp(-1 / ((decayMs / 1000) * (carry && isBody ? 1.35 : 1) * sampleRate));
      const attack = Math.max(1, (isBody ? 0.0012 : 0.00012) * sampleRate);
      let env = amp * loud * (carry && isBody ? 1.9 : 1);
      for (let i = start, n = 0; i < length && env > 1e-5; i++, n++) {
        out[i] += Math.sin(w * n) * env * Math.min(1, n / attack);
        env *= decay;
      }
    }
  }

  // Fade the end to exact silence, then set the peak: no pops, no clipping.
  const fade = Math.round(0.012 * sampleRate);
  for (let i = 0; i < fade; i++) out[length - 1 - i] *= i / fade;
  let peak = 0;
  for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(out[i]));
  const gain = profile.peak / peak;
  for (let i = 0; i < length; i++) out[i] *= gain;
  return out;
}
