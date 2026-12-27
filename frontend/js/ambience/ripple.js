import { easeOutCubic, rgba, getStrokeRgb } from "./primitives.js";

const GOLD_RGB = [196, 160, 104];
const RING_SPECS = [
  { baseAlpha: 0.30, dash: [190, 310], speed: 0.09, gold: false },
  { baseAlpha: 0.22, dash: [44, 206], speed: -0.065, gold: false },
  { baseAlpha: 0.16, dash: [330, 670], speed: 0.048, gold: false },
  { baseAlpha: 0.34, dash: [16, 484], speed: -0.037, gold: true },
];
const ECHO_DELAYS = [0, 0.42, 0.84];
const ECHO_DURATION = 2.8;
const EXHALE_DURATION = 2.4;

/** 氛围：涟漪（四层缺口呼吸椭圆光圈 + 双轨道光点 + 换句呼气扩散波纹） */
export class RippleAmbience {
  constructor() {
    this.cx = 640;
    this.cy = 360;
    this.lastSceneKey = "";
    this.exhaleAge = 99;
    this.echoes = [];
    this.beatPhase = 0;
  }

  syncCenter(bounds, snap = false) {
    if (snap || (bounds.sceneKey && bounds.sceneKey !== this.lastSceneKey)) {
      this.lastSceneKey = bounds.sceneKey || "";
      this.cx = bounds.cx;
      this.cy = bounds.cy;
    }
  }

  spawnWave() {
    this.exhaleAge = 0;
    for (const delay of ECHO_DELAYS) {
      this.echoes.push({ age: -delay });
    }
    if (this.echoes.length > 9) this.echoes.splice(0, this.echoes.length - 9);
  }

  onShow(state) {
    this.echoes = [];
    this.syncCenter(state.bounds, true);
    this.spawnWave();
  }

  onLineChange(state) {
    this.syncCenter(state.bounds, false);
    this.spawnWave();
  }

  update(dt, state) {
    this.syncCenter(state.bounds, false);
    const k = Math.min(1, dt * 6);
    this.cx += (state.bounds.cx - this.cx) * k;
    this.cy += (state.bounds.cy - this.cy) * k;

    this.beatPhase = (this.beatPhase + dt / (60 / 72)) % 1;
    if (this.exhaleAge < EXHALE_DURATION) this.exhaleAge += dt;
    for (let i = this.echoes.length - 1; i >= 0; i--) {
      this.echoes[i].age += dt;
      if (this.echoes[i].age >= ECHO_DURATION) this.echoes.splice(i, 1);
    }
  }

  computeRadii(b) {
    if (b.isVertical) {
      const rx0 = Math.max(64, b.halfW + 30);
      const ry0 = Math.max(150, b.halfH + 40);
      return RING_SPECS.map((_, i) => ({
        rx: rx0 + i * 22,
        ry: ry0 + i * 36,
      }));
    }
    const rx0 = Math.max(160, b.halfW + 42);
    const ry0 = Math.max(76, b.halfH + 26);
    return RING_SPECS.map((_, i) => ({
      rx: rx0 + i * 48,
      ry: ry0 + i * 24,
    }));
  }

  render(ctx, _w, _h, state) {
    const b = state.bounds;
    const p = state.palette;
    const lineRgb = getStrokeRgb(p);
    const t = state.time;
    const beat = Math.exp(-3.4 * this.beatPhase);
    const radii = this.computeRadii(b);

    // 换句呼气缩放：1 -> 1.045 -> 1
    let exhaleScale = 1;
    if (this.exhaleAge < EXHALE_DURATION) {
      const u = this.exhaleAge / EXHALE_DURATION;
      const peak = 0.28;
      exhaleScale =
        u < peak
          ? 1 + 0.045 * easeOutCubic(u / peak)
          : 1 + 0.045 * (1 - easeOutCubic((u - peak) / (1 - peak)));
    }

    ctx.save();

    // 1. 四层同心缺口旋转椭圆环（第 4 环为淡金色）
    for (let i = 0; i < RING_SPECS.length; i++) {
      const spec = RING_SPECS[i];
      const rx = radii[i].rx * exhaleScale;
      const ry = radii[i].ry * exhaleScale;
      const color = spec.gold ? GOLD_RGB : lineRgb;
      const alpha = Math.min(0.9, spec.baseAlpha * (0.78 + 0.55 * beat));
      const approxCirc = Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)));
      const dashScale = approxCirc / 500;

      ctx.save();
      ctx.strokeStyle = rgba(color, alpha);
      ctx.lineWidth = 1;
      ctx.setLineDash([spec.dash[0] * dashScale, spec.dash[1] * dashScale]);
      ctx.lineDashOffset = -t * spec.speed * approxCirc;
      ctx.beginPath();
      ctx.ellipse(this.cx, this.cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. 换句时的 3 圈交错扩散涟漪
    const outer = radii[radii.length - 1];
    for (const e of this.echoes) {
      if (e.age < 0) continue;
      const u = e.age / ECHO_DURATION;
      const eased = easeOutCubic(u);
      const scale = 0.38 + (1.16 - 0.38) * eased;
      const alpha = u < 0.22 ? (u / 0.22) * 0.42 : (1 - (u - 0.22) / 0.78) * 0.42;
      if (alpha <= 0.004) continue;
      ctx.strokeStyle = rgba(lineRgb, alpha);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(this.cx, this.cy, outer.rx * scale, outer.ry * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 3. 两粒沿轨道缓慢公转的光点（一墨/霜，一淡金）
    const r2 = radii[1];
    const a1 = t * 0.14;
    ctx.fillStyle = rgba(lineRgb, 0.55 + 0.3 * beat);
    ctx.beginPath();
    ctx.arc(this.cx + r2.rx * Math.cos(a1), this.cy + r2.ry * Math.sin(a1), 1.9, 0, Math.PI * 2);
    ctx.fill();

    const r4 = radii[3];
    const a2 = -t * 0.09 + 2.2;
    ctx.fillStyle = rgba(GOLD_RGB, 0.52 + 0.3 * beat);
    ctx.beginPath();
    ctx.arc(this.cx + r4.rx * Math.cos(a2), this.cy + r4.ry * Math.sin(a2), 1.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
