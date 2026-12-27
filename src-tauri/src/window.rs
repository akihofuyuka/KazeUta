use std::sync::atomic::Ordering;
use tauri::{menu::CheckMenuItem, AppHandle, Emitter, Manager, Monitor, Position, Size, WebviewWindow, Wry};

use crate::config::{save_config, AppConfig};
use crate::logger::log_line;
use crate::{AppState, AppStateEvent};

pub struct MonitorChoice {
    pub name: String,
    pub item: CheckMenuItem<Wry>,
}

pub fn click_through_menu_label(enabled: bool) -> &'static str {
    if enabled {
        "切换鼠标穿透 / 调试模式 (当前: 穿透)"
    } else {
        "切换鼠标穿透 / 调试模式 (当前: 调试)"
    }
}

pub fn monitor_key(m: &Monitor, idx: usize) -> String {
    m.name().cloned().unwrap_or_else(|| format!("monitor-{idx}"))
}

pub fn format_monitor_label(m: &Monitor, idx: usize, primary_name: Option<&str>) -> String {
    let key = monitor_key(m, idx);
    let is_primary = primary_name
        .map(|p| p == key)
        .unwrap_or(m.position().x == 0 && m.position().y == 0);
    let role = if is_primary { "主屏" } else { "副屏" };
    let size = m.size();
    format!("屏幕 {} · {} ({}×{})", idx + 1, role, size.width, size.height)
}

fn persist_state(state: &AppState) {
    let selected_monitor = state
        .selected_monitor_name
        .lock()
        .ok()
        .and_then(|g| g.clone());
    let always_on_top = Some(state.always_on_top.load(Ordering::SeqCst));
    save_config(&AppConfig {
        selected_monitor,
        always_on_top,
    });
}

fn apply_no_activate(window: &WebviewWindow, no_activate: bool) {
    #[cfg(target_os = "windows")]
    if let Ok(raw_hwnd) = window.hwnd() {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::WindowsAndMessaging::{
            GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, GWL_EXSTYLE, SWP_FRAMECHANGED,
            SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, WS_EX_NOACTIVATE,
        };
        let hwnd = HWND(raw_hwnd.0);
        unsafe {
            let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            let flag = WS_EX_NOACTIVATE.0 as isize;
            let next = if no_activate { ex | flag } else { ex & !flag };
            if next != ex {
                SetWindowLongPtrW(hwnd, GWL_EXSTYLE, next);
                let _ = SetWindowPos(
                    hwnd,
                    None,
                    0,
                    0,
                    0,
                    0,
                    SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
                );
            }
        }
    }
    #[cfg(not(target_os = "windows"))]
    let _ = (window, no_activate);
}

fn apply_overlay_flags(
    window: &WebviewWindow,
    click_through: bool,
    always_on_top: bool,
) -> tauri::Result<()> {
    let _ = window.set_skip_taskbar(true);
    // While in debug mode (click_through == false), raise temporarily so the dock is reachable.
    let effective_topmost = !click_through || always_on_top;
    if effective_topmost {
        let _ = window.set_always_on_bottom(false);
        let _ = window.set_always_on_top(true);
    } else {
        let _ = window.set_always_on_top(false);
        let _ = window.set_always_on_bottom(true);
    }
    apply_no_activate(window, click_through);
    window.set_ignore_cursor_events(click_through)
}

pub fn move_window_to_monitor(
    window: &WebviewWindow,
    monitor: &Monitor,
    click_through: bool,
    always_on_top: bool,
) {
    let work_area = monitor.work_area();
    // Apply position & size twice so Windows mixed-DPI transitions settle accurately
    let _ = window.set_position(Position::Physical(work_area.position));
    let _ = window.set_size(Size::Physical(work_area.size));
    let _ = window.set_position(Position::Physical(work_area.position));
    let _ = window.set_size(Size::Physical(work_area.size));
    let _ = apply_overlay_flags(window, click_through, always_on_top);

    log_line(&format!(
        "window: placed on monitor '{}' pos=({}, {}) size={}x{} clickThrough={} alwaysOnTop={}",
        monitor.name().map(String::as_str).unwrap_or("unknown"),
        work_area.position.x,
        work_area.position.y,
        work_area.size.width,
        work_area.size.height,
        click_through,
        always_on_top
    ));
}

pub fn configure_overlay_window(
    window: &WebviewWindow,
    monitors: &[Monitor],
    primary: Option<&Monitor>,
    saved_monitor: Option<&str>,
    always_on_top: bool,
) -> Option<String> {
    let primary_name = primary.and_then(|m| m.name().cloned());

    for (i, m) in monitors.iter().enumerate() {
        let wa = m.work_area();
        let key = monitor_key(m, i);
        log_line(&format!(
            "monitor[{i}]: name='{key}' work_area=({}, {}) {}x{} primary={}",
            wa.position.x,
            wa.position.y,
            wa.size.width,
            wa.size.height,
            primary_name.as_deref() == Some(key.as_str())
        ));
    }

    if let Some(saved) = saved_monitor {
        if let Some((idx, mon)) = monitors
            .iter()
            .enumerate()
            .find(|(i, m)| monitor_key(m, *i) == saved)
        {
            let key = monitor_key(mon, idx);
            log_line(&format!("window: restoring saved monitor '{key}'"));
            move_window_to_monitor(window, mon, true, always_on_top);
            return Some(key);
        }
    }

    if let Some(mon) = primary.or_else(|| monitors.first()) {
        let key = monitor_key(mon, 0);
        move_window_to_monitor(window, mon, true, always_on_top);
        return Some(key);
    }

    log_line("window: no monitor found, using config defaults");
    let _ = apply_overlay_flags(window, true, always_on_top);
    None
}

pub fn apply_always_on_top(app: &AppHandle, state: &AppState, enabled: bool) {
    state.always_on_top.store(enabled, Ordering::SeqCst);
    let click_through = state.click_through.load(Ordering::SeqCst);

    if let Some(window) = app.get_webview_window("main") {
        let _ = apply_overlay_flags(&window, click_through, enabled);
    }

    if let Ok(guard) = state.tray_always_on_top_item.lock() {
        if let Some(item) = guard.as_ref() {
            let _ = item.set_checked(enabled);
        }
    }

    persist_state(state);
    log_line(&format!("window: always_on_top={enabled}"));
}

pub fn apply_click_through(app: &AppHandle, state: &AppState, enabled: bool) {
    state.click_through.store(enabled, Ordering::SeqCst);
    let always_on_top = state.always_on_top.load(Ordering::SeqCst);

    if let Some(window) = app.get_webview_window("main") {
        if !enabled {
            let _ = window.show();
        }
        let res = apply_overlay_flags(&window, enabled, always_on_top);
        log_line(&format!(
            "window: set_ignore_cursor_events({enabled}) alwaysOnTop={always_on_top} -> {:?}",
            res.as_ref().map(|_| "ok")
        ));
        if !enabled {
            let _ = window.set_focus();
        }
        if enabled && !state.lyrics_visible.load(Ordering::SeqCst) {
            let _ = window.hide();
        }
    }

    if let Ok(guard) = state.tray_click_through_item.lock() {
        if let Some(item) = guard.as_ref() {
            let _ = item.set_checked(enabled);
            let _ = item.set_text(click_through_menu_label(enabled));
        }
    }

    let _ = app.emit(
        "app-state-changed",
        AppStateEvent {
            click_through: enabled,
            lyrics_visible: state.lyrics_visible.load(Ordering::SeqCst),
        },
    );
}

pub fn apply_lyrics_visible(app: &AppHandle, state: &AppState, visible: bool) {
    state.lyrics_visible.store(visible, Ordering::SeqCst);
    let click_through = state.click_through.load(Ordering::SeqCst);
    let always_on_top = state.always_on_top.load(Ordering::SeqCst);

    if let Some(window) = app.get_webview_window("main") {
        if visible {
            let _ = window.show();
            // Windows may reset WS_EX_TRANSPARENT / z-order flags on show/hide
            let _ = apply_overlay_flags(&window, click_through, always_on_top);
        } else if click_through {
            let _ = window.hide();
        }
    }

    if let Ok(guard) = state.tray_lyrics_item.lock() {
        if let Some(item) = guard.as_ref() {
            let _ = item.set_checked(visible);
        }
    }

    log_line(&format!("window: lyrics_visible={visible}"));
    let _ = app.emit(
        "app-state-changed",
        AppStateEvent {
            click_through,
            lyrics_visible: visible,
        },
    );
}

fn sync_monitor_menu_checks(state: &AppState, active_name: &str) {
    if let Ok(guard) = state.monitor_items.lock() {
        for choice in guard.iter() {
            let _ = choice.item.set_checked(choice.name == active_name);
        }
    }
}

pub fn switch_to_monitor_by_index(
    app: &AppHandle,
    state: &AppState,
    target_idx: usize,
) -> Option<String> {
    let window = app.get_webview_window("main")?;
    let monitors = window.available_monitors().ok()?;
    let target = monitors.get(target_idx)?;
    let primary_name = window
        .primary_monitor()
        .ok()
        .flatten()
        .and_then(|m| m.name().cloned());
    let key = monitor_key(target, target_idx);
    let label = format_monitor_label(target, target_idx, primary_name.as_deref());
    let click_through = state.click_through.load(Ordering::SeqCst);
    let always_on_top = state.always_on_top.load(Ordering::SeqCst);

    move_window_to_monitor(&window, target, click_through, always_on_top);

    if let Ok(mut g) = state.selected_monitor_name.lock() {
        *g = Some(key.clone());
    }
    sync_monitor_menu_checks(state, &key);
    persist_state(state);

    log_line(&format!("monitor: switched to '{label}'"));
    Some(label)
}
