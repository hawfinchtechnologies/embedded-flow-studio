#!/usr/bin/env python3
"""Pure-Python ELF64 and PE32/PE32+ binary hardening verifier for Linux & Windows artifacts."""
from __future__ import annotations

import argparse
import glob
import io
import json
import shutil
import subprocess
import sys
import tarfile
import zipfile
from pathlib import Path
from typing import Any

_TOOLS_DIR = str(Path(__file__).resolve().parent)
if _TOOLS_DIR not in sys.path:
    sys.path.insert(0, _TOOLS_DIR)

from binary_hardening_parsers import (  # noqa: E402, F401
    DF_1_NOW,
    DF_BIND_NOW,
    DLLCHAR_DYNAMIC_BASE,
    DLLCHAR_GUARD_CF,
    DLLCHAR_HIGH_ENTROPY_VA,
    DLLCHAR_NX_COMPAT,
    DT_BIND_NOW,
    DT_FLAGS,
    DT_FLAGS_1,
    DT_NULL,
    DT_RPATH,
    DT_RUNPATH,
    DT_STRTAB,
    ELFCLASS64,
    ELF_MAGIC,
    ET_DYN,
    PE_MAGIC_32,
    PE_MAGIC_32PLUS,
    PF_X,
    PT_DYNAMIC,
    PT_GNU_RELRO,
    PT_GNU_STACK,
    PT_LOAD,
    analyze_elf_bytes,
    analyze_pe_bytes,
)


def _fail_rec(target: str, fmt: str, msg: str) -> dict[str, Any]:
    return {"target": target, "format": fmt, "enforced": True, "passed": False, "violations": [msg], "telemetry": {}}


def _inspect_tar_stream(tf: tarfile.TarFile, source_label: str) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    for member in tf.getmembers():
        if not member.isfile() or member.size < 64:
            continue
        base = Path(member.name).name
        if base.endswith(".so") or ".so." in base:
            continue
        fobj = tf.extractfile(member)
        if fobj is None:
            continue
        head = fobj.read(4)
        if head != ELF_MAGIC:
            continue
        raw = head + fobj.read()
        results.append(analyze_elf_bytes(raw, f"{source_label}:{member.name}", enforce=True))
    return results


def extract_deb_data_tar(deb_path: Path) -> tuple[bytes, str]:
    raw = deb_path.read_bytes()
    if not raw.startswith(b"!<arch>\n"):
        raise ValueError(f"{deb_path} is not a valid ar/.deb archive")
    pos = 8
    while pos + 60 <= len(raw):
        hdr = raw[pos : pos + 60]
        if hdr[58:60] != b"`\n":
            raise ValueError(f"Corrupt ar member header in {deb_path} at offset {pos}")
        name = hdr[:16].decode("ascii", errors="replace").strip().rstrip("/")
        size = int(hdr[48:58].decode("ascii", errors="replace").strip())
        pos += 60
        body = raw[pos : pos + size]
        pos += size + (size % 2)
        if name.startswith("data.tar"):
            return body, name
    raise ValueError(f"No data.tar* member found inside {deb_path}")


def read_deb_tar_bytes(deb_path: Path) -> bytes:
    data_bytes, data_name = extract_deb_data_tar(deb_path)
    if data_name.endswith(".zst"):
        if shutil.which("dpkg-deb"):
            proc = subprocess.run(["dpkg-deb", "--fsys-tarfile", str(deb_path)], capture_output=True, check=False)
            if proc.returncode != 0:
                raise RuntimeError(f"dpkg-deb failed: {proc.stderr.decode('utf-8', 'replace').strip()}")
            return proc.stdout
        if shutil.which("zstd"):
            proc = subprocess.run(["zstd", "-dc"], input=data_bytes, capture_output=True, check=False)
            if proc.returncode != 0:
                raise RuntimeError("zstd decompression failed")
            return proc.stdout
        raise RuntimeError("data.tar.zst requires dpkg-deb or zstd")
    return data_bytes


def inspect_tar_archive(path: Path) -> list[dict[str, Any]]:
    if not path.is_file():
        return [_fail_rec(str(path), "TAR", f"Missing archive: {path}")]
    with tarfile.open(path, "r:*") as tf:
        results = _inspect_tar_stream(tf, path.name)
    if not results:
        results.append(_fail_rec(str(path), "TAR", "No first-party ELF binary found in archive"))
    return results


def inspect_deb_archive(path: Path) -> list[dict[str, Any]]:
    if not path.is_file():
        return [_fail_rec(str(path), "DEB", f"Missing .deb package: {path}")]
    try:
        data_bytes = read_deb_tar_bytes(path)
    except Exception as exc:
        return [_fail_rec(str(path), "DEB", str(exc))]

    with tarfile.open(fileobj=io.BytesIO(data_bytes), mode="r:*") as tf:
        results = _inspect_tar_stream(tf, path.name)
    if not results:
        results.append(_fail_rec(str(path), "DEB", "No first-party ELF binary found in .deb"))
    return results


def inspect_zip_archive(path: Path) -> list[dict[str, Any]]:
    if not path.is_file():
        return [_fail_rec(str(path), "ZIP", f"Missing ZIP archive: {path}")]
    results: list[dict[str, Any]] = []
    with zipfile.ZipFile(path, "r") as zf:
        for info in zf.infolist():
            if info.is_dir() or not info.filename.lower().endswith(".exe"):
                continue
            results.append(analyze_pe_bytes(zf.read(info.filename), f"{path.name}:{info.filename}", enforce=True))
    if not results:
        results.append(_fail_rec(str(path), "ZIP", "No first-party .exe binary found in ZIP"))
    return results


def _expand_globs(patterns: list[str], kind: str) -> tuple[list[Path], list[dict[str, Any]]]:
    paths: list[Path] = []
    errors: list[dict[str, Any]] = []
    for pat in patterns:
        matches = sorted(Path(p) for p in glob.glob(pat))
        if not matches:
            errors.append(_fail_rec(pat, kind, f"No files matched glob: {pat}"))
        else:
            paths.extend(matches)
    return paths, errors


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Verify ELF64 and PE32/PE32+ binary hardening mitigations.")
    parser.add_argument("--elf", action="append", default=[], type=Path)
    parser.add_argument("--tar", action="append", default=[], type=Path)
    parser.add_argument("--deb", action="append", default=[], type=Path)
    parser.add_argument("--deb-glob", action="append", default=[], type=str)
    parser.add_argument("--pe", action="append", default=[], type=Path)
    parser.add_argument("--pe-glob", action="append", default=[], type=str)
    parser.add_argument("--zip", action="append", default=[], type=Path)
    parser.add_argument("--zip-glob", action="append", default=[], type=str)
    parser.add_argument("--json-out", type=Path, default=None)
    args = parser.parse_args(argv)

    results: list[dict[str, Any]] = []
    for p in args.elf:
        results.append(analyze_elf_bytes(p.read_bytes(), str(p)) if p.is_file() else _fail_rec(str(p), "ELF64", f"Missing ELF file: {p}"))
    for p in args.tar:
        results.extend(inspect_tar_archive(p))
    deb_glob_paths, deb_errs = _expand_globs(args.deb_glob, "DEB")
    results.extend(deb_errs)
    for p in list(args.deb) + deb_glob_paths:
        results.extend(inspect_deb_archive(p))
    pe_glob_paths, pe_errs = _expand_globs(args.pe_glob, "PE")
    results.extend(pe_errs)
    for p in list(args.pe) + pe_glob_paths:
        results.append(analyze_pe_bytes(p.read_bytes(), str(p)) if p.is_file() else _fail_rec(str(p), "PE", f"Missing PE file: {p}"))
    zip_glob_paths, zip_errs = _expand_globs(args.zip_glob, "ZIP")
    results.extend(zip_errs)
    for p in list(args.zip) + zip_glob_paths:
        results.extend(inspect_zip_archive(p))

    if not results:
        results.append(_fail_rec("cli", "NONE", "No binary targets specified"))

    failed = [r for r in results if not r["passed"]]
    report = {"passed": not failed, "total_checked": len(results), "failed_count": len(failed), "results": results}
    if args.json_out is not None:
        args.json_out.parent.mkdir(parents=True, exist_ok=True)
        args.json_out.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

    if report["passed"]:
        print(f"Binary hardening verification PASSED ({len(results)} binary target(s) checked, 0 failures).")
        return 0
    print(f"Binary hardening verification FAILED ({len(failed)}/{len(results)} failed):")
    for r in failed:
        print(f"  - [{r['format']}] {r['target']}: {'; '.join(r['violations'])}")
    return 1


if __name__ == "__main__":
    sys.exit(main())
