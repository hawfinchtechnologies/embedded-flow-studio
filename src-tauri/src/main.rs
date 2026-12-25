#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // nosemgrep: rust.lang.security.args.args -- CLI flag parsing for headless mode, not used for security decisions
    let args: Vec<String> = std::env::args().collect();
    if embedded_studio_lib::cli::should_run_headless(&args) {
        let code = embedded_studio_lib::cli::run_cli(&args);
        std::process::exit(code);
    }
    embedded_studio_lib::run();
}
