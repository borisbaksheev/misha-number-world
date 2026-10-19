# Optional: hosting the game online, family members only

> For a simpler **public-link** option, see [GITHUB-PAGES.md](GITHUB-PAGES.md). This page describes the alternative with a login.

> **Status: prepared, not done.** Nothing has been uploaded or published. Do these steps only after you explicitly approve them. The account owner (you) must create any accounts.

The local method in [IPAD-OFFLINE.md](IPAD-OFFLINE.md) needs no hosting. Hosting helps only if the iPad must be **reinstalled or updated while away from this Mac**, or for another family device.

## Recommended: Cloudflare Pages behind Cloudflare Access

- **Pages** serves the static `dist/` folder over HTTPS. It can be uploaded by drag-and-drop in the web dashboard, so Node isn't needed.
- **Access** (Cloudflare Zero Trust) puts a login in front of the whole site. Only the email addresses you list can open it, and each person gets a one-time code by email. No passwords to manage.
- **Cost:** both are on Cloudflare's free plans for a few users. Third-party sources say Access is free for up to 50 users with sessions of up to one month. Check the current limits in the dashboard.
- **Privacy:** Cloudflare sees the listed emails and access logs. The game itself sends nothing anywhere. `deploy/_headers` asks search engines not to index it and sets a strict content security policy, and `robots.txt` disallows indexing.

### Steps, once approved

1. Create a free Cloudflare account and turn on two-factor authentication.
2. **Zero Trust:** choose a team name. Under Settings → Authentication, enable **One-time PIN**.
3. **Avoid any public moment:** create the Pages project with a **placeholder** first. Workers & Pages → Create → Pages → **Upload assets**, with a project name that's hard to guess (for example `misha-numbers-7q4k`) and a folder containing only an `index.html` that says "Private".
4. **Protect it:** Zero Trust → Access → Applications → Add → **Self-hosted**:
   - Domains: `misha-numbers-7q4k.pages.dev` **and** `*.misha-numbers-7q4k.pages.dev` (preview deployments).
   - Policy: **Allow**, Include → **Emails** → the family addresses.
   - Session duration: the longest offered (for example 1 month).
5. **Verify the lock:** in a private browser window, opening the address must show the Cloudflare login and not the page. Also confirm that an email address not on the list is refused.
6. **Upload the game:** on the Mac, run `make build && python3 tools/build.py --cloudflare`, then upload the **contents of `dist/`** as a new deployment. It includes `_headers` and `robots.txt`.
7. **Install on the iPad:** follow sections C and D of IPAD-OFFLINE.md with the hosted address. The certificate step (B) isn't needed.

### Important iPad caveat (test before relying on it)

Home Screen web apps on iPad keep **cookies separate from Safari**, so the Home Screen app must pass the Cloudflare login by itself. There are public reports of such logins looping or being forgotten in Home Screen apps.

The game needs no network once installed, so this only matters while installing or updating. Still, **test the whole install inside the Home Screen app before relying on it.**

If the login doesn't work there, one workaround is an extra Access rule that allows your home internet address without a login. Another is to install with the local Mac method instead.

### To remove it later

Delete the Access application and the Pages project in the Cloudflare dashboard.

## Weaker alternative (not recommended)

You could host on any static HTTPS host under a long random address and share only the link. That isn't real access control: anyone who gets the link can open it.

## What I need from you

1. Approval, or a "no", for online hosting.
2. Which email addresses should have access.
3. Who will own the Cloudflare account. I can't create accounts, and I won't upload anything without your explicit go-ahead.
