# Skittabar
Tiny original creatures that live above your Windows taskbar.

- Type or click: they take turns tapping. Type fast for sparks.
- Left-click: pet. Right-click: feed. Drag: pick up and drop.
- 16 friends unlock with taps (the second at 100, then every 400), starting with Hazel.
- Leave the PC idle and they sleep (sooner at night).
- Tea, reading, umbrella, breeze and weather scenes. Tray icon: show/hide, change weather, quit.
- Own sprites: `%APPDATA%\io.github.pylxyr.skittabar\packs\<name>\idle.png`, plus optional walk, sit, sleep, dance, tap, happy, eat, wave, held, fall, dizzy, tea, umbrella, breeze, read. Each is one row of square frames, facing right. Restart after adding.

Clicks also pass through to whatever is behind a creature. Key presses are only counted, never recorded or sent.

Run: `cargo install tauri-cli --version "^2" --locked`, then `cargo tauri dev`.
Release: push a tag such as `v0.1.0`.
