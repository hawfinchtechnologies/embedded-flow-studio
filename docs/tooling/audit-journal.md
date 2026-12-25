# Cryptographic Audit Log Journal (HMAC-SHA256)

Embedded Flow Studio maintains a tamper-evident, cryptographically signed audit trail in `~/.config/embedded-studio/audit_journal.jsonl`.

---

## Tamper-Evidence & Integrity Verification

1. Every flash, flow save, health check, CLI execution, and lock state change is signed line-by-line using **HMAC-SHA256** with the machine's dynamic 256-bit platform key.
2. Click **`Audit Log`** in the menu to open the viewer.
3. Click **`Verify Integrity`**: Embedded Flow Studio parses every journal entry, recomputes the HMAC-SHA256 digest using constant-time verification, and flags any edited, truncated, or forged record with a `TAMPERED` alert.
4. Click **`Export Signed Journal`** to export audit records for compliance reporting.
