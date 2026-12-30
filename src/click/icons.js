// @ts-check
/** Inline icons for Click World (same drawing style as ui/dom.js). */

const svg = (/** @type {string} */ body) => `<svg viewBox="0 0 48 48" aria-hidden="true">${body}</svg>`;
const line = 'fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"';

export const CW_ICONS = {
  calculator: svg(`<rect x="9" y="5" width="30" height="38" rx="7" ${line}/><path d="M17 14h14" ${line}/><g fill="currentColor"><circle cx="17" cy="24" r="2.7"/><circle cx="24" cy="24" r="2.7"/><circle cx="31" cy="24" r="2.7"/><circle cx="17" cy="33" r="2.7"/><circle cx="24" cy="33" r="2.7"/><circle cx="31" cy="33" r="2.7"/></g>`),
  burst: svg(`<circle cx="24" cy="24" r="18" ${line}/><circle cx="24" cy="24" r="11" fill="currentColor"/>`),
  builders: svg('<rect x="7" y="25" width="16" height="16" rx="4.5" fill="#ff6b6b"/><rect x="25" y="25" width="16" height="16" rx="4.5" fill="#ffcc52"/><rect x="7" y="7" width="16" height="16" rx="4.5" fill="#33c7d6"/><rect x="25" y="7" width="16" height="16" rx="4.5" fill="#8080f7"/>'),
  counter: svg(`<rect x="4" y="12" width="40" height="24" rx="6" ${line}/><path d="M17.5 12v24M30.5 12v24" stroke="currentColor" stroke-width="3"/><path d="M9 24h4M22 24h4M35 24h4" ${line}/>`),
  soundOn: svg(`<path d="M8 18h7l10-8v28l-10-8H8z" fill="currentColor" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="M32 18a8 8 0 0 1 0 12M37 13a15 15 0 0 1 0 22" ${line}/>`),
  soundOff: svg(`<path d="M8 18h7l10-8v28l-10-8H8z" fill="currentColor" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="M33 19l10 10M43 19L33 29" ${line}/>`),
  settings: svg(`<path d="M8 14h15M35 14h5M8 34h5M25 34h15" ${line}/><circle cx="29" cy="14" r="5.5" ${line}/><circle cx="19" cy="34" r="5.5" ${line}/>`),
  close: svg(`<path d="M14 14l20 20M34 14L14 34" ${line}/>`),
  plus: svg('<path d="M24 9v30M9 24h30" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>'),
  minus: svg('<path d="M9 24h30" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>'),
  shutter: svg(`<rect x="5" y="13" width="38" height="27" rx="7" ${line}/><path d="M17 13l3-5h8l3 5" ${line}/><circle cx="24" cy="26" r="7" ${line}/>`),
  keyboard: svg(`<rect x="8" y="8" width="32" height="32" rx="8" ${line}/><rect x="15" y="13" width="18" height="17" rx="4" fill="currentColor"/>`),
  block: svg(`<rect x="7" y="19" width="34" height="21" rx="4" ${line}/><path d="M13 19v-6h8v6M27 19v-6h8v6" ${line}/>`),
  rotary: svg(`<circle cx="24" cy="24" r="18" ${line}/><circle cx="24" cy="24" r="4" fill="currentColor"/><g fill="currentColor"><circle cx="24" cy="12.5" r="2.7"/><circle cx="33" cy="17" r="2.7"/><circle cx="35.5" cy="26" r="2.7"/><circle cx="15" cy="17" r="2.7"/><circle cx="12.5" cy="26" r="2.7"/><circle cx="17" cy="33.5" r="2.7"/></g>`),
  calm: svg(`<path d="M5 19c5-6 9-6 14 0s9 6 14 0 7-5 10-3M5 32c5-6 9-6 14 0s9 6 14 0 7-5 10-3" ${line}/>`),
};
