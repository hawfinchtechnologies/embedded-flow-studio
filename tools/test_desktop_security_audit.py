#!/usr/bin/env python3
"""Unit tests (positive + negative synthetic fixtures) for tools/desktop_security_audit.py."""
from __future__ import annotations

import base64
import json
import struct
import sys
import tempfile
import unittest
from pathlib import Path

_TOOLS_DIR = str(Path(__file__).resolve().parent)
if _TOOLS_DIR not in sys.path:
    sys.path.insert(0, _TOOLS_DIR)

import desktop_security_audit as dsa  # noqa: E402

REPO_ROOT = Path(__file__).resolve().parent.parent
MINISIGN_PUBKEY = base64.b64encode(b"untrusted comment: test pubkey\nRWQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==\n").decode("ascii")


def _make_bmp_24(width: int = 16, height: int = 16, bpp: int = 24, comp: int = 0) -> bytes:
    row = ((width * (bpp // 8) + 3) // 4) * 4
    px = b"\x00" * (row * abs(height))
    file_hdr = struct.pack("<2sIHHI", b"BM", 54 + len(px), 0, 0, 54)
    dib_hdr = struct.pack("<IiiHHIIiiII", 40, width, height, 1, bpp, comp, len(px), 2835, 2835, 0, 0)
    return file_hdr + dib_hdr + px


def _write(root: Path, rel: str, content: str | bytes) -> None:
    p = root / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(content, bytes):
        p.write_bytes(content)
    else:
        p.write_text(content, encoding="utf-8")


def _build_valid_desktop_repo(root: Path) -> None:
    _write(root, "LICENSE", "Apache License Version 2.0\n")
    _write(root, "NOTICE", "Embedded Flow Studio\nCopyright 2026 Hawfinch Technologies Private Limited\n")
    _write(root, "THIRD_PARTY_NOTICES.md", "Notices\n")
    _write(root, "public/THIRD_PARTY_LICENSES.html", "<html><body>Licenses</body></html>\n")
    _write(root, "src-tauri/installer/LICENSE.rtf", "{\\rtf1\\ansi Apache License 2.0}\n")
    for bmp in ("header.bmp", "sidebar.bmp", "wix-banner.bmp", "wix-dialog.bmp"):
        _write(root, f"src-tauri/installer/{bmp}", _make_bmp_24())
    _write(
        root,
        "src-tauri/capabilities/default.json",
        json.dumps({"identifier": "default", "windows": ["main"], "permissions": ["core:default"]}),
    )
    _write(root, "src-tauri/tauri.windows.conf.json", json.dumps({"bundle": {"licenseFile": "installer/LICENSE.rtf"}}))
    _write(
        root,
        "src-tauri/tauri.conf.json",
        json.dumps(
            {
                "bundle": {
                    "license": "Apache-2.0",
                    "licenseFile": "../LICENSE",
                    "resources": {
                        "../LICENSE": "LICENSE",
                        "../NOTICE": "NOTICE",
                        "../THIRD_PARTY_NOTICES.md": "THIRD_PARTY_NOTICES.md",
                        "../public/THIRD_PARTY_LICENSES.html": "THIRD_PARTY_LICENSES.html",
                    },
                    "windows": {
                        "timestampUrl": "https://timestamp.digicert.com",
                        "nsis": {"headerImage": "installer/header.bmp", "sidebarImage": "installer/sidebar.bmp"},
                        "wix": {"bannerPath": "installer/wix-banner.bmp", "dialogImagePath": "installer/wix-dialog.bmp"},
                    },
                    "linux": {
                        "deb": {
                            "files": {
                                "/usr/share/doc/embedded-studio/LICENSE": "../LICENSE",
                                "/usr/share/doc/embedded-studio/NOTICE": "../NOTICE",
                                "/usr/share/doc/embedded-studio/THIRD_PARTY_NOTICES.md": "../THIRD_PARTY_NOTICES.md",
                                "/usr/share/doc/embedded-studio/THIRD_PARTY_LICENSES.html": "../public/THIRD_PARTY_LICENSES.html",
                            }
                        },
                        "rpm": {
                            "files": {
                                "/usr/share/doc/embedded-studio/LICENSE": "../LICENSE",
                                "/usr/share/doc/embedded-studio/NOTICE": "../NOTICE",
                                "/usr/share/doc/embedded-studio/THIRD_PARTY_NOTICES.md": "../THIRD_PARTY_NOTICES.md",
                                "/usr/share/doc/embedded-studio/THIRD_PARTY_LICENSES.html": "../public/THIRD_PARTY_LICENSES.html",
                            }
                        },
                    },
                },
                "plugins": {"updater": {"pubkey": MINISIGN_PUBKEY, "endpoints": ["https://github.com/OWNER/REPO/releases/latest/download/latest.json"]}},
            }
        ),
    )
    _write(root, "mkdocs.yml", "site_name: Demo\nexclude_docs: |\n  security/\n  security/*\n")
    _write(root, "README.md", "# Embedded Flow Studio\nDesign and deploy firmware visually.\n")
    _write(root, "docs/index.md", "# Overview\nWelcome to Embedded Flow Studio.\n")
    _write(root, "SECURITY.md", "# Security Policy\nSLAs: 24h / 7d / 30d / 90d.\n")
    _write(root, "docs/security/THREAT_MODEL.md", "# Threat Model\nSTRIDE analysis: TM-01 Spoofing.\n")
    _write(root, "docs/security/VULNERABILITY_EXCEPTIONS.md", "# Exceptions\nNone.\n")
    _write(root, ".gitleaks.toml", "[extend]\nuseDefault = true\n")
    _write(root, ".semgrep/embedded.yml", "rules: []\n")
    _write(root, ".zap/rules.tsv", "10038\tFAIL\tCSP\n")
    _write(root, "src-tauri/fuzz/Cargo.toml", '[package]\nname = "fuzz"\n')
    _write(
        root,
        ".github/workflows/ci.yml",
        (REPO_ROOT / ".github/workflows/ci.yml").read_text(encoding="utf-8"),
    )


class TestDesktopSecurityAudit(unittest.TestCase):
    def test_clean_desktop_fixture_passes(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            _build_valid_desktop_repo(root)
            report = dsa.run_all_checks(root)
            self.assertTrue(report["passed"], report["violations"])

    def test_rejects_shell_capability_and_broad_fs_scope(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            _build_valid_desktop_repo(root)
            _write(
                root,
                "src-tauri/capabilities/default.json",
                json.dumps(
                    {
                        "windows": ["main"],
                        "permissions": ["core:default", "shell:allow-open", {"identifier": "fs:allow-read", "allow": ["/**"]}],
                    }
                ),
            )
            viols = dsa.check_tauri_capabilities(root)
            msgs = "\n".join(v["message"] for v in viols)
            self.assertIn("shell:allow-open", msgs)
            self.assertIn("Overly broad", msgs)

    def test_rejects_non_ascii_license_rtf_32bit_bmp_and_http_timestamp(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            _build_valid_desktop_repo(root)
            _write(root, "src-tauri/installer/LICENSE.rtf", b"{\\rtf1 Copyright \xc2\xa9 2026}")
            _write(root, "src-tauri/installer/header.bmp", _make_bmp_24(bpp=32))
            cfg_p = root / "src-tauri/tauri.conf.json"
            cfg = json.loads(cfg_p.read_text(encoding="utf-8"))
            cfg["bundle"]["windows"]["timestampUrl"] = "http://timestamp.digicert.com"
            cfg_p.write_text(json.dumps(cfg), encoding="utf-8")
            viols = dsa.check_bundle_and_installer(root)
            msgs = "\n".join(v["message"] for v in viols)
            self.assertIn("pure ASCII", msgs)
            self.assertIn("24-bit", msgs)
            self.assertIn("timestampUrl", msgs)

    def test_rejects_public_doc_leak_and_unexcluded_security_docs(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            _build_valid_desktop_repo(root)
            _write(root, "mkdocs.yml", "site_name: Demo\nexclude_docs: |\n  reviews.md\n")
            _write(root, "docs/index.md", "Legacy ssh://git@internal.example/repo and SEC-001 details.\n")
            viols = dsa.check_public_docs_hygiene(root)
            msgs = "\n".join(v["message"] for v in viols)
            self.assertIn("exclude security/", msgs)
            self.assertIn("ssh://git@", msgs)
            self.assertIn("SEC-0", msgs)

    def test_rejects_missing_sla_in_security_md(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            _build_valid_desktop_repo(root)
            _write(root, "SECURITY.md", "# Security Policy\nOnly 24h SLA listed.\n")
            viols = dsa.check_security_governance(root)
            msgs = "\n".join(v["message"] for v in viols)
            self.assertIn("7d", msgs)
            self.assertIn("30d", msgs)
            self.assertIn("90d", msgs)


if __name__ == "__main__":
    unittest.main()
