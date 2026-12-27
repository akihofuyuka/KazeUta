# KazeUta (風歌)

Minimalist, transparent, click-through Windows desktop MV lyric overlay built with **Tauri v2**, **Windows SMTC**, and word-by-word **YRC** lyric rendering.

## Features

- **Pure Transparent Desktop Overlay**: Borderless, shadowless, always-on-top, taskbar-hidden overlay with default mouse click-through (`WS_EX_TRANSPARENT`).
- **System Tray Control**:
  - Toggle click-through / debug mode
  - Show / hide lyrics (auto-restores window flags when re-enabled)
  - Multi-monitor switching (`1-click cycle` + checkable monitor submenu, persisted across restarts)
  - Quit
- **Windows SMTC + Word-by-Word YRC Sync**:
  - Listens to `GlobalSystemMediaTransportControlsSessionManager` (prioritizing `cloudmusic.exe`, with fallback to other active players).
  - Fetches NetEase **YRC** word-by-word lyrics (falling back to **LRC**) and aligns translations automatically, cached in memory and `%LOCALAPPDATA%\KazeUta\cache\`.
  - Uses `LastUpdatedTime` + `Position` extrapolation with anti-drift calibration when a player provides timeline metadata; gracefully falls back to local playback timing when a player reports an empty timeline (e.g., stock NetEase Cloud Music 3.x without an SMTC timeline plugin such as BetterNCM + `InfLink-rs`).
- **Four-Scene Japanese MV Storyboard & Dynamic SVGs**:
  - Upper-left asymmetric horizontal, upper-right vertical PV (`writing-mode: vertical-rl`), top-center orbital wide, and left-side staggered cascade.
  - Continuous SVG starlight line sweeps, counter-rotating crystal diamonds, true elliptical `<animateMotion>` orbiting stars, and breathing brackets.
  - Adaptive per-line animation timing and per-character bouncy hop for both main lyrics and Chinese translations.
- **Seasonal Particle Engine**:
  - Automatically matches the current month (Winter snowflakes, Spring sakura petals, Summer fireflies & bokeh, Autumn maple leaves) or can be manually overridden / turned off.
- **Customizable Typography & Optional Pinned Wallpaper**:
  - Switch between bundled **Source Han Serif SC Light** and **Zhuque Fangsong**, system fonts, or import any local `.ttf` / `.otf` / `.woff` / `.woff2` font (persisted via IndexedDB).
  - Optionally pin a custom wallpaper (persisted via IndexedDB) or toggle back to full desktop transparency anytime.
  - Built-in motion presets (`hop` / `float` / `slide` / `bloom`), contrast presets (`clear` / `high` / `soft`), and font scaling.

## Quick Start

### Prerequisites

- Windows 10/11 with WebView2 Runtime
- Rust toolchain (`x86_64-pc-windows-msvc`) + Visual Studio Build Tools

### 1. Fetch Open-Source Fonts

Font binaries are excluded from Git to keep the repository lightweight. Run:

```powershell
.\scripts\fetch-fonts.ps1
```

This downloads `SourceHanSerifSC-Light.otf` and `ZhuqueFangsong-Regular.ttf` into `frontend/fonts/`.

### 2. Test & Build

```powershell
cd src-tauri
cargo test
cargo build --release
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
│   │   ├── tokens.css       # Font-face definitions & contrast variables
│   │   ├── base.css         # Transparent canvas, wallpaper & idle fade
│   │   ├── animations.css   # Plug-and-play lyric motion presets
│   │   ├── scenes.css       # 4-scene MV layouts & dynamic SVG styles
│   │   └── dock.css         # Debug dock & custom lyric drawer
│   └── js/
│       ├── main.js          # App bootstrap, Tauri events & rAF loop
│       ├── clock.js         # SMTC extrapolation & anti-drift clock
│       ├── stage.js         # Data-driven 4-scene & YRC renderer
│       ├── particles.js     # Strategy-based seasonal particle engine
│       ├── theme.js         # Fonts, motion, contrast, season & wallpaper
│       ├── dock.js          # Debug dock controls & shortcuts
│       └── storage.js       # IndexedDB asset store & localStorage prefs
├── scripts/
│   └── fetch-fonts.ps1
└── src-tauri/
    └── src/
        ├── main.rs          # App state, IPC commands & startup wiring
        ├── config.rs        # Monitor config persistence (BOM-safe)
        ├── logger.rs        # Lightweight diagnostic log writer
        ├── window.rs        # Multi-monitor positioning & overlay flags
        ├── tray.rs          # System tray menu & monitor switching
        ├── smtc.rs          # Windows SMTC session monitor
        └── lyrics.rs        # NetEase search, YRC/LRC parser & cache
```

## Extending

- **Add a lyric animation preset**: Add a `@keyframes` block and a `body[data-anim="<name>"]` rule in `frontend/css/animations.css`, then register the key in `ANIM_PRESETS` (`frontend/js/theme.js`) and `#animSelect` (`frontend/index.html`).
- **Add a particle theme**: Add a new strategy object to `SEASON_STRATEGIES` in `frontend/js/particles.js`.
- **Adjust or add a storyboard scene**: Edit `SCENE_SLOTS` in `frontend/js/stage.js` and its corresponding section in `frontend/index.html` / `frontend/css/scenes.css`.

## Versioning & Releases

KazeUta uses date-based CalVer (`YYYY.M.D`, e.g. `2026.12.27`, without leading zeros so it remains valid SemVer and Win32 `FileVersion`).

- **CI**: Every push to `main` and pull request runs `.github/workflows/ci.yml` (fetches fonts, runs `cargo test`, and runs `cargo check --release`).
- **Release**: Push a `v*` tag (e.g. `git tag v2026.12.27 && git push origin v2026.12.27`) or trigger `.github/workflows/release.yml` manually via **Actions → Release → Run workflow** (leaving the version input blank auto-generates today's `YYYY.M.D` in UTC+8). The workflow stamps the version into `Cargo.toml` and `tauri.conf.json`, builds `KazeUta.exe`, generates a `.sha256` checksum, and publishes a GitHub Release.

## Font License Attributions

- **Source Han Serif SC Light** — © Adobe, licensed under [SIL Open Font License 1.1](https://github.com/adobe-fonts/source-han-serif/blob/release/LICENSE.txt).
- **Zhuque Fangsong** — © TrionesType, licensed under [SIL Open Font License 1.1](https://github.com/TrionesType/zhuque/blob/main/OFL.txt).
