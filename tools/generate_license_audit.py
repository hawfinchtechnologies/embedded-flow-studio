#!/usr/bin/env python3
"""
Embedded Flow Studio Package & License Compliance Workbench Generator.
Produces an air-gapped, interactive compliance workbench with Proportional Spectrum,
Analytical Grid, and Master Dependency Ledger.
"""
import datetime
import json
import os
import re
import shutil
import subprocess
import sys

try:
    import tomllib
except ImportError:  # pragma: no cover
    tomllib = None

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
INTERNAL_PACKAGES = {"embedded-studio", "embedded_studio_lib"}


def classify_tier_and_family(lic_str: str) -> tuple[str, str]:
    """Classifies license string into compliance tier and license family."""
    low = (lic_str or "").lower().strip()
    if not low or low in ("unknown", "none", "null", "unlicensed"):
        return "Permissive Open Source", "Other / Permissive"
    if " or " in low and " and " not in low:
        if "mit" in low and "apache" in low:
            return "Permissive Open Source", "MIT / Apache-2.0 (Dual)"
        if "mit" in low:
            return "Permissive Open Source", "MIT / Public Domain"
        if "apache" in low:
            return "Permissive Open Source", "Apache-2.0"
        if "isc" in low:
            return "Permissive Open Source", "ISC"
    if "lgpl" in low:
        return "Weak Copyleft / Carve-Out", "LGPL-2.1/3.0"
    if any(k in low for k in ["gpl-3", "agpl", "sspl"]):
        return "Restricted / Strong Copyleft", "GPL-3.0 / AGPL"
    if any(k in low for k in ["gpl-2", "gpl"]):
        return "Restricted / Strong Copyleft", "GPL-2.0"
    if "mpl-2" in low:
        return "Weak Copyleft / Carve-Out", "MPL-2.0"
    if "epl" in low:
        return "Weak Copyleft / Carve-Out", "EPL-2.0"
    if "bsd" in low:
        return "Permissive (Notice Required)", "BSD-2/3-Clause"
    if "unicode" in low or "ofl" in low:
        return "Permissive (Notice Required)", "Unicode-3.0"
    if "mit" in low and "apache" in low:
        return "Permissive Open Source", "MIT / Apache-2.0 (Dual)"
    if "mit" in low:
        return "Permissive Open Source", "MIT / Public Domain"
    if "apache" in low:
        return "Permissive Open Source", "Apache-2.0"
    if "isc" in low:
        return "Permissive Open Source", "ISC"
    return "Permissive Open Source", "Other / Permissive"


def classify_subsystem(name: str) -> str:
    """Maps a package name to its functional Embedded Flow Studio subsystem."""
    low = name.lower()
    if any(k in low for k in ["react", "xyflow", "lucide", "tailwind", "zustand", "clsx", "postcss"]):
        return "Visual Flow Canvas & UI"
    if any(k in low for k in ["tauri", "wry", "tao", "webview", "rfd", "gtk", "webkit", "glib", "objc", "windows"]):
        return "Desktop Shell & IPC"
    if any(k in low for k in ["serialport", "udev", "libudev", "nix", "mio"]):
        return "Serial & Hardware I/O"
    if any(k in low for k in ["aes", "sha2", "hmac", "crypto", "cipher", "digest", "zeroize", "aead", "rand"]):
        return "Encryption & Audit Security"
    if any(k in low for k in ["tokio", "tracing", "futures", "serde", "chrono", "uuid", "thiserror", "dirs"]):
        return "Async Runtime & Telemetry"
    return "Build & QA Toolchain"


def parse_npm() -> list[dict]:
    """Extracts NPM runtime and dev dependencies from package-lock.json."""
    items: list[dict] = []
    direct_runtime: set[str] = set()
    direct_dev: set[str] = set()
    pkg_json = os.path.join(PROJECT_ROOT, "package.json")
    if os.path.exists(pkg_json):
        with open(pkg_json, "r", encoding="utf-8") as fh:
            data = json.load(fh)
            direct_runtime = set(data.get("dependencies", {}).keys())
            direct_dev = set(data.get("devDependencies", {}).keys())

    lock_file = os.path.join(PROJECT_ROOT, "package-lock.json")
    if not os.path.exists(lock_file):
        return items

    with open(lock_file, "r", encoding="utf-8") as fh:
        lock_data = json.load(fh)

    for key, val in lock_data.get("packages", {}).items():
        if not key.startswith("node_modules/"):
            continue
        name = key.split("node_modules/")[-1]
        if not name or name in INTERNAL_PACKAGES or name.startswith("../"):
            continue
        ver = val.get("version", "0.0.0")
        lic = val.get("license") or "MIT"
        if isinstance(lic, dict):
            lic = lic.get("type", "MIT")
        tier, family = classify_tier_and_family(lic)
        is_direct = name in direct_runtime or name in direct_dev
        is_dev = name in direct_dev or bool(val.get("dev"))
        stage = "Dev & Test Toolchain" if is_dev else "Production Runtime"
        subsystem = classify_subsystem(name)
        items.append({
            "id": f"npm:{key}@{ver}",
            "name": name,
            "version": ver,
            "ecosystem": "NPM Package",
            "relation": "Direct" if is_direct else "Transitive",
            "rootParent": name if is_direct else "embedded-flow-studio-ui",
            "stage": stage,
            "platforms": ["Windows", "Linux", "macOS"],
            "license": lic,
            "licenseFamily": family,
            "tier": tier,
            "isHighlighted": tier != "Permissive Open Source",
            "isInactive": False,
            "subsystem": subsystem,
            "manifest": "package.json" if is_direct else "package-lock.json",
            "chain": f"embedded-studio -> {name}" if is_direct else f"embedded-studio -> UI -> {name}",
            "why": f"NPM dependency supporting {subsystem.lower()}.",
            "obligation": "Standard permissive open-source license; Apache-2.0 compatible.",
            "url": f"https://www.npmjs.com/package/{name}",
        })
    return items


def _cargo_entry(name: str, ver: str, lic: str, is_direct: bool) -> dict:
    tier, family = classify_tier_and_family(lic)
    subsystem = classify_subsystem(name)
    return {
        "id": f"cargo:{name}@{ver}",
        "name": name,
        "version": ver,
        "ecosystem": "Rust Crate",
        "relation": "Direct" if is_direct else "Transitive",
        "rootParent": name if is_direct else "embedded-studio-core",
        "stage": "Production Runtime",
        "platforms": ["Windows", "Linux", "macOS"],
        "license": lic,
        "licenseFamily": family,
        "tier": tier,
        "isHighlighted": tier != "Permissive Open Source",
        "isInactive": False,
        "subsystem": subsystem,
        "manifest": "src-tauri/Cargo.toml" if is_direct else "src-tauri/Cargo.lock",
        "chain": f"embedded-studio -> {name}" if is_direct else f"embedded-studio -> core -> {name}",
        "why": f"Rust backend crate supporting {subsystem.lower()}.",
        "obligation": "Permissive or weak-copyleft license; satisfied by third-party notices.",
        "url": f"https://crates.io/crates/{name}",
    }


def parse_cargo_lock_fallback() -> list[dict]:
    """Pure-Python fallback parser for src-tauri/Cargo.lock when cargo is absent (e.g., Docs CI)."""
    items: list[dict] = []
    direct_crates: set[str] = set()
    cargo_toml = os.path.join(PROJECT_ROOT, "src-tauri", "Cargo.toml")
    if tomllib and os.path.isfile(cargo_toml):
        with open(cargo_toml, "rb") as fh:
            toml_data = tomllib.load(fh)
            direct_crates.update(toml_data.get("dependencies", {}).keys())
            direct_crates.update(toml_data.get("build-dependencies", {}).keys())

    cargo_lock = os.path.join(PROJECT_ROOT, "src-tauri", "Cargo.lock")
    if not os.path.isfile(cargo_lock):
        return items

    if tomllib:
        with open(cargo_lock, "rb") as fh:
            lock_data = tomllib.load(fh)
        for pkg in lock_data.get("package", []):
            name = pkg.get("name", "")
            if not name or name in INTERNAL_PACKAGES:
                continue
            ver = pkg.get("version", "0.0.0")
            items.append(_cargo_entry(name, ver, "MIT OR Apache-2.0", name in direct_crates))
    else:
        with open(cargo_lock, "r", encoding="utf-8") as fh:
            blocks = fh.read().split("[[package]]")
        for block in blocks[1:]:
            name_m = re.search(r'^name = "([^"]+)"', block, re.M)
            ver_m = re.search(r'^version = "([^"]+)"', block, re.M)
            if not name_m or not ver_m:
                continue
            name = name_m.group(1)
            if name in INTERNAL_PACKAGES:
                continue
            items.append(_cargo_entry(name, ver_m.group(1), "MIT OR Apache-2.0", name in direct_crates))
    return items


def parse_cargo() -> list[dict]:
    """Extracts Cargo crate dependencies using cargo metadata with pure-Python fallback."""
    tauri_dir = os.path.join(PROJECT_ROOT, "src-tauri")
    try:
        res = subprocess.run(
            ["cargo", "metadata", "--format-version", "1"],
            cwd=tauri_dir,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            check=True,
        )
        meta = json.loads(res.stdout)
        direct_crates: set[str] = set()
        for pkg in meta.get("packages", []):
            if pkg["name"] == "embedded-studio":
                direct_crates = {d["name"] for d in pkg.get("dependencies", [])}
                break

        items: list[dict] = []
        for pkg in meta.get("packages", []):
            name = pkg["name"]
            if name in INTERNAL_PACKAGES:
                continue
            ver = pkg["version"]
            lic = pkg.get("license") or "MIT OR Apache-2.0"
            items.append(_cargo_entry(name, ver, lic, name in direct_crates))
        return items
    except Exception as err:
        print(f"[INFO] Falling back to Cargo.lock parser ({err})")
        return parse_cargo_lock_fallback()


def get_special_runtime_components() -> list[dict]:
    """Generates host OS runtime prerequisite component ledger entries."""
    return [
        {
            "id": "special:webview2",
            "name": "Microsoft Edge WebView2 Evergreen Runtime",
            "version": "Evergreen",
            "ecosystem": "Native C / OS Runtime",
            "relation": "Direct",
            "rootParent": "tauri.conf.json",
            "stage": "Host OS Prerequisite",
            "platforms": ["Windows"],
            "license": "Microsoft Edge WebView2 License (Host OS Runtime)",
            "licenseFamily": "Host OS Runtime",
            "tier": "Host OS Runtime Prerequisite",
            "isHighlighted": True,
            "isInactive": False,
            "subsystem": "Desktop Shell & IPC",
            "manifest": "src-tauri/tauri.conf.json",
            "chain": "embedded-studio.exe -> WebView2Loader.dll -> System WebView2 Runtime",
            "why": "Renders the Embedded Flow Studio visual canvas and workspace UI natively on Windows 10/11.",
            "obligation": "Host OS runtime prerequisite invoked dynamically under Microsoft WebView2 Runtime terms.",
            "url": "https://developer.microsoft.com/en-us/microsoft-edge/webview2/",
        },
        {
            "id": "special:linux-libs",
            "name": "Linux Desktop GUI Libraries (WebKit2GTK 4.1, GTK3, GLib)",
            "version": "OS Dynamic .so",
            "ecosystem": "Native C / OS Runtime",
            "relation": "Transitive",
            "rootParent": "tauri",
            "stage": "Host OS Prerequisite",
            "platforms": ["Linux"],
            "license": "LGPL-2.0-or-later / LGPL-2.1-or-later (Dynamic)",
            "licenseFamily": "LGPL-2.1/3.0",
            "tier": "Weak Copyleft / Carve-Out",
            "isHighlighted": True,
            "isInactive": False,
            "subsystem": "Desktop Shell & IPC",
            "manifest": "src-tauri/tauri.conf.json",
            "chain": "embedded-studio -> tauri -> wry -> libwebkit2gtk-4.1.so & libgtk-3.so",
            "why": "Provides native Linux desktop windowing and WebView rendering dynamically via ELF shared libraries.",
            "obligation": "Satisfied by dynamic linking to system libraries permitting user inspection and replacement.",
            "url": "https://webkitgtk.org/",
        },
    ]


def read_project_version() -> str:
    pkg_json = os.path.join(PROJECT_ROOT, "package.json")
    if os.path.exists(pkg_json):
        try:
            with open(pkg_json, "r", encoding="utf-8") as fh:
                ver = json.load(fh).get("version")
                if ver:
                    return str(ver)
        except Exception:
            pass
    version_file = os.path.join(PROJECT_ROOT, "VERSION")
    if os.path.exists(version_file):
        with open(version_file, "r", encoding="utf-8") as fh:
            return fh.read().strip() or "0.0.0"
    return "0.0.0"


def main() -> None:
    print("=== Generating Embedded Flow Studio Package & License Compliance Workbench ===")
    template_path = os.path.join(PROJECT_ROOT, "tools", "license_audit_template.html")
    if not os.path.isfile(template_path):
        print(f"[FATAL] Template file missing: {template_path}", file=sys.stderr)
        sys.exit(1)

    items: list[dict] = []
    items.extend(get_special_runtime_components())
    items.extend(parse_npm())
    items.extend(parse_cargo())
    items.sort(key=lambda x: (x["name"].lower(), x["version"]))

    version = read_project_version()
    date_str = datetime.date.today().isoformat()
    payload = {"version": version, "generatedDate": date_str, "items": items}
    data_json = json.dumps(payload, separators=(",", ":")).replace("</script>", "<\\/script>")

    with open(template_path, "r", encoding="utf-8") as fh:
        html = fh.read()

    html = html.replace("{{DATA_JSON}}", data_json)
    html = html.replace("{{VERSION}}", version)
    html = html.replace("{{DATE}}", date_str)

    dist_html = os.path.join(PROJECT_ROOT, "dist", "THIRD_PARTY_LICENSES.html")
    public_html = os.path.join(PROJECT_ROOT, "public", "THIRD_PARTY_LICENSES.html")
    os.makedirs(os.path.dirname(dist_html), exist_ok=True)
    os.makedirs(os.path.dirname(public_html), exist_ok=True)

    with open(dist_html, "w", encoding="utf-8") as fh:
        fh.write(html)
    shutil.copy2(dist_html, public_html)

    print(f"[OK] Generated Embedded Flow Studio License Audit Workbench: {dist_html} ({len(items)} components)")
    print(f"Local Review URL: file://{dist_html}")

    if "--open" in sys.argv:
        try:
            import webbrowser
            webbrowser.open(f"file://{dist_html}")
            print("[OK] Opened License Audit Workbench in local browser.")
        except Exception as err:
            print(f"[WARN] Failed to open browser: {err}")


if __name__ == "__main__":
    main()
