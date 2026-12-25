# Encrypted Project File Format (`.eflow`)

Embedded Flow Studio stores project workspaces in authenticated, binary `.eflow` containers rather than plaintext configuration files, protecting private circuit architectures and embedded credentials on disk.

---

## 1. Format Specification

Each `.eflow` file wraps serialized graph topology, hardware pin assignments, node parameters, and network credentials inside an authenticated binary envelope:

```text
+-------------------+----------------+-------------------+------------------------------------------+
|  Magic Header     | Format Version |    AES-GCM Nonce  |   AES-256-GCM Ciphertext + Auth Tag      |
|     (4 bytes)     |    (2 bytes)   |     (12 bytes)    |                 (N bytes)                |
+-------------------+----------------+-------------------+------------------------------------------+
|     "EFLW"        |     v1 (LE)    |  Random 96-bit IV |  Encrypted Project + 16-byte Auth Tag    |
| 0x45 0x46 0x4C 57 |    0x01 0x00   |                   |                                          |
+-------------------+----------------+-------------------+------------------------------------------+
```

### Envelope Fields

1. **Magic Header (`0..4`):** ASCII signature `EFLW` identifying an Embedded Flow Studio binary project.
2. **Version (`4..6`):** Unsigned 16-bit format version (`0x0001`).
3. **Nonce / IV (`6..18`):** 12 cryptographically random bytes generated uniquely on every save operation.
4. **Encrypted Payload (`18..EOF`):**
   - **Cipher:** **AES-256-GCM** (authenticated encryption).
   - **Key Derivation:** Machine-bound 256-bit platform key stored with restricted `0600` file permissions.
   - **Authentication:** 16-byte authentication tag verifying header and payload integrity.

---

## 2. Integrity & Confidentiality Properties

- **Confidentiality:** Inspecting an `.eflow` archive with text or hex tools reveals only high-entropy ciphertext—no Wi-Fi credentials, broker URLs, certificates, or wiring topology appear in cleartext.
- **Tamper Detection:** Modifying any byte in the header or ciphertext fails tag verification on load rather than silently opening corrupted hardware configuration.
- **Unique Ciphertexts:** Fresh 96-bit nonces ensure saving identical workspaces produces distinct ciphertexts every time.

---

## 3. Workspace Lifecycle & Project Management

Changes made on the canvas are automatically persisted after brief editing pauses using atomic file writes, and restored automatically on application launch with all coordinates, wires, and target board selections intact.

| Action | Windows / Linux | macOS | Description |
|---|---|---|---|
| **New Flow** | `Ctrl + N` | `Command-N` | Starts a blank project after confirmation. |
| **Open Flow...** | `Ctrl + O` | `Command-O` | Decrypts and opens a `.eflow` project file. |
| **Save** | `Ctrl + S` | `Command-S` | Encrypts and writes changes to the active `.eflow` file. |
| **Save As...** | `Ctrl + Shift + S` | `Shift-Command-S` | Saves an encrypted project copy to a chosen location. |
| **Recent Flows** | File Menu | File Menu | Reopens recently saved projects in one click. |
