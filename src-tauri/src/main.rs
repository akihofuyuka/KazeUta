#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod autostart;
mod config;
mod logger;
mod lyrics;
mod smtc;
mod tray;
mod window;

pub use logger::log_line;

use lyrics::{LyricCache, LyricPayload};
use serde::Serialize;
use smtc::SmtcSnapshot;
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{menu::CheckMenuItem, AppHandle, Emitter, State, WebviewWindowBuilder, Wry};
use window::MonitorChoice;

pub struct AppState {
    pub click_through: AtomicBool,
    pub lyrics_visible: AtomicBool,
    pub always_on_top: AtomicBool,
    pub latest_playback: Mutex<Option<SmtcSnapshot>>,
    pub latest_lyrics: Mutex<Option<LyricPayload>>,
    pub tray_click_through_item: Mutex<Option<CheckMenuItem<Wry>>>,
    pub tray_lyrics_item: Mutex<Option<CheckMenuItem<Wry>>>,
    pub tray_always_on_top_item: Mutex<Option<CheckMenuItem<Wry>>>,
    pub tray_autostart_item: Mutex<Option<CheckMenuItem<Wry>>>,
    pub selected_monitor_name: Mutex<Option<String>>,
    pub monitor_items: Mutex<Vec<MonitorChoice>>,
    pub lyric_cache: LyricCache,
    pub fetch_generation: Arc<AtomicU64>,
    pub http_client: reqwest::Client,
}

impl AppState {
    fn new(always_on_top: bool) -> Self {
        Self {
            click_through: AtomicBool::new(true),
            lyrics_visible: AtomicBool::new(true),
            always_on_top: AtomicBool::new(always_on_top),
            latest_playback: Mutex::new(None),
            latest_lyrics: Mutex::new(None),
            tray_click_through_item: Mutex::new(None),
            tray_lyrics_item: Mutex::new(None),
            tray_always_on_top_item: Mutex::new(None),
            tray_autostart_item: Mutex::new(None),
            selected_monitor_name: Mutex::new(None),
            monitor_items: Mutex::new(Vec::new()),
            lyric_cache: Mutex::new(HashMap::new()),
            fetch_generation: Arc::new(AtomicU64::new(0)),
            http_client: lyrics::build_http_client(),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppStateEvent {
    pub click_through: bool,
    pub lyrics_visible: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct InitialStatePayload {
    click_through: bool,
    lyrics_visible: bool,
    playback: Option<SmtcSnapshot>,
    lyrics: Option<LyricPayload>,
}

#[tauri::command]
fn get_initial_state(state: State<'_, AppState>) -> InitialStatePayload {
    let playback = state.latest_playback.lock().ok().and_then(|g| g.clone());
    let lyrics = state.latest_lyrics.lock().ok().and_then(|g| g.clone());
    log_line(&format!(
        "ipc: get_initial_state playback={} lyrics_lines={}",
        playback
            .as_ref()
            .map(|p| p.title.as_str())
            .unwrap_or("<none>"),
        lyrics.as_ref().map(|l| l.lines.len()).unwrap_or(0)
    ));
    InitialStatePayload {
        click_through: state.click_through.load(Ordering::SeqCst),
        lyrics_visible: state.lyrics_visible.load(Ordering::SeqCst),
        playback,
        lyrics,
    }
}

#[tauri::command]
fn frontend_log(msg: String) {
    log_line(&format!("frontend: {msg}"));
}

#[tauri::command]
fn set_click_through(app: AppHandle, state: State<'_, AppState>, enabled: bool) {
    window::apply_click_through(&app, &state, enabled);
}

#[tauri::command]
fn set_always_on_top(app: AppHandle, state: State<'_, AppState>, enabled: bool) {
    window::apply_always_on_top(&app, &state, enabled);
}

#[tauri::command]
async fn refetch_lyrics(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<LyricPayload>, String> {
    let Some(snap) = state.latest_playback.lock().ok().and_then(|g| g.clone()) else {
        return Ok(None);
    };
    if snap.track_key.is_empty() {
        return Ok(None);
    }

    let gen = state.fetch_generation.fetch_add(1, Ordering::SeqCst) + 1;
    let payload = lyrics::fetch_or_load_lyrics(
        &state.http_client,
        &state.lyric_cache,
        &snap.track_key,
        &snap.title,
        &snap.artist,
        snap.duration_ms,
        true,
    )
    .await;

    if state.fetch_generation.load(Ordering::SeqCst) != gen {
        return Ok(None);
    }
    if let Ok(mut guard) = state.latest_lyrics.lock() {
        *guard = Some(payload.clone());
    }
    let _ = app.emit("lyrics-updated", &payload);
    Ok(Some(payload))
}

fn main() {
    logger::init_log();
    let cfg = config::load_config();
    let initial_always_on_top = cfg.always_on_top.unwrap_or(true);

    tauri::Builder::default()
        .manage(AppState::new(initial_always_on_top))
        .invoke_handler(tauri::generate_handler![
            get_initial_state,
            set_click_through,
            set_always_on_top,
            refetch_lyrics,
            frontend_log
        ])
        .setup(move |app| {
            let window_config = app
                .config()
                .app
                .windows
                .first()
                .expect("main window config must exist")
                .clone();
            let mut builder = WebviewWindowBuilder::from_config(app.handle(), &window_config)?;
            if let Some(webview_dir) = config::webview_data_dir() {
                builder = builder.data_directory(webview_dir);
            }
            let main_window = builder.build()?;
            let monitors = main_window.available_monitors().unwrap_or_default();
            let primary = main_window.primary_monitor().ok().flatten();
            let primary_name = primary.as_ref().and_then(|m| m.name().cloned());
            let initial_monitor_name = window::configure_overlay_window(
                &main_window,
                &monitors,
                primary.as_ref(),
                cfg.selected_monitor.as_deref(),
                initial_always_on_top,
            );

            tray::build_tray(
                app,
                &monitors,
                primary_name.as_deref(),
                initial_monitor_name,
                initial_always_on_top,
            )?;

            smtc::spawn_smtc_monitor(app.handle().clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running KazeUta");
}
