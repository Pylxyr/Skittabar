#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use std::{collections::HashMap, fs, thread, time::Duration};
use tauri::{menu::{Menu, MenuItem}, tray::TrayIconBuilder, Emitter, Manager, PhysicalPosition, PhysicalSize};
use windows_sys::Win32::{Foundation::POINT, UI::{Input::KeyboardAndMouse::GetAsyncKeyState, WindowsAndMessaging::GetCursorPos}};

#[derive(Clone, serde::Serialize)]
struct Tick { taps: u32, x: f64, y: f64, down: bool, right: bool }

// User sprite packs: <app data>/packs/<name>/<action>.png
#[tauri::command]
fn packs(app: tauri::AppHandle) -> Vec<(String, HashMap<String, Vec<u8>>)> {
    let Ok(dir) = app.path().app_data_dir() else { return Vec::new() };
    let dir = dir.join("packs");
    let _ = fs::create_dir_all(&dir);
    fs::read_dir(dir).into_iter().flatten().flatten().filter(|d| d.path().is_dir()).map(|d| {
        let files = fs::read_dir(d.path()).into_iter().flatten().flatten().filter_map(|f| {
            let p = f.path();
            if p.extension()? != "png" { return None; }
            Some((p.file_stem()?.to_string_lossy().into_owned(), fs::read(&p).ok()?))
        }).collect();
        (d.file_name().to_string_lossy().into_owned(), files)
    }).collect()
}

fn main() {
    tauri::Builder::default().invoke_handler(tauri::generate_handler![packs]).setup(|app| {
        let w = app.get_webview_window("main").unwrap();
        if let Some(m) = w.primary_monitor()? {
            let a = m.work_area();
            let h = (190.0 * m.scale_factor()) as u32;
            w.set_size(PhysicalSize::new(a.size.width, h))?;
            w.set_position(PhysicalPosition::new(a.position.x, a.position.y + a.size.height as i32 - h as i32))?;
        }
        w.set_ignore_cursor_events(true)?;
        let toggle = MenuItem::with_id(app, "toggle", "Show / hide", true, None::<&str>)?;
        let sky = MenuItem::with_id(app, "weather", "Change weather", true, None::<&str>)?;
        let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
        TrayIconBuilder::new()
            .icon(app.default_window_icon().unwrap().clone())
            .menu(&Menu::with_items(app, &[&toggle, &sky, &quit])?)
            .on_menu_event(|app, e| match e.id.as_ref() {
                "quit" => app.exit(0),
                "weather" => { let _ = app.emit("weather", ()); }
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
                let mut p = POINT { x: 0, y: 0 };
                unsafe { GetCursorPos(&mut p) };
                if let (Ok(o), Ok(s)) = (w.outer_position(), w.scale_factor()) {
                    let _ = w.emit("tick", Tick { taps, x: (p.x - o.x) as f64 / s, y: (p.y - o.y) as f64 / s, down: held[1], right: held[2] });
                }
                thread::sleep(Duration::from_millis(15));
            }
        });
        Ok(())
    }).run(tauri::generate_context!()).expect("failed to start");
}
