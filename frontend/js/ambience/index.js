import { clamp, getDefaultBounds } from "./primitives.js";
import { WindAmbience } from "./wind.js";
import { WaterStringAmbience } from "./water.js";
import { ScaleAmbience } from "./scale.js";
import { RippleAmbience } from "./ripple.js";
import { SumiSilkAmbience } from "./sumi.js";
import { ViewfinderAmbience } from "./viewfinder.js";
import { PALETTE_PRESETS } from "../palettes.js";

/** 氛围引擎插件注册表：新增氛围只需在此登记一项 */
export const AMBIENCE_REGISTRY = {
  wind: WindAmbience,
  water: WaterStringAmbience,
  scale: ScaleAmbience,
  ripple: RippleAmbience,
  sumi: SumiSilkAmbience,
  viewfinder: ViewfinderAmbience,
};

export const AMBIENCE_AUTO_ORDER = ["wind", "water", "scale", "ripple", "sumi", "viewfinder", "classic"];
export const AMBIENCE_MODES = ["auto", ...AMBIENCE_AUTO_ORDER, "off"];
const pickRandom = (list) => list[Math.floor(Math.random() * list.length)];

export class AmbienceManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.width = 0;
    this.height = 0;
    this.mode = "auto";
    this.activeKey = pickRandom(AMBIENCE_AUTO_ORDER);
    this.time = 0;
    this.palette = PALETTE_PRESETS.frost;
    this.season = "winter";
    this.bounds = getDefaultBounds(1280, 720);
    this.lineIndex = 0;
    this.lineDurationMs = 5000;
    this.fadeAlpha = 1;
    this.instances = Object.fromEntries(
      Object.keys(AMBIENCE_REGISTRY).map((key) => [key, new AMBIENCE_REGISTRY[key]()])
    );
  }

  getActiveKey() {
    if (this.mode === "classic" || this.mode === "off") return this.mode;
    return this.activeKey;
  }

  syncBodyClasses() {
    const active = this.getActiveKey();
    document.body.classList.remove("ambience-custom", "ambience-classic", "ambience-off");
    if (active === "classic") document.body.classList.add("ambience-classic");
    else if (active === "off") document.body.classList.add("ambience-off");
    else document.body.classList.add("ambience-custom");
  }

  clearCanvas() {
    if (this.width > 0) this.ctx.clearRect(0, 0, this.width, this.height);
  }

  makeState(lineProgress = 0) {
    return {
      time: this.time,
      width: this.width,
      height: this.height,
      bounds: this.bounds,
      palette: this.palette,
      season: this.season,
      lineIndex: this.lineIndex,
      lineDurationMs: this.lineDurationMs,
      lineProgress,
    };
  }

  switchEngine(key) {
    if ((key !== "classic" && !this.instances[key]) || this.activeKey === key) return false;
    this.activeKey = key;
    this.syncBodyClasses();
    if (key === "classic") {
      this.clearCanvas();
      return true;
    }
    this.fadeAlpha = 0.05;
    this.instances[key].onShow?.(this.makeState(0));
    return true;
  }

  setMode(mode) {
    this.mode = AMBIENCE_MODES.includes(mode) ? mode : "auto";
    const nextKey = this.mode === "auto" ? pickRandom(AMBIENCE_AUTO_ORDER) : this.mode;
    this.activeKey = nextKey;
    this.syncBodyClasses();

    if (this.getActiveKey() === "classic" || this.mode === "off") {
      this.clearCanvas();
      return;
    }

    this.fadeAlpha = 0.1;
    this.instances[nextKey]?.onShow?.(this.makeState(0));
  }

  setPalette(palette) {
    if (palette) this.palette = palette;
  }

  setSeason(season) {
    this.season = season || "winter";
    this.instances.wind?.onSeasonChange?.(this.makeState(0));
  }

  setBounds(bounds) {
    if (bounds && bounds.width > 0) this.bounds = bounds;
    else if (this.width > 0) this.bounds = getDefaultBounds(this.width, this.height);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!this.bounds || this.bounds.width <= 0) {
      this.bounds = getDefaultBounds(this.width, this.height);
    }
  }

  onTrackChange(trackKey) {
    if (this.mode !== "auto" || !trackKey) return;
    this.switchEngine(pickRandom(AMBIENCE_AUTO_ORDER));
  }

  onLineChange({ bounds, lineIndex, lineDurationMs }) {
    if (bounds) this.bounds = bounds;
    if (typeof lineIndex === "number") this.lineIndex = lineIndex;
    if (typeof lineDurationMs === "number" && lineDurationMs > 0) {
      this.lineDurationMs = lineDurationMs;
    }

    if (this.mode === "classic" || this.mode === "off") return;

    // auto 模式下每句随机切换一套氛围（含经典星芒）；若抽中当前引擎则触发本句动效
    if (this.mode === "auto" && this.switchEngine(pickRandom(AMBIENCE_AUTO_ORDER))) {
      return;
    }

    if (this.activeKey !== "classic") {
      this.instances[this.activeKey]?.onLineChange?.(this.makeState(0));
    }
  }

  frame(dt, lineProgress = 0) {
    if (this.getActiveKey() === "classic" || this.mode === "off" || this.width <= 0) return;

    const clampedDt = clamp(dt, 0, 0.05);
    this.time += clampedDt;
    this.fadeAlpha = Math.min(1, this.fadeAlpha + clampedDt * 2.4);

    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    const engine = this.instances[this.activeKey];
    if (!engine) return;

    const state = this.makeState(clamp(lineProgress, 0, 1));
    engine.update(clampedDt, state);

    ctx.save();
    ctx.globalAlpha = this.fadeAlpha;
    engine.render(ctx, this.width, this.height, state);
    ctx.restore();
  }
}
