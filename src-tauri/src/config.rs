use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub selected_monitor: Option<String>,
    #[serde(default)]
    pub always_on_top: Option<bool>,
}

pub fn app_data_dir() -> Option<PathBuf> {
    let base = std::env::var_os("LOCALAPPDATA")?;
    let dir = PathBuf::from(base).join("KazeUta");
    let _ = fs::create_dir_all(&dir);
    Some(dir)
}

fn config_path() -> Option<PathBuf> {
    Some(app_data_dir()?.join("config.json"))
}

pub fn parse_config(raw: &str) -> AppConfig {
    serde_json::from_str(raw.trim_start_matches('\u{feff}')).unwrap_or_default()
}

pub fn load_config() -> AppConfig {
    let Some(path) = config_path() else {
        return AppConfig::default();
    };
    fs::read_to_string(path)
        .ok()
        .map(|s| parse_config(&s))
        .unwrap_or_default()
}

pub fn save_config(cfg: &AppConfig) {
    if let Some(path) = config_path() {
        if let Ok(json) = serde_json::to_string_pretty(cfg) {
            let _ = fs::write(path, json);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_config_strips_utf8_bom() {
        let with_bom = "\u{feff}{\"selectedMonitor\":\"\\\\\\\\.\\\\DISPLAY2\"}";
        let cfg = parse_config(with_bom);
        assert_eq!(cfg.selected_monitor.as_deref(), Some("\\\\.\\DISPLAY2"));
    }

    #[test]
    fn test_parse_config_invalid_falls_back_default() {
        assert_eq!(parse_config("not json"), AppConfig::default());
    }
}
