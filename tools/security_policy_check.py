#!/usr/bin/env python3
"""Static security policy gate for Embedded Flow Studio."""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

_TOOLS_DIR = str(Path(__file__).resolve().parent)
if _TOOLS_DIR not in sys.path:
    sys.path.insert(0, _TOOLS_DIR)

from security_ci_policy import (  # noqa: E402
    check_gitleaks_config,
    check_github_actions_ci,
    check_vulnerability_exceptions,
    load_yaml_or_err as _load_yaml_or_err,
)

JS_TOKEN_RE = re.compile(
    r'"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'|`(?:\\.|[^`\\])*`|//[^\n]*|/\*[\s\S]*?\*/'
)
FRONTEND_SINKS = (
    ("dangerouslySetInnerHTML", re.compile(r"\bdangerouslySetInnerHTML\b")),
    ("eval()", re.compile(r"\beval\s*\(")),
    ("new Function()", re.compile(r"\bnew\s+Function\s*\(")),
    (".innerHTML =", re.compile(r"\.innerHTML\s*=")),
    (".outerHTML =", re.compile(r"\.outerHTML\s*=")),
    ("document.write()", re.compile(r"\bdocument\.write(?:ln)?\s*\(")),
)
RUST_SECURITY_PATTERNS = (
    ("danger_accept_invalid_certs(true)", re.compile(r"danger_accept_invalid_certs\s*\(\s*true\s*\)")),
    ("danger_accept_invalid_hostnames(true)", re.compile(r"danger_accept_invalid_hostnames\s*\(\s*true\s*\)")),
    ("shell Command::new", re.compile(r'Command::new\s*\(\s*"(?:sh|bash|cmd|cmd\.exe|powershell|pwsh)"\s*\)')),
    ("wildcard 0.0.0.0 bind", re.compile(r'"0\.0\.0\.0(?::\d+)?"')),
)
REQUIRED_CSP = (
    ("script-src", "'self'"),
    ("object-src", "'none'"),
    ("base-uri", "'none'"),
    ("frame-ancestors", "'none'"),
    ("form-action", "'none'"),
)


def _viol(check: str, file_path: str, message: str, line: int | None = None) -> dict[str, Any]:
    return {"check": check, "file": file_path, "message": message, **({"line": line} if line is not None else {})}


def strip_js_comments(source: str) -> str:
    return JS_TOKEN_RE.sub(
        lambda m: "\n" * m.group(0).count("\n") if m.group(0).startswith(("//", "/*")) else m.group(0),
        source,
    )


def strip_rust_test_blocks(source: str) -> str:
    out: list[str] = []
    in_test, depth, saw_brace = False, 0, False
    for raw in source.splitlines():
        if not in_test and re.match(r"#\[\s*cfg\s*\(\s*test\s*\)\s*\]", raw.strip()):
            in_test, depth, saw_brace = True, 0, False
            out.append("")
            continue
        code = raw.split("//", 1)[0]
        if in_test:
            saw_brace = saw_brace or ("{" in code)
            depth += code.count("{") - code.count("}")
            out.append("")
            if (saw_brace and depth <= 0) or (not saw_brace and ";" in code):
                in_test = False
            continue
        out.append(code)
    return "\n".join(out)


def check_tauri_config(repo_root: Path) -> list[dict[str, Any]]:
    rel = "src-tauri/tauri.conf.json"
    path = repo_root / rel
    if not path.is_file():
        return [_viol("tauri_csp", rel, "Missing src-tauri/tauri.conf.json")]
    try:
        cfg = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return [_viol("tauri_csp", rel, f"Invalid JSON: {exc}")]

    viols: list[dict[str, Any]] = []
    csp = cfg.get("app", {}).get("security", {}).get("csp")
    if not isinstance(csp, str) or not csp.strip():
        viols.append(_viol("tauri_csp", rel, "Missing or empty app.security.csp"))
    else:
        dirs = {t[0].lower(): t[1:] for p in csp.split(";") if (t := p.strip().split())}
        if "'unsafe-eval'" in csp.lower():
            viols.append(_viol("tauri_csp", rel, "CSP must not contain 'unsafe-eval'"))
        for name, req in REQUIRED_CSP:
            if req not in dirs.get(name, []):
                viols.append(_viol("tauri_csp", rel, f"CSP must include {name} {req}"))
        script_toks = [t.lower() for t in dirs.get("script-src", [])]
        if "'unsafe-inline'" in script_toks or any("*" in t for t in script_toks):
            viols.append(_viol("tauri_csp", rel, "CSP script-src must not allow 'unsafe-inline' or wildcards"))
        if any("*" in t for t in dirs.get("default-src", [])):
            viols.append(_viol("tauri_csp", rel, "CSP default-src must not allow wildcard hosts"))
        for tok in dirs.get("connect-src", []):
            if "*" in tok or tok.lower() in {"http:", "https:"}:
                viols.append(_viol("tauri_csp", rel, f"CSP connect-src must not allow wildcard token: {tok!r}"))
        for tok in dirs.get("img-src", []):
            if "*" in tok or tok.lower() in {"http:", "https:"}:
                viols.append(_viol("tauri_csp", rel, f"CSP img-src must not allow broad scheme/wildcard token: {tok!r}"))

    ts_url = cfg.get("bundle", {}).get("windows", {}).get("timestampUrl")
    if not isinstance(ts_url, str) or not ts_url.startswith("https://"):
        viols.append(_viol("tauri_bundle", rel, f"bundle.windows.timestampUrl must use https://, got {ts_url!r}"))

    updater = cfg.get("plugins", {}).get("updater", {})
    pubkey = updater.get("pubkey") if isinstance(updater, dict) else None
    endpoints = updater.get("endpoints") if isinstance(updater, dict) else None
    if not isinstance(pubkey, str) or not pubkey.strip():
        viols.append(_viol("tauri_updater", rel, "plugins.updater.pubkey must be non-empty"))
    if not isinstance(endpoints, list) or not endpoints:
        viols.append(_viol("tauri_updater", rel, "plugins.updater.endpoints must be a non-empty list"))
    else:
        viols.extend(
            _viol("tauri_updater", rel, f"Updater endpoint must use https://: {ep!r}")
            for ep in endpoints
            if not (isinstance(ep, str) and ep.startswith("https://"))
        )
    return viols


def check_frontend_sinks(repo_root: Path) -> list[dict[str, Any]]:
    src_dir = repo_root / "src"
    if not src_dir.is_dir():
        return [_viol("frontend_sinks", "src", "Missing src/ directory")]
    viols: list[dict[str, Any]] = []
    for path in sorted(src_dir.rglob("*")):
        if not path.is_file() or path.suffix not in {".ts", ".tsx", ".js", ".jsx"}:
            continue
        if "__tests__" in path.parts or ".test." in path.name or ".spec." in path.name:
            continue
        rel = path.relative_to(repo_root).as_posix()
        cleaned = strip_js_comments(path.read_text(encoding="utf-8", errors="replace"))
        viols.extend(
            _viol("frontend_sinks", rel, f"Disallowed sink: {sink}", cleaned[: m.start()].count("\n") + 1)
            for sink, pat in FRONTEND_SINKS
            for m in pat.finditer(cleaned)
        )
    return viols


def check_rust_security(repo_root: Path) -> list[dict[str, Any]]:
    rust_dir = repo_root / "src-tauri" / "src"
    if not rust_dir.is_dir():
        return [_viol("rust_security", "src-tauri/src", "Missing src-tauri/src/ directory")]
    viols: list[dict[str, Any]] = []
    for path in sorted(rust_dir.rglob("*.rs")):
        if path.name.endswith("_tests.rs"):
            continue
        rel = path.relative_to(repo_root).as_posix()
        cleaned = strip_rust_test_blocks(path.read_text(encoding="utf-8", errors="replace"))
        viols.extend(
            _viol("rust_security", rel, f"Disallowed Rust pattern: {label}", cleaned[: m.start()].count("\n") + 1)
            for label, pat in RUST_SECURITY_PATTERNS
            for m in pat.finditer(cleaned)
        )
    return viols


def _extract_regexes(node: Any) -> list[Any]:
    if isinstance(node, dict):
        items = [node["pattern-regex"]] if "pattern-regex" in node else []
        return items + [x for v in node.values() for x in _extract_regexes(v)]
    return [x for item in node for x in _extract_regexes(item)] if isinstance(node, list) else []


def check_semgrep_rules(repo_root: Path) -> list[dict[str, Any]]:
    rel = ".semgrep/embedded.yml"
    data, err = _load_yaml_or_err(repo_root / rel, "semgrep", rel)
    if err:
        return err
    if not isinstance(data, dict) or not isinstance(data.get("rules"), list) or not data["rules"]:
        return [_viol("semgrep", rel, "Semgrep file must contain a non-empty 'rules' list")]

    viols, seen = [], set()
    for idx, rule in enumerate(data["rules"]):
        if not isinstance(rule, dict):
            viols.append(_viol("semgrep", rel, f"Rule #{idx} must be a mapping"))
            continue
        rid = rule.get("id")
        if not isinstance(rid, str) or not rid.strip():
            viols.append(_viol("semgrep", rel, f"Rule #{idx} missing non-empty 'id'"))
        elif rid in seen:
            viols.append(_viol("semgrep", rel, f"Duplicate rule id: {rid}"))
        else:
            seen.add(rid)
        if not isinstance(rule.get("message"), str) or not rule["message"].strip():
            viols.append(_viol("semgrep", rel, f"Rule {rid!r} missing 'message'"))
        if rule.get("severity") not in {"ERROR", "WARNING", "INFO"}:
            viols.append(_viol("semgrep", rel, f"Rule {rid!r} invalid severity: {rule.get('severity')!r}"))
        langs = rule.get("languages")
        if not isinstance(langs, list) or not langs or not all(isinstance(x, str) and x.strip() for x in langs):
            viols.append(_viol("semgrep", rel, f"Rule {rid!r} missing 'languages' list"))
        if not any(k in rule for k in ("pattern", "pattern-regex", "patterns", "pattern-either")):
            viols.append(_viol("semgrep", rel, f"Rule {rid!r} missing pattern definition"))
        for rx in _extract_regexes(rule):
            if not isinstance(rx, str):
                viols.append(_viol("semgrep", rel, f"Rule {rid!r} pattern-regex must be a string"))
            else:
                try:
                    re.compile(rx)
                except re.error as exc:
                    viols.append(_viol("semgrep", rel, f"Rule {rid!r} invalid regex {rx!r}: {exc}"))
    return viols


def run_all_checks(repo_root: Path) -> dict[str, Any]:
    checks = {
        "tauri_config": check_tauri_config(repo_root),
        "frontend_sinks": check_frontend_sinks(repo_root),
        "rust_security": check_rust_security(repo_root),
        "gitleaks_config": check_gitleaks_config(repo_root),
        "semgrep_rules": check_semgrep_rules(repo_root),
        "github_actions": check_github_actions_ci(repo_root),
        "vuln_exceptions": check_vulnerability_exceptions(repo_root),
    }
    all_viols = [v for items in checks.values() for v in items]
    return {
        "passed": not all_viols,
        "violation_count": len(all_viols),
        "checks": {k: {"passed": not v, "violations": v} for k, v in checks.items()},
        "violations": all_viols,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run static security policy checks for Embedded Flow Studio.")
    parser.add_argument("--repo-root", type=Path, default=Path(__file__).resolve().parent.parent)
    parser.add_argument("--json-out", type=Path, default=None)
    args = parser.parse_args(argv)
    report = run_all_checks(args.repo_root.resolve())
    if args.json_out is not None:
        args.json_out.parent.mkdir(parents=True, exist_ok=True)
        args.json_out.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    if report["passed"]:
        print(f"Security policy check PASSED ({len(report['checks'])} checks, 0 violations).")
        return 0
    print(f"Security policy check FAILED ({report['violation_count']} violation(s)):")
    for item in report["violations"]:
        loc = f"{item['file']}:{item['line']}" if "line" in item else item["file"]
        print(f"  - [{item['check']}] {loc}: {item['message']}")
    return 1


if __name__ == "__main__":
    sys.exit(main())
