# Misha's Number World: permanent constraints

Family project: an iPad web game about numbers for a child named Misha. Never monetised. It may be published only as a static GitHub Pages site, and only after the parents explicitly confirm.

## Approved product decisions (both parents; do not change without asking)
- **Calculator-first.** The calculator is always on screen and usable; nothing blocks it.
- **Free exploration only.** No quizzes, levels, mandatory tutorials, timers, scores, forced progression, wrong-answer punishments, ads, accounts or leaderboards.
- **Speech: English only, only when the speaker button is tapped.** Never read results, keys or anything else automatically. No background music or sound effects by default.
- **Visuals:** Numberblocks-inspired blocks with friendly faces. The blocks must represent the actual number (exact blocks for small numbers, grouped place value for big ones), never be decoration.
- **Big numbers are welcome** (googol and beyond). Do not cap the app at 10, 100 or 1,000. No scientific-calculator functions.

## Architecture rules
- Plain ES modules, no build step, no runtime dependencies, no backend, no analytics, no external requests. Node is not required (`make` + macOS `jsc` + `python3`).
- Layers stay separate: `src/math` (exact BigInt engine, calculator state machine) → `src/format` (names, notation, place value, speech text) → `src/visual` (block model is pure; SVG and animation are separate) → `src/audio` (speaker interface; swappable for recorded audio) → `src/app/store.js` (state, no DOM) → `src/ui` (DOM).
- **Exact integers only.** Values are BigInt. Never convert a large integer to Number for arithmetic, and never silently approximate. Rounded output must be labelled (≈, "about"). Division of non-multiples gives quotient + remainder.
- `MAX_DIGITS` (2,000) guards every result, so no key press can cause runaway work.
- Number names use the English short scale up to vigintillion (10^63), plus googol and centillion as exact powers. Beyond that, use powers of ten; never invent names.
- Speech happens only in the store's `speak` action, dispatched only by the speaker button. Tests enforce this.
- Animations are cosmetic. State updates are synchronous; honour `prefers-reduced-motion`.
- Target iPad Safari 15+. Avoid newer syntax and APIs (for example regex lookbehind, `Array.prototype.at`, `:has()`).
- Explorer magnitudes are data in `src/explorer/magnitudes.js`.

## Click World (`src/click/`, `styles/click.css`)
- A separate mode requested by the parents (2026-12-30). Its mechanical clicks are the one exception to "no sound effects": they play only while the child presses plus or minus, and only inside Click World. The calculator stays silent.
- Every audible click is exactly one number change. `burst.js` owns this rule: clicks are scheduled on the audio clock, counted when they sound, and cancelled if they have not. Do not play sounds anywhere else (no previews, no celebration sounds).
- The app always opens on the calculator. Click World loads by dynamic import, so a failure there cannot break the calculator. The AudioContext is created only inside the tap that opens it (iOS).
- Any way of losing the touch must stop counting (`stopEverything` in `clickWorld.js`). DOM elements and cubes are pooled; a burst must not create new ones.
- Number Builders must show the exact number (`sim.total()` equals the value). Characters are original designs; do not copy Numberblocks characters there.

## Offline and installation
- **Never push, upload, deploy or publish without explicit approval from the parents.** GitHub Pages is prepared in docs/GITHUB-PAGES.md.
- Only the `publish` branch may be pushed (as `main` on GitHub). `main`, `offline-pwa`, `github-pages` and tag `v0.1.0-prototype` contain local details of the family Mac: never push them. Run `make publish-check` before any push.
- All URLs must be relative (`./…`) so the game works under `https://<user>.github.io/misha-number-world/`; the build enforces this. Service-worker cache names include the scope because github.io origins are shared.
- Never commit machine-specific details (Mac name, IP, home path): write placeholders such as `YOUR-MAC.local`.
- The service worker (sw.js) precaches every app file at install (all or nothing) and serves cache-first. The build fails if any file the pages can load is missing from the precache list, so keep new files under src/, styles/ or icons/, or add them to APP_FILES in tools/build.py.
- `check.html` + `src/parent/check.js` is the parent offline check, opened by a 3-second hold on the calculator display. It is not part of the game UI.
- `.local-https/` holds the private HTTPS key: never commit it, never put it in backups.
- Voice selection must work with translated system voice names (e.g. Russian system language) and must never pick novelty voices.

## Commands
`make test` (unit tests in JavaScriptCore), `make dev`, `make build` (→ `dist/`, re-tests the built service worker), `make preview`, `make https` (private HTTPS install server), `make backup`. Open `/tests/` in a browser for the UI tests.

## Old project
`../mishiny-chisla` ("Мишины числа") is read-only reference material. Never modify it.
