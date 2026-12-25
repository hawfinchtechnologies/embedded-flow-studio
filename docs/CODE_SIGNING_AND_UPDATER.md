# Code Signing & Over-the-Air Updater Guide

This guide explains how **Embedded Flow Studio** signs desktop releases and serves verified over-the-air (OTA) updates via **GitHub Actions** and **GitHub Releases**.

## Architecture

1. Release artifacts (`.deb`, `.rpm`, `.msi`) are built by `.github/workflows/release.yml` on tagged `v*` pushes.
2. Each updater artifact is signed using **Tauri Minisign** with the repository's Ed25519 private key stored exclusively in **GitHub Actions Secrets**.
3. The desktop application verifies every downloaded update against the embedded public key in `src-tauri/tauri.conf.json` before installation.
4. Signed update metadata (`latest.json`) and installer binaries are published directly to **GitHub Releases** at:
   `https://github.com/hawfinchtechnologies/embedded-flow-studio/releases/latest/download/latest.json`

## Required GitHub Actions Secrets

Configure the following secrets under **Settings → Secrets and variables → Actions**:

| Secret Name | Purpose |
|---|---|
| `TAURI_SIGNING_PRIVATE_KEY` | Contents of the generated Minisign private key file (e.g., `~/.tauri/embedded-oss.key`). |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Passphrase protecting `TAURI_SIGNING_PRIVATE_KEY`. |

Never commit private keys or passphrases to git, pull requests, issues, or workflow logs.

## Generating / Rotating the Signing Keypair

The public Minisign verification key embedded in `src-tauri/tauri.conf.json` (`plugins.updater.pubkey`) corresponds to the Ed25519 private key stored in GitHub Actions Secrets (`TAURI_SIGNING_PRIVATE_KEY`). To generate a fresh keypair for a fork or key rotation:

```bash
# Generate a fresh Ed25519 Minisign keypair
npx @tauri-apps/cli signer generate -w ~/.tauri/embedded-oss.key

# Copy the printed public key string (base64) into src-tauri/tauri.conf.json -> plugins.updater.pubkey
# Store the private key file contents in GitHub Secret: TAURI_SIGNING_PRIVATE_KEY
# Store the passphrase in GitHub Secret: TAURI_SIGNING_PRIVATE_KEY_PASSWORD
```

## Cutting a Signed Release

1. Verify zero unresolved placeholders remain (if publishing from a fork, run `tools/set_oss_identity.py --repo <ORG>/<REPO> --pubkey <BASE64_MINISIGN_PUBKEY>` first):
   ```bash
   python3 -B tools/check_no_placeholders.py
   ```
2. Bump the version with `./tools/bump_version.sh [patch|minor|major]` and update `CHANGELOG.md` and `docs/release-notes.md`.
3. Tag the commit and push the tag:
   ```bash
   git tag -a v0.9.0 -m "Embedded Flow Studio v0.9.0"
   git push origin main v0.9.0
   ```
4. `.github/workflows/release.yml` verifies manifest parity, builds and signs Linux and Windows bundles, runs CLI and binary hardening checks, generates `latest.json` with `--flat-ota-urls --require-bundles --require-signatures`, and publishes the GitHub Release.

## Local Dry-Run Verification

```bash
python3 -B tools/generate_downloads_page.py \
  --repo-slug "hawfinchtechnologies/embedded-flow-studio" \
  --pages-url "https://hawfinchtechnologies.github.io/embedded-flow-studio" \
  --flat-ota-urls
```

## Key Rotation Procedure

1. Generate a new keypair using `npx @tauri-apps/cli signer generate`.
2. Ship a transitional release signed with the previous key containing the updated public key in `src-tauri/tauri.conf.json`.
3. Update `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` in GitHub Actions Secrets.
4. Revoke and securely delete the old private key once migration is complete.
