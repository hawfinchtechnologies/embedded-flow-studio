#!/usr/bin/env python3
"""Summarize libFuzzer target logs, compress raw traces, and emit JSON/text reports."""
from __future__ import annotations

import argparse
import gzip
import json
import re
import shutil
import sys
from pathlib import Path
from typing import Any

PROGRESS_RE = re.compile(
    r"^#(?P<execs>\d+)\s+\S+.*?cov:\s*(?P<cov>\d+)\s+ft:\s*(?P<ft>\d+)\s+"
    r"corp:\s*(?P<corp>\S+).*?exec/s:\s*(?P<exec_s>\d+)\s+rss:\s*(?P<rss>\S+)"
)
STAT_RE = re.compile(r"^stat::(?P<key>[a-zA-Z0-9_]+):\s*(?P<val>\S+)")
CRASH_PREFIXES = ("crash-", "oom-", "timeout-", "leak-", "slow-unit-")


def parse_libfuzzer_log(log_path: Path) -> dict[str, Any]:
    """Extract final coverage, throughput, RSS, and stats from a raw libFuzzer log."""
    stats: dict[str, Any] = {
        "executed_units": None,
        "exec_per_sec": None,
        "cov": None,
        "ft": None,
        "corp": None,
        "peak_rss_mb": None,
        "rss": None,
        "log_bytes": 0,
        "log_lines": 0,
    }
    if not log_path.is_file():
        return stats
    stats["log_bytes"] = log_path.stat().st_size
    with log_path.open("r", encoding="utf-8", errors="replace") as fh:
        for line_no, raw in enumerate(fh, 1):
            stats["log_lines"] = line_no
            line = raw.strip()
            m_prog = PROGRESS_RE.match(line)
            if m_prog:
                stats["executed_units"] = int(m_prog.group("execs"))
                stats["cov"] = int(m_prog.group("cov"))
                stats["ft"] = int(m_prog.group("ft"))
                stats["corp"] = m_prog.group("corp")
                stats["exec_per_sec"] = int(m_prog.group("exec_s"))
                stats["rss"] = m_prog.group("rss")
                continue
            m_stat = STAT_RE.match(line)
            if m_stat:
                key, val = m_stat.group("key"), m_stat.group("val")
                if key == "number_of_executed_units" and val.isdigit():
                    stats["executed_units"] = int(val)
                elif key == "average_exec_per_sec" and val.isdigit():
                    stats["exec_per_sec"] = int(val)
                elif key == "peak_rss_mb" and val.isdigit():
                    stats["peak_rss_mb"] = int(val)
                    stats["rss"] = f"{val}Mb"
    return stats


def compress_log(log_path: Path) -> Path:
    """Gzip a raw target log in place to keep CI artifacts compact."""
    gz_path = log_path.with_name(f"{log_path.name}.gz")
    with log_path.open("rb") as src, gzip.open(gz_path, "wb", compresslevel=6) as dst:
        shutil.copyfileobj(src, dst)
    log_path.unlink()
    return gz_path


def find_crash_artifacts(target_dir: Path) -> list[str]:
    if not target_dir.is_dir():
        return []
    return sorted(
        p.name for p in target_dir.iterdir()
        if p.is_file() and p.name.startswith(CRASH_PREFIXES)
    )


def summarize_target(
    target: str,
    log_path: Path,
    target_dir: Path,
    exit_code: int,
    duration_secs: int,
    artifacts_root: Path,
) -> dict[str, Any]:
    """Parse log, gzip it, save per-target metadata, and return summary dict."""
    parsed = parse_libfuzzer_log(log_path)
    gz_path = compress_log(log_path) if log_path.is_file() else None
    rel_log = str(gz_path.relative_to(artifacts_root)) if gz_path and gz_path.is_relative_to(artifacts_root) else (str(gz_path) if gz_path else None)
    record: dict[str, Any] = {
        "target": target,
        "status": "PASS" if exit_code == 0 else "FAIL",
        "exit_code": exit_code,
        "duration_secs": duration_secs,
        "executed_units": parsed["executed_units"],
        "exec_per_sec": parsed["exec_per_sec"],
        "cov": parsed["cov"],
        "ft": parsed["ft"],
        "corp": parsed["corp"],
        "rss": parsed["rss"],
        "peak_rss_mb": parsed["peak_rss_mb"],
        "raw_log_bytes": parsed["log_bytes"],
        "raw_log_lines": parsed["log_lines"],
        "log_artifact": rel_log,
        "crash_artifacts": find_crash_artifacts(target_dir),
    }
    meta_path = target_dir / "result.json"
    meta_path.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    return record


def format_target_line(rec: dict[str, Any]) -> str:
    execs = rec["executed_units"] if rec["executed_units"] is not None else "n/a"
    rate = rec["exec_per_sec"] if rec["exec_per_sec"] is not None else "n/a"
    cov = rec["cov"] if rec["cov"] is not None else "n/a"
    ft = rec["ft"] if rec["ft"] is not None else "n/a"
    corp = rec["corp"] or "n/a"
    rss = rec["rss"] or "n/a"
    crashes = len(rec.get("crash_artifacts") or [])
    return (
        f"[{rec['status']}] {rec['target']} | time={rec['duration_secs']}s | "
        f"execs={execs} | exec/s={rate} | cov={cov} | ft={ft} | "
        f"corp={corp} | rss={rss} | crashes={crashes} | log={rec['log_artifact']}"
    )


def build_aggregate(artifacts_dir: Path, time_budget_secs: int, rss_limit_mb: int) -> dict[str, Any]:
    results: list[dict[str, Any]] = []
    for meta in sorted(artifacts_dir.glob("*/result.json")):
        results.append(json.loads(meta.read_text(encoding="utf-8")))
    failed = [r["target"] for r in results if r.get("status") != "PASS"]
    summary = {
        "passed": len(failed) == 0 and len(results) > 0,
        "time_budget_secs": time_budget_secs,
        "rss_limit_mb": rss_limit_mb,
        "target_count": len(results),
        "passed_count": sum(1 for r in results if r.get("status") == "PASS"),
        "failed_targets": failed,
        "targets": results,
    }
    (artifacts_dir / "summary.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    lines = [
        f"Fuzz Smoke Summary (budget={time_budget_secs}s/target, rss_limit={rss_limit_mb}MB)",
        *[format_target_line(r) for r in results],
        f"Overall: {'PASS' if summary['passed'] else 'FAIL'} ({summary['passed_count']}/{summary['target_count']} targets)",
    ]
    (artifacts_dir / "summary.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
    return summary


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Summarize cargo-fuzz logs for CI artifacts")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_target = sub.add_parser("target")
    p_target.add_argument("--target", required=True)
    p_target.add_argument("--log", required=True)
    p_target.add_argument("--target-dir", required=True)
    p_target.add_argument("--artifacts-dir", required=True)
    p_target.add_argument("--exit-code", type=int, required=True)
    p_target.add_argument("--duration", type=int, required=True)

    p_agg = sub.add_parser("aggregate")
    p_agg.add_argument("--artifacts-dir", required=True)
    p_agg.add_argument("--time-budget", type=int, required=True)
    p_agg.add_argument("--rss-limit", type=int, required=True)

    args = parser.parse_args(argv)
    if args.cmd == "target":
        rec = summarize_target(
            target=args.target,
            log_path=Path(args.log),
            target_dir=Path(args.target_dir),
            exit_code=args.exit_code,
            duration_secs=args.duration,
            artifacts_root=Path(args.artifacts_dir),
        )
        print(format_target_line(rec))
        return 0

    summary = build_aggregate(Path(args.artifacts_dir), args.time_budget, args.rss_limit)
    print(f"Fuzz summary written: {Path(args.artifacts_dir) / 'summary.json'} ({summary['passed_count']}/{summary['target_count']} passed)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
