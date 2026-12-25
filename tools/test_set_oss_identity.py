#!/usr/bin/env python3
"""Unit tests for tools/set_oss_identity.py and tools/check_no_placeholders.py."""
from __future__ import annotations

import base64
import re
import sys
import tempfile
import unittest
from pathlib import Path

_TOOLS_DIR = str(Path(__file__).resolve().parent)
if _TOOLS_DIR not in sys.path:
    sys.path.insert(0, _TOOLS_DIR)

from check_no_placeholders import find_placeholders, main as check_main  # noqa: E402
from set_oss_identity import (  # noqa: E402
    PUBKEY_PLACEHOLDER,
    apply_identity,
    validate_minisign_pubkey,
    validate_repo_slug,
)

VALID_MINISIGN_PUBKEY = base64.b64encode(
    b"untrusted comment: minisign public key 0123456789ABCDEF\nRWQAAABBBCCCDDDEEEFFF==\n"
).decode("ascii")


class TestSetOssIdentity(unittest.TestCase):
    def test_validate_repo_slug(self) -> None:
        self.assertEqual(validate_repo_slug("hawfinch/embedded-flow-studio"), "hawfinch/embedded-flow-studio")
        for bad in ("", "OWNER/REPO", "no-slash", "a/b/c", "org/bad repo"):
            with self.assertRaises(ValueError):
                validate_repo_slug(bad)

    def test_validate_minisign_pubkey(self) -> None:
        self.assertEqual(validate_minisign_pubkey(VALID_MINISIGN_PUBKEY), VALID_MINISIGN_PUBKEY)
        for bad in ("", PUBKEY_PLACEHOLDER, "not-base64!!!", base64.b64encode(b"bad header\nline2").decode()):
            with self.assertRaises(ValueError):
                validate_minisign_pubkey(bad)

    def test_apply_identity_and_check_no_placeholders(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "src-tauri").mkdir()
            (root / "tools").mkdir()
            (root / "README.md").write_text(
                "https://github.com/OWNER/REPO\nhttps://OWNER.github.io/REPO/downloads/\n",
                encoding="utf-8",
            )
            (root / "src-tauri" / "tauri.conf.json").write_text(
                f'{{"pubkey": "{PUBKEY_PLACEHOLDER}"}}\n',
                encoding="utf-8",
            )
            (root / ".gitleaks.toml").write_text(
                f"regexes = [\n  '''{PUBKEY_PLACEHOLDER}''',\n]\n",
                encoding="utf-8",
            )
            # Meta tool files should be skipped by both scripts.
            (root / "tools" / "desktop_security_audit.py").write_text(
                f'PUBKEY_PLACEHOLDER = "{PUBKEY_PLACEHOLDER}"\n',
                encoding="utf-8",
            )

            self.assertEqual(len(find_placeholders(root)), 4)
            self.assertEqual(check_main(["--repo-root", str(root)]), 1)

            dry = apply_identity(root, "hawfinch/efs", VALID_MINISIGN_PUBKEY, dry_run=True)
            self.assertEqual(sorted(dry), [".gitleaks.toml", "README.md", "src-tauri/tauri.conf.json"])
            self.assertEqual(len(find_placeholders(root)), 4)

            updated = apply_identity(root, "hawfinch/efs", VALID_MINISIGN_PUBKEY)
            self.assertEqual(sorted(updated), [".gitleaks.toml", "README.md", "src-tauri/tauri.conf.json"])
            self.assertIn("https://github.com/hawfinch/efs", (root / "README.md").read_text(encoding="utf-8"))
            self.assertIn("https://hawfinch.github.io/efs/downloads/", (root / "README.md").read_text(encoding="utf-8"))
            self.assertIn(VALID_MINISIGN_PUBKEY, (root / "src-tauri" / "tauri.conf.json").read_text(encoding="utf-8"))
            self.assertIn(re.escape(VALID_MINISIGN_PUBKEY), (root / ".gitleaks.toml").read_text(encoding="utf-8"))
            self.assertEqual(find_placeholders(root), [])
            self.assertEqual(check_main(["--repo-root", str(root)]), 0)


if __name__ == "__main__":
    unittest.main()
