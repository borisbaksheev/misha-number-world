// @ts-check
/**
 * Click World UI tests: the real screen with a recording sound system, driven
 * by pointer events. Runs after ui.test.js, on the same mounted calculator.
 */
import './ui.test.js'; // mounts the page first
import { test, assert } from '../harness.js';
import { createClickWorld, RESET_HOLD_MS } from '../../src/click/clickWorld.js';
import { STORAGE_KEY } from '../../src/click/settings.js';

/** @type {Record<string, string>} */
const box = { [STORAGE_KEY]: JSON.stringify({ value: 7, speed: 20, mode: 'burst' }) };
const storage = /** @type {any} */ ({ getItem: (/** @type {string} */ k) => box[k] ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => { box[k] = v; } });
const log = { wakes: 0, sleeps: 0, heard: 0 };
const audio = /** @type {any} */ ({
  wake() { log.wakes++; }, sleep() { log.sleeps++; },
  running: () => true, now: () => performance.now() / 1000,
  play() { log.heard++; return { cancel() { log.heard--; } }; },
  setSound() {}, setLevel() {},
});
const app = /** @type {HTMLElement} */ (document.getElementById('app'));
const world = createClickWorld({ app, storage, audio });
/** @param {string} sel */
const $ = (sel) => /** @type {HTMLElement} */ (world.root.querySelector(sel));
const wait = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));
/** @param {string} sel @param {string} type @param {number} [id] */
const touch = (sel, type, id = 5) => $(sel).dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch' }));
const value = () => world.settings.value;
const readout = () => document.getElementById('readout-text')?.textContent;

test('Click World: nothing starts before it is opened', () => {
  assert.equal(log.wakes, 0);
  assert.ok(world.root.hidden);
  assert.equal(value(), 7, 'the saved number is remembered');
});

test('Click World: opens over the calculator and shows the saved number', () => {
  world.open();
  assert.ok(!world.root.hidden && app.hidden);
  assert.ok(log.wakes >= 1, 'sound is unlocked inside the tap');
  assert.equal($('.cw-digits').getAttribute('aria-label'), '7');
});

test('Click World: one tap is one number and one sound', async () => {
  // On a busy machine a 100 ms timer can run late and make this a real hold
  // (over 240 ms); only touches that really were short are judged.
  let judged = false;
  for (let i = 0; i < 8 && !judged; i++) {
    const heard = log.heard;
    const from = value();
    const t = performance.now();
    touch('.cw-plus', 'pointerdown');
    assert.equal(value(), from + 1, 'at the moment of the touch');
    await wait(100);
    judged = performance.now() - t < 200;
    touch('.cw-plus', 'pointerup');
    await wait(200);
    if (judged) assert.equal([value() - from, log.heard - heard], [1, 1]);
  }
  assert.ok(judged, 'at least one short touch was measured');
  const top = value();
  touch('.cw-minus', 'pointerdown');
  touch('.cw-minus', 'pointerup');
  assert.equal(value(), top - 1);
});

for (const ending of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  test(`Click World: a hold ends with ${ending}`, async () => {
    const start = value();
    const heard = log.heard;
    touch('.cw-plus', 'pointerdown');
    await wait(600);
    touch('.cw-plus', ending);
    const stopped = value();
    assert.ok(stopped - start >= 5, `counted ${stopped - start}`);
    assert.equal(log.heard - heard, stopped - start, 'sounds = numbers');
    await wait(200);
    assert.equal(value(), stopped, 'stays still');
    assert.ok(!$('.cw-plus').classList.contains('down'));
  });
}

test('Click World: losing the window or the page stops counting', async () => {
  for (const interrupt of [
    () => dispatchEvent(new Event('blur')),
    () => dispatchEvent(new Event('pagehide')),
    () => document.dispatchEvent(new Event('visibilitychange')),
    () => $('.cw-gear').click(),
  ]) {
    touch('.cw-plus', 'pointerdown');
    await wait(330);
    interrupt();
    const stopped = value();
    await wait(150);
    assert.equal(value(), stopped);
    touch('.cw-plus', 'pointerup'); // the finger lifts later: no effect
    assert.equal(value(), stopped);
  }
  $('.cw-panel-close').click();
  touch('.cw-plus', 'pointerdown');
  touch('.cw-plus', 'pointerup');
  assert.equal(world.burst.isActive(), false, 'and the button still works');
});

test('Click World: with two fingers the newest button wins', async () => {
  touch('.cw-plus', 'pointerdown', 1);
  touch('.cw-minus', 'pointerdown', 2);
  const start = value();
  touch('.cw-plus', 'pointerup', 1);
  await wait(400);
  assert.ok(value() < start, 'minus goes on after plus is lifted');
  touch('.cw-minus', 'pointerup', 2);
  assert.equal(world.burst.isActive(), false);
});

test('Click World: a quick touch on reset does nothing, a full hold returns to zero', async () => {
  for (let i = 0; i < 3; i++) {
    touch('.cw-plus', 'pointerdown');
    touch('.cw-plus', 'pointerup');
  }
  const before = value();
  assert.ok(before > 0);
  touch('.cw-reset', 'pointerdown');
  await wait(RESET_HOLD_MS * 0.5);
  touch('.cw-reset', 'pointerup');
  await wait(RESET_HOLD_MS * 0.7);
  assert.equal(value(), before);
  const heard = log.heard;
  touch('.cw-reset', 'pointerdown');
  await wait(RESET_HOLD_MS + 80);
  touch('.cw-reset', 'pointerup');
  assert.equal(value(), 0);
  assert.equal(log.heard, heard, 'reset is silent');
});

test('Click World: all modes show the same number; changing mode never counts', async () => {
  world.burst.press(1, 20);
  world.burst.release();
  const n = value();
  const shown = () => [$('.cw-digits')?.getAttribute('aria-label'), $('.cw-float')?.textContent, $('.cw-sr')?.textContent];
  document.querySelectorAll('.cw-tab').forEach((t) => /** @type {HTMLElement} */ (t).click());
  assert.equal(value(), n);
  assert.equal(shown(), [String(n), String(n), String(n)]);
  assert.equal(world.root.querySelectorAll('.cw-mode:not([hidden])').length, 1);
});

test('Click World: a long burst creates no new elements', async () => {
  for (const tab of /** @type {any} */ (world.root.querySelectorAll('.cw-tab'))) {
    tab.click();
    const before = world.root.querySelectorAll('*').length;
    for (let i = 0; i < 1200; i++) {
      world.burst.press(1, 20);
      world.burst.release();
    }
    assert.equal(world.root.querySelectorAll('*').length, before);
  }
});

test('Click World: no scrolling, selection or long-press menu', () => {
  for (const [type, Kind] of /** @type {[string, any][]} */ ([['contextmenu', MouseEvent], ['selectstart', Event], ['touchmove', Event]])) {
    const e = new Kind(type, { bubbles: true, cancelable: true });
    $('.cw-plus').dispatchEvent(e);
    assert.ok(e.defaultPrevented, type);
  }
  const root = world.root.getBoundingClientRect();
  assert.ok(root.width <= innerWidth && root.height <= innerHeight);
  world.root.querySelectorAll('.cw-tab').forEach((tab) => {
    /** @type {HTMLElement} */ (tab).click();
    for (const sel of ['.cw-plus', '.cw-minus', '.cw-reset', '.cw-home', '.cw-gear', '.cw-speeds']) {
      const r = $(sel).getBoundingClientRect();
      assert.ok(r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5, `${sel} is on screen`);
    }
  });
});

test('Click World: keys do not reach the hidden calculator, and it returns unchanged', () => {
  const before = readout();
  for (const key of ['5', '+', 'Enter', 'ArrowUp', ' ']) {
    $('.cw-home').dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    $('.cw-home').dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true, cancelable: true }));
  }
  const n = value();
  $('.cw-home').click();
  assert.ok(world.root.hidden && !app.hidden);
  assert.equal(readout(), before);
  assert.ok(log.sleeps >= 1, 'sound system sleeps');
  assert.equal(JSON.parse(box[STORAGE_KEY]).value, n, 'number saved');
  /** @type {HTMLElement} */ (document.querySelector('[data-key="C"]')).click();
  /** @type {HTMLElement} */ (document.querySelector('[data-key="8"]')).click();
  assert.equal(readout(), '8', 'calculator works again');
});
