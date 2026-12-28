use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub selected_monitor: Option<String>,
    #[serde(default)]
    pub always_on_top: Option<bool>,
}

pub fn portable_data_dir_from_exe(exe_path: &Path) -> Option<PathBuf> {
    Some(exe_path.parent()?.join("data"))
}

fn ensure_writable_dir(dir: &Path) -> bool {
    if fs::create_dir_all(dir).is_err() {
        return false;
    }
    let probe = dir.join(".kazeuta_write_probe");
    if fs::write(&probe, b"").is_ok() {
        let _ = fs::remove_file(&probe);
        true
    } else {
        false
    }
}

pub fn app_data_dir() -> Option<PathBuf> {
    static DIR: OnceLock<Option<PathBuf>> = OnceLock::new();
    DIR.get_or_init(|| {
        if let Some(portable) = std::env::current_exe()
            .ok()
            .and_then(|exe| portable_data_dir_from_exe(&exe))
        {
            if ensure_writable_dir(&portable) {
                return Some(portable);
            }
        }
        let base = std::env::var_os("LOCALAPPDATA")?;
        let dir = PathBuf::from(base).join("KazeUta");
        let _ = fs::create_dir_all(&dir);
        Some(dir)
    })
    .clone()
}

pub fn webview_data_dir() -> Option<PathBuf> {
    let dir = app_data_dir()?.join("webview");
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

    #[test]
    fn test_portable_data_dir_from_exe() {
        let exe = Path::new(r"C:\Apps\KazeUta\KazeUta.exe");
        assert_eq!(
            portable_data_dir_from_exe(exe),
            Some(PathBuf::from(r"C:\Apps\KazeUta\data"))
        );
    }
}
