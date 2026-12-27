use serde::Serialize;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

use crate::{lyrics, AppState};

#[cfg(target_os = "windows")]
use windows::{
    Media::Control::{
        GlobalSystemMediaTransportControlsSession,
        GlobalSystemMediaTransportControlsSessionManager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus,
    },
    Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED},
};

const FILETIME_UNIX_EPOCH_TICKS: i64 = 116_444_736_000_000_000;
const TICKS_PER_MS: i64 = 10_000;
const STALE_TIMESTAMP_MAX_MS: i64 = 120_000;

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SmtcSnapshot {
    pub has_session: bool,
    pub source_app: String,
    pub is_netease: bool,
    pub title: String,
    pub artist: String,
    pub status: String,
    pub is_playing: bool,
    pub position_ms: i64,
    pub duration_ms: i64,
    pub last_updated_unix_ms: i64,
    pub server_now_unix_ms: i64,
    pub playback_rate: f64,
    pub has_timeline: bool,
    pub track_key: String,
}

impl SmtcSnapshot {
    pub fn empty(now_ms: i64) -> Self {
        Self {
            has_session: false,
            source_app: String::new(),
            is_netease: false,
            title: String::new(),
            artist: String::new(),
            status: "none".to_string(),
            is_playing: false,
            position_ms: 0,
            duration_ms: 0,
            last_updated_unix_ms: 0,
            server_now_unix_ms: now_ms,
            playback_rate: 1.0,
            has_timeline: false,
            track_key: String::new(),
        }
    }
}

pub fn has_valid_timeline(pos_ms: i64, dur_ms: i64, universal_time: i64) -> bool {
    pos_ms > 0 || dur_ms > 0 || universal_time > FILETIME_UNIX_EPOCH_TICKS
}

pub fn now_unix_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// Converts Windows WinRT `DateTime.UniversalTime` (100ns ticks since 1601-01-01 UTC)
/// into Unix epoch milliseconds. Falls back to `server_now_ms` if zero/invalid/stale (>120s).
pub fn filetime_ticks_to_unix_ms(universal_time: i64, server_now_ms: i64) -> i64 {
    if universal_time <= FILETIME_UNIX_EPOCH_TICKS {
        return server_now_ms;
    }
    let unix_ms = (universal_time - FILETIME_UNIX_EPOCH_TICKS) / TICKS_PER_MS;
    if (server_now_ms - unix_ms).abs() > STALE_TIMESTAMP_MAX_MS {
        server_now_ms
    } else {
        unix_ms
    }
}

fn is_netease_app_id(source_app: &str) -> bool {
    let lower = source_app.to_lowercase();
    lower.contains("cloudmusic") || lower.contains("netease")
}

pub fn make_track_key(title: &str, artist: &str) -> String {
    let t = title.trim();
    let a = artist.trim();
    if t.is_empty() && a.is_empty() {
        String::new()
    } else {
        format!("{}::{}", t.to_lowercase(), a.to_lowercase())
    }
}

pub fn spawn_smtc_monitor(app: AppHandle) {
    #[cfg(target_os = "windows")]
    {
        std::thread::Builder::new()
            .name("kazeuta-smtc-monitor".to_string())
            .spawn(move || monitor_loop(app))
            .expect("failed to spawn SMTC monitor thread");
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = app;
    }
}

#[cfg(target_os = "windows")]
fn monitor_loop(app: AppHandle) {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }

    let manager = loop {
        match GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
            .and_then(|op| op.get())
        {
            Ok(mgr) => {
                crate::log_line("smtc: session manager acquired");
                break mgr;
            }
            Err(err) => {
                crate::log_line(&format!("smtc: waiting for session manager ({err:?})"));
                std::thread::sleep(Duration::from_secs(2));
            }
        }
    };

    let generation: Arc<AtomicU64> = app.state::<AppState>().fetch_generation.clone();
    let mut last_snapshot: Option<SmtcSnapshot> = None;
    let mut last_track_key = String::new();
    let mut last_emit_instant = Instant::now() - Duration::from_secs(10);

    loop {
        let now_ms = now_unix_ms();
        let snapshot = read_best_session(&manager, now_ms).unwrap_or_else(|| SmtcSnapshot::empty(now_ms));

        let track_changed = !snapshot.track_key.is_empty() && snapshot.track_key != last_track_key;
        let state_changed = match &last_snapshot {
            None => true,
            Some(prev) => {
                let timeline_changed = if snapshot.has_timeline || prev.has_timeline {
                    prev.last_updated_unix_ms != snapshot.last_updated_unix_ms
                        || (prev.position_ms - snapshot.position_ms).abs() > 250
                } else {
                    false
                };
                prev.has_session != snapshot.has_session
                    || prev.track_key != snapshot.track_key
                    || prev.status != snapshot.status
                    || prev.is_playing != snapshot.is_playing
                    || prev.has_timeline != snapshot.has_timeline
                    || timeline_changed
            }
        };
        let periodic_sync = snapshot.is_playing
            && snapshot.has_timeline
            && last_emit_instant.elapsed() >= Duration::from_millis(1500);

        if track_changed {
            last_track_key = snapshot.track_key.clone();
            crate::log_line(&format!(
                "smtc: track changed -> '{}' by '{}' (source={}, status={}, has_timeline={}, pos={}ms, dur={}ms)",
                snapshot.title,
                snapshot.artist,
                snapshot.source_app,
                snapshot.status,
                snapshot.has_timeline,
                snapshot.position_ms,
                snapshot.duration_ms
            ));

            let gen = generation.fetch_add(1, Ordering::SeqCst) + 1;
            let app_clone = app.clone();
            let gen_clone = generation.clone();
            let tk = snapshot.track_key.clone();
            let title = snapshot.title.clone();
            let artist = snapshot.artist.clone();
            let duration_ms = snapshot.duration_ms;

            tauri::async_runtime::spawn(async move {
                let state = app_clone.state::<AppState>();
                let payload = lyrics::fetch_or_load_lyrics(
                    &state.http_client,
                    &state.lyric_cache,
                    &tk,
                    &title,
                    &artist,
                    duration_ms,
                    false,
                )
                .await;

                if gen_clone.load(Ordering::SeqCst) != gen {
                    return;
                }
                if let Ok(mut guard) = state.latest_lyrics.lock() {
                    *guard = Some(payload.clone());
                }
                let _ = app_clone.emit("lyrics-updated", &payload);
            });
        } else if !snapshot.has_session && !last_track_key.is_empty() {
            crate::log_line("smtc: active session closed");
            last_track_key.clear();
        }

        if state_changed || periodic_sync || track_changed {
            if let Ok(mut guard) = app.state::<AppState>().latest_playback.lock() {
                *guard = Some(snapshot.clone());
            }
            let _ = app.emit("smtc-playback", &snapshot);
            last_snapshot = Some(snapshot);
            last_emit_instant = Instant::now();
        }

        std::thread::sleep(Duration::from_millis(200));
    }
}

#[cfg(target_os = "windows")]
fn read_best_session(
    manager: &GlobalSystemMediaTransportControlsSessionManager,
    now_ms: i64,
) -> Option<SmtcSnapshot> {
    let mut netease_playing: Option<(GlobalSystemMediaTransportControlsSession, String)> = None;
    let mut netease_any: Option<(GlobalSystemMediaTransportControlsSession, String)> = None;
    let mut other_playing: Option<(GlobalSystemMediaTransportControlsSession, String)> = None;

    if let Ok(sessions) = manager.GetSessions() {
        let count = sessions.Size().unwrap_or(0);
        for i in 0..count {
            let Ok(session) = sessions.GetAt(i) else {
                continue;
            };
            let source_app = session
                .SourceAppUserModelId()
                .map(|s| s.to_string_lossy())
                .unwrap_or_default();
            let playing = session
                .GetPlaybackInfo()
                .and_then(|info| info.PlaybackStatus())
                .map(|st| st == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing)
                .unwrap_or(false);

            if is_netease_app_id(&source_app) {
                if playing && netease_playing.is_none() {
                    netease_playing = Some((session, source_app));
                } else if netease_any.is_none() {
                    netease_any = Some((session, source_app));
                }
            } else if playing && other_playing.is_none() {
                other_playing = Some((session, source_app));
            }
        }
    }

    let chosen = netease_playing
        .or(netease_any)
        .or_else(|| {
            manager.GetCurrentSession().ok().map(|s| {
                let id = s
                    .SourceAppUserModelId()
                    .map(|h| h.to_string_lossy())
                    .unwrap_or_default();
                (s, id)
            })
        })
        .or(other_playing);

    let (session, source_app) = chosen?;
    let is_netease = is_netease_app_id(&source_app);

    let (title, artist) = match session.TryGetMediaPropertiesAsync().and_then(|op| op.get()) {
        Ok(props) => (
            props.Title().map(|s| s.to_string_lossy()).unwrap_or_default(),
            props.Artist().map(|s| s.to_string_lossy()).unwrap_or_default(),
        ),
        Err(_) => (String::new(), String::new()),
    };

    let (status_str, is_playing, playback_rate) = match session.GetPlaybackInfo() {
        Ok(info) => {
            let status = info.PlaybackStatus().ok();
            let (st_str, playing) = match status {
                Some(GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing) => ("playing", true),
                Some(GlobalSystemMediaTransportControlsSessionPlaybackStatus::Paused) => ("paused", false),
                Some(GlobalSystemMediaTransportControlsSessionPlaybackStatus::Stopped) => ("stopped", false),
                Some(GlobalSystemMediaTransportControlsSessionPlaybackStatus::Closed) => ("closed", false),
                Some(GlobalSystemMediaTransportControlsSessionPlaybackStatus::Changing) => ("changing", false),
                Some(GlobalSystemMediaTransportControlsSessionPlaybackStatus::Opened) => ("opened", false),
                _ => ("unknown", false),
            };
            let rate = info
                .PlaybackRate()
                .ok()
                .and_then(|r| r.Value().ok())
                .filter(|v| *v > 0.1 && *v < 4.0)
                .unwrap_or(1.0);
            (st_str.to_string(), playing, rate)
        }
        Err(_) => ("unknown".to_string(), false, 1.0),
    };

    let (position_ms, duration_ms, last_updated_unix_ms, has_timeline) =
        match session.GetTimelineProperties() {
            Ok(tl) => {
                let pos = tl.Position().map(|d| d.Duration / TICKS_PER_MS).unwrap_or(0).max(0);
                let dur = tl.EndTime().map(|d| d.Duration / TICKS_PER_MS).unwrap_or(0).max(0);
                let dt_ticks = tl.LastUpdatedTime().map(|dt| dt.UniversalTime).unwrap_or(0);
                let valid = has_valid_timeline(pos, dur, dt_ticks);
                let updated = if valid {
                    filetime_ticks_to_unix_ms(dt_ticks, now_ms)
                } else {
                    0
                };
                (pos, dur, updated, valid)
            }
            Err(_) => (0, 0, 0, false),
        };

    let track_key = make_track_key(&title, &artist);

    Some(SmtcSnapshot {
        has_session: true,
        source_app,
        is_netease,
        title,
        artist,
        status: status_str,
        is_playing,
        position_ms,
        duration_ms,
        last_updated_unix_ms,
        server_now_unix_ms: now_ms,
        playback_rate,
        has_timeline,
        track_key,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_filetime_ticks_to_unix_ms_valid() {
        let server_now = 1_760_000_000_000i64;
        let expected_unix = server_now - 2_500;
        let ticks = FILETIME_UNIX_EPOCH_TICKS + expected_unix * TICKS_PER_MS;
        assert_eq!(filetime_ticks_to_unix_ms(ticks, server_now), expected_unix);
    }

    #[test]
    fn test_filetime_ticks_to_unix_ms_zero_fallback() {
        let server_now = 1_760_000_000_000i64;
        assert_eq!(filetime_ticks_to_unix_ms(0, server_now), server_now);
    }

    #[test]
    fn test_filetime_ticks_to_unix_ms_stale_fallback() {
        let server_now = 1_760_000_000_000i64;
        let very_old_unix = server_now - 300_000;
        let ticks = FILETIME_UNIX_EPOCH_TICKS + very_old_unix * TICKS_PER_MS;
        assert_eq!(filetime_ticks_to_unix_ms(ticks, server_now), server_now);
    }

    #[test]
    fn test_has_valid_timeline() {
        assert!(!has_valid_timeline(0, 0, 0));
        assert!(has_valid_timeline(1200, 0, 0));
        assert!(has_valid_timeline(0, 180_000, 0));
        assert!(has_valid_timeline(0, 0, FILETIME_UNIX_EPOCH_TICKS + 10_000));
    }
}
