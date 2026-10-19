// @ts-check
/**
 * Service worker logic, run against a small simulated browser: Cache Storage,
 * fetch, install/activate/fetch events. Runs in jsc, Node and the browser.
 * Tested at the site root and under a GitHub Pages project path.
 */
import { test, assert } from '../harness.js';

const ORIGIN = 'https://app.test';
const PAGES_BASE = 'https://family.github.io/misha-number-world/';
const g = /** @type {any} */ (globalThis);

/** @param {string} path relative to the project root @returns {Promise<string | null>} */
async function loadSource(path) {
  try {
    if (typeof g.readFile === 'function') return g.readFile(path); // jsc, run from the project root
    if (g.process?.versions?.node) {
      const fs = await import('node:fs');
      return fs.readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
    }
    const res = await fetch(new URL(`../../${path}`, import.meta.url), { cache: 'no-store' });
    return res.ok ? res.text() : null;
  } catch {
    return null;
  }
}
const source = /** @type {string} */ (await loadSource('sw.js'));
// The built copy (after `make build`), only if it was built from this sw.js.
const stampless = (/** @type {string} */ code) => code.replace(/const VERSION = '[^']*';/, '').replace(/const ASSETS = \[[^\]]*\];/, '');
const builtRaw = await loadSource('dist/sw.js');
const built = builtRaw && stampless(builtRaw) === stampless(source) ? builtRaw : null;
if (builtRaw && !built) (g.print ?? console.log)('  note: dist/sw.js is older than sw.js; its test runs after `make build`.');

/** Resolves like the browser does inside a worker at `base`. @param {string} u @param {string} base */
function resolve(u, base) {
  if (/^[a-z]+:/i.test(u)) return u;
  const origin = /** @type {RegExpMatchArray} */ (base.match(/^[a-z]+:\/\/[^/]+/i))[0];
  if (u.startsWith('/')) return origin + u;
  return base + u.replace(/^\.\//, '');
}
/** @param {string} u */
const noQuery = (u) => u.split('?')[0];

class MockURL {
  /** @param {string} u */
  constructor(u) {
    this.origin = /** @type {RegExpMatchArray} */ (u.match(/^[a-z]+:\/\/[^/]+/i))[0];
  }
}

/** @param {string} url */
const response = (url) => ({ ok: true, status: 200, url, body: `content of ${url}` });

/** @param {string} code @param {string} base */
const assetsIn = (code, base) => {
  const list = /** @type {RegExpMatchArray} */ (code.match(/const ASSETS = \[([^\]]*)\]/))[1];
  return [...list.matchAll(/'([^']*)'/g)].map((m) => resolve(m[1], base));
};

/**
 * @param {{ base?: string, online?: boolean, failing?: string[], preset?: Record<string, string[]>, code?: string }} [options]
 */
async function startWorker(options = {}) {
  const base = options.base ?? `${ORIGIN}/`;
  const origin = new MockURL(base).origin;

  class MockRequest {
    /** @param {string | MockRequest} input @param {{ cache?: string, method?: string, mode?: string }} [init] */
    constructor(input, init = {}) {
      this.url = resolve(typeof input === 'string' ? input : input.url, base);
      this.cache = init.cache ?? 'default';
      this.method = init.method ?? 'GET';
      this.mode = init.mode ?? 'cors';
    }
  }

  /** @type {Record<string, (e: any) => void>} */
  const listeners = {};
  /** @type {Map<string, Map<string, any>>} */
  const store = new Map();
  for (const [name, urls] of Object.entries(options.preset ?? {})) {
    store.set(name, new Map(urls.map((u) => [resolve(u, base), response(u)])));
  }
  /** @type {MockRequest[]} */
  const network = [];
  let online = options.online ?? true;
  const flags = { skipped: false, claimed: false };

  /** @param {MockRequest} req */
  const fetchFn = async (req) => {
    network.push(req);
    if (!online) throw new TypeError('offline');
    if (options.failing?.includes(req.url)) return { ok: false, status: 404, url: req.url };
    return response(req.url);
  };

  const caches = {
    /** @param {string} name */
    async open(name) {
      if (!store.has(name)) store.set(name, new Map());
      const entries = /** @type {Map<string, any>} */ (store.get(name));
      return {
        /** @param {MockRequest[]} requests */
        async addAll(requests) {
          const got = [];
          for (const r of requests) {
            const res = await fetchFn(r);
            if (!res.ok) throw new TypeError(`addAll failed for ${r.url}`);
            got.push([r.url, res]);
          }
          for (const [url, res] of got) entries.set(url, res); // all or nothing
        },
        /** @param {string | MockRequest} req @param {{ ignoreSearch?: boolean }} [opts] */
        async match(req, opts) {
          const url = typeof req === 'string' ? resolve(req, base) : req.url;
          return entries.get(opts?.ignoreSearch ? noQuery(url) : url);
        },
      };
    },
    keys: async () => [...store.keys()],
    /** @param {string} name */
    delete: async (name) => store.delete(name),
  };

  const self = {
    location: { origin, href: `${base}sw.js` },
    registration: { scope: base },
    /** @param {string} type @param {(e: any) => void} fn */
    addEventListener(type, fn) { listeners[type] = fn; },
    skipWaiting: async () => { flags.skipped = true; },
    clients: { claim: async () => { flags.claimed = true; } },
  };
  new Function('self', 'caches', 'fetch', 'Request', 'URL', options.code ?? source)(self, caches, fetchFn, MockRequest, MockURL);

  return {
    store, network, flags, base,
    /** @param {boolean} value */
    setOnline(value) { online = value; },
    /** @param {'install' | 'activate'} type */
    async lifecycle(type) {
      /** @type {Promise<unknown> | undefined} */
      let done;
      listeners[type]({ waitUntil: (/** @type {Promise<unknown>} */ p) => { done = p; } });
      await done;
    },
    /** @param {string} url @param {{ method?: string, mode?: string }} [init] */
    async request(url, init) {
      /** @type {Promise<any> | undefined} */
      let handled;
      listeners.fetch({ request: new MockRequest(url, init), respondWith: (/** @type {Promise<any>} */ p) => { handled = p; } });
      return handled === undefined ? 'not handled' : handled;
    },
    cacheName: () => [...store.keys()].find((k) => k.startsWith(`number-world:${base}:`)),
  };
}

test('sw: install saves every listed file, bypassing the HTTP cache', async () => {
  const sw = await startWorker();
  await sw.lifecycle('install');
  const saved = [...(/** @type {Map<string, any>} */ (sw.store.get(/** @type {string} */ (sw.cacheName())))).keys()];
  assert.equal(saved.sort(), assetsIn(source, sw.base).sort());
  assert.ok(sw.network.every((r) => r.cache === 'reload'), "precache requests use cache: 'reload'");
  assert.ok(sw.flags.skipped, 'new version takes over without waiting');
});

test('sw: install is all-or-nothing when a file fails', async () => {
  const urls = assetsIn(source, `${ORIGIN}/`);
  const sw = await startWorker({ failing: [urls[urls.length - 1]] });
  let failed = false;
  await sw.lifecycle('install').catch(() => { failed = true; });
  assert.ok(failed, 'install rejects, so the previous version stays in charge');
  const entries = sw.store.get(/** @type {string} */ (sw.cacheName()));
  assert.equal(entries ? entries.size : 0, 0, 'no half-saved version');
});

test("sw: activate removes only this copy's old versions", async () => {
  const sw = await startWorker({
    base: PAGES_BASE,
    preset: {
      [`number-world:${PAGES_BASE}:oldversion`]: ['./index.html'],
      'number-world-0123456789ab': ['./index.html'], // pre-scoping name
      'number-world:https://family.github.io/another-copy/:abc': ['./index.html'],
      'other-app': ['./x.js'],
    },
  });
  await sw.lifecycle('install');
  await sw.lifecycle('activate');
  const names = [...sw.store.keys()].sort();
  assert.equal(names, [
    'number-world:https://family.github.io/another-copy/:abc',
    `number-world:${PAGES_BASE}:dev`,
    'other-app',
  ]);
  assert.ok(sw.flags.claimed);
});

for (const base of [`${ORIGIN}/`, PAGES_BASE]) {
  const where = base === PAGES_BASE ? 'under /misha-number-world/' : 'at the site root';

  test(`sw: offline, cached files are served without the network (${where})`, async () => {
    const sw = await startWorker({ base });
    await sw.lifecycle('install');
    sw.setOnline(false);
    const before = sw.network.length;
    const page = await sw.request('./index.html', { mode: 'navigate' });
    assert.equal(page.url, `${base}index.html`);
    const start = await sw.request('./?source=homescreen', { mode: 'navigate' });
    assert.equal(start.url, base, 'query strings are ignored');
    assert.equal(sw.network.length, before, 'no network used');
  });

  test(`sw: offline navigation to an unknown page opens the game (${where})`, async () => {
    const sw = await startWorker({ base });
    await sw.lifecycle('install');
    sw.setOnline(false);
    const page = await sw.request('./some/old/link', { mode: 'navigate' });
    assert.equal(page.url, `${base}index.html`);
  });
}

test('sw: offline miss for a non-page file fails normally', async () => {
  const sw = await startWorker();
  await sw.lifecycle('install');
  sw.setOnline(false);
  let failed = false;
  await sw.request('./missing.js').catch(() => { failed = true; });
  assert.ok(failed);
});

test('sw: online miss falls through to the network', async () => {
  const sw = await startWorker();
  await sw.lifecycle('install');
  const res = await sw.request('./not-cached.txt');
  assert.equal(res.url, `${ORIGIN}/not-cached.txt`);
});

test('sw: other sites and non-GET requests are left alone', async () => {
  const sw = await startWorker();
  await sw.lifecycle('install');
  assert.equal(await sw.request('https://example.com/a.js'), 'not handled');
  assert.equal(await sw.request('./index.html', { method: 'POST' }), 'not handled');
});

if (built) {
  test('sw: the built dist/sw.js saves the whole game and runs it offline under /misha-number-world/', async () => {
    const urls = assetsIn(built, PAGES_BASE);
    assert.ok(urls.length > 20, `built list has ${urls.length} files`);
    for (const must of ['', 'index.html', 'check.html', 'src/main.js', 'styles/app.css', 'manifest.webmanifest', 'icons/icon-180.png']) {
      assert.ok(urls.includes(PAGES_BASE + must), `precaches ${must || './'}`);
    }
    assert.ok(urls.every((u) => u.startsWith(PAGES_BASE)), 'every file stays inside the project path');
    const sw = await startWorker({ base: PAGES_BASE, code: built });
    await sw.lifecycle('install');
    await sw.lifecycle('activate');
    const name = /** @type {string} */ (sw.cacheName());
    assert.ok(/:[0-9a-f]{12}$/.test(name), `versioned cache ${name}`);
    sw.setOnline(false);
    for (const url of urls) assert.ok((await sw.request(url)).url, `offline: ${url}`);
  });
}
