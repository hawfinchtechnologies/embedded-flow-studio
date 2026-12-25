use super::models::AppConfig;
use crate::error::{AppError, AppResult};
use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, RwLock};

pub struct ConfigManager {
    path: PathBuf,
    current: Arc<RwLock<AppConfig>>,
}

impl ConfigManager {
    pub fn new() -> AppResult<Self> {
        let config_dir = dirs::config_dir()
            .map(|p| p.join("embedded-studio"))
            .unwrap_or_else(|| PathBuf::from("./config"));

        fs::create_dir_all(&config_dir).map_err(AppError::Io)?;
        let path = config_dir.join("config.json");

        let initial_config = if path.exists() {
            let data = fs::read_to_string(&path).map_err(AppError::Io)?;
            serde_json::from_str::<AppConfig>(&data).unwrap_or_default()
        } else {
            let default_cfg = AppConfig::default();
            let json_str = serde_json::to_string_pretty(&default_cfg)?;
            fs::write(&path, json_str).map_err(AppError::Io)?;
            default_cfg
        };

        Ok(Self {
            path,
            current: Arc::new(RwLock::new(initial_config)),
        })
    }

    pub fn get(&self) -> AppConfig {
        self.current.read().unwrap_or_else(|e| e.into_inner()).clone()
    }

    pub fn update(&self, new_config: AppConfig) -> AppResult<()> {
        let json_str = serde_json::to_string_pretty(&new_config)?;
        fs::write(&self.path, json_str).map_err(AppError::Io)?;
        let mut lock = self.current.write().unwrap_or_else(|e| e.into_inner());
        *lock = new_config;
        Ok(())
    }

    pub fn get_path(&self) -> PathBuf {
        self.path.clone()
    }
}
