use std::sync::atomic::Ordering;
use tauri::{
    menu::{CheckMenuItem, MenuBuilder, MenuItem, SubmenuBuilder},
    tray::TrayIconBuilder,
    App, Manager, Monitor,
};

use crate::autostart;
use crate::logger::log_line;
use crate::window::{
    apply_always_on_top, apply_click_through, apply_lyrics_visible, click_through_menu_label,
    format_monitor_label, monitor_key, switch_to_monitor_by_index, MonitorChoice,
};
use crate::AppState;

pub fn build_tray(
    app: &App,
    monitors: &[Monitor],
    primary_name: Option<&str>,
    initial_monitor_name: Option<String>,
    initial_always_on_top: bool,
) -> tauri::Result<()> {
    let click_through_item = CheckMenuItem::with_id(
        app,
        "toggle_click_through",
        click_through_menu_label(true),
        true,
        true,
        None::<&str>,
    )?;
    let lyrics_item = CheckMenuItem::with_id(
        app,
        "toggle_lyrics",
        "显示/隐藏歌词",
        true,
        true,
        None::<&str>,
    )?;
    let always_on_top_item = CheckMenuItem::with_id(
        app,
        "toggle_always_on_top",
        "置顶悬浮（取消则贴底不挡窗口）",
        true,
        initial_always_on_top,
        None::<&str>,
    )?;
    let autostart_item = CheckMenuItem::with_id(
        app,
        "toggle_autostart",
        "开机自启动",
        true,
        autostart::is_enabled(),
        None::<&str>,
    )?;
    let quit_item = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;

    let mut monitor_choices: Vec<MonitorChoice> = Vec::new();
    let mut submenu_builder = SubmenuBuilder::new(app, "显示屏幕");
    for (idx, mon) in monitors.iter().enumerate() {
        let key = monitor_key(mon, idx);
        let label = format_monitor_label(mon, idx, primary_name);
        let checked = initial_monitor_name
            .as_deref()
            .map(|cur| cur == key)
            .unwrap_or(idx == 0);
        let item = CheckMenuItem::with_id(
            app,
            format!("monitor_{idx}"),
            &label,
            true,
            checked,
            None::<&str>,
        )?;
        submenu_builder = submenu_builder.item(&item);
        monitor_choices.push(MonitorChoice { name: key, item });
    }
    let monitor_submenu = submenu_builder.build()?;

    let tray_menu = MenuBuilder::new(app)
        .item(&click_through_item)
        .item(&lyrics_item)
        .item(&always_on_top_item)
        .item(&autostart_item)
        .separator()
        .item(&monitor_submenu)
        .separator()
        .item(&quit_item)
        .build()?;

    {
        let state = app.state::<AppState>();
        if let Ok(mut g) = state.tray_click_through_item.lock() {
            *g = Some(click_through_item);
        }
        if let Ok(mut g) = state.tray_lyrics_item.lock() {
            *g = Some(lyrics_item);
        }
        if let Ok(mut g) = state.tray_always_on_top_item.lock() {
            *g = Some(always_on_top_item);
        }
        if let Ok(mut g) = state.tray_autostart_item.lock() {
            *g = Some(autostart_item);
        }
        if let Ok(mut g) = state.selected_monitor_name.lock() {
            *g = initial_monitor_name;
        }
        if let Ok(mut g) = state.monitor_items.lock() {
            *g = monitor_choices;
        };
    }

    let tray_icon = tauri::image::Image::from_bytes(include_bytes!("../icons/icon.png"))?;

    let _tray = TrayIconBuilder::with_id("kazeuta-tray")
        .icon(tray_icon)
        .tooltip("KazeUta - 桌面透明悬浮歌词")
        .menu(&tray_menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app_handle, event| {
            let state = app_handle.state::<AppState>();
            match event.id.as_ref() {
                "toggle_click_through" => {
                    let next = !state.click_through.load(Ordering::SeqCst);
                    apply_click_through(app_handle, &state, next);
                }
                "toggle_lyrics" => {
                    let next = !state.lyrics_visible.load(Ordering::SeqCst);
                    apply_lyrics_visible(app_handle, &state, next);
                }
                "toggle_always_on_top" => {
                    let next = !state.always_on_top.load(Ordering::SeqCst);
                    apply_always_on_top(app_handle, &state, next);
                }
                "toggle_autostart" => {
                    let next = !autostart::is_enabled();
                    match autostart::set_enabled(next) {
                        Ok(()) => log_line(&format!("autostart: enabled={next}")),
                        Err(err) => log_line(&format!("autostart: toggle failed -> {err}")),
                    }
                    let actual = autostart::is_enabled();
                    if let Ok(guard) = state.tray_autostart_item.lock() {
                        if let Some(item) = guard.as_ref() {
                            let _ = item.set_checked(actual);
                        }
                    }
                }
                "quit" => {
                    log_line("tray: quit clicked, exiting");
                    app_handle.exit(0);
                }
                id => {
                    if let Some(idx) = id.strip_prefix("monitor_").and_then(|s| s.parse().ok()) {
                        let _ = switch_to_monitor_by_index(app_handle, &state, idx);
                    }
                }
            }
        })
        .build(app)?;

    log_line("tray: system tray initialized");
    Ok(())
}
