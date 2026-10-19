// @ts-check
/**
 * Turns an exact integer into a block scene description (pure, no DOM).
 *
 *   1–10       Numberblocks-style formations: every block is drawn.
 *   11–9,999   Place value with real blocks: thousand-cubes, hundred-flats,
 *              ten-rods and single blocks. Every unit is still visible.
 *   ≥ 10,000   Grouped by short-scale level. The leading 1–3 digits are drawn
 *              with "big cubes" that each stand for 10^(3·level) (a thousand,
 *              a million, …); the rest of the number is reported as `rest`.
 *              A big cube is 1,000 of the previous level's cubes, so going up a
 *              level is a real regrouping, not decoration.
 *
 * Coordinates are in block units. y grows downward and the ground is y = 0.
 * A piece's front face spans [x, x + w] × [y - h, y]; depth d recedes up-right.
 */

import { abs } from '../math/bigint.js';
import { powerName } from '../format/names.js';

export const DEPTH = 0.4; // screen offset per unit of depth (oblique projection)

export const DIGIT_COLORS = [
  '#9aa3ad', // 0 (unused for blocks)
  '#ef4136', // 1 red
  '#f7931e', // 2 orange
  '#fbcf1a', // 3 yellow
  '#3dbb4f', // 4 green
  '#29b6e8', // 5 sky blue
  '#5d5fd6', // 6 indigo
  '#a259d9', // 7 violet (Seven is a rainbow)
  '#ee4f9b', // 8 magenta
  '#8e98a5', // 9 grey
];
export const RAINBOW = ['#ef4136', '#f7931e', '#fbcf1a', '#3dbb4f', '#29b6e8', '#5d5fd6', '#a259d9'];
const NINE_GREYS = ['#b9c0c9', '#98a1ad', '#7a8491'];

/** Cell layout [columns, rows] for the numbers 1–9. Ten is a single rod. */
const FORMATIONS = [null, [1, 1], [1, 2], [1, 3], [2, 2], [1, 5], [2, 3], [1, 7], [2, 4], [3, 3]];

/**
 * @typedef {'block' | 'rod' | 'flat' | 'cube'} PieceKind
 * @typedef {{
 *   kind: PieceKind, x: number, y: number, w: number, h: number, d: number,
 *   color: string, style: 'solid' | 'tint' | 'ghost', textured: boolean,
 * }} Piece
 * @typedef {{ x: number, top: number, w: number, h: number }} Region
 * @typedef {{ kind: PieceKind, textured: boolean, color: string, label: string }} LegendItem
 * @typedef {{
 *   mode: 'zero' | 'formation' | 'place' | 'level',
 *   sign: -1 | 0 | 1,
 *   level: number,           // 0, or k when each big cube is 10^(3k)
 *   unitExponent: number,    // 3 × level
 *   leading: bigint,         // amount drawn, in units of 10^unitExponent
 *   rest: bigint,            // |value| − leading × unit (not drawn)
 *   pieces: Piece[],         // in paint order (back to front)
 *   face: Region,
 *   minus: Region | null,    // where to draw a minus sign
 *   legend: LegendItem[],
 *   bbox: { minX: number, minY: number, maxX: number, maxY: number },
 * }} BlockScene
 */

const GROUP_GAP = 1.3;

/**
 * @param {bigint} value
 * @returns {BlockScene}
 */
export function blockScene(value) {
  const sign = value < 0n ? -1 : value > 0n ? 1 : 0;
  const n = abs(value);
  const digits = n.toString();
  const ghost = sign < 0;

  /** @type {Omit<BlockScene, 'bbox' | 'minus' | 'sign'>} */
  let scene;
  if (n === 0n) {
    scene = {
      mode: 'zero', level: 0, unitExponent: 0, leading: 0n, rest: 0n,
      pieces: [{ kind: 'block', x: 0, y: 0, w: 1, h: 1, d: 1, color: DIGIT_COLORS[0], style: 'ghost', textured: false }],
      face: { x: 0, top: -1, w: 1, h: 1 },
      legend: [],
    };
  } else if (n <= 10n) {
    scene = { mode: 'formation', level: 0, unitExponent: 0, leading: n, rest: 0n, ...formation(Number(n), ghost), legend: [] };
  } else if (digits.length <= 4) {
    scene = { mode: 'place', level: 0, unitExponent: 0, leading: n, rest: 0n, ...placeValue(digits, false, ghost) };
  } else {
    const level = Math.floor((digits.length - 1) / 3);
    const leadingDigits = digits.slice(0, digits.length - 3 * level);
    const leading = BigInt(leadingDigits);
    const rest = BigInt(digits.slice(leadingDigits.length) || '0');
    const laid = placeValue(leadingDigits, true, ghost);
    const name = powerName(3 * level);
    const unitLabel = name ? `one ${name}` : `10^${3 * level}`;
    const sample = laid.pieces[laid.pieces.length - 1];
    scene = {
      mode: 'level', level, unitExponent: 3 * level, leading, rest, ...laid,
      legend: [{ kind: 'block', textured: true, color: sample.color, label: unitLabel }],
    };
  }

  const bbox = boundsOf(scene.pieces);
  /** @type {Region | null} */
  let minus = null;
  if (sign < 0) {
    const size = Math.max(1, (bbox.maxY - bbox.minY) * 0.18);
    minus = { x: bbox.minX - size * 1.35, top: (bbox.minY + bbox.maxY) / 2 - size * 0.18, w: size, h: size * 0.36 };
    bbox.minX = minus.x;
  }
  return { ...scene, sign, minus, bbox };
}

/** @param {number} n 1–10 @param {boolean} ghost */
function formation(n, ghost) {
  const style = ghost ? 'ghost' : 'solid';
  if (n === 10) {
    return {
      pieces: [{ kind: /** @type {const} */ ('rod'), x: 0, y: 0, w: 1, h: 10, d: 1, color: DIGIT_COLORS[1], style: ghost ? 'ghost' : 'tint', textured: false }],
      face: { x: 0, top: -10, w: 1, h: 1 },
    };
  }
  const [cols, rows] = /** @type {number[]} */ (FORMATIONS[n]);
  /** @type {Piece[]} */
  const pieces = [];
  for (let r = rows - 1; r >= 0; r--) {
    for (let c = 0; c < cols; c++) {
      pieces.push({ kind: 'block', x: c, y: -(rows - 1 - r), w: 1, h: 1, d: 1, color: blockColor(n, r, rows), style, textured: false });
    }
  }
  return { pieces, face: { x: 0, top: -rows, w: cols, h: 1 } };
}

/** Colour of the block in row r (0 = top) of number n. @param {number} n @param {number} r @param {number} rows */
function blockColor(n, r, rows) {
  if (n === 7) return RAINBOW[r % RAINBOW.length];
  if (n === 9) return NINE_GREYS[Math.min(NINE_GREYS.length - 1, Math.floor((r * NINE_GREYS.length) / rows))];
  return DIGIT_COLORS[n];
}

/**
 * Lays out up to four digits as cubes, flats, rods and single blocks.
 * @param {string} digits 1–4 digits, most significant first
 * @param {boolean} textured each block stands for a big cube of smaller ones
 * @param {boolean} ghost
 */
function placeValue(digits, textured, ghost) {
  const kinds = /** @type {PieceKind[]} */ (['block', 'rod', 'flat', 'cube']);
  /** @type {Piece[]} */
  const pieces = [];
  /** @type {LegendItem[]} */
  const legend = [];
  /** @type {Region | null} */
  let face = null;
  let cursor = 0;

  for (let i = 0; i < digits.length; i++) {
    const place = digits.length - 1 - i;
    const count = Number(digits[i]);
    if (!count) continue;
    const kind = kinds[place];
    const color = DIGIT_COLORS[count];
    const style = ghost ? 'ghost' : kind === 'block' ? 'solid' : 'tint';
    /** @param {Omit<Piece, 'kind' | 'color' | 'style' | 'textured'>} p */
    const piece = (p) => ({ kind, color, style, textured, ...p });
    const group = [];

    if (kind === 'cube') {
      const perRow = count <= 3 ? count : count === 4 ? 2 : 3;
      for (let k = 0; k < count; k++) {
        const row = Math.floor(k / perRow);
        const col = k % perRow;
        group.push(piece({ x: cursor + col * 11.2, y: -10 * row, w: 10, h: 10, d: 10 }));
      }
      const topRow = Math.floor((count - 1) / perRow);
      face ??= { x: cursor + 2, top: -10 * topRow - 10 + 2.2, w: 6, h: 5 };
    } else if (kind === 'flat') {
      // A diagonal stack: later flats sit further back (up and to the right).
      for (let k = count - 1; k >= 0; k--) group.push(piece({ x: cursor + k * 2, y: -k * 2, w: 10, h: 10, d: 1 }));
      face ??= { x: cursor + 2, top: -10 + 2, w: 6, h: 5 };
    } else if (kind === 'rod') {
      for (let k = 0; k < count; k++) group.push(piece({ x: cursor + k * 1.5, y: 0, w: 1, h: 10, d: 1 }));
      face ??= { x: cursor, top: -10, w: 1, h: 1 };
    } else {
      for (let k = 0; k < count; k++) {
        const c = count === 7 ? RAINBOW[count - 1 - k] : count === 9 ? NINE_GREYS[2 - Math.floor((k * 3) / count)] : color;
        group.push({ ...piece({ x: cursor, y: -k, w: 1, h: 1, d: 1 }), color: c });
      }
      face ??= { x: cursor, top: -count, w: 1, h: 1 };
    }

    pieces.push(...group);
    cursor = boundsOf(group).maxX + GROUP_GAP;
    if (!textured) legend.push({ kind, textured, color, label: ['1', '10', '100', '1,000'][place] });
  }
  return { pieces, legend, face: /** @type {Region} */ (face) };
}

/** @param {Piece[]} pieces */
export function boundsOf(pieces) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pieces) {
    const k = p.d * DEPTH;
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x + p.w + k);
    minY = Math.min(minY, p.y - p.h - k);
    maxY = Math.max(maxY, p.y);
  }
  return { minX, minY, maxX, maxY };
}

/** Total number of unit blocks a scene draws, counting each piece's cells. @param {BlockScene} scene */
export function drawnUnits(scene) {
  if (scene.mode === 'zero') return 0n;
  let total = 0n;
  for (const p of scene.pieces) total += BigInt(p.w * p.h * (p.kind === 'cube' ? p.d : 1));
  return total;
}
