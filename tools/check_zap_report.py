#!/usr/bin/env python3
"""Fail-closed OWASP ZAP JSON report gate.

Stdlib-only Python 3. Fails closed (exit 1) when:
- Any specified JSON report is missing, unreadable, invalid JSON, or missing top-level `site` list.
- Any alert has `int(riskcode) >= --min-risk` (default 3 = High/Critical), EVEN IF unlisted or
  marked WARN/IGNORE in `.zap/rules.tsv`.
- Any alert's `pluginid` is marked `FAIL` in `--rules` (at any risk level).
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

RISK_LABELS = {"0": "Info", "1": "Low", "2": "Medium", "3": "High"}


def load_fail_rules(rules_path: Path | None) -> tuple[set[str], list[str]]:
    if rules_path is None:
        return set(), []
    if not rules_path.is_file():
        return set(), [f"Rules file not found: {rules_path}"]
    try:
        lines = rules_path.read_text(encoding="utf-8").splitlines()
    except OSError as exc:
        return set(), [f"Failed to read rules file {rules_path}: {exc}"]

    fail_ids: set[str] = set()
    errors: list[str] = []
    for lineno, raw in enumerate(lines, start=1):
        stripped = raw.strip()
        if not stripped or stripped.startswith("#"):
            continue
        parts = raw.split("\t")
        if len(parts) < 2:
            errors.append(f"{rules_path}:{lineno}: expected tab-separated rule_id and action")
            continue
        rule_id = parts[0].strip()
        action = parts[1].strip().upper()
        if not rule_id.isdigit():
            errors.append(f"{rules_path}:{lineno}: non-numeric rule_id {rule_id!r}")
            continue
        if action not in {"IGNORE", "WARN", "FAIL"}:
            errors.append(f"{rules_path}:{lineno}: invalid action {action!r}")
            continue
        if action == "FAIL":
            fail_ids.add(rule_id)
    return fail_ids, errors


def evaluate_zap_reports(
    report_paths: list[Path],
    rules_path: Path | None = None,
    min_risk: int = 3,
) -> dict[str, Any]:
    fail_rules, errors = load_fail_rules(rules_path)
    risk_counts: dict[str, int] = {"0": 0, "1": 0, "2": 0, "3": 0}
    violations: list[dict[str, Any]] = []
    evaluated_reports: list[str] = []

    if not report_paths:
        errors.append("No ZAP report paths were supplied")

    for report_path in report_paths:
        evaluated_reports.append(str(report_path))
        if not report_path.is_file():
            errors.append(f"ZAP JSON report missing: {report_path}")
            continue
        try:
            data = json.loads(report_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            errors.append(f"Invalid or unreadable ZAP JSON report {report_path}: {exc}")
            continue

        if not isinstance(data, dict) or not isinstance(data.get("site"), list):
            errors.append(f"Malformed ZAP JSON report {report_path}: top-level 'site' list is required")
            continue

        for site_idx, site in enumerate(data["site"]):
            if not isinstance(site, dict):
                errors.append(f"{report_path}: site[{site_idx}] must be a JSON object")
                continue
            alerts = site.get("alerts", [])
            if not isinstance(alerts, list):
                errors.append(f"{report_path}: site[{site_idx}].alerts must be a JSON list")
                continue
            for alert_idx, alert in enumerate(alerts):
                if not isinstance(alert, dict):
                    errors.append(f"{report_path}: site[{site_idx}].alerts[{alert_idx}] must be a JSON object")
                    continue
                raw_risk = alert.get("riskcode")
                try:
                    risk_val = int(str(raw_risk).strip())
                except (ValueError, TypeError):
                    errors.append(f"{report_path}: site[{site_idx}].alerts[{alert_idx}] non-integer riskcode {raw_risk!r}")
                    continue
                risk_key = str(risk_val)
                risk_counts[risk_key] = risk_counts.get(risk_key, 0) + 1

                plugin_id = str(alert.get("pluginid", "")).strip()
                name = str(alert.get("name", "<unnamed>")).strip() or "<unnamed>"
                riskdesc = str(alert.get("riskdesc", "")).strip()
                count = alert.get("count", 1)

                if risk_val >= min_risk:
                    violations.append(
                        {
                            "report": str(report_path),
                            "pluginid": plugin_id,
                            "name": name,
                            "riskcode": risk_val,
                            "riskdesc": riskdesc,
                            "count": count,
                            "reason": f"riskcode {risk_val} >= min_risk {min_risk} (fail-closed)",
                        }
                    )
                elif plugin_id and plugin_id in fail_rules:
                    violations.append(
                        {
                            "report": str(report_path),
                            "pluginid": plugin_id,
                            "name": name,
                            "riskcode": risk_val,
                            "riskdesc": riskdesc,
                            "count": count,
                            "reason": f"pluginid {plugin_id} marked FAIL in {rules_path}",
                        }
                    )

    passed = (not errors) and (not violations)
    return {
        "passed": passed,
        "min_risk": min_risk,
        "rules_file": str(rules_path) if rules_path is not None else None,
        "reports": evaluated_reports,
        "risk_counts": risk_counts,
        "violation_count": len(violations),
        "error_count": len(errors),
        "violations": violations,
        "errors": errors,
    }


def _format_counts(risk_counts: dict[str, int]) -> str:
    keys = sorted(risk_counts.keys(), key=lambda k: int(k))
    return ", ".join(f"{RISK_LABELS.get(k, f'Risk{k}')}({k})={risk_counts[k]}" for k in keys)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Fail-closed OWASP ZAP JSON report gate enforcing riskcode >= min-risk and rules.tsv FAIL entries."
    )
    parser.add_argument("--report", action="append", required=True, type=Path, help="Path to ZAP JSON report")
    parser.add_argument("--rules", type=Path, default=None, help="Optional .zap/rules.tsv file")
    parser.add_argument("--min-risk", type=int, default=3, help="Minimum ZAP riskcode that always fails closed")
    parser.add_argument("--json-out", type=Path, default=None, help="Optional output path for JSON gate summary")
    args = parser.parse_args(argv)

    summary = evaluate_zap_reports(report_paths=args.report, rules_path=args.rules, min_risk=args.min_risk)
    if args.json_out is not None:
        args.json_out.parent.mkdir(parents=True, exist_ok=True)
        args.json_out.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")

    counts_str = _format_counts(summary["risk_counts"])
    if summary["passed"]:
        print(f"ZAP JSON gate PASSED ({len(summary['reports'])} report(s); {counts_str}; 0 blocking alerts).")
        return 0

    print(f"ZAP JSON gate FAILED ({summary['error_count']} error(s), {summary['violation_count']} blocking alert(s); {counts_str}):")
    for err in summary["errors"]:
        print(f"  - [ERROR] {err}")
    for viol in summary["violations"]:
        print(
            f"  - [ALERT] report={viol['report']} pluginid={viol['pluginid']} "
            f"riskcode={viol['riskcode']} ({viol['riskdesc']}) name={viol['name']!r} "
            f"count={viol['count']} :: {viol['reason']}"
        )
    return 1


if __name__ == "__main__":
    sys.exit(main())
