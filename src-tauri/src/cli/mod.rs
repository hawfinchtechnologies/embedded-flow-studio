pub mod runner;

pub use runner::run_cli;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CliArgs {
    pub flow_path: Option<String>,
    pub target_override: Option<String>,
    pub port: Option<String>,
    pub baud_rate: u32,
    pub validate_only: bool,
    pub export_cpp: Option<String>,
    pub flash: bool,
    pub output_format: String,
    pub audit_verify: bool,
    pub audit_export: Option<String>,
    pub help: bool,
}

impl Default for CliArgs {
    fn default() -> Self {
        Self {
            flow_path: None,
            target_override: None,
            port: None,
            baud_rate: 115200,
            validate_only: false,
            export_cpp: None,
            flash: false,
            output_format: "text".to_string(),
            audit_verify: false,
            audit_export: None,
            help: false,
        }
    }
}

pub fn should_run_headless(args: &[String]) -> bool {
    args.iter().skip(1).any(|arg| {
        matches!(
            arg.as_str(),
            "--flow"
                | "--validate-only"
                | "--audit-verify"
                | "--audit-export"
                | "--export-cpp"
                | "--flash"
                | "--help"
                | "-h"
        )
    })
}

pub fn parse_args(args: &[String]) -> Result<CliArgs, String> {
    let mut parsed = CliArgs::default();
    let mut i = 1;

    while i < args.len() {
        match args[i].as_str() {
            "-h" | "--help" => {
                parsed.help = true;
                return Ok(parsed);
            }
            "--flow" => {
                i += 1;
                if i >= args.len() {
                    return Err("Missing value for --flow <path>".into());
                }
                parsed.flow_path = Some(args[i].clone());
            }
            "--target" => {
                i += 1;
                if i >= args.len() {
                    return Err("Missing value for --target <mcu>".into());
                }
                parsed.target_override = Some(args[i].clone());
            }
            "--port" => {
                i += 1;
                if i >= args.len() {
                    return Err("Missing value for --port <device>".into());
                }
                parsed.port = Some(args[i].clone());
            }
            "--baud" => {
                i += 1;
                if i >= args.len() {
                    return Err("Missing value for --baud <rate>".into());
                }
                parsed.baud_rate = args[i].parse::<u32>().map_err(|_| "Invalid baud rate")?;
            }
            "--validate-only" => {
                parsed.validate_only = true;
            }
            "--export-cpp" => {
                i += 1;
                if i >= args.len() {
                    return Err("Missing value for --export-cpp <file>".into());
                }
                parsed.export_cpp = Some(args[i].clone());
            }
            "--flash" => {
                parsed.flash = true;
            }
            "--output-format" => {
                i += 1;
                if i >= args.len() {
                    return Err("Missing value for --output-format <text|json>".into());
                }
                parsed.output_format = args[i].to_lowercase();
            }
            "--audit-verify" => {
                parsed.audit_verify = true;
            }
            "--audit-export" => {
                i += 1;
                if i >= args.len() {
                    return Err("Missing value for --audit-export <file>".into());
                }
                parsed.audit_export = Some(args[i].clone());
            }
            other => {
                return Err(format!("Unknown command line argument: {}", other));
            }
        }
        i += 1;
    }

    Ok(parsed)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_args_all_flags() {
        let args: Vec<String> = vec![
            "embedded-studio".into(),
            "--flow".into(),
            "pipeline.eflow".into(),
            "--target".into(),
            "esp32".into(),
            "--port".into(),
            "/dev/ttyUSB0".into(),
            "--baud".into(),
            "921600".into(),
            "--validate-only".into(),
            "--output-format".into(),
            "json".into(),
        ];

        let parsed = parse_args(&args).expect("Should parse arguments");
        assert_eq!(parsed.flow_path, Some("pipeline.eflow".into()));
        assert_eq!(parsed.target_override, Some("esp32".into()));
        assert_eq!(parsed.port, Some("/dev/ttyUSB0".into()));
        assert_eq!(parsed.baud_rate, 921600);
        assert!(parsed.validate_only);
        assert_eq!(parsed.output_format, "json");
    }

    #[test]
    fn test_should_run_headless() {
        assert!(should_run_headless(&["app".into(), "--validate-only".into()]));
        assert!(!should_run_headless(&["app".into()]));
    }
}
