# Misha's Number World

A private, calculator-first iPad game for Misha. He can type numbers as big as he likes, calculate exactly, see each number built from Numberblocks-style blocks, explore named magnitudes from thousand to googol, and hear English number names when he taps the speaker.

No accounts, ads, scores, timers, tracking or network requests. Plain HTML, CSS and JavaScript modules with no dependencies.

## Requirements

A Mac with the built-in `python3` and `make` (Xcode Command Line Tools). **Node is not needed.** Tests run in JavaScriptCore, Safari's own engine, which ships with macOS.

## Commands

Run these in Terminal inside this folder:

| Command | What it does |
|---|---|
| `make dev` | Serves the app at http://localhost:8000 and prints the address for the iPad |
| `make test` | Runs the unit tests (exact maths, names, calculator, explorer, speech rules, block model) |
| `make build` | Runs the tests, then builds the offline-ready app into `dist/` |
| `make preview` | Builds and serves `dist/` |
| `make https` | Builds and serves `dist/` over private HTTPS on the home Wi-Fi to install the offline app on the iPad |
| `make backup` | Builds, then writes a dated backup ZIP (project + offline build + full Git history) into `backups/` |
| `make publish-check` | Before pushing to GitHub: tests, builds, and audits the `publish` branch and site for anything private |
| `make hooks` | Installs a Git hook that blocks any push failing that audit |

If Node is installed later, `npm test` runs the same unit tests.

**UI tests:** with `make dev` running, open http://localhost:8000/tests/ in a browser. It runs every unit test plus the UI tests (speaker only after a tap, long numbers, explorer transfer). On the iPad, open `http://<your-mac-ip>:8000/tests/` to run the whole suite in the iPad's own Safari.

## Opening the game on the iPad

1. Connect the Mac and the iPad to the same Wi-Fi network.
2. On the Mac, run `make dev` in this folder. It prints a line like `On the iPad: http://192.168.x.x:8000/` with this Mac's address. If macOS asks whether `python3` may accept incoming connections, click **Allow**.
3. On the iPad, open **Safari** and type that address.
4. Optional: tap **Share → Add to Home Screen** to get a full-screen app icon. Hold the iPad in landscape for the best layout. Portrait also works.

The Mac must keep `make dev` running while Misha plays this way. Press Ctrl+C to stop it.

**Offline, without the Mac:** follow **[docs/IPAD-OFFLINE.md](docs/IPAD-OFFLINE.md)**. `make https` installs the game on the iPad from this Mac over private HTTPS. Nothing is uploaded, and afterwards the game runs with no Mac and no internet. That guide also has the offline test checklist, what is known about speech offline, and a before-you-leave list. The game is published on **GitHub Pages** (a public link, no login): see **[docs/GITHUB-PAGES.md](docs/GITHUB-PAGES.md)**. Each update needs the parents' approval. A family-only alternative with a login is described in [docs/HOSTING.md](docs/HOSTING.md).

**Parent check page:** in the installed app, press and hold the calculator's number display for 3 seconds. It shows whether the offline copy is complete and which English voices the iPad has. You can also open `check.html` in Safari.

## Sound

- Speech plays **only** when the orange speaker button is tapped. Tapping it again stops it.
- No sound? Check the iPad volume and the silent switch or Control Center mute.
- For a nicer voice, open iPad **Settings → Accessibility → Spoken Content → Voices → English** and download an *Enhanced* voice such as Samantha or Ava. The app prefers enhanced English voices when Safari offers them.
- If the device can't speak, the button turns grey and tapping it shows a message. The name is always written on screen.

## Click World

The dark **Clicks** button next to "Big Numbers" opens a separate counting toy with three screens that share one number (0–999,999): **Burst Camera**, **Number Builders** and **Mechanical Counter**. Tap for one, hold for a run of 3, 5, 10, 15 or 20 clicks a second, and lift the finger to stop. Hold the round **0** for one second to go back to zero. The calculator icon returns to the calculator, which stays exactly as it was. Details, test results and the device checklist: **[docs/CLICK-WORLD.md](docs/CLICK-WORLD.md)**.

## How it works

```
src/math/       exact BigInt arithmetic + calculator state machine (pure)
src/format/     digit grouping, English short-scale names, powers of ten, place value, speech text (pure)
src/explorer/   magnitude list (data) + explorer navigation (pure)
src/visual/     block model (pure) → SVG renderer → animated character
src/audio/      Web Speech "speaker", replaceable by recorded audio later
src/click/      Click World: counting engine, click sounds, three modes (separate from the calculator)
src/app/        store: state + the single place speech is triggered
src/ui/         DOM wiring for keypad, display, info card, explorer
tests/          unit tests (jsc/node/browser) and UI tests (browser)
src/parent/     parent offline check page logic (check.html)
deploy/         Cloudflare-only files (_headers, robots.txt; `tools/build.py --cloudflare`)
docs/           iPad offline install guide, GitHub Pages, family-only hosting option
.github/        GitHub Actions workflow: test on macOS, publish dist/ to Pages
tools/          dev/HTTPS servers, build, backup, privacy audit, icons, syntax checker
```

- **Exact maths:** every value is a BigInt, up to 2,000 digits. Bigger results show a friendly "too big" message with the exact digit count instead of an approximation. Division that doesn't come out even shows quotient and remainder (`7 ÷ 2 = 3 r 1`) and the exact or clearly marked approximate decimal. Calculations run left to right like a pocket calculator, and pressing `=` again repeats the last step (`2 × = = =` → 4, 8, 16). The `000` key makes big numbers quick to type.
- **Names:** English short scale up to vigintillion (10^63), plus googol (10^100) and centillion (10^303). Larger numbers are named as powers of ten ("ten to the power of one hundred three"). Names are never invented.
- **Blocks:** 1–10 are shown as Numberblocks-style formations. 11–9,999 show every block, using ten-rods, hundred-flats and thousand-cubes. From 10,000 the blocks are grouped by level: each textured cube stands for a thousand, a million, a billion and so on, the level trail shows how many ×1,000 steps up that is, and the legend shows any part of the number not drawn ("+ 144 more").
- **Explorer:** "Big Numbers" opens a strip of named magnitudes from ten to centillion. To add more, edit `src/explorer/magnitudes.js`. "Put in calculator" sends the number to the calculator, including as the second number of a pending sum.
