use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::sync::OnceLock;

use crate::config;
use crate::smtc;

fn log_path() -> Option<PathBuf> {
    static PATH: OnceLock<Option<PathBuf>> = OnceLock::new();
    PATH.get_or_init(|| Some(config::app_data_dir()?.join("kazeuta.log")))
        .clone()
}

pub fn init_log() {
    if let Some(path) = log_path() {
        let _ = fs::write(&path, "");
    }
    log_line("KazeUta starting...");
}

pub fn log_line(msg: &str) {
    let ts = smtc::now_unix_ms();
    let line = format!("[{ts}] {msg}\n");
    if let Some(path) = log_path() {
        if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(path) {
            let _ = f.write_all(line.as_bytes());
        }
    }
    #[cfg(debug_assertions)]
    print!("{line}");
}
