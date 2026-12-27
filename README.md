# KazeUta (風歌)

Minimalist, transparent, click-through Windows desktop MV lyric overlay built with **Tauri v2**, **Windows SMTC**, and word-by-word **YRC** lyric rendering.

## Features

- **Pure Transparent Desktop Overlay**: Borderless, shadowless, taskbar-hidden overlay with default mouse click-through (`WS_EX_TRANSPARENT` + `WS_EX_NOACTIVATE` so clicking while gaming in borderless-windowed mode never steals focus). Smart Z-order keeps transparent overlays on top while automatically dropping pinned-wallpaper mode to the bottom (`always_on_bottom`) so it never blocks other apps.
- **System Tray Control**:
  - Toggle click-through / debug mode
  - Show / hide lyrics (auto-restores window flags when re-enabled)
  - Toggle always-on-top / pin-to-bottom (persisted in `config.json`)
  - Toggle launch at Windows startup (`HKCU\Software\Microsoft\Windows\CurrentVersion\Run`, no UAC required)
  - Multi-monitor switching via the checkable **Display** submenu (persisted across restarts)
  - Quit
- **Windows SMTC + Word-by-Word YRC Sync**:
  - Listens to `GlobalSystemMediaTransportControlsSessionManager` (prioritizing `cloudmusic.exe`, with fallback to other active players).
  - Fetches NetEase **YRC** word-by-word lyrics (falling back to **LRC**) and aligns translations automatically, cached in memory and `%LOCALAPPDATA%\KazeUta\cache\`.
  - Uses `LastUpdatedTime` + `Position` extrapolation with anti-drift calibration when a player provides timeline metadata; gracefully falls back to local playback timing when a player reports an empty timeline (e.g., stock NetEase Cloud Music 3.x without an SMTC timeline plugin such as BetterNCM + `InfLink-rs`).
  - Manual seek scrubber and persisted lyric time offset (`kazeuta_offset_ms`, clamped to `±15s`).
- **Five-Scene Storyboard & Random Choreography**:
  - Layouts: **Center Wide** (`scene-center`), **Upper-Left Horizontal** (`scene-a`), **Upper-Right Vertical** (`scene-b`, `writing-mode: vertical-rl`, auto-skipped for pure-Latin lines), **Top Wide** (`scene-c`), and **Left Staggered** (`scene-d`).
  - Independent random modes (`auto`) for layout, entrance animation (`hop` / `float` / `slide` / `bloom`), and ambience style.
  - Adaptive per-line animation timing and per-character bouncy hop for both main lyrics and Chinese translations.
- **Layout-Aware Pure-Alpha Ambience Engines**:
  - Seven ambience styles: **Wind & Season** (`wind`), **Water String** (`water`), **Scale** (`scale`), **Ripple** (`ripple`), **Washi Silk** (`sumi`), **35mm Viewfinder** (`viewfinder`), and **Classic Starlight** (`classic` SVG across all 5 layouts), plus **Off**.
  - Pure alpha rendering (no `mix-blend-mode` / `backdrop-filter` dependency against OS wallpaper), computed from the union bounding box of main lyrics, translation, and metadata so ornaments adapt cleanly to horizontal, left-aligned, centered, and vertical layouts.
- **Universal Token-Driven Palette System**:
  - Six curated presets (`frost`, `ink`, `celadon`, `slate`, `sakura`, `amber`) plus a custom color picker that automatically derives polarity (`light` / `dark`), opposing air-halo, stroke, scrim, and harmonious accent colors across lyrics, YRC sweeps, SVGs, and Canvas ambience.
- **Seasonal Particles, Fonts & Optional Pinned Wallpaper**:
  - Automatically matches the current month (Winter snowflakes, Spring sakura petals, Summer fireflies & bokeh, Autumn maple leaves) or can be manually overridden / turned off.
  - Switch between bundled **Source Han Serif SC Light** and **Zhuque Fangsong**, system fonts, or import any local `.ttf` / `.otf` / `.woff` / `.woff2` font (persisted via IndexedDB).
  - Optionally pin a custom wallpaper (persisted via IndexedDB) or return to full desktop transparency anytime.
- **Zero-Compile Browser Preview**:
  - Run `node scripts/preview.mjs` to preview frontend, layout, palette, and ambience edits instantly in any browser with simulated desktop backdrops (`night` / `sky` / `washi` / `alpha`) and keyboard shortcuts (`Space`, `←`, `→`, `H`).

## Quick Start

### Prerequisites

- Windows 10/11 with WebView2 Runtime
- Rust toolchain (`x86_64-pc-windows-msvc`) + Visual Studio Build Tools
- Node.js (optional, for zero-compile browser preview)

### 1. Fetch Open-Source Fonts

Font binaries are excluded from Git to keep the repository lightweight. Run:

```powershell
.\scripts\fetch-fonts.ps1
```

This downloads `SourceHanSerifSC-Light.otf` and `ZhuqueFangsong-Regular.ttf` into `frontend/fonts/`.

### 2. Preview Frontend (No Compile)

```powershell
node scripts/preview.mjs
```

Open `http://127.0.0.1:4173` (supports `--port=XXXX` or `PORT` env var).

### 3. Test & Build

```powershell
# Standard build
cd src-tauri
cargo test
cargo build --release

# Or clean-path build for sharing (remaps local Cargo/Rust/repo paths out of the binary)
.\scripts\build-release.ps1
```

The standalone binary will be created at:

```text
src-tauri\target\release\KazeUta.exe
```

## Architecture

```text
KazeUta/
├── frontend/
│   ├── index.html
│   ├── fonts/               # Populated by scripts/fetch-fonts.ps1
│   ├── css/
│   │   ├── tokens.css       # Font-face definitions & palette/contrast tokens
│   │   ├── base.css         # Transparent canvas, wallpaper, preview & idle fade
│   │   ├── animations.css   # Plug-and-play lyric motion presets
│   │   ├── scenes.css       # 5-scene layouts & classic starlight SVG styles
│   │   └── dock.css         # Compact 2-row debug dock & custom lyric drawer
│   └── js/
│       ├── main.js          # App bootstrap, Tauri events, preview & rAF loop
│       ├── clock.js         # SMTC extrapolation, anti-drift & persisted offset
│       ├── stage.js         # Data-driven 5-scene, full-bounds & YRC renderer
│       ├── palettes.js      # Universal palette presets & custom luminance derivation
│       ├── particles.js     # Strategy-based seasonal particle engine
│       ├── theme.js         # Layouts, ambience, palettes, fonts, season & wallpaper
│       ├── dock.js          # Debug dock controls & shortcuts
│       ├── storage.js       # IndexedDB asset store & localStorage prefs
│       └── ambience/        # Plug-and-play pure-alpha Canvas 2D engines
│           ├── index.js     # AmbienceManager registry & random orchestration
│           ├── primitives.js# Shared math, color & zero-alloc ribbon helpers
│           ├── wind.js      # Wind & seasonal leaf
│           ├── water.js     # Damped harmonic string & perspective ripples
│           ├── scale.js     # Fading graduation timeline & playhead ripple
│           ├── ripple.js    # Rotating aperture rings & echo ripples
│           ├── sumi.js      # Floating washi silk & gold-leaf threads
│           └── viewfinder.js# 35mm crop brackets, split-image reticle & frame counter
├── scripts/
│   ├── build-release.ps1    # Clean-path release build (--remap-path-prefix)
│   ├── fetch-fonts.ps1
│   └── preview.mjs          # Zero-dependency local web preview server
└── src-tauri/
    ├── build.rs             # Recursive rerun-if-changed watcher for icons & frontend
    └── src/
        ├── main.rs          # App state, IPC commands & startup wiring
        ├── autostart.rs     # HKCU Run registry toggle for launch on startup
        ├── config.rs        # Monitor & z-order config persistence (BOM-safe)
        ├── logger.rs        # Lightweight diagnostic log writer
        ├── window.rs        # Multi-monitor positioning & overlay flags
        ├── tray.rs          # System tray menu & monitor switching
        ├── smtc.rs          # Windows SMTC session monitor
        └── lyrics.rs        # NetEase search, YRC/LRC parser & cache
```

## Extending

- **Add a lyric animation preset**: Add a `@keyframes` block and `body[data-anim="<name>"], .scene[data-anim="<name>"]` rule in `frontend/css/animations.css`, then register the key in `ANIM_PRESETS` (`frontend/js/theme.js`), `ANIM_ORDER` (`frontend/js/stage.js`), and `#animSelect` (`frontend/index.html`).
- **Add an ambience engine**: Create a module under `frontend/js/ambience/` implementing `onShow(state)`, `onLineChange(state)`, `update(dt, state)`, and `render(ctx, w, h, state)`, register it in `AMBIENCE_REGISTRY` / `AMBIENCE_AUTO_ORDER` (`frontend/js/ambience/index.js`), and add an `<option>` in `#ambienceSelect` (`frontend/index.html`).
- **Add a palette preset**: Add an entry to `PALETTE_PRESETS` in `frontend/js/palettes.js` and `#paletteSelect` in `frontend/index.html`.
- **Add a particle theme**: Add a new strategy object to `SEASON_STRATEGIES` in `frontend/js/particles.js`.
- **Adjust or add a storyboard scene**: Edit `SCENE_SLOTS` in `frontend/js/stage.js` and its corresponding section in `frontend/index.html` / `frontend/css/scenes.css`.

## Versioning & Releases

KazeUta uses date-based CalVer (`YYYY.M.D`, e.g. `2026.12.27`, without leading zeros so it remains valid SemVer and Win32 `FileVersion`).

- **CI**: Every push to `main` and pull request runs `.github/workflows/ci.yml` (fetches fonts, runs `cargo test`, and runs `cargo check --release`).
- **Release**: Push a `v*` tag (e.g. `git tag v2026.12.27 && git push origin v2026.12.27`) or trigger `.github/workflows/release.yml` manually via **Actions → Release → Run workflow** (leaving the version input blank auto-generates today's `YYYY.M.D` in UTC+8). The workflow stamps the version into `Cargo.toml` and `tauri.conf.json`, builds `KazeUta.exe`, generates a `.sha256` checksum, and publishes a GitHub Release.

## Font License Attributions

- **Source Han Serif SC Light** — © Adobe, licensed under [SIL Open Font License 1.1](https://github.com/adobe-fonts/source-han-serif/blob/release/LICENSE.txt).
- **Zhuque Fangsong** — © TrionesType, licensed under [SIL Open Font License 1.1](https://github.com/TrionesType/zhuque/blob/main/OFL.txt).
