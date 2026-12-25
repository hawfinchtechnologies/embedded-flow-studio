## Summary

Describe what changed and why.

## Related Issue

Closes #

## Verification Checklist

- [ ] Frontend checks pass (`npx tsc --noEmit`, `npm run build`, `npm test`)
- [ ] Rust checks pass (`cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings`, `cargo test --manifest-path src-tauri/Cargo.toml --locked`)
- [ ] File length limit passes (`python3 -B tools/check_file_length.py`, every file `<= 350` lines)
- [ ] Policy, branding, and desktop security audits pass
- [ ] C++17 strict compile gate passes (`python3 -B tools/verify_esp_cpp_compile.py`) when touching firmware codegen
- [ ] Documentation updated under `docs/` if user-facing behavior changed
- [ ] Changes comply with Apache License, Version 2.0 (Section 5 inbound=outbound)
- [ ] Zero secrets, tokens, or personal credentials included
