# Skittabar
Miyuki, a small snow-themed girl who lives above your Windows taskbar. She is drawn as smooth vector art on a live pose rig (no sprites), so every move blends into the next.

- Type or click: she taps along. Type fast for sparks and combos.
- Left-click: pet (pet her quickly for a twirl). Right-click: give her dango. Drag: pick her up and throw her.
- Multiple monitors: now and then she runs to the edge and leaps onto the next screen. Drag or throw her past an edge to carry her over. Tray: "Hop to another screen".
- Animations: walk, run, wave, bow, fan dance, fanning herself, twirl, stretch and yawn, hum, look around, snow magic, tea, reading, dango, jumps and flips, kicking the ball, sitting, sleeping.
- Leave the PC idle and she kneels down and dozes (sooner at night).
- Weather: rain (umbrella), snow, sakura, leaves, fireflies. Tray icon: show/hide, hop screens, change weather, quit.

Clicks also pass through to whatever is behind her. Key presses are only counted, never recorded or sent.

Run: `cargo install tauri-cli --version "^2" --locked`, then `cargo tauri dev`.
Release: push a tag such as `v0.1.0`.

## Your own character art (private)
Miyuki ships with a simple built-in placeholder look. For real illustrated art, put layer PNGs and a `rig.json` in
`%APPDATA%\io.github.pylxyr.skittabar\avatar\` and restart. The art is loaded at runtime only. It is never part of
this repo or the installer, so fan art stays on your PC.

- Export every layer from the **same canvas** (same width and height, transparent elsewhere), character facing right, standing, arms hanging.
- Layer names (all optional except what you want to see): `tail`, `back_hair`, `arm_back_upper`, `arm_back_lower`,
  `leg_back_upper`, `leg_back_lower`, `leg_front_upper`, `leg_front_lower`, `body` (use instead of separate parts),
  `skirt`, `torso`, `head`, `eyes_open`, `eyes_closed`, `eyes_happy`, `mouth_smile`, `mouth_open`, `mouth_o`, `bangs`,
  `lock_left`, `lock_right`, `ornament`, `arm_front_upper`, `arm_front_lower`. "front" is the side nearer the viewer.
- `rig.json`: pivot points in canvas pixels, plus `height` (on-screen height in px, default 175). Copy
  [`docs/avatar-rig.example.json`](docs/avatar-rig.example.json) and move the points onto your art. `ground`, `hip` and `neck` are
  required. Arms use `shoulder_*`, `elbow_*` and `hand_*`. Legs use `hip_*`, `knee_*` and `foot_*`. Hair uses `tail`, `lock_left` and `lock_right`.
- Only have one finished picture? Cut it out to a transparent `body.png` and use `"mode": "whole"` with just the `ground`, `hip`
  and `neck` pivots. She then moves as one piece (lean, sway, bob, breathing, squash, jumps, twirls, screen hops), and prop-based actions are skipped.
- Whole-picture extras in `rig.json`: `"bend": { "tail": { "root": [x, y], "length": 360, "amount": 14, "behind": true } }` makes a separate
  `tail.png` layer (a ponytail, for example) flow with movement and wind. `"blink": [{ "x", "y", "rx", "ry", "skin", "lash" }]` paints blinking,
  sleeping and happy eyes over the open eyes of the picture.
- Sprite sheets (smoothest, best quality): use `"mode": "sprite"` with one PNG strip per animation, frames side by side, all the same size.
  `rig.json` gives `"frame": [w, h]`, `"ground": [x, y]` (feet inside a frame), `"figure"` (figure height in frame pixels), `height`, and
  `"anims": { "idle": { "frames": 32, "fps": 10 }, ... }`. Animations used: `idle` (required), `walk`, `wave`, `fan`, `happy`, `sleep`,
  `held` and `air`. Every other action maps to one of these, walking speeds up when she runs, and changes crossfade.
- Set `"debug": true` to see the pivots as red dots while you line them up, then set it back to false.
