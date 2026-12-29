use super::models::SketchFile;
use std::collections::HashSet;
use std::fs;
use std::path::PathBuf;

pub const MAX_SKETCH_FILES: usize = 32;
pub const MAX_SKETCH_FILE_BYTES: usize = 512 * 1024;
pub const MAX_SKETCH_TOTAL_BYTES: usize = 2 * 1024 * 1024;

const RESERVED_WINDOWS_NAMES: &[&str] = &[
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

fn is_valid_sketch_filename(name: &str) -> Result<(), String> {
    if name.is_empty() {
        return Err("Sketch filename must not be empty".into());
    }
    if !name.is_ascii() {
        return Err(format!("Sketch filename '{name}' must contain only ASCII characters"));
    }
    if name.starts_with('.')
        || name.contains('/')
        || name.contains('\\')
        || name.contains("..")
        || name.contains(':')
        || name.bytes().any(|b| b < 0x20 || b == 0x7f)
    {
        return Err(format!("Sketch filename '{name}' contains disallowed path characters"));
    }

    let (stem, ext) = name
        .rsplit_once('.')
        .ok_or_else(|| format!("Sketch filename '{name}' must include a valid extension"))?;
    if stem.is_empty() {
        return Err(format!("Sketch filename '{name}' must have a non-empty base name"));
    }
    if !matches!(ext, "h" | "hpp" | "ino") {
        return Err(format!(
            "Sketch filename '{name}' has disallowed extension '.{ext}' (allowed: .h, .hpp, .ino)"
        ));
    }
    if !stem
        .bytes()
        .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
    {
        return Err(format!(
            "Sketch filename '{name}' may contain only letters, digits, underscores, and hyphens"
        ));
    }
    if RESERVED_WINDOWS_NAMES.contains(&stem.to_ascii_uppercase().as_str()) {
        return Err(format!("Sketch filename '{name}' uses a reserved OS device name"));
    }
    Ok(())
}

pub fn validate_sketch_files(files: &[SketchFile]) -> Result<(), String> {
    if files.len() > MAX_SKETCH_FILES {
        return Err(format!(
            "Sketch contains {} files, exceeding maximum allowed limit of {MAX_SKETCH_FILES}",
            files.len()
        ));
    }
    let mut seen = HashSet::new();
    let mut total_bytes: usize = 0;

    for file in files {
        is_valid_sketch_filename(&file.path)?;
        let key = file.path.to_ascii_lowercase();
        if !seen.insert(key) {
            return Err(format!("Duplicate sketch filename detected: '{}'", file.path));
        }
        let size = file.content.len();
        if size > MAX_SKETCH_FILE_BYTES {
            return Err(format!(
                "Sketch file '{}' exceeds maximum size of {MAX_SKETCH_FILE_BYTES} bytes",
                file.path
            ));
        }
        total_bytes = total_bytes.saturating_add(size);
        if total_bytes > MAX_SKETCH_TOTAL_BYTES {
            return Err(format!(
                "Total sketch payload exceeds maximum size of {MAX_SKETCH_TOTAL_BYTES} bytes"
            ));
        }
    }
    Ok(())
}

pub(crate) fn create_sketch_workspace_files(
    prefix: &str,
    source_code: Option<&str>,
    files: Option<&[SketchFile]>,
) -> std::io::Result<(tempfile::TempDir, PathBuf)> {
    if let Some(list) = files {
        if !list.is_empty() {
            validate_sketch_files(list)
                .map_err(|msg| std::io::Error::new(std::io::ErrorKind::InvalidInput, msg))?;
        }
    }

    let mut builder = tempfile::Builder::new();
    builder.prefix(prefix);
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        builder.permissions(fs::Permissions::from_mode(0o700));
    }
    let dir = builder.tempdir()?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(dir.path(), fs::Permissions::from_mode(0o700))?;
    }

    let sketch_name = dir
        .path()
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .ok_or_else(|| std::io::Error::other("Temporary sketch directory has no file name"))?;
    let ino_path = dir.path().join(format!("{sketch_name}.ino"));

    let mut wrote_entry = false;
    if let Some(list) = files {
        for file in list {
            if file.path.ends_with(".ino") {
                if !wrote_entry {
                    fs::write(&ino_path, &file.content)?;
                    wrote_entry = true;
                }
            } else {
                let target_path = dir.path().join(&file.path);
                if target_path.parent() != Some(dir.path()) {
                    return Err(std::io::Error::new(
                        std::io::ErrorKind::InvalidInput,
                        format!("Refusing to write outside sketch workspace: '{}'", file.path),
                    ));
                }
                fs::write(&target_path, &file.content)?;
            }
        }
    }

    if !wrote_entry {
        let code = source_code.ok_or_else(|| {
            std::io::Error::new(
                std::io::ErrorKind::InvalidInput,
                "Sketch payload contains no entry .ino source code",
            )
        })?;
        fs::write(&ino_path, code)?;
    }

    Ok((dir, ino_path))
}

pub(crate) fn sketch_total_bytes(source_code: Option<&str>, files: Option<&[SketchFile]>) -> usize {
    if let Some(list) = files {
        if !list.is_empty() {
            return list.iter().map(|f| f.content.len()).sum();
        }
    }
    source_code.map_or(0, str::len)
}

pub(crate) fn sketch_file_count(source_code: Option<&str>, files: Option<&[SketchFile]>) -> usize {
    if let Some(list) = files {
        if !list.is_empty() {
            return list.len();
        }
    }
    usize::from(source_code.is_some())
}

pub(crate) fn collect_required_libraries<'a>(
    source_code: Option<&str>,
    files: Option<&[SketchFile]>,
    header_map: &[(&str, &'a str)],
) -> Vec<&'a str> {
    let mut combined = String::new();
    if let Some(code) = source_code {
        combined.push_str(code);
        combined.push('\n');
    }
    if let Some(list) = files {
        for file in list {
            combined.push_str(&file.content);
            combined.push('\n');
        }
    }
    header_map
        .iter()
        .filter(|(header, _)| combined.contains(header))
        .map(|(_, lib)| *lib)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn file(path: &str, content: &str) -> SketchFile {
        SketchFile {
            path: path.into(),
            content: content.into(),
        }
    }

    #[test]
    fn test_validate_sketch_files_accepts_valid_modular_set() {
        let files = vec![
            file("embedded_flow_studio.ino", "#include \"pins.h\"\nvoid setup(){}\nvoid loop(){}\n"),
            file("pins.h", "#pragma once\n#include <Arduino.h>\n"),
            file("secrets.h", "#pragma once\n"),
        ];
        assert!(validate_sketch_files(&files).is_ok());
    }

    #[test]
    fn test_validate_sketch_files_rejects_traversal_and_bad_names() {
        let bad_names = [
            "../evil.h",
            "/etc/passwd.h",
            "sub/file.h",
            "sub\\file.h",
            ".hidden.h",
            "bad.cpp",
            "PINS.H",
            "NUL.h",
            "con.ino",
            "COM1.h",
            "bad:name.h",
            "bad name.h",
            "",
        ];
        for name in bad_names {
            let err = validate_sketch_files(&[file(name, "x")]).unwrap_err();
            assert!(!err.is_empty(), "expected error for invalid filename '{name}'");
        }
    }

    #[test]
    fn test_validate_sketch_files_rejects_duplicates_and_limits() {
        let dupes = vec![file("pins.h", "a"), file("PINS.h", "b")];
        assert!(validate_sketch_files(&dupes).unwrap_err().contains("Duplicate"));

        let too_many: Vec<SketchFile> = (0..=MAX_SKETCH_FILES)
            .map(|i| file(&format!("m{i}.h"), "#pragma once\n"))
            .collect();
        assert!(validate_sketch_files(&too_many).unwrap_err().contains("exceeding maximum"));

        let oversized = vec![file("big.h", &"a".repeat(MAX_SKETCH_FILE_BYTES + 1))];
        assert!(validate_sketch_files(&oversized).unwrap_err().contains("exceeds maximum size"));
    }

    #[test]
    fn test_create_workspace_writes_ino_and_headers_and_scans_all_files() {
        let files = vec![
            file("embedded_flow_studio.ino", "#include \"pins.h\"\nvoid setup(){}\nvoid loop(){}\n"),
            file("pins.h", "#pragma once\n#include <PubSubClient.h>\n#include <Adafruit_VL53L0X.h>\n"),
        ];
        let (ws, ino) = create_sketch_workspace_files("efs_mod_", None, Some(&files)).unwrap();
        let ws_path = ws.path().to_path_buf();
        assert!(ino.is_file());
        assert_eq!(ino.file_stem(), ws.path().file_name());
        assert!(ws.path().join("pins.h").is_file());
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = fs::metadata(&ws_path).unwrap().permissions().mode() & 0o777;
            assert_eq!(mode, 0o700);
        }

        let header_map = &[
            ("<PubSubClient.h>", "PubSubClient"),
            ("<Adafruit_VL53L0X.h>", "Adafruit_VL53L0X"),
            ("<LoRa.h>", "LoRa"),
        ];
        let libs = collect_required_libraries(None, Some(&files), header_map);
        assert_eq!(libs, vec!["PubSubClient", "Adafruit_VL53L0X"]);

        drop(ws);
        assert!(!ws_path.exists());
    }
}
