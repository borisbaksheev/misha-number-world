# Publishing on GitHub Pages

> **Status: prepared, nothing pushed.** Publishing makes the game reachable by anyone who has the link. Push only after you have confirmed that is acceptable.

## What becomes public

| Public | Not public (stays on this Mac and in backups) |
|---|---|
| The game at `https://YOUR-GITHUB-USER.github.io/misha-number-world/`. Anyone with the link can open it. Pages ask search engines not to list them, but there is no login | The full Git history (`main`, `offline-pwa`, `github-pages`, tag `v0.1.0-prototype`). It contains details of this Mac, so **never push those branches** |
| The repository files: code, tests, docs. GitHub's free plan needs a **public** repository for Pages | `.local-https/` (private key), `backups/`, `.claude/`, `dist/` (CI builds it fresh) |
| Your GitHub user name (in the address) and its *noreply* commit email | Personal email, this Mac's name, its Wi-Fi address, folder paths. Checked by `tools/audit_publish.py` |

Only branch **`publish`** is pushed. It is a clean snapshot with one commit and no private history. The game itself collects nothing: no accounts, no analytics, no requests to other sites.

## One-time setup (you)

1. On github.com, create a new repository:
   - **Name exactly `misha-number-world`** (lowercase). It becomes the path in the address.
   - **Public**, and **empty**: no README, licence or .gitignore.
2. In the repository, open **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. On the Mac, in the project folder:

   ```bash
   git switch publish
   make publish-check
   git remote add origin https://github.com/YOUR-GITHUB-USER/misha-number-world.git
   git push -u origin publish:main
   ```

   - `make publish-check` tests, builds, and audits every commit you are about to push. Push only if it ends with `OK: nothing private found.`
   - GitHub does not accept account passwords for `git push`. When asked for a password, paste a **personal access token** (Settings → Developer settings). It needs **Contents: read and write** and **Workflows: read and write** for this repository, because the push includes `.github/workflows/pages.yml`. GitHub Desktop is an easier alternative.
4. Open the **Actions** tab and wait for **Deploy to GitHub Pages** to turn green. It takes about 3–5 minutes, because tests run on a Mac machine for Safari's engine. The deploy step shows the address.
5. Optional safety net: `make hooks` installs a Git hook that refuses any push that fails the audit, for example if one of the private branches is pushed by mistake.

## Updating the published game later

```bash
git switch publish
# make changes, then:
make publish-check
git commit -am "Describe the change"
git push
```

Each push to `main` on GitHub runs the tests and publishes automatically. If the tests fail, nothing is published.

## Install on the iPad from GitHub Pages

1. With the iPad online, open **Safari** and go to `https://YOUR-GITHUB-USER.github.io/misha-number-world/`.
2. Wait about 10 seconds while the offline copy is saved.
3. Tap **Share** (square with arrow) → **Add to Home Screen** → **Add**.
4. **Open the game from the new Home Screen icon** while still online, and wait 10 seconds. The Home Screen app keeps its own separate copy.
5. Close it completely (swipe it away), then open it again from the icon.
6. Hold the calculator's number display for **3 seconds**. The check page must say **"Ready to play offline"** and list all game files as saved. Tap **Test speech**.
7. Do the **Airplane Mode test** in [IPAD-OFFLINE.md, section D](IPAD-OFFLINE.md#d-offline-test-do-this-before-relying-on-it).

No certificate is needed: GitHub provides HTTPS. If the game is already installed from the Mac method, that's a separate app at a different address. Keep one icon. Delete the old one only after the new one has passed the offline test.

## Turning it off

Use **Settings → Pages → Unpublish site**, or delete the repository. Copies already installed on the iPad keep working offline.
