#!/usr/bin/env python3
"""Automated desktop capabilities, installer compliance, public docs hygiene, and governance audit gate."""
from __future__ import annotations

import argparse
import base64
import binascii
import json
import re
import struct
import sys
from pathlib import Path
from typing import Any

import yaml

FORBIDDEN_CAPABILITIES = {"shell:allow-execute", "shell:default", "fs:allow-write-all", "fs:write-all"}
REQUIRED_BMP_ASSETS = (
    ("nsis", "headerImage", "header.bmp"),
    ("nsis", "sidebarImage", "sidebar.bmp"),
    ("wix", "bannerPath", "wix-banner.bmp"),
    ("wix", "dialogImagePath", "wix-dialog.bmp"),
)
REQUIRED_LEGAL_FILES = ("LICENSE", "NOTICE", "THIRD_PARTY_NOTICES.md")
FORBIDDEN_PUBLIC_DOC_PATTERNS = tuple(
    (tok, re.compile(pat, re.IGNORECASE if ci else 0))
    for tok, pat, ci in (
        ("ssh://git@", r"ssh://git@", True),
        (
            "raw public IPv4 URL",
            r"https?://(?!(?:127\.0\.0\.1|192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.))\d{1,3}(?:\.\d{1,3}){3}",
            False,
        ),
        ("Confidential - Internal", r"Confidential\s*-\s*Internal", True),
        ("Commercial End-User", r"Commercial\s+End-User", True),
        ("TM-0", r"\bTM-(?:0\d*|\d{2,})\b", False),
        ("SEC-0", r"\bSEC-(?:0\d*|\d{2,})\b", False),
    )
)
GOVERNANCE_FILES = (
    "LICENSE",
    "NOTICE",
    "SECURITY.md",
    "docs/security/THREAT_MODEL.md",
    "docs/security/VULNERABILITY_EXCEPTIONS.md",
    ".gitleaks.toml",
    ".semgrep/embedded.yml",
    ".zap/rules.tsv",
    "src-tauri/fuzz/Cargo.toml",
)
PUBKEY_PLACEHOLDER = "REPLACE_WITH_ROTATED_MINISIGN_PUBKEY_BASE64"


def _viol(check: str, file_path: str, message: str, line: int | None = None) -> dict[str, Any]:
    return {"check": check, "file": file_path, "message": message, **({"line": line} if line is not None else {})}


def _iter_strings(node: Any) -> list[str]:
    if isinstance(node, str):
        return [node]
    seq = node if isinstance(node, list) else (node.values() if isinstance(node, dict) else ())
    return [s for item in seq for s in _iter_strings(item)]


def check_tauri_capabilities(repo_root: Path) -> list[dict[str, Any]]:
    cap_dir = repo_root / "src-tauri" / "capabilities"
    files = sorted(cap_dir.glob("*.json")) if cap_dir.is_dir() else []
    if not files:
        return [_viol("tauri_capabilities", "src-tauri/capabilities", "No capability JSON files found")]

    viols: list[dict[str, Any]] = []
    for path in files:
        rel = path.relative_to(repo_root).as_posix()
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            viols.append(_viol("tauri_capabilities", rel, f"Invalid JSON: {exc}"))
            continue
        if not isinstance(data, dict):
            viols.append(_viol("tauri_capabilities", rel, "Capability manifest must be a JSON object"))
            continue
        windows = data.get("windows")
        if not isinstance(windows, list) or not windows or not all(isinstance(w, str) and w.strip() for w in windows):
            viols.append(_viol("tauri_capabilities", rel, "Capability 'windows' must be a non-empty list of names"))
        perms = data.get("permissions")
        if not isinstance(perms, list):
            viols.append(_viol("tauri_capabilities", rel, "Capability 'permissions' must be a list"))
            continue
        for entry in perms:
            ident = entry if isinstance(entry, str) else (entry.get("identifier", "") if isinstance(entry, dict) else "")
            if ident in FORBIDDEN_CAPABILITIES or ident.startswith("shell:"):
                viols.append(_viol("tauri_capabilities", rel, f"Forbidden high-risk permission: {ident}"))
            scope_vals = _iter_strings(entry.get("allow")) + _iter_strings(entry.get("scope")) if isinstance(entry, dict) else []
            if (ident == "http:default" or ident.startswith("http:")) and any("*" in v for v in scope_vals):
                viols.append(_viol("tauri_capabilities", rel, f"Wildcard HTTP scope disallowed for {ident}"))
            for val in scope_vals:
                norm = val.strip()
                if "**" in norm or norm in {"/", "/*", "\\", "\\*", "C:\\", "C:/"}:
                    viols.append(_viol("tauri_capabilities", rel, f"Overly broad filesystem scope {norm!r} in {ident or 'permission'}"))
            if isinstance(entry, str) and "**" in entry:
                viols.append(_viol("tauri_capabilities", rel, f"Overly broad wildcard permission: {entry!r}"))
    return viols


def _check_bmp_24bit(repo_root: Path, bmp_path: Path) -> list[dict[str, Any]]:
    rel = bmp_path.relative_to(repo_root).as_posix()
    if not bmp_path.is_file():
        return [_viol("installer_branding", rel, f"Missing BMP branding asset: {rel}")]
    raw = bmp_path.read_bytes()
    if len(raw) < 54 or raw[:2] != b"BM":
        return [_viol("installer_branding", rel, "Invalid BMP header signature (expected 'BM')")]
    width, height, _planes, bpp, compression = struct.unpack_from("<iiHHI", raw, 18)
    if width <= 0 or height == 0 or bpp != 24 or compression != 0:
        return [_viol("installer_branding", rel, f"BMP must be 24-bit uncompressed RGB (got {width}x{height}, {bpp}-bit, comp={compression})")]
    return []


def check_bundle_and_installer(repo_root: Path) -> list[dict[str, Any]]:
    rel = "src-tauri/tauri.conf.json"
    win_rel = "src-tauri/tauri.windows.conf.json"
    tauri_dir = repo_root / "src-tauri"
    cfg_path, win_cfg_path = tauri_dir / "tauri.conf.json", tauri_dir / "tauri.windows.conf.json"
    if not cfg_path.is_file():
        return [_viol("bundle_compliance", rel, "Missing src-tauri/tauri.conf.json")]
    try:
        cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return [_viol("bundle_compliance", rel, f"Invalid JSON: {exc}")]

    viols: list[dict[str, Any]] = []
    bundle = cfg.get("bundle") if isinstance(cfg.get("bundle"), dict) else {}
    if bundle.get("license") != "Apache-2.0":
        viols.append(_viol("bundle_compliance", rel, f"bundle.license must be 'Apache-2.0', got {bundle.get('license')!r}"))
    lic = bundle.get("licenseFile")
    if not isinstance(lic, str) or not (tauri_dir / lic).is_file():
        viols.append(_viol("bundle_compliance", rel, f"bundle.licenseFile missing on disk: {lic!r}"))

    if not win_cfg_path.is_file():
        viols.append(_viol("bundle_compliance", win_rel, "Missing src-tauri/tauri.windows.conf.json"))
    else:
        try:
            win_ov = json.loads(win_cfg_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            viols.append(_viol("bundle_compliance", win_rel, f"Invalid JSON: {exc}"))
            win_ov = {}
        win_lic = win_ov.get("bundle", {}).get("licenseFile") if isinstance(win_ov, dict) else None
        if not isinstance(win_lic, str) or Path(win_lic).name != "LICENSE.rtf":
            viols.append(_viol("bundle_compliance", win_rel, "Windows override bundle.licenseFile must point to LICENSE.rtf"))
        elif not (rtf_path := tauri_dir / win_lic).is_file():
            viols.append(_viol("bundle_compliance", win_rel, f"Missing LICENSE.rtf on disk: {win_lic}"))
        else:
            raw_rtf, rtf_rel = rtf_path.read_bytes(), rtf_path.relative_to(repo_root).as_posix()
            if not raw_rtf.startswith(b"{\\rtf"):
                viols.append(_viol("bundle_compliance", rtf_rel, "LICENSE.rtf must begin with {\\rtf"))
            if any(b >= 128 for b in raw_rtf):
                viols.append(_viol("bundle_compliance", rtf_rel, "LICENSE.rtf must be pure ASCII"))

    resources = bundle.get("resources")
    res_pairs = list(resources.items()) if isinstance(resources, dict) else [(r, r) for r in (resources or []) if isinstance(r, str)]
    deb_files = bundle.get("linux", {}).get("deb", {}).get("files", {})
    rpm_files = bundle.get("linux", {}).get("rpm", {}).get("files", {})
    deb_srcs = [str(v) for v in deb_files.values()] if isinstance(deb_files, dict) else []
    rpm_srcs = [str(v) for v in rpm_files.values()] if isinstance(rpm_files, dict) else []

    for req_name in REQUIRED_LEGAL_FILES:
        res_hit = [s for s, d in res_pairs if Path(str(s)).name == req_name or Path(str(d)).name == req_name]
        if not res_hit:
            viols.append(_viol("bundle_compliance", rel, f"bundle.resources must map {req_name}"))
        elif not (tauri_dir / res_hit[0]).is_file():
            viols.append(_viol("bundle_compliance", rel, f"Mapped bundle resource missing on disk: {res_hit[0]}"))
        for fmt_name, srcs in (("deb", deb_srcs), ("rpm", rpm_srcs)):
            hit = [s for s in srcs if Path(s).name == req_name]
            if not hit:
                viols.append(_viol("bundle_compliance", rel, f"bundle.linux.{fmt_name}.files must map {req_name}"))
            elif not (tauri_dir / hit[0]).is_file():
                viols.append(_viol("bundle_compliance", rel, f"Mapped {fmt_name.upper()} file missing on disk: {hit[0]}"))

    win_cfg = bundle.get("windows") if isinstance(bundle.get("windows"), dict) else {}
    ts_url = win_cfg.get("timestampUrl")
    if not isinstance(ts_url, str) or not ts_url.startswith("https://"):
        viols.append(_viol("bundle_compliance", rel, f"bundle.windows.timestampUrl must use https://, got {ts_url!r}"))
    for section, key, filename in REQUIRED_BMP_ASSETS:
        sec_cfg = win_cfg.get(section) if isinstance(win_cfg.get(section), dict) else {}
        ref = sec_cfg.get(key)
        if not isinstance(ref, str) or Path(ref).name != filename:
            viols.append(_viol("installer_branding", rel, f"bundle.windows.{section}.{key} must reference {filename}"))
        else:
            viols.extend(_check_bmp_24bit(repo_root, tauri_dir / ref))

    updater = cfg.get("plugins", {}).get("updater", {}) if isinstance(cfg.get("plugins"), dict) else {}
    pubkey = updater.get("pubkey") if isinstance(updater, dict) else None
    if not isinstance(pubkey, str) or not pubkey.strip():
        viols.append(_viol("updater_integrity", rel, "plugins.updater.pubkey must be a non-empty base64 string"))
    elif pubkey.strip() != PUBKEY_PLACEHOLDER:
        try:
            decoded = base64.b64decode(pubkey.strip(), validate=True).decode("utf-8")
            if not decoded.startswith("untrusted comment:") or len([ln for ln in decoded.splitlines() if ln.strip()]) < 2:
                viols.append(_viol("updater_integrity", rel, "Updater pubkey must decode to a valid Minisign public key"))
        except (binascii.Error, UnicodeDecodeError):
            viols.append(_viol("updater_integrity", rel, "Updater pubkey is not valid base64 UTF-8"))
    endpoints = updater.get("endpoints") if isinstance(updater, dict) else None
    if not isinstance(endpoints, list) or not endpoints:
        viols.append(_viol("updater_integrity", rel, "plugins.updater.endpoints must be a non-empty list"))
    else:
        viols.extend(
            _viol("updater_integrity", rel, f"Updater endpoint must use https://: {ep!r}")
            for ep in endpoints if not (isinstance(ep, str) and ep.startswith("https://"))
        )
    return viols


def _parse_mkdocs_excludes(mkdocs_path: Path) -> set[str]:
    text = mkdocs_path.read_text(encoding="utf-8", errors="replace")
    m = re.search(r"^exclude_docs\s*:\s*\|?\s*\n((?:[ \t]+.+\n?)*)", text, re.MULTILINE)
    if not m:
        return set()
    return {ln.strip() for ln in m.group(1).splitlines() if ln.strip() and not ln.strip().startswith("#")}


def check_public_docs_hygiene(repo_root: Path) -> list[dict[str, Any]]:
    viols: list[dict[str, Any]] = []
    mkdocs_path = repo_root / "mkdocs.yml"
    excludes: set[str] = set()
    if not mkdocs_path.is_file():
        viols.append(_viol("public_docs_hygiene", "mkdocs.yml", "Missing mkdocs.yml"))
    else:
        excludes = _parse_mkdocs_excludes(mkdocs_path)
        if not any(e.startswith("security") for e in excludes):
            viols.append(_viol("public_docs_hygiene", "mkdocs.yml", "exclude_docs must exclude security/ from published docs"))

    scan_files: list[Path] = []
    docs_dir = repo_root / "docs"
    if docs_dir.is_dir():
        for path in sorted(docs_dir.rglob("*.md")):
            rel_doc = path.relative_to(docs_dir).as_posix()
            if rel_doc.startswith("security/") or rel_doc in excludes or path.name in excludes:
                continue
            scan_files.append(path)
    if not scan_files:
        viols.append(_viol("public_docs_hygiene", "docs", "No public documentation markdown files found"))

    for path in scan_files:
        rel = path.relative_to(repo_root).as_posix()
        for idx, line in enumerate(path.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
            viols.extend(
                _viol("public_docs_hygiene", rel, f"Forbidden internal/legacy token {label!r} in public docs", idx)
                for label, pat in FORBIDDEN_PUBLIC_DOC_PATTERNS if pat.search(line)
            )
    return viols


check_closed_source_docs = check_public_docs_hygiene


def check_security_governance(repo_root: Path) -> list[dict[str, Any]]:
    viols: list[dict[str, Any]] = []
    for rel in GOVERNANCE_FILES:
        path = repo_root / rel
        if not path.is_file() or not path.read_text(encoding="utf-8", errors="replace").strip():
            viols.append(_viol("security_governance", rel, f"Missing or empty governance artifact: {rel}"))

    tm_path = repo_root / "docs/security/THREAT_MODEL.md"
    if tm_path.is_file():
        tm_text = tm_path.read_text(encoding="utf-8", errors="replace")
        if "STRIDE" not in tm_text or not re.search(r"\bTM-\d{2}\b", tm_text):
            viols.append(_viol("security_governance", "docs/security/THREAT_MODEL.md", "Threat model must document STRIDE and TM-XX entries"))

    sec_path = repo_root / "SECURITY.md"
    if sec_path.is_file():
        sec_text = sec_path.read_text(encoding="utf-8", errors="replace")
        viols.extend(
            _viol("security_governance", "SECURITY.md", f"SECURITY.md missing required SLA: {sla}")
            for sla in ("24h", "7d", "30d", "90d") if not re.search(rf"\b{sla}\b", sec_text)
        )

    ci_rel = ".github/workflows/ci.yml"
    ci_path = repo_root / ci_rel
    if not ci_path.is_file():
        return viols + [_viol("security_governance", ci_rel, f"Missing {ci_rel}")]
    try:
        ci_doc = yaml.safe_load(ci_path.read_text(encoding="utf-8"))
    except (OSError, yaml.YAMLError) as exc:
        return viols + [_viol("security_governance", ci_rel, f"Invalid YAML: {exc}")]

    jobs = ci_doc.get("jobs") if isinstance(ci_doc, dict) else None
    job = jobs.get("security-desktop-audit") if isinstance(jobs, dict) else None
    if not isinstance(job, dict):
        return viols + [_viol("security_governance", ci_rel, "Missing CI job security-desktop-audit")]
    if job.get("continue-on-error") is True:
        viols.append(_viol("security_governance", ci_rel, "security-desktop-audit must not set continue-on-error: true"))
    runs_on = job.get("runs-on")
    if not runs_on or not str(runs_on).strip():
        viols.append(_viol("security_governance", ci_rel, "security-desktop-audit must specify runs-on"))
    steps_text = "\n".join(str(s.get("run", "")) for s in (job.get("steps") or []) if isinstance(s, dict))
    if "tools/desktop_security_audit.py" not in steps_text:
        viols.append(_viol("security_governance", ci_rel, "security-desktop-audit must run tools/desktop_security_audit.py"))
    return viols


def run_all_checks(repo_root: Path) -> dict[str, Any]:
    checks = {
        "tauri_capabilities": check_tauri_capabilities(repo_root),
        "bundle_and_installer": check_bundle_and_installer(repo_root),
        "public_docs_hygiene": check_public_docs_hygiene(repo_root),
        "security_governance": check_security_governance(repo_root),
    }
    all_viols = [v for items in checks.values() for v in items]
    return {
        "passed": not all_viols,
        "violation_count": len(all_viols),
        "checks": {k: {"passed": not v, "violations": v} for k, v in checks.items()},
        "violations": all_viols,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run desktop, installer, and governance security audit.")
    parser.add_argument("--repo-root", type=Path, default=Path(__file__).resolve().parent.parent)
    parser.add_argument("--json-out", type=Path, default=None)
    args = parser.parse_args(argv)
    report = run_all_checks(args.repo_root.resolve())
    if args.json_out is not None:
        args.json_out.parent.mkdir(parents=True, exist_ok=True)
        args.json_out.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    if report["passed"]:
        print(f"Desktop security audit PASSED ({len(report['checks'])} checks, 0 violations).")
        return 0
    print(f"Desktop security audit FAILED ({report['violation_count']} violation(s)):")
    for v in report["violations"]:
        print(f"  - [{v['check']}] {v['file']}{':' + str(v['line']) if 'line' in v else ''}: {v['message']}")
    return 1


if __name__ == "__main__":
    sys.exit(main())
