// @ts-check
/**
 * Renders a BlockScene as SVG: soft 3D blocks in oblique projection with a
 * friendly face. Rendering only; layout lives in blockModel.js.
 */

import { DEPTH } from './blockModel.js';

const NS = 'http://www.w3.org/2000/svg';
const INK = '#2a2440';

/** @typedef {import('./blockModel.js').BlockScene} BlockScene */
/** @typedef {import('./blockModel.js').Piece} Piece */
/** @typedef {import('./blockModel.js').Region} Region */
/** @typedef {'smile' | 'happy' | 'wow' | 'curious'} Expression */

/**
 * @param {string} tag
 * @param {Record<string, string | number>} [attrs]
 * @param {Element[]} [children]
 */
function el(tag, attrs = {}, children = []) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  for (const c of children) node.appendChild(c);
  return node;
}

/** Mixes a #rrggbb colour toward white (t > 0) or black (t < 0). @param {string} hex @param {number} t */
export function shade(hex, t) {
  const n = parseInt(hex.slice(1), 16);
  const target = t > 0 ? 255 : 0;
  const k = Math.abs(t);
  const ch = (/** @type {number} */ c) => Math.round(c + (target - c) * k);
  const r = ch((n >> 16) & 255);
  const g = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** @param {number[][]} pts */
const points = (pts) => pts.map(([x, y]) => `${round(x)},${round(y)}`).join(' ');
/** @param {number} v */
const round = (v) => Math.round(v * 1000) / 1000;

let uid = 0;

/**
 * @param {BlockScene} scene
 * @param {{ expression?: Expression, padding?: number }} [options]
 * @returns {SVGSVGElement}
 */
export function renderScene(scene, options = {}) {
  const pad = options.padding ?? 0.5;
  const { minX, minY, maxX, maxY } = scene.bbox;
  const vb = [minX - pad, minY - pad, maxX - minX + pad * 2, maxY - minY + pad * 1.2];
  const id = `b${++uid}`;

  const svg = /** @type {SVGSVGElement} */ (el('svg', {
    viewBox: vb.map(round).join(' '),
    'aria-hidden': 'true',
    class: 'blocks-svg',
  }));
  svg.dataset.width = String(vb[2]);
  svg.dataset.height = String(vb[3]);

  svg.appendChild(el('defs', {}, [
    el('linearGradient', { id: `${id}-gloss`, x1: 0, y1: 0, x2: 0.6, y2: 1 }, [
      el('stop', { offset: 0, 'stop-color': '#fff', 'stop-opacity': 0.45 }),
      el('stop', { offset: 0.55, 'stop-color': '#fff', 'stop-opacity': 0 }),
    ]),
    // Ten-by-ten texture: each textured block is itself made of smaller cubes.
    el('pattern', { id: `${id}-fine`, patternUnits: 'userSpaceOnUse', width: 0.1, height: 0.1 }, [
      el('path', { d: 'M0.1 0H0V0.1', fill: 'none', stroke: INK, 'stroke-opacity': 0.22, 'stroke-width': 0.012 }),
    ]),
  ]));

  // Soft ground shadow.
  svg.appendChild(el('ellipse', {
    class: 'ground', cx: round((minX + maxX) / 2), cy: 0.1, rx: round((maxX - minX) / 2 + 0.2), ry: round(Math.min(0.5, 0.12 + (maxY - minY) * 0.02)),
    fill: INK, 'fill-opacity': 0.12,
  }));

  const body = el('g', { class: 'body' });
  for (const p of scene.pieces) body.appendChild(drawPiece(p, id));
  if (scene.minus) {
    const m = scene.minus;
    body.appendChild(el('rect', { x: m.x, y: m.top, width: m.w, height: m.h, rx: m.h / 2, fill: INK, 'fill-opacity': 0.75 }));
  }
  const face = el('g', { class: 'face' });
  drawFace(face, scene.face, options.expression ?? 'smile');
  body.appendChild(face);
  svg.appendChild(body);
  return svg;
}

/** @param {Piece} p @param {string} id */
function drawPiece(p, id) {
  const k = p.d * DEPTH;
  const { x, y, w, h } = p;
  const top = y - h;
  const ghost = p.style === 'ghost';
  const solid = p.style === 'solid';
  const front = ghost ? shade(p.color, 0.86) : solid ? p.color : shade(p.color, 0.8);
  const topFill = ghost ? shade(p.color, 0.93) : solid ? shade(p.color, 0.32) : shade(p.color, 0.9);
  const sideFill = ghost ? shade(p.color, 0.75) : solid ? shade(p.color, -0.2) : shade(p.color, 0.62);
  const edge = ghost ? p.color : solid ? shade(p.color, -0.32) : p.color;
  const grid = solid ? shade(p.color, -0.3) : shade(p.color, 0.15);
  const stroke = { stroke: edge, 'stroke-width': 0.06, 'stroke-linejoin': 'round' };
  if (ghost) Object.assign(stroke, { 'stroke-dasharray': '0.18 0.12', stroke: shade(p.color, -0.25) });

  const g = el('g', { class: `piece piece-${p.kind}`, 'fill-opacity': ghost ? 0.55 : 1 });
  g.appendChild(el('polygon', { points: points([[x, top], [x + k, top - k], [x + w + k, top - k], [x + w, top]]), fill: topFill, ...stroke }));
  g.appendChild(el('polygon', { points: points([[x + w, top], [x + w + k, top - k], [x + w + k, y - k], [x + w, y]]), fill: sideFill, ...stroke }));
  g.appendChild(el('rect', { x, y: top, width: w, height: h, fill: front }));
  if (p.textured && !ghost) g.appendChild(el('rect', { x, y: top, width: w, height: h, fill: `url(#${id}-fine)` }));

  // Grid lines between unit cells on all visible faces.
  const lines = [];
  for (let i = 1; i < w; i++) lines.push(`M${round(x + i)} ${round(top)}V${round(y)}M${round(x + i)} ${round(top)}l${round(k)} ${round(-k)}`);
  for (let j = 1; j < h; j++) lines.push(`M${round(x)} ${round(top + j)}H${round(x + w)}l${round(k)} ${round(-k)}`);
  for (let j = 1; j < p.d; j++) {
    const o = j * DEPTH;
    lines.push(`M${round(x + o)} ${round(top - o)}H${round(x + w + o)}V${round(y - o)}`);
  }
  if (lines.length) {
    g.appendChild(el('path', { d: lines.join(''), fill: 'none', stroke: grid, 'stroke-width': 0.035, 'stroke-opacity': ghost ? 0.5 : 0.85 }));
  }
  if (!ghost) g.appendChild(el('rect', { x, y: top, width: w, height: h, fill: `url(#${id}-gloss)` }));
  g.appendChild(el('rect', { x, y: top, width: w, height: h, fill: 'none', ...stroke, rx: 0.04 }));
  return g;
}

/**
 * Draws (or redraws) the face inside `g`.
 * @param {Element} g
 * @param {Region} r
 * @param {Expression} expression
 */
export function drawFace(g, r, expression) {
  while (g.firstChild) g.removeChild(g.firstChild);
  g.setAttribute('data-expression', expression);
  const s = Math.min(r.w, r.h * 1.2);
  const cx = r.x + r.w / 2;
  const eyeY = r.top + r.h * 0.42;
  const dx = Math.min(r.w * 0.23, s * 0.25);
  const eyeR = s * (expression === 'wow' ? 0.2 : 0.18);
  const line = { stroke: INK, 'stroke-width': s * 0.055, 'stroke-linecap': 'round', fill: 'none' };

  const eyes = el('g', { class: 'eyes' });
  for (const side of [-1, 1]) {
    const ex = cx + side * dx;
    eyes.appendChild(el('ellipse', { cx: round(ex), cy: round(eyeY), rx: round(eyeR * 0.92), ry: round(eyeR * 1.08), fill: '#fff', stroke: INK, 'stroke-width': s * 0.03 }));
    eyes.appendChild(el('circle', { cx: round(ex + side * -eyeR * 0.12), cy: round(eyeY + eyeR * 0.15), r: round(eyeR * 0.55), fill: INK }));
    eyes.appendChild(el('circle', { cx: round(ex + side * -eyeR * 0.12 + eyeR * 0.18), cy: round(eyeY - eyeR * 0.1), r: round(eyeR * 0.18), fill: '#fff' }));
  }
  g.appendChild(eyes);

  if (expression === 'curious') {
    g.appendChild(el('path', { ...line, d: `M${round(cx + dx - eyeR)} ${round(eyeY - eyeR * 1.7)}q${round(eyeR)} ${round(-eyeR * 0.6)} ${round(eyeR * 2)} 0` }));
  }

  for (const side of [-1, 1]) {
    g.appendChild(el('ellipse', { cx: round(cx + side * dx * 1.55), cy: round(eyeY + s * 0.26), rx: round(s * 0.09), ry: round(s * 0.06), fill: '#ff6f91', 'fill-opacity': 0.35 }));
  }

  const my = eyeY + s * 0.3;
  const mw = s * 0.2;
  if (expression === 'happy') {
    g.appendChild(el('path', { d: `M${round(cx - mw)} ${round(my)}Q${round(cx)} ${round(my + s * 0.34)} ${round(cx + mw)} ${round(my)}Z`, fill: '#7a1f3d', stroke: INK, 'stroke-width': s * 0.04, 'stroke-linejoin': 'round' }));
    g.appendChild(el('ellipse', { cx: round(cx), cy: round(my + s * 0.11), rx: round(mw * 0.45), ry: round(s * 0.05), fill: '#ff8fab' }));
  } else if (expression === 'wow') {
    g.appendChild(el('ellipse', { cx: round(cx), cy: round(my + s * 0.06), rx: round(s * 0.08), ry: round(s * 0.1), fill: '#7a1f3d', stroke: INK, 'stroke-width': s * 0.04 }));
  } else if (expression === 'curious') {
    g.appendChild(el('path', { ...line, d: `M${round(cx - mw * 0.6)} ${round(my + s * 0.04)}q${round(mw * 0.6)} ${round(s * 0.05)} ${round(mw * 1.2)} ${round(-s * 0.03)}` }));
  } else {
    g.appendChild(el('path', { ...line, d: `M${round(cx - mw)} ${round(my)}Q${round(cx)} ${round(my + s * 0.22)} ${round(cx + mw)} ${round(my)}` }));
  }
}

/**
 * A small standalone icon of one piece, for legends.
 * @param {Piece} piece
 * @param {number} size CSS pixels
 */
export function pieceIcon(piece, size) {
  const k = piece.d * DEPTH;
  const pad = 0.12;
  const w = piece.w + k + pad * 2;
  const h = piece.h + k + pad * 2;
  const svg = el('svg', {
    viewBox: `${round(piece.x - pad)} ${round(piece.y - piece.h - k - pad)} ${round(w)} ${round(h)}`,
    width: round((size * w) / Math.max(w, h)),
    height: round((size * h) / Math.max(w, h)),
    'aria-hidden': 'true',
  });
  const id = `i${++uid}`;
  svg.appendChild(el('defs', {}, [
    el('linearGradient', { id: `${id}-gloss`, x1: 0, y1: 0, x2: 0.6, y2: 1 }, [
      el('stop', { offset: 0, 'stop-color': '#fff', 'stop-opacity': 0.45 }),
      el('stop', { offset: 0.55, 'stop-color': '#fff', 'stop-opacity': 0 }),
    ]),
    el('pattern', { id: `${id}-fine`, patternUnits: 'userSpaceOnUse', width: 0.1, height: 0.1 }, [
      el('path', { d: 'M0.1 0H0V0.1', fill: 'none', stroke: INK, 'stroke-opacity': 0.3, 'stroke-width': 0.015 }),
    ]),
  ]));
  svg.appendChild(drawPiece(piece, id));
  return svg;
}
