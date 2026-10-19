// @ts-check
/**
 * English speech playback behind a small "speaker" interface:
 *   { supported, speak(text, onEnd) → boolean, stop() }
 * The app only calls speak() from the speaker button's tap handler. Replace
 * this module with recorded audio later without touching number formatting.
 *
 * iPad Safari notes: speak() must start inside the tap handler (it does), voices
 * load asynchronously, and long text is split into phrases so playback is not
 * cut off. Utterances are kept referenced until they finish.
 */

/**
 * @typedef {{
 *   supported: boolean,
 *   speak: (text: string, onEnd?: () => void) => boolean,
 *   stop: () => void,
 * }} Speaker
 */

// Apple's novelty voices (English and Russian system names); never use these.
const NOVELTY = new RegExp([
  'albert', 'bad ?news', 'bahh', 'bells', 'boing', 'bubbles', 'cellos', 'good ?news', 'jester', 'organ',
  'superstar', 'trinoids?', 'whisper', 'wobble', 'zarvox', 'junior', 'ralph', 'fred', 'kathy',
  'альберт', 'бах', 'виолончел', 'воббл', 'джуниор', 'зарвокс', 'колокольч', 'кэти', 'орган',
  'плохие новости', 'хорошие новости', 'прыг-скок', 'пузырьк', 'ральф', 'суперзвезд', 'триноид',
  'фред', 'шепот', 'шёпот', 'шутник',
].join('|'), 'i');
// Cartoonish "Eloquence" voices: allowed only when nothing better exists.
const ELOQUENCE = /eloquence|\b(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b|эдди|фло|бабушк|дедушк|рокко|сэнди|шелли/i;
// Natural voices, best first. System names may be translated, so both spellings are listed.
const PREFERRED = [
  ['samantha', 'саманта'], ['ava', 'ава'], ['allison', 'эллисон'], ['susan', 'сьюзан'], ['zoe', 'зои'],
  ['nicky', 'никки'], ['evan', 'эван'], ['tom', 'том'], ['alex', 'алекс'], ['nathan', 'натан'],
  ['daniel', 'дэниэл'], ['kate', 'кейт'], ['serena', 'серена'], ['karen', 'карен'], ['moira', 'мойра'],
  ['tessa', 'тесса'], ['google us english'],
];

/** @typedef {{ name: string, lang: string, localService?: boolean, voiceURI?: string }} VoiceInfo */

/**
 * Picks a natural-sounding English voice from what the device offers, using
 * both the (possibly translated) name and Apple's voice identifier
 * (e.g. com.apple.voice.enhanced.en-US.Samantha). Returns null when no known
 * natural voice exists: the caller then sets only lang = "en-US" and the
 * system uses its default English voice, which is never a novelty voice.
 * @template {VoiceInfo} V
 * @param {ReadonlyArray<V>} voices
 * @returns {V | null}
 */
export function pickEnglishVoice(voices) {
  /** @param {VoiceInfo} v */
  const label = (v) => `${v.name} ${v.voiceURI ?? ''}`.toLowerCase();
  /** @param {VoiceInfo} v */
  const rank = (v) => {
    const words = label(v).split(/[^a-zа-яё]+/i);
    return PREFERRED.findIndex((names) => names.some((n) => (n.includes(' ') ? label(v).includes(n) : words.includes(n))));
  };
  const english = voices.filter((v) => /^en([-_]|$)/i.test(v.lang) && !NOVELTY.test(label(v)) && !/speech\.synthesis\.voice/i.test(v.voiceURI ?? ''));
  const natural = english.filter((v) => rank(v) >= 0 && !ELOQUENCE.test(label(v)));
  if (!natural.length) return null;
  /** @param {VoiceInfo} v */
  const score = (v) => {
    let s = 0;
    if (/^en[-_]us/i.test(v.lang)) s += 4;
    else if (/^en[-_]gb/i.test(v.lang)) s += 3;
    if (/premium|enhanced|улучш|высок/i.test(label(v))) s += 3;
    s += 2 * (1 - rank(v) / PREFERRED.length);
    if (v.localService) s += 1;
    return s;
  };
  return natural.slice().sort((a, b) => score(b) - score(a))[0];
}

/**
 * Splits speech into short phrases at commas and full stops.
 * @param {string} text
 */
export function phrases(text) {
  return text
    .replace(/([,.!?])\s+/g, '$1\n')
    .split('\n')
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * Web Speech API speaker. Dependencies are injectable for tests.
 * @param {{ synth?: any, Utterance?: any, lang?: string, rate?: number,
 *   timers?: { set: (fn: () => void, ms: number) => any, clear: (id: any) => void } }} [options]
 * @returns {Speaker}
 */
export function createWebSpeaker(options = {}) {
  const g = /** @type {any} */ (globalThis);
  const synth = 'synth' in options ? options.synth : g.speechSynthesis;
  const Utterance = 'Utterance' in options ? options.Utterance : g.SpeechSynthesisUtterance;
  const lang = options.lang ?? 'en-US';
  const rate = options.rate ?? 0.9;
  const supported = Boolean(synth && typeof synth.speak === 'function' && Utterance);
  const timers = options.timers ?? {
    set: (/** @type {() => void} */ fn, /** @type {number} */ ms) => setTimeout(fn, ms),
    clear: (/** @type {any} */ id) => clearTimeout(id),
  };

  /** @type {any} */
  let voice = null;
  /** @type {any[]} */
  let queue = [];
  let session = 0;
  /** @type {any} */
  let watchdog;

  const refreshVoice = () => {
    try {
      voice = pickEnglishVoice(synth.getVoices() || []);
    } catch {
      voice = null;
    }
  };
  if (supported) {
    refreshVoice();
    try {
      synth.addEventListener?.('voiceschanged', refreshVoice);
    } catch {
      /* older engines: keep the default voice */
    }
  }

  function stop() {
    session++;
    queue = [];
    timers.clear(watchdog);
    if (!supported) return;
    try {
      synth.cancel();
    } catch {
      /* nothing to stop */
    }
  }

  /** @param {string} text @param {() => void} [onEnd] */
  function speak(text, onEnd) {
    if (!supported || !text) return false;
    stop();
    const mine = ++session;
    const done = () => {
      if (mine !== session) return;
      timers.clear(watchdog);
      queue = [];
      onEnd?.();
    };
    try {
      if (!voice) refreshVoice();
      const parts = phrases(text);
      queue = parts.map((part, i) => {
        const u = new Utterance(part);
        u.lang = voice?.lang || lang;
        if (voice) u.voice = voice;
        u.rate = rate;
        u.pitch = 1.05;
        if (i === parts.length - 1) u.onend = done;
        u.onerror = done;
        return u;
      });
      for (const u of queue) synth.speak(u);
      // Some engines never fire onend; release the speaking state anyway.
      const words = text.split(/\s+/).length;
      watchdog = timers.set(done, 4000 + words * 600);
      return true;
    } catch {
      done();
      return false;
    }
  }

  return { supported, speak, stop };
}
