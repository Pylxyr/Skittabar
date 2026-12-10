#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use std::{fs, path::PathBuf, thread, time::Duration};
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Emitter, Manager, Monitor, PhysicalPosition, PhysicalSize, WebviewWindow,
};
use windows_sys::Win32::{
    Foundation::POINT,
    UI::{Input::KeyboardAndMouse::GetAsyncKeyState, WindowsAndMessaging::GetCursorPos},
};

/// Logical height of the strip Miyuki lives in.
const STRIP: f64 = 280.0;

#[derive(Clone, serde::Serialize)]
struct Tick { taps: u32, x: f64, y: f64, down: bool, right: bool }

fn center(m: &Monitor) -> i32 { m.position().x + m.size().width as i32 / 2 }
fn same(a: &Monitor, b: &Monitor) -> bool { a.position() == b.position() && a.size() == b.size() }

/// Stretch the strip along the bottom of a monitor's work area.
fn place(w: &WebviewWindow, m: &Monitor) -> tauri::Result<()> {
    let a = m.work_area();
    let h = (STRIP * m.scale_factor()) as u32;
    let pos = PhysicalPosition::new(a.position.x, a.position.y + a.size.height as i32 - h as i32);
    // Crossing to a screen with another DPI can resize the window, so set both twice.
    for _ in 0..2 {
        w.set_position(pos)?;
        w.set_size(PhysicalSize::new(a.size.width, h))?;
    }
    Ok(())
}

fn cursor() -> POINT {
    let mut p = POINT { x: 0, y: 0 };
    unsafe { GetCursorPos(&mut p) };
    p
}

/// Is there a screen to the [left, right] of the current one?
#[tauri::command]
fn neighbors(w: WebviewWindow) -> [bool; 2] {
    let (Ok(all), Ok(Some(cur))) = (w.available_monitors(), w.current_monitor()) else { return [false; 2] };
    let c = center(&cur);
    [all.iter().any(|m| center(m) < c), all.iter().any(|m| center(m) > c)]
}

/// Move to the nearest screen on side `dir` (-1 left, 1 right).
#[tauri::command]
fn hop(w: WebviewWindow, dir: i32) -> bool {
    let (Ok(all), Ok(Some(cur))) = (w.available_monitors(), w.current_monitor()) else { return false };
    let c = center(&cur);
    all.iter()
        .filter(|m| (center(m) - c) * dir.signum() > 0)
        .min_by_key(|m| (center(m) - c).abs())
        .is_some_and(|m| place(&w, m).is_ok())
}

/// Move to the screen under the cursor, if it is another one.
#[tauri::command]
fn follow(w: WebviewWindow) -> bool {
    let p = cursor();
    let (Ok(Some(to)), Ok(Some(cur))) = (w.monitor_from_point(p.x as f64, p.y as f64), w.current_monitor()) else { return false };
    !same(&to, &cur) && place(&w, &to).is_ok()
}

/// Private character art lives outside the repo: <app data>/avatar/rig.json plus layer PNGs.
fn avatar_dir(app: &tauri::AppHandle) -> Option<PathBuf> {
    let dir = app.path().app_data_dir().ok()?.join("avatar");
    let _ = fs::create_dir_all(&dir);
    Some(dir)
}

/// The rig description and the names of the layer PNGs next to it, if art is installed.
#[tauri::command]
fn avatar_rig(app: tauri::AppHandle) -> Option<(String, Vec<String>)> {
    let dir = avatar_dir(&app)?;
    let rig = fs::read_to_string(dir.join("rig.json")).ok()?;
    let layers = fs::read_dir(&dir).ok()?.flatten().filter_map(|f| {
        let p = f.path();
        if p.extension()? != "png" { return None; }
        Some(p.file_stem()?.to_string_lossy().into_owned())
    }).collect();
    Some((rig, layers))
}

/// One layer PNG, sent as raw bytes. Only plain names inside the avatar folder are served.
#[tauri::command]
fn avatar_layer(app: tauri::AppHandle, name: String) -> Result<tauri::ipc::Response, String> {
    if name.is_empty() || !name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-') {
        return Err("bad layer name".into());
    }
    let dir = avatar_dir(&app).ok_or("no app data folder")?;
    fs::read(dir.join(format!("{name}.png"))).map(tauri::ipc::Response::new).map_err(|e| e.to_string())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![neighbors, hop, follow, avatar_rig, avatar_layer])
        .setup(|app| {
            let w = app.get_webview_window("main").unwrap();
            if let Some(m) = w.primary_monitor()? { place(&w, &m)?; }
            w.set_ignore_cursor_events(true)?;
            let toggle = MenuItem::with_id(app, "toggle", "Show / hide", true, None::<&str>)?;
            let jump = MenuItem::with_id(app, "hop", "Hop to another screen", true, None::<&str>)?;
            let sky = MenuItem::with_id(app, "weather", "Change weather", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("Miyuki")
                .menu(&Menu::with_items(app, &[&toggle, &jump, &sky, &quit])?)
                .on_menu_event(|app, e| match e.id.as_ref() {
                    "quit" => app.exit(0),
                    "weather" | "hop" => { let _ = app.emit(e.id.as_ref(), ()); }
                    _ => if let Some(w) = app.get_webview_window("main") {
                        let _ = if w.is_visible().unwrap_or(true) { w.hide() } else { w.show() };
                    },
                })
                .build(app)?;
            // Only presses are counted. Which key was pressed never leaves this loop.
            thread::spawn(move || {
                let mut held = [false; 256];
                loop {
                    let mut taps = 0;
                    for vk in 1..255 {
                        let now = unsafe { GetAsyncKeyState(vk) } < 0;
                        // 16-18 duplicate the left/right modifier codes
                        if now && !held[vk as usize] && !(16..=18).contains(&vk) { taps += 1; }
                        held[vk as usize] = now;
                    }
                    let p = cursor();
                    if let (Ok(o), Ok(s)) = (w.outer_position(), w.scale_factor()) {
                        let _ = w.emit("tick", Tick { taps, x: (p.x - o.x) as f64 / s, y: (p.y - o.y) as f64 / s, down: held[1], right: held[2] });
                    }
                    thread::sleep(Duration::from_millis(15));
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("failed to start");
}
