import { ThemeController } from "./theme.js";

export function formatMmSs(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(totalSec / 60)}:${String(totalSec % 60).padStart(2, "0")}`;
}

export class DebugDock {
  constructor({ clock, stage, particles, ambience, invoke, log, isBrowserPreview = false, onModeChange, onSeek, onCustomLyrics }) {
    this.clock = clock;
    this.stage = stage;
    this.invoke = invoke;
    this.log = log;
    this.onModeChange = onModeChange;
    this.onSeek = onSeek;
    this.onCustomLyrics = onCustomLyrics;
    this.isDraggingSeek = false;
    this.flashTimer = null;

    const $ = (id) => document.getElementById(id);
    this.el = {
      statusBadge: $("statusBadge"),
      sourceSelect: $("sourceSelect"),
      smtcControls: $("smtcControls"),
      previewControls: $("previewControls"),
      playPauseBtn: $("playPauseBtn"),
      playPauseIcon: $("playPauseIcon"),
      playPauseLabel: $("playPauseLabel"),
      nextBtn: $("nextBtn"),
      seekBackBtn: $("seekBackBtn"),
      seekFwdBtn: $("seekFwdBtn"),
      seekRange: $("seekRange"),
      timeDisplay: $("timeDisplay"),
      durationDisplay: $("durationDisplay"),
      offsetMinusBtn: $("offsetMinusBtn"),
      offsetResetBtn: $("offsetResetBtn"),
      offsetPlusBtn: $("offsetPlusBtn"),
      layoutSelect: $("layoutSelect"),
      animSelect: $("animSelect"),
      fastDropdown: $("fastDropdown"),
      fastMenuBtn: $("fastMenuBtn"),
      fastPopover: $("fastPopover"),
      fastStaggerCheck: $("fastStaggerCheck"),
      fastSnapCheck: $("fastSnapCheck"),
      ambienceSelect: $("ambienceSelect"),
      paletteSelect: $("paletteSelect"),
      customPaletteOption: $("customPaletteOption"),
      paletteColorInput: $("paletteColorInput"),
      fontSelect: $("fontSelect"),
      customFontOption: $("customFontOption"),
      fontFileInput: $("fontFileInput"),
      seasonSelect: $("seasonSelect"),
      seasonAutoOption: $("seasonAutoOption"),
      wallpaperSelect: $("wallpaperSelect"),
      browserBackdropGroup: $("browserBackdropGroup"),
      pinnedWallpaperOption: $("pinnedWallpaperOption"),
      clearWallpaperOption: $("clearWallpaperOption"),
      wallpaperInput: $("wallpaperInput"),
      wallpaperImg: $("wallpaperImg"),
      contrastSelect: $("contrastSelect"),
      transToggleBtn: $("transToggleBtn"),
      fontDownBtn: $("fontDownBtn"),
      fontUpBtn: $("fontUpBtn"),
      refetchBtn: $("refetchBtn"),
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

    this.theme = new ThemeController({ stage, particles, ambience, invoke, log, isBrowserPreview, ...this.el });
  }

  async init(handlers) {
    this.updateOffsetUI();
    await this.theme.init();
    this.bindEvents(handlers);
  }

  getAnimPreset() {
    return this.theme.animPreset;
  }

  getAmbienceMode() {
    return this.theme.ambienceMode;
  }

  getPaletteKey() {
    return this.theme.paletteKey;
  }

  setStatus(text) {
    this.el.statusBadge.textContent = text;
  }

  flashStatus(text, restoreFn, ms = 2200) {
    clearTimeout(this.flashTimer);
    this.setStatus(text);
    this.flashTimer = setTimeout(() => {
      this.flashTimer = null;
      restoreFn();
    }, ms);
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
    this.el.sourceSelect.value = isPreviewMode ? "preview" : "smtc";
    this.el.smtcControls.hidden = isPreviewMode;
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
    this.el.sourceSelect.addEventListener("change", () => {
      this.onModeChange(this.el.sourceSelect.value === "preview");
    });
    this.el.playPauseBtn.addEventListener("click", h.onTogglePreviewPlay);
    this.el.nextBtn.addEventListener("click", h.onPreviewNext);

    this.el.layoutSelect.addEventListener("change", () => {
      this.theme.applyLayout(this.el.layoutSelect.value);
      h.onSceneModeChanged();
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

    this.el.offsetMinusBtn.addEventListener("click", () => {
      this.clock.setOffsetMs(this.clock.offsetMs - 100);
      this.updateOffsetUI();
    });
    this.el.offsetPlusBtn.addEventListener("click", () => {
      this.clock.setOffsetMs(this.clock.offsetMs + 100);
      this.updateOffsetUI();
    });
    this.el.offsetResetBtn.addEventListener("click", () => {
      this.clock.setOffsetMs(0);
      this.updateOffsetUI();
    });

    this.el.fontSelect.addEventListener("change", () => {
      if (this.el.fontSelect.value === "__import__") {
        this.el.fontSelect.value = this.theme.fontPreset;
        this.el.fontFileInput.click();
        return;
      }
      this.theme.applyFont(this.el.fontSelect.value);
    });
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
    const setFastPopoverOpen = (open) => {
      this.el.fastPopover.hidden = !open;
      this.el.fastMenuBtn.setAttribute("aria-expanded", String(open));
    };
    this.el.fastMenuBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      setFastPopoverOpen(this.el.fastPopover.hidden);
    });
    document.addEventListener("pointerdown", (e) => {
      if (!this.el.fastPopover.hidden && !this.el.fastDropdown.contains(e.target)) {
        setFastPopoverOpen(false);
      }
    });
    this.el.fastStaggerCheck.addEventListener("change", () => {
      this.theme.applyFastStagger(this.el.fastStaggerCheck.checked);
    });
    this.el.fastSnapCheck.addEventListener("change", () => {
      this.theme.applyFastSnap(this.el.fastSnapCheck.checked);
    });
    this.el.ambienceSelect.addEventListener("change", () => {
      this.theme.applyAmbience(this.el.ambienceSelect.value);
    });
    this.el.paletteSelect.addEventListener("change", () => {
      if (this.el.paletteSelect.value === "__pick__") {
        this.el.paletteSelect.value = this.theme.paletteKey;
        this.el.paletteColorInput.click();
        return;
      }
      this.theme.applyPalette(this.el.paletteSelect.value);
    });
    this.el.paletteColorInput.addEventListener("input", () => {
      this.theme.applyPalette("custom", this.el.paletteColorInput.value, false);
    });
    this.el.paletteColorInput.addEventListener("change", () => {
      this.theme.applyPalette("custom", this.el.paletteColorInput.value, true);
    });
    this.el.seasonSelect.addEventListener("change", () => this.theme.setSeason(this.el.seasonSelect.value));
    this.el.contrastSelect.addEventListener("change", () => this.theme.setContrast(this.el.contrastSelect.value));
    this.el.transToggleBtn.addEventListener("click", () => this.theme.toggleShowTranslation());
    this.el.fontDownBtn.addEventListener("click", () => this.theme.adjustScale(-0.1));
    this.el.fontUpBtn.addEventListener("click", () => this.theme.adjustScale(0.1));

    this.el.wallpaperSelect.addEventListener("change", async () => {
      const val = this.el.wallpaperSelect.value;
      if (val === "__pick__") {
        this.theme.syncWallpaperUI();
        this.el.wallpaperInput.click();
      } else if (val === "__clear__") {
        try {
          await this.theme.clearWallpaper();
          this.flashStatus("已清除壁纸并恢复透明", h.onRefreshStatus);
        } catch (err) {
          this.log(`clear wallpaper failed: ${err}`);
        }
      } else if (val.startsWith("sim:")) {
        await this.theme.setSimBackdrop(val.slice(4));
      } else if (val === "transparent") {
        if (this.theme.isBrowserPreview) await this.theme.setSimBackdrop("");
        else await this.theme.setWallpaperEnabled(false);
      } else {
        await this.theme.setWallpaperEnabled(val === "pinned");
      }
    });
    this.el.wallpaperInput.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        await this.theme.saveWallpaper(file);
        this.flashStatus("已固定壁纸并贴底显示", h.onRefreshStatus);
      } catch (err) {
        this.log(`wallpaper save failed: ${err}`);
      } finally {
        this.el.wallpaperInput.value = "";
      }
    });

    this.el.refetchBtn.addEventListener("click", async () => {
      if (!this.invoke) return;
      this.setStatus("正在重新获取歌词…");
      try {
        const res = await this.invoke("refetch_lyrics");
        if (res) h.onLyricsRefetched(res);
        else h.onRefreshStatus();
      } catch {
        this.flashStatus("歌词获取失败", h.onRefreshStatus);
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
      if (e.key === "Escape" && !this.el.fastPopover.hidden) {
        setFastPopoverOpen(false);
        return;
      }
      if (["TEXTAREA", "INPUT", "SELECT"].includes(e.target.tagName)) return;
      if (e.key === "h" || e.key === "H") toggleUI();
      else if (e.code === "Space" && h.isPreviewMode()) { e.preventDefault(); h.onTogglePreviewPlay(); }
      else if (e.key === "ArrowRight" && h.isPreviewMode()) h.onPreviewNext();
      else if (e.key === "ArrowLeft" && h.isPreviewMode() && h.onPreviewPrev) h.onPreviewPrev();
    });
  }
}
