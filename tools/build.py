#!/usr/bin/env python3
"""Production build: copies the app into dist/ and prepares offline support.

No bundler is needed: the app is plain ES modules. The build
  1. checks that every relative import and every file the pages reference exists,
  2. syntax-checks all scripts with JavaScriptCore (Safari's engine) if available,
  3. copies the app files into dist/ (plus Cloudflare-only files from deploy/
     with --cloudflare),
  4. stamps a content-hash version into the pages and sw.js and lists every
     app file in the service worker's offline cache,
  5. proves that everything the game can load is in that offline cache, and
     that every URL is relative, so the game works in any folder such as
     https://<name>.github.io/misha-number-world/.
Standard library only.
"""

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")
JSC = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc"
APP_FILES = ["index.html", "check.html", "manifest.webmanifest", "sw.js"]
APP_DIRS = ["src", "styles", "icons"]
PAGES = ["index.html", "check.html"]
# Cloudflare Pages only (`--cloudflare`); GitHub Pages ignores them.
HOSTING_FILES = {"deploy/_headers": "_headers", "deploy/robots.txt": "robots.txt"}
# Runtime URLs in scripts (register, location.assign, fetch…) must be relative too.
RUNTIME_URL_RE = re.compile(r"""(?:register|assign|replace|fetch|open)\(\s*['"`]([^'"`]+)['"`]""")

IMPORT_RE = re.compile(r"""(?:import|export)\s[^'"]*?from\s*['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]\s*\)""")
HTML_REF_RE = re.compile(r"""(?:src|href)="([^"#:]+)\"""")


def page_ref(ref):
    """A link to a folder ("./") means that folder's index.html."""
    return ref + "index.html" if ref.endswith("/") else ref


CSS_URL_RE = re.compile(r"""url\(\s*['"]?([^'")#:]+)['"]?\s*\)""")


def fail(message):
    sys.exit(f"Build failed: {message}")


def app_files():
    files = [f for f in APP_FILES]
    for d in APP_DIRS:
        for dirpath, _, names in os.walk(os.path.join(ROOT, d)):
            for name in sorted(names):
                if name.startswith("."):
                    continue
                files.append(os.path.relpath(os.path.join(dirpath, name), ROOT))
    return sorted(files)


def check_references(files):
    problems = []
    for rel in files:
        if not rel.endswith(".js"):
            continue
        path = os.path.join(ROOT, rel)
        text = open(path, encoding="utf-8").read()
        for match in IMPORT_RE.finditer(text):
            spec = match.group(1) or match.group(2)
            target = os.path.normpath(os.path.join(os.path.dirname(path), spec))
            if not os.path.isfile(target):
                problems.append(f"{rel} imports missing {spec}")
    for page in PAGES:
        html = open(os.path.join(ROOT, page), encoding="utf-8").read()
        for ref in map(page_ref, HTML_REF_RE.findall(html)):
            if not os.path.isfile(os.path.join(ROOT, os.path.normpath(ref))):
                problems.append(f"{page} references missing {ref}")
    if problems:
        fail("\n  " + "\n  ".join(problems))


def reachable_files():
    """Every file the pages can load: page refs, the JS import graph, CSS urls, manifest icons."""
    seen = set()
    todo = list(PAGES)
    while todo:
        rel = os.path.normpath(todo.pop())
        if rel in seen:
            continue
        seen.add(rel)
        path = os.path.join(ROOT, rel)
        base = os.path.dirname(rel)
        if rel.endswith(".html"):
            refs = [page_ref(r) for r in HTML_REF_RE.findall(open(path, encoding="utf-8").read())]
        elif rel.endswith(".js"):
            refs = [m.group(1) or m.group(2) for m in IMPORT_RE.finditer(open(path, encoding="utf-8").read())]
        elif rel.endswith(".css"):
            refs = CSS_URL_RE.findall(open(path, encoding="utf-8").read())
        elif rel.endswith(".webmanifest"):
            refs = [icon["src"] for icon in json.load(open(path, encoding="utf-8")).get("icons", [])]
            base = os.path.dirname(rel)
        else:
            refs = []
        todo.extend(os.path.normpath(os.path.join(base, r)) for r in refs)
    return seen


def check_relative_urls(files):
    """Absolute or root-relative URLs would break under a GitHub Pages project path."""
    problems = []
    for rel in files:
        path = os.path.join(ROOT, rel)
        if rel.endswith(".html"):
            refs = HTML_REF_RE.findall(open(path, encoding="utf-8").read())
        elif rel.endswith(".js"):
            text = open(path, encoding="utf-8").read()
            refs = [m.group(1) or m.group(2) for m in IMPORT_RE.finditer(text)] + RUNTIME_URL_RE.findall(text)
        elif rel.endswith(".css"):
            refs = CSS_URL_RE.findall(open(path, encoding="utf-8").read())
        elif rel.endswith(".webmanifest"):
            manifest = json.load(open(path, encoding="utf-8"))
            refs = [icon["src"] for icon in manifest.get("icons", [])]
            refs += [manifest.get(k, "./") for k in ("start_url", "scope", "id")]
        else:
            continue
        for ref in refs:
            if ref.startswith("/") or re.match(r"^[a-z][a-z0-9+.-]*:", ref, re.I):
                problems.append(f"{rel}: {ref}")
    for rel in ("index.html", "check.html"):
        for ref in re.findall(r'(?:src|href)="([^"]+)"', open(os.path.join(ROOT, rel), encoding="utf-8").read()):
            if ref.startswith(("/", "http:", "https:", "//")):
                problems.append(f"{rel}: {ref}")
    if problems:
        fail("URLs must be relative (./…) to work under a GitHub Pages path:\n  " + "\n  ".join(sorted(set(problems))))


def check_offline_coverage(assets):
    cached = {os.path.normpath(a[2:]) for a in assets if a != "./"}
    missing = sorted(f for f in reachable_files() if f not in cached)
    if missing:
        fail("files the game loads are missing from the offline cache:\n  " + "\n  ".join(missing))
    return len(cached)


def check_syntax(files):
    modules = [os.path.join(ROOT, f) for f in files if f.endswith(".js")]
    if not os.path.exists(JSC):
        print("  (JavaScriptCore not found; skipping syntax check)")
        return
    result = subprocess.run([JSC, "-m", os.path.join(ROOT, "tools", "check-syntax.js"), "--", *modules],
                            capture_output=True, text=True)
    print("  " + (result.stdout.strip() or result.stderr.strip()))
    if result.returncode != 0:
        fail("syntax errors (see above)")


def main():
    files = app_files()
    print("Checking references…")
    check_references(files)
    check_relative_urls(files)
    print("Checking syntax…")
    check_syntax(files)

    digest = hashlib.sha256()
    for rel in files:
        if rel == "sw.js":
            continue
        digest.update(rel.encode())
        with open(os.path.join(ROOT, rel), "rb") as fh:
            digest.update(fh.read())
    version = digest.hexdigest()[:12]

    print(f"Copying into dist/ (version {version})…")
    if os.path.isdir(DIST):
        shutil.rmtree(DIST)
    for rel in files:
        dest = os.path.join(DIST, rel)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        shutil.copy2(os.path.join(ROOT, rel), dest)

    assets = ["./"] + [f"./{rel}" for rel in files if rel != "sw.js"]
    print("Checking offline coverage…")
    count = check_offline_coverage(assets)
    print(f"  Every file the game loads is precached ({count} files)")

    for page in PAGES:
        page_path = os.path.join(DIST, page)
        html = open(page_path, encoding="utf-8").read()
        stamped = html.replace('<meta name="app-build" content="dev">', f'<meta name="app-build" content="{version}">')
        if stamped == html:
            fail(f'{page} is missing <meta name="app-build" content="dev">')
        if page == "check.html":
            placeholder = '<script type="application/json" id="expected-assets">[]</script>'
            if placeholder not in stamped:
                fail("check.html is missing the expected-assets placeholder")
            stamped = stamped.replace(placeholder, f'<script type="application/json" id="expected-assets">{json.dumps(assets)}</script>')
        open(page_path, "w", encoding="utf-8").write(stamped)
    sw_path = os.path.join(DIST, "sw.js")
    sw = open(sw_path, encoding="utf-8").read()
    sw = sw.replace("const VERSION = 'dev';", f"const VERSION = '{version}';")
    sw = re.sub(r"const ASSETS = \[[^\]]*\];", "const ASSETS = [\n  " + ",\n  ".join(repr(a) for a in assets) + ",\n];", sw)
    if version not in sw:
        fail("could not stamp sw.js")
    open(sw_path, "w", encoding="utf-8").write(sw)

    if "--cloudflare" in sys.argv[1:]:
        for src, dest in HOSTING_FILES.items():
            shutil.copy2(os.path.join(ROOT, src), os.path.join(DIST, dest))
        print("  Added Cloudflare Pages files (_headers, robots.txt)")

    size = sum(os.path.getsize(os.path.join(DIST, f)) for f in files)
    print(f"Built {len(files)} files ({size / 1024:.0f} KB) into dist/")


if __name__ == "__main__":
    main()
