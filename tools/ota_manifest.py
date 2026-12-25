#!/usr/bin/env python3
"""Tauri v2 OTA manifest (`latest.json`) builder with strict Minisign keynum verification."""

from __future__ import annotations

import base64
import binascii
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

MINISIGN_PUBKEY_LEN = 42
MINISIGN_SIG_MIN_LEN = 74
MINISIGN_GLOBAL_SIG_LEN = 64

PLATFORM_KEYS_BY_BUNDLE: dict[str, tuple[str, ...]] = {
    "msi": ("windows-x86_64", "windows-x86_64-msi"),
    "deb": ("linux-x86_64", "linux-x86_64-deb"),
    "rpm": ("linux-x86_64-rpm",),
}


class OtaManifestError(Exception):
    """Raised when OTA signatures, public key, or manifest inputs fail validation."""


def _b64decode_strict(raw: str, label: str) -> bytes:
    try:
        return base64.b64decode(raw.strip(), validate=True)
    except (binascii.Error, ValueError) as exc:
        raise OtaManifestError(f"{label} is not valid base64: {exc}") from exc


def extract_pubkey_keynum(tauri_conf_path: Path) -> bytes:
    """Decode plugins.updater.pubkey from tauri.conf.json and return its 8-byte Ed25519 keynum."""
    if not tauri_conf_path.is_file():
        raise OtaManifestError(f"Missing Tauri config file: {tauri_conf_path}")
    try:
        cfg = json.loads(tauri_conf_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise OtaManifestError(f"Invalid JSON in {tauri_conf_path}: {exc}") from exc

    pubkey = cfg.get("plugins", {}).get("updater", {}).get("pubkey")
    if not isinstance(pubkey, str) or not pubkey.strip():
        raise OtaManifestError(f"plugins.updater.pubkey is missing or empty in {tauri_conf_path}")

    try:
        box_text = _b64decode_strict(pubkey, "plugins.updater.pubkey").decode("utf-8")
    except UnicodeDecodeError as exc:
        raise OtaManifestError(f"plugins.updater.pubkey decoded bytes are not UTF-8: {exc}") from exc

    lines = [ln.strip() for ln in box_text.splitlines() if ln.strip()]
    if len(lines) < 2 or not lines[0].startswith("untrusted comment:"):
        raise OtaManifestError("plugins.updater.pubkey is not a valid Minisign public key box")

    key_bytes = _b64decode_strict(lines[1], "plugins.updater.pubkey inner key")
    if len(key_bytes) != MINISIGN_PUBKEY_LEN or key_bytes[:2] not in (b"Ed", b"ED"):
        raise OtaManifestError(
            f"plugins.updater.pubkey inner key must be 42-byte Ed25519 ('Ed'/'ED'), got {len(key_bytes)} bytes"
        )
    return key_bytes[2:10]


def validate_minisign_signature(sig_b64: str, expected_keynum: bytes, label: str) -> str:
    """Validate a Tauri .sig base64 Minisign box and enforce exact keynum parity."""
    clean = sig_b64.strip()
    if not clean:
        raise OtaManifestError(f"{label} is empty")
    try:
        box_text = _b64decode_strict(clean, label).decode("utf-8")
    except UnicodeDecodeError as exc:
        raise OtaManifestError(f"{label} decoded bytes are not valid UTF-8: {exc}") from exc

    lines = [ln.strip() for ln in box_text.splitlines() if ln.strip()]
    if len(lines) < 4:
        raise OtaManifestError(f"{label} must contain 4 Minisign lines (got {len(lines)})")
    if not lines[0].startswith("untrusted comment:"):
        raise OtaManifestError(f"{label} missing 'untrusted comment:' header")
    if not lines[2].startswith("trusted comment:"):
        raise OtaManifestError(f"{label} missing 'trusted comment:' line")

    sig_bytes = _b64decode_strict(lines[1], f"{label} signature line")
    if len(sig_bytes) != MINISIGN_SIG_MIN_LEN or sig_bytes[:2] not in (b"Ed", b"ED"):
        raise OtaManifestError(
            f"{label} signature payload must be 74-byte Minisign Ed25519 ('Ed'/'ED'), got {len(sig_bytes)} bytes"
        )

    global_sig = _b64decode_strict(lines[3], f"{label} global signature")
    if len(global_sig) != MINISIGN_GLOBAL_SIG_LEN:
        raise OtaManifestError(
            f"{label} global signature must be 64 bytes, got {len(global_sig)} bytes"
        )

    sig_keynum = sig_bytes[2:10]
    if sig_keynum != expected_keynum:
        raise OtaManifestError(
            f"{label} keynum mismatch: signature keynum {sig_keynum[::-1].hex().upper()} "
            f"!= tauri.conf.json pubkey keynum {expected_keynum[::-1].hex().upper()}"
        )
    return clean


def discover_signature_file(bundle_path: Path) -> Path | None:
    """Return the adjacent `<bundle_path>.sig` file if present."""
    candidate = Path(f"{bundle_path}.sig")
    return candidate if candidate.is_file() else None


def build_ota_manifest(
    *,
    version: str,
    notes: str,
    staged: list[dict[str, Any]],
    found_bundles: dict[str, Path],
    tauri_conf: Path,
    base_url: str,
    pub_date: str | None = None,
    flat_urls: bool = False,
) -> dict[str, Any]:
    """Validate all bundle `.sig` files and construct a Tauri v2 updater manifest."""
    clean_base = base_url.strip().rstrip("/")
    if not clean_base.startswith("https://"):
        raise OtaManifestError(f"OTA base_url must use https://, got {base_url!r}")

    expected_keynum = extract_pubkey_keynum(tauri_conf)
    staged_by_key = {item["key"]: item for item in staged}
    platforms: dict[str, dict[str, str]] = {}

    for bundle_key, target_keys in PLATFORM_KEYS_BY_BUNDLE.items():
        if bundle_key not in found_bundles or bundle_key not in staged_by_key:
            raise OtaManifestError(f"Missing required bundle '{bundle_key}' for OTA manifest generation")
        src_bundle = found_bundles[bundle_key]
        sig_path = discover_signature_file(src_bundle)
        if sig_path is None:
            raise OtaManifestError(f"Missing Minisign signature file: {src_bundle}.sig")
        sig_text = sig_path.read_text(encoding="utf-8")
        verified_sig = validate_minisign_signature(sig_text, expected_keynum, str(sig_path))
        asset_rel = staged_by_key[bundle_key]["filename"] if flat_urls else staged_by_key[bundle_key]["path"]
        download_url = f"{clean_base}/{asset_rel}"
        for target_key in target_keys:
            platforms[target_key] = {
                "signature": verified_sig,
                "url": download_url,
            }

    timestamp = pub_date or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return {
        "version": version,
        "notes": notes.strip(),
        "pub_date": timestamp,
        "platforms": platforms,
    }


def write_ota_manifest(manifest: dict[str, Any], out_path: Path) -> None:
    """Write formatted Tauri v2 OTA manifest JSON to disk."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
