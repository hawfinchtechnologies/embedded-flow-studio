use serde::{Deserialize, Serialize};
use serialport::{available_ports, SerialPortType};
use std::path::Path;
use tracing::debug;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveredDevice {
    pub port_name: String,
    pub path: String,
    pub is_usb: bool,
    pub vid: Option<String>,
    pub pid: Option<String>,
    pub manufacturer: Option<String>,
    pub product_name: Option<String>,
    pub serial_number: Option<String>,
    pub detected_chip: String,
}

pub struct DeviceScanner;

impl DeviceScanner {
    /// Scans the operating system for real hardware serial and USB communication ports.
    pub fn scan_ports() -> Vec<DiscoveredDevice> {
        let mut devices = Vec::new();

        // 1. Primary: Cross-platform serialport enumeration (IOKit on macOS, udev on Linux, SetupAPI on Windows)
        if let Ok(ports) = available_ports() {
            debug!(target: "SERIAL", "Enumerated {} raw system port(s)", ports.len());
            for p in ports {
                let name = p.port_name;

                // macOS filtering: ignore /dev/tty.* duplicates and non-USB ports (e.g. Bluetooth audio)
                if cfg!(target_os = "macos") {
                    if name.starts_with("/dev/tty.") {
                        continue;
                    }
                    let is_usb_name = name.contains("usbserial")
                        || name.contains("usbmodem")
                        || name.contains("SLAB")
                        || name.contains("wchusb");
                    if !is_usb_name && !matches!(p.port_type, SerialPortType::UsbPort(_)) {
                        continue;
                    }
                }

                let (is_usb, vid, pid, manufacturer, product_name, serial_number) = match &p.port_type {
                    SerialPortType::UsbPort(usb) => (
                        true,
                        Some(format!("{:04x}", usb.vid)),
                        Some(format!("{:04x}", usb.pid)),
                        usb.manufacturer.clone(),
                        usb.product.clone(),
                        usb.serial_number.clone(),
                    ),
                    SerialPortType::PciPort => (false, None, None, None, Some("PCI Serial".into()), None),
                    SerialPortType::BluetoothPort => (false, None, None, None, Some("Bluetooth Serial".into()), None),
                    SerialPortType::Unknown => {
                        let is_usb_name = name.contains("usbserial")
                            || name.contains("usbmodem")
                            || name.contains("SLAB")
                            || name.contains("wchusb")
                            || name.contains("ttyUSB")
                            || name.contains("ttyACM")
                            || (cfg!(target_os = "windows") && name.to_uppercase().starts_with("COM"));
                        (is_usb_name, None, None, None, None, None)
                    }
                };

                let detected_chip =
                    identify_usb_chip(vid.as_deref(), pid.as_deref(), product_name.as_deref());
                let short_name = Path::new(&name)
                    .file_name()
                    .map(|f| f.to_string_lossy().to_string())
                    .unwrap_or_else(|| name.clone());

                devices.push(DiscoveredDevice {
                    port_name: short_name,
                    path: name,
                    is_usb,
                    vid,
                    pid,
                    manufacturer,
                    product_name,
                    serial_number,
                    detected_chip,
                });
            }
        }

        // 2. Fallback scan if available_ports returned nothing
        if devices.is_empty() {
            devices = Self::fallback_dev_scan();
        }

        devices.sort_by(|a, b| a.port_name.cmp(&b.port_name));
        debug!(target: "SERIAL", "Discovered {} physical serial device(s)", devices.len());
        devices
    }

    fn fallback_dev_scan() -> Vec<DiscoveredDevice> {
        let mut list = Vec::new();
        if cfg!(target_os = "macos") {
            if let Ok(entries) = std::fs::read_dir("/dev") {
                for entry in entries.flatten() {
                    let file_name = entry.file_name().to_string_lossy().to_string();
                    if (file_name.starts_with("cu.usbserial")
                        || file_name.starts_with("cu.usbmodem")
                        || file_name.starts_with("cu.SLAB")
                        || file_name.starts_with("cu.wchusb"))
                        && !file_name.contains("Bluetooth")
                    {
                        let dev_path = format!("/dev/{file_name}");
                        list.push(DiscoveredDevice {
                            port_name: file_name,
                            path: dev_path,
                            is_usb: true,
                            vid: None,
                            pid: None,
                            manufacturer: None,
                            product_name: Some("USB Serial Device".into()),
                            serial_number: None,
                            detected_chip: "Generic USB Serial Device".into(),
                        });
                    }
                }
            }
        } else if cfg!(target_os = "windows") {
            for i in 1..=32 {
                let port_name = format!("COM{i}");
                if serialport::new(&port_name, 115200).open().is_ok() {
                    list.push(DiscoveredDevice {
                        port_name: port_name.clone(),
                        path: port_name,
                        is_usb: true,
                        vid: None,
                        pid: None,
                        manufacturer: None,
                        product_name: Some("USB Serial Port (Windows)".into()),
                        serial_number: None,
                        detected_chip: "Generic USB Serial Device".into(),
                    });
                }
            }
        } else {
            list = scan_linux_dev_paths(Path::new("/dev"));
        }
        list
    }
}

/// Identifies common microcontroller USB-UART bridges and native USB interfaces by VID/PID.
pub fn identify_usb_chip(vid: Option<&str>, pid: Option<&str>, product: Option<&str>) -> String {
    let vid_norm = vid.map(|s| s.trim().to_ascii_lowercase());
    let pid_norm = pid.map(|s| s.trim().to_ascii_lowercase());
    match (vid_norm.as_deref(), pid_norm.as_deref()) {
        (Some("303a"), Some("1001")) => "Espressif Native USB JTAG/Serial (ESP32-S3 / C3 / C6)".into(),
        (Some("303a"), Some("0002")) => "Espressif Native USB (ESP32-S2)".into(),
        (Some("303a"), _) => "Espressif Systems Device".into(),
        (Some("1a86"), Some("55d3")) => "WCH CH343 USB-Serial (ESP32-S3 / C3 / C6)".into(),
        (Some("1a86"), Some("55d4")) => "WCH CH9102 USB-Serial (ESP32-S2 / S3)".into(),
        (Some("10c4"), Some("ea60")) => "Silicon Labs CP2102 (ESP32 / ESP8266)".into(),
        (Some("1a86"), Some("7523")) => "WCH CH340 USB-Serial (ESP8266 / ESP32 / Arduino)".into(),
        (Some("0403"), Some("6001")) => "FTDI FT232R USB UART".into(),
        (Some("0483"), Some("3748")) | (Some("0483"), Some("374b")) => {
            "STMicroelectronics ST-LINK (STM32)".into()
        }
        (Some("2e8a"), _) => "Raspberry Pi Microcontroller (RP2040)".into(),
        _ => product
            .map(str::to_string)
            .unwrap_or_else(|| "Standard Serial Port".into()),
    }
}

fn scan_linux_dev_paths(dev_dir: &Path) -> Vec<DiscoveredDevice> {
    let mut list = Vec::new();
    for (prefix, label) in [
        ("ttyUSB", "Generic USB Serial"),
        ("ttyACM", "Native USB CDC Serial (ESP32-S3 / C3 / C6 / RP2040)"),
    ] {
        for i in 0..16 {
            let port_name = format!("{prefix}{i}");
            let full_path = dev_dir.join(&port_name);
            if full_path.exists() {
                list.push(DiscoveredDevice {
                    port_name,
                    path: full_path.to_string_lossy().to_string(),
                    is_usb: true,
                    vid: None,
                    pid: None,
                    manufacturer: None,
                    product_name: Some(label.into()),
                    serial_number: None,
                    detected_chip: label.into(),
                });
            }
        }
    }
    list
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_device_scanner_runs_without_panic() {
        let ports = DeviceScanner::scan_ports();
        for p in &ports {
            assert!(!p.path.is_empty());
        }
    }

    #[test]
    fn test_identify_usb_chip_mappings_and_case_insensitivity() {
        assert_eq!(
            identify_usb_chip(Some("303a"), Some("1001"), None),
            "Espressif Native USB JTAG/Serial (ESP32-S3 / C3 / C6)"
        );
        assert_eq!(
            identify_usb_chip(Some("303A"), Some("0002"), None),
            "Espressif Native USB (ESP32-S2)"
        );
        assert_eq!(
            identify_usb_chip(Some("1a86"), Some("55d3"), None),
            "WCH CH343 USB-Serial (ESP32-S3 / C3 / C6)"
        );
        assert_eq!(
            identify_usb_chip(Some("10c4"), Some("ea60"), None),
            "Silicon Labs CP2102 (ESP32 / ESP8266)"
        );
        assert_eq!(
            identify_usb_chip(Some("1a86"), Some("7523"), None),
            "WCH CH340 USB-Serial (ESP8266 / ESP32 / Arduino)"
        );
        assert_eq!(
            identify_usb_chip(None, None, Some("Custom Board")),
            "Custom Board"
        );
        assert_eq!(identify_usb_chip(None, None, None), "Standard Serial Port");
    }

    #[test]
    fn test_linux_fallback_scans_ttyusb_and_ttyacm() {
        let tmp = tempfile::Builder::new()
            .prefix("efs_dev_scan_")
            .tempdir()
            .expect("create temp dev scan dir");
        std::fs::write(tmp.path().join("ttyUSB0"), b"").unwrap();
        std::fs::write(tmp.path().join("ttyACM0"), b"").unwrap();
        std::fs::write(tmp.path().join("ttyS0"), b"").unwrap();

        let found = scan_linux_dev_paths(tmp.path());

        let names: Vec<&str> = found.iter().map(|d| d.port_name.as_str()).collect();
        assert_eq!(names, vec!["ttyUSB0", "ttyACM0"]);
    }
}
