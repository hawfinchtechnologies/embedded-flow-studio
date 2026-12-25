#!/usr/bin/env bash
set -euo pipefail

# Time-boxed cargo-fuzz runner for Embedded Flow Studio's untrusted-input parser targets.
# Usage:
#   bash tools/run_fuzz_smoke.sh [--list] [--dry-run] [--time <secs>] [--rss-mb <mb>] [--artifacts-dir <dir>] [--fuzz-dir <dir>]

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
FUZZ_DIR="${REPO_ROOT}/src-tauri/fuzz"

LIST_ONLY=0
DRY_RUN=0
FUZZ_TIME="${FUZZ_TIME_SECS:-30}"
RSS_LIMIT_MB="2048"
ARTIFACTS_DIR="fuzz-artifacts"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --list)
      LIST_ONLY=1
      shift
      ;;
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    --time)
      FUZZ_TIME="${2:?--time requires seconds}"
      shift 2
      ;;
    --rss-mb)
      RSS_LIMIT_MB="${2:?--rss-mb requires megabytes}"
      shift 2
      ;;
    --artifacts-dir)
      ARTIFACTS_DIR="${2:?--artifacts-dir requires a path}"
      shift 2
      ;;
    --fuzz-dir)
      FUZZ_DIR="${2:?--fuzz-dir requires a directory}"
      shift 2
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 2
      ;;
  esac
done

if ! [[ "${FUZZ_TIME}" =~ ^[1-9][0-9]*$ ]]; then
  echo "Invalid --time value: '${FUZZ_TIME}' (expected positive integer seconds)" >&2
  exit 2
fi
if ! [[ "${RSS_LIMIT_MB}" =~ ^[1-9][0-9]*$ ]]; then
  echo "Invalid --rss-mb value: '${RSS_LIMIT_MB}' (expected positive integer MB)" >&2
  exit 2
fi

if [[ ! -f "${FUZZ_DIR}/Cargo.toml" ]]; then
  echo "Missing fuzz workspace manifest: ${FUZZ_DIR}/Cargo.toml" >&2
  exit 1
fi

mapfile -t FUZZ_TARGETS < <(python3 - "${FUZZ_DIR}/Cargo.toml" <<'PY'
import sys, tomllib
data = tomllib.loads(open(sys.argv[1], "rb").read().decode("utf-8"))
for entry in data.get("bin", []):
    name = entry.get("name")
    if isinstance(name, str) and name.strip():
        print(name.strip())
PY
)

if [[ "${#FUZZ_TARGETS[@]}" -eq 0 ]]; then
  echo "No [[bin]] fuzz targets found in ${FUZZ_DIR}/Cargo.toml" >&2
  exit 1
fi

if [[ "${LIST_ONLY}" -eq 1 ]]; then
  for target in "${FUZZ_TARGETS[@]}"; do
    printf '%s\n' "${target}"
  done
  exit 0
fi

if [[ -n "${CARGO_HOME:-}" && -d "${CARGO_HOME}/bin" ]]; then
  export PATH="${CARGO_HOME}/bin:${PATH}"
fi

CARGO_TOOLCHAIN_ARGS=()
if command -v rustc >/dev/null 2>&1 && rustc --version 2>/dev/null | grep -qi "nightly"; then
  CARGO_TOOLCHAIN_ARGS=()
else
  CARGO_TOOLCHAIN_ARGS=("+nightly")
fi

case "${ARTIFACTS_DIR}" in
  /*) ARTIFACTS_DIR_ABS="${ARTIFACTS_DIR}" ;;
  *)  ARTIFACTS_DIR_ABS="$(pwd)/${ARTIFACTS_DIR}" ;;
esac

if [[ "${DRY_RUN}" -eq 1 ]]; then
  for target in "${FUZZ_TARGETS[@]}"; do
    printf 'cargo%s fuzz run --fuzz-dir %s %s %s/corpus/%s -- -max_total_time=%s -rss_limit_mb=%s -print_final_stats=1 -artifact_prefix=%s/%s/ > %s/%s/%s.log 2>&1\n' \
      "${CARGO_TOOLCHAIN_ARGS[*]:+ ${CARGO_TOOLCHAIN_ARGS[*]}}" \
      "${FUZZ_DIR}" "${target}" "${FUZZ_DIR}" "${target}" "${FUZZ_TIME}" "${RSS_LIMIT_MB}" "${ARTIFACTS_DIR_ABS}" "${target}" "${ARTIFACTS_DIR_ABS}" "${target}" "${target}"
  done
  exit 0
fi

if ! command -v cargo >/dev/null 2>&1; then
  echo "cargo is not installed or not in PATH" >&2
  exit 1
fi

mkdir -p "${ARTIFACTS_DIR_ABS}"
FAILED_TARGETS=()

for target in "${FUZZ_TARGETS[@]}"; do
  CORPUS_DIR="${FUZZ_DIR}/corpus/${target}"
  TARGET_ART_DIR="${ARTIFACTS_DIR_ABS}/${target}"
  TARGET_LOG="${TARGET_ART_DIR}/${target}.log"
  mkdir -p "${CORPUS_DIR}" "${TARGET_ART_DIR}"
  rm -f "${TARGET_LOG}" "${TARGET_LOG}.gz" "${TARGET_ART_DIR}/result.json"

  echo "=== Running cargo-fuzz target: ${target} (time=${FUZZ_TIME}s, rss=${RSS_LIMIT_MB}MB) ==="
  START_TS="$(date +%s)"
  set +e
  (
    cd "${REPO_ROOT}/src-tauri"
    cargo "${CARGO_TOOLCHAIN_ARGS[@]}" fuzz run \
      --fuzz-dir "${FUZZ_DIR}" \
      "${target}" \
      "${CORPUS_DIR}" \
      -- \
      "-max_total_time=${FUZZ_TIME}" \
      "-rss_limit_mb=${RSS_LIMIT_MB}" \
      "-print_final_stats=1" \
      "-artifact_prefix=${TARGET_ART_DIR}/"
  ) >"${TARGET_LOG}" 2>&1
  RC=$?
  set -e
  DURATION=$(( $(date +%s) - START_TS ))

  if [[ -d "${FUZZ_DIR}/artifacts/${target}" ]]; then
    cp -a "${FUZZ_DIR}/artifacts/${target}/." "${TARGET_ART_DIR}/" 2>/dev/null || true
  fi

  if [[ "${RC}" -ne 0 ]]; then
    echo "--- Tail of failed target log (${target}, exit=${RC}) ---" >&2
    tail -n 80 "${TARGET_LOG}" >&2 || true
    echo "--- End tail (${target}) ---" >&2
    FAILED_TARGETS+=("${target}")
  fi

  python3 -B "${SCRIPT_DIR}/fuzz_log_summary.py" target \
    --target "${target}" \
    --log "${TARGET_LOG}" \
    --target-dir "${TARGET_ART_DIR}" \
    --artifacts-dir "${ARTIFACTS_DIR_ABS}" \
    --exit-code "${RC}" \
    --duration "${DURATION}"
done

python3 -B "${SCRIPT_DIR}/fuzz_log_summary.py" aggregate \
  --artifacts-dir "${ARTIFACTS_DIR_ABS}" \
  --time-budget "${FUZZ_TIME}" \
  --rss-limit "${RSS_LIMIT_MB}"

if [[ "${#FAILED_TARGETS[@]}" -gt 0 ]]; then
  echo "Fuzzing detected failures in: ${FAILED_TARGETS[*]} (artifacts saved under ${ARTIFACTS_DIR})" >&2
  exit 1
fi

echo "All ${#FUZZ_TARGETS[@]} cargo-fuzz targets completed cleanly (0 crashes, 0 OOMs)."
exit 0
