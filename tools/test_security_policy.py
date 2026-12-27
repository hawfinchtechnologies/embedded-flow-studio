#!/usr/bin/env python3
"""Unit tests (positive + negative synthetic fixtures + repo check) for static security policy gates."""
from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

_TOOLS_DIR = str(Path(__file__).resolve().parent)
if _TOOLS_DIR not in sys.path:
    sys.path.insert(0, _TOOLS_DIR)

import security_ci_policy as cip  # noqa: E402
import security_policy_check as spc  # noqa: E402

REPO_ROOT = Path(__file__).resolve().parent.parent

VALID_CSP = (
    "default-src 'self'; img-src 'self' asset: data: blob:; style-src 'self' 'unsafe-inline'; "
    "font-src 'self' data:; script-src 'self'; object-src 'none'; base-uri 'none'; "
    "frame-ancestors 'none'; form-action 'none'; connect-src 'self' ipc: http://ipc.localhost"
)


def _write(root: Path, rel: str, text: str) -> None:
    p = root / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text, encoding="utf-8")


def _build_valid_repo(root: Path) -> None:
    _write(
        root,
        "src-tauri/tauri.conf.json",
        json.dumps(
            {
                "app": {"security": {"csp": VALID_CSP}},
                "bundle": {"windows": {"timestampUrl": "https://timestamp.digicert.com"}},
                "plugins": {"updater": {"pubkey": "dW50cnVzdGVkIGNvbW1lbnQ6IGtleQpSV1Q=", "endpoints": ["https://example.com/latest.json"]}},
            }
        ),
    )
    _write(root, "src/App.tsx", "export function App() { return <div>ok</div>; }\n")
    _write(root, "src-tauri/src/lib.rs", "pub fn run() {}\n")
    _write(root, ".gitleaks.toml", '[extend]\nuseDefault = true\n[allowlist]\npaths = ["^package-lock\\\\.json$"]\n')
    _write(
        root,
        ".semgrep/embedded.yml",
        "rules:\n  - id: r1\n    message: msg\n    severity: ERROR\n    languages: [rust]\n    pattern-regex: 'danger'\n",
    )
    _write(root, "src-tauri/audit.toml", '[advisories]\nignore = ["RUSTSEC-2024-0370"]\n')
    _write(root, ".cargo/audit.toml", '[advisories]\nignore = ["RUSTSEC-2024-0370"]\n')
    _write(
        root,
        "src-tauri/deny.toml",
        '[advisories]\nignore = [{ id = "RUSTSEC-2024-0370", reason = "Transitive macro" }]\n[bans]\n[sources]\n[licenses]\n',
    )
    _write(root, "docs/security/VULNERABILITY_EXCEPTIONS.md", "# Exceptions\n- RUSTSEC-2024-0370\n")

    for ci_rel in (
        ".github/workflows/ci.yml",
        ".github/workflows/release.yml",
        ".github/workflows/docs.yml",
        ".github/workflows/fuzz.yml",
        ".github/workflows/firmware-compile.yml",
    ):
        _write(root, ci_rel, (REPO_ROOT / ci_rel).read_text(encoding="utf-8"))


class TestSecurityPolicy(unittest.TestCase):
    def test_synthetic_clean_repo_passes(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            _build_valid_repo(root)
            report = spc.run_all_checks(root)
            self.assertTrue(report["passed"], report["violations"])

    def test_rejects_weak_csp_and_http_timestamp(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            _build_valid_repo(root)
            cfg_p = root / "src-tauri/tauri.conf.json"
            cfg = json.loads(cfg_p.read_text(encoding="utf-8"))
            cfg["app"]["security"]["csp"] = "default-src *; connect-src 'self' https:; script-src 'self' 'unsafe-eval'"
            cfg["bundle"]["windows"]["timestampUrl"] = "http://timestamp.digicert.com"
            cfg_p.write_text(json.dumps(cfg), encoding="utf-8")
            viols = spc.check_tauri_config(root)
            msgs = "\n".join(v["message"] for v in viols)
            self.assertIn("unsafe-eval", msgs)
            self.assertIn("connect-src", msgs)
            self.assertIn("timestampUrl", msgs)

    def test_rejects_frontend_sinks_but_ignores_comments_and_tests(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            _write(root, "src/safe.ts", "// eval('nope')\nexport const x = 1;\n")
            _write(root, "src/safe.test.ts", "eval('ok in tests');\n")
            self.assertEqual(spc.check_frontend_sinks(root), [])
            _write(root, "src/bad.tsx", "const a = eval('1');\nexport const B = () => <div dangerouslySetInnerHTML={{__html: a}} />;\n")
            viols = spc.check_frontend_sinks(root)
            self.assertGreaterEqual(len(viols), 2)

    def test_rejects_rust_tls_shell_and_wildcard_bind_but_ignores_cfg_test(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            _write(
                root,
                "src-tauri/src/ok.rs",
                'pub fn ok() {}\n#[cfg(test)]\nmod tests {\n  fn t() { let _ = "0.0.0.0:80"; }\n}\n',
            )
            self.assertEqual(spc.check_rust_security(root), [])
            _write(
                root,
                "src-tauri/src/bad.rs",
                'pub fn f() { let _ = Command::new("bash"); let _ = danger_accept_invalid_certs(true); let _ = "0.0.0.0:8080"; }\n',
            )
            viols = spc.check_rust_security(root)
            self.assertEqual(len(viols), 3)

    def test_rejects_broad_gitleaks_allowlist(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            _write(root, ".gitleaks.toml", '[extend]\nuseDefault = true\n[allowlist]\npaths = ["^docs/"]\n')
            viols = cip.check_gitleaks_config(root)
            self.assertTrue(any("docs/" in v["message"] for v in viols))

    def test_rejects_floating_ci_image_and_skip_guard(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            _build_valid_repo(root)
            ci_p = root / ".github/workflows/ci.yml"
            txt = ci_p.read_text(encoding="utf-8")
            txt = txt.replace("semgrep/semgrep:1.102.0", "semgrep/semgrep:latest")
            txt = txt.replace("cargo deny --manifest-path", "command -v cargo-deny && cargo deny --manifest-path")
            ci_p.write_text(txt, encoding="utf-8")
            viols = cip.check_github_actions_ci(root)
            msgs = "\n".join(v["message"] for v in viols)
            self.assertIn("floating image", msgs)
            self.assertIn("skip guards", msgs)

    def test_rejects_exception_registry_drift(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            _build_valid_repo(root)
            _write(root, "src-tauri/audit.toml", '[advisories]\nignore = ["RUSTSEC-2024-0370", "RUSTSEC-9999-0001"]\n')
            viols = cip.check_vulnerability_exceptions(root)
            msgs = "\n".join(v["message"] for v in viols)
            self.assertIn(".cargo/audit.toml", msgs)
            self.assertIn("RUSTSEC-9999-0001", msgs)

    def test_repo_ci_gitleaks_and_semgrep_pass(self) -> None:
        self.assertEqual(cip.check_gitleaks_config(REPO_ROOT), [])
        self.assertEqual(cip.check_github_actions_ci(REPO_ROOT), [])
        self.assertEqual(spc.check_semgrep_rules(REPO_ROOT), [])

    def test_gitleaks_allowlist_matches_exact_synthetic_fixtures_only(self) -> None:
        import re
        import tomllib

        cfg = tomllib.loads((REPO_ROOT / ".gitleaks.toml").read_text(encoding="utf-8"))
        patterns = [re.compile(rx) for rx in cfg["allowlist"]["regexes"]]
        synthetic_pem = "-----BEGIN " + "PRIVATE KEY-----" + r"\nONLYKEY\n" + "-----END " + "PRIVATE KEY-----"
        synthetic_esp_cpp_pem = (
            "-----BEGIN " + "PRIVATE KEY-----" + r"\\nMIIEvQIBADANBgkqhkiG9w0BAQEFAAOCAQ8A\\n"
            + "-----END " + "PRIVATE KEY-----"
        )
        synthetic_esp8266_pem = (
            '-----BEGIN ' + 'PRIVATE KEY-----",\n'
            '  "MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQTestSynthetic",\n'
            '  "-----END ' + 'PRIVATE KEY-----'
        )
        synthetic_pub = "dW50cnVzdGVkIGNvbW1lbnQ6IG" + "tleQpSV1Q="
        other_pem = "-----BEGIN " + "PRIVATE KEY-----" + r"\nREALBODY123456\n" + "-----END " + "PRIVATE KEY-----"
        self.assertTrue(any(p.search(synthetic_pem) for p in patterns))
        self.assertTrue(any(p.search(synthetic_esp_cpp_pem) for p in patterns))
        self.assertTrue(any(p.search(synthetic_esp8266_pem) for p in patterns))
        self.assertTrue(any(p.search(synthetic_pub) for p in patterns))
        self.assertFalse(any(p.search(other_pem) for p in patterns))


if __name__ == "__main__":
    unittest.main()
