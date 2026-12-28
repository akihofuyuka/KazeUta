# KazeUta (風歌)

English · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

Minimalist, transparent, click-through Windows desktop MV lyric overlay for NetEase Cloud Music and Windows SMTC players.

## Quick Start

1. Download `KazeUta.exe` from [Releases](https://github.com/akihofuyuka/KazeUta/releases), put it in a folder, and run it.
2. Runs borderless, transparent, taskbar-hidden, and click-through by default — safe to overlay on your desktop or **Borderless Windowed** games without stealing clicks or focus.
3. Right-click the system tray icon to toggle **Debug Mode** (customize layout, palette, ambience, particles, font, wallpaper, and offset), switch monitors, toggle always-on-top, or enable **Launch at Startup**.

## Highlights

- **Synced Lyrics**: Word-by-word YRC with translations (automatic LRC fallback) and saved timing offset (`±15s`).
- **MV Visuals**: 5 layouts (including Japanese vertical), 7 ambience effects, 6 palettes + custom color picker, 4-season particles, bundled serif fonts, and custom local font / wallpaper support.
- **Zero-Residue Portable**: All settings, logs, cache, and WebView data stay inside `data/` next to `KazeUta.exe`. Disable startup in the tray and delete the folder to uninstall cleanly.

## Notes

- Requires Windows 10/11 (WebView2 Runtime).
- Some players (e.g. stock NetEase Cloud Music 3.x without a timeline plugin) do not report playback timestamps to Windows SMTC; adjust via the debug dock scrubber or offset if needed.

<details>
<summary>Development & Build</summary>

### Prerequisites
Windows 10/11, Rust (`x86_64-pc-windows-msvc`), Visual Studio Build Tools, Node.js (optional, for browser preview).

```powershell
# Download bundled open-source fonts (excluded from Git)
.\scripts\fetch-fonts.ps1

# Preview frontend in browser without compiling
node scripts/preview.mjs

# Run tests
cargo test --manifest-path src-tauri\Cargo.toml

# Build sanitized portable release binary (src-tauri\target\release\KazeUta.exe)
.\scripts\build-release.ps1
```

### Font Licenses
- **Source Han Serif SC Light** — © Adobe ([SIL OFL 1.1](https://github.com/adobe-fonts/source-han-serif/blob/release/LICENSE.txt))
- **Zhuque Fangsong** — © TrionesType ([SIL OFL 1.1](https://github.com/TrionesType/zhuque/blob/main/OFL.txt))

</details>
