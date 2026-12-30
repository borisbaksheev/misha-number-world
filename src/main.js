// @ts-check
/** Entry point: builds the speaker and store, mounts the UI, enables offline. */

import { createWebSpeaker } from './audio/speech.js';
import { createStore } from './app/store.js';
import { mountApp } from './ui/app.js';
import { onLongHold } from './ui/parentCheck.js';

const speaker = createWebSpeaker();
const store = createStore({ speaker });
mountApp({ store, speaker });

// Pause speech when the app is hidden (iPad home button, app switcher).
document.addEventListener('visibilitychange', () => {
  if (document.hidden && store.getState().speaking) store.dispatch({ type: 'speak' });
});

// Parents: hold the calculator display for 3 seconds to open the offline check.
const display = document.querySelector('.display');
if (display) onLongHold(/** @type {HTMLElement} */ (display), () => location.assign('./check.html'));

// Click World is a separate screen, loaded in the background on its own: if it
// ever failed to load, the calculator would not notice. It is ready before the
// tap because iOS only allows sound that starts inside the tap itself.
const clickButton = document.getElementById('click-world-open');
if (clickButton) {
  clickButton.hidden = true;
  import('./click/clickWorld.js')
    .then(({ createClickWorld }) => {
      const world = createClickWorld({
        app: /** @type {HTMLElement} */ (document.getElementById('app')),
        onOpen: () => { if (store.getState().speaking) store.dispatch({ type: 'speak' }); },
      });
      clickButton.addEventListener('click', world.open);
      clickButton.hidden = false;
    })
    .catch((error) => console.warn('Click World is not available', error));
}

// Offline support only in the production build (dev builds say "dev"), and
// only where browsers allow service workers (HTTPS or localhost).
const build = document.querySelector('meta[name="app-build"]')?.getAttribute('content');
if (build && build !== 'dev' && 'serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {
    /* offline support is optional */
  });
  // Ask the browser to keep the offline copy even when storage runs low.
  // Safari decides silently; there is no prompt.
  navigator.storage?.persist?.().catch(() => {});
}
