#!/usr/bin/env python3
"""Replace OSS repository and Minisign public key placeholders across the repo."""
from __future__ import annotations

import argparse
import base64
import binascii
import os
import re
import sys
from pathlib import Path

PAGES_PLACEHOLDER = "OWNER.github.io/REPO"
REPO_PLACEHOLDER = "OWNER/REPO"
PUBKEY_PLACEHOLDER = "REPLACE_WITH_ROTATED_MINISIGN_PUBKEY_BASE64"

REPO_SLUG_RE = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")
SKIP_DIRS = {".git", "node_modules", "target", "dist", "site", "__pycache__", ".agent-tasks"}
SKIP_REL_PATHS = {
    "tools/set_oss_identity.py",
    "tools/check_no_placeholders.py",
    "tools/test_set_oss_identity.py",
    "tools/desktop_security_audit.py",
    "tools/test_desktop_security_audit.py",
    "tools/test_downloads_page.py",
}


def validate_repo_slug(repo: str) -> str:
    slug = repo.strip()
    if not REPO_SLUG_RE.match(slug) or slug == REPO_PLACEHOLDER:
        raise ValueError(f"Invalid repository slug {repo!r}; expected ORG/REPO (not {REPO_PLACEHOLDER}).")
    return slug


def validate_minisign_pubkey(pubkey: str) -> str:
    cleaned = pubkey.strip()
    if not cleaned or cleaned == PUBKEY_PLACEHOLDER:
        raise ValueError("Public key must be a non-empty base64 Minisign public key, not the placeholder.")
    try:
        decoded = base64.b64decode(cleaned, validate=True).decode("utf-8")
    except (binascii.Error, UnicodeDecodeError) as exc:
        raise ValueError(f"Public key is not valid base64 UTF-8: {exc}") from exc
    lines = [ln for ln in decoded.splitlines() if ln.strip()]
    if not decoded.startswith("untrusted comment:") or len(lines) < 2:
        raise ValueError("Decoded public key must start with 'untrusted comment:' and contain at least two lines.")
    return cleaned


def _iter_candidate_files(repo_root: Path) -> list[Path]:
    files: list[Path] = []
    for root, dirnames, filenames in os.walk(repo_root):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS)
        for name in sorted(filenames):
            path = Path(root) / name
            rel = path.relative_to(repo_root).as_posix()
            if rel in SKIP_REL_PATHS:
                continue
            files.append(path)
    return files


def apply_identity(repo_root: Path, repo: str, pubkey: str, *, dry_run: bool = False) -> list[str]:
    slug = validate_repo_slug(repo)
    key = validate_minisign_pubkey(pubkey)
    owner, repo_name = slug.split("/", 1)
    pages = f"{owner}.github.io/{repo_name}"
    gitleaks_key = re.escape(key)

    updated: list[str] = []
    for path in _iter_candidate_files(repo_root):
        try:
            raw = path.read_bytes()
            if b"\x00" in raw:
                continue
            text = raw.decode("utf-8")
        except (OSError, UnicodeDecodeError):
            continue

        rel = path.relative_to(repo_root).as_posix()
        new_text = text.replace(PAGES_PLACEHOLDER, pages).replace(REPO_PLACEHOLDER, slug)
        if rel == ".gitleaks.toml":
            new_text = new_text.replace(PUBKEY_PLACEHOLDER, gitleaks_key)
        else:
            new_text = new_text.replace(PUBKEY_PLACEHOLDER, key)

        if new_text != text:
            updated.append(rel)
            if not dry_run:
                path.write_text(new_text, encoding="utf-8")
    return updated


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Replace OWNER/REPO, OWNER.github.io/REPO, and updater pubkey placeholders."
    )
    parser.add_argument("--repo", required=True, help="GitHub repository slug in ORG/REPO format.")
    parser.add_argument("--pubkey", required=True, help="Base64-encoded Tauri/Minisign public key.")
    parser.add_argument("--repo-root", type=Path, default=Path(__file__).resolve().parent.parent)
    parser.add_argument("--dry-run", action="store_true", help="List files that would be updated without writing.")
    args = parser.parse_args(argv)

    try:
        updated = apply_identity(args.repo_root.resolve(), args.repo, args.pubkey, dry_run=args.dry_run)
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2

    action = "Would update" if args.dry_run else "Updated"
    print(f"{action} {len(updated)} file(s):")
    for rel in updated:
        print(f"  - {rel}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
