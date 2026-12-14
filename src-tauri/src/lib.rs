mod article;

use article::{fetch_and_extract, ExtractedArticle};
use serde::Serialize;
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, Position, Size, State,
    WebviewWindow, WindowEvent,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SidecarStatus {
    pub is_native_tauri: bool,
    pub dock_mode: String,
    pub always_on_top: bool,
}

struct ManagedSidecar {
    inner: Mutex<SidecarStatus>,
    pin_menu_item: Mutex<Option<CheckMenuItem<tauri::Wry>>>,
}

fn store_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve AppData directory: {e}"))?;
    let dir = base.join("store");
    if !dir.exists() {
        fs::create_dir_all(&dir).map_err(|e| format!("Failed creating store dir: {e}"))?;
    }
    Ok(dir)
}

fn sanitize_key(raw: &str) -> String {
    raw.chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .collect()
}

fn position_window_for_mode(window: &WebviewWindow, mode: &str) {
    let _ = window.unmaximize();

    let monitor = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten());

    if let Some(mon) = monitor {
        let scale = mon.scale_factor();
        let work = mon.work_area();
        let wx = work.position.x;
        let wy = work.position.y;
        let ww = work.size.width;
        let wh = work.size.height;

        let side_w = ((420.0 * scale).round() as u32)
            .min(((ww as f64) * 0.34).round() as u32)
            .max((350.0 * scale).round() as u32);

        let (x, y, w, h) = match mode {
            "left" => (wx, wy, side_w, wh),
            "compact" => {
                let cw = ((408.0 * scale).round() as u32).min(ww);
                let ch = ((720.0 * scale).round() as u32)
                    .min(wh.saturating_sub((48.0 * scale) as u32));
                let cx = wx + (ww as i32) - (cw as i32) - ((18.0 * scale).round() as i32);
                let cy = wy + (((wh.saturating_sub(ch)) / 2) as i32);
                (cx, cy, cw, ch)
            }
            "studio" => {
                let sw = ((1060.0 * scale).round() as u32)
                    .min(ww.saturating_sub((64.0 * scale) as u32));
                let sh = ((790.0 * scale).round() as u32)
                    .min(wh.saturating_sub((56.0 * scale) as u32));
                let sx = wx + (((ww.saturating_sub(sw)) / 2) as i32);
                let sy = wy + (((wh.saturating_sub(sh)) / 2) as i32);
                (sx, sy, sw, sh)
            }
            _ => {
                // Default: "right" docked edge sidecar
                (wx + (ww as i32) - (side_w as i32), wy, side_w, wh)
            }
        };

        let _ = window.set_size(Size::Physical(PhysicalSize::new(w, h)));
        let _ = window.set_position(Position::Physical(PhysicalPosition::new(x, y)));
    }
}

fn broadcast_status(app: &AppHandle) {
    if let Some(managed) = app.try_state::<ManagedSidecar>() {
        if let Ok(guard) = managed.inner.lock() {
            let snapshot = guard.clone();
            if let Ok(pin_guard) = managed.pin_menu_item.lock() {
                if let Some(item) = pin_guard.as_ref() {
                    let _ = item.set_checked(snapshot.always_on_top);
                }
            }
            let _ = app.emit("sidecar:state-changed", snapshot);
        }
    }
}

fn toggle_window_visibility(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let visible = win.is_visible().unwrap_or(false);
        let minimized = win.is_minimized().unwrap_or(false);
        let focused = win.is_focused().unwrap_or(false);

        if visible && !minimized && focused {
            let _ = win.hide();
        } else {
            let _ = win.show();
            let _ = win.unminimize();
            let _ = win.set_focus();
        }
    }
}

fn show_and_focus_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}

fn apply_dock_internal(app: &AppHandle, mode: &str) -> SidecarStatus {
    let normalized = match mode {
        "left" | "compact" | "studio" | "right" => mode.to_string(),
        _ => "right".to_string(),
    };

    let managed = app.state::<ManagedSidecar>();
    let snapshot = {
        let mut guard = managed.inner.lock().unwrap();
        guard.dock_mode = normalized.clone();
        if normalized == "studio" {
            guard.always_on_top = false;
        }
        guard.clone()
    };

    if let Some(win) = app.get_webview_window("main") {
        position_window_for_mode(&win, &normalized);
        let _ = win.set_always_on_top(snapshot.always_on_top);
        let _ = win.show();
        let _ = win.set_focus();
    }

    broadcast_status(app);
    snapshot
}

#[tauri::command]
fn get_sidecar_state(state: State<'_, ManagedSidecar>) -> SidecarStatus {
    state.inner.lock().unwrap().clone()
}

#[tauri::command]
fn set_dock_mode(app: AppHandle, mode: String) -> SidecarStatus {
    apply_dock_internal(&app, &mode)
}

#[tauri::command]
fn set_always_on_top(app: AppHandle, always_on_top: bool) -> SidecarStatus {
    let managed = app.state::<ManagedSidecar>();
    let snapshot = {
        let mut guard = managed.inner.lock().unwrap();
        guard.always_on_top = always_on_top;
        guard.clone()
    };
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.set_always_on_top(always_on_top);
    }
    broadcast_status(&app);
    snapshot
}

#[tauri::command]
fn hide_to_tray(app: AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.hide();
    }
}

#[tauri::command]
fn quit_doomread(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
async fn extract_article(url: String) -> Result<ExtractedArticle, String> {
    fetch_and_extract(&url).await
}

#[tauri::command]
fn read_storage_key(app: AppHandle, key: String) -> Result<Option<String>, String> {
    let safe_key = sanitize_key(&key);
    if safe_key.is_empty() {
        return Ok(None);
    }
    let path = store_dir(&app)?.join(format!("{safe_key}.json"));
    if !path.exists() {
        return Ok(None);
    }
    let data = fs::read_to_string(&path).map_err(|e| format!("Failed reading {safe_key}: {e}"))?;
    Ok(Some(data))
}

#[tauri::command]
fn write_storage_key(app: AppHandle, key: String, value: String) -> Result<(), String> {
    let safe_key = sanitize_key(&key);
    if safe_key.is_empty() {
        return Err("Invalid storage key".to_string());
    }
    let dir = store_dir(&app)?;
    let final_path = dir.join(format!("{safe_key}.json"));
    let tmp_path = dir.join(format!("{safe_key}.json.tmp"));
    fs::write(&tmp_path, value.as_bytes())
        .map_err(|e| format!("Failed writing temporary store file: {e}"))?;
    fs::rename(&tmp_path, &final_path)
        .map_err(|e| format!("Failed committing store file: {e}"))?;
    Ok(())
}

pub fn run() {
    let initial_status = SidecarStatus {
        is_native_tauri: true,
        dock_mode: "right".to_string(),
        always_on_top: true,
    };

    let summon_shortcut = Shortcut::new(Some(Modifiers::ALT | Modifiers::SHIFT), Code::KeyR);

    tauri::Builder::default()
        .manage(ManagedSidecar {
            inner: Mutex::new(initial_status),
            pin_menu_item: Mutex::new(None),
        })
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_and_focus_window(app);
        }))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if shortcut == &summon_shortcut && event.state() == ShortcutState::Pressed {
                        toggle_window_visibility(app);
                    }
                })
                .build(),
        )
        .setup(move |app| {
            let handle = app.handle().clone();

            // Register global Alt+Shift+R shortcut (ignore error if already bound by another session)
            let _ = app.global_shortcut().register(summon_shortcut);

            // Configure main window: native Mica material + edge-docked initial position
            if let Some(main_win) = app.get_webview_window("main") {
                #[cfg(target_os = "windows")]
                {
                    let _ = window_vibrancy::apply_mica(&main_win, None);
                }

                position_window_for_mode(&main_win, "right");
                let _ = main_win.set_always_on_top(true);
                let _ = main_win.show();
                let _ = main_win.set_focus();

                // Close button ('X') hides to System Tray so DoomRead runs all day in background
                let win_clone = main_win.clone();
                main_win.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = win_clone.hide();
                    }
                });
            }

            // Build featherweight System Tray Menu
            let toggle_i = MenuItem::with_id(
                app,
                "toggle",
                "Show / Hide Sidecar (Alt+Shift+R)",
                true,
                None::<&str>,
            )?;
            let sep1 = PredefinedMenuItem::separator(app)?;
            let dock_right_i =
                MenuItem::with_id(app, "dock_right", "Dock to Right Edge", true, None::<&str>)?;
            let dock_left_i =
                MenuItem::with_id(app, "dock_left", "Dock to Left Edge", true, None::<&str>)?;
            let dock_compact_i = MenuItem::with_id(
                app,
                "dock_compact",
                "Floating Side Widget",
                true,
                None::<&str>,
            )?;
            let dock_studio_i = MenuItem::with_id(
                app,
                "dock_studio",
                "Expand to Studio Window",
                true,
                None::<&str>,
            )?;
            let sep2 = PredefinedMenuItem::separator(app)?;
            let pin_i = CheckMenuItem::with_id(
                app,
                "toggle_pin",
                "Keep Floating Above Other Apps",
                true,
                true,
                None::<&str>,
            )?;
            let add_book_i = MenuItem::with_id(
                app,
                "open_upload",
                "Add Book or Article…",
                true,
                None::<&str>,
            )?;
            let sep3 = PredefinedMenuItem::separator(app)?;
            let quit_i =
                MenuItem::with_id(app, "quit", "Quit DoomRead", true, None::<&str>)?;

            if let Some(managed) = app.try_state::<ManagedSidecar>() {
                if let Ok(mut slot) = managed.pin_menu_item.lock() {
                    *slot = Some(pin_i.clone());
                }
            }

            let tray_menu = Menu::with_items(
                app,
                &[
                    &toggle_i,
                    &sep1,
                    &dock_right_i,
                    &dock_left_i,
                    &dock_compact_i,
                    &dock_studio_i,
                    &sep2,
                    &pin_i,
                    &add_book_i,
                    &sep3,
                    &quit_i,
                ],
            )?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&tray_menu)
                .tooltip("DoomRead — Cognitive Sidecar (Alt+Shift+R)")
                .show_menu_on_left_click(false)
                .on_menu_event(move |app, event| match event.id.as_ref() {
                    "toggle" => toggle_window_visibility(app),
                    "dock_right" => {
                        apply_dock_internal(app, "right");
                    }
                    "dock_left" => {
                        apply_dock_internal(app, "left");
                    }
                    "dock_compact" => {
                        apply_dock_internal(app, "compact");
                    }
                    "dock_studio" => {
                        apply_dock_internal(app, "studio");
                    }
                    "toggle_pin" => {
                        let next_val = {
                            let m = app.state::<ManagedSidecar>();
                            let mut g = m.inner.lock().unwrap();
                            g.always_on_top = !g.always_on_top;
                            g.always_on_top
                        };
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.set_always_on_top(next_val);
                        }
                        broadcast_status(app);
                    }
                    "open_upload" => {
                        show_and_focus_window(app);
                        let _ = app.emit("menu:command", "open-upload");
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        toggle_window_visibility(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            let _tray = tray_builder.build(&handle)?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_sidecar_state,
            set_dock_mode,
            set_always_on_top,
            hide_to_tray,
            quit_doomread,
            extract_article,
            read_storage_key,
            write_storage_key
        ])
        .run(tauri::generate_context!())
        .expect("error while running DoomRead standalone application");
}
