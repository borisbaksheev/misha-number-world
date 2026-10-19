// @ts-check
/** Small DOM helpers and inline icons (no external assets). */

/**
 * @param {string} tag
 * @param {Record<string, string> | null} [attrs]
 * @param {(Node | string | null | undefined | false)[]} [children]
 */
export function h(tag, attrs = null, children = []) {
  const node = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  for (const c of children) if (c) node.append(c);
  return node;
}

/** @param {string} id */
export function byId(id) {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing #${id}`);
  return node;
}

/** Restarts a CSS animation class even if it is already applied. @param {Element} node @param {string} cls */
export function replay(node, cls) {
  node.classList.remove(cls);
  void (/** @type {HTMLElement} */ (node).offsetWidth);
  node.classList.add(cls);
}

/** "10" + "⁶" as HTML-free nodes: 10<sup>6</sup>. @param {string | number} base @param {number} exponent */
export function power(base, exponent) {
  return h('span', { class: 'pow' }, [String(base), h('sup', null, [String(exponent)])]);
}

export const ICONS = {
  speaker: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 18h7l10-8v28l-10-8H8z" fill="currentColor" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path class="wave w1" d="M31 18a8 8 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/><path class="wave w2" d="M35.5 13a15 15 0 0 1 0 22" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg>`,
  muted: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 18h7l10-8v28l-10-8H8z" fill="currentColor" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="M32 19l10 10M42 19L32 29" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg>`,
  back: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M17 11h20a5 5 0 0 1 5 5v16a5 5 0 0 1-5 5H17L5 24z" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round"/><path d="M22 19l10 10M32 19L22 29" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg>`,
  blocks: `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="6" y="26" width="14" height="14" rx="2.5" fill="#ef4136"/><rect x="20" y="26" width="14" height="14" rx="2.5" fill="#f7931e"/><rect x="20" y="12" width="14" height="14" rx="2.5" fill="#fbcf1a"/><rect x="34" y="26" width="10" height="14" rx="2.5" fill="#3dbb4f"/><rect x="34" y="12" width="10" height="14" rx="2.5" fill="#29b6e8"/><rect x="34" y="2" width="10" height="10" rx="2.5" fill="#5d5fd6"/></svg>`,
  close: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M14 14l20 20M34 14L14 34" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>`,
  prev: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M29 12L17 24l12 12" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  next: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M19 12l12 12-12 12" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  arrow: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 24h30M27 13l11 11-11 11" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  expand: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M28 8h12v12M20 40H8V28M40 8L27 21M8 40l13-13" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
};
