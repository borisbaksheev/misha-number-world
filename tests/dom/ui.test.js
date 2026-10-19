// @ts-check
/**
 * UI tests: mount the real page markup and UI with a recording speaker, then
 * drive it with clicks. Browser only (loaded by tests/index.html).
 */
import { test, assert } from '../harness.js';
import { createStore } from '../../src/app/store.js';
import { mountApp } from '../../src/ui/app.js';
import { groupDigits } from '../../src/format/digits.js';
import { pow10 } from '../../src/math/bigint.js';
import { onLongHold } from '../../src/ui/parentCheck.js';

const html = await (await fetch('../index.html', { cache: 'no-store' })).text();
const page = new DOMParser().parseFromString(html, 'text/html');
const host = /** @type {HTMLElement} */ (document.getElementById('app-host'));
for (const sel of ['main', '#details', '#toast']) host.append(/** @type {Node} */ (page.querySelector(sel)));

/** @type {string[]} */
const spoken = [];
const speaker = {
  supported: true,
  /** @param {string} text */
  speak(text) { spoken.push(text); return true; },
  stop() {},
};
const store = createStore({ speaker });
mountApp({ store, speaker, reducedMotion: () => true });

/** @param {string} sel */
const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));
/** @param {...string} keys */
const tap = (...keys) => keys.forEach((k) => $(`[data-key="${k}"]`).click());
const readout = () => $('#readout-text').textContent;

test('UI: nothing is spoken on load', () => {
  assert.equal(spoken, []);
});

test('UI: calculator keys, clear and backspace', () => {
  tap('C', '6', '5', '5', '3', '6', '×', '4', '=');
  assert.equal(readout(), '262,144');
  assert.equal($('#expression').textContent, '65,536 × 4 =');
  tap('back');
  assert.equal(readout(), '26,214');
  tap('C');
  assert.equal(readout(), '0');
  tap('3', '-', '1', '0', '=');
  assert.equal(readout(), '−7');
  assert.equal($('#name').textContent, 'minus seven');
});

test('UI: pending operator key is highlighted', () => {
  tap('C', '5', '×');
  assert.ok($('[data-key="×"]').classList.contains('active'));
  tap('2');
  assert.ok(!$('[data-key="×"]').classList.contains('active'));
});

test('UI: division by zero shows a friendly message', () => {
  tap('C', '5', '÷', '0', '=');
  assert.equal(readout(), "Can't divide by 0");
  tap('7');
  assert.equal(readout(), '7');
});

test('UI: speaker speaks only after a tap', () => {
  const before = spoken.length;
  tap('C', '1', '000', '000', '×', '1', '000', '=');
  $('#explore-toggle').click();
  $('#explore-next').click();
  $('#explore-prev').click();
  $('#explore-toggle').click();
  assert.equal(spoken.length, before, 'no speech from keys or explorer');
  $('#speaker').click();
  assert.equal(spoken.slice(before), ['one billion']);
  assert.equal($('#speaker').getAttribute('aria-pressed'), 'true');
  $('#speaker').click();
  assert.equal($('#speaker').getAttribute('aria-pressed'), 'false', 'second tap stops');
});

test('UI: explorer selection shows the magnitude, transfer fills the calculator', () => {
  tap('C', '5', '×');
  $('#explore-toggle').click();
  assert.ok(!$('#explorer').hidden, 'explorer open');
  $('.mag[data-id="googol"]').click();
  assert.equal($('#name').textContent, 'one googol');
  assert.ok($('#facts').textContent?.includes('101 digits'));
  assert.equal(readout(), '5', 'calculator unchanged while exploring');
  $('#transfer').click();
  assert.ok($('#explorer').hidden, 'explorer closed after transfer');
  assert.equal(readout(), groupDigits(pow10(100)));
  tap('=');
  assert.equal(readout(), groupDigits(5n * pow10(100)));
});

test('UI: explorer next/prev buttons move through magnitudes', () => {
  $('#explore-toggle').click();
  $('.mag[data-id="million"]').click();
  $('#explore-next').click();
  assert.equal($('#name').textContent, 'one billion');
  $('#explore-prev').click();
  $('#explore-prev').click();
  assert.equal($('#name').textContent, 'one thousand');
  tap('C');
  assert.ok($('#explorer').hidden, 'a calculator key closes the explorer');
});

test('UI: a 300-digit number does not break the layout', () => {
  tap('C', '9');
  for (let i = 0; i < 100; i++) tap('000');
  assert.equal($('#readout-text').textContent?.replace(/,/g, '').length, 301);
  const doc = document.documentElement;
  assert.ok(doc.scrollWidth <= innerWidth + 1, `page does not scroll sideways (${doc.scrollWidth} > ${innerWidth})`);
  const calc = $('.calc').getBoundingClientRect();
  assert.ok(calc.right <= innerWidth + 1 && calc.bottom <= innerHeight + 1, 'calculator stays on screen');
  const r = $('#readout');
  assert.ok(r.classList.contains('scrolls'), 'readout scrolls instead of overflowing');
  assert.ok(r.getBoundingClientRect().right <= calc.right + 1, 'readout stays inside the calculator');
  assert.ok(!$('#full').hidden, 'full-number box is shown');
  const info = $('#info').getBoundingClientRect();
  assert.ok(info.bottom <= innerHeight + 1, 'info card stays on screen');
  $('#full').click();
  assert.ok(!$('#details').hidden, 'details sheet opens');
  assert.equal($('.details-digits').textContent?.replace(/[,​]/g, ''), '9' + '0'.repeat(300));
  $('#details-close').click();
  assert.ok($('#details').hidden);
});

test('UI: block character shows a sensible scene', () => {
  tap('C', '7');
  assert.equal(document.querySelectorAll('#stage-canvas .char').length, 1);
  assert.equal(document.querySelectorAll('#stage-canvas .char .piece').length, 7, 'seven blocks for 7');
  tap('C', '2', '6', '2', '1', '4', '4');
  assert.ok($('#legend').textContent?.includes('one thousand'));
  assert.ok($('#legend').textContent?.includes('144 more'));
  tap('C', '1', '000', '000', '000');
  assert.ok($('#trail').textContent?.includes('million'), 'level trail shows the steps up to a billion');
  assert.ok($('#trail .current')?.textContent?.includes('billion'));
  tap('C', '5');
  assert.equal($('#trail').textContent, '', 'no trail for small numbers');
});

test('UI: parent check opens only after an unmoving long hold', async () => {
  const pad = document.createElement('div');
  document.body.append(pad);
  let opened = 0;
  onLongHold(pad, () => { opened++; }, 120);
  const at = (/** @type {number} */ x) => ({ bubbles: true, clientX: x, clientY: 10, pointerId: 1 });
  const wait = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));
  pad.dispatchEvent(new PointerEvent('pointerdown', at(10)));
  await wait(40);
  pad.dispatchEvent(new PointerEvent('pointerup', at(10)));
  await wait(150);
  assert.equal(opened, 0, 'a short tap does nothing');
  pad.dispatchEvent(new PointerEvent('pointerdown', at(10)));
  pad.dispatchEvent(new PointerEvent('pointermove', at(60)));
  await wait(150);
  assert.equal(opened, 0, 'moving (scrolling the display) cancels');
  pad.dispatchEvent(new PointerEvent('pointerdown', at(10)));
  await wait(170);
  assert.equal(opened, 1, 'holding still opens it');
  pad.remove();
});
