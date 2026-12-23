//! The in-game overlay: a transparent, always-on-top window that covers the
//! game's client area. Windows only.
//!
//! The window ignores the mouse, except while Tab is held and the cursor is
//! over one of its panels: then it takes mouse input, so the panel can be
//! dragged or resized with the wheel. The page reports its panel rectangles
//! with `overlay_set_hit_rects` and an ongoing drag with
//! `overlay_set_dragging`. The window never activates on click
//! (`WS_EX_NOACTIVATE`), so the game keeps keyboard focus.
//!
//! One polling thread (every 33 ms, and every 5 ms for the release of Tab,
//! while the overlay exists) keeps the window
//! on top of the game window, and reads key and cursor state with
//! `GetAsyncKeyState` and `GetCursorPos`. Reading key state is passive: the
//! game still receives every key press. The thread emits to the overlay:
//! - `overlay-visible` (bool): the game or the overlay has focus. The overlay
//!   hides its content otherwise, so it never floats over other apps.
//! - `overlay-tab` (bool): Tab is held while the game has focus.
//!
//! The overlay is drawn only when the game runs in borderless or windowed
//! mode; exclusive fullscreen draws over every other window.

use serde::Serialize;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Manager};

pub const OVERLAY_LABEL: &str = "overlay";

#[derive(Default)]
pub struct OverlayState {
    /// Bumped on every open and close; a polling thread stops when it changes.
    generation: Arc<AtomicU64>,
    flags: Arc<OverlayFlags>,
}

impl OverlayState {
    /// The movable panels as fractions of the client area: [x, y, width, height].
    pub fn panels(&self) -> Vec<[f64; 4]> {
        self.flags.hit_rects.lock().map(|r| r.clone()).unwrap_or_default()
    }
}

#[derive(Default)]
struct OverlayFlags {
    visible: AtomicBool,
    tab: AtomicBool,
    dragging: AtomicBool,
    /// Panel rectangles as fractions of the client area: [x, y, width, height].
    hit_rects: Mutex<Vec<[f64; 4]>>,
}

#[derive(Serialize)]
pub struct OverlayStatus {
    visible: bool,
    tab: bool,
}

/// Current flags, for an overlay page that loaded after the last events.
#[tauri::command]
pub fn overlay_status(state: tauri::State<'_, OverlayState>) -> OverlayStatus {
    OverlayStatus {
        visible: state.flags.visible.load(Ordering::Relaxed),
        tab: state.flags.tab.load(Ordering::Relaxed),
    }
}

/// Where the overlay's panels are, so the window takes the mouse only over them.
#[tauri::command]
pub fn overlay_set_hit_rects(state: tauri::State<'_, OverlayState>, rects: Vec<[f64; 4]>) {
    if let Ok(mut current) = state.flags.hit_rects.lock() {
        *current = rects;
    }
}

/// True while the page drags a panel; the window keeps the mouse until the drag ends.
#[tauri::command]
pub fn overlay_set_dragging(state: tauri::State<'_, OverlayState>, dragging: bool) {
    state.flags.dragging.store(dragging, Ordering::Relaxed);
}

/// Opens the overlay window if it is not open. Does nothing outside Windows.
///
/// Async on purpose: creating a window from a synchronous command runs on
/// the main thread and deadlocks on Windows.
#[tauri::command]
pub async fn overlay_open(
    app: AppHandle,
    state: tauri::State<'_, OverlayState>,
) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        if app.get_webview_window(OVERLAY_LABEL).is_none() {
            tauri::WebviewWindowBuilder::new(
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
pub async fn overlay_close(
    app: AppHandle,
    state: tauri::State<'_, OverlayState>,
) -> Result<(), String> {
    state.generation.fetch_add(1, Ordering::SeqCst);
    state.flags.dragging.store(false, Ordering::Relaxed);
    if let Some(win) = app.get_webview_window(OVERLAY_LABEL) {
        win.close().map_err(|e| format!("Could not close overlay: {e}"))?;
    }
    Ok(())
}

/// The game's client area (x, y, width, height) in screen pixels, while the
/// game or the overlay has focus.
#[cfg(target_os = "windows")]
pub use win32::focused_game_area;

#[cfg(target_os = "windows")]
mod win32 {
    use super::{OverlayFlags, OVERLAY_LABEL};
    use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
    use std::sync::Arc;
    use std::time::{Duration, Instant};
    use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize};
    use windows_sys::Win32::Foundation::{HWND, POINT, RECT};
    use windows_sys::Win32::Graphics::Gdi::ClientToScreen;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_TAB};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        FindWindowW, GetClientRect, GetCursorPos, GetForegroundWindow, GetWindowLongPtrW,
        SetForegroundWindow, SetWindowLongPtrW, GWL_EXSTYLE, WS_EX_NOACTIVATE,
    };

    const POLL: Duration = Duration::from_millis(33);
    /// Tab is read this often, so the panels go away with the scoreboard.
    const TAB_POLL: Duration = Duration::from_millis(5);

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

    pub fn focused_game_area() -> Option<(i32, i32, u32, u32)> {
        let class = wide("RiotWindowClass");
        let title = wide("Lock-In overlay");
        // SAFETY: both strings end in a null and outlive the calls.
        let (game, overlay, foreground) = unsafe {
            (
                FindWindowW(class.as_ptr(), std::ptr::null()),
                FindWindowW(std::ptr::null(), title.as_ptr()),
                GetForegroundWindow(),
            )
        };
        let focused = !foreground.is_null() && (foreground == game || foreground == overlay);
        if game.is_null() || !focused {
            return None;
        }
        client_rect(game)
    }

    /// True when the cursor is over one of the panels.
    fn cursor_over_panel(flags: &OverlayFlags, area: (i32, i32, u32, u32)) -> bool {
        let mut cursor = POINT { x: 0, y: 0 };
        if unsafe { GetCursorPos(&mut cursor) } == 0 {
            return false;
        }
        let fx = (cursor.x - area.0) as f64 / area.2 as f64;
        let fy = (cursor.y - area.1) as f64 / area.3 as f64;
        let Ok(rects) = flags.hit_rects.lock() else {
            return false;
        };
        rects
            .iter()
            .any(|[x, y, w, h]| fx >= *x && fx <= x + w && fy >= *y && fy <= y + h)
    }

    fn set_flag(app: &AppHandle, flag: &AtomicBool, event: &str, value: bool) {
        if flag.swap(value, Ordering::Relaxed) != value {
            let _ = app.emit_to(OVERLAY_LABEL, event, value);
        }
    }

    pub fn poll(app: AppHandle, current: Arc<AtomicU64>, generation: u64, flags: Arc<OverlayFlags>) {
        let class = wide("RiotWindowClass");
        let mut last_rect = None;
        let mut styled = false;
        // None until the first update, so the first state is always applied.
        let mut interactive: Option<bool> = None;

        while current.load(Ordering::SeqCst) == generation {
            let started = Instant::now();
            while started.elapsed() < POLL {
                std::thread::sleep(TAB_POLL);
                // Only a release is reported from here. A press needs the
                // focus check below.
                if !key_down(VK_TAB as i32) {
                    set_flag(&app, &flags.tab, "overlay-tab", false);
                }
            }
            let Some(win) = app.get_webview_window(OVERLAY_LABEL) else {
                break;
            };
            let overlay = win.hwnd().map(|h| h.0 as isize).unwrap_or(0);
            if !styled && overlay != 0 {
                // Clicking the overlay must never take focus from the game.
                unsafe {
                    let hwnd = overlay as HWND;
                    let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
                    SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex | WS_EX_NOACTIVATE as isize);
                }
                styled = true;
            }
            let game = unsafe { FindWindowW(class.as_ptr(), std::ptr::null()) };
            let foreground = unsafe { GetForegroundWindow() } as isize;
            let focused = !game.is_null()
                && (foreground == game as isize || (overlay != 0 && foreground == overlay));

            if !game.is_null() {
                let rect = client_rect(game);
                if rect.is_some() && rect != last_rect {
                    let (x, y, w, h) = rect.unwrap();
                    if let Err(e) = win.set_position(PhysicalPosition::new(x, y)) {
                        eprintln!("overlay: could not move window: {e}");
                    }
                    if let Err(e) = win.set_size(PhysicalSize::new(w, h)) {
                        eprintln!("overlay: could not resize window: {e}");
                    }
                    last_rect = rect;
                }
            }

            let tab = focused && key_down(VK_TAB as i32);
            // Before the window calls below, which wait for the main thread.
            set_flag(&app, &flags.visible, "overlay-visible", focused);
            set_flag(&app, &flags.tab, "overlay-tab", tab);
            let dragging = flags.dragging.load(Ordering::Relaxed);
            let over_panel = last_rect.is_some_and(|area| cursor_over_panel(&flags, area));
            let want = focused && (dragging || (tab && over_panel));
            if interactive != Some(want) {
                match win.set_ignore_cursor_events(!want) {
                    Ok(()) => {
                        // A click may still have activated the overlay; hand focus back.
                        if !want && overlay != 0 && foreground == overlay && !game.is_null() {
                            unsafe { SetForegroundWindow(game) };
                        }
                        interactive = Some(want);
                    }
                    Err(e) => eprintln!("overlay: could not set mouse input: {e}"),
                }
            }
        }

        if current.load(Ordering::SeqCst) == generation {
            flags.visible.store(false, Ordering::Relaxed);
            flags.tab.store(false, Ordering::Relaxed);
            flags.dragging.store(false, Ordering::Relaxed);
        }
    }
}
