# Third-Party Open-Source Software Notices

**Product**: Embedded Flow Studio (Desktop Studio & Headless Studio CLI)
**Publisher**: Hawfinch Technologies Private Limited

This document provides copyright attributions, open-source license notices, and upstream source code pointers for third-party software components included in or dynamically linked by **Embedded Flow Studio**. Embedded Flow Studio as a whole is licensed under the **Apache License, Version 2.0** (`LICENSE`); see `NOTICE` for project attribution and trademark notices. The complete interactive component ledger is shipped alongside this file as `THIRD_PARTY_LICENSES.html`.

---

## 1. Mozilla Public License 2.0 (`MPL-2.0`) Unmodified Crates — Section 3.2 Notice

Pursuant to **Section 3.2 ("Distribution of Executable Form")** and **Section 3.3 ("Distribution of a Larger Work")** of the Mozilla Public License, Version 2.0 (`https://mozilla.org/MPL/2.0/`), Embedded Flow Studio incorporates the following **unmodified** third-party Rust crates. You may obtain the complete Source Code Form of each crate at the exact `crates.io` URLs below:

| Crate | Version | License | Upstream Source Code Form (`MPL-2.0 Section 3.2`) |
|---|---|---|---|
| `serialport` | `4.10.1` | `MPL-2.0` | `https://crates.io/crates/serialport/4.10.1` |
| `cssparser` | `0.37.0`, `0.38.0` | `MPL-2.0` | `https://crates.io/crates/cssparser` |
| `cssparser-macros` | `0.7.1` | `MPL-2.0` | `https://crates.io/crates/cssparser-macros/0.7.1` |
| `dtoa-short` | `0.3.5` | `MPL-2.0` | `https://crates.io/crates/dtoa-short/0.3.5` |
| `option-ext` | `0.2.0` | `MPL-2.0` | `https://crates.io/crates/option-ext/0.2.0` |
| `selectors` | `0.38.0`, `0.41.0` | `MPL-2.0` | `https://crates.io/crates/selectors` |

No modifications have been made by Hawfinch Technologies Private Limited to any MPL-2.0 Covered Software files.

---

## 2. Linux Dynamic Shared System Libraries (`LGPL-2.0+` / `LGPL-2.1+`)

On Linux distributions (`.deb` and `.rpm`), `embedded-studio` dynamically links via standard ELF shared object interfaces (`DT_NEEDED`) against system shared libraries governed by the GNU Lesser General Public License (`LGPL-2.0-or-later` / `LGPL-2.1-or-later`):
- **WebKit2GTK 4.1 (`libwebkit2gtk-4.1.so`, `libjavascriptcoregtk-4.1.so`)** — `LGPL-2.1-or-later` & `BSD-2-Clause` (`https://webkitgtk.org/`)
- **GTK 3 (`libgtk-3.so`, `libgdk-3.so`)** — `LGPL-2.0-or-later` (`https://www.gtk.org/`)
- **GLib / GIO / GObject (`libglib-2.0.so`, `libgio-2.0.so`, `libgobject-2.0.so`)** — `LGPL-2.1-or-later` (`https://gitlab.gnome.org/GNOME/glib`)
- **systemd / udev (`libudev.so`)** — `LGPL-2.1-or-later` (`https://systemd.io/`)

In accordance with `LGPL-2.1 Section 6`, users may replace or relink these dynamically linked shared libraries on their host Linux system and perform limited reverse engineering strictly to debug such modifications.

---

## 3. Windows Host Runtime Component

- **Microsoft Edge WebView2 Evergreen Runtime** — Copyright (c) Microsoft Corporation. Renders the Embedded Flow Studio workspace interface on Windows 10/11 under the Microsoft Edge WebView2 Runtime License (`https://developer.microsoft.com/en-us/microsoft-edge/webview2/`).

---

## 4. BSD-2-Clause & BSD-3-Clause Licensed Components

The following included packages are governed by BSD-2-Clause or BSD-3-Clause terms (full texts in Section 8):
- **`alloc-no-stdlib@3.0.0`** & **`alloc-stdlib@0.3.0`** (`BSD-3-Clause`) — Copyright (c) 2016–2025 Dropbox, Inc.
- **`brotli@9.1.5`** & **`brotli-decompressor@6.4.2`** (`BSD-3-Clause` / `MIT`) — Copyright (c) 2016–2025 Dropbox, Inc.
- **`subtle@2.6.1`** (`BSD-3-Clause`) — Copyright (c) 2016–2024 Isis Agora Lovecruft, Henry de Valence.
- **`d3-ease@3.0.1`** (`BSD-3-Clause`) — Copyright 2010–2021 Mike Bostock.
- **`entities@9.0.0`** (`BSD-2-Clause`) — Copyright (c) Felix Boehm.
- **`source-map-js@1.3.0`** (`BSD-3-Clause`) — Copyright (c) 2011–2018 Mozilla Foundation and contributors.
- **`tough-cookie@6.1.0`** (`BSD-3-Clause`) — Copyright (c) 2015 Salesforce.com, Inc.
- **`webidl-conversions@8.0.1`** (`BSD-2-Clause`) — Copyright (c) 2014 Domenic Denicola.

---

## 5. Unicode License v3 (`Unicode-3.0`) Components

Copyright (c) 1991–2026 Unicode, Inc. All rights reserved. Applies to the following ICU4X and Unicode crates: `icu_collections`, `icu_locale_core`, `icu_normalizer`, `icu_normalizer_data`, `icu_properties`, `icu_properties_data`, `icu_provider`, `litemap`, `potential_utf`, `tinystr`, `unicode-ident`, `writeable`, `yoke`, `yoke-derive`, `zerofrom`, `zerofrom-derive`, `zerotrie`, `zerovec`, and `zerovec-derive`.

---

## 6. Dual-Licensed Components (Permissive Election)

Where upstream components are dual-licensed under SPDX `OR` expressions, Hawfinch Technologies Private Limited elects the permissive license option:
- **`r-efi`** (`5.3.0`, `6.0.0`) — Elected `MIT OR Apache-2.0` (from `MIT OR Apache-2.0 OR LGPL-2.1-or-later`).
- **`unescaper`** (`0.1.10`) — Elected `MIT` (from `MIT OR GPL-3.0-only`).
- **`adler2`** (`2.0.1`) — Elected `MIT OR Apache-2.0` (from `0BSD OR MIT OR Apache-2.0`).
- **`mach2`** (`0.4.3`) — Elected `MIT OR Apache-2.0` (from `BSD-2-Clause OR MIT OR Apache-2.0`).
- **`num_enum` & `num_enum_derive`** (`0.7.6`) — Elected `MIT OR Apache-2.0` (from `BSD-3-Clause OR MIT OR Apache-2.0`).

---

## 7. Primary MIT, Apache-2.0 & ISC Ecosystem Attributions

Embedded Flow Studio also incorporates MIT, Apache-2.0, and ISC packages listed in full in the dependency lockfiles (`package-lock.json` and `src-tauri/Cargo.lock`), including:
- **Tauri & Desktop Runtime** (`tauri`, `wry`, `tao`, `tauri-plugin-updater`, `tauri-plugin-process`, `@tauri-apps/api`, `@tauri-apps/plugin-updater`, `@tauri-apps/plugin-process`) — `Apache-2.0 OR MIT`
- **TLS & Update Verification** (`rustls`, `ring`, `minisign-verify`, `webpki-root-certs`) — `Apache-2.0` / `MIT` / `ISC` / `CDLA-Permissive-2.0`
- **Frontend UI & Flow Engine** (`react`, `react-dom`, `@xyflow/react`, `zustand`, `clsx`, `tailwind-merge`, `tailwindcss`) — `MIT`; (`lucide-react`) — `ISC`
- **Rust Async, Serialization & Diagnostics** (`tokio`, `serde`, `serde_json`, `tracing`, `tracing-subscriber`, `tracing-appender`, `thiserror`, `chrono`, `dirs`, `uuid`, `rfd`) — `MIT` / `Apache-2.0`
- **Cryptography & Integrity** (`aes-gcm`, `sha2`, `hmac`) — `Apache-2.0 OR MIT` (RustCrypto Developers)

---

## 8. Standard License Texts & References

### MIT License
Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

### BSD-3-Clause License
Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:
1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.
THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

### BSD-2-Clause License
Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:
1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

### ISC License
Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.
THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

### Unicode License v3 (`Unicode-3.0`)
Permission is hereby granted, free of charge, to any person obtaining a copy of data files and any associated documentation (the "Data Files") or software and any associated documentation (the "Software") to deal in the Data Files or Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, and/or sell copies of the Data Files or Software, and to permit persons to whom the Data Files or Software are furnished to do so, provided that either (a) this copyright and permission notice appear with all copies of the Data Files or Software, or (b) this copyright and permission notice appear in associated Documentation.
THE DATA FILES AND SOFTWARE ARE PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT OF THIRD PARTY RIGHTS.

### Official License References (`Apache-2.0` & `MPL-2.0`)
- **Apache License, Version 2.0**: `https://www.apache.org/licenses/LICENSE-2.0`
- **Mozilla Public License, Version 2.0**: `https://www.mozilla.org/en-US/MPL/2.0/`
