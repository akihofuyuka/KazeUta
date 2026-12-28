# KazeUta (風歌)

[English](README.md) · [简体中文](README.zh-CN.md) · 日本語

シンプルで透明な、マウス透過対応の Windows デスクトップ MV 歌詞オーバーレイです。NetEase Cloud Music および Windows SMTC 対応プレイヤーと連携します。

## 使い方

1. [Releases](https://github.com/akihofuyuka/KazeUta/releases) から `KazeUta.exe` をダウンロードし、任意のフォルダに置いて起動します。
2. 既定で背景透明・タスクバー非表示・マウス透過で動作し、デスクトップや**ボーダーレスウィンドウ**のゲーム上でも操作やフォーカスを邪魔しません。
3. タスクトレイアイコンを右クリックして、**デバッグモード**（レイアウト・配色・演出・パーティクル・フォント・壁紙・遅延調整）、モニター切替、最前面表示、**スタートアップ登録**を切り替えられます。

## 主な機能

- **歌詞同期**：YRC 単語単位の同期と翻訳に対応（非対応曲は LRC へ自動フォールバック）、オフセット調整（`±15s`）を保存。
- **MV 風ビジュアル**：縦書きを含む 5 種類のレイアウト、7 種類の背景演出、6 種のカラープリセット＋自由配色、四季パーティクル、内蔵フォントおよびローカルフォント読み込み対応。
- **完全ポータブル**：設定・ログ・キャッシュ・WebView データはすべて `KazeUta.exe` と同じフォルダ内の `data/` に保存されます。アンインストール時はスタートアップをオフにしてフォルダごと削除するだけです。

## 備考

- Windows 10/11（WebView2 Runtime）が必要です。
- NetEase Cloud Music 3.x 標準版は再生位置を SMTC に送信しません。シークや途中起動での自動同期には、[BetterNCM](https://github.com/std-microblock/BetterNCM-Installer/releases/latest)（または `BetterNCMII.dll` を `msimg32.dll` にリネームしてインストール先へ配置）と [InfLink-rs](https://github.com/apoint123/inflink-rs/releases/latest) プラグイン（プラグインストアまたは `C:\betterncm\plugins` に配置）を導入し、クライアントを再起動してください。未導入時もデバッグバーで手動調整できます。

<details>
<summary>開発・ビルド</summary>

### 必要な環境
Windows 10/11、Rust（`x86_64-pc-windows-msvc`）、Visual Studio Build Tools、Node.js（ブラウザプレビュー用・任意）。

```powershell
# 同梱用オープンソースフォントを取得（Git 管理外）
.\scripts\fetch-fonts.ps1

# ビルド不要のブラウザプレビュー
node scripts/preview.mjs

# テスト実行
cargo test --manifest-path src-tauri\Cargo.toml

# パス情報を除去したリリースビルド（src-tauri\target\release\KazeUta.exe）
.\scripts\build-release.ps1
```

### フォントライセンス
- **Source Han Serif SC Light** — © Adobe ([SIL OFL 1.1](https://github.com/adobe-fonts/source-han-serif/blob/release/LICENSE.txt))
- **Zhuque Fangsong** — © TrionesType ([SIL OFL 1.1](https://github.com/TrionesType/zhuque/blob/main/OFL.txt))

</details>
