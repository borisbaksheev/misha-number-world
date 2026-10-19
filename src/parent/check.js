// @ts-check
/**
 * Parent offline check (check.html). Reports whether this device has a
 * complete offline copy of the game and which English voices it can use.
 * Speech plays only when the "Test speech" button is tapped.
 */

import { createWebSpeaker, pickEnglishVoice } from '../audio/speech.js';

/** @typedef {'ok' | 'warn' | 'bad' | 'info'} Status */

const ICON = { ok: '✅', warn: '⚠️', bad: '❌', info: 'ℹ️' };
const g = /** @type {any} */ (globalThis);

/** @param {string} id */
const byId = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

/** @param {Status} status @param {string} label @param {string} [detail] */
function row(status, label, detail) {
  const li = document.createElement('li');
  const icon = document.createElement('span');
  icon.className = 'icon';
  icon.textContent = ICON[status];
  const text = document.createElement('span');
  text.className = 'label';
  text.textContent = label;
  li.append(icon, text);
  if (detail) {
    const d = document.createElement('span');
    d.className = 'detail';
    d.textContent = detail;
    li.append(d);
  }
  return li;
}

async function check() {
  const out = byId('results');
  out.replaceChildren();
  /** @type {Status[]} */
  const statuses = [];
  /** @param {Status} status @param {string} label @param {string} [detail] */
  const add = (status, label, detail) => {
    statuses.push(status);
    out.append(row(status, label, detail));
  };

  const build = document.querySelector('meta[name="app-build"]')?.getAttribute('content') || 'dev';
  const expected = /** @type {string[]} */ (JSON.parse(byId('expected-assets').textContent || '[]'));
  add('info', `Game version ${build}`, build === 'dev' ? 'Development copy: offline mode only works in the built version (make build).' : `${expected.length} files belong to this version.`);
  add('info', navigator.onLine ? 'Internet: connected' : 'Internet: offline', navigator.onLine ? 'To test offline, turn on Airplane Mode and open the game from its Home Screen icon.' : 'Good: this is an offline test.');

  const standalone = g.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  add(standalone ? 'ok' : 'warn', standalone ? 'Opened from the Home Screen icon' : 'Opened in a Safari tab',
    standalone ? undefined : 'The Home Screen app keeps its own offline copy. Install and check from the Home Screen icon.');

  if (!window.isSecureContext) {
    add('bad', 'Not a secure (HTTPS) address', 'iPadOS only allows offline mode for HTTPS addresses. See docs/IPAD-OFFLINE.md.');
  }
  if (!('serviceWorker' in navigator)) {
    add('bad', 'Offline mode is not available here', 'This browser has no service workers (HTTPS is required).');
    return finish(statuses);
  }

  const reg = await navigator.serviceWorker.getRegistration();
  const worker = reg && (reg.active || reg.waiting || reg.installing);
  if (!reg || !worker) {
    add('bad', 'Offline mode is not installed yet', 'Open the game once while online, wait 10 seconds, then tap "Check again".');
  } else if (reg.active) {
    add('ok', 'Offline helper is installed');
  } else {
    add('warn', `Offline helper is ${worker.state}`, 'Wait a few seconds, then tap "Check again".');
  }
  if (reg?.active && !navigator.serviceWorker.controller) {
    add('warn', 'This page is not using the offline copy yet', 'Close the game completely (swipe it away) and open it again.');
  }

  const prefix = reg ? `number-world:${reg.scope}:` : 'number-world';
  const keys = (await caches.keys()).filter((k) => k.startsWith(prefix));
  const want = `number-world:${reg?.scope}:${build}`;
  if (!keys.length) {
    add('bad', 'No offline copy saved');
  } else {
    const name = keys.includes(want) ? want : keys[keys.length - 1];
    const cache = await caches.open(name);
    const missing = [];
    for (const url of expected) if (!(await cache.match(url, { ignoreSearch: true }))) missing.push(url);
    if (build !== 'dev' && !keys.includes(want)) add('warn', 'Saved copy is a different version', `Saved: ${keys.map((k) => k.split(':').pop()).join(', ')}. Open the game online once to update.`);
    if (missing.length) add('bad', `${missing.length} of ${expected.length} files missing from the offline copy`, missing.join(', '));
    else if (expected.length) add('ok', `All ${expected.length} game files are saved for offline use`);
  }

  if (navigator.storage?.persisted) {
    const kept = await navigator.storage.persisted();
    add(kept ? 'ok' : 'warn', kept ? 'iPad will keep the offline copy' : 'Offline copy is not marked as permanent',
      kept ? undefined : 'Usually fine for Home Screen apps. Tap "Keep offline copy"; Safari decides by itself.');
  }
  if (navigator.storage?.estimate) {
    const { usage = 0 } = await navigator.storage.estimate();
    add('info', `Storage used: ${(usage / 1024).toFixed(0)} KB`);
  }
  finish(statuses);
}

/** @param {Status[]} statuses */
function finish(statuses) {
  const verdict = byId('verdict');
  const bad = statuses.includes('bad');
  const warn = statuses.includes('warn');
  verdict.className = `verdict ${bad ? 'bad' : warn ? 'warn' : 'ok'}`;
  verdict.textContent = bad ? 'Not ready for offline use yet' : warn ? 'Almost ready: see the notes below' : 'Ready to play offline';
}

function listVoices() {
  const out = byId('voices');
  const synth = g.speechSynthesis;
  if (!synth || !g.SpeechSynthesisUtterance) {
    out.replaceChildren(row('bad', 'Speech is not available in this browser', 'The game still shows every number name in writing.'));
    return;
  }
  /** @type {{ name: string, lang: string, localService: boolean, voiceURI?: string }[]} */
  const voices = (synth.getVoices() || []).filter((/** @type {any} */ v) => /^en([-_]|$)/i.test(v.lang));
  if (!voices.length) {
    out.replaceChildren(row('warn', 'No English voices reported yet', 'Voices can load late. Tap "Check again". If still empty, add one in Settings → Accessibility → Spoken Content → Voices → English.'));
    return;
  }
  const chosen = pickEnglishVoice(voices);
  const rows = [];
  if (chosen) {
    rows.push(row(chosen.localService ? 'ok' : 'warn', `Game voice: ${chosen.name} (${chosen.lang})`,
      chosen.localService ? 'Installed on this iPad: should work without internet.' : 'Not marked as on-device: may need internet.'));
  } else {
    rows.push(row('warn', "Game voice: the iPad's default English voice",
      'No known natural English voice was listed. For a clearer voice: Settings → Accessibility → Spoken Content → Voices → English → download Samantha or Ava (Enhanced).'));
  }
  for (const v of voices.slice(0, 30)) {
    if (v === chosen) continue;
    rows.push(row('info', `${v.name} (${v.lang})`, v.localService ? 'on this iPad' : 'network voice'));
  }
  out.replaceChildren(...rows);
}

const speaker = createWebSpeaker();
byId('speak').addEventListener('click', () => {
  if (!speaker.speak('Hello Misha. One googol. Two hundred sixty-two thousand, one hundred forty-four.')) {
    alert('Speech could not start on this device.');
  }
});
byId('recheck').addEventListener('click', () => {
  check();
  listVoices();
});
byId('persist').addEventListener('click', async () => {
  const granted = await navigator.storage?.persist?.();
  alert(granted ? 'Safari will keep the offline copy.' : 'Safari did not confirm. The Home Screen app usually keeps its copy anyway.');
  check();
});

check().catch((e) => byId('verdict').replaceChildren(`Check failed: ${e}`));
listVoices();
g.speechSynthesis?.addEventListener?.('voiceschanged', listVoices);
