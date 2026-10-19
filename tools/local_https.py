#!/usr/bin/env python3
"""Private HTTPS for installing the offline game on the family iPad.

iPadOS only allows offline web apps (service workers) on HTTPS addresses. This
tool serves dist/ over HTTPS from this Mac on the home Wi-Fi, so nothing is
uploaded anywhere. Standard library + macOS `openssl` only.

    python3 tools/local_https.py setup   # once: make a certificate for this Mac
    python3 tools/local_https.py serve   # while installing or updating the iPad

setup creates a one-time certificate authority (CA), signs a certificate for
this Mac with it, then DELETES the CA's private key, so that CA can never sign
anything else: trusting it only ever vouches for this one Mac certificate.
(Name constraints are deliberately not used: some TLS verifiers reject them.)
The iPad must trust the CA once; see docs/IPAD-OFFLINE.md.

Secrets live in .local-https/ (ignored by Git and left out of backups).
"""

import argparse
import datetime
import functools
import http.server
import os
import shutil
import socket
import ssl
import subprocess
import sys
import tempfile
import threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIR = os.path.join(ROOT, ".local-https")
CA_NAME = "Misha Number World Local CA"
CA_FILE = "Misha-Number-World-Local-CA.crt"
HTTPS_PORT = 8443
HELPER_PORT = 8080

sys.path.insert(0, os.path.join(ROOT, "tools"))
import serve  # noqa: E402  (shared handler and LAN address helper)


def run(*cmd):
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        sys.exit(f"Command failed: {' '.join(cmd)}\n{result.stderr.strip()}")
    return result.stdout


def mac_hostname():
    """The Bonjour name the iPad can use, e.g. Your-MacBook.local."""
    name = run("scutil", "--get", "LocalHostName").strip()
    return f"{name}.local"


def setup(args):
    host = mac_hostname()
    ip = serve.lan_address()
    if os.path.isdir(DIR) and not args.force:
        sys.exit(f"{os.path.relpath(DIR, ROOT)}/ already exists. Use --force to replace it "
                 "(the iPad will then need the new certificate installed).")
    if os.path.isdir(DIR):
        shutil.rmtree(DIR)
    os.makedirs(DIR, mode=0o700)

    sans = [f"DNS:{host}", "DNS:localhost", "IP:127.0.0.1"] + ([f"IP:{ip}"] if ip else [])
    with tempfile.TemporaryDirectory() as tmp:
        ca_key = os.path.join(tmp, "ca.key")
        cnf = os.path.join(tmp, "openssl.cnf")
        with open(cnf, "w") as fh:
            fh.write(f"""[req]
distinguished_name = dn
[dn]
[v3_ca]
basicConstraints = critical, CA:TRUE, pathlen:0
keyUsage = critical, keyCertSign, cRLSign
subjectKeyIdentifier = hash
[v3_server]
basicConstraints = critical, CA:FALSE
keyUsage = critical, digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth
subjectAltName = {", ".join(sans)}
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid,issuer
""")
        ca_crt = os.path.join(DIR, CA_FILE)
        key = os.path.join(DIR, "server.key")
        crt = os.path.join(DIR, "server.crt")
        csr = os.path.join(tmp, "server.csr")
        run("openssl", "genrsa", "-out", ca_key, "3072")
        run("openssl", "req", "-x509", "-new", "-key", ca_key, "-sha256", "-days", "825",
            "-subj", f"/CN={CA_NAME}/O=Family (private)", "-config", cnf, "-extensions", "v3_ca", "-out", ca_crt)
        run("openssl", "genrsa", "-out", key, "2048")
        run("openssl", "req", "-new", "-key", key, "-subj", f"/CN={host}", "-config", cnf, "-out", csr)
        run("openssl", "x509", "-req", "-in", csr, "-CA", ca_crt, "-CAkey", ca_key, "-set_serial",
            str(int(datetime.datetime.now().timestamp())), "-days", "397", "-sha256",
            "-extfile", cnf, "-extensions", "v3_server", "-out", crt)
        run("openssl", "verify", "-CAfile", ca_crt, crt)
        # ca.key is inside the temporary folder and is deleted here.
    os.chmod(key, 0o600)
    print(f"Certificate ready for https://{host}:{HTTPS_PORT}/" + (f" and https://{ip}:{HTTPS_PORT}/" if ip else ""))
    print(f"CA certificate for the iPad: {os.path.relpath(os.path.join(DIR, CA_FILE), ROOT)}")
    print("The CA private key was deleted: this CA cannot sign anything else.")
    print("Expires:", run("openssl", "x509", "-in", crt, "-noout", "-enddate").strip().split("=", 1)[1])


class DualStackServer(http.server.ThreadingHTTPServer):
    """Listens on IPv6 and IPv4 at once: the iPad may reach Name.local over either."""

    address_family = socket.AF_INET6

    def server_bind(self):
        self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        super().server_bind()


def make_server(host, port, handler):
    if host in ("", "0.0.0.0", "::"):
        return DualStackServer(("::", port), handler)
    return http.server.ThreadingHTTPServer((host, port), handler)


class HelperHandler(http.server.BaseHTTPRequestHandler):
    """Plain-HTTP helper on the home network: only offers the CA certificate."""

    def do_GET(self):
        if self.path.split("?")[0] == "/" + CA_FILE:
            body = open(os.path.join(DIR, CA_FILE), "rb").read()
            self.send_response(200)
            self.send_header("Content-Type", "application/x-x509-ca-cert")
            self.send_header("Content-Disposition", f'attachment; filename="{CA_FILE}"')
        elif self.path.split("?")[0] == "/":
            host = mac_hostname()
            body = f"""<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Install on iPad</title>
<body style="font:20px/1.5 -apple-system,sans-serif;max-width:720px;margin:40px auto;padding:0 20px">
<h1>Misha's Number World: iPad setup</h1>
<ol>
<li><a href="/{CA_FILE}">Download the home certificate</a>, then tap <b>Allow</b>.</li>
<li>Settings → <b>Profile Downloaded</b> → Install.</li>
<li>Settings → General → About → <b>Certificate Trust Settings</b> → turn on <b>{CA_NAME}</b>.</li>
<li>Open <a href="https://{host}:{HTTPS_PORT}/">https://{host}:{HTTPS_PORT}/</a> in Safari and follow docs/IPAD-OFFLINE.md.</li>
</ol></body>""".encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
        else:
            self.send_error(404)
            return
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):
        pass


def serve_https(args):
    crt, key = os.path.join(DIR, "server.crt"), os.path.join(DIR, "server.key")
    if not os.path.isfile(crt):
        sys.exit("No certificate yet. Run: make https-setup")
    dist = os.path.join(ROOT, "dist")
    if not os.path.isfile(os.path.join(dist, "sw.js")):
        sys.exit("No production build yet. Run: make build")
    expiry = run("openssl", "x509", "-in", crt, "-noout", "-enddate").strip().split("=", 1)[1]

    serve.Handler.extra_headers = serve.global_headers(os.path.join(ROOT, "deploy", "_headers"))
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.minimum_version = ssl.TLSVersion.TLSv1_2
    context.load_cert_chain(crt, key)
    httpd = make_server(args.host, HTTPS_PORT, functools.partial(serve.Handler, directory=dist))
    httpd.socket = context.wrap_socket(httpd.socket, server_side=True)
    helper = make_server(args.host, HELPER_PORT, HelperHandler)
    threading.Thread(target=helper.serve_forever, daemon=True).start()

    host, ip = mac_hostname(), serve.lan_address()
    print("Serving the production build (dist/) over HTTPS on the home network only.")
    print(f"  Game (iPad Safari):        https://{host}:{HTTPS_PORT}/")
    if ip:
        print(f"                             https://{ip}:{HTTPS_PORT}/  (only if the name above does not open)")
    print(f"  Certificate helper page:   http://{host}:{HELPER_PORT}/")
    print(f"  Certificate valid until:   {expiry}")
    print("Keep this window open until the iPad check page says 'Ready to play offline'. Ctrl+C stops.")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    p_setup = sub.add_parser("setup", help="create the local certificate")
    p_setup.add_argument("--force", action="store_true", help="replace an existing certificate")
    p_serve = sub.add_parser("serve", help="serve dist/ over HTTPS")
    p_serve.add_argument("--host", default="0.0.0.0")
    args = parser.parse_args()
    setup(args) if args.command == "setup" else serve_https(args)


if __name__ == "__main__":
    main()
