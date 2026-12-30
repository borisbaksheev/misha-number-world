// @ts-check
/**
 * Where every cube of a number stands (pure). Units are cube edges; x goes
 * right, y up, z towards the viewer, and the front row is at z = 0.
 *
 * A "body" holds 0–999 cubes in place-value order: full 10×10 plates one behind
 * another, then full columns of ten, then the loose ones. Cube number u always
 * means the same cube, so a number grows by adding cubes, never by redrawing.
 * Two bodies show a whole number up to 999,999: one counts thousands (each cube
 * is a 10×10×10 cube of 1,000), the other counts ones.
 */

export const ROD_GAP = 0.14;
export const SIDE_GAP = 2.7;
export const PLATE_STEP = 1.9;
export const BIG = 10; // edge of a true-size thousand cube
const BIG_GAP = 0.7;

/** Columns used for 1–9 on their own: 4 = 2×2, 6 = 2×3, 8 = 2×4, 9 = 3×3. */
const FORMATION = [1, 1, 1, 1, 2, 1, 2, 1, 2, 3];

/** @typedef {{ x: number, y: number, z: number }} Point */

/** @param {number} count */
export function split(count) {
  return { plates: Math.floor(count / 100), rods: Math.floor((count % 100) / 10), ones: count % 10 };
}

/**
 * Centre of cube u in a body of `count` cubes.
 * @param {number} u @param {number} count
 * @param {boolean} alone true when nothing else is shown, so 1–9 use formations
 * @param {Point} out
 */
export function placeUnit(u, count, alone, out) {
  const { plates } = split(count);
  const plate = Math.floor(u / 100);
  const inPlate = u % 100;
  const col = Math.floor(inPlate / 10);
  const row = inPlate % 10;
  if (plate < plates) {
    out.x = col + 0.5;
    out.y = row + 0.5;
    out.z = -(plates - 1 - plate) * PLATE_STEP;
    return out;
  }
  if (alone && count < 10) {
    const cols = FORMATION[count];
    out.x = (u % cols) + 0.5;
    out.y = Math.floor(u / cols) + 0.5;
    out.z = 0;
    return out;
  }
  out.x = (plates ? 10 + SIDE_GAP : 0) + col * (1 + ROD_GAP) + 0.5;
  out.y = row + 0.5;
  out.z = 0;
  return out;
}

/** Edge of one thousand-cube when k of them are shown. @param {number} k */
export function thousandSize(k) {
  return k < 10 ? BIG : k < 100 ? 3 : 2.2;
}

const bigCols = (/** @type {number} */ k) => (k <= 3 ? Math.max(1, k) : k === 4 ? 2 : 3);

/** Centre of thousand-cube u out of k (front faces line up at z = 0.5). @param {number} u @param {number} k @param {Point} out */
export function placeThousand(u, k, out) {
  const s = thousandSize(k);
  if (k < 10) {
    const cols = bigCols(k);
    out.x = (u % cols) * (s + BIG_GAP) + s / 2;
    out.y = Math.floor(u / cols) * s + s / 2;
    out.z = 0.5 - s / 2;
    return out;
  }
  placeUnit(u, k, false, out);
  out.x *= s;
  out.y *= s;
  out.z = 0.5 - s / 2 + out.z * s;
  return out;
}

/**
 * Size of a body and of its "main" part, which carries the face, arms and feet.
 * @param {number} count @param {boolean} alone
 */
export function shapeOfUnits(count, alone) {
  const { plates, rods, ones } = split(count);
  const looseCols = rods + (ones ? 1 : 0);
  const looseW = looseCols ? looseCols + (looseCols - 1) * ROD_GAP : 0;
  const depth = plates ? 1 + (plates - 1) * PLATE_STEP : count ? 1 : 0;
  if (!count) return { w: 0, h: 0, d: 0, mainW: 0, mainH: 0, faceW: 0, faceY: 0, sideH: 0 };
  if (plates) {
    return { w: 10 + (looseCols ? SIDE_GAP + looseW : 0), h: 10, d: depth, mainW: 10, mainH: 10, faceW: 10, faceY: 6.4, sideH: 10 };
  }
  if (alone && count < 10) {
    const cols = FORMATION[count];
    const rows = Math.ceil(count / cols);
    return { w: cols, h: rows, d: 1, mainW: cols, mainH: rows, faceW: cols, faceY: rows - Math.min(cols, rows) / 2, sideH: rows };
  }
  const fullW = rods ? rods + (rods - 1) * ROD_GAP : 1;
  const h = rods ? 10 : ones;
  return { w: looseW, h, d: 1, mainW: looseW, mainH: h, faceW: fullW, faceY: rods > 1 ? 10 - Math.min(5, fullW) / 2 : h - 0.5, sideH: ones && rods ? ones : h };
}

/** @param {number} k */
export function shapeOfThousands(k) {
  const s = thousandSize(k);
  if (!k) return { w: 0, h: 0, d: 0, mainW: 0, mainH: 0, faceW: 0, faceY: 0, sideH: 0 };
  if (k < 10) {
    const cols = bigCols(k);
    const rows = Math.ceil(k / cols);
    const fullRows = Math.floor(k / cols);
    const w = cols * s + (cols - 1) * BIG_GAP;
    return { w, h: rows * s, d: s, mainW: w, mainH: rows * s, faceW: w, faceY: fullRows * s - s * 0.42, sideH: k % cols ? fullRows * s : rows * s };
  }
  const u = shapeOfUnits(k, false);
  return { w: u.w * s, h: u.h * s, d: u.d * s, mainW: u.mainW * s, mainH: u.mainH * s, faceW: u.faceW * s, faceY: u.faceY * s, sideH: u.sideH * s };
}

/** Place-value parts of a number, biggest first: 345 → 300 + 40 + 5. @param {number} n */
export function placeParts(n) {
  const digits = String(n);
  return [...digits]
    .map((d, i) => {
      const place = digits.length - 1 - i;
      return { digit: Number(d), place, value: Number(d) * 10 ** place };
    })
    .filter((p) => p.digit);
}
