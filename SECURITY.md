# Security Policy

## Supported Versions

Security fixes are provided for the latest minor release line of **Embedded Flow Studio**:

| Version | Supported |
|---|---|
| `0.9.x` | Yes |
| `< 0.9.0` | No |

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues.**

Instead, report vulnerabilities confidentially using one of the following channels:

1. **GitHub Private Vulnerability Reporting** (preferred): open a private advisory under the **Security** tab of `https://github.com/hawfinchtechnologies/embedded-flow-studio/security/advisories/new`.
2. **Email:** `security@hawfinch.in`

Please include:

- Affected version and operating system (Linux `.deb`/`.rpm`, Windows `.msi`, or headless CLI).
- Clear steps to reproduce or a minimal proof-of-concept `.eflow` file / command.
- Impact assessment (e.g., code execution, credential exposure, updater bypass, parser panic).

## Response & Remediation SLAs

| Severity | Initial Acknowledgment | Target Remediation SLA |
|---|---|---|
| **Critical** | Within 24 hours | `24h` |
| **High** | Within 48 hours | `7d` |
| **Medium** | Within 5 business days | `30d` |
| **Low** | Best effort | `90d` |

## Security Architecture & Exceptions

- **Threat Model:** [docs/security/THREAT_MODEL.md](docs/security/THREAT_MODEL.md)
- **Vulnerability Exceptions:** [docs/security/VULNERABILITY_EXCEPTIONS.md](docs/security/VULNERABILITY_EXCEPTIONS.md)
- **Code Signing & OTA Updates:** [docs/CODE_SIGNING_AND_UPDATER.md](docs/CODE_SIGNING_AND_UPDATER.md)

## Disclosure Policy

We coordinate responsible disclosure with reporters so users can upgrade before technical details are published.
