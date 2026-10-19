# Installing Misha's Number World on the iPad for offline use

iPadOS lets a web app work offline only if it was installed from an **HTTPS** address. After that one install, the game needs **no Mac and no internet**.

There are two ways to get it onto the iPad:

- **From GitHub Pages** (once published, see [GITHUB-PAGES.md](GITHUB-PAGES.md)): open the public address in Safari and add it to the Home Screen. No certificate and no Mac needed. Then do sections D–F below.
- **Privately from this Mac** over the home Wi-Fi (sections A–C below). **Nothing is uploaded anywhere.**

Addresses below use `YOUR-MAC.local` as a stand-in: `make https` prints this Mac's real name (from System Settings → General → Sharing → Local hostname). If the iPad can't open that name, use the Mac's Wi-Fi address that `make https` also prints (`192.168.x.x`).

---

## Before you leave: checklist

| ✓ | Step |
|---|---|
| ☐ | A–C: install the game on the iPad from the Mac |
| ☐ | D: pass the full offline test in Airplane Mode, including after restarting the iPad |
| ☐ | E: download an *Enhanced* English voice on the iPad and check speech offline |
| ☐ | E: check whether speech plays with Silent Mode on, and tell the family what to do |
| ☐ | Run `make backup` and copy the ZIP from `backups/` off this Mac (iCloud Drive, USB stick, a relative) |
| ☐ | Decide on online hosting ([HOSTING.md](HOSTING.md)). If yes, set it up **and test it** before leaving |
| ☐ | Tell the family the rules in section F (don't delete the icon, don't clear Safari website data) |

---

## A. On the Mac

```bash
cd path/to/Misha-number-world
make https
```

- This tests and builds the game, then serves it. Keep the Terminal window open until section D is finished. The Mac is kept awake while it runs.
- If macOS asks whether `python3` may accept incoming network connections, click **Allow**.
- The certificate is created once with `make https-setup` and is valid for about 13 months (`make https` prints the end date). Only if you ever need a new one: `python3 tools/local_https.py setup --force`, then repeat section B on the iPad.

## B. On the iPad: trust the home certificate (once)

1. Connect the iPad to the **same Wi-Fi** as the Mac.
2. In **Safari**, open `http://YOUR-MAC.local:8080/`. Note that this is http and port 8080.
3. Tap **Download the home certificate**, then **Allow**, then **Close**.
4. Open **Settings**. Tap **Profile Downloaded** near the top, then **Install**, enter the passcode, and tap **Install** again, then **Done**.
5. In **Settings → General → About → Certificate Trust Settings**, turn **on** "Misha Number World Local CA", then tap **Continue**.

This is safe because the certificate's private key was destroyed right after it signed this Mac's certificate. It can't vouch for any other website, so it gives nobody access to the iPad's other traffic.

## C. Install the game

1. In Safari, open **`https://YOUR-MAC.local:8443/`**. It must open with **no warning**. If you see "This Connection Is Not Private", step B5 wasn't completed.
2. Leave the game open for about **10 seconds** while it saves its offline copy in the background.
3. Tap **Share → Add to Home Screen → Add**.
4. **Important:** the Home Screen app keeps its own storage, separate from Safari. Open the game **from the new Home Screen icon** while still on Wi-Fi and with the Mac still serving. Wait 10 seconds.
5. Close it completely: swipe up and hold, then swipe the game away. Open it again from the icon.
6. Open the **parent check**: press and hold the calculator's number display for **3 seconds** without moving. The check page must show **"Ready to play offline"** and **"All 31 game files are saved for offline use"**. If it doesn't, follow what the page says, then tap **Check again**.
7. Tap **Back to the game**.

## D. Offline test (do this before relying on it)

1. On the iPad, turn on **Airplane Mode** and make sure Wi-Fi is off. You can also stop the Mac with Ctrl+C.
2. Swipe the game away in the app switcher, then open it from the Home Screen icon.
3. Tick each test as you go:

| ✓ | Test | Expected |
|---|---|---|
| ☐ | Game opens | Calculator and blocks appear |
| ☐ | `65536 × 4 =` | 262,144, with "262 thousand" blocks |
| ☐ | Big Numbers → googol → Put in calculator → `× 1000 =` | 10¹⁰³, exact digits |
| ☐ | Tap the speaker on 262,144 | Speaks "two hundred sixty-two thousand, one hundred forty-four" |
| ☐ | Tap the speaker on the googol | "one googol" |
| ☐ | Hold the display for 3 s | Check page: "Internet: offline", "Ready to play offline" |
| ☐ | Restart the iPad (still in Airplane Mode) and open the game again | Still works |

4. Turn Airplane Mode off when you are done.

## E. Speech offline: what we know

**How it works.** The speaker button uses Safari's built-in speech, which uses the iPad's own installed voices. Installed voices run on the iPad, so speech is **expected to work offline**. The check page lists the English voices and marks the ones that are on the iPad.

**Not yet confirmed.** Apple doesn't document offline behaviour for web speech in Home Screen apps, and I found no reliable public report either way. Test D4 and D5 are the real answer.

**Known limitations:**

- **Silent Mode:** reports conflict on whether web speech is muted by Silent Mode (bell icon in Control Center, or the side switch on older iPads). Test it. If there's no sound, turn Silent Mode off and raise the volume.
- **Voice quality:** the basic voice can sound robotic. While online, go to Settings → Accessibility → Spoken Content → Voices → English and download **Samantha (Enhanced)** or **Ava (Premium)**. After downloading, it works offline and the game prefers it automatically.
- **Russian-language iPad:** voice names appear in Russian (for example "Саманта"). The game recognises these and never uses Apple's joke voices such as "Плохие новости" or "Пузырьки". If it finds no known natural voice, it lets the iPad use its default English voice. This was a real bug on this Mac and has been fixed and tested.
- **Voice list timing:** some iPadOS versions report voices late, so the very first tap may use the default voice.
- **Speech unavailable:** the speaker button turns grey and the number names stay written on screen, so the game never depends on sound.
- **Rare names:** pronunciation of names such as "quattuordecillion" depends on the voice.
- **Future option (not built):** pre-recorded number-word audio stored inside the app would make speech independent of iPad voices. The audio code is already separated so this can be added later.

## F. Keeping it working (tell the family)

- **Don't delete the Home Screen icon.** Deleting it deletes the offline copy.
- **Don't clear Safari website data.** Settings → Safari → Clear History and Website Data, or Advanced → Website Data, can remove it.
- **Keep some free storage on the iPad.** iPadOS may remove website data when storage is critically low. The game asks iPadOS to keep its data, which Safari decides silently. Home Screen apps are not subject to Safari's 7-day data limit while they're being used.
- If the offline copy is lost abroad, reinstalling needs an HTTPS source: either this Mac on the same Wi-Fi, or the hosted option if you approve and set it up beforehand. The backup ZIP lets anyone with a Mac restore the game.

**Updating later.** On the Mac, run `make https`. On the same Wi-Fi, open the Home Screen app, wait 10 seconds, then close and reopen it. Always use the same address (`https://YOUR-MAC.local:8443/`); a different address counts as a different app. Renaming the Mac changes this address.

**Removing the certificate afterwards (optional).** The installed game should keep working offline because it never needs the network. That is an expectation, not a tested fact: if you remove the profile, repeat test D. Future updates would then need the certificate installed again.

## Troubleshooting

| Problem | Fix |
|---|---|
| `YOUR-MAC.local` doesn't open | Same Wi-Fi? Use the `https://192.168.x.x:8443/` address that `make https` prints. If the Mac's address changed, run `python3 tools/local_https.py setup --force` and redo section B |
| "Connection is not private" | Finish step B5 (Certificate Trust Settings) |
| Check page says "not installed yet" | Open the game from the Home Screen icon while online, wait 10 s, close and reopen it |
| Check page lists missing files | Same as above, while the Mac is serving |
| No sound | Silent Mode off, volume up, and test speech on the check page |
