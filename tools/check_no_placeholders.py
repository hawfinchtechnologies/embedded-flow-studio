#!/usr/bin/env python3
"""Fail if unresolved OSS release placeholders remain in the repository."""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

PLACEHOLDERS = (
    "OWNER.github.io/REPO",
    "OWNER/REPO",
    "REPLACE_WITH_ROTATED_MINISIGN_PUBKEY_BASE64",
)
SKIP_DIRS = {".git", "node_modules", "target", "dist", "site", "__pycache__", ".agent-tasks"}
SKIP_REL_PATHS = {
    "tools/set_oss_identity.py",
    "tools/check_no_placeholders.py",
    "tools/test_set_oss_identity.py",
    "tools/desktop_security_audit.py",
    "tools/test_desktop_security_audit.py",
    "tools/test_downloads_page.py",
}


def find_placeholders(repo_root: Path) -> list[tuple[str, int, str]]:
    hits: list[tuple[str, int, str]] = []
    for root, dirnames, filenames in os.walk(repo_root):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS)
        for name in sorted(filenames):
            path = Path(root) / name
            rel = path.relative_to(repo_root).as_posix()
            if rel in SKIP_REL_PATHS:
                continue
            try:
                raw = path.read_bytes()
                if b"\x00" in raw:
                    continue
                text = raw.decode("utf-8")
            except (OSError, UnicodeDecodeError):
                continue
            for idx, line in enumerate(text.splitlines(), start=1):
                for tok in PLACEHOLDERS:
                    if tok in line:
                        hits.append((rel, idx, tok))
                        break
    return hits


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Fail if unresolved OSS placeholders remain.")
    parser.add_argument("--repo-root", type=Path, default=Path(__file__).resolve().parent.parent)
    args = parser.parse_args(argv)

    hits = find_placeholders(args.repo_root.resolve())
    if not hits:
        print("Placeholder check PASSED (0 unresolved placeholders).")
        return 0
    print(f"Placeholder check FAILED ({len(hits)} unresolved occurrence(s)):")
    for rel, idx, tok in hits:
        print(f"  - {rel}:{idx}: {tok}")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
