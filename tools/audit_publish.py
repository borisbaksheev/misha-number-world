#!/usr/bin/env python3
"""Checks that nothing private would be published.

    python3 tools/audit_publish.py --ref publish --history --dist dist   # before pushing
    python3 tools/audit_publish.py --dist dist                          # in CI

Repository checks (--ref, and every commit behind it with --history):
  - no secrets or local files: .local-https/, backups/, .claude/, keys, .env, zips, dist/
  - no private-key blocks in any file
  - no details of this Mac: its Bonjour name, computer name, home folder,
    user name, Wi-Fi address, or a non-"noreply" Git email
  - commit authors use GitHub "noreply" addresses
Site checks (--dist):
  - only web files (html, js, css, webmanifest, png, svg), no dotfiles,
    no tests or tools, and every required file present
Standard library + git only. Exits non-zero on any problem.
"""

import argparse
import getpass
import os
import re
import socket
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FORBIDDEN_PATH = re.compile(
    r"(^|/)(\.local-https|backups|\.claude|dist|node_modules)/|"
    r"\.(key|pem|p12|pfx|zip|bundle)$|(^|/)\.env(\.|$)|(^|/)id_(rsa|ed25519)"
)
PRIVATE_KEY = re.compile(rb"-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----")
SITE_EXTENSIONS = {".html", ".js", ".css", ".webmanifest", ".png", ".svg"}
SITE_REQUIRED = ["index.html", "check.html", "sw.js", "manifest.webmanifest", "src/main.js",
                 "styles/app.css", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png"]


def git(*args, binary=False):
    out = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, check=True)
    return out.stdout if binary else out.stdout.decode("utf-8", "replace")


def quiet(*cmd):
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=5).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return ""


def local_identity():
    """Strings that identify this Mac or its owner and must never be published."""
    found = {
        "Bonjour name": quiet("scutil", "--get", "LocalHostName"),
        "computer name": quiet("scutil", "--get", "ComputerName"),
        "home folder": os.path.expanduser("~"),
        "user name": getpass.getuser(),
    }
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))
        found["Wi-Fi address"] = s.getsockname()[0]
        s.close()
    except OSError:
        pass
    email = quiet("git", "config", "user.email")
    if email and not email.endswith("users.noreply.github.com"):
        found["Git email"] = email
    # Ignore values too short or too generic to mean anything (e.g. CI's "runner").
    return {k: v for k, v in found.items() if v and len(v) >= 4 and v not in ("runner", "root", "/root", "127.0.0.1")}


def audit_tree(commit, identity, problems):
    for path in git("ls-tree", "-r", "--name-only", "-z", commit).split("\0"):
        if not path:
            continue
        where = f"{commit[:7]}:{path}"
        if FORBIDDEN_PATH.search(path):
            problems.append(f"{where}: file must not be published")
            continue
        data = git("show", f"{commit}:{path}", binary=True)
        if PRIVATE_KEY.search(data):
            problems.append(f"{where}: contains a private key")
        if path.endswith(".png"):
            continue
        text = data.decode("utf-8", "replace")
        for label, value in identity.items():
            if value.lower() in text.lower():
                problems.append(f"{where}: contains this Mac's {label}")


def audit_repo(ref, history, problems):
    identity = local_identity()
    commits = git("rev-list", ref).split() if history else [git("rev-parse", ref).strip()]
    for commit in commits:
        audit_tree(commit, identity, problems)
        for email in git("show", "-s", "--format=%ae%n%ce", commit).split():
            if not email.endswith("users.noreply.github.com"):
                problems.append(f"{commit[:7]}: commit email {email} is not a GitHub noreply address")
    return len(commits), identity


def audit_site(dist, problems):
    root = os.path.join(ROOT, dist)
    if not os.path.isdir(root):
        problems.append(f"{dist}/ does not exist (run make build)")
        return 0
    count = 0
    for dirpath, dirnames, names in os.walk(root):
        for hidden in [d for d in dirnames if d.startswith(".")]:
            problems.append(f"{dist}/{hidden}: hidden folder")
            dirnames.remove(hidden)
        for name in names:
            rel = os.path.relpath(os.path.join(dirpath, name), root)
            count += 1
            if name.startswith("."):
                problems.append(f"{dist}/{rel}: hidden file")
            elif os.path.splitext(name)[1] not in SITE_EXTENSIONS:
                problems.append(f"{dist}/{rel}: not a web file")
            elif rel.split(os.sep)[0] in ("tests", "tools", "docs", "deploy", "backups"):
                problems.append(f"{dist}/{rel}: development file")
            else:
                with open(os.path.join(dirpath, name), "rb") as fh:
                    if PRIVATE_KEY.search(fh.read()):
                        problems.append(f"{dist}/{rel}: contains a private key")
    for rel in SITE_REQUIRED:
        if not os.path.isfile(os.path.join(root, rel)):
            problems.append(f"{dist}/{rel}: required file missing")
    return count


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--ref", help="Git branch or commit to check (e.g. publish)")
    parser.add_argument("--history", action="store_true", help="also check every commit behind --ref")
    parser.add_argument("--dist", help="built site folder to check (e.g. dist)")
    args = parser.parse_args()
    if not args.ref and not args.dist:
        parser.error("give --ref and/or --dist")

    problems = []
    if args.ref:
        n, identity = audit_repo(args.ref, args.history, problems)
        print(f"Checked {n} commit(s) of {args.ref} for secrets, local files and {len(identity)} local identifiers.")
    if args.dist:
        n = audit_site(args.dist, problems)
        print(f"Checked {n} files in {args.dist}/.")
    if problems:
        print("NOT safe to publish:")
        for p in problems:
            print("  -", p)
        sys.exit(1)
    print("OK: nothing private found.")


if __name__ == "__main__":
    main()
