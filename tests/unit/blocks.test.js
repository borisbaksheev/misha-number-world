// @ts-check
import { test, assert } from '../harness.js';
import { blockScene, drawnUnits, RAINBOW } from '../../src/visual/blockModel.js';
import { pow10 } from '../../src/math/bigint.js';

test('small numbers draw exactly that many blocks', () => {
  for (let n = 1n; n <= 10n; n++) {
    const scene = blockScene(n);
    assert.equal(scene.mode, 'formation');
    assert.equal(drawnUnits(scene), n, `number ${n}`);
  }
  assert.equal(blockScene(7n).pieces.map((p) => p.color).reverse(), RAINBOW, 'Seven is a rainbow, red on top');
  assert.equal(blockScene(4n).pieces.length, 4);
});

test('numbers up to 9,999 draw every unit using place value', () => {
  for (const n of [11n, 47n, 100n, 262n, 999n, 1000n, 4503n, 9999n]) {
    const scene = blockScene(n);
    assert.equal(scene.mode, 'place', `mode for ${n}`);
    assert.equal(drawnUnits(scene), n, `units for ${n}`);
    assert.equal(scene.rest, 0n);
  }
  const kinds = blockScene(4503n).pieces.map((p) => p.kind);
  assert.equal(kinds.filter((k) => k === 'cube').length, 4);
  assert.equal(kinds.filter((k) => k === 'flat').length, 5);
  assert.equal(kinds.filter((k) => k === 'rod').length, 0);
  assert.equal(kinds.filter((k) => k === 'block').length, 3);
});

test('big numbers are grouped by short-scale level', () => {
  const s = blockScene(262144n);
  assert.equal([s.mode, s.level, s.unitExponent, s.leading, s.rest], ['level', 1, 3, 262n, 144n]);
  assert.equal(drawnUnits(s), 262n, '262 big cubes, each one thousand');
  assert.equal(s.legend[0].label, 'one thousand');
  assert.ok(s.pieces.every((p) => p.textured));

  const million = blockScene(pow10(6));
  assert.equal([million.level, million.leading, million.rest, million.legend[0].label], [2, 1n, 0n, 'one million']);
  assert.equal(million.pieces.length, 1, 'a million is one million-cube');

  const googol = blockScene(pow10(100));
  assert.equal([googol.level, googol.leading, googol.rest, googol.legend[0].label], [33, 10n, 0n, '10^99']);
});

test('regrouping: 999,999 + 1 becomes a single million-cube', () => {
  const before = blockScene(999999n);
  const after = blockScene(1000000n);
  assert.equal([before.level, before.leading, before.rest], [1, 999n, 999n]);
  assert.equal([after.level, after.leading, after.rest], [2, 1n, 0n]);
});

test('drawn amount × unit + rest is always the exact number', () => {
  const samples = [12345n, 65536n * 4n, pow10(15) + 7n, BigInt('123456789012345678901234567890'), pow10(100) + 1n, BigInt('9'.repeat(400))];
  for (const n of samples) {
    const s = blockScene(n);
    assert.equal(s.leading * pow10(s.unitExponent) + s.rest, n, `reconstruct ${n}`);
    assert.ok(s.pieces.length <= 27, 'never more than 27 pieces for big numbers');
  }
});

test('zero and negative numbers', () => {
  const zero = blockScene(0n);
  assert.equal([zero.mode, zero.pieces.length, zero.pieces[0].style], ['zero', 1, 'ghost']);
  const neg = blockScene(-5n);
  assert.equal([neg.sign, drawnUnits(neg)], [-1, 5n]);
  assert.ok(neg.pieces.every((p) => p.style === 'ghost'));
  assert.ok(neg.minus !== null && neg.bbox.minX <= neg.minus.x, 'room for the minus sign');
});

test('bounding box contains every piece', () => {
  for (const n of [1n, 9n, 10n, 47n, 9999n, 262144n, pow10(100)]) {
    const { pieces, bbox } = blockScene(n);
    for (const p of pieces) {
      assert.ok(p.x >= bbox.minX && p.x + p.w <= bbox.maxX && p.y <= bbox.maxY && p.y - p.h >= bbox.minY, `piece inside for ${n}`);
    }
  }
});
