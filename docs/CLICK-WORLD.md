# Click World 1.0

A separate counting toy inside Misha's Number World. The app still opens on the calculator; the dark **Clicks** button opens Click World.

| Burst Camera | Number Builders | Mechanical Counter |
|---|---|---|
| ![Burst Camera](click-world/burst.jpg) | ![Number Builders](click-world/builders.jpg) | ![Mechanical Counter](click-world/counter.jpg) |

## What it does

- **Tap** = one number, one click. **Hold** = a steady run until the finger lifts. A press under 0.24 seconds always counts once, so a slightly long tap at 20 a second is still one.
- **Speeds:** 3, 5, 10 (default), 15, 20 clicks a second. **Range:** 0–999,999, and the ends are silent.
- **Reset:** hold the round 0 for one second while its ring fills. A quick touch does nothing.
- **Number Builders:** ones are cubes, tens are columns, hundreds are 10×10 plates, thousands are 10×10×10 cubes. From 10,000, a second character counts thousands (each of its cubes is 1,000). Labels below show the place values. Drag to turn the character.
- **Settings (slider icon):** five sounds, five volume steps, Calm (reduced motion; follows the device setting at first). The speaker icon mutes. Changing a sound does not play it: every click you hear is a number.
- The number and settings are saved on the device.

## Tested on this Mac (2026-12-30)

| Check | Result |
|---|---|
| Unit tests (JavaScriptCore) | 116 passed |
| Unit + UI tests in macOS WebKit (Safari's engine), at 1180×820, 820×1180, 390×844, 844×390 | 139 passed at each size |
| Recorded audio output, Chromium: all 5 speeds and all 5 sounds | recorded clicks = numbers counted in all 9 runs; spacing within 0.13 ms; peak 0.65 of full scale |
| 20 clicks a second in every mode, Chromium and WebKit | 60 frames a second, no frame over 20 ms |
| Heaviest scene (999 cubes) drawn and read back | 6.2 ms of a 16.7 ms frame |
| Ten minutes of holding at 20 a second (simulated clock) | no drift, sounds = numbers |
| Offline: built service worker, simulated | all 45 files saved and served |

## Still to check on the real iPhone and iPad

1. Sound starts on the first press after opening Click World, and sounds good on the device speaker.
2. Hold, then: swipe home, lock the screen, take a call, open Control Center. Counting must stop each time, and sound must return on the next press.
3. Long holds bring up no magnifier, menu or scrolling.
4. Holding at 20 a second in Number Builders stays smooth, especially on an older iPad.
5. Install to the Home Screen, turn on Airplane Mode, start the app and open all three modes.
6. After an update: the first launch may still show the old version; the next launch shows the new one.

## Known limits

- iPhone and iPad browsers offer no vibration, so there are no haptics there.
- The Silent switch or Silent Mode may mute the clicks. Check it first if there is no sound.
- Bluetooth headphones delay the sound slightly behind the picture.
- Without WebGL 2, Number Builders shows the calculator's flat block pictures instead.

## Publishing

Release approved on 2026-12-30. Later changes need the parents' approval again: commit on `publish`, run `make publish-check`, then push as described in [GITHUB-PAGES.md](GITHUB-PAGES.md). Installed copies update themselves.
