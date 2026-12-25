#!/usr/bin/env python3
"""
Automated Verification Suite: Installer Branding, Apache 2.0 & Legal Compliance
Validates 24-bit uncompressed BMP assets, LICENSE, NOTICE, ASCII LICENSE.rtf,
THIRD_PARTY_NOTICES.md, Tauri desktop bundle configs, and license audit HTML.
"""
import json
import os
import unittest

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SRC_TAURI = os.path.join(PROJECT_ROOT, "src-tauri")


class TestInstallerBranding(unittest.TestCase):
    """Verifies commercial-grade installer assets, Apache 2.0 license pages, and bundled legal notices."""

    def _verify_bmp(self, filepath: str, expected_w: int, expected_h: int) -> None:
        self.assertTrue(os.path.isfile(filepath), f"Missing BMP asset: {filepath}")
        with open(filepath, "rb") as fh:
            hdr = fh.read(54)
        self.assertGreaterEqual(len(hdr), 54, f"Truncated BMP header: {filepath}")
        self.assertEqual(hdr[0:2], b"BM", f"Invalid BMP signature: {filepath}")
        dib_size = int.from_bytes(hdr[14:18], "little")
        width = int.from_bytes(hdr[18:22], "little")
        height = int.from_bytes(hdr[22:26], "little")
        bpp = int.from_bytes(hdr[28:30], "little")
        compression = int.from_bytes(hdr[30:34], "little")
        self.assertEqual(dib_size, 40, f"Expected Windows V3 DIB header (40B): {filepath}")
        self.assertEqual((width, height), (expected_w, expected_h), f"Wrong size: {filepath}")
        self.assertEqual(bpp, 24, f"Expected 24-bit RGB BMP: {filepath}")
        self.assertEqual(compression, 0, f"Expected uncompressed BI_RGB (0): {filepath}")

    def test_01_branding_bitmaps_and_icon(self) -> None:
        """All 4 NSIS/WiX BMPs and .ico icon exist with exact 24-bit V3 specs."""
        installer_dir = os.path.join(SRC_TAURI, "installer")
        self._verify_bmp(os.path.join(installer_dir, "header.bmp"), 150, 57)
        self._verify_bmp(os.path.join(installer_dir, "sidebar.bmp"), 164, 314)
        self._verify_bmp(os.path.join(installer_dir, "wix-banner.bmp"), 493, 58)
        self._verify_bmp(os.path.join(installer_dir, "wix-dialog.bmp"), 493, 312)
        self.assertTrue(
            os.path.isfile(os.path.join(SRC_TAURI, "icons", "icon.ico")),
            "Missing src-tauri/icons/icon.ico",
        )

    def test_02_license_and_ascii_license_rtf(self) -> None:
        """LICENSE, NOTICE, and pure-ASCII LICENSE.rtf conform to Apache License 2.0."""
        lic_path = os.path.join(PROJECT_ROOT, "LICENSE")
        self.assertTrue(os.path.isfile(lic_path), "Root LICENSE file missing")
        with open(lic_path, "r", encoding="utf-8") as fh:
            lic = fh.read()
        for token in (
            "Apache License",
            "Version 2.0, January 2004",
            "Hawfinch Technologies Private Limited",
        ):
            self.assertIn(token, lic)

        notice_path = os.path.join(PROJECT_ROOT, "NOTICE")
        self.assertTrue(os.path.isfile(notice_path), "Root NOTICE file missing")
        with open(notice_path, "r", encoding="utf-8") as fh:
            notice = fh.read()
        for token in (
            "Hawfinch Technologies Private Limited",
            "Embedded Flow Studio",
            "trademark",
        ):
            self.assertIn(token, notice)

        rtf_path = os.path.join(SRC_TAURI, "installer", "LICENSE.rtf")
        self.assertTrue(os.path.isfile(rtf_path), "src-tauri/installer/LICENSE.rtf missing")
        with open(rtf_path, "r", encoding="utf-8") as fh:
            rtf = fh.read()
        self.assertTrue(rtf.lstrip().startswith("{\\rtf1"), "LICENSE.rtf must start with {\\rtf1")
        self.assertTrue(all(ord(ch) < 128 for ch in rtf), "LICENSE.rtf must be pure ASCII")
        depth = 0
        for ch in rtf:
            if ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
            self.assertGreaterEqual(depth, 0, "Unbalanced closing brace in LICENSE.rtf")
        self.assertEqual(depth, 0, "Unbalanced opening brace in LICENSE.rtf")
        self.assertIn("Apache License", rtf)
        self.assertIn("Version 2.0", rtf)
        self.assertIn("Hawfinch Technologies Private Limited", rtf)

    def test_03_third_party_notices(self) -> None:
        """THIRD_PARTY_NOTICES.md lists Hawfinch, Apache License, HTML ledger, and MPL-2.0 crates."""
        notices_path = os.path.join(PROJECT_ROOT, "THIRD_PARTY_NOTICES.md")
        self.assertTrue(os.path.isfile(notices_path), "THIRD_PARTY_NOTICES.md missing")
        with open(notices_path, "r", encoding="utf-8") as fh:
            notices = fh.read()
        for token in (
            "Hawfinch Technologies Private Limited",
            "Embedded Flow Studio",
            "Apache License",
            "package-lock.json",
            "serialport",
            "cssparser",
            "cssparser-macros",
            "dtoa-short",
            "option-ext",
            "selectors",
        ):
            self.assertIn(token, notices)
        self.assertNotIn("Commercial End-User", notices)
        self.assertNotIn("EULA", notices)

    def test_04_tauri_configs_and_resolved_paths(self) -> None:
        """tauri.conf.json and tauri.windows.conf.json wire Apache 2.0, NOTICE, Linux docs, and BMPs."""
        conf_path = os.path.join(SRC_TAURI, "tauri.conf.json")
        win_conf_path = os.path.join(SRC_TAURI, "tauri.windows.conf.json")
        self.assertTrue(os.path.isfile(conf_path), "src-tauri/tauri.conf.json missing")
        self.assertTrue(os.path.isfile(win_conf_path), "src-tauri/tauri.windows.conf.json missing")

        with open(conf_path, "r", encoding="utf-8") as fh:
            conf = json.load(fh)
        with open(win_conf_path, "r", encoding="utf-8") as fh:
            win_conf = json.load(fh)

        bundle = conf.get("bundle", {})
        self.assertEqual(bundle.get("publisher"), "Hawfinch Technologies Private Limited")
        self.assertIn("Hawfinch Technologies Private Limited", bundle.get("copyright", ""))
        self.assertNotIn("All rights reserved", bundle.get("copyright", ""))
        self.assertEqual(bundle.get("license"), "Apache-2.0")
        self.assertEqual(bundle.get("licenseFile"), "../LICENSE")
        self.assertTrue(
            os.path.isfile(os.path.normpath(os.path.join(SRC_TAURI, bundle["licenseFile"])))
        )

        resources = bundle.get("resources", {})
        expected_resources = {
            "../LICENSE": "LICENSE",
            "../NOTICE": "NOTICE",
            "../THIRD_PARTY_NOTICES.md": "THIRD_PARTY_NOTICES.md",
        }
        for src_rel, dst_rel in expected_resources.items():
            self.assertEqual(resources.get(src_rel), dst_rel)
            self.assertTrue(os.path.isfile(os.path.normpath(os.path.join(SRC_TAURI, src_rel))))

        nsis = bundle.get("windows", {}).get("nsis", {})
        self.assertEqual(nsis.get("headerImage"), "installer/header.bmp")
        self.assertEqual(nsis.get("sidebarImage"), "installer/sidebar.bmp")
        self.assertEqual(nsis.get("installerIcon"), "icons/icon.ico")
        self.assertEqual(nsis.get("uninstallerIcon"), "icons/icon.ico")
        self.assertTrue(nsis.get("installMode"))
        self.assertEqual(nsis.get("startMenuFolder"), "Hawfinch Technologies")

        wix = bundle.get("windows", {}).get("wix", {})
        self.assertEqual(wix.get("bannerPath"), "installer/wix-banner.bmp")
        self.assertEqual(wix.get("dialogImagePath"), "installer/wix-dialog.bmp")
        self.assertIn("en-US", wix.get("language", []))

        for path_val in (
            nsis["headerImage"],
            nsis["sidebarImage"],
            nsis["installerIcon"],
            nsis["uninstallerIcon"],
            wix["bannerPath"],
            wix["dialogImagePath"],
        ):
            self.assertTrue(os.path.isfile(os.path.normpath(os.path.join(SRC_TAURI, path_val))))

        linux = bundle.get("linux", {})
        for fmt in ("deb", "rpm"):
            files_map = linux.get(fmt, {}).get("files", {})
            self.assertTrue(files_map, f"Missing bundle.linux.{fmt}.files")
            for src_rel in files_map.values():
                self.assertTrue(os.path.isfile(os.path.normpath(os.path.join(SRC_TAURI, src_rel))))
            joined_targets = "\n".join(files_map.keys())
            self.assertIn("THIRD_PARTY_NOTICES.md", joined_targets)
            self.assertNotIn("THIRD_PARTY_LICENSES.html", joined_targets)
            self.assertIn("LICENSE", joined_targets)
            self.assertIn("NOTICE", joined_targets)

        win_license = win_conf.get("bundle", {}).get("licenseFile")
        self.assertEqual(win_license, "installer/LICENSE.rtf")
        self.assertTrue(os.path.isfile(os.path.normpath(os.path.join(SRC_TAURI, win_license))))

        endpoints = conf.get("plugins", {}).get("updater", {}).get("endpoints", [])
        self.assertTrue(endpoints)
        self.assertIn("github.com", endpoints[0])
        self.assertTrue(endpoints[0].endswith("/releases/latest/download/latest.json"))

    def test_05_license_audit_html_branded_and_synced(self) -> None:
        """public/THIRD_PARTY_LICENSES.html is air-gapped, branded, and matches VERSION."""
        html_path = os.path.join(PROJECT_ROOT, "public", "THIRD_PARTY_LICENSES.html")
        self.assertTrue(os.path.isfile(html_path), "public/THIRD_PARTY_LICENSES.html missing")
        with open(os.path.join(PROJECT_ROOT, "VERSION"), "r", encoding="utf-8") as fh:
            version = fh.read().strip()
        with open(html_path, "r", encoding="utf-8") as fh:
            html = fh.read()
        self.assertGreater(len(html), 50000)
        self.assertNotIn("https://fonts.googleapis.com", html)
        self.assertIn("Embedded Flow Studio", html)
        self.assertIn(version, html)
        self.assertNotIn("Commercial Distribution Ready", html)
        self.assertNotIn("badge-proprietary", html)

    def test_06_ci_cleans_stale_bundles_and_utf8_audit(self) -> None:
        """CI cleans cached bundles prior to bundling and audit reads cargo metadata as UTF-8."""
        ci_path = os.path.join(PROJECT_ROOT, ".github", "workflows", "release.yml")
        with open(ci_path, "r", encoding="utf-8") as fh:
            ci_text = fh.read()
        self.assertIn("rm -rf src-tauri/target/release/bundle", ci_text)
        self.assertIn(
            'Remove-Item -Recurse -Force "src-tauri/target/release/bundle"',
            ci_text,
        )

        audit_path = os.path.join(PROJECT_ROOT, "tools", "generate_license_audit.py")
        with open(audit_path, "r", encoding="utf-8") as fh:
            audit_text = fh.read()
        self.assertIn('encoding="utf-8"', audit_text)


if __name__ == "__main__":
    unittest.main()
