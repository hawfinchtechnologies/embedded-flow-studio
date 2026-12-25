#!/usr/bin/env python3
"""Desktop WebView (dist/) XSS, CSP, source-map, traversal verifier, and loopback server for ZAP."""
from __future__ import annotations

import argparse
import http.client
import http.server
import json
import mimetypes
import re
import signal
import sys
import threading
import urllib.parse
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

FORBIDDEN_BUNDLE_SINKS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("document.write", re.compile(r"\bdocument\.write(?:ln)?\s*\(")),
    ("javascript:alert", re.compile(r"javascript\s*:\s*alert", re.IGNORECASE)),
    ("eval(", re.compile(r"\beval\s*\(")),
    ("new Function(", re.compile(r"\bnew\s+Function\s*\(")),
    ("outerHTML=", re.compile(r"\.outerHTML\s*=")),
)
INLINE_HANDLER_RE = re.compile(r"^on[a-z]+$", re.IGNORECASE)
EXTERNAL_URL_RE = re.compile(r"^(?:https?:)?//", re.IGNORECASE)
TRAVERSAL_PROBES = (
    "/%2e%2e/package.json",
    "/../../etc/passwd",
    "/assets/..%2f..%2fpackage.json",
    "/..%5cpackage.json",
)
REQUIRED_CSP_DIRECTIVES = (
    ("script-src", "'self'"),
    ("object-src", "'none'"),
    ("base-uri", "'none'"),
    ("frame-ancestors", "'none'"),
    ("form-action", "'none'"),
)


def _viol(check: str, target: str, message: str) -> dict[str, Any]:
    return {"check": check, "target": target, "message": message}


class IndexHtmlAuditor(HTMLParser):
    """Stdlib HTML parser auditing index.html for inline scripts, handlers, and external assets."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.violations: list[dict[str, Any]] = []
        self.local_assets: list[str] = []
        self._in_script = False
        self._script_buf: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag_l = tag.lower()
        attr_map: dict[str, str] = {}
        for k, v in attrs:
            kl, val = k.lower(), (v or "").strip()
            attr_map[kl] = val
            if INLINE_HANDLER_RE.match(kl):
                self.violations.append(_viol("html_hygiene", "index.html", f"Inline event handler '{kl}' on <{tag_l}>"))
            if kl in {"href", "src", "action", "formaction", "xlink:href"} and val.lower().startswith("javascript:"):
                self.violations.append(_viol("html_hygiene", "index.html", f"Disallowed javascript: URI in <{tag_l} {kl}=...>"))

        if tag_l == "script":
            self._in_script, self._script_buf = True, []
            src = attr_map.get("src", "")
            if src:
                if EXTERNAL_URL_RE.match(src):
                    self.violations.append(_viol("html_hygiene", "index.html", f"External script reference disallowed: {src}"))
                elif not src.lower().startswith("javascript:"):
                    self.local_assets.append(src)
        elif tag_l == "link":
            href = attr_map.get("href", "")
            if href:
                if EXTERNAL_URL_RE.match(href):
                    self.violations.append(_viol("html_hygiene", "index.html", f"External link reference disallowed: {href}"))
                elif not href.lower().startswith(("javascript:", "data:")):
                    self.local_assets.append(href)

    def handle_data(self, data: str) -> None:
        if self._in_script:
            self._script_buf.append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == "script" and self._in_script:
            if "".join(self._script_buf).strip():
                self.violations.append(_viol("html_hygiene", "index.html", "Inline <script> block disallowed under strict CSP"))
            self._in_script, self._script_buf = False, []


def check_no_sourcemaps(dist_dir: Path) -> list[dict[str, Any]]:
    maps = sorted(p.relative_to(dist_dir).as_posix() for p in dist_dir.rglob("*.map") if p.is_file())
    return [_viol("no_sourcemaps", rel, f"Source map file must not ship in desktop WebView bundle: {rel}") for rel in maps]


def check_index_html(dist_dir: Path) -> tuple[list[dict[str, Any]], list[str]]:
    index_path = dist_dir / "index.html"
    if not index_path.is_file():
        return [_viol("html_hygiene", "index.html", f"Missing entry file: {index_path}")], []
    auditor = IndexHtmlAuditor()
    auditor.feed(index_path.read_text(encoding="utf-8", errors="replace"))
    auditor.close()
    return auditor.violations, auditor.local_assets


def check_bundle_sinks(dist_dir: Path) -> list[dict[str, Any]]:
    viols: list[dict[str, Any]] = []
    targets: list[Path] = []
    assets_dir = dist_dir / "assets"
    if assets_dir.is_dir():
        targets.extend(sorted(assets_dir.glob("*.js")))
    targets.extend(sorted(p for p in dist_dir.glob("*.js") if p.is_file()))
    targets.extend(sorted(p for p in dist_dir.glob("*.html") if p.is_file()))
    for path in targets:
        rel = path.relative_to(dist_dir).as_posix()
        text = path.read_text(encoding="utf-8", errors="replace")
        for sink_name, pattern in FORBIDDEN_BUNDLE_SINKS:
            if pattern.search(text):
                viols.append(_viol("bundle_sinks", rel, f"Forbidden XSS/code-execution sink '{sink_name}' found in {rel}"))
    return viols


def load_tauri_csp(tauri_conf: Path) -> tuple[str | None, list[dict[str, Any]]]:
    if not tauri_conf.is_file():
        return None, [_viol("csp_config", str(tauri_conf), f"Missing Tauri config: {tauri_conf}")]
    try:
        data = json.loads(tauri_conf.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return None, [_viol("csp_config", str(tauri_conf), f"Invalid JSON: {exc}")]

    csp = data.get("app", {}).get("security", {}).get("csp")
    if not isinstance(csp, str) or not csp.strip():
        return None, [_viol("csp_config", str(tauri_conf), "app.security.csp must be a non-empty string")]

    viols: list[dict[str, Any]] = []
    dirs = {t[0].lower(): t[1:] for p in csp.split(";") if (t := p.strip().split())}
    if "'unsafe-eval'" in csp.lower():
        viols.append(_viol("csp_config", str(tauri_conf), "CSP must not allow 'unsafe-eval'"))
    for name, req in REQUIRED_CSP_DIRECTIVES:
        if req not in dirs.get(name, []):
            viols.append(_viol("csp_config", str(tauri_conf), f"CSP must enforce {name} {req}"))
    for tok in dirs.get("connect-src", []):
        if "*" in tok or tok.lower() in {"http:", "https:"}:
            viols.append(_viol("csp_config", str(tauri_conf), f"CSP connect-src must not allow wildcard token: {tok!r}"))
    return csp.strip(), viols


def _is_traversal_path(raw_path: str) -> bool:
    low = raw_path.lower()
    return any(tok in low for tok in ("..", "%2e%2e", "%2e.", ".%2e", "%252e", "\\", "%5c", "\x00", "%00"))


def _make_handler(dist_root: Path, csp: str) -> type[http.server.BaseHTTPRequestHandler]:
    resolved_root = dist_root.resolve()

    class SecureDistHandler(http.server.BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
            return

        def _send_headers(self, status: int, content_type: str, length: int) -> None:
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(length))
            self.send_header("Content-Security-Policy", csp)
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Frame-Options", "DENY")
            self.end_headers()

        def _serve(self, send_body: bool) -> None:
            raw_path = self.path.split("?", 1)[0]
            if _is_traversal_path(raw_path) or _is_traversal_path(urllib.parse.unquote(raw_path)):
                body = b"Bad Request"
                self._send_headers(400, "text/plain; charset=utf-8", len(body))
                if send_body:
                    self.wfile.write(body)
                return

            decoded = urllib.parse.unquote(raw_path)
            rel_str = "index.html" if decoded in ("", "/") else decoded.lstrip("/")
            candidate = (resolved_root / rel_str).resolve()
            if not candidate.is_relative_to(resolved_root):
                body = b"Forbidden"
                self._send_headers(403, "text/plain; charset=utf-8", len(body))
                if send_body:
                    self.wfile.write(body)
                return
            if not candidate.is_file():
                body = b"Not Found"
                self._send_headers(404, "text/plain; charset=utf-8", len(body))
                if send_body:
                    self.wfile.write(body)
                return

            data = candidate.read_bytes()
            ctype = mimetypes.guess_type(candidate.name)[0] or "application/octet-stream"
            self._send_headers(200, ctype, len(data))
            if send_body:
                self.wfile.write(data)

        def do_GET(self) -> None:  # noqa: N802
            self._serve(send_body=True)

        def do_HEAD(self) -> None:  # noqa: N802
            self._serve(send_body=False)

    return SecureDistHandler


def check_live_server(dist_dir: Path, csp: str, local_assets: list[str]) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    viols: list[dict[str, Any]] = []
    telemetry: dict[str, Any] = {"assets_checked": [], "traversal_probes": {}}
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _make_handler(dist_dir, csp))
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        paths = ["/"] + [a if a.startswith("/") else "/" + a.lstrip("./") for a in local_assets]
        for req_path in dict.fromkeys(paths):
            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
            try:
                conn.request("GET", req_path)
                resp = conn.getresponse()
                resp.read()
                telemetry["assets_checked"].append({"path": req_path, "status": resp.status})
                if resp.status != 200:
                    viols.append(_viol("live_http", req_path, f"Expected HTTP 200 for {req_path}, got {resp.status}"))
                if resp.getheader("Content-Security-Policy") != csp:
                    viols.append(_viol("live_http", req_path, "Response Content-Security-Policy mismatch"))
                if resp.getheader("X-Content-Type-Options") != "nosniff":
                    viols.append(_viol("live_http", req_path, "Missing/invalid X-Content-Type-Options"))
                if resp.getheader("X-Frame-Options") != "DENY":
                    viols.append(_viol("live_http", req_path, "Missing/invalid X-Frame-Options"))
            finally:
                conn.close()

        for probe in TRAVERSAL_PROBES:
            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
            try:
                conn.request("GET", probe)
                resp = conn.getresponse()
                resp.read()
                telemetry["traversal_probes"][probe] = resp.status
                if resp.status not in (400, 403, 404):
                    viols.append(_viol("live_traversal", probe, f"Traversal probe not rejected (HTTP {resp.status})"))
            finally:
                conn.close()
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=2)
    return viols, telemetry


def serve_only(dist_dir: Path, tauri_conf: Path, port_file: Path | None) -> int:
    if not dist_dir.is_dir():
        print(f"Built dist directory not found: {dist_dir}", file=sys.stderr)
        return 1
    csp, csp_viols = load_tauri_csp(tauri_conf)
    if not csp or csp_viols:
        for v in csp_viols:
            print(f"CSP error: {v['message']}", file=sys.stderr)
        return 1

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _make_handler(dist_dir, csp))
    port = server.server_address[1]

    def _handle_stop(_signum: int, _frame: Any) -> None:
        threading.Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, _handle_stop)
    signal.signal(signal.SIGINT, _handle_stop)

    if port_file is not None:
        port_file.parent.mkdir(parents=True, exist_ok=True)
        tmp = port_file.with_suffix(port_file.suffix + ".tmp")
        tmp.write_text(f"{port}\n", encoding="utf-8")
        tmp.replace(port_file)
    else:
        print(port, flush=True)

    try:
        server.serve_forever()
    finally:
        server.server_close()
    return 0


def verify_webview(dist_dir: Path, tauri_conf: Path) -> dict[str, Any]:
    if not dist_dir.is_dir():
        err = _viol("dist_exists", str(dist_dir), f"Built dist directory not found: {dist_dir}")
        return {"passed": False, "violation_count": 1, "violations": [err], "checks": {}}

    map_viols = check_no_sourcemaps(dist_dir)
    html_viols, local_assets = check_index_html(dist_dir)
    sink_viols = check_bundle_sinks(dist_dir)
    csp, csp_viols = load_tauri_csp(tauri_conf)
    live_viols, live_telemetry = check_live_server(dist_dir, csp, local_assets) if csp else ([], {"skipped": True})

    checks = {
        "no_sourcemaps": map_viols,
        "html_hygiene": html_viols,
        "bundle_sinks": sink_viols,
        "csp_config": csp_viols,
        "live_csp_and_traversal": live_viols,
    }
    all_viols = [v for items in checks.values() for v in items]
    return {
        "passed": not all_viols,
        "violation_count": len(all_viols),
        "dist_dir": str(dist_dir),
        "tauri_conf": str(tauri_conf),
        "live_telemetry": live_telemetry,
        "checks": {k: {"passed": not v, "violations": v} for k, v in checks.items()},
        "violations": all_viols,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Verify Desktop WebView bundle security or serve on loopback for ZAP.")
    parser.add_argument("--dist-dir", type=Path, default=Path("dist"))
    parser.add_argument("--tauri-conf", type=Path, default=Path("src-tauri/tauri.conf.json"))
    parser.add_argument("--json-out", type=Path, default=None)
    parser.add_argument("--serve-only", action="store_true", help="Serve dist/ on 127.0.0.1 with strict CSP until SIGTERM")
    parser.add_argument("--port-file", type=Path, default=None, help="Write bound loopback port to file in --serve-only mode")
    args = parser.parse_args(argv)

    if args.serve_only:
        return serve_only(args.dist_dir.resolve(), args.tauri_conf.resolve(), args.port_file)

    report = verify_webview(args.dist_dir.resolve(), args.tauri_conf.resolve())
    if args.json_out is not None:
        args.json_out.parent.mkdir(parents=True, exist_ok=True)
        args.json_out.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

    if report["passed"]:
        checked = len(report.get("live_telemetry", {}).get("assets_checked", []))
        print(f"WebView security verification PASSED ({checked} assets checked, 0 violations).")
        return 0
    print(f"WebView security verification FAILED ({report['violation_count']} violation(s)):")
    for v in report["violations"]:
        print(f"  - [{v['check']}] {v['target']}: {v['message']}")
    return 1


if __name__ == "__main__":
    sys.exit(main())
