#!/usr/bin/env python3
"""Generates the flagship Downloads portal (`docs/downloads.md`) and release assets."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parent.parent
_TOOLS_DIR = str(Path(__file__).resolve().parent)
if _TOOLS_DIR not in sys.path:
    sys.path.insert(0, _TOOLS_DIR)

from ota_manifest import OtaManifestError, build_ota_manifest, write_ota_manifest  # noqa: E402

BUNDLE_SPECS = [
    {
        "key": "msi",
        "glob": "msi/*.msi",
        "filename": "Embedded-Flow-Studio-{version}-windows-x64.msi",
        "platform": "Windows",
        "format": "MSI Installer (Enterprise)",
        "arch": "x86_64",
        "icon": ":material-microsoft-windows:",
        "button": "Download MSI",
        "notes": "Managed deployment package for Group Policy, SCCM, and Intune with Apache 2.0 license notice.",
    },
    {
        "key": "deb",
        "glob": "deb/*.deb",
        "filename": "Embedded-Flow-Studio-{version}-linux-amd64.deb",
        "platform": "Linux (Debian / Ubuntu)",
        "format": "DEB Package",
        "arch": "amd64",
        "icon": ":material-ubuntu:",
        "button": "Download .deb",
        "notes": "Native Debian and Ubuntu package including desktop integration and bundled license notices.",
    },
    {
        "key": "rpm",
        "glob": "rpm/*.rpm",
        "filename": "Embedded-Flow-Studio-{version}-linux-x86_64.rpm",
        "platform": "Linux (Fedora / RHEL)",
        "format": "RPM Package",
        "arch": "x86_64",
        "icon": ":material-redhat:",
        "button": "Download .rpm",
        "notes": "Native RPM package for Fedora, Red Hat Enterprise Linux, and Rocky Linux workstations.",
    },
]

SOURCE_PATH_PAREN_RE = re.compile(
    r"\s*\([^)]*(?:\.(?:ts|tsx|rs|py|md|yml|yaml|json)|src/|tools/)[^)]*\)"
)


def read_version(version_path: Path) -> str:
    return version_path.read_text(encoding="utf-8").strip()


def resolve_commit_sha(project_root: Path) -> str:
    env_sha = (os.environ.get("GITHUB_SHA", "") or os.environ.get("CI_COMMIT_SHORT_SHA", "")).strip()
    if env_sha:
        return env_sha[:8]
    try:
        res = subprocess.run(
            ["git", "-C", str(project_root), "rev-parse", "--short", "HEAD"],
            check=True,
            capture_output=True,
            text=True,
        )
        return res.stdout.strip() or "unknown"
    except (OSError, subprocess.CalledProcessError):
        return "unknown"


def compute_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        while chunk := handle.read(1024 * 1024):
            digest.update(chunk)
    return digest.hexdigest()


def _extract_heading_section(text: str, heading_prefix: str) -> str:
    lines = text.splitlines()
    captured: list[str] = []
    in_latest = False
    for line in lines:
        if line.startswith(heading_prefix):
            if in_latest:
                break
            in_latest = True
            continue
        if in_latest:
            if line.strip() == "---" and not captured:
                continue
            if line.startswith("### "):
                captured.append(f"#### {line[4:]}")
            else:
                captured.append(line)
    while captured and (not captured[-1].strip() or captured[-1].strip() == "---"):
        captured.pop()
    return "\n".join(captured).strip()


def extract_release_highlights(release_notes_path: Path, changelog_path: Path) -> str:
    if release_notes_path.is_file():
        body = _extract_heading_section(release_notes_path.read_text(encoding="utf-8"), "## Version ")
        if body:
            return body
    if changelog_path.is_file():
        body = _extract_heading_section(changelog_path.read_text(encoding="utf-8"), "## [")
        if body:
            return SOURCE_PATH_PAREN_RE.sub("", body)
    return "_See [Release Notes](release-notes.md) for recent changes._"


def discover_bundles(bundle_dir: Path) -> tuple[dict[str, Path], list[str]]:
    found: dict[str, Path] = {}
    missing: list[str] = []
    if not bundle_dir.is_dir():
        return found, [spec["key"] for spec in BUNDLE_SPECS]
    for spec in BUNDLE_SPECS:
        matches = sorted(bundle_dir.glob(spec["glob"]))
        if not matches and "fallback_glob" in spec:
            matches = sorted(bundle_dir.glob(spec["fallback_glob"]))
        if matches:
            found[spec["key"]] = matches[-1]
        else:
            missing.append(spec["key"])
    return found, missing


def stage_bundles(
    found: dict[str, Path],
    out_dir: Path,
    version: str,
    release_date: str,
    commit_sha: str,
    license_html: Path,
) -> list[dict[str, Any]]:
    if out_dir.exists():
        shutil.rmtree(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    staged: list[dict[str, Any]] = []
    checksum_lines: list[str] = []

    for spec in BUNDLE_SPECS:
        src_path = found[spec["key"]]
        filename = spec["filename"].format(version=version)
        dest_path = out_dir / filename
        shutil.copy2(src_path, dest_path)
        size_bytes = dest_path.stat().st_size
        size_mib = round(size_bytes / (1024 * 1024), 2)
        sha256 = compute_sha256(dest_path)
        checksum_lines.append(f"{sha256}  {filename}")
        staged.append(
            {
                "key": spec["key"],
                "platform": spec["platform"],
                "format": spec["format"],
                "arch": spec["arch"],
                "icon": spec["icon"],
                "button": spec["button"],
                "notes": spec["notes"],
                "filename": filename,
                "path": f"releases/{filename}",
                "sizeBytes": size_bytes,
                "sizeMiB": size_mib,
                "sha256": sha256,
            }
        )

    if license_html.is_file():
        shutil.copy2(license_html, out_dir / "THIRD_PARTY_LICENSES.html")

    (out_dir / "SHA256SUMS.txt").write_text("\n".join(checksum_lines) + "\n", encoding="utf-8")
    manifest = {
        "product": "Embedded Flow Studio",
        "publisher": "Hawfinch Technologies Private Limited",
        "version": version,
        "releaseDate": release_date,
        "commitSha": commit_sha,
        "downloads": [
            {k: item[k] for k in ("platform", "format", "arch", "filename", "path", "sizeBytes", "sizeMiB", "sha256")}
            for item in staged
        ],
    }
    (out_dir / "latest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return staged


def render_install_tabs(version: str) -> str:
    return "\n".join([
        "## Installation & Verification",
        "",
        '=== "Windows (PowerShell)"',
        "",
        "    ```powershell",
        f"    Get-FileHash .\\Embedded-Flow-Studio-{version}-windows-x64.msi -Algorithm SHA256",
        f"    msiexec /i .\\Embedded-Flow-Studio-{version}-windows-x64.msi",
        "    ```",
        "",
        '=== "Linux (Debian / Ubuntu)"',
        "",
        "    ```bash",
        "    sha256sum -c SHA256SUMS.txt --ignore-missing",
        f"    sudo apt install ./Embedded-Flow-Studio-{version}-linux-amd64.deb",
        "    ```",
        "",
        '=== "Linux (Fedora / RHEL)"',
        "",
        "    ```bash",
        "    sha256sum -c SHA256SUMS.txt --ignore-missing",
        f"    sudo dnf install ./Embedded-Flow-Studio-{version}-linux-x86_64.rpm",
        "    ```",
    ])


def render_ci_markdown(version: str, release_date: str, staged: list[dict[str, Any]], highlights: str) -> str:
    cards: list[str] = ['<div class="grid cards" markdown>', ""]
    table_rows: list[str] = []
    for item in staged:
        cards.extend([
            f"-   {item['icon']} **{item['platform']} — {item['format']}**",
            "",
            "    ---",
            "",
            f"    **Version:** `v{version}` · **Architecture:** `{item['arch']}` · **Size:** `{item['sizeMiB']:.2f} MiB`",
            "",
            f"    {item['notes']}",
            "",
            f"    [{item['button']}]({item['path']}){{ .md-button .md-button--primary }}",
            "",
        ])
        table_rows.append(
            f"| {item['platform']} | {item['format']} | `{item['arch']}` | {item['sizeMiB']:.2f} MiB | [`{item['filename']}`]({item['path']}) | `{item['sha256'][:16]}...` |"
        )
    cards.append("</div>")

    sections = [
        "# Download Embedded Flow Studio",
        "",
        f"**Version `v{version}`** · **Released:** `{release_date}` · **Hawfinch Technologies Private Limited**",
        "",
        "Install **Embedded Flow Studio** on Windows or Linux to design visual microcontroller workflows, simulate hardware logic locally, and flash production firmware.",
        "",
        "## Desktop Installers",
        "",
        *cards,
        "",
        "## Documentation & Verification",
        "",
        "- [Printable User Manual (PDF)](assets/Embedded-Flow-Studio-User-Manual.pdf){ .md-button }",
        "- [Full Release Notes](release-notes.md){ .md-button }",
        "- [Third-Party License Notice](releases/THIRD_PARTY_LICENSES.html){ .md-button }",
        "- [SHA-256 Checksums (`SHA256SUMS.txt`)](releases/SHA256SUMS.txt){ .md-button }",
        "- [Release Manifest (`latest.json`)](releases/latest.json){ .md-button }",
        "",
        "## Checksums & Package Matrix",
        "",
        "| Platform | Package Format | Architecture | Size | Package File | SHA-256 Prefix |",
        "|---|---|---|---|---|---|",
        *table_rows,
        "",
        '!!! tip "Verify package checksums before rollout"',
        "    All Windows and Linux installers include the Apache License, Version 2.0 (`LICENSE`), `NOTICE`, `THIRD_PARTY_NOTICES.md`, and the offline third-party compliance ledger.",
        "",
        render_install_tabs(version),
        "",
        f"## What's New in `v{version}`",
        "",
        highlights,
        "",
    ]
    return "\n".join(sections)


def render_fallback_markdown(
    version: str,
    release_date: str,
    highlights: str,
    repo_slug: str = "hawfinchtechnologies/embedded-flow-studio",
    pages_url: str = "https://hawfinchtechnologies.github.io/embedded-flow-studio",
) -> str:
    rows = [
        f"| {s['platform']} | {s['format']} | `{s['arch']}` | `{s['filename'].format(version=version)}` |"
        for s in BUNDLE_SPECS
    ]
    clean_pages = pages_url.rstrip("/")
    sections = [
        "# Download Embedded Flow Studio",
        "",
        f"**Version `v{version}`** · **Updated:** `{release_date}` · **Hawfinch Technologies Private Limited** · **Apache-2.0**",
        "",
        "Desktop installers for Windows (`.msi`) and Linux (`.deb`, `.rpm`) are published directly on GitHub Releases alongside checksums and third-party license notices after each release build.",
        "",
        f"- [View Published Releases](https://github.com/{repo_slug}/releases){{ .md-button .md-button--primary }}",
        "- [Printable User Manual (PDF)](assets/Embedded-Flow-Studio-User-Manual.pdf){ .md-button }",
        "- [Full Release Notes](release-notes.md){ .md-button }",
        f"- [Third-Party License Notice]({clean_pages}/THIRD_PARTY_LICENSES.html){{ .md-button }}",
        "",
        "## Supported Release Packages",
        "",
        "| Platform | Package Format | Architecture | Package File |",
        "|---|---|---|---|",
        *rows,
        "",
        render_install_tabs(version),
        "",
        f"## What's New in `v{version}`",
        "",
        highlights,
        "",
    ]
    return "\n".join(sections)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Generate Downloads portal and release artifacts.")
    parser.add_argument("--bundle-dir", default=str(PROJECT_ROOT / "src-tauri" / "target" / "release" / "bundle"))
    parser.add_argument("--out-dir", default=str(PROJECT_ROOT / "docs" / "releases"))
    parser.add_argument("--out-md", default=str(PROJECT_ROOT / "docs" / "downloads.md"))
    parser.add_argument("--require-bundles", action="store_true")
    parser.add_argument("--version-file", default=str(PROJECT_ROOT / "VERSION"))
    parser.add_argument("--release-notes-file", default=str(PROJECT_ROOT / "docs" / "release-notes.md"))
    parser.add_argument("--changelog-file", default=str(PROJECT_ROOT / "CHANGELOG.md"))
    parser.add_argument("--license-html", default="")
    parser.add_argument("--ota-manifest-out", default="")
    parser.add_argument("--tauri-conf", default=str(PROJECT_ROOT / "src-tauri" / "tauri.conf.json"))
    parser.add_argument("--repo-slug", default="hawfinchtechnologies/embedded-flow-studio")
    parser.add_argument("--pages-url", default="")
    parser.add_argument("--flat-ota-urls", action="store_true")
    parser.add_argument("--base-url", default="")
    parser.add_argument("--require-signatures", action="store_true")
    parser.add_argument("--pub-date", default="")
    args = parser.parse_args(argv)

    version = read_version(Path(args.version_file))
    repo_slug = args.repo_slug.strip() or "hawfinchtechnologies/embedded-flow-studio"
    if args.pages_url.strip():
        pages_url = args.pages_url.strip().rstrip("/")
    elif "/" in repo_slug:
        owner, repo = repo_slug.split("/", 1)
        pages_url = f"https://{owner}.github.io/{repo}"
    else:
        pages_url = "https://hawfinchtechnologies.github.io/embedded-flow-studio"
    base_url = args.base_url.strip() or f"https://github.com/{repo_slug}/releases/download/v{version}"
    release_date = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    commit_sha = resolve_commit_sha(PROJECT_ROOT)
    highlights = extract_release_highlights(Path(args.release_notes_file), Path(args.changelog_file))
    bundle_dir = Path(args.bundle_dir)
    out_dir = Path(args.out_dir)
    out_md = Path(args.out_md)
    out_md.parent.mkdir(parents=True, exist_ok=True)

    if args.license_html:
        license_html = Path(args.license_html)
    else:
        dist_lic = PROJECT_ROOT / "dist" / "THIRD_PARTY_LICENSES.html"
        license_html = dist_lic if dist_lic.is_file() else PROJECT_ROOT / "public" / "THIRD_PARTY_LICENSES.html"

    found, missing = discover_bundles(bundle_dir)
    if missing:
        if args.require_bundles:
            print(f"ERROR: Missing required release bundles in {bundle_dir}: {', '.join(missing)}", file=sys.stderr)
            return 1
        md_text = render_fallback_markdown(version, release_date, highlights, repo_slug=repo_slug, pages_url=pages_url)
        out_md.write_text(md_text, encoding="utf-8")
        print(f"[INFO] No complete bundle set found in {bundle_dir}; wrote fallback {out_md} for v{version}")
        return 0

    staged = stage_bundles(found, out_dir, version, release_date, commit_sha, license_html)
    md_text = render_ci_markdown(version, release_date, staged, highlights)
    out_md.write_text(md_text, encoding="utf-8")

    if args.ota_manifest_out or args.require_signatures:
        try:
            ota_manifest = build_ota_manifest(
                version=version,
                notes=highlights,
                staged=staged,
                found_bundles=found,
                tauri_conf=Path(args.tauri_conf),
                base_url=base_url,
                pub_date=args.pub_date or None,
                flat_urls=args.flat_ota_urls,
            )
        except OtaManifestError as exc:
            if args.require_signatures:
                print(f"ERROR: OTA manifest signature validation failed: {exc}", file=sys.stderr)
                return 1
            print(f"[WARN] Skipping OTA manifest generation: {exc}", file=sys.stderr)
        else:
            if args.ota_manifest_out:
                ota_out = Path(args.ota_manifest_out)
                write_ota_manifest(ota_manifest, ota_out)
                print(f"[OK] Wrote Tauri v2 OTA manifest to {ota_out} ({len(ota_manifest['platforms'])} targets)")

    print(f"[OK] Staged {len(staged)} installers in {out_dir} and wrote {out_md} for v{version}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
