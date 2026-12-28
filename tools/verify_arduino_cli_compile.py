#!/usr/bin/env python3
"""Real arduino-cli firmware compile gate runner for Embedded Flow Studio."""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

_TOOLS_DIR = str(Path(__file__).resolve().parent)
if _TOOLS_DIR not in sys.path:
    sys.path.insert(0, _TOOLS_DIR)

from arduino_cli_targets import (  # noqa: E402
    TARGET_SPECS,
    TargetSpec,
    build_compile_cmd,
    resolve_targets,
)
from arduino_sketch_cases import export_sketches, resolve_tiers  # noqa: E402

REPO_ROOT = Path(__file__).resolve().parent.parent

FLASH_RE = re.compile(r"Sketch uses (\d+) bytes\s*\((\d+)%\)")
RAM_RE = re.compile(r"Global variables use (\d+) bytes\s*\((\d+)%\)")


def parse_memory_stats(output: str) -> dict[str, int | None]:
    flash_match = FLASH_RE.search(output)
    ram_match = RAM_RE.search(output)
    return {
        "flash_bytes": int(flash_match.group(1)) if flash_match else None,
        "flash_pct": int(flash_match.group(2)) if flash_match else None,
        "ram_bytes": int(ram_match.group(1)) if ram_match else None,
        "ram_pct": int(ram_match.group(2)) if ram_match else None,
    }


def compile_one_sketch(
    cli: str,
    target: TargetSpec,
    entry: dict[str, Any],
    build_root: Path,
) -> dict[str, Any]:
    sketch_dir = Path(entry["sketchDir"])
    build_dir = build_root / f"{target.target_id}_{entry['name']}"
    build_dir.mkdir(parents=True, exist_ok=True)
    cmd = build_compile_cmd(cli, target, sketch_dir, build_dir)
    started = time.monotonic()
    res = subprocess.run(cmd, capture_output=True, text=True, check=False)
    elapsed_ms = int((time.monotonic() - started) * 1000)
    combined = f"{res.stdout}\n{res.stderr}".strip()
    stats = parse_memory_stats(combined)
    ok = res.returncode == 0
    error_excerpt = ""
    if not ok:
        lines = [ln for ln in combined.splitlines() if ln.strip()]
        error_excerpt = "\n".join(lines[-25:])
    return {
        "targetId": target.target_id,
        "family": target.family,
        "fqbn": target.compile_fqbn,
        "name": entry["name"],
        "tier": entry["tier"],
        "blocks": entry["blocks"],
        "status": "PASS" if ok else "FAIL",
        "elapsedMs": elapsed_ms,
        **stats,
        "error": error_excerpt,
    }


def format_markdown_summary(results: list[dict[str, Any]], dry_run: bool = False) -> str:
    mode = "Dry-Run Manifest" if dry_run else "Compile Results"
    total = len(results)
    passed = sum(1 for r in results if r["status"] in ("PASS", "DRY_RUN"))
    failed = sum(1 for r in results if r["status"] == "FAIL")
    lines = [
        f"### Arduino CLI Firmware Verification ({mode})",
        "",
        f"- **Total sketches**: {total}",
        f"- **Passed**: {passed}",
        f"- **Failed**: {failed}",
        "",
        "| Target | Tier | Sketch | Status | Flash | RAM | Time |",
        "| :--- | :--- | :--- | :--- | :--- | :--- | :--- |",
    ]
    for r in results:
        flash = (
            f"{r['flash_bytes']} B ({r['flash_pct']}%)"
            if r.get("flash_bytes") is not None
            else "-"
        )
        ram = (
            f"{r['ram_bytes']} B ({r['ram_pct']}%)"
            if r.get("ram_bytes") is not None
            else "-"
        )
        elapsed = f"{r['elapsedMs']} ms" if r.get("elapsedMs") is not None else "-"
        lines.append(
            f"| `{r['targetId']}` | `{r['tier']}` | `{r['name']}` | **{r['status']}** | {flash} | {ram} | {elapsed} |"
        )
    if failed:
        lines.extend(["", "#### Failures", ""])
        for r in results:
            if r["status"] == "FAIL":
                lines.append(f"**{r['targetId']} / {r['name']}**")
                lines.append("```text")
                lines.append(r.get("error") or "Unknown compile error")
                lines.append("```")
    return "\n".join(lines) + "\n"


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Compile Embedded Flow Studio sketches with arduino-cli.")
    parser.add_argument(
        "--family",
        default="all",
        choices=("esp32", "esp8266", "rp2040", "stm32", "all"),
        help="Target board core family to compile.",
    )
    parser.add_argument(
        "--tier",
        default="core",
        choices=("core", "single", "pairwise", "all"),
        help="Sketch coverage tier to export and compile.",
    )
    parser.add_argument(
        "--layout",
        default="modular",
        choices=("modular", "single", "both"),
        help="Generated sketch layout to verify (modular, single, or both).",
    )
    parser.add_argument("--target", default=None, help="Optional single target ID override.")
    parser.add_argument("--arduino-cli", default="arduino-cli", help="Path or binary name for arduino-cli.")
    parser.add_argument("--report-json", default=None, help="Optional path to write JSON results.")
    parser.add_argument("--summary-md", default=None, help="Optional path to write Markdown summary.")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Export sketches and print manifest without invoking arduino-cli.",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    targets = resolve_targets(args.family, args.target)
    tiers = resolve_tiers(args.tier)
    target_ids = [t.target_id for t in targets]

    cli_path: str | None = None
    if not args.dry_run:
        cli_path = shutil.which(args.arduino_cli) or (
            args.arduino_cli if Path(args.arduino_cli).is_file() else None
        )
        if not cli_path:
            print(f"ERROR: arduino-cli binary not found: {args.arduino_cli}", file=sys.stderr)
            return 1

    base_tmp = os.environ.get("KIROCREW_SCRATCH")
    tmp_dir = base_tmp if base_tmp and os.path.isdir(base_tmp) else None
    with tempfile.TemporaryDirectory(dir=tmp_dir) as tmp:
        work_dir = Path(tmp)
        layouts = ["modular", "single"] if args.layout == "both" else [args.layout]
        results: list[dict[str, Any]] = []
        build_root = work_dir / "build"
        for layout in layouts:
            manifest = export_sketches(REPO_ROOT, work_dir, target_ids, tiers, layout=layout)
            for entry in manifest:
                target = TARGET_SPECS[entry["targetId"]]
                if args.dry_run:
                    row = {
                        "targetId": target.target_id,
                        "family": target.family,
                        "fqbn": target.compile_fqbn,
                        "name": entry["name"],
                        "tier": entry["tier"],
                        "layout": layout,
                        "blocks": entry["blocks"],
                        "status": "DRY_RUN",
                        "elapsedMs": 0,
                        "flash_bytes": None,
                        "flash_pct": None,
                        "ram_bytes": None,
                        "ram_pct": None,
                        "error": "",
                    }
                    results.append(row)
                    print(f"  [DRY_RUN] {target.target_id} [{entry['tier']}/{layout}] {entry['name']}")
                else:
                    assert cli_path is not None
                    row = compile_one_sketch(cli_path, target, entry, build_root / layout)
                    row["layout"] = layout
                    results.append(row)
                    print(f"  [{row['status']}] {row['targetId']} [{row['tier']}/{layout}] {row['name']} ({row['elapsedMs']} ms)")
                    if row["status"] == "FAIL" and row["error"]:
                        print(row["error"], file=sys.stderr)

    summary_md = format_markdown_summary(results, dry_run=args.dry_run)
    if args.report_json:
        out_json = Path(args.report_json)
        out_json.parent.mkdir(parents=True, exist_ok=True)
        out_json.write_text(json.dumps(results, indent=2), encoding="utf-8")
    if args.summary_md:
        out_md = Path(args.summary_md)
        out_md.parent.mkdir(parents=True, exist_ok=True)
        out_md.write_text(summary_md, encoding="utf-8")

    failures = sum(1 for r in results if r["status"] == "FAIL")
    if failures:
        print(f"FAIL: {failures}/{len(results)} sketch(es) failed arduino-cli compile.", file=sys.stderr)
        return 1
    label = "exported" if args.dry_run else "compiled"
    print(f"PASS: All {len(results)} sketch(es) {label} cleanly across {', '.join(target_ids)}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
