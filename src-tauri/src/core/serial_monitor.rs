use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Runtime};
use tracing::{error, info, warn};

/// Minimal control-line interface for USB CDC DTR/RTS attach and detach signaling.
trait CdcControlLines {
    fn set_dtr(&mut self, level: bool) -> serialport::Result<()>;
    fn set_rts(&mut self, level: bool) -> serialport::Result<()>;
}

impl CdcControlLines for dyn serialport::SerialPort {
    fn set_dtr(&mut self, level: bool) -> serialport::Result<()> {
        self.write_data_terminal_ready(level)
    }

    fn set_rts(&mut self, level: bool) -> serialport::Result<()> {
        self.write_request_to_send(level)
    }
}

/// Assert DTR then RTS on open so ESP32-S3/C3/C6 USB CDC detects host attach
/// without ever entering the `(DTR=false, RTS=true)` hardware reset state.
fn configure_cdc_attach<P: CdcControlLines + ?Sized>(port: &mut P) {
    let _ = port.set_dtr(true);
    let _ = port.set_rts(true);
}

/// Deassert RTS then DTR on close so USB CDC cleanly detects host detach
/// without ever entering the `(DTR=false, RTS=true)` hardware reset state.
fn configure_cdc_detach<P: CdcControlLines + ?Sized>(port: &mut P) {
    let _ = port.set_rts(false);
    let _ = port.set_dtr(false);
}

pub struct ActiveSerialSession {
    pub port_path: String,
    pub stop_flag: Arc<AtomicBool>,
    pub tx_write: Sender<Vec<u8>>,
    pub thread_handle: Option<thread::JoinHandle<()>>,
}

pub struct SerialMonitorManager {
    session: Mutex<Option<ActiveSerialSession>>,
}

impl Default for SerialMonitorManager {
    fn default() -> Self {
        Self::new()
    }
}

impl SerialMonitorManager {
    pub fn new() -> Self {
        Self {
            session: Mutex::new(None),
        }
    }

    pub fn start<R: Runtime>(
        &self,
        app_handle: AppHandle<R>,
        port_path: String,
        baud_rate: u32,
    ) -> Result<(), String> {
        self.stop();

        info!(target: "SERIAL_MONITOR", "Opening serial monitor on {} @ {} baud", port_path, baud_rate);

        let mut port = match serialport::new(&port_path, baud_rate)
            .timeout(Duration::from_millis(100))
            .open()
        {
            Ok(p) => p,
            Err(e) => {
                let err_msg = format!("Failed to open port {port_path}: {e}");
                error!(target: "SERIAL_MONITOR", "{}", err_msg);
                return Err(err_msg);
            }
        };

        configure_cdc_attach(port.as_mut());

        let stop_flag = Arc::new(AtomicBool::new(false));
        let thread_stop = Arc::clone(&stop_flag);
        let (tx_write, rx_write) = channel::<Vec<u8>>();
        let thread_port_path = port_path.clone();

        let handle = thread::spawn(move || {
            let mut buf = [0u8; 1024];
            info!(target: "SERIAL_MONITOR", "Reader loop active for {}", thread_port_path);

            while !thread_stop.load(Ordering::SeqCst) {
                // 1. Process outgoing writes
                while let Ok(outgoing) = rx_write.try_recv() {
                    if let Err(e) = port.write_all(&outgoing) {
                        warn!(target: "SERIAL_MONITOR", "Failed writing serial data: {e}");
                    }
                }

                // 2. Read incoming serial bytes
                match port.read(&mut buf) {
                    Ok(n) if n > 0 => {
                        let text = String::from_utf8_lossy(&buf[..n]).to_string();
                        let _ = app_handle.emit("serial-data", text);
                    }
                    Ok(_) => {}
                    Err(ref e) if e.kind() == std::io::ErrorKind::TimedOut => {}
                    Err(e) => {
                        if !thread_stop.load(Ordering::SeqCst) {
                            warn!(target: "SERIAL_MONITOR", "Read error: {e}");
                        }
                        break;
                    }
                }
            }

            configure_cdc_detach(port.as_mut());
            info!(target: "SERIAL_MONITOR", "Reader loop terminated for {}", thread_port_path);
        });

        let mut lock = self.session.lock().unwrap_or_else(|e| e.into_inner());
        *lock = Some(ActiveSerialSession {
            port_path,
            stop_flag,
            tx_write,
            thread_handle: Some(handle),
        });

        Ok(())
    }

    pub fn stop(&self) {
        let mut lock = self.session.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(mut session) = lock.take() {
            session.stop_flag.store(true, Ordering::SeqCst);
            if let Some(handle) = session.thread_handle.take() {
                let _ = handle.join();
            }
            info!(target: "SERIAL_MONITOR", "Closed serial monitor on {}", session.port_path);
        }
    }

    pub fn send(&self, data: Vec<u8>) -> Result<(), String> {
        let lock = self.session.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(ref session) = *lock {
            session.tx_write.send(data).map_err(|e| e.to_string())
        } else {
            Err("Serial monitor is not currently connected".into())
        }
    }

    pub fn is_connected(&self) -> bool {
        self.session.lock().unwrap_or_else(|e| e.into_inner()).is_some()
    }
}

#[cfg(test)]
mod tests {
    use super::{configure_cdc_attach, configure_cdc_detach, CdcControlLines};

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    enum LineOp {
        Dtr(bool),
        Rts(bool),
    }

    #[derive(Default)]
    struct MockCdcPort {
        ops: Vec<LineOp>,
        dtr: bool,
        rts: bool,
        entered_reset_state: bool,
        fail_dtr: bool,
    }

    impl MockCdcPort {
        fn record_state(&mut self) {
            // Classic ESP auto-reset circuit pulls EN low when DTR=false && RTS=true.
            if !self.dtr && self.rts {
                self.entered_reset_state = true;
            }
        }
    }

    impl CdcControlLines for MockCdcPort {
        fn set_dtr(&mut self, level: bool) -> serialport::Result<()> {
            self.ops.push(LineOp::Dtr(level));
            self.dtr = level;
            self.record_state();
            if self.fail_dtr {
                return Err(serialport::Error::new(
                    serialport::ErrorKind::Unknown,
                    "simulated DTR failure",
                ));
            }
            Ok(())
        }

        fn set_rts(&mut self, level: bool) -> serialport::Result<()> {
            self.ops.push(LineOp::Rts(level));
            self.rts = level;
            self.record_state();
            Ok(())
        }
    }

    #[test]
    fn cdc_attach_asserts_dtr_before_rts_without_reset() {
        let mut port = MockCdcPort::default();
        configure_cdc_attach(&mut port);
        assert_eq!(port.ops, vec![LineOp::Dtr(true), LineOp::Rts(true)]);
        assert!(!port.entered_reset_state);
    }

    #[test]
    fn cdc_detach_deasserts_rts_before_dtr_without_reset() {
        let mut port = MockCdcPort {
            dtr: true,
            rts: true,
            ..Default::default()
        };
        configure_cdc_detach(&mut port);
        assert_eq!(port.ops, vec![LineOp::Rts(false), LineOp::Dtr(false)]);
        assert!(!port.entered_reset_state);
    }

    #[test]
    fn cdc_full_cycle_never_triggers_reset_and_tolerates_dtr_errors() {
        let mut port = MockCdcPort {
            fail_dtr: true,
            ..Default::default()
        };
        configure_cdc_attach(&mut port);
        configure_cdc_detach(&mut port);
        assert_eq!(
            port.ops,
            vec![
                LineOp::Dtr(true),
                LineOp::Rts(true),
                LineOp::Rts(false),
                LineOp::Dtr(false),
            ]
        );
        assert!(!port.entered_reset_state);
    }
}
