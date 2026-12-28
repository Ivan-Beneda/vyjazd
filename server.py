"""Local-only HTTP entry point for Výjazd. No public network listener."""

from __future__ import annotations

import argparse
import json
import os
import re
import sqlite3
import sys
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

import database
import engine

WEB = engine.ROOT / "web"
MIME = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".json": "application/json",
    ".woff2": "font/woff2",
    ".svg": "image/svg+xml",
    ".txt": "text/plain; charset=utf-8",
}
LIMIT = 8192


def unique(pairs):
    result = {}
    for k, v in pairs:
        engine.check(k not in result)
        result[k] = v
    return result


class Service(ThreadingHTTPServer):
    allow_reuse_address = False

    def __init__(self, address, books):
        assert address[0] == "127.0.0.1"
        self.books = books
        super().__init__(address, View)
        self.authority = f"127.0.0.1:{self.server_port}"
        self.origin = "http://" + self.authority


class View(BaseHTTPRequestHandler):
    server_version = "Vyjazd/1.1"
    sys_version = ""
    timeout = 8

    def log_message(self, *args):
        # No request or work-order content is written to a log.
        pass

    def send(self, data, content, status=200, extra=None):
        self.send_response(status)
        self.send_header("Content-Type", content)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "private, no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; "
            "object-src 'none'; frame-ancestors 'none'; form-action 'none'",
        )
        if extra:
            for k, v in extra.items():
                self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            try:
                self.wfile.write(data)
            except (BrokenPipeError, ConnectionResetError):
                pass

    def reply(self, obj, status=200):
        self.send(
            json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode("utf-8"),
            "application/json; charset=utf-8",
            status,
        )

    def accepted(self):
        return self.headers.get_all("Host") == [self.server.authority]

    def do_GET(self):
        if not self.accepted():
            return self.reply({"error": "origin"}, 403)
        if not self.path.startswith("/") or self.path.startswith("//"):
            return self.reply({"error": "path"}, 404)
        path = urlsplit(self.path).path
        if path == "/api/vyjazd":
            return self.reply({"version": 1, "local": True, "limit": engine.DEMO_LIMIT})
        name = "index.html" if path == "/" else path[1:]
        if not re.fullmatch(r"(?:fonts/)?[A-Za-z0-9][A-Za-z0-9_.-]*", name):
            return self.reply({"error": "path"}, 404)
        file = WEB / name
        if (
            file.suffix not in MIME
            or not file.is_file()
            or file.is_symlink()
            or not file.resolve().is_relative_to(WEB.resolve())
        ):
            return self.reply({"error": "path"}, 404)
        try:
            self.send(file.read_bytes(), MIME[file.suffix])
        except OSError:
            self.reply({"error": "unavailable"}, 503)

    def do_HEAD(self):
        self.do_GET()

    def do_POST(self):
        if (
            not self.accepted()
            or self.headers.get_all("Origin") != [self.server.origin]
            or self.headers.get("Sec-Fetch-Site", "same-origin") != "same-origin"
            or self.headers.get_all("X-Vyjazd") != ["1"]
        ):
            return self.reply({"error": "origin"}, 403)
        if self.path != "/api/vyjazd":
            return self.reply({"error": "path"}, 404)
        if self.headers.get_content_type() != "application/json" or self.headers.get(
            "Transfer-Encoding"
        ):
            return self.reply({"error": "type"}, 415)
        sizes = self.headers.get_all("Content-Length", [])
        if len(sizes) != 1 or not re.fullmatch(r"[0-9]{1,6}", sizes[0]) or int(sizes[0]) > LIMIT:
            return self.reply({"error": "size"}, 413)
        try:
            req = json.loads(self.rfile.read(int(sizes[0])).decode("utf-8"), object_pairs_hook=unique)
            engine.check(
                isinstance(req, dict)
                and type(req.get("op")) is str
                and req.get("book") in ("sample", "own")
            )
            book = self.server.books[req["book"]]
            if req["op"] == "read":
                engine.exact(req, "book")
                return self.reply({"state": book.state()})
            engine.check("expect" in req)
            expected = engine.number(req["expect"], 0)
            if req["op"] == "backup":
                engine.exact(req, "book", "expect")
                raw = book.snapshot(expected)
                name = f"Vyjazd-{book.book}-r{expected}.sqlite3"
                return self.send(
                    raw,
                    "application/octet-stream",
                    extra={"Content-Disposition": f'attachment; filename="{name}"'},
                )
            engine.exact(req, "book", "expect", "command")
            engine.check(req["op"] == "act")
            return self.reply({"state": book.act(expected, req["command"])})
        except database.Stale as e:
            return self.reply({"error": "stale", "state": e.state}, 409)
        except engine.Problem as e:
            return self.reply({"error": e.code, "detail": e.detail}, 422)
        except (ValueError, TypeError, KeyError, RecursionError):
            return self.reply({"error": "invalid"}, 400)
        except (OSError, sqlite3.Error, RuntimeError):
            return self.reply({"error": "unavailable"}, 503)


def run():
    parser = argparse.ArgumentParser(description="Výjazd · local dispatch desk")
    parser.add_argument("--data-dir", type=Path, help="Directory for two local SQLite books")
    parser.add_argument("--port", type=int, default=0, help="Loopback port, default automatic")
    parser.add_argument("--no-browser", action="store_true", help="Print the local address only")
    parser.add_argument("--lang", choices=("sk", "en"), default="sk")
    parser.add_argument("--book", choices=("sample", "own"), default="sample")
    parser.add_argument(
        "--stdin-stop", action="store_true", help="Allow automation to close this instance through stdin"
    )
    args = parser.parse_args()
    if not 0 <= args.port <= 65535:
        parser.error("--port must be 0…65535")
    default = Path(os.environ.get("LOCALAPPDATA") or Path.home() / ".local" / "share") / "Vyjazd"
    directory = (args.data_dir or default).resolve()
    for stream in (sys.stdout, sys.stderr):
        if stream and hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")
    try:
        books = {book: database.Ledger(directory, book) for book in ("sample", "own")}
        with Service(("127.0.0.1", args.port), books) as service:
            url = f"{service.origin}/?lang={args.lang}&book={args.book}"
            print(url, flush=True)
            print("Výjazd 1.1   |   Ctrl+C ukončí program   |   Ctrl+C to stop", flush=True)
            if args.stdin_stop:

                def close():
                    for line in sys.stdin:
                        if line.strip() == "stop":
                            service.shutdown()
                            break

                threading.Thread(target=close, daemon=True).start()
            if not args.no_browser:
                threading.Timer(0.3, lambda: webbrowser.open_new_tab(url)).start()
            service.serve_forever(poll_interval=0.2)
    except KeyboardInterrupt:
        return 0
    except (OSError, RuntimeError, sqlite3.Error):
        print("Skontroluj priečinok databázy a port. Check the data folder and port.", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(run())
