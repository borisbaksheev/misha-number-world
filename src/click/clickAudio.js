// @ts-check
/**
 * Web Audio playback of the synthesized clicks. Nothing here decides *when* to
 * click: burst.js does. An AudioContext exists only once Click World is opened
 * by a tap, which is also what iOS needs to allow sound.
 */

import { SOUNDS } from './settings.js';
import { synthesize } from './synth.js';

const VARIANTS = 5;
const MAX_VOICES = 4; // overlapping tails; older ones fade out
const FROZEN_SECONDS = 0.25;

/** Passes normal levels untouched and rounds off anything near full scale. */
export function safetyCurve(size = 2049) {
  const curve = new Float32Array(size);
  const knee = 0.8;
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1)) * 2 - 1;
    const a = Math.abs(x);
    const y = a <= knee ? a : knee + (1 - knee) * 0.9 * Math.tanh((a - knee) / (1 - knee));
    curve[i] = Math.sign(x) * y;
  }
  return curve;
}

/** @param {{ Context?: any, perfNow?: () => number }} [options] */
export function createClickAudio(options = {}) {
  const g = /** @type {any} */ (globalThis);
  const Context = 'Context' in options ? options.Context : g.AudioContext || g.webkitAudioContext;
  const perfNow = options.perfNow ?? (() => performance.now() / 1000);

  /** @type {any} */ let ctx = null;
  /** @type {any} */ let master = null;
  /** @type {Record<string, { normal: any[], carry: any[] }>} */
  const bank = {};
  let profile = 'shutter';
  let level = 0.6;
  let muted = false;
  let turn = 0;
  let seenAudio = -1;
  let seenPerf = 0;
  /** @type {{ source: any, gain: any, t: number }[]} */
  let voices = [];
  let played = 0;
  let cancelled = 0;

  /** @param {string} name */
  function buffers(name) {
    if (!bank[name]) {
      const make = (/** @type {boolean} */ carry) =>
        Array.from({ length: VARIANTS }, (_, variant) => {
          const data = synthesize(name, ctx.sampleRate, { variant, carry });
          const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
          buffer.getChannelData(0).set(data);
          return buffer;
        });
      bank[name] = { normal: make(false), carry: make(true) };
    }
    return bank[name];
  }

  const target = () => (muted ? 0 : level * level);

  function applyLevel() {
    if (!ctx) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(target(), ctx.currentTime, 0.012);
  }

  /** Call inside a tap: creates the audio system the first time and wakes it. */
  function wake() {
    if (!Context) return;
    try {
      if (!ctx) {
        ctx = new Context({ latencyHint: 'interactive' });
        master = ctx.createGain();
        master.gain.value = target();
        const safety = ctx.createWaveShaper();
        safety.curve = safetyCurve();
        master.connect(safety);
        safety.connect(ctx.destination);
        // iOS starts its audio hardware on the first sound: make it a silent one.
        const silent = ctx.createBufferSource();
        silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        silent.connect(ctx.destination);
        silent.start(0);
        SOUNDS.forEach(buffers); // all sounds ready before the first click
      }
      // iOS also has an "interrupted" state (calls, Siri).
      if (ctx.state !== 'running') ctx.resume()?.catch?.(() => {});
    } catch {
      ctx = null; // no sound on this device; counting still works
    }
  }

  function sleep() {
    for (const v of voices) stopVoice(v, 0);
    voices = [];
    if (ctx && ctx.state === 'running') ctx.suspend()?.catch?.(() => {});
  }

  /** True while the audio clock really moves (iOS can report "running" while frozen). */
  function running() {
    if (!ctx || ctx.state !== 'running') return false;
    const t = ctx.currentTime;
    const p = perfNow();
    if (t !== seenAudio) {
      seenAudio = t;
      seenPerf = p;
    }
    return t > 0 && p - seenPerf < FROZEN_SECONDS;
  }

  /** @param {{ source: any, gain: any }} voice @param {number} when */
  function stopVoice(voice, when) {
    try {
      voice.source.stop(when);
    } catch {
      /* already finished */
    }
  }

  /**
   * @param {number | null} when audio-clock time, or null for right now
   * @param {{ direction: 1 | -1, carry: number }} click
   */
  function play(when, { direction, carry }) {
    if (!ctx) return null;
    const now = ctx.currentTime;
    const t = when === null ? now : Math.max(when, now);
    const set = buffers(profile);
    const list = carry ? set.carry : set.normal;
    const source = ctx.createBufferSource();
    source.buffer = list[turn++ % VARIANTS];
    source.playbackRate.value = direction > 0 ? 1 : 0.88; // counting back sounds a little lower
    const gain = ctx.createGain();
    source.connect(gain);
    gain.connect(master);
    source.start(t);
    played++;
    const voice = { source, gain, t };
    source.onended = () => {
      gain.disconnect();
      voices = voices.filter((v) => v !== voice);
    };
    voices.push(voice);
    const sounding = voices.filter((v) => v.t <= now);
    if (sounding.length > MAX_VOICES) {
      const old = sounding[0];
      old.gain.gain.setTargetAtTime(0, now, 0.003);
      stopVoice(old, now + 0.02);
    }
    return {
      cancel() {
        cancelled++;
        gain.gain.value = 0;
        stopVoice(voice, 0);
        gain.disconnect();
        voices = voices.filter((v) => v !== voice);
      },
    };
  }

  return {
    supported: Boolean(Context),
    wake,
    sleep,
    running,
    now: () => (ctx ? ctx.currentTime : 0),
    play,
    /** @param {string} name */
    setSound(name) { profile = name; },
    /** @param {number} value @param {boolean} isMuted */
    setLevel(value, isMuted) {
      level = value;
      muted = isMuted;
      applyLevel();
    },
    stats: () => ({ state: ctx?.state ?? 'none', played, cancelled, voices: voices.length, sampleRate: ctx?.sampleRate ?? 0, latency: (ctx?.baseLatency ?? 0) + (ctx?.outputLatency ?? 0) }),
  };
}
