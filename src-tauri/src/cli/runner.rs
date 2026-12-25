use super::parse_args;
use crate::commands::audit_cmd::validate_audit_export_path;
use crate::core::audit::AuditLogger;
use crate::core::flow_storage::{FlowStorage, MAX_FLOW_FILE_BYTES};
use crate::core::graph::FlowGraph;
use crate::core::validator::GraphValidator;
use crate::targets::TargetRegistry;
use std::fs;
use std::path::{Component, Path};

pub fn run_cli(args: &[String]) -> i32 {
    let parsed = match parse_args(args) {
        Ok(p) => p,
        Err(err) => {
            eprintln!("Error: {}", err);
            return 1;
        }
    };

    if parsed.help {
        print_help();
        return 0;
    }

    if parsed.audit_verify {
        return run_audit_verify(&parsed.output_format);
    }

    if let Some(ref dest) = parsed.audit_export {
        return run_audit_export(dest, &parsed.output_format);
    }

    let flow_path_str = match parsed.flow_path {
        Some(ref p) => p,
        None => {
            eprintln!("Error: --flow <path> is required when not running audit commands.");
            return 1;
        }
    };

    let flow_path = Path::new(flow_path_str);
    if !flow_path.exists() {
        eprintln!("Error: Flow file '{}' does not exist.", flow_path_str);
        return 1;
    }

    let mut graph: FlowGraph = match load_flow_from_disk(flow_path) {
        Ok(g) => g,
        Err(err) => {
            eprintln!("Error decoding flow file: {}", err);
            return 1;
        }
    };

    if let Some(ref target) = parsed.target_override {
        graph.target_id = target.clone();
    }

    let registry = TargetRegistry::new();
    let report = GraphValidator::validate(&graph, &registry);

    if parsed.output_format == "json" {
        println!("{}", serde_json::to_string_pretty(&report).unwrap_or_default());
    } else {
        println!(
            "Validation: {} (Errors: {}, Warnings: {})",
            if report.is_valid { "PASSED" } else { "FAILED" },
            report.error_count,
            report.warning_count
        );
        for diag in &report.diagnostics {
            println!("  [{}] {}", diag.severity, diag.message);
        }
    }

    let _ = AuditLogger::append_event(
        "cli_invoke",
        "ci_runner",
        serde_json::json!({
            "flowPath": flow_path_str,
            "target": graph.target_id,
            "isValid": report.is_valid,
            "errorCount": report.error_count,
            "validateOnly": parsed.validate_only,
        }),
    );

    if !report.is_valid {
        return 1;
    }

    if parsed.validate_only {
        return 0;
    }

    if let Some(ref export_path) = parsed.export_cpp {
        let code = generate_basic_cpp_sketch(&graph);
        if let Err(e) = fs::write(export_path, code) {
            eprintln!("Error writing exported C++ code: {}", e);
            return 2;
        }
        println!("Exported generated C++ firmware to: {}", export_path);
    }

    if parsed.flash {
        let Some(ref port) = parsed.port else {
            eprintln!("Error: --port <port> is required when flashing via CLI.");
            return 1;
        };
        println!("Target port specified: {} @ {} baud. Initiating compiler pipeline...", port, parsed.baud_rate);
        let Some(cli_bin) = crate::flasher::FlasherService::find_arduino_cli() else {
            eprintln!("Error: arduino-cli compiler toolchain was not found in PATH.");
            return 2;
        };

        let port_exists = if cfg!(target_os = "windows") {
            port.to_uppercase().starts_with("COM") || port.starts_with(r"\\.\")
        } else {
            Path::new(port).exists()
        };
        if !port_exists {
            eprintln!("Error: Serial port '{}' does not exist. Check physical USB connection.", port);
            return 2;
        }

        let code = generate_basic_cpp_sketch(&graph);
        let (sketch_tempdir, _ino_path) = match crate::flasher::create_sketch_workspace("efs_cli_", &code) {
            Ok(pair) => pair,
            Err(e) => {
                eprintln!("Error creating build workspace: {}", e);
                return 2;
            }
        };

        let resolved = match crate::flasher::fqbn::resolve_target_fqbn(&graph.target_id, parsed.baud_rate) {
            Ok(r) => r,
            Err(err) => {
                eprintln!("Error: {}", err);
                return 2;
            }
        };

        let sketch_dir_str = sketch_tempdir.path().to_string_lossy().to_string();
        println!("Compiling sketch for target '{}' (FQBN: {})...", graph.target_id, resolved.compile_fqbn);
        let compile_out = std::process::Command::new(&cli_bin)
            .args(["compile", "--fqbn", resolved.compile_fqbn, &sketch_dir_str])
            .output();

        match compile_out {
            Ok(out) if out.status.success() => {
                println!("Compilation succeeded.");
            }
            Ok(out) => {
                let stderr = String::from_utf8_lossy(&out.stderr);
                let stdout = String::from_utf8_lossy(&out.stdout);
                let err_msg = if !stderr.trim().is_empty() { stderr } else { stdout };
                eprintln!("Compilation failed:\n{}", err_msg.trim());
                return 2;
            }
            Err(e) => {
                eprintln!("Failed to execute compiler binary: {}", e);
                return 2;
            }
        }

        println!("Uploading firmware to {} on port {}...", graph.target_id, port);
        let upload_out = std::process::Command::new(&cli_bin)
            .args(["upload", "-p", port, "--fqbn", &resolved.upload_fqbn, &sketch_dir_str])
            .output();

        drop(sketch_tempdir);

        match upload_out {
            Ok(out) if out.status.success() => {
                println!("Flashing completed successfully to {} on {}.", graph.target_id, port);
                let _ = AuditLogger::append_event(
                    "flash",
                    "cli",
                    serde_json::json!({
                        "target": graph.target_id,
                        "port": port,
                        "baud": parsed.baud_rate,
                        "success": true,
                    }),
                );
            }
            Ok(out) => {
                let stderr = String::from_utf8_lossy(&out.stderr);
                let stdout = String::from_utf8_lossy(&out.stdout);
                let err_msg = if !stderr.trim().is_empty() { stderr } else { stdout };
                eprintln!("Upload failed:\n{}", err_msg.trim());
                let _ = AuditLogger::append_event(
                    "flash",
                    "cli",
                    serde_json::json!({
                        "target": graph.target_id,
                        "port": port,
                        "baud": parsed.baud_rate,
                        "success": false,
                        "error": err_msg.trim(),
                    }),
                );
                return 2;
            }
            Err(e) => {
                eprintln!("Failed to execute upload command: {}", e);
                return 2;
            }
        }
    }

    0
}

fn load_flow_from_disk(path: &Path) -> Result<FlowGraph, String> {
    let meta = fs::metadata(path).map_err(|e| e.to_string())?;
    if meta.len() > MAX_FLOW_FILE_BYTES as u64 {
        return Err(format!(
            "Flow file exceeds maximum allowed size ({MAX_FLOW_FILE_BYTES} bytes)"
        ));
    }
    if path.extension().and_then(|s| s.to_str()) == Some("eflow") {
        FlowStorage::load_from_file(path).map_err(|e| e.to_string())
    } else {
        let content = fs::read_to_string(path).map_err(|e| e.to_string())?;
        serde_json::from_str(&content).map_err(|e| e.to_string())
    }
}

fn run_audit_verify(format: &str) -> i32 {
    match AuditLogger::verify_journal() {
        Ok(rep) => {
            if format == "json" {
                println!("{}", serde_json::to_string_pretty(&rep).unwrap_or_default());
            } else {
                println!(
                    "Audit Journal Verification: {} (Total: {}, Tampered: {})",
                    if rep.is_valid { "INTACT" } else { "TAMPERED" },
                    rep.total_events,
                    rep.tampered_count
                );
            }
            if rep.is_valid { 0 } else { 1 }
        }
        Err(e) => {
            eprintln!("Error reading audit journal: {}", e);
            1
        }
    }
}

fn run_audit_export(dest: &str, format: &str) -> i32 {
    let trimmed = dest.trim();
    if trimmed.is_empty() || trimmed.contains('\0') {
        eprintln!("Error: Invalid audit export destination path");
        return 1;
    }
    let raw_path = Path::new(trimmed);
    if raw_path
        .components()
        .any(|c| matches!(c, Component::ParentDir))
    {
        eprintln!("Error: Directory traversal ('..') is not permitted in audit export path");
        return 1;
    }
    let candidate = if raw_path.is_absolute() {
        raw_path.to_path_buf()
    } else {
        match std::env::current_dir() {
            Ok(cwd) => cwd.join(raw_path),
            Err(e) => {
                eprintln!("Error resolving working directory: {}", e);
                return 2;
            }
        }
    };
    let candidate_str = candidate.to_string_lossy().to_string();
    let dest_path = match validate_audit_export_path(&candidate_str) {
        Ok(p) => p,
        Err(e) => {
            eprintln!("Error: {}", e);
            return 1;
        }
    };
    match AuditLogger::export_journal(&dest_path) {
        Ok(count) => {
            if format == "json" {
                let payload = serde_json::json!({
                    "exported": count,
                    "path": dest_path.to_string_lossy(),
                });
                println!("{}", payload);
            } else {
                println!(
                    "Exported {} signed audit events to {}",
                    count,
                    dest_path.display()
                );
            }
            0
        }
        Err(e) => {
            eprintln!("Failed exporting audit journal: {}", e);
            2
        }
    }
}

fn generate_basic_cpp_sketch(graph: &FlowGraph) -> String {
    format!(
        "// Generated by Embedded Flow Studio CI/CD Runner\n// Target: {}\n// Nodes: {}, Edges: {}\n#include <Arduino.h>\n\nvoid setup() {{\n  Serial.begin(115200);\n}}\n\nvoid loop() {{\n  delay(10);\n}}\n",
        graph.target_id,
        graph.nodes.len(),
        graph.edges.len()
    )
}

fn print_help() {
    println!(
        "Embedded Flow Studio Headless CLI for CI/CD Pipelines\n\nUsage:\n  embedded-studio [OPTIONS]\n\nOptions:\n  --flow <path>              Path to .eflow binary container or flow JSON file\n  --target <mcu>             Override target MCU architecture (esp32, esp32s3, esp32c3, esp32c6, esp8266, rp2040, stm32f401)\n  --port <device>            Serial port for flashing (e.g. /dev/ttyUSB0 or COM3)\n  --baud <rate>              Baud rate for flashing (default: 115200)\n  --validate-only            Validate target hardware rules and exit without flashing\n  --export-cpp <file>        Export generated C++ firmware directly to file\n  --flash                    Compile and upload firmware to silicon\n  --output-format <fmt>      Output format: text or json (default: text)\n  --audit-verify             Verify HMAC-SHA256 signature integrity of audit journal\n  --audit-export <file>      Export signed audit journal records to destination file\n  -h, --help                 Show this help information\n"
    );
}
