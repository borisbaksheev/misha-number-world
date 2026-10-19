// @ts-check
import { test, assert } from '../harness.js';
import { createStore, shownOf } from '../../src/app/store.js';
import { MAGNITUDES } from '../../src/explorer/magnitudes.js';
import { nearestIndex } from '../../src/explorer/explorer.js';
import { integerToWords, nameNumber } from '../../src/format/names.js';
import { pow10 } from '../../src/math/bigint.js';
import { createWebSpeaker, phrases, pickEnglishVoice } from '../../src/audio/speech.js';

const noTimers = { set: () => 0, clear: () => {} };

/** A speaker that records calls instead of making sound. */
function fakeSpeaker() {
  /** @type {string[]} */
  const spoken = [];
  let stops = 0;
  /** @type {(() => void) | undefined} */
  let finish;
  return {
    spoken,
    get stops() { return stops; },
    finish: () => finish?.(),
    speaker: {
      supported: true,
      /** @param {string} text @param {() => void} [onEnd] */
      speak(text, onEnd) { spoken.push(text); finish = onEnd; return true; },
      stop() { stops++; },
    },
  };
}

/** @param {ReturnType<typeof createStore>} store @param {string} keys */
function typeKeys(store, keys) {
  for (const ch of keys) {
    const key = ch === '<' ? 'back' : ch === 'Z' ? '000' : ch;
    store.dispatch({ type: 'key', key: /** @type {any} */ (key) });
  }
}

test('speech never plays unless the speaker is tapped', () => {
  const fake = fakeSpeaker();
  const store = createStore({ speaker: fake.speaker });
  typeKeys(store, '65536×4=');
  store.dispatch({ type: 'explorer/open' });
  store.dispatch({ type: 'explorer/next' });
  store.dispatch({ type: 'explorer/prev' });
  store.dispatch({ type: 'explorer/select', index: 4 });
  store.dispatch({ type: 'explorer/transfer' });
  typeKeys(store, '×Z=C<');
  assert.equal(fake.spoken, [], 'nothing spoken during calculating and exploring');
});

test('tapping the speaker speaks the number on screen, once', () => {
  const fake = fakeSpeaker();
  const store = createStore({ speaker: fake.speaker });
  typeKeys(store, '65536×4=');
  store.dispatch({ type: 'speak' });
  assert.equal(fake.spoken, ['two hundred sixty-two thousand, one hundred forty-four']);
  assert.equal(store.getState().speaking, true);
  fake.finish();
  assert.equal(store.getState().speaking, false, 'speaking ends when the voice finishes');
});

test('tapping the speaker again stops it', () => {
  const fake = fakeSpeaker();
  const store = createStore({ speaker: fake.speaker });
  store.dispatch({ type: 'speak' });
  store.dispatch({ type: 'speak' });
  assert.equal(fake.spoken.length, 1);
  assert.equal(store.getState().speaking, false);
  assert.ok(fake.stops >= 1);
});

test('changing the number stops stale speech', () => {
  const fake = fakeSpeaker();
  const store = createStore({ speaker: fake.speaker });
  typeKeys(store, '12');
  store.dispatch({ type: 'speak' });
  typeKeys(store, '3');
  assert.equal(store.getState().speaking, false);
  assert.equal(fake.spoken.length, 1, 'does not start speaking the new number');
});

test('speaker speaks the explorer selection while exploring', () => {
  const fake = fakeSpeaker();
  const store = createStore({ speaker: fake.speaker });
  store.dispatch({ type: 'explorer/select', index: MAGNITUDES.findIndex((m) => m.id === 'googol') });
  store.dispatch({ type: 'speak' });
  assert.equal(fake.spoken, ['one googol']);
});

test('explorer selection shows the exact number', () => {
  const store = createStore({ speaker: fakeSpeaker().speaker });
  store.dispatch({ type: 'explorer/open' });
  const trillion = MAGNITUDES.findIndex((m) => m.id === 'trillion');
  store.dispatch({ type: 'explorer/select', index: trillion });
  const shown = shownOf(store.getState());
  assert.equal(shown.source, 'explorer');
  assert.equal(shown.result, { type: 'value', value: pow10(12) });
  assert.equal(store.getState().calc.shown, { type: 'value', value: 0n }, 'calculator untouched until transfer');
});

test('explorer next/prev stays within the list', () => {
  const store = createStore({ speaker: fakeSpeaker().speaker });
  store.dispatch({ type: 'explorer/select', index: 0 });
  store.dispatch({ type: 'explorer/prev' });
  assert.equal(store.getState().explorer.index, 0);
  store.dispatch({ type: 'explorer/select', index: MAGNITUDES.length - 1 });
  store.dispatch({ type: 'explorer/next' });
  assert.equal(store.getState().explorer.index, MAGNITUDES.length - 1);
  store.dispatch({ type: 'explorer/prev' });
  assert.equal(store.getState().explorer.index, MAGNITUDES.length - 2);
});

test('explorer transfer puts the number into the calculator', () => {
  const store = createStore({ speaker: fakeSpeaker().speaker });
  store.dispatch({ type: 'explorer/select', index: MAGNITUDES.findIndex((m) => m.id === 'million') });
  store.dispatch({ type: 'explorer/transfer' });
  const s = store.getState();
  assert.equal(s.explorer.open, false);
  assert.equal(s.calc.shown, { type: 'value', value: pow10(6) });
  typeKeys(store, '×1Z=');
  assert.equal(store.getState().calc.shown, { type: 'value', value: pow10(9) }, 'and arithmetic continues');
});

test('explorer transfer can be the second operand', () => {
  const store = createStore({ speaker: fakeSpeaker().speaker });
  typeKeys(store, '5×');
  store.dispatch({ type: 'explorer/select', index: MAGNITUDES.findIndex((m) => m.id === 'googol') });
  store.dispatch({ type: 'explorer/transfer' });
  typeKeys(store, '=');
  assert.equal(store.getState().calc.shown, { type: 'value', value: 5n * pow10(100) });
});

test('pressing a calculator key closes the explorer', () => {
  const store = createStore({ speaker: fakeSpeaker().speaker });
  store.dispatch({ type: 'explorer/open' });
  typeKeys(store, '7');
  assert.equal(store.getState().explorer.open, false);
  assert.equal(store.getState().calc.shown, { type: 'value', value: 7n });
});

test('opening the explorer starts near the calculator number', () => {
  assert.equal(MAGNITUDES[nearestIndex(5n * pow10(9))].id, 'billion');
  assert.equal(MAGNITUDES[nearestIndex(0n)].id, 'thousand');
  assert.equal(MAGNITUDES[nearestIndex(pow10(150))].id, 'googol');
});

test('every magnitude is named consistently with the formatter', () => {
  const required = ['thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion', 'sextillion', 'googol'];
  for (const id of required) assert.ok(MAGNITUDES.some((m) => m.id === id), `missing ${id}`);
  let previous = 0;
  for (const m of MAGNITUDES) {
    assert.ok(m.exponent > previous, `${m.id} is in order`);
    previous = m.exponent;
    const name = nameNumber(pow10(m.exponent)).text;
    assert.ok(name === m.name || name === `one ${m.name}`, `${m.id}: formatter says "${name}"`);
  }
  assert.equal(integerToWords(pow10(3)), 'one thousand');
});

test('speech: phrases split at commas and full stops', () => {
  assert.equal(phrases('one million, two hundred. About three'), ['one million,', 'two hundred.', 'About three']);
});

test('speech: picks a natural English voice', () => {
  const voice = pickEnglishVoice([
    { name: 'Thomas', lang: 'fr-FR' },
    { name: 'Zarvox', lang: 'en-US' },
    { name: 'Daniel', lang: 'en-GB', localService: true },
    { name: 'Samantha', lang: 'en-US', localService: true },
  ]);
  assert.equal(voice?.name, 'Samantha');
  assert.equal(pickEnglishVoice([{ name: 'Milena', lang: 'ru-RU' }]), null);
});

test('speech: voice choice works with Russian system voice names', () => {
  // Names as reported by macOS/iPadOS with a Russian system language.
  const voice = pickEnglishVoice([
    { name: 'Альберт', lang: 'en-US', localService: true },
    { name: 'Плохие новости', lang: 'en-US', localService: true },
    { name: 'Eddy (английский (Соединенные Штаты Америки))', lang: 'en-US', localService: true },
    { name: 'Дэниэл', lang: 'en-GB', localService: true },
    { name: 'Саманта', lang: 'en-US', localService: true },
  ]);
  assert.equal(voice?.name, 'Саманта');
});

test('speech: Apple voice identifiers are understood and enhanced voices preferred', () => {
  const voice = pickEnglishVoice([
    { name: 'Samantha', lang: 'en-US', voiceURI: 'com.apple.voice.compact.en-US.Samantha' },
    { name: 'Ava', lang: 'en-US', voiceURI: 'com.apple.voice.enhanced.en-US.Ava' },
    { name: 'Superstar', lang: 'en-US', voiceURI: 'com.apple.speech.synthesis.voice.Princess' },
  ]);
  assert.equal(voice?.name, 'Ava');
});

test('speech: only novelty or unknown voices → let the system pick its default English voice', () => {
  assert.equal(pickEnglishVoice([
    { name: 'Альберт', lang: 'en-US' },
    { name: 'Пузырьки', lang: 'en-US' },
    { name: 'Rocko (английский (Великобритания))', lang: 'en-GB' },
    { name: 'Whatever', lang: 'en-US', voiceURI: 'com.apple.speech.synthesis.voice.Hysterical' },
    { name: 'Voice 7', lang: 'en-US' },
  ]), null);
});

test('speech: unsupported device fails gracefully', () => {
  const speaker = createWebSpeaker({ synth: undefined, Utterance: undefined, timers: noTimers });
  assert.equal(speaker.supported, false);
  assert.equal(speaker.speak('one'), false);
  speaker.stop();
});

test('speech: web speaker queues phrases in English', () => {
  /** @type {any[]} */
  const queued = [];
  let cancelled = 0;
  const synth = {
    getVoices: () => [{ name: 'Samantha', lang: 'en-US' }],
    speak: (/** @type {any} */ u) => queued.push(u),
    cancel: () => cancelled++,
  };
  class Utterance { constructor(/** @type {string} */ text) { this.text = text; } }
  const speaker = createWebSpeaker({ synth, Utterance, timers: noTimers });
  assert.equal(queued.length, 0, 'creating the speaker says nothing');
  let ended = false;
  assert.equal(speaker.speak('one million, five', () => { ended = true; }), true);
  assert.equal(queued.map((u) => u.text), ['one million,', 'five']);
  assert.equal(queued[0].lang, 'en-US');
  queued[1].onend();
  assert.equal(ended, true);
  speaker.stop();
  assert.ok(cancelled >= 1);
});
