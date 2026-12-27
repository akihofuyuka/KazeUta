import { AssetStore, Prefs } from "./storage.js";
import { detectCurrentSeason, SEASON_LABELS } from "./particles.js";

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

const ANIM_PRESETS = ["hop", "float", "slide", "bloom"];
const CONTRAST_ORDER = ["clear", "high", "soft"];
const CONTRAST_LABELS = { clear: "清晰", high: "高对比", soft: "通透" };

export class ThemeController {
  constructor({ particles, invoke, log, wallpaperImg, clearWallpaperBtn, customFontOption, fontSelect, animSelect, seasonSelect, seasonAutoOption, contrastBtn }) {
    this.particles = particles;
    this.invoke = invoke;
    this.log = log;
    this.el = {
      wallpaperImg,
      clearWallpaperBtn,
      customFontOption,
      fontSelect,
      animSelect,
      seasonSelect,
      seasonAutoOption,
      contrastBtn,
    };
    this.wallpaperUrl = null;
    this.animPreset = "hop";
    this.contrastMode = CONTRAST_ORDER.includes(Prefs.get("kazeuta_contrast", "clear"))
      ? Prefs.get("kazeuta_contrast", "clear")
      : "clear";
    const parsedScale = parseFloat(Prefs.get("kazeuta_scale", "1"));
    this.lyricScale = Number.isFinite(parsedScale) ? Math.max(0.75, Math.min(1.5, parsedScale)) : 1;
  }

  async init() {
    this.applyReadability();
    this.applyAnimation(Prefs.get("kazeuta_anim", "hop"));
    this.initSeason();
    await this.initFonts();
    await this.initWallpaper();
  }

  applyReadability() {
    document.body.classList.remove("contrast-clear", "contrast-high", "contrast-soft");
    document.body.classList.add(`contrast-${this.contrastMode}`);
    document.documentElement.style.setProperty("--lyric-scale", this.lyricScale.toFixed(2));
    this.el.contrastBtn.textContent = `清晰度: ${CONTRAST_LABELS[this.contrastMode]}`;
  }

  cycleContrast() {
    this.contrastMode = CONTRAST_ORDER[(CONTRAST_ORDER.indexOf(this.contrastMode) + 1) % CONTRAST_ORDER.length];
    Prefs.set("kazeuta_contrast", this.contrastMode);
    this.applyReadability();
  }

  adjustScale(delta) {
    this.lyricScale = Math.max(0.75, Math.min(1.5, Math.round((this.lyricScale + delta) * 100) / 100));
    Prefs.set("kazeuta_scale", this.lyricScale);
    this.applyReadability();
  }

  applyAnimation(key) {
    this.animPreset = ANIM_PRESETS.includes(key) ? key : "hop";
    document.body.dataset.anim = this.animPreset;
    this.el.animSelect.value = this.animPreset;
    Prefs.set("kazeuta_anim", this.animPreset);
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

  applyWallpaperBlob(blob) {
    if (this.wallpaperUrl) URL.revokeObjectURL(this.wallpaperUrl);
    this.wallpaperUrl = URL.createObjectURL(blob);
    this.el.wallpaperImg.style.backgroundImage = `url("${this.wallpaperUrl}")`;
    document.body.classList.add("has-custom-wallpaper");
    this.el.clearWallpaperBtn.hidden = false;
  }

  async saveWallpaper(file) {
    this.applyWallpaperBlob(file);
    Prefs.set("kazeuta_wallpaper_enabled", "1");
    await AssetStore.put("custom_wallpaper", { name: file.name, blob: file });
    if (this.invoke) await this.invoke("set_always_on_top", { enabled: false });
  }

  async clearWallpaper() {
    if (this.wallpaperUrl) {
      URL.revokeObjectURL(this.wallpaperUrl);
      this.wallpaperUrl = null;
    }
    this.el.wallpaperImg.style.backgroundImage = "";
    document.body.classList.remove("has-custom-wallpaper");
    this.el.clearWallpaperBtn.hidden = true;
    Prefs.set("kazeuta_wallpaper_enabled", "0");
    await AssetStore.remove("custom_wallpaper");
    if (this.invoke) await this.invoke("set_always_on_top", { enabled: true });
  }

  async initWallpaper() {
    if (Prefs.get("kazeuta_wallpaper_enabled", "0") !== "1") return;
    try {
      const stored = await AssetStore.get("custom_wallpaper");
      if (stored?.blob) {
        this.applyWallpaperBlob(stored.blob);
        if (this.invoke) await this.invoke("set_always_on_top", { enabled: false });
      }
    } catch (err) {
      this.log(`restore wallpaper failed: ${err}`);
    }
  }
}
