#!/usr/bin/env python3
"""Live headless CLI security verifier for shipped Embedded Flow Studio release binaries."""
from __future__ import annotations

import argparse
import glob
import io
import json
import os
import stat
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path
from typing import Any

_TOOLS_DIR = str(Path(__file__).resolve().parent)
if _TOOLS_DIR not in sys.path:
    sys.path.insert(0, _TOOLS_DIR)

from verify_binary_hardening import read_deb_tar_bytes  # noqa: E402

VALID_FLOW_JSON = {
    "targetId": "esp32",
    "nodes": [{"id": "n1", "type": "gpio_out", "data": {"label": "Status LED", "pin": 2}}],
    "edges": [],
}
OVERSIZED_BYTES = 16 * 1024 * 1024 + 4096


def _probe(name: str, passed: bool, detail: str, rc: int | None = None) -> dict[str, Any]:
    out: dict[str, Any] = {"probe": name, "passed": passed, "detail": detail}
    if rc is not None:
        out["returncode"] = rc
    return out


def extract_cli_from_deb(deb_path: Path, out_dir: Path) -> Path:
    data_bytes = read_deb_tar_bytes(deb_path)
    with tarfile.open(fileobj=io.BytesIO(data_bytes), mode="r:*") as tf:
        for member in tf.getmembers():
            if not member.isfile():
                continue
            if Path(member.name).name == "embedded-studio":
                fobj = tf.extractfile(member)
                if fobj is None:
                    continue
                dest = out_dir / "embedded-studio"
                dest.write_bytes(fobj.read())
                dest.chmod(0o755)
                return dest
    raise RuntimeError(f"Could not find embedded-studio executable inside {deb_path}")


def _run_cli(bin_path: Path, args: list[str], env: dict[str, str], timeout: int = 20) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [str(bin_path), *args],
        env=env,
        capture_output=True,
        text=True,
        timeout=timeout,
        check=False,
    )


def verify_cli_binary(bin_path: Path) -> dict[str, Any]:
    if not bin_path.is_file():
        return {"passed": False, "binary": str(bin_path), "probes": [_probe("binary_exists", False, f"Missing: {bin_path}")]}

    probes: list[dict[str, Any]] = []
    with tempfile.TemporaryDirectory(prefix="efs-cli-sec-") as tmp_str:
        tmp = Path(tmp_str)
        home_dir = tmp / "home"
        cfg_dir = tmp / "xdg-config"
        work_dir = tmp / "work"
        for d in (home_dir, cfg_dir, work_dir):
            d.mkdir(parents=True, exist_ok=True)

        env = dict(os.environ)
        env["HOME"] = str(home_dir)
        env["XDG_CONFIG_HOME"] = str(cfg_dir)
        env["NO_COLOR"] = "1"

        # 1. Headless --help runs without display server
        res_help = _run_cli(bin_path, ["--help"], env)
        help_ok = res_help.returncode == 0 and ("Usage:" in res_help.stdout or "Embedded Flow Studio" in res_help.stdout)
        probes.append(_probe("help_headless", help_ok, f"rc={res_help.returncode}", res_help.returncode))

        # 2. Valid flow validation writes 0600 audit journal in isolated config dir
        valid_flow = work_dir / "valid.json"
        valid_flow.write_text(json.dumps(VALID_FLOW_JSON), encoding="utf-8")
        res_val = _run_cli(bin_path, ["--flow", str(valid_flow), "--validate-only", "--output-format", "json"], env)
        val_json_ok = False
        if res_val.returncode == 0:
            try:
                val_json_ok = bool(json.loads(res_val.stdout).get("isValid"))
            except json.JSONDecodeError:
                val_json_ok = False
        probes.append(_probe("validate_valid_flow", val_json_ok, f"rc={res_val.returncode}", res_val.returncode))

        journal_path = cfg_dir / "embedded-studio" / "audit_journal.jsonl"
        if journal_path.is_file():
            mode = stat.S_IMODE(journal_path.stat().st_mode)
            mode_ok = (mode & 0o077) == 0
            probes.append(_probe("audit_journal_0600", mode_ok, f"mode={oct(mode)}"))
        else:
            probes.append(_probe("audit_journal_0600", False, f"Audit journal not created at {journal_path}"))

        key_path = cfg_dir / "embedded-studio" / ".platform_key"
        if key_path.is_file():
            kmode = stat.S_IMODE(key_path.stat().st_mode)
            kmode_ok = (kmode & 0o077) == 0 and key_path.stat().st_size == 32
            probes.append(_probe("platform_key_0600", kmode_ok, f"mode={oct(kmode)}, bytes={key_path.stat().st_size}"))
        else:
            probes.append(_probe("platform_key_0600", False, f"Platform key not created at {key_path}"))

        # 3. Intact audit journal verifies cleanly
        res_verify_ok = _run_cli(bin_path, ["--audit-verify", "--output-format", "json"], env)
        v_ok = False
        if res_verify_ok.returncode == 0:
            try:
                v_ok = bool(json.loads(res_verify_ok.stdout).get("isValid"))
            except json.JSONDecodeError:
                v_ok = False
        probes.append(_probe("audit_verify_intact", v_ok, f"rc={res_verify_ok.returncode}", res_verify_ok.returncode))

        # 4. Safe audit export succeeds; traversal, disallowed extension, and symlink are rejected
        safe_export = work_dir / "audit_export.jsonl"
        res_exp_ok = _run_cli(bin_path, ["--audit-export", str(safe_export), "--output-format", "json"], env)
        probes.append(_probe("audit_export_valid", res_exp_ok.returncode == 0 and safe_export.is_file(), f"rc={res_exp_ok.returncode}", res_exp_ok.returncode))

        trav_path = str(work_dir / ".." / "escape.jsonl")
        res_trav = _run_cli(bin_path, ["--audit-export", trav_path], env)
        probes.append(_probe("audit_export_reject_traversal", res_trav.returncode != 0, f"rc={res_trav.returncode}", res_trav.returncode))

        bad_ext = work_dir / "evil.sh"
        res_ext = _run_cli(bin_path, ["--audit-export", str(bad_ext)], env)
        probes.append(_probe("audit_export_reject_ext", res_ext.returncode != 0 and not bad_ext.exists(), f"rc={res_ext.returncode}", res_ext.returncode))

        outside_target = tmp / "outside_target.jsonl"
        outside_target.write_text("sentinel\n", encoding="utf-8")
        sym_dest = work_dir / "symlink.jsonl"
        sym_dest.symlink_to(outside_target)
        res_sym = _run_cli(bin_path, ["--audit-export", str(sym_dest)], env)
        sym_ok = res_sym.returncode != 0 and outside_target.read_text(encoding="utf-8") == "sentinel\n"
        probes.append(_probe("audit_export_reject_symlink", sym_ok, f"rc={res_sym.returncode}", res_sym.returncode))

        # 5. Tampered / corrupted non-JSON line in audit journal fails closed
        if journal_path.is_file():
            with journal_path.open("a", encoding="utf-8") as fh:
                fh.write("{corrupted-non-json-line\n")
        res_tamper = _run_cli(bin_path, ["--audit-verify", "--output-format", "json"], env)
        tamper_ok = res_tamper.returncode != 0
        if tamper_ok:
            try:
                rep = json.loads(res_tamper.stdout)
                tamper_ok = (rep.get("isValid") is False) and int(rep.get("tamperedCount", 0)) >= 1
            except json.JSONDecodeError:
                pass
        probes.append(_probe("audit_verify_detects_tamper", tamper_ok, f"rc={res_tamper.returncode}", res_tamper.returncode))

        # 6. Oversized (>16 MiB) flow rejected cleanly without crash
        big_flow = work_dir / "oversized.eflow"
        with big_flow.open("wb") as fh:
            fh.write(b"EFLW\x01\x00")
            fh.truncate(OVERSIZED_BYTES)
        res_big = _run_cli(bin_path, ["--flow", str(big_flow), "--validate-only"], env)
        probes.append(_probe("reject_oversized_flow", res_big.returncode != 0 and res_big.returncode > 0, f"rc={res_big.returncode}", res_big.returncode))

        # 7. Corrupt/malformed .eflow rejected cleanly without panic
        bad_eflow = work_dir / "corrupt.eflow"
        bad_eflow.write_bytes(b"EFLW\x01\x00" + b"\xaa" * 32)
        res_bad = _run_cli(bin_path, ["--flow", str(bad_eflow), "--validate-only"], env)
        probes.append(_probe("reject_corrupt_eflow", res_bad.returncode != 0 and res_bad.returncode > 0, f"rc={res_bad.returncode}", res_bad.returncode))

    failed = [p for p in probes if not p["passed"]]
    return {
        "passed": not failed,
        "binary": str(bin_path),
        "total_probes": len(probes),
        "failed_count": len(failed),
        "probes": probes,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Verify Embedded Flow Studio headless CLI security defenses.")
    parser.add_argument("--bin", type=Path, default=None, help="Direct path to embedded-studio executable")
    parser.add_argument("--deb-glob", action="append", default=[], type=str, help="Glob for .deb package to extract binary from")
    parser.add_argument("--json-out", type=Path, default=None, help="Optional JSON report path")
    args = parser.parse_args(argv)

    with tempfile.TemporaryDirectory(prefix="efs-deb-extract-") as ext_str:
        ext_dir = Path(ext_str)
        target_bin: Path | None = args.bin
        if target_bin is None and args.deb_glob:
            matches = [Path(p) for pat in args.deb_glob for p in sorted(glob.glob(pat))]
            if not matches:
                report = {"passed": False, "binary": None, "total_probes": 1, "failed_count": 1,
                          "probes": [_probe("deb_glob", False, f"No .deb files matched: {args.deb_glob}")]}
                if args.json_out:
                    args.json_out.parent.mkdir(parents=True, exist_ok=True)
                    args.json_out.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
                print(f"CLI security verification FAILED: no .deb files matched {args.deb_glob}")
                return 1
            try:
                target_bin = extract_cli_from_deb(matches[0], ext_dir)
            except Exception as exc:
                print(f"CLI security verification FAILED: {exc}", file=sys.stderr)
                return 1

        if target_bin is None:
            print("CLI security verification FAILED: specify --bin or --deb-glob", file=sys.stderr)
            return 1

        report = verify_cli_binary(target_bin.resolve())

    if args.json_out is not None:
        args.json_out.parent.mkdir(parents=True, exist_ok=True)
        args.json_out.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

    if report["passed"]:
        print(f"CLI security verification PASSED ({report['total_probes']} probes, 0 failures).")
        return 0
    print(f"CLI security verification FAILED ({report['failed_count']}/{report['total_probes']} failed):")
    for p in report["probes"]:
        if not p["passed"]:
            print(f"  - [{p['probe']}] {p['detail']}")
    return 1


if __name__ == "__main__":
    sys.exit(main())
