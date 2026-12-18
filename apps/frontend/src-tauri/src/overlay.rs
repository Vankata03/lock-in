//! The in-game overlay: a transparent, always-on-top, click-through window
//! that covers the game's client area. Windows only.
//!
//! One polling thread (every 33 ms, while the overlay exists) keeps the window
//! on top of the game window, and reads key state with `GetAsyncKeyState`.
//! Reading key state is passive: the game still receives every key press.
//! The thread emits to the overlay window:
//! - `overlay-visible` (bool): the game or the overlay has focus. The overlay
//!   hides its content otherwise, so it never floats over other apps.
//! - `overlay-tab` (bool): Tab is held while the game has focus.
//! - `overlay-edit` (bool): edit mode, toggled with Ctrl+Shift+L. In edit
//!   mode the window takes mouse input so its panels can be moved.
//!
//! The overlay is drawn only when the game runs in borderless or windowed
//! mode; exclusive fullscreen draws over every other window.

use serde::Serialize;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Manager};

pub const OVERLAY_LABEL: &str = "overlay";

#[derive(Default)]
pub struct OverlayState {
    /// Bumped on every open and close; a polling thread stops when it changes.
    generation: Arc<AtomicU64>,
    flags: Arc<OverlayFlags>,
}

#[derive(Default)]
struct OverlayFlags {
    visible: AtomicBool,
    tab: AtomicBool,
    edit: AtomicBool,
}

#[derive(Serialize)]
pub struct OverlayStatus {
    visible: bool,
    tab: bool,
    edit: bool,
}

/// Current flags, for an overlay page that loaded after the last events.
#[tauri::command]
pub fn overlay_status(state: tauri::State<'_, OverlayState>) -> OverlayStatus {
    OverlayStatus {
        visible: state.flags.visible.load(Ordering::Relaxed),
        tab: state.flags.tab.load(Ordering::Relaxed),
        edit: state.flags.edit.load(Ordering::Relaxed),
    }
}

/// Opens the overlay window if it is not open. Does nothing outside Windows.
#[tauri::command]
pub fn overlay_open(app: AppHandle, state: tauri::State<'_, OverlayState>) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        if app.get_webview_window(OVERLAY_LABEL).is_none() {
            let win = tauri::WebviewWindowBuilder::new(
                &app,
                OVERLAY_LABEL,
                tauri::WebviewUrl::App("overlay.html".into()),
            )
            .title("Lock-In overlay")
            .transparent(true)
            .decorations(false)
            .shadow(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .resizable(false)
            .focused(false)
            .inner_size(1.0, 1.0)
            .build()
            .map_err(|e| format!("Could not open overlay: {e}"))?;
            win.set_ignore_cursor_events(true)
                .map_err(|e| format!("Could not make overlay click-through: {e}"))?;
        }
        let generation = state.generation.fetch_add(1, Ordering::SeqCst) + 1;
        let current = state.generation.clone();
        let flags = state.flags.clone();
        std::thread::spawn(move || win32::poll(app, current, generation, flags));
    }
    #[cfg(not(target_os = "windows"))]
    let _ = (app, state);
    Ok(())
}

/// Closes the overlay window and stops the polling thread.
#[tauri::command]
pub fn overlay_close(app: AppHandle, state: tauri::State<'_, OverlayState>) -> Result<(), String> {
    state.generation.fetch_add(1, Ordering::SeqCst);
    state.flags.edit.store(false, Ordering::Relaxed);
    if let Some(win) = app.get_webview_window(OVERLAY_LABEL) {
        win.close().map_err(|e| format!("Could not close overlay: {e}"))?;
    }
    Ok(())
}

#[cfg(target_os = "windows")]
mod win32 {
    use super::{OverlayFlags, OVERLAY_LABEL};
    use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
    use std::sync::Arc;
    use std::time::Duration;
    use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize};
    use windows_sys::Win32::Foundation::{HWND, POINT, RECT};
    use windows_sys::Win32::Graphics::Gdi::ClientToScreen;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, VK_CONTROL, VK_SHIFT, VK_TAB,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        FindWindowW, GetClientRect, GetForegroundWindow, SetForegroundWindow,
    };

    const POLL: Duration = Duration::from_millis(33);
    const VK_L: i32 = 0x4C;

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    fn key_down(vk: i32) -> bool {
        // The high bit is set while the key is down.
        unsafe { GetAsyncKeyState(vk) as u16 & 0x8000 != 0 }
    }

    /// The game's client area in screen pixels, or None.
    fn client_rect(game: HWND) -> Option<(i32, i32, u32, u32)> {
        let mut rect = RECT { left: 0, top: 0, right: 0, bottom: 0 };
        let mut origin = POINT { x: 0, y: 0 };
        unsafe {
            if GetClientRect(game, &mut rect) == 0 || ClientToScreen(game, &mut origin) == 0 {
                return None;
            }
        }
        let (w, h) = (rect.right - rect.left, rect.bottom - rect.top);
        if w <= 0 || h <= 0 {
            return None;
        }
        Some((origin.x, origin.y, w as u32, h as u32))
    }

    fn set_flag(app: &AppHandle, flag: &AtomicBool, event: &str, value: bool) {
        if flag.swap(value, Ordering::Relaxed) != value {
            let _ = app.emit_to(OVERLAY_LABEL, event, value);
        }
    }

    pub fn poll(app: AppHandle, current: Arc<AtomicU64>, generation: u64, flags: Arc<OverlayFlags>) {
        let class = wide("RiotWindowClass");
        let mut last_rect = None;
        let mut hotkey_was_down = false;

        while current.load(Ordering::SeqCst) == generation {
            std::thread::sleep(POLL);
            let Some(win) = app.get_webview_window(OVERLAY_LABEL) else {
                break;
            };
            let overlay = win.hwnd().map(|h| h.0 as isize).unwrap_or(0);
            let game = unsafe { FindWindowW(class.as_ptr(), std::ptr::null()) };
            let foreground = unsafe { GetForegroundWindow() } as isize;
            let focused = !game.is_null()
                && (foreground == game as isize || (overlay != 0 && foreground == overlay));

            if !game.is_null() {
                let rect = client_rect(game);
                if rect.is_some() && rect != last_rect {
                    let (x, y, w, h) = rect.unwrap();
                    let _ = win.set_position(PhysicalPosition::new(x, y));
                    let _ = win.set_size(PhysicalSize::new(w, h));
                    last_rect = rect;
                }
            }

            let hotkey_down =
                focused && key_down(VK_CONTROL as i32) && key_down(VK_SHIFT as i32) && key_down(VK_L);
            if hotkey_down && !hotkey_was_down {
                let edit = !flags.edit.load(Ordering::Relaxed);
                let _ = win.set_ignore_cursor_events(!edit);
                if edit {
                    let _ = win.set_focus();
                } else if !game.is_null() {
                    unsafe { SetForegroundWindow(game) };
                }
                set_flag(&app, &flags.edit, "overlay-edit", edit);
            }
            hotkey_was_down = hotkey_down;

            let edit = flags.edit.load(Ordering::Relaxed);
            set_flag(&app, &flags.visible, "overlay-visible", focused || edit);
            set_flag(&app, &flags.tab, "overlay-tab", focused && key_down(VK_TAB as i32));
        }

        if current.load(Ordering::SeqCst) == generation {
            flags.visible.store(false, Ordering::Relaxed);
            flags.tab.store(false, Ordering::Relaxed);
        }
    }
}
