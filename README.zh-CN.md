# KazeUta (風歌)

[English](README.md) · 简体中文 · [日本語](README.ja.md)

极简、透明、可鼠标穿透的 Windows 桌面 MV 悬浮歌词，支持网易云音乐及 Windows 系统媒体播放（SMTC）。

## 快速上手

1. 前往 [Releases](https://github.com/akihofuyuka/KazeUta/releases) 下载 `KazeUta.exe`，放到任意文件夹中双击运行。
2. 默认透明悬浮、不占任务栏、鼠标穿透，可直接叠在桌面或**无边框窗口化**游戏上，不抢焦点、不挡点击。
3. 右键系统托盘图标可切换**调试模式**（调整排版、配色、氛围、粒子、字体、壁纸与歌词偏移）、切换显示屏幕、切换置顶/贴底或开启**开机自启动**。

## 特点

- **歌词同步**：优先读取网易云逐字歌词（YRC）与翻译，自动降级 LRC；支持手动进度与偏移微调（`±15s` 自动保存）。
- **日系 MV 视觉**：5 种分镜排版（含竖排）、7 种氛围动效、6 套主题色与自定义取色、四季粒子，内置思源宋体 Light / 朱雀仿宋并支持导入本地字体。
- **绿色便携、零残留**：配置、日志、歌词缓存和 WebView 数据全部保存在 `.exe` 同级的 `data/` 目录中。不用时关闭开机自启动并直接删除文件夹即可彻底卸载。

## 说明

- 需 Windows 10/11（自带 WebView2 Runtime）。
- 原版网易云 3.x 默认不向系统上报精确进度。如需拖进度条或半途启动自动同步，安装 [BetterNCM](https://github.com/std-microblock/BetterNCM-Installer/releases/latest)（或把 `BetterNCMII.dll` 改名为 `msimg32.dll` 放进网易云安装目录），再安装 [InfLink-rs](https://github.com/apoint123/inflink-rs/releases/latest) 插件（在插件商店安装或放入 `C:\betterncm\plugins`）并重启网易云即可；不装插件也可在调试栏手动校准进度或偏移。

<details>
<summary>开发与构建</summary>

### 环境要求
Windows 10/11、Rust（`x86_64-pc-windows-msvc`）、Visual Studio Build Tools、Node.js（可选，用于网页预览）。

```powershell
# 拉取内置开源字体（仓库不含字体二进制）
.\scripts\fetch-fonts.ps1

# 零编译网页预览前端
node scripts/preview.mjs

# 运行单元测试
cargo test --manifest-path src-tauri\Cargo.toml

# 构建去路径便携发行版（src-tauri\target\release\KazeUta.exe）
.\scripts\build-release.ps1
```

### 字体许可
- **Source Han Serif SC Light（思源宋体 Light）** — © Adobe ([SIL OFL 1.1](https://github.com/adobe-fonts/source-han-serif/blob/release/LICENSE.txt))
- **Zhuque Fangsong（朱雀仿宋）** — © TrionesType ([SIL OFL 1.1](https://github.com/TrionesType/zhuque/blob/main/OFL.txt))

</details>
