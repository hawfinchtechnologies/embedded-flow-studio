use super::*;

#[test]
fn test_resolve_all_seven_supported_targets() {
    let esp32 = resolve_target_fqbn("esp32", 921600).unwrap();
    assert_eq!(esp32.compile_fqbn, "esp32:esp32:esp32");
    assert_eq!(esp32.upload_fqbn, "esp32:esp32:esp32:UploadSpeed=921600");
    assert_eq!(esp32.core_id, ESP32_CORE_ID);
    assert_eq!(esp32.package_index_url, Some(ESP32_PACKAGE_INDEX_URL));

    let s3 = resolve_target_fqbn("esp32s3", 460800).unwrap();
    assert_eq!(s3.compile_fqbn, "esp32:esp32:esp32s3:CDCOnBoot=cdc");
    assert_eq!(s3.upload_fqbn, "esp32:esp32:esp32s3:CDCOnBoot=cdc,UploadSpeed=460800");

    let c3 = resolve_target_fqbn("esp32c3", 0).unwrap();
    assert_eq!(c3.compile_fqbn, "esp32:esp32:esp32c3:CDCOnBoot=cdc");
    assert_eq!(c3.upload_fqbn, "esp32:esp32:esp32c3:CDCOnBoot=cdc,UploadSpeed=115200");

    let c6 = resolve_target_fqbn("esp32c6", 1500000).unwrap();
    assert_eq!(c6.compile_fqbn, "esp32:esp32:esp32c6:CDCOnBoot=cdc");
    assert_eq!(c6.upload_fqbn, "esp32:esp32:esp32c6:CDCOnBoot=cdc,UploadSpeed=1500000");
    assert_eq!(c6.min_core_note, Some(">= 3.0.0"));

    let e8266 = resolve_target_fqbn("esp8266", 74880).unwrap();
    assert_eq!(e8266.compile_fqbn, "esp8266:esp8266:nodemcuv2");
    assert_eq!(e8266.upload_fqbn, "esp8266:esp8266:nodemcuv2:baud=74880");
    assert_eq!(e8266.core_id, ESP8266_CORE_ID);
    assert_eq!(e8266.package_index_url, Some(ESP8266_PACKAGE_INDEX_URL));

    let rp = resolve_target_fqbn("rp2040", 115200).unwrap();
    assert_eq!(rp.compile_fqbn, "rp2040:rp2040:rpipico");
    assert_eq!(rp.upload_fqbn, "rp2040:rp2040:rpipico");

    let stm = resolve_target_fqbn("stm32f401", 115200).unwrap();
    assert_eq!(stm.compile_fqbn, "STMicroelectronics:stm32:GenF4:pnum=BLACKPILL_F401CE");
}

#[test]
fn test_rejects_empty_and_whitespace_target_with_board_selection_error() {
    for empty in ["", " ", "\t\n"] {
        let err = resolve_target_fqbn(empty, 115200).unwrap_err().to_string();
        assert!(
            err.contains("No Target Silicon selected"),
            "expected board selection error for '{empty}', got: {err}"
        );
    }
    // Whitespace-padded target IDs must still be rejected by the strict allowlist
    assert!(resolve_target_fqbn(" esp32 ", 115200).is_err());
}

#[test]
fn test_rejects_unknown_injected_targets_and_invalid_bauds() {
    for bad in ["", "unknown", "esp32; rm -rf /", "esp32:esp32:esp32", "../esp32", "esp32\n--x"] {
        assert!(resolve_target_fqbn(bad, 115200).is_err(), "expected rejection for '{bad}'");
    }
    assert!(resolve_target_fqbn("esp8266", 1500000).is_err());
    assert!(resolve_target_fqbn("esp8266", 2000000).is_err());
    assert!(resolve_target_fqbn("esp32", 74880).is_err());
    assert!(resolve_target_fqbn("esp32", 12345).is_err());
    assert!(resolve_target_fqbn("rp2040", 1500000).is_err());
}

#[test]
fn test_parse_installed_cores_table_json_and_edge_cases() {
    let table = "Warning: index stale\nError: network offline\nID                Installed Latest Name\nesp32:esp32       3.1.1     3.1.1  esp32\nesp8266:esp8266   3.1.2     3.1.2  esp8266\n";
    assert_eq!(parse_installed_cores(table), vec!["esp32:esp32", "esp8266:esp8266"]);
    assert_eq!(
        parse_installed_core_versions(table),
        vec![
            ("esp32:esp32".to_string(), Some("3.1.1".to_string())),
            ("esp8266:esp8266".to_string(), Some("3.1.2".to_string())),
        ]
    );

    let json_v1 = r#"{"platforms":[{"id":"esp32:esp32","installed_version":"2.0.17"},{"id":"rp2040:rp2040","installed":"4.1.0"}]}"#;
    assert_eq!(parse_installed_cores(json_v1), vec!["esp32:esp32", "rp2040:rp2040"]);
    assert_eq!(
        parse_installed_core_versions(json_v1),
        vec![
            ("esp32:esp32".to_string(), Some("2.0.17".to_string())),
            ("rp2040:rp2040".to_string(), Some("4.1.0".to_string())),
        ]
    );

    let json_arr = r#"[{"id":"esp8266:esp8266"},{"id":"esp8266:esp8266"}]"#;
    assert_eq!(parse_installed_cores(json_arr), vec!["esp8266:esp8266"]);

    // P2-1: JSON object with platforms:null or empty object must return empty, never fall back to tabular
    assert!(parse_installed_cores(r#"{"platforms":null}"#).is_empty());
    assert!(parse_installed_cores("{}").is_empty());
    assert!(parse_installed_cores("Warning: something went wrong\nError: invalid index\n").is_empty());
    assert!(parse_installed_cores("No platforms installed.\n").is_empty());
    assert!(parse_installed_cores("   ").is_empty());
}

#[test]
fn test_is_valid_core_id_and_semver_major() {
    assert!(is_valid_core_id("esp32:esp32"));
    assert!(is_valid_core_id("STMicroelectronics:stm32"));
    assert!(is_valid_core_id("my-vendor:arch_2"));
    assert!(!is_valid_core_id("Warning:"));
    assert!(!is_valid_core_id(":esp32"));
    assert!(!is_valid_core_id("esp32:esp32:esp32"));
    assert!(!is_valid_core_id(r#"{"platforms":null}"#));

    assert_eq!(parse_semver_major("3.1.1"), Some(3));
    assert_eq!(parse_semver_major("2.0.17"), Some(2));
    assert_eq!(parse_semver_major("v3.0.0"), Some(3));
    assert_eq!(parse_semver_major("latest"), None);
    assert_eq!(parse_semver_major(""), None);
}
