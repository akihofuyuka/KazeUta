import { ThemeController } from "./theme.js";

export function formatMmSs(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(totalSec / 60)}:${String(totalSec % 60).padStart(2, "0")}`;
}

export class DebugDock {
  constructor({ clock, stage, particles, invoke, log, onModeChange, onSeek, onCustomLyrics }) {
    this.clock = clock;
    this.stage = stage;
    this.invoke = invoke;
    this.log = log;
    this.onModeChange = onModeChange;
    this.onSeek = onSeek;
    this.onCustomLyrics = onCustomLyrics;
    this.isDraggingSeek = false;

    const $ = (id) => document.getElementById(id);
    this.el = {
      statusBadge: $("statusBadge"),
      modeSmtcBtn: $("modeSmtcBtn"),
      modePreviewBtn: $("modePreviewBtn"),
      previewControls: $("previewControls"),
      playPauseBtn: $("playPauseBtn"),
      playPauseIcon: $("playPauseIcon"),
      playPauseLabel: $("playPauseLabel"),
      nextBtn: $("nextBtn"),
      modeButtons: document.querySelectorAll("[data-mode]"),
      seekBackBtn: $("seekBackBtn"),
      seekFwdBtn: $("seekFwdBtn"),
      seekRange: $("seekRange"),
      timeDisplay: $("timeDisplay"),
      durationDisplay: $("durationDisplay"),
      offsetMinusBtn: $("offsetMinusBtn"),
      offsetResetBtn: $("offsetResetBtn"),
      offsetPlusBtn: $("offsetPlusBtn"),
      fontSelect: $("fontSelect"),
      customFontOption: $("customFontOption"),
      importFontBtn: $("importFontBtn"),
      fontFileInput: $("fontFileInput"),
      animSelect: $("animSelect"),
      seasonSelect: $("seasonSelect"),
      seasonAutoOption: $("seasonAutoOption"),
      contrastBtn: $("contrastBtn"),
      fontDownBtn: $("fontDownBtn"),
      fontUpBtn: $("fontUpBtn"),
      refetchBtn: $("refetchBtn"),
      cycleMonitorBtn: $("cycleMonitorBtn"),
      uploadBtn: $("uploadBtn"),
      wallpaperInput: $("wallpaperInput"),
      clearWallpaperBtn: $("clearWallpaperBtn"),
      wallpaperImg: $("wallpaperImg"),
      customLyricBtn: $("customLyricBtn"),
      hideUiBtn: $("hideUiBtn"),
      restoreUiBtn: $("restoreUiBtn"),
      lockClickThroughBtn: $("lockClickThroughBtn"),
      drawerBackdrop: $("drawerBackdrop"),
      lyricDrawer: $("lyricDrawer"),
      lyricTextarea: $("lyricTextarea"),
      closeDrawerBtn: $("closeDrawerBtn"),
      applyLyricsBtn: $("applyLyricsBtn"),
    };

    this.theme = new ThemeController({ particles, invoke, log, ...this.el });
  }

  async init(handlers) {
    this.updateOffsetUI();
    await this.theme.init();
    this.bindEvents(handlers);
  }

  getAnimPreset() {
    return this.theme.animPreset;
  }

  setStatus(text) {
    this.el.statusBadge.textContent = text;
  }

  flashStatus(text, restoreFn, ms = 2200) {
    this.setStatus(text);
    setTimeout(restoreFn, ms);
  }

  updateClockUI(currentMs, totalMs) {
    this.el.durationDisplay.textContent = formatMmSs(totalMs);
    const maxSec = Math.max(10, Math.floor(totalMs / 1000));
    this.el.seekRange.max = String(maxSec);
    if (!this.isDraggingSeek) {
      this.el.seekRange.value = String(Math.max(0, Math.min(maxSec, Math.floor(currentMs / 1000))));
      this.el.timeDisplay.textContent = formatMmSs(currentMs);
    }
  }

  updatePreviewButtons(isPreviewMode, isPlaying) {
    this.el.modeSmtcBtn.classList.toggle("active", !isPreviewMode);
    this.el.modePreviewBtn.classList.toggle("active", isPreviewMode);
    this.el.previewControls.hidden = !isPreviewMode;
    this.el.playPauseLabel.textContent = isPlaying ? "暂停" : "播放";
    this.el.playPauseIcon.innerHTML = isPlaying
      ? '<rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect>'
      : '<polygon points="6 4 20 12 6 20 6 4"></polygon>';
  }

  updateOffsetUI() {
    const v = this.clock.offsetMs;
    this.el.offsetResetBtn.textContent = v > 0 ? `+${v}ms` : `${v}ms`;
  }

  isDrawerOpen() {
    return this.el.lyricDrawer.classList.contains("open");
  }

  bindEvents(h) {
    this.el.modeSmtcBtn.addEventListener("click", () => this.onModeChange(false));
    this.el.modePreviewBtn.addEventListener("click", () => this.onModeChange(true));
    this.el.playPauseBtn.addEventListener("click", h.onTogglePreviewPlay);
    this.el.nextBtn.addEventListener("click", h.onPreviewNext);

    this.el.modeButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        this.stage.sceneMode = btn.dataset.mode;
        this.el.modeButtons.forEach((b) => b.classList.toggle("active", b === btn));
        h.onSceneModeChanged();
      });
    });

    this.el.seekBackBtn.addEventListener("click", () => this.onSeek(this.clock.getEstimatedMs() - 5000));
    this.el.seekFwdBtn.addEventListener("click", () => this.onSeek(this.clock.getEstimatedMs() + 5000));
    this.el.seekRange.addEventListener("pointerdown", () => { this.isDraggingSeek = true; });
    this.el.seekRange.addEventListener("input", () => {
      this.el.timeDisplay.textContent = formatMmSs(Number(this.el.seekRange.value) * 1000);
    });
    this.el.seekRange.addEventListener("change", () => {
      this.isDraggingSeek = false;
      this.onSeek(Number(this.el.seekRange.value) * 1000);
    });

    this.el.offsetMinusBtn.addEventListener("click", () => { this.clock.offsetMs -= 100; this.updateOffsetUI(); });
    this.el.offsetPlusBtn.addEventListener("click", () => { this.clock.offsetMs += 100; this.updateOffsetUI(); });
    this.el.offsetResetBtn.addEventListener("click", () => { this.clock.offsetMs = 0; this.updateOffsetUI(); });

    this.el.fontSelect.addEventListener("change", () => this.theme.applyFont(this.el.fontSelect.value));
    this.el.importFontBtn.addEventListener("click", () => this.el.fontFileInput.click());
    this.el.fontFileInput.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        await this.theme.importCustomFont(file);
        this.flashStatus(`已切换字体: ${file.name}`, h.onRefreshStatus);
      } catch (err) {
        this.log(`custom font import error: ${err}`);
        this.flashStatus("字体导入失败", h.onRefreshStatus);
      } finally {
        this.el.fontFileInput.value = "";
      }
    });

    this.el.animSelect.addEventListener("change", () => {
      this.theme.applyAnimation(this.el.animSelect.value);
      h.onSceneModeChanged();
    });
    this.el.seasonSelect.addEventListener("change", () => this.theme.setSeason(this.el.seasonSelect.value));
    this.el.contrastBtn.addEventListener("click", () => this.theme.cycleContrast());
    this.el.fontDownBtn.addEventListener("click", () => this.theme.adjustScale(-0.1));
    this.el.fontUpBtn.addEventListener("click", () => this.theme.adjustScale(0.1));

    this.el.refetchBtn.addEventListener("click", async () => {
      if (!this.invoke) return;
      this.setStatus("正在重新获取歌词…");
      try {
        const res = await this.invoke("refetch_lyrics");
        if (res) h.onLyricsRefetched(res);
      } catch {
        this.flashStatus("歌词获取失败", h.onRefreshStatus);
      }
    });

    this.el.cycleMonitorBtn.addEventListener("click", async () => {
      if (!this.invoke) return;
      try {
        const label = await this.invoke("cycle_monitor");
        if (label) this.flashStatus(`已切至 ${label}`, h.onRefreshStatus);
      } catch {
        this.flashStatus("切屏失败", h.onRefreshStatus);
      }
    });

    this.el.uploadBtn.addEventListener("click", () => this.el.wallpaperInput.click());
    this.el.wallpaperInput.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        await this.theme.saveWallpaper(file);
        this.flashStatus("已固定壁纸（重启自动保留）", h.onRefreshStatus);
      } catch (err) {
        this.log(`wallpaper save failed: ${err}`);
      } finally {
        this.el.wallpaperInput.value = "";
      }
    });

    this.el.clearWallpaperBtn.addEventListener("click", async () => {
      try {
        await this.theme.clearWallpaper();
        this.flashStatus("已恢复透明模式", h.onRefreshStatus);
      } catch (err) {
        this.log(`clear wallpaper failed: ${err}`);
      }
    });

    const toggleUI = () => document.body.classList.toggle("ui-hidden");
    this.el.hideUiBtn.addEventListener("click", toggleUI);
    this.el.restoreUiBtn.addEventListener("click", toggleUI);
    this.el.lockClickThroughBtn.addEventListener("click", async () => {
      if (this.invoke) await this.invoke("set_click_through", { enabled: true });
      else h.onLocalClickThrough();
    });

    const openDrawer = () => {
      this.el.lyricTextarea.value = h
        .getPreviewLyrics()
        .map((item) => (item.tag ? `${item.text} | ${item.tag}` : item.text))
        .join("\n");
      this.el.drawerBackdrop.classList.add("open");
      this.el.lyricDrawer.classList.add("open");
    };
    const closeDrawer = () => {
      this.el.drawerBackdrop.classList.remove("open");
      this.el.lyricDrawer.classList.remove("open");
    };

    this.el.customLyricBtn.addEventListener("click", openDrawer);
    this.el.closeDrawerBtn.addEventListener("click", closeDrawer);
    this.el.drawerBackdrop.addEventListener("click", closeDrawer);
    this.el.applyLyricsBtn.addEventListener("click", () => {
      const parsed = this.el.lyricTextarea.value
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
          const [text, tag] = line.split("|");
          return { text: text.trim(), tag: tag ? tag.trim() : "CUSTOM", translation: "" };
        });
      if (parsed.length > 0) this.onCustomLyrics(parsed);
      closeDrawer();
    });

    window.addEventListener("keydown", (e) => {
      if (["TEXTAREA", "INPUT", "SELECT"].includes(e.target.tagName)) return;
      if (e.key === "h" || e.key === "H") toggleUI();
      else if (e.code === "Space" && h.isPreviewMode()) { e.preventDefault(); h.onTogglePreviewPlay(); }
      else if (e.key === "ArrowRight" && h.isPreviewMode()) h.onPreviewNext();
    });
  }
}
