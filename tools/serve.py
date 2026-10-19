#!/usr/bin/env python3
"""Static file server for development and for opening the game on an iPad.

Serves a folder (the project root by default) with correct MIME types and
no caching, and prints the address to type on the iPad. Standard library only.

    python3 tools/serve.py                 # dev: serves the project folder
    python3 tools/serve.py --root dist     # preview the production build
    python3 tools/serve.py --root dist --headers deploy/_headers
                                           # same, with the hosting security headers
"""

import argparse
import functools
import http.server
import os
import socket
import sys

MIME = {
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
}


def global_headers(path):
    """Headers from the "/*" block of a Cloudflare/Netlify-style _headers file."""
    headers, active = {}, False
    for raw in open(path, encoding="utf-8"):
        line = raw.rstrip("\n")
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        if not line[0].isspace():
            active = line.strip() == "/*"
        elif active and ":" in line:
            name, value = line.strip().split(":", 1)
            headers[name.strip()] = value.strip()
    return headers


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, **MIME}
    extra_headers = {}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        for name, value in self.extra_headers.items():
            if name.lower() != "x-content-type-options":
                self.send_header(name, value)
        super().end_headers()

    def log_message(self, fmt, *args):
        if os.environ.get("QUIET"):
            return
        super().log_message(fmt, *args)


def lan_address():
    """Best-effort local network IP (no packets are sent)."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except OSError:
        return None
    finally:
        s.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--root", default=".", help="folder to serve (default: project root)")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--host", default="0.0.0.0", help="use 127.0.0.1 to allow only this Mac")
    parser.add_argument("--headers", help="also send the /* headers from this _headers file")
    args = parser.parse_args()
    if args.headers:
        Handler.extra_headers = global_headers(args.headers)

    root = os.path.abspath(args.root)
    if not os.path.isfile(os.path.join(root, "index.html")):
        sys.exit(f"No index.html in {root}. (Run `make build` first to preview dist/.)")

    handler = functools.partial(Handler, directory=root)
    with http.server.ThreadingHTTPServer((args.host, args.port), handler) as httpd:
        print(f"Serving {root}")
        print(f"  On this Mac:  http://localhost:{args.port}/")
        ip = lan_address()
        if ip and args.host == "0.0.0.0":
            print(f"  On the iPad:  http://{ip}:{args.port}/   (same Wi-Fi network)")
        print("Press Ctrl+C to stop.")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nStopped.")


if __name__ == "__main__":
    main()
