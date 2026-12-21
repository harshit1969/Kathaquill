"""Run on Hatri Nexus behind private Tailscale HTTPS; bind loopback only."""
import argparse
from contextlib import closing
import base64
import hmac
import json
import os
import secrets
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from archive import connect, root, snapshot
from kindle import login, sync_once

STATIC = Path(__file__).parent / "web"
TYPES = {"/": ("index.html", "text/html; charset=utf-8"),
         "/app.js": ("app.js", "text/javascript; charset=utf-8"),
         "/style.css": ("style.css", "text/css; charset=utf-8")}


def password():
    path = root() / "archive-password"
    if not path.exists():
        fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        with os.fdopen(fd, "w") as file:
            file.write(secrets.token_urlsafe(24))
    return path.read_text().strip()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def send_data(self, status, content, content_type, *, challenge=False, download=False):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'")
        if challenge:
            self.send_header("WWW-Authenticate", 'Basic realm="Kathaquill Margins", charset="UTF-8"')
        if download:
            self.send_header("Content-Disposition", 'attachment; filename="kathaquill-margins.json"')
        self.end_headers()
        self.wfile.write(content)

    def authenticated(self):
        auth = self.headers.get("Authorization", "")
        if not auth.startswith("Basic "):
            return False
        try:
            supplied = base64.b64decode(auth[6:], validate=True)
            return hmac.compare_digest(supplied, ("reader:" + self.server.archive_password).encode())
        except Exception:
            return False

    def do_GET(self):
        if not self.authenticated():
            self.send_data(401, b"Private archive. Sign in.", "text/plain", challenge=True)
            return
        if self.path in ("/api/archive", "/api/export"):
            with closing(connect()) as db:
                data = json.dumps(snapshot(db), ensure_ascii=False).encode()
            self.send_data(200, data, "application/json; charset=utf-8", download=self.path.endswith("export"))
        elif self.path in TYPES:
            name, mime = TYPES[self.path]
            self.send_data(200, (STATIC / name).read_bytes(), mime)
        else:
            self.send_data(404, b"Not found", "text/plain")


def sync_loop(interval):
    while True:
        try:
            ok = sync_once()
        except Exception:
            ok = False
        # Longer retry on partial failure/expired sessions; do not hammer Amazon.
        time.sleep(interval if ok else max(interval, 3600))


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description="Kathaquill Margins")
    parser.add_argument("command", choices=["init", "login", "sync", "serve"])
    parser.add_argument("--port", type=int, default=8766)
    parser.add_argument("--interval", type=int, default=900, help="Sync seconds (minimum 900)")
    parser.add_argument("--no-sync", action="store_true", help="Serve archive only")
    args = parser.parse_args()
    if args.command == "init":
        password()
        with closing(connect()):
            pass
        print("Archive ready. Username: reader. Password file:", root() / "archive-password")
    elif args.command == "login":
        login()
    elif args.command == "sync":
        raise SystemExit(0 if sync_once() else 1)
    else:
        server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
        server.archive_password = password()
        with closing(connect()):
            pass
        if not args.no_sync:
            threading.Thread(target=sync_loop, args=(max(900, args.interval),), daemon=True).start()
        print(f"Margins listening on 127.0.0.1:{args.port}")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            server.server_close()

if __name__ == "__main__":
    main()
