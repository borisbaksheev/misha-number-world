// @ts-check
/**
 * Number Builders: the number as a friendly character made of cubes. sim.js
 * decides what is there, glCubes.js draws it; this file adds the character
 * (face, arms, feet, mood), the camera and the turning gesture.
 */

import { blockScene } from '../../visual/blockModel.js';
import { renderScene } from '../../visual/blockSvg.js';
import { h } from '../../ui/dom.js';
import { createSim, PALETTE } from '../build/sim.js';
import { placeParts } from '../build/layout.js';
import { createRenderer, FLOATS, MAX_BALLS, MAX_CUBES } from '../build/glCubes.js';

const FOV = 0.5;
const HOME_YAW = -0.42;
const HOME_PITCH = 0.2;
const BOOT = [0.25, 0.24, 0.45];
const SKIN = [1.0, 0.86, 0.7];
const GLOVE = [1.0, 0.97, 0.92];
const ARM_BALLS = 32;
const PLACE_NAMES = ['one', 'ten', 'hundred', 'thousand', 'ten-thousand', 'hundred-thousand'];

/** @param {{ calm: () => boolean }} options */
export function createNumberBuilders({ calm }) {
  const canvas = h('canvas', { class: 'cw-canvas', 'aria-hidden': 'true' });
  const label = h('div', { class: 'cw-float' }, ['0']);
  const parts = h('div', { class: 'cw-parts' });
  const fallback = h('div', { class: 'cw-fallback' });
  const el = h('div', { class: 'cw-mode cw-builders' }, [canvas, fallback, label, parts]);
  const canvasEl = /** @type {HTMLCanvasElement} */ (canvas);

  const sim = createSim();
  const renderer = createRenderer(canvasEl, PALETTE);
  el.classList.toggle('flat', !renderer);

  let value = 0;
  let width = 0;
  let height = 0;
  let labelHeight = 60;
  let quality = 1; // lowered on slow devices
  let slowFrames = 0;
  let tuning = true;
  let time = 0;
  let yaw = HOME_YAW;
  let pitch = HOME_PITCH;
  let yawSpeed = 0;
  let blink = 0;
  let nextBlink = 2;
  let joy = 0;
  let joyUntil = 0;
  let oh = 0;
  let ohUntil = 0;
  let lookX = 0;
  let lookY = 0;
  let lookUpUntil = 0;
  let cameraReady = false;
  const cam = { x: 0, y: 0, z: 0, dist: 10, top: 1, padX: 0, padZ: 0, padR: 2 };

  const makeBody = () => ({ on: 0, x: 0, w: 1, h: 1, d: 1, faceX: 0, faceY: 0.5, faceS: 0.5, side: 1, leg: 0.3, limb: 0.4 });
  const bodies = { big: makeBody(), small: makeBody() };

  const frame = {
    viewProj: new Float32Array(16),
    eye: [0, 0, 0],
    cubes: new Float32Array(MAX_CUBES * FLOATS), cubeCount: 0,
    bigs: new Float32Array(1010 * FLOATS), bigCount: 0,
    balls: new Float32Array(MAX_BALLS * FLOATS), ballCount: 0,
    faces: [0, 1].map(() => ({ x: 0, y: 0, z: 0, size: 1, blink: 0, joy: 0, oh: 0, lookX: 0, lookY: 0 })), faceCount: 0,
    pad: [0, 0, 1], boxes: new Float32Array(16), boxInfo: new Float32Array(8),
  };

  // ---- Turning the character with a finger --------------------------------

  /** @type {number | null} */ let dragId = null;
  let dragX = 0;
  let dragY = 0;
  canvas.addEventListener('pointerdown', (e) => {
    if (dragId !== null) return;
    dragId = e.pointerId;
    dragX = e.clientX;
    dragY = e.clientY;
    yawSpeed = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== dragId) return;
    const dx = (e.clientX - dragX) * 0.0085;
    yaw -= dx;
    yawSpeed = yawSpeed * 0.6 - dx * 60 * 0.4;
    pitch = Math.max(0.02, Math.min(1.25, pitch + (e.clientY - dragY) * 0.006));
    dragX = e.clientX;
    dragY = e.clientY;
  });
  const endDrag = (/** @type {PointerEvent} */ e) => {
    if (e.pointerId === dragId) dragId = null;
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, /** @type {any} */ (endDrag));

  // ---- Place-value chips: "300  40  5" ------------------------------------

  const chips = PLACE_NAMES.map((name, place) => {
    const text = h('b');
    const node = h('span', { class: `cw-part place-${place}`, title: name }, [h('i', { class: 'cw-part-icon' }), text]);
    return { node, text, shown: '' };
  }).reverse();
  parts.append(...chips.map((c) => c.node));

  function showParts() {
    const list = placeParts(value);
    for (const chip of chips) {
      const place = Number(/place-(\d)/.exec(chip.node.className)?.[1]);
      const part = list.find((x) => x.place === place);
      const text = part && value >= 10 ? part.value.toLocaleString('en-US') : '';
      if (text === chip.shown) continue;
      chip.shown = text;
      chip.text.textContent = text;
      chip.node.classList.toggle('on', Boolean(text));
    }
  }

  // ---- Number -------------------------------------------------------------

  /** @param {number} next @param {{ jump?: boolean }} how */
  function setValue(next, how) {
    const up = next > value;
    const crossed = up && next % 10 === 0;
    value = next;
    sim.setCalm(calm());
    sim.set(next, how);
    label.textContent = next.toLocaleString('en-US');
    showParts();
    if (!renderer) {
      fallback.replaceChildren(renderScene(blockScene(BigInt(next)), { expression: 'happy' }));
      return;
    }
    if (how.jump) return;
    if (crossed) joyUntil = time + (next % 100 === 0 ? 1.5 : 0.8);
    else if (!up) ohUntil = time + 0.28;
    if (up) lookUpUntil = time + 0.35;
  }

  // ---- Drawing ------------------------------------------------------------

  /** @param {Float32Array} out @param {number} i @param {number} x @param {number} y @param {number} z @param {number} sx @param {number} sy @param {number} sz @param {number[]} c @param {number} glow @param {number} rot @param {number} grid @param {number} stripe */
  function put(out, i, x, y, z, sx, sy, sz, c, glow, rot, grid, stripe) {
    const o = i * FLOATS;
    out[o] = x; out[o + 1] = y; out[o + 2] = z;
    out[o + 3] = sx; out[o + 4] = sy; out[o + 5] = sz;
    out[o + 6] = c[0]; out[o + 7] = c[1]; out[o + 8] = c[2];
    out[o + 9] = glow; out[o + 10] = rot; out[o + 11] = grid; out[o + 12] = stripe;
  }

  /** @param {number} x @param {number} y @param {number} z @param {number} sx @param {number} sy @param {number} sz @param {number[]} c */
  function putBall(x, y, z, sx, sy, sz, c) {
    if (frame.ballCount < MAX_BALLS) put(frame.balls, frame.ballCount++, x, y, z, sx, sy, sz, c, 0, 0, 0, 0);
  }

  /** Arms, feet and face for one body. @param {typeof bodies.big} b @param {number} q squash */
  function dress(b, q) {
    if (b.on < 0.02) return;
    const m = b.limb * b.on;
    const sway = calm() ? 0 : Math.sin(time * 1.7 + b.x) * 0.5 + 0.5;
    const cheer = joy * 0.9;
    const left = b.x;
    const right = b.x + b.w;
    // Feet: two rounded boots pointing forward, with short legs.
    const spread = Math.min(b.w * 0.27, m * 1.5);
    const mid = b.x + b.w / 2;
    for (const side of [-1, 1]) {
      const fx = mid + side * Math.max(spread, m * 0.34);
      putBall(fx, b.leg * 0.62, -0.1 * m, m * 0.36, b.leg * 1.5, m * 0.36, SKIN);
      putBall(fx + side * m * 0.05, m * 0.17, m * 0.16, m * 0.62, m * 0.42, m * 0.88, BOOT);
    }
    // Arms: a chain of balls along a curve, ending in a mitten.
    const base = b.leg * (1 - q);
    for (const side of [-1, 1]) {
      const reach = side < 0 ? b.h : b.side;
      const y0 = base + Math.max(0.35, Math.min(reach - 0.35, Math.max(b.h * 0.42, reach > b.h * 0.5 ? b.h * 0.42 : reach * 0.6)));
      const x0 = side < 0 ? left : right;
      const lift = -0.75 + sway * 0.3 + cheer * 1.9;
      const x1 = x0 + side * m * 0.75;
      const y1 = y0 + m * (0.05 + cheer * 0.2);
      const x2 = x0 + side * m * (1.0 + 0.1 * sway);
      const y2 = y0 + m * lift;
      for (let i = 0; i <= ARM_BALLS; i++) {
        const t = i / ARM_BALLS;
        const a = (1 - t) * (1 - t);
        const c = 2 * t * (1 - t);
        const d = t * t;
        const s = m * 0.2;
        putBall(a * x0 + c * x1 + d * x2, a * y0 + c * y1 + d * y2, 0.1 * m + d * m * 0.35, s, s, s, SKIN);
      }
      putBall(x2, y2, 0.45 * m, m * 0.46, m * 0.46, m * 0.4, GLOVE);
      putBall(x2 - side * m * 0.2, y2 + m * 0.12, 0.5 * m, m * 0.2, m * 0.24, m * 0.2, GLOVE);
    }
    const f = frame.faces[frame.faceCount++];
    f.x = b.faceX;
    f.y = b.leg + b.faceY * (1 - q);
    f.z = 0.525;
    f.size = b.faceS * b.on;
    f.blink = blink;
    f.joy = joy;
    f.oh = oh;
    f.lookX = lookX;
    f.lookY = lookY;
  }

  /** @param {typeof bodies.big} b @param {any} shape @param {number} x @param {number} leg @param {number} k */
  function follow(b, shape, x, leg, k) {
    const on = shape.mainW > 0 ? 1 : 0;
    if (on && b.on < 0.02) k = 1; // appear in the right place, then grow
    b.on += (on - b.on) * (on ? Math.max(0.3, Math.min(k, 0.3)) : 1);
    if (!on) return;
    const faceS = Math.min(3.4 * Math.max(1, shape.mainH / 10), Math.max(0.6, Math.min(shape.faceW, shape.mainH) * 0.46));
    /** @type {[keyof typeof b, number][]} */
    const to = [
      ['x', x], ['w', shape.mainW], ['h', shape.mainH], ['d', shape.d], ['faceX', x + shape.faceW / 2],
      ['faceY', Math.min(shape.faceY, shape.mainH - faceS * 0.72)], ['faceS', faceS], ['side', shape.sideH], ['leg', leg], ['limb', 0.5 * Math.cbrt(shape.mainW * shape.mainH) + 0.12],
    ];
    if (shape.mainH <= 1.01) to[5][1] = 0.5;
    for (const [key, v] of to) b[key] += (v - b[key]) * k;
  }

  /** @param {import('../build/sim.js').Pool} pool @param {number} skip @param {number} cx @param {number} q @param {boolean} big */
  function emit(pool, skip, cx, q, big) {
    const { pos, size, glow } = pool;
    const sy = 1 - q;
    const sx = 1 + q * 0.5;
    const stripe = sim.stripe();
    for (let u = 0; u < pool.count; u++) {
      if (u === skip) continue;
      const s = Math.max(0.01, size[u]);
      const x = cx + (pos[u * 3] - cx) * sx;
      const y = pos[u * 3 + 1] * sy;
      const z = pos[u * 3 + 2];
      const color = PALETTE[u % 10];
      if (big) put(frame.bigs, frame.bigCount++, x, y, z, s * 0.995, s * 0.995, s * 0.995, color, glow[u], 0, 1, stripe);
      else if (frame.cubeCount < MAX_CUBES) put(frame.cubes, frame.cubeCount++, x, y, z, s, s, s, color, glow[u], 0, 0, 0);
    }
  }

  /** @param {number} dt */
  function camera(dt) {
    const s = sim.shapes();
    const w = s.k ? s.big.w + (s.c ? 4 + s.small.w : 0) : Math.max(1, s.small.w);
    const hgt = Math.max(1, s.big.h + (s.k ? s.bigLeg : 0), s.small.h + s.smallLeg);
    const d = Math.max(1, s.big.d, s.small.d);
    const limb = 0.5 * Math.cbrt(Math.max(s.big.mainW * s.big.mainH, s.small.mainW * s.small.mainH, 1)) + 0.12;
    const cx = w / 2;
    const cy = hgt / 2;
    const cz = 0.5 - d / 2;
    const aspect = width / Math.max(1, height);
    const tanY = Math.tan(FOV / 2);
    const tanX = tanY * aspect;
    // The nearest distance from which every corner is inside the picture.
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw), cosP = Math.cos(pitch), sinP = Math.sin(pitch);
    let need = 4.2;
    // Keep clear of the floating number above and the place-value chips below.
    const topY = 1 - (2 * (labelHeight + 26)) / Math.max(1, height);
    const bottomY = 1 - (2 * 52) / Math.max(1, height);
    const roomY = Math.max(0.3, (topY + bottomY) / 2);
    for (let i = 0; i < 8; i++) {
      const px = (i & 1 ? 1 : -1) * (w / 2 + limb * 1.25);
      const py = (i & 2 ? 1 : -1) * (hgt / 2) + (i & 2 ? 0.05 * hgt : -0.05 * hgt);
      const pz = (i & 4 ? 1 : -1) * (d / 2);
      const rx = cosY * px - sinY * pz;
      const rz = sinY * px + cosY * pz;
      const ry = cosP * py - sinP * rz;
      const near = sinP * py + cosP * rz;
      need = Math.max(need, near + Math.abs(rx) / (tanX * 0.94), near + Math.abs(ry) / (tanY * roomY));
    }
    // The round platform must fit from side to side as well.
    const padR = Math.hypot(w / 2 + limb * 0.6, d / 2 + limb * 0.6) * 1.05 + 0.2;
    need = Math.max(need, (padR * 1.02) / tanX + padR * 0.12);
    const k = cameraReady ? 1 - Math.exp(-dt * 5.5) : 1;
    cameraReady = true;
    cam.x += (cx - cam.x) * k;
    cam.y += (cy - cam.y) * k;
    cam.z += (cz - cam.z) * k;
    // Zoom out quickly (nothing may leave the picture), zoom in gently.
    cam.dist += (need - cam.dist) * (need > cam.dist ? Math.max(k, 1 - Math.exp(-dt * 16)) : k);
    cam.top += (hgt - cam.top) * k;
    cam.padR += (padR - cam.padR) * k;
    frame.pad[0] = cam.x;
    frame.pad[1] = cam.z;
    frame.pad[2] = cam.padR;

    const ty = cam.y - ((topY - bottomY) / 2) * cam.dist * tanY;
    const ex = cam.x + sinY * cosP * cam.dist;
    const ey = ty + sinP * cam.dist;
    const ez = cam.z + cosY * cosP * cam.dist;
    frame.eye[0] = ex; frame.eye[1] = ey; frame.eye[2] = ez;
    // view = rows of the camera basis; projection folded in.
    const near = Math.max(0.1, cam.dist * 0.05);
    const far = cam.dist * 6;
    const r = [cosY, 0, -sinY];
    const u = [-sinP * sinY, cosP, -sinP * cosY];
    const b = [sinY * cosP, sinP, cosY * cosP];
    const dot = (/** @type {number[]} */ v) => -(v[0] * ex + v[1] * ey + v[2] * ez);
    const A = (far + near) / (near - far);
    const B = (2 * far * near) / (near - far);
    const m = frame.viewProj;
    for (let c = 0; c < 3; c++) {
      m[c * 4] = r[c] / tanX;
      m[c * 4 + 1] = u[c] / tanY;
      m[c * 4 + 2] = b[c] * A;
      m[c * 4 + 3] = -b[c];
    }
    m[12] = dot(r) / tanX;
    m[13] = dot(u) / tanY;
    m[14] = dot(b) * A + B;
    m[15] = -dot(b);
  }

  function placeLabel() {
    const m = frame.viewProj;
    const x = cam.x;
    const y = cam.top + cam.dist * 0.018;
    const w = m[3] * x + m[7] * y + m[11] * cam.z + m[15];
    const sx = ((m[0] * x + m[4] * y + m[8] * cam.z + m[12]) / w * 0.5 + 0.5) * width;
    const sy = (0.5 - ((m[1] * x + m[5] * y + m[9] * cam.z + m[13]) / w) * 0.5) * height;
    const bob = calm() ? 0 : Math.sin(time * 1.6) * 3;
    label.style.transform = `translate(${Math.max(70, Math.min(width - 70, sx)).toFixed(1)}px, ${Math.max(labelHeight + 6, sy + bob).toFixed(1)}px) translate(-50%, -100%)`;
  }

  /**
   * Draws fewer pixels on a device that cannot keep up. If that does not help,
   * the limit is not the drawing (iPad Low Power Mode shows 30 frames a second
   * by design), so full sharpness comes back and stays.
   * @param {number} dt
   */
  function tuneQuality(dt) {
    if (!tuning) return;
    slowFrames = dt > 0.024 ? slowFrames + 1 : Math.max(0, slowFrames - 0.25);
    if (slowFrames <= 45) return;
    slowFrames = 0;
    if (quality > 0.5) quality -= 0.25;
    else {
      quality = 1;
      tuning = false;
    }
    resize();
  }

  /** @param {number} dt seconds */
  function draw(dt) {
    if (!renderer || width < 2) return;
    time += dt;
    tuneQuality(dt);
    if (dragId === null) {
      yaw += yawSpeed * dt;
      yawSpeed *= Math.exp(-dt * 3.2);
    }
    sim.step(dt);

    const still = calm();
    nextBlink -= dt;
    if (nextBlink < -0.16) nextBlink = 2.2 + Math.random() * 3.2;
    blink = nextBlink < 0 && !still ? Math.sin((-nextBlink / 0.16) * Math.PI) : 0;
    const ease = 1 - Math.exp(-dt * 14);
    joy += ((time < joyUntil ? 1 : 0) - joy) * ease;
    oh += ((time < ohUntil ? 1 : 0) - oh) * ease;
    lookX += (Math.sin(time * 0.6) * (still ? 0 : 0.35) - lookX) * ease * 0.5;
    lookY += ((time < lookUpUntil ? 1 : Math.sin(time * 0.43) * 0.15) - lookY) * ease;

    const s = sim.shapes();
    follow(bodies.big, s.big, 0, s.bigLeg, ease);
    follow(bodies.small, s.small, s.smallX, s.smallLeg, ease);
    const breath = still ? 0 : Math.sin(time * 2.1) * 0.009;
    const qSmall = sim.squash.units * 0.09 + breath;
    const qBig = sim.squash.thousands * 0.09 + breath;

    frame.cubeCount = 0;
    frame.bigCount = 0;
    frame.ballCount = 0;
    frame.faceCount = 0;
    emit(sim.units(), -1, bodies.small.x + bodies.small.w / 2, qSmall, false);
    emit(sim.thousands(), sim.assembling(), bodies.big.x + bodies.big.w / 2, qBig, true);
    if (sim.assembling() >= 0) emit(sim.ghosts(), -1, 0, 0, false);
    for (const f of sim.flyers) {
      if (f.life <= 0) continue;
      const size = f.size * Math.min(1, f.life * 1.6);
      if (frame.cubeCount < MAX_CUBES) put(frame.cubes, frame.cubeCount++, f.x, f.y, f.z, size, size, size, PALETTE[f.color], 0, f.rot, 0, 0);
    }
    // While the first big cube assembles, its face waits until it is whole.
    if (!(sim.assembling() === 0)) dress(bodies.big, qBig);
    dress(bodies.small, qSmall);

    camera(dt);
    const { boxes, boxInfo } = frame;
    boxes.fill(0);
    boxInfo.fill(0);
    const box = (/** @type {number} */ i, /** @type {number} */ x, /** @type {number} */ w, /** @type {number} */ d, /** @type {number} */ height3, /** @type {number} */ strength) => {
      boxes[i * 4] = x + w / 2;
      boxes[i * 4 + 1] = 0.5 - d / 2;
      boxes[i * 4 + 2] = w / 2;
      boxes[i * 4 + 3] = d / 2;
      boxInfo[i * 2] = height3;
      boxInfo[i * 2 + 1] = strength;
    };
    const small = bodies.small;
    const big = bodies.big;
    box(0, small.x, small.w, small.d, small.h, small.on);
    box(1, big.x, big.w, big.d, big.h, big.on);
    if (s.c > 100 && s.small.w > 10) box(2, s.smallX + 12.7, s.small.w - 12.7, 1, s.c % 100 >= 10 ? 10 : s.c % 10, 1);
    if (s.k > 100 && s.big.w > s.big.mainW) {
      const edge = s.big.h / 10;
      box(3, 12.7 * edge, s.big.w - 12.7 * edge, edge, s.k % 100 >= 10 ? s.big.h : (s.k % 10) * edge, 1);
    }

    renderer.draw(frame);
    placeLabel();
  }

  function resize() {
    width = el.clientWidth;
    height = el.clientHeight;
    labelHeight = label.offsetHeight || labelHeight;
    const scale = Math.min(2, globalThis.devicePixelRatio || 1) * quality;
    canvasEl.width = Math.max(1, Math.round(width * scale));
    canvasEl.height = Math.max(1, Math.round(height * scale));
  }

  return {
    el,
    setValue,
    draw,
    resize,
    /** @param {1 | -1} _direction */
    press(_direction) {},
    show() { cameraReady = false; },
    sim,
    webgl: Boolean(renderer),
    view: () => ({ yaw, pitch, dist: cam.dist, quality, top: cam.top }),
  };
}
