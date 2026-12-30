// @ts-check
/**
 * Click World: its own screen on top of the calculator. This file owns the
 * shared number, the buttons, the settings and the single frame loop; the three
 * modes only show the number. Nothing runs and no sound system exists until the
 * parent or child taps the Click World button.
 */

import { h } from '../ui/dom.js';
import { createBurst } from './burst.js';
import { createClickAudio } from './clickAudio.js';
import { holdButton } from './holdButton.js';
import { CW_ICONS } from './icons.js';
import { load, MAX, MIN, save, SOUNDS, SPEEDS, VOLUMES } from './settings.js';
import { createBurstCamera } from './modes/burstCamera.js';
import { createNumberBuilders } from './modes/numberBuilders.js';
import { createMechanicalCounter } from './modes/mechanicalCounter.js';

export const RESET_HOLD_MS = 1000;
const SAVE_EVERY_MS = 1500;
const MODE_INFO = [
  { id: 'burst', name: 'Burst Camera', create: createBurstCamera },
  { id: 'builders', name: 'Number Builders', create: createNumberBuilders },
  { id: 'counter', name: 'Mechanical Counter', create: createMechanicalCounter },
];
/** @type {Record<string, [string, keyof typeof CW_ICONS]>} */
const SOUND_INFO = {
  shutter: ['Camera', 'shutter'], counter: ['Counter', 'counter'], keyboard: ['Keyboard', 'keyboard'],
  block: ['Blocks', 'block'], rotary: ['Rotary', 'rotary'],
};

/** Colour behind the iPad status bar. @type {Record<string, string>} */
const THEME = { burst: '#1c1e27', builders: '#c1e4ff', counter: '#f3e2c4' };

/** @param {string} cls @param {string} label @param {string} [html] */
function button(cls, label, html = '') {
  const b = h('button', { type: 'button', class: cls, 'aria-label': label });
  b.innerHTML = html;
  return b;
}

/**
 * @param {{
 *   app: HTMLElement, onOpen?: () => void,
 *   storage?: Storage | null, audio?: ReturnType<typeof createClickAudio>,
 * }} deps
 */
export function createClickWorld({ app, onOpen, storage = safeStorage(), audio = createClickAudio() }) {
  const prefersCalm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const settings = load(storage, prefersCalm);
  const calm = () => settings.calm;
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const appTheme = themeMeta?.getAttribute('content') ?? '';

  // ---- Page ----------------------------------------------------------------

  const home = button('cw-icon cw-home', 'Calculator', CW_ICONS.calculator);
  const tabs = MODE_INFO.map((m) => button('cw-tab', m.name, CW_ICONS[/** @type {'burst'} */ (m.id)]));
  const mute = button('cw-icon cw-mute', 'Sound');
  const gear = button('cw-icon cw-gear', 'Settings', CW_ICONS.settings);
  const stage = h('div', { class: 'cw-stage' });
  const speeds = SPEEDS.map((s) => {
    const b = button('cw-speed', `${s} clicks per second`);
    b.textContent = String(s);
    return b;
  });
  const minus = button('cw-minus', 'Minus one', CW_ICONS.minus);
  const plus = button('cw-plus', 'Plus one', `<span class="cw-plus-face">${CW_ICONS.plus}</span>`);
  const reset = button('cw-reset', 'Hold to go back to zero',
    '<svg class="cw-ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45"/></svg><span>0</span>');
  const sounds = SOUNDS.map((s) => button('cw-sound', SOUND_INFO[s][0], `${CW_ICONS[SOUND_INFO[s][1]]}<span>${SOUND_INFO[s][0]}</span>`));
  const volumes = VOLUMES.map((_, i) => button('cw-volume', `Volume ${i + 1} of ${VOLUMES.length}`, `<i style="height:${24 + i * 19}%"></i>`));
  const calmBtn = button('cw-calm', 'Calm movement', `${CW_ICONS.calm}<span>Calm</span><i class="cw-switch"></i>`);
  const closePanel = button('cw-icon cw-panel-close', 'Close settings', CW_ICONS.close);
  const panel = h('div', { class: 'cw-panel', role: 'group', 'aria-label': 'Settings', hidden: '' }, [
    closePanel,
    h('div', { class: 'cw-sounds' }, sounds),
    h('div', { class: 'cw-volumes' }, volumes),
    calmBtn,
  ]);
  const root = h('section', { class: 'cw', id: 'click-world', 'aria-label': 'Click World', hidden: '' }, [
    h('header', { class: 'cw-bar' }, [home, h('div', { class: 'cw-tabs' }, tabs), h('div', { class: 'cw-tools' }, [mute, gear])]),
    stage,
    h('div', { class: 'cw-side' }, [
      h('div', { class: 'cw-speeds', role: 'group', 'aria-label': 'Speed' }, speeds),
      h('div', { class: 'cw-controls' }, [minus, plus, reset]),
    ]),
    panel,
  ]);
  document.body.append(root);

  /** @type {Record<string, any>} */
  const made = {};
  const mode = () => made[settings.mode];
  let open = false;
  let lastSave = 0;

  // ---- Counting --------------------------------------------------------------

  const burst = createBurst({
    sound: audio,
    perfNow: () => performance.now() / 1000,
    min: MIN,
    max: MAX,
    getValue: () => settings.value,
    commit(value, { rate, direction }) {
      settings.value = value;
      mode().setValue(value, { rate, direction });
      try {
        if (!settings.muted && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(7); // not available on iPhone or iPad
      } catch { /* optional */ }
      const t = performance.now();
      if (t - lastSave > SAVE_EVERY_MS) store();
    },
    onLimit(direction) { (direction > 0 ? plus : minus).classList.add('at-end'); },
  });

  function store() {
    lastSave = performance.now();
    save(storage, settings);
  }

  /** @type {HTMLElement | null} */
  let owner = null;
  const holds = /** @type {[HTMLElement, 1 | -1][]} */ ([[plus, 1], [minus, -1]]).map(([el, direction]) =>
    holdButton(el, {
      down() { startCounting(el, direction); },
      up() { if (owner === el) stopCounting(); },
      click() {
        startCounting(el, direction);
        stopCounting();
      },
    }));

  /** @param {HTMLElement} el @param {1 | -1} direction */
  function startCounting(el, direction) {
    if (!open || document.hidden) return;
    cancelReset();
    if (owner && owner !== el) owner.classList.remove('down');
    owner = el;
    el.classList.remove('at-end');
    el.classList.add('down');
    burst.press(direction, settings.speed);
  }

  function stopCounting() {
    burst.release();
    owner = null;
    for (const el of [plus, minus]) el.classList.remove('down', 'at-end');
    store();
  }

  /** Every way the app can lose the child's finger ends here. */
  function stopEverything() {
    cancelReset();
    for (const hold of holds) hold.reset();
    if (owner || burst.isActive()) stopCounting();
  }

  // ---- Reset: a full second of holding, so it never happens by accident ------

  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let resetTimer;
  function cancelReset() {
    clearTimeout(resetTimer);
    reset.classList.remove('holding');
  }
  function goToZero() {
    cancelReset();
    settings.value = 0;
    mode().setValue(0, { jump: true });
    reset.classList.add('done');
    setTimeout(() => reset.classList.remove('done'), 300);
    store();
  }
  reset.style.setProperty('--hold', `${RESET_HOLD_MS}ms`);
  holds.push(holdButton(reset, {
    down() {
      if (owner) stopCounting();
      reset.classList.add('holding');
      resetTimer = setTimeout(goToZero, RESET_HOLD_MS);
    },
    up: cancelReset,
  }));

  // ---- Settings ----------------------------------------------------------------

  /** @param {HTMLElement[]} list @param {number} index */
  function choose(list, index) {
    list.forEach((b, i) => {
      b.classList.toggle('on', i === index);
      b.setAttribute('aria-pressed', String(i === index));
    });
  }

  function render() {
    root.dataset.mode = settings.mode;
    if (open) themeMeta?.setAttribute('content', THEME[settings.mode]);
    root.classList.toggle('calm', settings.calm);
    choose(tabs, MODE_INFO.findIndex((m) => m.id === settings.mode));
    choose(speeds, SPEEDS.indexOf(settings.speed));
    choose(sounds, SOUNDS.indexOf(settings.sound));
    volumes.forEach((b, i) => {
      b.classList.toggle('on', VOLUMES[i] <= settings.volume);
      b.setAttribute('aria-pressed', String(VOLUMES[i] === settings.volume));
    });
    calmBtn.classList.toggle('on', settings.calm);
    calmBtn.setAttribute('aria-pressed', String(settings.calm));
    mute.innerHTML = settings.muted ? CW_ICONS.soundOff : CW_ICONS.soundOn;
    mute.classList.toggle('off', settings.muted);
    mute.setAttribute('aria-pressed', String(!settings.muted));
    audio.setSound(settings.sound);
    audio.setLevel(settings.volume, settings.muted);
  }

  /** @param {Partial<import('./settings.js').ClickSettings>} change */
  function update(change) {
    stopEverything();
    Object.assign(settings, change);
    render();
    store();
  }

  function showMode() {
    const info = /** @type {typeof MODE_INFO[number]} */ (MODE_INFO.find((m) => m.id === settings.mode));
    if (!made[info.id]) {
      made[info.id] = info.create({ calm });
      stage.append(made[info.id].el);
    }
    for (const id of Object.keys(made)) made[id].el.hidden = id !== info.id;
    mode().resize();
    mode().show();
    mode().setValue(settings.value, { jump: true });
  }

  tabs.forEach((b, i) => b.addEventListener('click', () => {
    if (settings.mode === MODE_INFO[i].id) return;
    update({ mode: MODE_INFO[i].id });
    showMode();
  }));
  speeds.forEach((b, i) => b.addEventListener('click', () => update({ speed: SPEEDS[i] })));
  sounds.forEach((b, i) => b.addEventListener('click', () => update({ sound: SOUNDS[i] })));
  volumes.forEach((b, i) => b.addEventListener('click', () => update({ volume: VOLUMES[i], muted: false })));
  calmBtn.addEventListener('click', () => update({ calm: !settings.calm }));
  mute.addEventListener('click', () => update({ muted: !settings.muted }));
  const togglePanel = (/** @type {boolean} */ show) => {
    stopEverything();
    panel.hidden = !show;
    gear.setAttribute('aria-expanded', String(show));
  };
  gear.addEventListener('click', () => togglePanel(panel.hidden));
  closePanel.addEventListener('click', () => togglePanel(false));

  // ---- Frame loop --------------------------------------------------------------

  let frameId = 0;
  /** @type {ReturnType<typeof setInterval> | undefined} */
  let ticker;
  let lastFrame = 0;
  /** @param {number} t */
  function frame(t) {
    if (!open) return;
    frameId = requestAnimationFrame(frame);
    const dt = lastFrame ? Math.min(0.1, (t - lastFrame) / 1000) : 1 / 60;
    lastFrame = t;
    burst.pump();
    mode().draw(dt);
  }

  // ---- Opening and closing -----------------------------------------------------

  function openWorld() {
    if (open) return;
    audio.wake(); // inside the tap: iOS allows sound only from here
    onOpen?.();
    open = true;
    root.hidden = false;
    app.hidden = true;
    document.documentElement.classList.add('cw-open');
    render();
    showMode();
    lastFrame = 0;
    frameId = requestAnimationFrame(frame);
    // Keeps the click schedule filled even when a frame is late.
    ticker = setInterval(() => burst.pump(), 25);
    home.focus({ preventScroll: true });
  }

  function closeWorld() {
    if (!open) return;
    stopEverything();
    store();
    open = false;
    cancelAnimationFrame(frameId);
    clearInterval(ticker);
    audio.sleep();
    panel.hidden = true;
    root.hidden = true;
    app.hidden = false;
    themeMeta?.setAttribute('content', appTheme);
    document.documentElement.classList.remove('cw-open');
    dispatchEvent(new Event('resize')); // the calculator refits if the iPad was turned
  }
  home.addEventListener('click', closeWorld);

  // ---- Interruptions -------------------------------------------------------------

  document.addEventListener('visibilitychange', () => {
    if (!open) return;
    stopEverything();
    if (document.hidden) {
      store();
      audio.sleep();
    } else {
      lastFrame = 0;
      audio.wake();
    }
  });
  addEventListener('blur', () => { if (open) stopEverything(); });
  addEventListener('pagehide', () => {
    if (!open) return;
    stopEverything();
    store();
  });
  // If iOS paused the audio (a call, Siri), the next touch brings it back.
  for (const type of ['pointerup', 'touchend']) root.addEventListener(type, () => { if (open) audio.wake(); }, { passive: true });
  for (const type of ['contextmenu', 'selectstart', 'dragstart']) root.addEventListener(type, (e) => e.preventDefault());
  root.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  addEventListener('resize', () => { if (open) mode().resize(); });

  // ---- Keyboard (desktop): Space/↑ plus, ↓ minus, Escape back -----------------------

  /** @type {string | null} */
  let heldKey = null;
  addEventListener('keydown', (e) => {
    if (!open) return;
    e.stopPropagation(); // the calculator must not type while it is hidden
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape') {
      if (panel.hidden) closeWorld();
      else togglePanel(false);
      return;
    }
    const onButton = /** @type {HTMLElement} */ (e.target).closest?.('button');
    const isPlus = e.key === 'ArrowUp' || e.key === '+' || (e.key === ' ' && (!onButton || onButton === plus || onButton === home));
    const isMinus = e.key === 'ArrowDown' || e.key === '-' || (e.key === ' ' && onButton === minus);
    if (!isPlus && !isMinus) return;
    e.preventDefault();
    if (e.repeat) return;
    heldKey = e.key;
    startCounting(isPlus ? plus : minus, isPlus ? 1 : -1);
  }, true);
  addEventListener('keyup', (e) => {
    if (!open || e.key !== heldKey) return;
    e.preventDefault();
    heldKey = null;
    stopCounting();
  }, true);

  return {
    open: openWorld,
    close: closeWorld,
    isOpen: () => open,
    root,
    settings,
    burst,
    audio,
    mode,
  };
}

function safeStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
