// @ts-check
/** Click World constants and saved settings (pure; storage is injected). */

export const MIN = 0;
export const MAX = 999999;
export const SPEEDS = [3, 5, 10, 15, 20];
export const MODES = ['burst', 'builders', 'counter'];
export const SOUNDS = ['shutter', 'counter', 'keyboard', 'block', 'rotary'];
export const VOLUMES = [0.2, 0.4, 0.6, 0.8, 1];
export const STORAGE_KEY = 'misha-number-world:click-world:v1';

/**
 * @typedef {{
 *   value: number, mode: string, speed: number, sound: string,
 *   volume: number, muted: boolean, calm: boolean,
 * }} ClickSettings
 */

/** @param {boolean} [calm] start with reduced motion @returns {ClickSettings} */
export function defaults(calm = false) {
  return { value: 0, mode: 'burst', speed: 10, sound: 'shutter', volume: 0.6, muted: false, calm };
}

/**
 * Accepts anything (old, damaged or missing data) and returns usable settings.
 * @param {any} raw @param {boolean} [calm] @returns {ClickSettings}
 */
export function sanitize(raw, calm = false) {
  const base = defaults(calm);
  if (!raw || typeof raw !== 'object') return base;
  /** @template T @param {T[]} list @param {any} v @param {T} fallback */
  const oneOf = (list, v, fallback) => (list.includes(v) ? v : fallback);
  return {
    value: Number.isInteger(raw.value) ? Math.min(MAX, Math.max(MIN, raw.value)) : base.value,
    mode: oneOf(MODES, raw.mode, base.mode),
    speed: oneOf(SPEEDS, raw.speed, base.speed),
    sound: oneOf(SOUNDS, raw.sound, base.sound),
    volume: oneOf(VOLUMES, raw.volume, base.volume),
    muted: typeof raw.muted === 'boolean' ? raw.muted : base.muted,
    calm: typeof raw.calm === 'boolean' ? raw.calm : base.calm,
  };
}

/** @param {Pick<Storage, 'getItem'> | null | undefined} storage @param {boolean} [calm] */
export function load(storage, calm = false) {
  try {
    return sanitize(JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null'), calm);
  } catch {
    return defaults(calm);
  }
}

/** @param {Pick<Storage, 'setItem'> | null | undefined} storage @param {ClickSettings} settings */
export function save(storage, settings) {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false; // private browsing or full storage: play on without saving
  }
}
