#!/usr/bin/env python3
"""
Source File Length Gate for Embedded Flow Studio.
Enforces the <= 350 line modularity limit across TypeScript, React, Rust, and CSS files.
"""
import argparse
import os
import sys

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
TARGET_DIRS = ("src", os.path.join("src-tauri", "src"))
ALLOWED_EXTENSIONS = (".ts", ".tsx", ".rs", ".css")
SKIP_DIRS = {"node_modules", "target", "dist", ".git", ".agent-tasks"}


def count_lines(path: str) -> int:
    with open(path, "r", encoding="utf-8", errors="replace") as handle:
        return sum(1 for _ in handle)


def collect_source_files(root: str) -> list[tuple[int, str]]:
    results: list[tuple[int, str]] = []
    for rel_dir in TARGET_DIRS:
        base_dir = os.path.join(root, rel_dir)
        if not os.path.isdir(base_dir):
            continue
        for current_root, dirs, files in os.walk(base_dir):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for filename in files:
                if not filename.endswith(ALLOWED_EXTENSIONS):
                    continue
                full_path = os.path.join(current_root, filename)
                rel_path = os.path.relpath(full_path, root)
                results.append((count_lines(full_path), rel_path))
    results.sort(key=lambda item: (-item[0], item[1]))
    return results


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify source file line-count limits.")
    parser.add_argument(
        "--max-lines",
        type=int,
        default=350,
        help="Maximum allowed lines per source file (default: 350).",
    )
    args = parser.parse_args()

    files = collect_source_files(PROJECT_ROOT)
    violations = [(lines, rel) for lines, rel in files if lines > args.max_lines]

    print(f"Checked {len(files)} source files (limit: {args.max_lines} lines).")
    print("Top 10 longest source files:")
    for lines, rel in files[:10]:
        marker = " [EXCEEDS LIMIT]" if lines > args.max_lines else ""
        print(f"  {lines:4d}  {rel}{marker}")

    if violations:
        print(
            f"\nFAIL: {len(violations)} file(s) exceed the {args.max_lines}-line limit:",
            file=sys.stderr,
        )
        for lines, rel in violations:
            print(f"  - {rel}: {lines} lines (+{lines - args.max_lines})", file=sys.stderr)
        return 1

    print("PASS: All checked source files are within the line limit.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
