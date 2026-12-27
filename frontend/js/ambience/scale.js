import { clamp, easeOutCubic, smoothstep, rgba, getStrokeRgb } from "./primitives.js";

const TICK_STEP = 8;
const RIPPLE_LIFE = 3.2;
const PLAYHEAD_RING_LIFE = 1.5;

/** 氛围：刻度（两端渐隐时间轴 + 呼吸刻度涟漪 + 朱红播放头，横竖排版自适应） */
export class ScaleAmbience {
  constructor() {
    this.ripples = [];
    this.ringAge = 99;
    this.beatPhase = 0;
  }

  onShow() {
    this.ripples = [{ u: 0, age: 0 }];
    this.ringAge = 0;
  }

  onLineChange() {
    this.ripples.push({ u: 0, age: 0 });
    if (this.ripples.length > 4) this.ripples.shift();
    this.ringAge = 0;
  }

  update(dt) {
    this.beatPhase = (this.beatPhase + dt / (60 / 72)) % 1;
    if (this.ringAge < PLAYHEAD_RING_LIFE) this.ringAge += dt;
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      this.ripples[i].age += dt;
      if (this.ripples[i].age > RIPPLE_LIFE) this.ripples.splice(i, 1);
    }
  }

  render(ctx, w, h, state) {
    const b = state.bounds;
    const p = state.palette;
    const lineRgb = getStrokeRgb(p);
    const accentRgb = p.sealRgb;
    const prog = clamp(state.lineProgress || 0, 0, 1);
    const beat = Math.exp(-3.4 * this.beatPhase);
    const vertical = Boolean(b.isVertical);

    let fixedCoord;
    let startCoord;
    let span;
    if (vertical) {
      fixedCoord = clamp(b.left - 24, 34, w - 40);
      span = clamp(Math.max(260, b.height + 100), 220, h * 0.8);
      startCoord = clamp(b.cy - span * 0.5, 24, h - span - 24);
    } else if (b.align === "left") {
      fixedCoord = clamp(b.bottom + 20, 48, h - 42);
      startCoord = clamp(b.left - 24, 20, Math.max(20, w - 320));
      span = clamp(Math.max(440, b.width + 200), 320, Math.max(320, w - startCoord - 28));
    } else {
      fixedCoord = clamp(b.bottom + 20, 48, h - 42);
      span = clamp(Math.max(480, b.width + 240), 360, w * 0.82);
      startCoord = clamp(b.cx - span * 0.5, 24, w - span - 24);
    }

    const endCoord = startCoord + span;
    const phCoord = startCoord + span * prog;

    ctx.save();

    // 1. 两端渐隐基线
    const baseGrad = vertical
      ? ctx.createLinearGradient(fixedCoord, startCoord, fixedCoord, endCoord)
      : ctx.createLinearGradient(startCoord, fixedCoord, endCoord, fixedCoord);
    baseGrad.addColorStop(0, rgba(lineRgb, 0));
    baseGrad.addColorStop(0.14, rgba(lineRgb, 0.24));
    baseGrad.addColorStop(0.86, rgba(lineRgb, 0.24));
    baseGrad.addColorStop(1, rgba(lineRgb, 0));
    ctx.strokeStyle = baseGrad;
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (vertical) {
      ctx.moveTo(fixedCoord, startCoord);
      ctx.lineTo(fixedCoord, endCoord);
    } else {
      ctx.moveTo(startCoord, fixedCoord);
      ctx.lineTo(endCoord, fixedCoord);
    }
    ctx.stroke();

    // 2. 刻度群（两端羽化至 0；靠近播放头与波纹前锋时亮起并拉长）
    const tickCount = Math.floor(span / TICK_STEP);
    ctx.lineWidth = 1;
    for (let i = 0; i <= tickCount; i++) {
      const pos = startCoord + i * TICK_STEP;
      const u = i / Math.max(1, tickCount);
      const edgeFade = smoothstep(0, 0.14, u) * (1 - smoothstep(0.86, 1, u));
      if (edgeFade <= 0.01) continue;

      const baseLen = i % 25 === 0 ? 15 : i % 5 === 0 ? 9 : 4;
      const d = pos - phCoord;
      const near = Math.exp(-(d * d) / (2 * 30 * 30));
      let len = baseLen * (0.72 + 0.28 * beat) + near * (9 + 7 * beat);
      let op = 0.26 + near * 0.5;

      for (let k = 0; k < this.ripples.length; k++) {
        const r = this.ripples[k];
        const front = r.age * 300;
        const origin = startCoord + r.u * span;
        const q = (Math.abs(pos - origin) - front) / 46;
        const v = Math.exp(-q * q) * Math.exp(-r.age * 1.25);
        len += v * 15;
        op += v * 0.42;
      }

      ctx.strokeStyle = rgba(lineRgb, Math.min(0.95, op) * edgeFade);
      ctx.beginPath();
      if (vertical) {
        ctx.moveTo(fixedCoord, pos);
        ctx.lineTo(fixedCoord - len, pos);
      } else {
        ctx.moveTo(pos, fixedCoord);
        ctx.lineTo(pos, fixedCoord + len);
      }
      ctx.stroke();
    }

    // 3. 朱红播放头指示线与圆点
    ctx.strokeStyle = rgba(accentRgb, 0.78);
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    if (vertical) {
      ctx.moveTo(fixedCoord, phCoord);
      ctx.lineTo(fixedCoord + 16, phCoord);
    } else {
      ctx.moveTo(phCoord, fixedCoord);
      ctx.lineTo(phCoord, fixedCoord - 16);
    }
    ctx.stroke();

    const dotX = vertical ? fixedCoord : phCoord;
    const dotY = vertical ? phCoord : fixedCoord;
    ctx.fillStyle = rgba(accentRgb, 0.94);
    ctx.beginPath();
    ctx.arc(dotX, dotY, 2.4, 0, Math.PI * 2);
    ctx.fill();

    // 4. 换句时的朱红光圈脉冲
    if (this.ringAge < PLAYHEAD_RING_LIFE) {
      const k = this.ringAge / PLAYHEAD_RING_LIFE;
      const e = easeOutCubic(k);
      const r = 7 * (0.34 + (2.3 - 0.34) * e);
      const a = 0.9 * (1 - k);
      ctx.strokeStyle = rgba(accentRgb, a);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(dotX, dotY, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }
}
