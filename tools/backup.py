#!/usr/bin/env python3
"""Writes a self-contained backup ZIP of Misha's Number World into backups/.

Contents:
  misha-number-world/            all project files (as they are on disk now)
  misha-number-world/dist/       the built, offline-ready game (run `make build` first)
  git/misha-number-world.bundle  the complete Git history, branches and tags
  BACKUP-README.txt              what is inside and how to restore it
  SHA256SUMS.txt                 checksums to confirm nothing was damaged

Never included: .local-https/ (the HTTPS private key) and older backups.
Standard library + git only.
"""

import datetime
import hashlib
import os
import subprocess
import sys
import tempfile
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "backups")
EXCLUDED_PREFIXES = (".local-https/", "backups/", ".git/")


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=True).stdout


def project_files():
    listed = git("ls-files", "--cached", "--others", "--exclude-standard", "-z").split("\0")
    files = {f for f in listed if f and os.path.isfile(os.path.join(ROOT, f))}
    for dirpath, _, names in os.walk(os.path.join(ROOT, "dist")):
        for name in names:
            files.add(os.path.relpath(os.path.join(dirpath, name), ROOT))
    return sorted(f for f in files if not f.startswith(EXCLUDED_PREFIXES) and not f.endswith(".DS_Store"))


def main():
    if not os.path.isfile(os.path.join(ROOT, "dist", "sw.js")):
        sys.exit("No production build in dist/. Run `make backup` (it builds first).")
    commit = git("rev-parse", "--short", "HEAD").strip()
    branch = git("rev-parse", "--abbrev-ref", "HEAD").strip()
    dirty = bool(git("status", "--porcelain").strip())
    version = open(os.path.join(ROOT, "dist", "sw.js"), encoding="utf-8").read().split("const VERSION = '")[1].split("'")[0]
    today = datetime.date.today().isoformat()
    os.makedirs(OUT_DIR, exist_ok=True)
    zip_path = os.path.join(OUT_DIR, f"misha-number-world-backup-{today}-{commit}.zip")

    files = project_files()
    sums = []
    with tempfile.TemporaryDirectory() as tmp, zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for rel in files:
            arc = f"misha-number-world/{rel}"
            z.write(os.path.join(ROOT, rel), arc)
            with open(os.path.join(ROOT, rel), "rb") as fh:
                sums.append(f"{hashlib.sha256(fh.read()).hexdigest()}  {arc}")

        bundle = os.path.join(tmp, "misha-number-world.bundle")
        git("bundle", "create", bundle, "--all")
        git("bundle", "verify", bundle)
        z.write(bundle, "git/misha-number-world.bundle")
        with open(bundle, "rb") as fh:
            sums.append(f"{hashlib.sha256(fh.read()).hexdigest()}  git/misha-number-world.bundle")

        tags = git("tag", "--list").split()
        readme = f"""Misha's Number World: backup made {today}

Game version (offline build): {version}
Git: branch {branch}, commit {commit}{' (plus uncommitted changes, included as files)' if dirty else ''}
Tags in the history: {', '.join(tags) or 'none'}

INSIDE
  misha-number-world/        the project (source, tests, tools, docs)
  misha-number-world/dist/   the ready-to-install offline game
  git/misha-number-world.bundle   full Git history (all branches and tags)
  SHA256SUMS.txt             checksums

RESTORE ON A MAC
  1. Unzip this file.
  2. Terminal:  cd misha-number-world && make test && make dev
     (needs only macOS with Command Line Tools: python3, make; no Node)
  3. Full history instead of plain files:
       git clone git/misha-number-world.bundle misha-number-world-restored

REINSTALL ON THE IPAD
  Follow misha-number-world/docs/IPAD-OFFLINE.md. The private HTTPS key is
  deliberately NOT in this backup. Create a new certificate with
  `python3 tools/local_https.py setup --force` and install it on the iPad.

CHECK THE BACKUP IS UNDAMAGED
  cd into the unzipped folder and run:  shasum -a 256 -c SHA256SUMS.txt
"""
        z.writestr("BACKUP-README.txt", readme)
        z.writestr("SHA256SUMS.txt", "\n".join(sums) + "\n")

    with zipfile.ZipFile(zip_path) as z:
        bad = z.testzip()
        names = set(z.namelist())
    if bad:
        sys.exit(f"Backup is damaged at {bad}")
    for must in ("misha-number-world/index.html", "misha-number-world/dist/sw.js", "git/misha-number-world.bundle"):
        if must not in names:
            sys.exit(f"Backup is missing {must}")
    if any(n.startswith("misha-number-world/.local-https/") for n in names):
        sys.exit("Backup must not contain the HTTPS private key")
    size = os.path.getsize(zip_path)
    print(f"Backup written: {os.path.relpath(zip_path, ROOT)} ({size / 1024:.0f} KB, {len(files)} files + Git history)")
    if dirty:
        print("Note: there are uncommitted changes; they are in the files but not in the Git history bundle.")


if __name__ == "__main__":
    main()
