import { AssetStore, Prefs } from "./storage.js";
import { detectCurrentSeason, SEASON_LABELS } from "./particles.js";
import { PALETTE_PRESETS, normalizeHex, resolvePalette, applyPaletteToDocument } from "./palettes.js";
import { AMBIENCE_MODES } from "./ambience/index.js";

const FONT_PRESETS = {
  "source-han": {
    family: '"KazeUtaSerif", "Source Han Serif SC", "Noto Serif SC", "Noto Serif JP", serif',
    weight: 300,
  },
  zhuque: {
    family: '"ZhuqueFangsong", "KazeUtaSerif", serif',
    weight: 400,
  },
  kaiti: {
    family: '"LXGW WenKai", "LXGW WenKai Screen", "KaiTi", "STKaiti", "KazeUtaSerif", serif',
    weight: 400,
  },
  fangsong: {
    family: '"FangSong", "STFangsong", "ZhuqueFangsong", serif',
    weight: 400,
  },
  yahei: {
    family: '"Microsoft YaHei UI Light", "Microsoft YaHei Light", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif',
    weight: 300,
  },
  custom: {
    family: '"KazeUtaCustomFont", "KazeUtaSerif", serif',
    weight: 400,
  },
};

const LAYOUT_PRESETS = ["auto", "scene-center", "scene-a", "scene-b", "scene-c", "scene-d"];
const ANIM_PRESETS = ["auto", "hop", "float", "slide", "bloom"];
const CONTRAST_ORDER = ["clear", "high", "soft"];

const SIM_BACKDROPS = ["night", "sky", "washi", "alpha"];

export class ThemeController {
  constructor({
    stage,
    particles,
    ambience,
    invoke,
    log,
    isBrowserPreview = false,
    wallpaperImg,
    wallpaperSelect,
    browserBackdropGroup,
    pinnedWallpaperOption,
    clearWallpaperOption,
    customFontOption,
    fontSelect,
    layoutSelect,
    animSelect,
    fastMenuBtn,
    fastStaggerCheck,
    fastSnapCheck,
    ambienceSelect,
    paletteSelect,
    customPaletteOption,
    paletteColorInput,
    seasonSelect,
    seasonAutoOption,
    contrastSelect,
    transToggleBtn,
  }) {
    this.stage = stage;
    this.particles = particles;
    this.ambience = ambience;
    this.invoke = invoke;
    this.log = log;
    this.isBrowserPreview = Boolean(isBrowserPreview);
    this.el = {
      wallpaperImg,
      wallpaperSelect,
      browserBackdropGroup,
      pinnedWallpaperOption,
      clearWallpaperOption,
      customFontOption,
      fontSelect,
      layoutSelect,
      animSelect,
      fastMenuBtn,
      fastStaggerCheck,
      fastSnapCheck,
      ambienceSelect,
      paletteSelect,
      customPaletteOption,
      paletteColorInput,
      seasonSelect,
      seasonAutoOption,
      contrastSelect,
      transToggleBtn,
    };
    this.wallpaperUrl = null;
    this.hasStoredWallpaper = false;
    this.wallpaperEnabled = false;
    this.simBackdrop = SIM_BACKDROPS.includes(Prefs.get("kazeuta_sim_bg", "night"))
      ? Prefs.get("kazeuta_sim_bg", "night")
      : "night";
    this.fontPreset = "source-han";
    this.animPreset = "auto";
    this.ambienceMode = "auto";
    this.showTranslation = true;
    this.paletteKey = "frost";
    this.customPaletteHex = normalizeHex(Prefs.get("kazeuta_palette_custom", "#FFFFFF"), "#FFFFFF");
    this.contrastMode = CONTRAST_ORDER.includes(Prefs.get("kazeuta_contrast", "clear"))
      ? Prefs.get("kazeuta_contrast", "clear")
      : "clear";
    const parsedScale = parseFloat(Prefs.get("kazeuta_scale", "1"));
    this.lyricScale = Number.isFinite(parsedScale) ? Math.max(0.75, Math.min(1.5, parsedScale)) : 1;
  }

  async init() {
    this.applyReadability();
    this.applyLayout(Prefs.get("kazeuta_layout", "auto"));
    this.applyAnimation(Prefs.get("kazeuta_anim", "auto"));
    this.applyFastStagger(Prefs.get("kazeuta_fast_stagger", "1") !== "0");
    this.applyFastSnap(Prefs.get("kazeuta_fast_snap", "1") !== "0");
    this.applyShowTranslation(Prefs.get("kazeuta_show_trans", "1") !== "0");
    this.initSeason();
    this.applyPalette(Prefs.get("kazeuta_palette", "frost"), this.customPaletteHex);
    this.applyAmbience(Prefs.get("kazeuta_ambience", "auto"));
    await this.initFonts();
    await this.initWallpaper();
  }

  applyReadability() {
    document.body.classList.remove("contrast-clear", "contrast-high", "contrast-soft");
    document.body.classList.add(`contrast-${this.contrastMode}`);
    document.documentElement.style.setProperty("--lyric-scale", this.lyricScale.toFixed(2));
    this.el.contrastSelect.value = this.contrastMode;
  }

  setContrast(mode) {
    this.contrastMode = CONTRAST_ORDER.includes(mode) ? mode : "clear";
    Prefs.set("kazeuta_contrast", this.contrastMode);
    this.applyReadability();
  }

  adjustScale(delta) {
    this.lyricScale = Math.max(0.75, Math.min(1.5, Math.round((this.lyricScale + delta) * 100) / 100));
    Prefs.set("kazeuta_scale", this.lyricScale);
    this.applyReadability();
  }

  applyLayout(mode) {
    const resolved = LAYOUT_PRESETS.includes(mode) ? mode : "auto";
    this.stage.sceneMode = resolved;
    this.el.layoutSelect.value = resolved;
    Prefs.set("kazeuta_layout", resolved);
  }

  applyAnimation(key) {
    this.animPreset = ANIM_PRESETS.includes(key) ? key : "auto";
    this.stage.animMode = this.animPreset;
    document.body.dataset.anim = this.animPreset === "auto" ? "hop" : this.animPreset;
    this.el.animSelect.value = this.animPreset;
    Prefs.set("kazeuta_anim", this.animPreset);
  }

  syncFastMenuLabel() {
    if (!this.el.fastMenuBtn) return;
    const s = this.stage.fastStagger;
    const f = this.stage.fastSnap;
    this.el.fastMenuBtn.textContent = s && f ? "快句: 全开" : s ? "快句: 错峰" : f ? "快句: 速切" : "快句: 关";
  }

  applyFastStagger(enabled) {
    const on = Boolean(enabled);
    if (this.el.fastStaggerCheck) this.el.fastStaggerCheck.checked = on;
    Prefs.set("kazeuta_fast_stagger", on ? "1" : "0");
    this.stage.setFastOptions({ stagger: on });
    this.syncFastMenuLabel();
  }

  applyFastSnap(enabled) {
    const on = Boolean(enabled);
    if (this.el.fastSnapCheck) this.el.fastSnapCheck.checked = on;
    Prefs.set("kazeuta_fast_snap", on ? "1" : "0");
    this.stage.setFastOptions({ snap: on });
    this.syncFastMenuLabel();
  }

  applyShowTranslation(enabled) {
    const on = Boolean(enabled);
    this.showTranslation = on;
    if (this.el.transToggleBtn) {
      this.el.transToggleBtn.classList.toggle("active", on);
      this.el.transToggleBtn.setAttribute("aria-pressed", String(on));
    }
    Prefs.set("kazeuta_show_trans", on ? "1" : "0");
    this.stage.setShowTranslation(on);
  }

  toggleShowTranslation() {
    this.applyShowTranslation(!this.showTranslation);
  }

  initSeason() {
    this.el.seasonAutoOption.textContent = `粒子: 自动 (${SEASON_LABELS[detectCurrentSeason()]})`;
    const saved = Prefs.get("kazeuta_season", "auto");
    this.el.seasonSelect.value = saved;
    this.particles.setMode(saved);
  }

  setSeason(mode) {
    Prefs.set("kazeuta_season", mode);
    this.particles.setMode(mode);
    this.ambience.setSeason(this.particles.getActiveSeason());
  }

  applyAmbience(mode) {
    const resolved = AMBIENCE_MODES.includes(mode) ? mode : "auto";
    this.ambienceMode = resolved;
    this.el.ambienceSelect.value = resolved;
    Prefs.set("kazeuta_ambience", resolved);
    this.ambience.setSeason(this.particles.getActiveSeason());
    this.ambience.setMode(resolved);
  }

  applyPalette(key, customHex = this.customPaletteHex, persist = true) {
    const safeHex = normalizeHex(customHex, "#FFFFFF");
    const resolvedKey = key === "custom" ? "custom" : PALETTE_PRESETS[key] ? key : "frost";
    this.paletteKey = resolvedKey;
    this.customPaletteHex = safeHex;

    this.el.paletteColorInput.value = safeHex;
    const hasCustom = resolvedKey === "custom" || Boolean(Prefs.get("kazeuta_palette_custom", ""));
    this.el.customPaletteOption.hidden = !hasCustom;
    this.el.customPaletteOption.textContent = `配色: 自定义 ${safeHex}`;
    this.el.paletteSelect.value = resolvedKey;

    const palette = resolvePalette(resolvedKey, safeHex);
    applyPaletteToDocument(palette);
    this.ambience.setPalette(palette);

    if (persist) {
      Prefs.set("kazeuta_palette", resolvedKey);
      if (resolvedKey === "custom") Prefs.set("kazeuta_palette_custom", safeHex);
    }
  }

  async registerCustomFont(name, buffer) {
    const face = new FontFace("KazeUtaCustomFont", buffer);
    await face.load();
    document.fonts.add(face);
    this.el.customFontOption.textContent = name.replace(/\.(ttf|otf|woff2?)$/i, "") || "自定义字体";
    this.el.customFontOption.hidden = false;
  }

  applyFont(key) {
    const resolved = FONT_PRESETS[key] ? key : "source-han";
    const preset = FONT_PRESETS[resolved];
    this.fontPreset = resolved;
    document.documentElement.style.setProperty("--font-serif", preset.family);
    document.documentElement.style.setProperty("--font-weight-lyric", String(preset.weight));
    this.el.fontSelect.value = resolved;
    Prefs.set("kazeuta_font", resolved);
  }

  async initFonts() {
    const saved = Prefs.get("kazeuta_font", "source-han");
    let hasCustom = false;
    try {
      const stored = await AssetStore.get("custom_font");
      if (stored?.buffer) {
        await this.registerCustomFont(stored.name || "自定义字体", stored.buffer);
        hasCustom = true;
      }
    } catch (err) {
      this.log(`restore custom font failed: ${err}`);
    }
    this.applyFont(saved === "custom" && !hasCustom ? "source-han" : saved);
  }

  async importCustomFont(file) {
    const buffer = await file.arrayBuffer();
    await this.registerCustomFont(file.name, buffer);
    await AssetStore.put("custom_font", { name: file.name, buffer });
    this.applyFont("custom");
  }

  syncWallpaperUI() {
    this.el.pinnedWallpaperOption.hidden = !this.hasStoredWallpaper;
    this.el.clearWallpaperOption.hidden = !this.hasStoredWallpaper;
    this.el.browserBackdropGroup.hidden = !this.isBrowserPreview;
    if (this.wallpaperEnabled) {
      this.el.wallpaperSelect.value = "pinned";
    } else if (this.isBrowserPreview && this.simBackdrop) {
      this.el.wallpaperSelect.value = `sim:${this.simBackdrop}`;
    } else {
      this.el.wallpaperSelect.value = "transparent";
    }
  }

  async setSimBackdrop(key) {
    if (!this.isBrowserPreview) return;
    if (!key) {
      this.simBackdrop = "";
      delete document.body.dataset.simBg;
      Prefs.set("kazeuta_sim_bg", "");
    } else {
      const resolved = SIM_BACKDROPS.includes(key) ? key : "night";
      this.simBackdrop = resolved;
      document.body.dataset.simBg = resolved;
      Prefs.set("kazeuta_sim_bg", resolved);
    }
    if (this.wallpaperEnabled) {
      await this.setWallpaperEnabled(false);
    } else {
      this.syncWallpaperUI();
    }
  }

  applyWallpaperBlob(blob) {
    if (this.wallpaperUrl) URL.revokeObjectURL(this.wallpaperUrl);
    this.wallpaperUrl = URL.createObjectURL(blob);
    this.el.wallpaperImg.style.backgroundImage = `url("${this.wallpaperUrl}")`;
    this.hasStoredWallpaper = true;
    this.wallpaperEnabled = true;
    document.body.classList.add("has-custom-wallpaper");
    this.syncWallpaperUI();
  }

  async saveWallpaper(file) {
    this.applyWallpaperBlob(file);
    Prefs.set("kazeuta_wallpaper_enabled", "1");
    await AssetStore.put("custom_wallpaper", { name: file.name, blob: file });
    if (this.invoke) await this.invoke("set_always_on_top", { enabled: false });
  }

  async setWallpaperEnabled(enabled) {
    if (enabled) {
      if (!this.wallpaperUrl) {
        const stored = await AssetStore.get("custom_wallpaper");
        if (!stored?.blob) return false;
        this.applyWallpaperBlob(stored.blob);
      } else {
        this.wallpaperEnabled = true;
        document.body.classList.add("has-custom-wallpaper");
        this.syncWallpaperUI();
      }
      Prefs.set("kazeuta_wallpaper_enabled", "1");
      if (this.invoke) await this.invoke("set_always_on_top", { enabled: false });
      return true;
    }

    this.wallpaperEnabled = false;
    document.body.classList.remove("has-custom-wallpaper");
    this.syncWallpaperUI();
    Prefs.set("kazeuta_wallpaper_enabled", "0");
    if (this.invoke) await this.invoke("set_always_on_top", { enabled: true });
    return true;
  }

  async clearWallpaper() {
    if (this.wallpaperUrl) {
      URL.revokeObjectURL(this.wallpaperUrl);
      this.wallpaperUrl = null;
    }
    this.el.wallpaperImg.style.backgroundImage = "";
    this.hasStoredWallpaper = false;
    this.wallpaperEnabled = false;
    document.body.classList.remove("has-custom-wallpaper");
    this.syncWallpaperUI();
    Prefs.set("kazeuta_wallpaper_enabled", "0");
    await AssetStore.remove("custom_wallpaper");
    if (this.invoke) await this.invoke("set_always_on_top", { enabled: true });
  }

  async initWallpaper() {
    if (this.isBrowserPreview && this.simBackdrop) {
      document.body.dataset.simBg = this.simBackdrop;
    }
    try {
      const stored = await AssetStore.get("custom_wallpaper");
      this.hasStoredWallpaper = Boolean(stored?.blob);
      if (stored?.blob && Prefs.get("kazeuta_wallpaper_enabled", "0") === "1") {
        this.applyWallpaperBlob(stored.blob);
        if (this.invoke) await this.invoke("set_always_on_top", { enabled: false });
      } else {
        this.syncWallpaperUI();
      }
    } catch (err) {
      this.log(`restore wallpaper failed: ${err}`);
      this.syncWallpaperUI();
    }
  }
}
