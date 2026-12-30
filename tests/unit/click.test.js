// @ts-check
import { test, assert } from '../harness.js';
import { createBurst, carries, TAP_SECONDS } from '../../src/click/burst.js';
import { defaults, load, MAX, sanitize, save, SOUNDS, SPEEDS, STORAGE_KEY } from '../../src/click/settings.js';
import { synthesize } from '../../src/click/synth.js';
import { createClickAudio, safetyCurve } from '../../src/click/clickAudio.js';
import { placeParts, placeThousand, placeUnit, shapeOfUnits, split } from '../../src/click/build/layout.js';
import { createSim } from '../../src/click/build/sim.js';
import { createDrums } from '../../src/click/modes/drums.js';

/** A counter on a simulated clock that records which clicks were really heard. */
function rig({ value = 0, audioOn = true } = {}) {
  let time = 1;
  let audioRunning = audioOn;
  /** @type {{ t: number, cancelled: boolean }[]} */
  const clicks = [];
  /** @type {{ value: number, t: number }[]} */
  const changes = [];
  let limits = 0;
  let current = value;
  const burst = createBurst({
    sound: {
      wake() {},
      running: () => audioRunning,
      now: () => time + 100, // a different clock from perfNow
      play(when) {
        const click = { t: when === null ? time : when - 100, cancelled: false };
        clicks.push(click);
        return { cancel() { click.cancelled = true; } };
      },
    },
    perfNow: () => time,
    min: 0,
    max: MAX,
    getValue: () => current,
    commit(v) { current = v; changes.push({ value: v, t: time }); },
    onLimit() { limits++; },
  });
  /** @param {number} seconds @param {number} [frame] */
  const run = (seconds, frame = 1 / 60) => {
    const end = time + seconds;
    while (time < end - 1e-9) {
      time = Math.min(end, time + frame);
      burst.pump();
    }
  };
  return {
    burst, run, clicks, changes,
    heard: () => clicks.filter((c) => !c.cancelled),
    get value() { return current; },
    get limits() { return limits; },
    skip(/** @type {number} */ s) { time += s; },
    setAudio(/** @type {boolean} */ on) { audioRunning = on; },
  };
}

test('click: a single tap counts exactly once at every speed', () => {
  for (const speed of SPEEDS) {
    const r = rig();
    r.burst.press(1, speed);
    assert.equal(r.value, 1, 'counts at the moment of the touch');
    r.run(0.2);
    r.burst.release();
    r.run(1);
    assert.equal(r.value, 1, `${speed}/s`);
    assert.equal(r.heard().length, 1);
  }
});

test('click: a page stutter during a quick tap does not count twice', () => {
  for (const speed of SPEEDS) {
    const r = rig();
    r.burst.press(1, speed);
    r.run(0.15);
    r.skip(0.3); // the page freezes; the finger has already lifted
    r.burst.release();
    r.run(1);
    assert.equal([r.value, r.heard().length], [1, 1], `${speed}/s`);
  }
});

test('click: holding counts at the chosen speed and every sound is one number', () => {
  for (const speed of SPEEDS) {
    const r = rig();
    r.burst.press(1, speed);
    r.run(10);
    r.burst.release();
    const expected = 1 + Math.floor((10 - Math.max(TAP_SECONDS, 1 / speed)) * speed + 1e-6) + 1;
    assert.ok(Math.abs(r.value - expected) <= 1, `${speed}/s: ${r.value} vs ${expected}`);
    assert.equal(r.heard().length, r.value, `${speed}/s: sounds = numbers`);
    const frozen = r.value;
    r.run(1);
    assert.equal(r.value, frozen, 'nothing after release');
  }
});

test('click: no drift — clicks sit on an exact grid for ten minutes', () => {
  const r = rig();
  r.burst.press(1, 20);
  r.run(600);
  r.burst.release();
  const c = r.heard();
  const first = c[1].t;
  for (let i = 1; i < c.length; i++) assert.ok(Math.abs(c[i].t - (first + (i - 1) / 20)) < 1e-6, `click ${i}`);
  assert.equal(c.length, r.value);
  assert.ok(r.value > 11990 && r.value < 12001, String(r.value));
});

test('click: release cancels clicks that were scheduled but not heard', () => {
  const r = rig();
  r.burst.press(1, 20);
  r.run(1.01);
  const scheduled = r.clicks.length;
  r.burst.release();
  assert.ok(scheduled > r.value, 'some were waiting');
  assert.equal(r.heard().length, r.value);
});

test('click: a frozen page does not cause a flood afterwards', () => {
  const r = rig();
  r.burst.press(1, 20);
  r.run(1);
  const before = r.clicks.length;
  r.skip(5);
  r.burst.pump();
  assert.ok(r.clicks.length - before <= 4, `only ${r.clicks.length - before} new clicks`);
  r.burst.release();
  assert.equal(r.heard().length, r.value);
});

test('click: reverse counting and rapid direction changes', () => {
  const r = rig({ value: 50 });
  r.burst.press(-1, 10);
  r.run(2);
  r.burst.release();
  assert.equal(r.value, 50 - r.heard().length);
  let expected = r.value;
  let heard = r.heard().length;
  for (let i = 0; i < 40; i++) {
    const direction = i % 2 ? -1 : 1;
    r.burst.press(/** @type {1 | -1} */ (direction), 20); // no release in between
    r.run(0.03 + (i % 7) * 0.05);
    const now = r.burst.direction();
    assert.equal(now, direction);
  }
  r.burst.release();
  expected = r.changes.slice(heard).reduce((sum, c, i, all) => sum + (c.value - (i ? all[i - 1].value : expected)), expected);
  assert.equal(r.value, expected);
  assert.equal(r.heard().length, r.changes.length, 'sounds = changes');
  assert.ok(r.changes.every((c, i) => i === 0 || Math.abs(c.value - r.changes[i - 1].value) === 1), 'always one at a time');
});

test('click: stops at 0 and 999,999 without a sound', () => {
  const low = rig({ value: 3 });
  low.burst.press(-1, 20);
  low.run(2);
  assert.equal(low.value, 0);
  assert.equal(low.heard().length, 3);
  assert.equal(low.limits, 1);
  low.burst.release();
  low.burst.press(-1, 20);
  low.run(1);
  low.burst.release();
  assert.equal(low.value, 0);
  assert.equal(low.heard().length, 3, 'pressing at the end is silent');
  const high = rig({ value: MAX - 2 });
  high.burst.press(1, 20);
  high.run(2);
  high.burst.release();
  assert.equal(high.value, MAX);
  assert.equal(high.heard().length, 2);
});

test('click: counts without sound, and joins the audio clock when it starts', () => {
  const r = rig({ audioOn: false });
  r.burst.press(1, 10);
  r.run(1);
  assert.equal(r.clicks.length, 0);
  assert.ok(r.value >= 8, String(r.value));
  const silent = r.value;
  r.setAudio(true);
  r.run(1);
  assert.ok(r.value - silent >= 9 && r.value - silent <= 11, `keeps its speed (${r.value - silent})`);
  const waiting = r.clicks.length;
  r.setAudio(false); // interruption: waiting sounds are dropped, counting stays exact
  r.run(0.5);
  r.burst.release();
  assert.ok(r.heard().length <= waiting);
  assert.ok(r.changes.every((c, i) => c.value === i + 1), 'no number skipped or repeated');
});

test('click: carries', () => {
  assert.equal([carries(10, 1), carries(100, 1), carries(1000, 1), carries(11, 1)], [1, 2, 3, 0]);
  assert.equal([carries(9, -1), carries(99, -1), carries(999, -1), carries(98, -1)], [1, 2, 3, 0]);
});

test('click: settings survive damaged storage', () => {
  assert.equal(sanitize({ value: -5, speed: 7, mode: 'x', sound: 1, volume: 9, muted: 'no' }), defaults());
  assert.equal(sanitize({ value: 5e9 }).value, MAX);
  assert.equal(load({ getItem: () => '{oops' }), defaults());
  /** @type {Record<string, string>} */ const box = {};
  save({ setItem: (k, v) => { box[k] = v; } }, { ...defaults(), value: 1234, speed: 20 });
  assert.equal(load({ getItem: (k) => box[k] ?? null }).value, 1234);
  assert.ok(STORAGE_KEY.startsWith('misha-number-world:'), 'shared origins need a unique key');
  assert.equal(save({ setItem() { throw new Error('full'); } }, defaults()), false);
});

test('sound: every click is sharp, short, clean and never clips, even at 20 per second', () => {
  const rate = 48000;
  for (const name of SOUNDS) {
    for (const carry of [false, true]) {
      const data = synthesize(name, rate, { variant: 1, carry });
      let peak = 0;
      let peakAt = 0;
      let sum = 0;
      data.forEach((v, i) => {
        if (Math.abs(v) > peak) { peak = Math.abs(v); peakAt = i; }
        sum += v;
      });
      assert.ok(peak > 0.5 && peak < 0.7, `${name} peak ${peak}`);
      assert.ok(data.length / rate < 0.1, `${name} is short`);
      const onset = data.findIndex((v) => Math.abs(v) > peak * 0.25) / rate;
      assert.ok(onset < 0.0015, `${name} starts at once (${onset})`);
      assert.ok(Math.abs(data[0]) < 0.1 && data[data.length - 1] === 0, `${name} has no pops at its ends`);
      assert.ok(Math.abs(sum / data.length) < 0.01, `${name} has no offset`);
      assert.ok(peakAt / rate < 0.03, `${name} is loudest at the hit`);
      // Overlap a run of clicks at the highest speed.
      const mix = new Float32Array(rate);
      for (let n = 0; n < 18; n++) {
        const click = synthesize(name, rate, { variant: n % 5, carry: n % 10 === 9 });
        click.forEach((v, i) => { mix[n * (rate / 20) + i] += v; });
      }
      assert.ok(mix.every((v) => Math.abs(v) < 0.8), `${name} at 20/s stays below the safety curve`);
    }
  }
});

test('sound: variants differ and are repeatable; the safety curve never exceeds full scale', () => {
  const a = synthesize('shutter', 44100, { variant: 0 });
  assert.equal([...a.slice(0, 50)], [...synthesize('shutter', 44100, { variant: 0 }).slice(0, 50)]);
  assert.ok(synthesize('shutter', 44100, { variant: 2 }).some((v, i) => Math.abs(v - (a[i] || 0)) > 0.02));
  const curve = safetyCurve();
  assert.ok(curve.every((v) => Math.abs(v) < 1));
  assert.ok(Math.abs(curve[Math.round(0.75 * 2048)] - 0.5) < 1e-3, 'normal levels untouched');
});

test('sound: no audio system until woken, and a device without one still counts', () => {
  let made = 0;
  const audio = createClickAudio({ Context: class { constructor() { made++; throw new Error('no'); } }, perfNow: () => 0 });
  audio.setLevel(1, false);
  assert.equal(made, 0);
  audio.wake();
  assert.equal(audio.running(), false);
  assert.equal(audio.play(null, { direction: 1, carry: 0 }), null);
});

test('builders: cube layout matches the maths', () => {
  const spots = (/** @type {number} */ n, alone = true) => {
    const seen = new Set();
    for (let u = 0; u < n; u++) {
      const p = placeUnit(u, n, alone, { x: 0, y: 0, z: 0 });
      seen.add(`${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`);
    }
    return seen.size;
  };
  for (let n = 0; n <= 999; n++) assert.equal(spots(n), n, `${n} cubes in ${n} different places`);
  const size = (/** @type {number} */ n) => { const s = shapeOfUnits(n, true); return [Math.round(s.w), s.h]; };
  assert.equal(size(4), [2, 2]);
  assert.equal(size(6), [2, 3]);
  assert.equal(size(9), [3, 3]);
  assert.equal(size(10), [1, 10]);
  assert.equal(size(20), [2, 10]);
  assert.equal(size(100), [10, 10]);
  assert.equal(split(345), { plates: 3, rods: 4, ones: 5 });
  assert.equal(placeParts(200345).map((p) => p.value), [200000, 300, 40, 5]);
  const p = { x: 0, y: 0, z: 0 };
  for (const k of [1, 9, 10, 99, 100, 999]) {
    const seen = new Set();
    for (let u = 0; u < k; u++) { placeThousand(u, k, p); seen.add(`${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`); }
    assert.equal(seen.size, k);
  }
});

test('builders: the picture always stands for the exact number', () => {
  const sim = createSim();
  sim.set(0, { jump: true });
  for (let n = 1; n <= 2105; n++) {
    sim.set(n);
    if (n % 3 === 0) sim.step(1 / 60);
    if (sim.total() !== n) throw new Error(`${n}: drew ${sim.total()}`);
  }
  for (let n = 2104; n >= 0; n--) {
    sim.set(n);
    if (n % 3 === 0) sim.step(1 / 60);
    if (sim.total() !== n) throw new Error(`back to ${n}: drew ${sim.total()}`);
  }
  for (const n of [9999, 10000, 99999, 100000, 999998, 999999, 999998]) {
    sim.set(n);
    sim.step(1 / 60);
    assert.equal(sim.total(), n);
  }
});

test('builders: cubes settle exactly where they belong after every regrouping', () => {
  for (const [from, to] of [[9, 10], [19, 20], [99, 100], [199, 200], [999, 1000], [1000, 999], [100, 99], [10, 9], [9999, 10000], [10000, 9999]]) {
    const sim = createSim();
    sim.set(from, { jump: true });
    sim.set(to);
    for (let i = 0; i < 150; i++) sim.step(1 / 60);
    assert.equal(sim.assembling(), -1);
    for (const pool of [sim.units(), sim.thousands()]) {
      for (let i = 0; i < pool.count * 3; i++) {
        if (!(Math.abs(pool.pos[i] - pool.to[i]) < 0.01)) throw new Error(`${from} → ${to}: cube ${Math.floor(i / 3)} is ${pool.pos[i] - pool.to[i]} away`);
      }
      for (let u = 0; u < pool.count; u++) assert.ok(Math.abs(pool.size[u] - pool.sizeTo[u]) < 0.02 * pool.sizeTo[u], 'full size');
    }
  }
});

test('builders: crossing 1,000 back and forth quickly never loses a cube', () => {
  const sim = createSim();
  sim.set(998, { jump: true });
  let n = 998;
  for (let i = 0; i < 60; i++) {
    n += [1, 1, 1, -1, -1, -1][i % 6];
    sim.set(n);
    sim.step(1 / 60);
    assert.equal(sim.total(), n);
    assert.ok(sim.units().pos.every(Number.isFinite), 'positions stay finite');
  }
});

test('counter: drums show the number and carry together', () => {
  const d = createDrums();
  d.set(99, true);
  assert.equal(d.digits(), '000099');
  d.set(100, false);
  assert.equal(d.digits(), '000100');
  d.step(1 / 60);
  d.step(1 / 60);
  const part = [0, 1, 2].map((i) => d.pos[i] - Math.floor(99 / 10 ** i));
  assert.ok(part[0] > 0.05 && part[0] < 1, `turning (${part[0]})`);
  assert.ok(Math.abs(part[0] - part[1]) < 1e-9 && Math.abs(part[1] - part[2]) < 1e-9, 'three drums in step');
  assert.equal(d.pos[3], 0, 'the fourth drum rests');
  for (let i = 0; i < 90; i++) d.step(1 / 60);
  assert.equal([...d.pos], [100, 10, 1, 0, 0, 0]);
  d.set(99, false);
  d.step(1 / 60);
  assert.ok(d.pos[2] < 1 && d.pos[1] < 10 && d.pos[0] < 100, 'turns back');
});

test('counter: reset turns each drum at most once around, forwards to zero', () => {
  const d = createDrums();
  d.set(987654, true);
  d.set(0, false);
  assert.ok([...d.pos].every((p) => p >= 0 && p < 10));
  for (let i = 0; i < 120; i++) d.step(1 / 60);
  assert.equal([...d.pos], [0, 0, 0, 0, 0, 0]);
});
