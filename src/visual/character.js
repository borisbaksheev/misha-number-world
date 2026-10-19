// @ts-check
/**
 * The block character on the stage: shows a number as blocks, reacts to taps
 * and animates changes. Animations are cosmetic only: the new scene is in the
 * DOM immediately, and reduced-motion users get instant swaps.
 */

import { blockScene } from './blockModel.js';
import { drawFace, renderScene } from './blockSvg.js';

/** @typedef {import('./blockSvg.js').Expression} Expression */
/** @typedef {import('./blockModel.js').BlockScene} BlockScene */
/** @typedef {'init' | 'input' | 'result' | 'explore' | 'transfer' | 'clear' | 'operator' | 'none' | 'limit'} Reason */

const MAX_CELL_PX = 104;
const SPRING = 'cubic-bezier(.34,1.56,.64,1)';

export class BlockCharacter {
  /**
   * @param {HTMLElement} root positioned container for the scene
   * @param {{ reducedMotion: () => boolean }} options
   */
  constructor(root, options) {
    this.root = root;
    this.reducedMotion = options.reducedMotion;
    /** @type {{ wrap: HTMLElement, svg: SVGSVGElement, scene: BlockScene, value: bigint, base: Expression } | null} */
    this.current = null;
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    this.moodTimer = undefined;

    root.addEventListener('pointerdown', (e) => {
      if (this.current && this.current.wrap.contains(/** @type {Node} */ (e.target))) this.tap();
    });
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => this.fitAll()).observe(root);
    else addEventListener('resize', () => this.fitAll());
  }

  /**
   * @param {bigint} value
   * @param {{ reason: Reason, base: Expression }} how
   */
  show(value, how) {
    const prev = this.current;
    if (prev && prev.value === value && how.reason !== 'result') {
      if (prev.base !== how.base) {
        prev.base = how.base;
        this.setExpression(how.base);
      }
      return;
    }

    const scene = blockScene(value);
    const celebrate = how.reason === 'result';
    const svg = renderScene(scene, { expression: celebrate ? 'happy' : how.base });
    const wrap = document.createElement('div');
    wrap.className = 'char';
    wrap.appendChild(svg);
    const randomDelay = (Math.random() * 3).toFixed(2);
    svg.querySelectorAll('.eyes').forEach((e) => /** @type {SVGElement} */ (e).style.setProperty('animation-delay', `${randomDelay}s`));
    this.root.querySelectorAll('.char.leaving').forEach((n) => n.remove());
    this.root.appendChild(wrap);
    this.current = { wrap, svg, scene, value, base: how.base };
    this.fit(wrap);

    clearTimeout(this.moodTimer);
    if (celebrate) this.moodTimer = setTimeout(() => this.setExpression(how.base), 1600);

    if (!prev) return;
    if (this.reducedMotion() || how.reason === 'init' || typeof wrap.animate !== 'function') {
      prev.wrap.remove();
      return;
    }
    prev.wrap.classList.add('leaving');
    const levelDelta = levelOf(scene) - levelOf(prev.scene);
    /** @type {Keyframe[]} */ let exit;
    /** @type {Keyframe[]} */ let enter;
    let enterMs = 260;
    let exitMs = 120;
    let delay = 0;
    if (levelDelta !== 0 && !celebrate) {
      // Regrouping: a whole level of blocks becomes one bigger cube, or the reverse.
      const up = levelDelta > 0;
      exit = [{ transform: 'scale(1)', opacity: 1 }, { transform: `scale(${up ? 0.25 : 1.6})`, opacity: 0 }];
      enter = [{ transform: `scale(${up ? 1.35 : 0.55})`, opacity: 0 }, { transform: 'scale(1)', opacity: 1 }];
      exitMs = 320;
      enterMs = 420;
      delay = 90;
    } else if (celebrate) {
      exit = [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(0.82)', opacity: 0 }];
      enter = [
        { transform: 'translateY(6%) scale(0.45, 0.35)', opacity: 0 },
        { transform: 'translateY(-4%) scale(1.06, 1.1)', opacity: 1, offset: 0.55 },
        { transform: 'translateY(0) scale(0.98, 0.96)', offset: 0.8 },
        { transform: 'translateY(0) scale(1)', opacity: 1 },
      ];
      exitMs = 160;
      enterMs = 560;
      delay = 60;
      this.sparkle();
    } else {
      exit = [{ opacity: 1 }, { opacity: 0 }];
      enter = [
        { transform: 'scale(0.92)', opacity: 0.5 },
        { transform: 'scale(1.03)', opacity: 1, offset: 0.6 },
        { transform: 'scale(1)', opacity: 1 },
      ];
    }
    const out = prev.wrap.animate(exit, { duration: exitMs, easing: 'ease-in', fill: 'forwards' });
    out.onfinish = () => prev.wrap.remove();
    wrap.animate(enter, { duration: enterMs, delay, easing: celebrate ? 'ease-out' : SPRING, fill: 'backwards' });
  }

  /** Gentle squash-and-stretch with a happy face. */
  tap() {
    const cur = this.current;
    if (!cur) return;
    this.setExpression('happy');
    clearTimeout(this.moodTimer);
    this.moodTimer = setTimeout(() => this.setExpression(cur.base), 900);
    if (this.reducedMotion() || typeof cur.svg.animate !== 'function') return;
    cur.svg.getAnimations?.().forEach((a) => a.cancel());
    cur.svg.animate(
      [
        { transform: 'translateY(0) scale(1, 1)' },
        { transform: 'translateY(0) scale(1.08, 0.88)', offset: 0.25 },
        { transform: 'translateY(-7%) scale(0.95, 1.07)', offset: 0.55 },
        { transform: 'translateY(0) scale(1.02, 0.98)', offset: 0.8 },
        { transform: 'translateY(0) scale(1, 1)' },
      ],
      { duration: 520, easing: 'ease-out' },
    );
  }

  /** @param {Expression} expression */
  setExpression(expression) {
    const cur = this.current;
    if (!cur) return;
    const face = cur.svg.querySelector('.face');
    if (face && face.getAttribute('data-expression') !== expression) drawFace(face, cur.scene.face, expression);
  }

  sparkle() {
    if (this.reducedMotion()) return;
    const rect = this.root.getBoundingClientRect();
    const svgRect = this.current?.svg.getBoundingClientRect();
    const cx = svgRect ? svgRect.left + svgRect.width / 2 - rect.left : rect.width / 2;
    const cy = svgRect ? svgRect.top + svgRect.height * 0.35 - rect.top : rect.height / 2;
    const colors = ['#ffd23f', '#ff6f91', '#4cc9f0', '#7bd389', '#b388ff', '#ff9f1c'];
    for (let i = 0; i < 10; i++) {
      const s = document.createElement('span');
      s.className = 'sparkle';
      s.style.left = `${cx}px`;
      s.style.top = `${cy}px`;
      s.style.color = colors[i % colors.length];
      this.root.appendChild(s);
      const angle = (i / 10) * Math.PI * 2 + Math.random() * 0.4;
      const dist = 90 + Math.random() * 90;
      const a = s.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.2) rotate(0deg)', opacity: 1 },
          { transform: `translate(calc(-50% + ${Math.cos(angle) * dist}px), calc(-50% + ${Math.sin(angle) * dist}px)) scale(1) rotate(160deg)`, opacity: 0 },
        ],
        { duration: 700 + Math.random() * 300, easing: 'cubic-bezier(.2,.7,.3,1)', delay: 80 },
      );
      a.onfinish = () => s.remove();
    }
  }

  fitAll() {
    this.root.querySelectorAll('.char').forEach((w) => this.fit(/** @type {HTMLElement} */ (w)));
  }

  /** Sizes the SVG to fit the stage, capping block size so small numbers stay friendly. @param {HTMLElement} wrap */
  fit(wrap) {
    const svg = /** @type {SVGSVGElement | null} */ (wrap.querySelector('svg'));
    if (!svg) return;
    const vw = Number(svg.dataset.width);
    const vh = Number(svg.dataset.height);
    const style = getComputedStyle(this.root);
    const availW = this.root.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const availH = this.root.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    if (availW <= 0 || availH <= 0) return;
    const scale = Math.min(availW / vw, availH / vh, MAX_CELL_PX);
    svg.style.width = `${Math.floor(vw * scale)}px`;
    svg.style.height = `${Math.floor(vh * scale)}px`;
  }
}

/** @param {BlockScene} s */
function levelOf(s) {
  return s.mode === 'level' ? s.level : s.mode === 'place' && s.leading >= 1000n ? 0.5 : 0;
}
