#!/usr/bin/env python3
"""Gitleaks, GitHub Actions CI, and vulnerability-exception policy checks shared by tools/security_policy_check.py."""
from __future__ import annotations

import re
import tomllib
from pathlib import Path
from typing import Any

import yaml

REQUIRED_CI_JOBS = (
    "security-npm-audit",
    "security-cargo-audit",
    "security-secrets",
    "security-sast",
    "security-policy",
    "security-desktop-audit",
    "pentest-webview",
    "pentest-zap",
)
REQUIRED_RELEASE_PENTEST_JOBS = (
    "pentest-cli-verify",
    "pentest-binary-linux",
    "pentest-binary-windows",
)
REQUIRED_FUZZ_JOBS = ("pentest-fuzz",)
WORKFLOW_FILES = (
    ".github/workflows/ci.yml",
    ".github/workflows/release.yml",
    ".github/workflows/docs.yml",
    ".github/workflows/fuzz.yml",
    ".github/workflows/firmware-compile.yml",
)
FORBIDDEN_ALLOWLIST_SAMPLES = (
    ("src/", "src/App.tsx"),
    ("src/", "src/main.ts"),
    ("src-tauri/src/", "src-tauri/src/lib.rs"),
    ("src-tauri/src/", "src-tauri/src/core/flow_storage.rs"),
    ("src-tauri/tests/", "src-tauri/tests/security_tests.rs"),
    ("__tests__/", "src/utils/__tests__/example.test.ts"),
    ("docs/", "docs/security/THREAT_MODEL.md"),
    ("tools/", "tools/security_policy_check.py"),
)
REQUIRED_SEMGREP_RULESETS = (".semgrep/embedded.yml", "p/rust", "p/typescript", "p/react", "p/secrets")
FLOATING_IMAGE_RE = re.compile(
    r":(?:latest|stable|bookworm|bullseye|alpine|slim|nightly(?:-bookworm(?:-slim)?)?|\d+-bookworm|\d+\.\d+-slim)$",
    re.IGNORECASE,
)
CARGO_INSTALL_WHICH_RE = re.compile(r"\b(?:which|command\s+-v)\s+cargo-[a-z0-9_-]+.*\|\|\s*cargo\s+install\b")
RUSTUP_STABLE_RE = re.compile(r"--default-toolchain\s+stable\b", re.IGNORECASE)


def _viol(check: str, file_path: str, message: str, line: int | None = None) -> dict[str, Any]:
    return {"check": check, "file": file_path, "message": message, **({"line": line} if line is not None else {})}


def load_yaml_or_err(path: Path, check: str, rel: str) -> tuple[Any, list[dict[str, Any]]]:
    if not path.is_file():
        return None, [_viol(check, rel, f"Missing {rel}")]
    try:
        return yaml.safe_load(path.read_text(encoding="utf-8")), []
    except (OSError, yaml.YAMLError) as exc:
        return None, [_viol(check, rel, f"Invalid YAML: {exc}")]


def check_gitleaks_config(repo_root: Path) -> list[dict[str, Any]]:
    rel = ".gitleaks.toml"
    path = repo_root / rel
    if not path.is_file():
        return [_viol("gitleaks", rel, "Missing .gitleaks.toml")]
    try:
        data = tomllib.loads(path.read_text(encoding="utf-8"))
    except (OSError, tomllib.TOMLDecodeError) as exc:
        return [_viol("gitleaks", rel, f"Invalid TOML: {exc}")]

    viols: list[dict[str, Any]] = []
    if data.get("extend", {}).get("useDefault") is not True:
        viols.append(_viol("gitleaks", rel, "[extend] useDefault must be true"))
    entries = ([data["allowlist"]] if isinstance(data.get("allowlist"), dict) else []) + [
        a for a in (data.get("allowlists") or []) if isinstance(a, dict)
    ]
    for entry in entries:
        for field in ("paths", "regexes"):
            for raw in entry.get(field, []):
                if not isinstance(raw, str):
                    viols.append(_viol("gitleaks", rel, f"Allowlist {field} entry must be string: {raw!r}"))
                    continue
                try:
                    compiled = re.compile(raw)
                except re.error as exc:
                    viols.append(_viol("gitleaks", rel, f"Invalid allowlist regex {raw!r}: {exc}"))
                    continue
                if field == "paths":
                    for scope, sample in FORBIDDEN_ALLOWLIST_SAMPLES:
                        if compiled.search(sample):
                            viols.append(_viol("gitleaks", rel, f"Broad directory allowlist path {raw!r} covers {scope}"))
                            break
    return viols


def _job_run_text(job: dict[str, Any]) -> str:
    parts: list[str] = []
    for step in job.get("steps") or []:
        if isinstance(step, dict) and isinstance(step.get("run"), str):
            parts.append(step["run"])
    return "\n".join(parts)


def _container_image(job: dict[str, Any]) -> str:
    container = job.get("container")
    if isinstance(container, str):
        return container.strip()
    if isinstance(container, dict) and isinstance(container.get("image"), str):
        return container["image"].strip()
    return ""


def _needs_list(job: dict[str, Any]) -> set[str]:
    needs = job.get("needs")
    if isinstance(needs, str):
        return {needs}
    if isinstance(needs, list):
        return {str(n) for n in needs}
    return set()


def check_github_actions_ci(repo_root: Path) -> list[dict[str, Any]]:
    viols: list[dict[str, Any]] = []
    docs: dict[str, dict[str, Any]] = {}
    for rel in WORKFLOW_FILES:
        doc, err = load_yaml_or_err(repo_root / rel, "github_actions", rel)
        viols.extend(err)
        if isinstance(doc, dict):
            docs[rel] = doc
            if "permissions" not in doc:
                viols.append(_viol("github_actions", rel, "Workflow must define explicit 'permissions'"))
            jobs = doc.get("jobs") if isinstance(doc.get("jobs"), dict) else {}
            for job_name, job in jobs.items():
                if not isinstance(job, dict):
                    continue
                img = _container_image(job)
                if img and FLOATING_IMAGE_RE.search(img):
                    viols.append(_viol("github_actions", rel, f"Job {job_name} uses unpinned floating image tag: {img!r}"))
                run_text = _job_run_text(job)
                if any(CARGO_INSTALL_WHICH_RE.search(ln) for ln in run_text.splitlines()):
                    viols.append(_viol("github_actions", rel, f"Job {job_name} uses which/command -v before cargo install"))
                if any(RUSTUP_STABLE_RE.search(ln) for ln in run_text.splitlines()):
                    viols.append(_viol("github_actions", rel, f"Job {job_name} installs floating --default-toolchain stable"))
        elif not err:
            viols.append(_viol("github_actions", rel, f"{rel} must parse to a YAML mapping"))

    ci_rel = ".github/workflows/ci.yml"
    ci_jobs = docs.get(ci_rel, {}).get("jobs", {}) if isinstance(docs.get(ci_rel, {}).get("jobs"), dict) else {}
    for name in REQUIRED_CI_JOBS:
        job = ci_jobs.get(name)
        if not isinstance(job, dict):
            viols.append(_viol("github_actions", ci_rel, f"Missing required job: {name}"))
            continue
        if job.get("continue-on-error") is True:
            viols.append(_viol("github_actions", ci_rel, f"Job {name} must not set continue-on-error: true"))

    sec_job = ci_jobs.get("security-secrets")
    if isinstance(sec_job, dict):
        checkout_steps = [s for s in (sec_job.get("steps") or []) if isinstance(s, dict) and str(s.get("uses", "")).startswith("actions/checkout")]
        if not any(str((s.get("with") or {}).get("fetch-depth", "")) == "0" for s in checkout_steps):
            viols.append(_viol("github_actions", ci_rel, "Job security-secrets must set fetch-depth: 0 on actions/checkout"))
        sec_text = _job_run_text(sec_job)
        if "--no-git" in sec_text:
            viols.append(_viol("github_actions", ci_rel, "Job security-secrets must not pass --no-git to gitleaks"))
        if "gitleaks git" not in sec_text:
            viols.append(_viol("github_actions", ci_rel, "Job security-secrets must run 'gitleaks git' for full history"))

    sast_job = ci_jobs.get("security-sast")
    if isinstance(sast_job, dict):
        sast_text = _job_run_text(sast_job)
        for cfg_name in REQUIRED_SEMGREP_RULESETS:
            if cfg_name not in sast_text:
                viols.append(_viol("github_actions", ci_rel, f"Job security-sast must run Semgrep config {cfg_name!r}"))
        if "--error" not in sast_text:
            viols.append(_viol("github_actions", ci_rel, "Job security-sast must fail closed with --error"))

    cargo_job = ci_jobs.get("security-cargo-audit")
    if isinstance(cargo_job, dict):
        rust_text = _job_run_text(cargo_job)
        if "cargo install" not in rust_text or "cargo-deny" not in rust_text:
            viols.append(_viol("github_actions", ci_rel, "Job security-cargo-audit must install cargo-deny"))
        deny_lines = [ln for ln in rust_text.splitlines() if "cargo deny" in ln]
        if not deny_lines:
            viols.append(_viol("github_actions", ci_rel, "Job security-cargo-audit must execute 'cargo deny' fail-closed"))
        elif any("|| true" in ln or "command -v cargo-deny" in ln for ln in deny_lines):
            viols.append(_viol("github_actions", ci_rel, "Job security-cargo-audit must run 'cargo deny' without skip guards"))
        else:
            for check_name in ("advisories", "bans", "licenses", "sources"):
                if not any(check_name in ln for ln in deny_lines):
                    viols.append(_viol("github_actions", ci_rel, f"Job security-cargo-audit cargo deny must check {check_name}"))

    rel_wf = ".github/workflows/release.yml"
    rel_jobs = docs.get(rel_wf, {}).get("jobs", {}) if isinstance(docs.get(rel_wf, {}).get("jobs"), dict) else {}
    for name in REQUIRED_RELEASE_PENTEST_JOBS:
        job = rel_jobs.get(name)
        if not isinstance(job, dict):
            viols.append(_viol("github_actions", rel_wf, f"Missing required release pentest job: {name}"))
        elif job.get("continue-on-error") is True:
            viols.append(_viol("github_actions", rel_wf, f"Job {name} must not set continue-on-error: true"))
    publish_job = rel_jobs.get("publish-release")
    if isinstance(publish_job, dict):
        needs = _needs_list(publish_job)
        for req_dep in ("build-linux", "build-windows") + REQUIRED_RELEASE_PENTEST_JOBS:
            if req_dep not in needs:
                viols.append(_viol("github_actions", rel_wf, f"Job publish-release must depend on {req_dep} in needs"))

    docs_wf = ".github/workflows/docs.yml"
    docs_jobs = docs.get(docs_wf, {}).get("jobs", {}) if isinstance(docs.get(docs_wf, {}).get("jobs"), dict) else {}
    build_docs = docs_jobs.get("build")
    if isinstance(build_docs, dict) and "site/security" not in _job_run_text(build_docs):
        viols.append(_viol("github_actions", docs_wf, "Job build must verify internal site/security is absent"))

    fuzz_wf = ".github/workflows/fuzz.yml"
    fuzz_jobs = docs.get(fuzz_wf, {}).get("jobs", {}) if isinstance(docs.get(fuzz_wf, {}).get("jobs"), dict) else {}
    for name in REQUIRED_FUZZ_JOBS:
        job = fuzz_jobs.get(name)
        if not isinstance(job, dict):
            viols.append(_viol("github_actions", fuzz_wf, f"Missing required fuzz job: {name}"))
        elif job.get("continue-on-error") is True:
            viols.append(_viol("github_actions", fuzz_wf, f"Job {name} must not set continue-on-error: true"))
    return viols


check_gitlab_ci = check_github_actions_ci


def check_vulnerability_exceptions(repo_root: Path) -> list[dict[str, Any]]:
    """Verify reviewed exception registry parity across audit.toml, deny.toml, and markdown."""
    viols: list[dict[str, Any]] = []
    audit_rel, root_audit_rel = "src-tauri/audit.toml", ".cargo/audit.toml"
    deny_rel, doc_rel = "src-tauri/deny.toml", "docs/security/VULNERABILITY_EXCEPTIONS.md"
    audit_path, root_audit_path = repo_root / audit_rel, repo_root / root_audit_rel
    deny_path, doc_path = repo_root / deny_rel, repo_root / doc_rel

    audit_ids: list[str] = []
    if not audit_path.is_file():
        viols.append(_viol("vuln_exceptions", audit_rel, f"Missing {audit_rel}"))
    else:
        try:
            audit_data = tomllib.loads(audit_path.read_text(encoding="utf-8"))
            raw_ids = audit_data.get("advisories", {}).get("ignore", [])
            if not isinstance(raw_ids, list) or not all(isinstance(x, str) for x in raw_ids):
                viols.append(_viol("vuln_exceptions", audit_rel, "[advisories].ignore must be a list of strings"))
            else:
                audit_ids = list(raw_ids)
        except (OSError, tomllib.TOMLDecodeError) as exc:
            viols.append(_viol("vuln_exceptions", audit_rel, f"Invalid TOML: {exc}"))

    if not root_audit_path.is_file():
        viols.append(_viol("vuln_exceptions", root_audit_rel, f"Missing {root_audit_rel}"))
    elif audit_path.is_file() and root_audit_path.read_text(encoding="utf-8") != audit_path.read_text(encoding="utf-8"):
        viols.append(_viol("vuln_exceptions", root_audit_rel, ".cargo/audit.toml must match src-tauri/audit.toml"))

    deny_ids: set[str] = set()
    if not deny_path.is_file():
        viols.append(_viol("vuln_exceptions", deny_rel, f"Missing {deny_rel}"))
    else:
        try:
            deny_data = tomllib.loads(deny_path.read_text(encoding="utf-8"))
            for item in deny_data.get("advisories", {}).get("ignore", []):
                if isinstance(item, str):
                    deny_ids.add(item)
                elif isinstance(item, dict) and isinstance(item.get("id"), str):
                    deny_ids.add(item["id"])
                    if not str(item.get("reason", "")).strip():
                        viols.append(_viol("vuln_exceptions", deny_rel, f"Exception {item['id']} missing reason"))
            if "bans" not in deny_data or "sources" not in deny_data or "licenses" not in deny_data:
                viols.append(_viol("vuln_exceptions", deny_rel, "deny.toml must define [bans], [sources], and [licenses]"))
        except (OSError, tomllib.TOMLDecodeError) as exc:
            viols.append(_viol("vuln_exceptions", deny_rel, f"Invalid TOML: {exc}"))

    doc_text = ""
    if not doc_path.is_file():
        viols.append(_viol("vuln_exceptions", doc_rel, f"Missing {doc_rel}"))
    else:
        doc_text = doc_path.read_text(encoding="utf-8", errors="replace")

    for rid in audit_ids:
        if deny_path.is_file() and rid not in deny_ids:
            viols.append(_viol("vuln_exceptions", deny_rel, f"Ignored {rid} missing from src-tauri/deny.toml"))
        if doc_text and rid not in doc_text:
            viols.append(_viol("vuln_exceptions", doc_rel, f"Ignored {rid} missing from {doc_rel}"))
    return viols
