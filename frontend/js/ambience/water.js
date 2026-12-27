import { clamp, rand, rgba, getStrokeRgb } from "./primitives.js";

/** 氛围 II：余波 · 水面弦振（六阶物理阻尼琴弦 + 透视涟漪 + 进度露珠） */
export class WaterStringAmbience {
  constructor() {
    this.modes = Array.from({ length: 6 }, (_, i) => ({
      n: i + 1,
      amp: 0,
      vel: 0,
      omega: (i + 1) * 5.8 + i * 0.4,
      zeta: 0.72 + i * 0.42,
    }));
    this.ripples = [];
    this.glints = [];
    this.energy = 0;
  }

  pluck(posNorm, strength) {
    const s = Math.min(strength, 1.35);
    for (const m of this.modes) {
      const shape = Math.sin(m.n * Math.PI * posNorm);
      const excitation = (shape / Math.pow(m.n, 1.35)) * s * 13.5;
      m.amp += excitation * 0.55;
      m.vel += excitation * 3.0;
    }
    this.ripples.push({
      u: posNorm,
      age: 0,
      life: 3.8 + Math.random() * 1.1,
      maxRx: 88 + s * 66,
      strength: 0.55 + s * 0.45,
    });
    if (this.ripples.length > 5) this.ripples.shift();

    this.glints.push({ u: posNorm, age: 0, life: 2.2, strength: s });
    if (this.glints.length > 4) this.glints.shift();
  }

  onShow() {
    this.ripples = [];
    this.glints = [];
    this.pluck(rand(0.32, 0.68), 0.95);
  }

  onLineChange(state) {
    const b = state?.bounds;
    const strength = b?.isVertical ? 0.82 : 0.96;
    const pos = b?.align === "left" ? rand(0.18, 0.58) : rand(0.28, 0.72);
    this.pluck(pos, strength);
  }

  update(dt, state) {
    let totalE = 0;
    for (const m of this.modes) {
      const acc = -(m.omega * m.omega) * m.amp - 2 * m.zeta * m.vel;
      m.vel += acc * dt;
      m.amp += m.vel * dt;
      totalE += Math.abs(m.amp);
    }
    // 极轻的呼吸共振
    this.modes[0].amp += Math.sin(state.time * 2.0) * 0.028;
    this.energy += (Math.min(1, totalE / 14) - this.energy) * Math.min(1, dt * 6);

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      this.ripples[i].age += dt;
      if (this.ripples[i].age >= this.ripples[i].life) this.ripples.splice(i, 1);
    }
    for (let i = this.glints.length - 1; i >= 0; i--) {
      this.glints[i].age += dt;
      if (this.glints[i].age >= this.glints[i].life) this.glints.splice(i, 1);
    }
  }

  evalDisplacement(u) {
    const env = Math.sin(Math.PI * u);
    let d = 0;
    for (const m of this.modes) {
      d += m.amp * Math.sin(m.n * Math.PI * u);
    }
    return d * (0.32 + 0.68 * env);
  }

  render(ctx, w, h, state) {
    const b = state.bounds;
    const p = state.palette;
    const isVertical = Boolean(b.isVertical);
    const lineRgb = getStrokeRgb(p);
    const rippleRgb = p.polarity === "light" ? p.secondaryRgb : p.accentRgb;
    const glowRgb = p.glowRgb;
    const prog = clamp(state.lineProgress || 0, 0, 1);

    if (isVertical) {
      const stringX = clamp(b.left - 24, 24, w - 40);
      const span = clamp(Math.max(240, b.height + 110), 220, h * 0.78);
      const y0 = clamp(b.cy - span * 0.5, 24, h - span - 24);
      this.renderString(ctx, true, stringX, y0, span, lineRgb, rippleRgb, glowRgb, prog);
    } else if (b.align === "left") {
      const stringY = clamp(b.bottom + 18, 48, h - 42);
      const x0 = clamp(b.left - 44, 20, Math.max(20, w - 340));
      const span = clamp(b.width + 240, 380, Math.max(380, w - x0 - 28));
      this.renderString(ctx, false, stringY, x0, span, lineRgb, rippleRgb, glowRgb, prog);
    } else {
      const stringY = clamp(b.bottom + 18, 48, h - 42);
      const span = clamp(Math.max(420, b.width + 220), 360, w * 0.8);
      const x0 = clamp(b.cx - span * 0.5, 24, w - span - 24);
      this.renderString(ctx, false, stringY, x0, span, lineRgb, rippleRgb, glowRgb, prog);
    }
  }

  makeFadeGradient(ctx, vertical, fixedCoord, startCoord, span, rgb, centerAlpha, edgeAlpha) {
    const g = vertical
      ? ctx.createLinearGradient(fixedCoord, startCoord, fixedCoord, startCoord + span)
      : ctx.createLinearGradient(startCoord, fixedCoord, startCoord + span, fixedCoord);
    g.addColorStop(0, rgba(rgb, 0));
    g.addColorStop(0.16, rgba(rgb, edgeAlpha));
    g.addColorStop(0.5, rgba(rgb, centerAlpha));
    g.addColorStop(0.84, rgba(rgb, edgeAlpha));
    g.addColorStop(1, rgba(rgb, 0));
    return g;
  }

  renderString(ctx, vertical, fixedCoord, startCoord, span, lineRgb, rippleRgb, glowRgb, prog) {
    const pt = (u) => {
      const d = this.evalDisplacement(u);
      return vertical
        ? { x: fixedCoord + d, y: startCoord + u * span }
        : { x: startCoord + u * span, y: fixedCoord + d };
    };

    // 1. 透视双环水面涟漪
    for (const r of this.ripples) {
      const k = r.age / r.life;
      const ease = 1 - Math.pow(1 - k, 2.35);
      const rx = 10 + ease * r.maxRx;
      const ry = rx * 0.24;
      const alpha = Math.pow(1 - k, 2.1) * 0.36 * r.strength;
      const c = pt(r.u);

      ctx.save();
      ctx.translate(c.x, c.y);
      if (vertical) ctx.rotate(Math.PI / 2);

      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(rippleRgb, alpha);
      ctx.lineWidth = Math.max(0.5, 1.18 * (1 - k * 0.55));
      ctx.stroke();

      if (rx > 22) {
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(rippleRgb, alpha * 0.52);
        ctx.lineWidth = 0.65;
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.beginPath();
    const steps = 96;
    for (let i = 0; i <= steps; i++) {
      const p = pt(i / steps);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }

    const haloAlpha = 0.14 + this.energy * 0.14;
    ctx.strokeStyle = this.makeFadeGradient(ctx, vertical, fixedCoord, startCoord, span, rippleRgb, haloAlpha, haloAlpha * 0.7);
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // 3. 纤细琴弦主芯（两端渐隐至 0）
    const coreAlpha = 0.34 + this.energy * 0.24;
    ctx.strokeStyle = this.makeFadeGradient(ctx, vertical, fixedCoord, startCoord, span, lineRgb, coreAlpha, coreAlpha * 0.72);
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // 4. 沿弦滑动的句进度露珠
    const progU = 0.14 + prog * 0.72;
    const dp = pt(progU);
    const progFade = Math.sin(Math.PI * prog);
    if (progFade > 0.02) {
      const dg = ctx.createRadialGradient(dp.x, dp.y, 0, dp.x, dp.y, 10);
      dg.addColorStop(0, rgba(rippleRgb, 0.44 * progFade));
      dg.addColorStop(1, rgba(rippleRgb, 0));
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.arc(dp.x, dp.y, 10, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = rgba(lineRgb, 0.78 * progFade);
      ctx.beginPath();
      ctx.arc(dp.x, dp.y, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. 拨弦瞬间的微光
    for (const gl of this.glints) {
      const k = gl.age / gl.life;
      const a = Math.sin(k * Math.PI) * (1 - k) * 0.56 * gl.strength;
      const gp = pt(gl.u);
      const rg = ctx.createRadialGradient(gp.x, gp.y, 0, gp.x, gp.y, 15);
      rg.addColorStop(0, rgba(glowRgb, a));
      rg.addColorStop(0.45, rgba(rippleRgb, a * 0.5));
      rg.addColorStop(1, rgba(rippleRgb, 0));
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(gp.x, gp.y, 15, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
