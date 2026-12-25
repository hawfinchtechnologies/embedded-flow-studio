#!/usr/bin/env python3
"""Unit tests for tools/generate_downloads_page.py."""
from __future__ import annotations

import base64
import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import generate_downloads_page as gdp  # noqa: E402
import ota_manifest as om  # noqa: E402


def _make_minisign_pubkey(keynum: bytes, alg: bytes = b"Ed") -> str:
    inner = base64.b64encode(alg + keynum + (b"\x11" * 32)).decode("ascii")
    box = f"untrusted comment: minisign public key: {keynum[::-1].hex().upper()}\n{inner}\n"
    return base64.b64encode(box.encode("utf-8")).decode("ascii")


def _make_minisign_sig(
    keynum: bytes, filename: str, version: str = "0.7.10", alg: bytes = b"ED"
) -> str:
    sig_line = base64.b64encode(alg + keynum + (b"\x22" * 64)).decode("ascii")
    global_sig = base64.b64encode(b"\x33" * 64).decode("ascii")
    box = (
        f"untrusted comment: signature from tauri secret key\n"
        f"{sig_line}\n"
        f"trusted comment: timestamp:1765370000\tfile:{filename}\tversion:{version}\n"
        f"{global_sig}\n"
    )
    return base64.b64encode(box.encode("utf-8")).decode("ascii")


class TestDownloadsPageGenerator(unittest.TestCase):
    """Covers CI bundle staging, --require-bundles enforcement, and fallback rendering."""

    def _create_project_fixtures(self, root: Path) -> tuple[Path, Path, Path, Path]:
        version_file = root / "VERSION"
        version_file.write_text("0.7.10\n", encoding="utf-8")
        release_notes = root / "release-notes.md"
        release_notes.write_text(
            "# Release Notes\n\n## Version 0.7.10\n\n- Direct desktop installer downloads and documentation refresh.\n\n"
            "## Version 0.7.8\n\n- Older entry.\n",
            encoding="utf-8",
        )
        changelog = root / "CHANGELOG.md"
        changelog.write_text(
            "# Changelog\n\n## [0.7.10] - 2026-12-04\n\n- Internal changelog item (`src/foo.ts`).\n",
            encoding="utf-8",
        )
        license_html = root / "THIRD_PARTY_LICENSES.html"
        license_html.write_text("<html><body>v0.7.10 License Notice</body></html>", encoding="utf-8")
        return version_file, release_notes, changelog, license_html

    def _create_synthetic_bundles(self, bundle_dir: Path) -> dict[str, bytes]:
        payloads = {
            "msi/Embedded Flow Studio_0.7.10_x64_en-US.msi": b"MSI-BINARY-PAYLOAD-v0.7.10",
            "deb/Embedded Flow Studio_0.7.10_amd64.deb": b"DEB-ARCHIVE-PAYLOAD-v0.7.10",
            "rpm/Embedded Flow Studio-0.7.10-1.x86_64.rpm": b"RPM-ARCHIVE-PAYLOAD-v0.7.10",
        }
        for rel, content in payloads.items():
            target = bundle_dir / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(content)
        return payloads

    def test_ci_mode_stages_normalized_installers_and_metadata(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            ver, notes, cl, lic = self._create_project_fixtures(root)
            bundle_dir = root / "bundle"
            payloads = self._create_synthetic_bundles(bundle_dir)
            out_dir = root / "docs" / "releases"
            out_md = root / "docs" / "downloads.md"

            rc = gdp.main([
                "--bundle-dir", str(bundle_dir),
                "--out-dir", str(out_dir),
                "--out-md", str(out_md),
                "--version-file", str(ver),
                "--release-notes-file", str(notes),
                "--changelog-file", str(cl),
                "--license-html", str(lic),
                "--require-bundles",
            ])
            self.assertEqual(rc, 0)

            expected = {
                "Embedded-Flow-Studio-0.7.10-windows-x64.msi": payloads["msi/Embedded Flow Studio_0.7.10_x64_en-US.msi"],
                "Embedded-Flow-Studio-0.7.10-linux-amd64.deb": payloads["deb/Embedded Flow Studio_0.7.10_amd64.deb"],
                "Embedded-Flow-Studio-0.7.10-linux-x86_64.rpm": payloads["rpm/Embedded Flow Studio-0.7.10-1.x86_64.rpm"],
            }
            sums_text = (out_dir / "SHA256SUMS.txt").read_text(encoding="utf-8")
            manifest = json.loads((out_dir / "latest.json").read_text(encoding="utf-8"))
            self.assertEqual(manifest["version"], "0.7.10")
            self.assertEqual(len(manifest["downloads"]), 3)
            self.assertTrue((out_dir / "THIRD_PARTY_LICENSES.html").is_file())

            md_text = out_md.read_text(encoding="utf-8")
            for fname, raw in expected.items():
                staged_file = out_dir / fname
                self.assertTrue(staged_file.is_file(), f"Missing staged installer: {fname}")
                self.assertNotIn(" ", fname)
                digest = hashlib.sha256(raw).hexdigest()
                self.assertIn(f"{digest}  {fname}", sums_text)
                self.assertIn(f"releases/{fname}", md_text)
                entry = next(d for d in manifest["downloads"] if d["filename"] == fname)
                self.assertEqual(entry["sha256"], digest)
                self.assertEqual(entry["sizeBytes"], len(raw))

            self.assertIn("releases/SHA256SUMS.txt", md_text)
            self.assertIn("releases/latest.json", md_text)
            self.assertIn("releases/THIRD_PARTY_LICENSES.html", md_text)
            self.assertIn("release-notes.md", md_text)
            self.assertIn("Direct desktop installer downloads and documentation refresh.", md_text)
            self.assertNotIn("src/foo.ts", md_text)
            self.assertNotIn("Older entry.", md_text)

    def test_require_bundles_fails_when_bundle_missing(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            ver, notes, cl, lic = self._create_project_fixtures(root)
            bundle_dir = root / "bundle"
            (bundle_dir / "msi").mkdir(parents=True, exist_ok=True)
            (bundle_dir / "msi" / "only.msi").write_bytes(b"msi-only")
            out_dir = root / "docs" / "releases"
            out_md = root / "docs" / "downloads.md"

            rc = gdp.main([
                "--bundle-dir", str(bundle_dir),
                "--out-dir", str(out_dir),
                "--out-md", str(out_md),
                "--version-file", str(ver),
                "--release-notes-file", str(notes),
                "--changelog-file", str(cl),
                "--license-html", str(lic),
                "--require-bundles",
            ])
            self.assertNotEqual(rc, 0)
            self.assertFalse(out_dir.exists())

    def test_fallback_mode_avoids_broken_release_links(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            ver, notes, cl, lic = self._create_project_fixtures(root)
            out_dir = root / "docs" / "releases"
            out_md = root / "docs" / "downloads.md"

            rc = gdp.main([
                "--bundle-dir", str(root / "nonexistent"),
                "--out-dir", str(out_dir),
                "--out-md", str(out_md),
                "--version-file", str(ver),
                "--release-notes-file", str(notes),
                "--changelog-file", str(cl),
                "--license-html", str(lic),
            ])
            self.assertEqual(rc, 0)
            self.assertFalse(out_dir.exists())
            md_text = out_md.read_text(encoding="utf-8")
            self.assertNotIn("releases/", md_text)
            self.assertIn("assets/Embedded-Flow-Studio-User-Manual.pdf", md_text)
            self.assertIn("release-notes.md", md_text)
            self.assertIn("Direct desktop installer downloads and documentation refresh.", md_text)
            self.assertIn("v0.7.10", md_text)

    def _create_tauri_conf(self, root: Path, keynum: bytes, alg: bytes = b"Ed") -> Path:
        conf_path = root / "tauri.conf.json"
        conf_path.write_text(
            json.dumps(
                {
                    "plugins": {
                        "updater": {
                            "endpoints": ["https://github.com/OWNER/REPO/releases/latest/download/latest.json"],
                            "pubkey": _make_minisign_pubkey(keynum, alg=alg),
                        }
                    }
                }
            ),
            encoding="utf-8",
        )
        return conf_path

    def test_ota_manifest_generation_with_valid_signatures(self) -> None:
        keynum = bytes.fromhex("C529F0C1C25ABF6D")[::-1]
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            ver, notes, cl, lic = self._create_project_fixtures(root)
            bundle_dir = root / "bundle"
            payloads = self._create_synthetic_bundles(bundle_dir)
            for rel in payloads:
                sig_alg = b"Ed" if rel.endswith(".rpm") else b"ED"
                sig_path = bundle_dir / f"{rel}.sig"
                sig_path.write_text(
                    _make_minisign_sig(keynum, Path(rel).name, alg=sig_alg),
                    encoding="utf-8",
                )

            tauri_conf = self._create_tauri_conf(root, keynum)
            out_dir = root / "docs" / "releases"
            out_md = root / "docs" / "downloads.md"
            ota_out = root / "public" / "latest.json"

            rc = gdp.main([
                "--bundle-dir", str(bundle_dir),
                "--out-dir", str(out_dir),
                "--out-md", str(out_md),
                "--version-file", str(ver),
                "--release-notes-file", str(notes),
                "--changelog-file", str(cl),
                "--license-html", str(lic),
                "--ota-manifest-out", str(ota_out),
                "--tauri-conf", str(tauri_conf),
                "--base-url", "https://github.com/OWNER/REPO/releases/download/v0.7.10",
                "--flat-ota-urls",
                "--pub-date", "2026-12-10T12:00:00Z",
                "--require-bundles",
                "--require-signatures",
            ])
            self.assertEqual(rc, 0)
            self.assertTrue(ota_out.is_file())
            self.assertTrue((out_dir / "latest.json").is_file())

            portal_manifest = json.loads((out_dir / "latest.json").read_text(encoding="utf-8"))
            self.assertIn("downloads", portal_manifest)
            self.assertNotIn("platforms", portal_manifest)

            ota = json.loads(ota_out.read_text(encoding="utf-8"))
            self.assertEqual(ota["version"], "0.7.10")
            self.assertEqual(ota["pub_date"], "2026-12-10T12:00:00Z")
            self.assertIn("Direct desktop installer downloads", ota["notes"])
            self.assertEqual(
                set(ota["platforms"].keys()),
                {"windows-x86_64", "windows-x86_64-msi", "linux-x86_64", "linux-x86_64-deb", "linux-x86_64-rpm"},
            )
            self.assertEqual(
                ota["platforms"]["windows-x86_64"]["url"],
                "https://github.com/OWNER/REPO/releases/download/v0.7.10/Embedded-Flow-Studio-0.7.10-windows-x64.msi",
            )
            self.assertEqual(
                ota["platforms"]["windows-x86_64"]["signature"],
                ota["platforms"]["windows-x86_64-msi"]["signature"],
            )
            self.assertEqual(
                ota["platforms"]["linux-x86_64"]["url"],
                "https://github.com/OWNER/REPO/releases/download/v0.7.10/Embedded-Flow-Studio-0.7.10-linux-amd64.deb",
            )
            self.assertEqual(
                ota["platforms"]["linux-x86_64-rpm"]["url"],
                "https://github.com/OWNER/REPO/releases/download/v0.7.10/Embedded-Flow-Studio-0.7.10-linux-x86_64.rpm",
            )

    def test_ota_manifest_rejects_keynum_mismatch(self) -> None:
        keynum_pub = bytes.fromhex("C529F0C1C25ABF6D")[::-1]
        keynum_wrong = bytes.fromhex("A87274F7BF5027D5")[::-1]
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            ver, notes, cl, lic = self._create_project_fixtures(root)
            bundle_dir = root / "bundle"
            payloads = self._create_synthetic_bundles(bundle_dir)
            for rel in payloads:
                (bundle_dir / f"{rel}.sig").write_text(
                    _make_minisign_sig(keynum_wrong, Path(rel).name),
                    encoding="utf-8",
                )
            tauri_conf = self._create_tauri_conf(root, keynum_pub)
            ota_out = root / "public" / "latest.json"

            with self.assertRaises(om.OtaManifestError) as ctx:
                om.validate_minisign_signature(
                    _make_minisign_sig(keynum_wrong, "test.msi"),
                    keynum_pub,
                    "test.msi.sig",
                )
            self.assertIn("A87274F7BF5027D5", str(ctx.exception))
            self.assertIn("C529F0C1C25ABF6D", str(ctx.exception))

            rc = gdp.main([
                "--bundle-dir", str(bundle_dir),
                "--out-dir", str(root / "docs" / "releases"),
                "--out-md", str(root / "docs" / "downloads.md"),
                "--version-file", str(ver),
                "--release-notes-file", str(notes),
                "--changelog-file", str(cl),
                "--license-html", str(lic),
                "--ota-manifest-out", str(ota_out),
                "--tauri-conf", str(tauri_conf),
                "--require-bundles",
                "--require-signatures",
            ])
            self.assertNotEqual(rc, 0)
            self.assertFalse(ota_out.exists())

    def test_ota_manifest_fails_when_signature_missing(self) -> None:
        keynum = bytes.fromhex("C529F0C1C25ABF6D")[::-1]
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            ver, notes, cl, lic = self._create_project_fixtures(root)
            bundle_dir = root / "bundle"
            payloads = self._create_synthetic_bundles(bundle_dir)
            # Only sign msi and deb; omit rpm.sig
            for rel in payloads:
                if not rel.endswith(".rpm"):
                    (bundle_dir / f"{rel}.sig").write_text(
                        _make_minisign_sig(keynum, Path(rel).name),
                        encoding="utf-8",
                    )
            tauri_conf = self._create_tauri_conf(root, keynum)
            ota_out = root / "public" / "latest.json"

            rc = gdp.main([
                "--bundle-dir", str(bundle_dir),
                "--out-dir", str(root / "docs" / "releases"),
                "--out-md", str(root / "docs" / "downloads.md"),
                "--version-file", str(ver),
                "--release-notes-file", str(notes),
                "--changelog-file", str(cl),
                "--license-html", str(lic),
                "--ota-manifest-out", str(ota_out),
                "--tauri-conf", str(tauri_conf),
                "--require-bundles",
                "--require-signatures",
            ])
            self.assertNotEqual(rc, 0)
            self.assertFalse(ota_out.exists())
            self.assertEqual(om.extract_pubkey_keynum(tauri_conf), keynum)

    def test_ota_manifest_rejects_bogus_rw_headers(self) -> None:
        keynum = bytes.fromhex("C529F0C1C25ABF6D")[::-1]
        with tempfile.TemporaryDirectory() as tmp:
            bogus_conf = self._create_tauri_conf(Path(tmp), keynum, alg=b"RW")
            with self.assertRaises(om.OtaManifestError):
                om.extract_pubkey_keynum(bogus_conf)

        bogus_sig = _make_minisign_sig(keynum, "bad.msi", alg=b"RW")
        with self.assertRaises(om.OtaManifestError):
            om.validate_minisign_signature(bogus_sig, keynum, "bad.msi.sig")

        legacy_sig = _make_minisign_sig(keynum, "legacy.msi", alg=b"Ed")
        self.assertEqual(om.validate_minisign_signature(legacy_sig, keynum, "legacy.msi.sig"), legacy_sig)

    def test_real_tauri_conf_pubkey_is_placeholder_or_valid_minisign(self) -> None:
        repo_conf = Path(__file__).resolve().parent.parent / "src-tauri" / "tauri.conf.json"
        cfg = json.loads(repo_conf.read_text(encoding="utf-8"))
        pubkey = cfg["plugins"]["updater"]["pubkey"]
        if pubkey == "REPLACE_WITH_ROTATED_MINISIGN_PUBKEY_BASE64":
            self.assertTrue(True)
        else:
            keynum = om.extract_pubkey_keynum(repo_conf)
            self.assertEqual(len(keynum), 8)


if __name__ == "__main__":
    unittest.main()
