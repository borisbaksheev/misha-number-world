// @ts-check
/** Mechanical Counter: six real-looking number drums behind glass (canvas). */

import { h } from '../../ui/dom.js';
import { createDrums, DRUMS } from './drums.js';

const STEP = Math.PI / 5; // ten digits around a drum
const RADIUS = 0.74; // of the window height

/** @param {{ calm: () => boolean }} options */
export function createMechanicalCounter({ calm }) {
  const canvas = /** @type {HTMLCanvasElement} */ (h('canvas', { class: 'cw-drums', 'aria-hidden': 'true' }));
  const readout = h('div', { class: 'cw-sr', role: 'status', 'aria-live': 'off' });
  const housing = h('div', { class: 'cw-housing' }, [
    h('i', { class: 'cw-screw a' }), h('i', { class: 'cw-screw b' }), h('i', { class: 'cw-screw c' }), h('i', { class: 'cw-screw d' }),
    h('div', { class: 'cw-window' }, [canvas, h('i', { class: 'cw-glass' })]),
  ]);
  const el = h('div', { class: 'cw-mode cw-counter' }, [housing, readout]);
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  const drums = createDrums();
  /** @type {HTMLCanvasElement[]} */ let faces = [];
  /** @type {CanvasGradient | null} */ let shade = null;
  let w = 0;
  let hgt = 0;
  let dirty = true;

  /** Pre-draws each digit once; frames then only copy pictures. @param {number} dw @param {number} dh */
  function drawFaces(dw, dh) {
    faces = Array.from({ length: 10 }, (_, d) => {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(dw));
      c.height = Math.max(1, Math.ceil(dh));
      const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
      g.fillStyle = '#f7f1e3';
      g.font = `700 ${Math.min(dh * 0.98, dw * 1.42)}px ui-rounded, "SF Pro Rounded", -apple-system, system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'alphabetic';
      const m = g.measureText('0');
      const up = m.actualBoundingBoxAscent || dh * 0.6;
      g.fillText(String(d), dw / 2, dh / 2 + up / 2);
      return c;
    });
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    const scale = Math.min(2, globalThis.devicePixelRatio || 1);
    w = Math.round(canvas.clientWidth * scale);
    hgt = Math.round(canvas.clientHeight * scale);
    if (box.width < 2 || w < 2) return;
    canvas.width = w;
    canvas.height = hgt;
    const radius = hgt * RADIUS;
    drawFaces((w / DRUMS) * 0.9, 2 * radius * Math.sin(STEP / 2));
    shade = ctx.createLinearGradient(0, 0, 0, hgt);
    shade.addColorStop(0, 'rgba(6,7,12,0.94)');
    shade.addColorStop(0.2, 'rgba(6,7,12,0.45)');
    shade.addColorStop(0.42, 'rgba(255,255,255,0.05)');
    shade.addColorStop(0.55, 'rgba(255,255,255,0.02)');
    shade.addColorStop(0.8, 'rgba(6,7,12,0.5)');
    shade.addColorStop(1, 'rgba(6,7,12,0.96)');
    dirty = true;
  }

  function paint() {
    if (!faces.length || !shade) return;
    const slot = w / DRUMS;
    const gap = slot * 0.05;
    const radius = hgt * RADIUS;
    const half = STEP / 2;
    ctx.fillStyle = '#08090e';
    ctx.fillRect(0, 0, w, hgt);
    for (let i = 0; i < DRUMS; i++) {
      const drum = DRUMS - 1 - i;
      const x = i * slot + gap;
      const width = slot - gap * 2;
      const p = drums.pos[drum];
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, 0, width, hgt);
      ctx.clip();
      ctx.fillStyle = drum === 0 ? '#c2412d' : '#23252f';
      ctx.fillRect(x, 0, width, hgt);
      const centre = Math.round(p);
      for (let k = centre - 2; k <= centre + 2; k++) {
        const angle = (p - k) * STEP; // counting up turns the next digit up from below
        const top = Math.sin(Math.max(-1.55, Math.min(1.55, -angle - half)));
        const bottom = Math.sin(Math.max(-1.55, Math.min(1.55, -angle + half)));
        const y0 = hgt / 2 + radius * top;
        const y1 = hgt / 2 + radius * bottom;
        if (y1 - y0 < 1 || y1 < 0 || y0 > hgt) continue;
        ctx.drawImage(faces[((k % 10) + 10) % 10], x, y0, width, y1 - y0);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(x, y1 - hgt * 0.004, width, hgt * 0.008);
      }
      // Rounded shoulders of the drum.
      const side = ctx.createLinearGradient(x, 0, x + width, 0);
      side.addColorStop(0, 'rgba(0,0,0,0.42)');
      side.addColorStop(0.12, 'rgba(255,255,255,0.07)');
      side.addColorStop(0.3, 'rgba(255,255,255,0)');
      side.addColorStop(0.86, 'rgba(0,0,0,0)');
      side.addColorStop(1, 'rgba(0,0,0,0.46)');
      ctx.fillStyle = side;
      ctx.fillRect(x, 0, width, hgt);
      ctx.restore();
    }
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, hgt);
  }

  return {
    el,
    /** @param {number} value @param {{ jump?: boolean }} how */
    setValue(value, { jump = false } = {}) {
      drums.set(value, calm() || (jump && value !== 0));
      readout.textContent = String(value);
      dirty = true;
    },
    /** @param {number} dt */
    draw(dt) {
      const moving = drums.step(dt);
      if (moving || dirty) paint();
      dirty = moving;
    },
    resize,
    press() {},
    show() { dirty = true; },
    drums,
  };
}
