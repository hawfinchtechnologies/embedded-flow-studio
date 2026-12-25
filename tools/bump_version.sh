#!/usr/bin/env bash
set -euo pipefail

# tools/bump_version.sh - Semantic version bumper for Embedded Flow Studio
# Usage: ./tools/bump_version.sh [patch|minor|major]

BUMP_TYPE="${1:-patch}"
VERSION_FILE="VERSION"

if [ ! -f "$VERSION_FILE" ]; then
    echo "0.1.0" > "$VERSION_FILE"
fi

CURRENT_VERSION=$(tr -d '[:space:]' < "$VERSION_FILE")
IFS='.' read -r MAJOR MINOR PATCH <<< "$CURRENT_VERSION"

case "$BUMP_TYPE" in
    major)
        MAJOR=$((MAJOR + 1))
        MINOR=0
        PATCH=0
        ;;
    minor)
        MINOR=$((MINOR + 1))
        PATCH=0
        ;;
    patch)
        PATCH=$((PATCH + 1))
        ;;
    *)
        echo "Error: Unknown bump type '$BUMP_TYPE'. Use patch, minor, or major." >&2
        exit 1
        ;;
esac

NEW_VERSION="${MAJOR}.${MINOR}.${PATCH}"
echo "$NEW_VERSION" > "$VERSION_FILE"

python3 - "$NEW_VERSION" <<'PY'
import json
import os
import re
import sys

new_version = sys.argv[1]


def sync_json_version(path: str, sync_root_pkg: bool = False) -> None:
    if not os.path.isfile(path):
        return
    with open(path, "r", encoding="utf-8") as fh:
        data = json.load(fh)
    if "version" in data:
        data["version"] = new_version
    if sync_root_pkg:
        packages = data.get("packages")
        if isinstance(packages, dict) and isinstance(packages.get(""), dict):
            packages[""]["version"] = new_version
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(data, fh, indent=2)
        fh.write("\n")


sync_json_version("package.json")
sync_json_version("package-lock.json", sync_root_pkg=True)
sync_json_version("src-tauri/tauri.conf.json")

cargo_toml = "src-tauri/Cargo.toml"
if os.path.isfile(cargo_toml):
    with open(cargo_toml, "r", encoding="utf-8") as fh:
        content = fh.read()
    updated = re.sub(
        r'(?m)^version = "[^"]+"',
        f'version = "{new_version}"',
        content,
        count=1,
    )
    with open(cargo_toml, "w", encoding="utf-8") as fh:
        fh.write(updated)

cargo_lock = "src-tauri/Cargo.lock"
if os.path.isfile(cargo_lock):
    with open(cargo_lock, "r", encoding="utf-8") as fh:
        content = fh.read()
    updated = re.sub(
        r'(\[\[package\]\]\nname = "embedded-studio"\nversion = ")[^"]+(")',
        rf'\g<1>{new_version}\2',
        content,
        count=1,
    )
    with open(cargo_lock, "w", encoding="utf-8") as fh:
        fh.write(updated)
PY

echo "Version bumped: ${CURRENT_VERSION} -> ${NEW_VERSION}"
