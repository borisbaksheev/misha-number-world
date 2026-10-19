// @ts-check
/**
 * Tiny dependency-free test runner. Works in JavaScriptCore (`jsc -m`),
 * Node (`node tests/run.js`) and the browser (tests/index.html).
 */

/** @type {{ name: string, fn: () => unknown }[]} */
const tests = [];

/** @param {string} name @param {() => unknown} fn */
export function test(name, fn) {
  tests.push({ name, fn });
}

/** @param {unknown} v */
function show(v) {
  if (typeof v === 'bigint') return `${v}n`;
  if (typeof v === 'string') return JSON.stringify(v);
  try {
    return JSON.stringify(v, (_, x) => (typeof x === 'bigint' ? `${x}n` : x));
  } catch {
    return String(v);
  }
}

/** @param {unknown} a @param {unknown} b */
function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => deepEqual(/** @type {any} */ (a)[k], /** @type {any} */ (b)[k]));
}

export const assert = {
  /** @param {unknown} actual @param {unknown} expected @param {string} [msg] */
  equal(actual, expected, msg) {
    if (!deepEqual(actual, expected)) {
      throw new Error(`${msg ? msg + ': ' : ''}expected ${show(expected)}, got ${show(actual)}`);
    }
  },
  /** @param {unknown} cond @param {string} [msg] */
  ok(cond, msg) {
    if (!cond) throw new Error(msg || 'expected a truthy value');
  },
  /** @param {() => unknown} fn @param {string} [msg] */
  throws(fn, msg) {
    try {
      fn();
    } catch {
      return;
    }
    throw new Error(msg || 'expected an exception');
  },
};

/**
 * Runs every registered test.
 * @param {(line: string) => void} log
 * @returns {Promise<{ passed: number, failed: number }>}
 */
export async function run(log) {
  let passed = 0;
  let failed = 0;
  for (const t of tests) {
    try {
      await t.fn();
      passed++;
      log(`  ok   ${t.name}`);
    } catch (e) {
      failed++;
      log(`  FAIL ${t.name}\n       ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  log(`\n${passed} passed, ${failed} failed`);
  return { passed, failed };
}
