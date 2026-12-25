pub mod models;

use std::fs::{self, File};
use std::io::{BufRead, BufReader};
use std::path::PathBuf;
use std::sync::OnceLock;
use tokio::sync::broadcast;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

pub use models::LogEntry;

static LOG_SENDER: OnceLock<broadcast::Sender<LogEntry>> = OnceLock::new();

pub fn get_log_dir() -> PathBuf {
    if let Some(config_dir) = dirs::config_dir() {
        config_dir.join("embedded-studio").join("logs")
    } else {
        PathBuf::from("./logs")
    }
}

pub struct LoggerGuard(pub Option<tracing_appender::non_blocking::WorkerGuard>);

pub fn init_logging() -> Result<(broadcast::Receiver<LogEntry>, LoggerGuard), Box<dyn std::error::Error>> {
    let log_dir = get_log_dir();
    fs::create_dir_all(&log_dir)?;

    let file_appender = tracing_appender::rolling::daily(&log_dir, "embedded-studio.log");
    let (non_blocking_file, guard) = tracing_appender::non_blocking(file_appender);

    let (tx, rx) = broadcast::channel::<LogEntry>(500);
    let _ = LOG_SENDER.set(tx);

    let env_filter = EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| EnvFilter::new("info,embedded_studio=debug,embedded_studio_lib=debug"));

    let subscriber = tracing_subscriber::registry()
        .with(env_filter)
        .with(tracing_subscriber::fmt::layer().with_writer(std::io::stdout))
        .with(tracing_subscriber::fmt::layer().with_ansi(false).with_writer(non_blocking_file));

    // Initialize subscriber if not already initialized
    let _ = subscriber.try_init();

    tracing::info!(
        target: "SYSTEM",
        "Enterprise logging initialized. Log files path: {}",
        log_dir.display()
    );

    Ok((rx, LoggerGuard(Some(guard))))
}

pub fn broadcast_log(level: &str, target: &str, message: &str) {
    let entry = LogEntry::new(level, target, message);
    if let Some(sender) = LOG_SENDER.get() {
        let _ = sender.send(entry);
    }
}

pub fn subscribe_logs() -> Option<broadcast::Receiver<LogEntry>> {
    LOG_SENDER.get().map(|tx| tx.subscribe())
}

pub fn read_recent_logs(max_lines: usize) -> Vec<LogEntry> {
    let log_dir = get_log_dir();
    let mut entries = Vec::new();

    // Find the latest log file in log_dir
    if let Ok(read_dir) = fs::read_dir(&log_dir) {
        let mut files: Vec<PathBuf> = read_dir
            .filter_map(|res| res.ok().map(|e| e.path()))
            .filter(|p| p.extension().is_some_and(|ext| ext == "log"))
            .collect();
        files.sort();

        if let Some(latest_file) = files.last() {
            if let Ok(file) = File::open(latest_file) {
                let reader = BufReader::new(file);
                let lines: Vec<String> = reader.lines().map_while(Result::ok).collect();
                let start_idx = if lines.len() > max_lines {
                    lines.len() - max_lines
                } else {
                    0
                };

                for line in &lines[start_idx..] {
                    // Line format from fmt layer: "2026-09-25T... LEVEL target: message"
                    entries.push(LogEntry::new("INFO", "LOGFILE", line));
                }
            }
        }
    }

    entries
}
