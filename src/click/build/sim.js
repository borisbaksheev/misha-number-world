// @ts-check
/**
 * Moves the cubes of Number Builders (pure: no drawing, no DOM). The number is
 * always correct the moment set() returns; springs only carry the cubes to
 * where layout.js says they belong. All storage is allocated once and reused.
 */

import { placeThousand, placeUnit, shapeOfThousands, shapeOfUnits, thousandSize } from './layout.js';

export const CAPACITY = 1000;
const FLYERS = 20;
const BODY_GAP = 4;
const ASSEMBLE_SECONDS = 0.5;
const OMEGA = 24; // spring speed
const ZETA = 0.62; // below 1: a little overshoot, like a soft toy

/** Ten candy colours. Cube 1 of a ten is always the first colour, and so on. */
export const PALETTE = [
  [1.0, 0.42, 0.42], [1.0, 0.6, 0.3], [1.0, 0.8, 0.32], [0.68, 0.86, 0.36], [0.26, 0.8, 0.56],
  [0.2, 0.78, 0.84], [0.32, 0.62, 0.98], [0.5, 0.5, 0.97], [0.72, 0.48, 0.95], [0.97, 0.5, 0.78],
];

function createPool() {
  return {
    count: 0,
    pos: new Float32Array(CAPACITY * 3),
    vel: new Float32Array(CAPACITY * 3),
    to: new Float32Array(CAPACITY * 3),
    size: new Float32Array(CAPACITY),
    sizeVel: new Float32Array(CAPACITY),
    sizeTo: new Float32Array(CAPACITY),
    glow: new Float32Array(CAPACITY),
    falling: new Uint8Array(CAPACITY),
  };
}

/** @typedef {ReturnType<typeof createPool>} Pool */

export function createSim() {
  let units = createPool();
  let ghosts = createPool(); // 1,000 single cubes turning into one thousand-cube
  const thousands = createPool();
  const flyers = Array.from({ length: FLYERS }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 1, rot: 0, spin: 0, color: 0, grid: 0, stripe: 0 }));
  let nextFlyer = 0;
  let value = 0;
  let calm = false;
  let ghostTime = 0;
  let ghostTarget = -1; // index of the thousand-cube being assembled
  let stripe = 1; // thousand-cubes: 1 = rainbow layers (true size), 0 = one colour each
  const squash = { units: 0, unitsVel: 0, thousands: 0, thousandsVel: 0 };
  const p = { x: 0, y: 0, z: 0 };

  const legOf = (/** @type {{ mainW: number, mainH: number }} */ s) => 0.26 * Math.cbrt(Math.max(0, s.mainW * s.mainH));

  function shapes() {
    const k = Math.floor(value / 1000);
    const c = value % 1000;
    const big = shapeOfThousands(k);
    const small = shapeOfUnits(c, k === 0);
    return { k, c, big, small, bigLeg: legOf(big), smallLeg: legOf(small), smallX: k ? big.w + BODY_GAP : 0 };
  }

  function retarget() {
    const s = shapes();
    const plates = Math.floor(s.c / 100);
    for (let u = 0; u < units.count; u++) {
      placeUnit(u, s.c, s.k === 0, p);
      const loose = plates > 0 && u >= plates * 100;
      units.to[u * 3] = s.smallX + p.x;
      units.to[u * 3 + 1] = p.y + (loose ? 0 : s.smallLeg);
      units.to[u * 3 + 2] = p.z;
      units.sizeTo[u] = 1;
    }
    const edge = thousandSize(s.k);
    const bigPlates = s.k >= 100 ? Math.floor(s.k / 100) : 0;
    for (let u = 0; u < thousands.count; u++) {
      placeThousand(u, s.k, p);
      const loose = bigPlates > 0 && u >= bigPlates * 100;
      thousands.to[u * 3] = p.x;
      thousands.to[u * 3 + 1] = p.y + (loose ? 0 : s.bigLeg);
      thousands.to[u * 3 + 2] = p.z;
      thousands.sizeTo[u] = edge;
    }
    if (ghostTarget >= 0) aimGhosts();
  }

  /** Cell u of the big cube being assembled. */
  function aimGhosts() {
    const g = ghostTarget;
    const edge = thousands.sizeTo[g];
    for (let u = 0; u < CAPACITY; u++) cellOf(g, edge, u, ghosts.to);
    ghosts.sizeTo.fill(edge / 10);
  }

  /** @param {number} g @param {number} edge @param {number} u @param {Float32Array} out */
  function cellOf(g, edge, u, out) {
    const cell = edge / 10;
    out[u * 3] = thousands.to[g * 3] - edge / 2 + ((Math.floor(u / 10) % 10) + 0.5) * cell;
    out[u * 3 + 1] = thousands.to[g * 3 + 1] - edge / 2 + ((u % 10) + 0.5) * cell;
    out[u * 3 + 2] = thousands.to[g * 3 + 2] + edge / 2 - (9 - Math.floor(u / 100) + 0.5) * cell;
  }

  function finishGhosts() {
    if (ghostTarget < 0) return;
    const g = ghostTarget;
    ghostTarget = -1;
    ghosts.count = 0;
    if (g < thousands.count) {
      copyToTarget(thousands, g);
      thousands.sizeVel[g] = calm ? 0 : thousands.size[g] * 2.2;
      thousands.glow[g] = 0.22;
    }
  }

  /** @param {Pool} pool @param {number} u */
  function copyToTarget(pool, u) {
    for (let a = u * 3; a < u * 3 + 3; a++) {
      pool.pos[a] = pool.to[a];
      pool.vel[a] = 0;
    }
    pool.size[u] = pool.sizeTo[u];
    pool.sizeVel[u] = 0;
    pool.glow[u] = 0;
    pool.falling[u] = 0;
  }

  /** Puts a new cube just above its place, already falling. @param {Pool} pool @param {number} u @param {number} height */
  function drop(pool, u, height) {
    copyToTarget(pool, u);
    if (calm) return;
    pool.pos[u * 3 + 1] += height;
    pool.vel[u * 3 + 1] = -height * 14;
    pool.falling[u] = 1;
    pool.size[u] *= 0.8;
  }

  /** @param {Pool} pool @param {number} u @param {number} big @param {number} color */
  function throwAway(pool, u, big, color) {
    if (calm) return;
    const f = flyers[nextFlyer++ % FLYERS];
    const s = pool.size[u];
    const side = nextFlyer % 2 ? 1 : 0.55;
    f.life = 1;
    f.x = pool.pos[u * 3];
    f.y = pool.pos[u * 3 + 1];
    f.z = pool.pos[u * 3 + 2];
    f.vx = (big ? 26 : 7) * side;
    f.vy = big ? 40 : 11;
    f.vz = big ? 30 : 9;
    f.size = s;
    f.rot = 0;
    f.spin = 7 * side;
    f.color = color;
    f.grid = big;
    f.stripe = big ? stripe : 0;
  }

  /** A soft pop runs through cubes [from, to) when they become a new unit. @param {Pool} pool @param {number} from @param {number} to @param {number} kick @param {number} glow */
  function pulse(pool, from, to, kick, glow) {
    if (calm) return;
    for (let u = from; u < to; u++) {
      pool.sizeVel[u] += kick * pool.sizeTo[u] * (0.6 + 0.4 * ((u % 10) / 9));
      pool.glow[u] = Math.max(pool.glow[u], glow);
    }
  }

  /** @param {number} next 0–999,999 @param {{ jump?: boolean }} [how] */
  function set(next, { jump = false } = {}) {
    const prev = value;
    value = next;
    const k = Math.floor(next / 1000);
    const c = next % 1000;
    const step = next - prev;

    if (jump || calm || Math.abs(step) !== 1) {
      ghostTarget = -1;
      ghosts.count = 0;
      units.count = c;
      thousands.count = k;
      retarget();
      for (let u = 0; u < c; u++) copyToTarget(units, u);
      for (let u = 0; u < k; u++) copyToTarget(thousands, u);
      stripe = k < 10 ? 1 : 0;
      if (!calm && next) {
        squash.unitsVel += 1.6;
        squash.thousandsVel += 1.6;
      }
      return;
    }

    if (step === 1 && c === 0) {
      // …999 → …000: the last cube completes the tenth plate, and all 1,000
      // cubes close up into one big cube.
      finishGhosts();
      units.count = CAPACITY;
      const before = shapeOfUnits(999, prev < 1000);
      const x0 = prev >= 1000 ? shapeOfThousands(k - 1).w + BODY_GAP : 0;
      units.to[2997] = x0 + before.w - 0.5;
      units.to[2998] = 9.5;
      units.to[2999] = 0;
      units.sizeTo[999] = 1;
      drop(units, 999, 3);
      const spare = ghosts;
      ghosts = units;
      units = spare;
      units.count = 0;
      thousands.count = k;
      ghostTarget = k - 1;
      ghostTime = 0;
      retarget();
      copyToTarget(thousands, k - 1);
    } else if (step === -1 && c === 999) {
      // …000 → …999: the big cube opens into its 1,000 cubes and one leaves.
      if (ghostTarget === k) {
        const spare = units;
        units = ghosts;
        ghosts = spare;
        ghosts.count = 0;
        ghostTarget = -1;
      } else {
        finishGhosts();
        const edge = thousands.size[k];
        for (let u = 0; u < CAPACITY; u++) {
          cellOf(k, thousands.sizeTo[k], u, units.pos);
          units.size[u] = edge / 10;
        }
        units.vel.fill(0);
        units.sizeVel.fill(0);
        units.glow.fill(0);
        units.falling.fill(0);
      }
      throwAway(units, 999, 0, 9);
      units.count = 999;
      thousands.count = k;
      retarget();
    } else if (step === 1) {
      units.count = c;
      retarget();
      drop(units, c - 1, Math.max(2.4, shapeOfUnits(c, k === 0).h * 0.4));
      if (c % 100 === 0) pulse(units, c - 100, c, 2.6, 0.26);
      else if (c % 10 === 0) pulse(units, c - 10, c, 3.2, 0.3);
    } else {
      throwAway(units, c, 0, c % 10);
      units.count = c;
      retarget();
      squash.unitsVel -= calm ? 0 : 0.9 / Math.cbrt(c + 1);
    }
  }

  /** @param {Pool} pool @param {number} dt @param {(u: number) => void} onLand */
  function stepPool(pool, dt, onLand) {
    const n = pool.count;
    const { pos, vel, to, size, sizeVel, sizeTo, glow, falling } = pool;
    const k = OMEGA * OMEGA;
    const d = 2 * ZETA * OMEGA;
    for (let i = 0; i < n * 3; i++) {
      vel[i] += ((to[i] - pos[i]) * k - vel[i] * d) * dt;
      pos[i] += vel[i] * dt;
    }
    for (let u = 0; u < n; u++) {
      sizeVel[u] += ((sizeTo[u] - size[u]) * k - sizeVel[u] * d) * dt;
      size[u] += sizeVel[u] * dt;
      if (glow[u] > 0) glow[u] = Math.max(0, glow[u] - dt * 0.9);
      if (falling[u]) {
        const y = u * 3 + 1;
        if (pos[y] <= to[y]) {
          pos[y] = to[y];
          vel[y] *= -0.12;
          falling[u] = 0;
          onLand(u);
        }
      }
    }
  }

  /** @param {number} seconds since the last frame */
  function step(seconds) {
    const total = Math.min(0.05, seconds);
    const parts = Math.max(1, Math.ceil(total / 0.009));
    const dt = total / parts;
    for (let i = 0; i < parts; i++) {
      stepPool(units, dt, (u) => {
        squash.unitsVel += 2.4 / Math.cbrt(units.count);
        // The cubes underneath feel the landing.
        for (let below = u - 1; below >= 0 && below >= u - 4 && Math.floor(below / 10) === Math.floor(u / 10); below--) {
          units.vel[below * 3 + 1] -= 2.2 / (u - below);
        }
      });
      stepPool(thousands, dt, () => {});
      if (ghostTarget >= 0) stepPool(ghosts, dt, () => {});
      for (const body of /** @type {const} */ (['units', 'thousands'])) {
        const v = /** @type {'unitsVel' | 'thousandsVel'} */ (`${body}Vel`);
        squash[v] += (-squash[body] * 420 - squash[v] * 17) * dt;
        squash[body] += squash[v] * dt;
      }
      for (const f of flyers) {
        if (f.life <= 0) continue;
        f.life -= dt / (f.grid ? 0.75 : 0.5);
        f.vy -= (f.grid ? 130 : 34) * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.z += f.vz * dt;
        f.rot += f.spin * dt;
      }
    }
    if (ghostTarget >= 0) {
      ghostTime += total;
      if (ghostTime > ASSEMBLE_SECONDS) finishGhosts();
    }
    const wanted = value < 10000 ? 1 : 0;
    stripe += (wanted - stripe) * Math.min(1, total * 7);
  }

  return {
    set,
    step,
    shapes,
    squash,
    flyers,
    /** @param {boolean} on */
    setCalm(on) { calm = on; },
    value: () => value,
    units: () => units,
    ghosts: () => ghosts,
    thousands: () => thousands,
    /** Index of a thousand-cube still drawn as 1,000 small cubes, or −1. */
    assembling: () => ghostTarget,
    stripe: () => stripe,
    /** How many ones the picture stands for: must always equal value(). */
    total: () => units.count + thousands.count * 1000,
  };
}
