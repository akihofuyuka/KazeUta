import { clamp, rgba, getStrokeRgb } from "./primitives.js";

/** 氛围：胶片 · 观景窗（四角裁切标 + 旁轴裂像对焦环 + 24fps 帧计数 + 朱红曝光刻度针） */
export class ViewfinderAmbience {
  constructor() {
    this.box = {
      cx: 640,
      cy: 360,
      w: 420,
      h: 120,
      tcx: 640,
      tcy: 360,
      tw: 420,
      th: 120,
      vcx: 0,
      vcy: 0,
      vw: 0,
      vh: 0,
    };
    this.lastSceneKey = "";
    this.focusSplit = 0;
    this.leakAlpha = 0;
    this.leakSide = 1;
    this.beatPulse = 0;
    this.beatPhase = 0;
    this.frameCount = 1042;
  }

  updateTarget(bounds, snap = false) {
    const padX = bounds.isVertical ? 54 : 62;
    const padY = bounds.isVertical ? 50 : 48;
    this.box.tw = Math.max(bounds.isVertical ? 116 : 260, bounds.width + padX);
    this.box.th = Math.max(bounds.isVertical ? 220 : 118, bounds.height + padY);
    this.box.tcx = bounds.cx;
    this.box.tcy = bounds.cy;

    if (snap || (bounds.sceneKey && bounds.sceneKey !== this.lastSceneKey)) {
      this.lastSceneKey = bounds.sceneKey || "";
      this.box.cx = this.box.tcx;
      this.box.cy = this.box.tcy;
      this.box.w = this.box.tw * 0.95;
      this.box.h = this.box.th * 0.95;
      this.box.vcx = 0;
      this.box.vcy = 0;
      this.box.vw = 0;
      this.box.vh = 0;
    }
  }

  onShow(state) {
    this.updateTarget(state.bounds, true);
    this.focusSplit = 5.4;
    this.leakAlpha = 0.72;
  }

  onLineChange(state) {
    this.updateTarget(state.bounds, false);
    this.focusSplit = (Math.random() > 0.5 ? 1 : -1) * (4.6 + Math.random() * 1.8);
    this.leakAlpha = 0.82;
    this.leakSide = -this.leakSide;
    this.beatPulse = 0.85;
  }

  update(dt, state) {
    this.updateTarget(state.bounds, false);
    const k = 42;
    const c = 11.5;
    const b = this.box;

    b.vcx += (k * (b.tcx - b.cx) - c * b.vcx) * dt;
    b.vcy += (k * (b.tcy - b.cy) - c * b.vcy) * dt;
    b.vw += (k * (b.tw - b.w) - c * b.vw) * dt;
    b.vh += (k * (b.th - b.h) - c * b.vh) * dt;

    b.cx += b.vcx * dt;
    b.cy += b.vcy * dt;
    b.w += b.vw * dt;
    b.h += b.vh * dt;

    this.focusSplit *= Math.exp(-dt * 4.4);
    this.leakAlpha *= Math.exp(-dt * 2.4);
    this.beatPulse *= Math.exp(-dt * 5.2);
    this.beatPhase = (this.beatPhase + dt / (60 / 72)) % 1;
    this.frameCount += dt * 24;
  }

  render(ctx, w, h, state) {
    const b = state.bounds;
    const p = state.palette;
    const lineRgb = getStrokeRgb(p);
    const sealRgb = p.sealRgb;
    const vertical = Boolean(b.isVertical);
    const beat = Math.exp(-3.6 * this.beatPhase) * 0.45 + this.beatPulse * 0.55;
    const breathe = beat * 2.2;

    const halfW = this.box.w * 0.5 + breathe;
    const halfH = this.box.h * 0.5 + breathe * 0.5;
    const left = clamp(this.box.cx - halfW, 14, w - 14);
    const right = clamp(this.box.cx + halfW, 14, w - 14);
    const top = clamp(this.box.cy - halfH, 14, h - 14);
    const bottom = clamp(this.box.cy + halfH, 14, h - 14);
    const boxW = Math.max(80, right - left);
    const boxH = Math.max(80, bottom - top);
    const cx = (left + right) * 0.5;
    const cy = (top + bottom) * 0.5;

    ctx.save();

    // 1. 仅在换句瞬间掠过的克制胶片漏光（无常驻光斑）
    if (this.leakAlpha > 0.01) {
      const lx = this.leakSide > 0 ? right - 18 : left + 18;
      const ly = top + boxH * 0.35;
      const lr = 160;
      const a = this.leakAlpha * 0.11;
      const lg = ctx.createRadialGradient(lx, ly, 4, lx, ly, lr);
      lg.addColorStop(0, rgba([214, 112, 74], a));
      lg.addColorStop(0.45, rgba([232, 168, 108], a * 0.55));
      lg.addColorStop(1, rgba([232, 168, 108], 0));
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. 四角落 0.85px 建筑级裁切角标（无封闭边框）
    const arm = 12;
    ctx.strokeStyle = rgba(lineRgb, 0.36);
    ctx.lineWidth = 0.85;
    const corners = [
      [left, top, 1, 1],
      [right, top, -1, 1],
      [left, bottom, 1, -1],
      [right, bottom, -1, -1],
    ];
    for (const [x, y, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(x + dx * arm, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + dy * arm);
      ctx.stroke();
    }

    // 两侧中点细刻度
    ctx.strokeStyle = rgba(lineRgb, 0.24);
    ctx.beginPath();
    ctx.moveTo(left - 5, cy);
    ctx.lineTo(left + 2, cy);
    ctx.moveTo(right - 2, cy);
    ctx.lineTo(right + 5, cy);
    ctx.stroke();

    // 3. 旁轴裂像对焦环（合焦时自动切为朱红）
    const rx = left + 22;
    const ry = top + 20;
    const rr = 7.5;
    ctx.strokeStyle = rgba(lineRgb, 0.3);
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.arc(rx, ry, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(rx - rr, ry);
    ctx.lineTo(rx + rr, ry);
    ctx.stroke();

    const locked = Math.abs(this.focusSplit) < 0.35;
    ctx.strokeStyle = locked ? rgba(sealRgb, 0.84) : rgba(lineRgb, 0.56);
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(rx + this.focusSplit, ry - rr + 1.5);
    ctx.lineTo(rx + this.focusSplit, ry);
    ctx.moveTo(rx - this.focusSplit, ry);
    ctx.lineTo(rx - this.focusSplit, ry + rr - 1.5);
    ctx.stroke();

    // 4. 24fps 等宽帧计数器（竖排落右下角避让窄栏）
    ctx.font = '300 9.5px "IBM Plex Mono", Consolas, monospace';
    ctx.fillStyle = rgba(lineRgb, 0.4);
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    const fStr = String(Math.floor(this.frameCount)).padStart(5, "0");
    ctx.fillText(`F·${fStr}`, vertical ? right - 12 : right - 14, vertical ? bottom - 14 : ry);

    // 5. 曝光刻度尺 + 朱红进度针与对焦丝（横竖复用同一绘制函数）
    this.drawExposureScale(
      ctx,
      vertical,
      vertical ? left + 13 : bottom - 13,
      vertical ? cy : cx,
      vertical ? Math.min(220, boxH * 0.58) : Math.min(260, boxW * 0.52),
      vertical ? 20 : 24,
      vertical ? 5 : 6,
      clamp(state.lineProgress || 0, 0, 1),
      beat,
      lineRgb,
      sealRgb
    );

    ctx.restore();
  }

  drawExposureScale(ctx, vertical, fixed, center, span, tickCount, majorStep, prog, beat, lineRgb, sealRgb) {
    const start = center - span * 0.5;
    const needle = start + prog * span;

    for (let i = 0; i <= tickCount; i++) {
      const pos = start + (i / tickCount) * span;
      const isMajor = i % majorStep === 0;
      const dist = Math.abs(pos - needle);
      const nearBoost = dist < 14 ? (1 - dist / 14) * beat * 2.6 : 0;
      const len = (isMajor ? 5.5 : 2.8) + nearBoost;
      ctx.strokeStyle = rgba(lineRgb, isMajor ? 0.34 : 0.18);
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      if (vertical) {
        ctx.moveTo(fixed - len * 0.5, pos);
        ctx.lineTo(fixed + len * 0.5, pos);
      } else {
        ctx.moveTo(pos, fixed - len * 0.5);
        ctx.lineTo(pos, fixed + len * 0.5);
      }
      ctx.stroke();
    }

    const nx = vertical ? fixed : needle;
    const ny = vertical ? needle : fixed;
    const auraR = 9 + beat * 5;
    const aura = ctx.createRadialGradient(nx, ny, 0.5, nx, ny, auraR);
    aura.addColorStop(0, rgba(sealRgb, 0.25 + beat * 0.14));
    aura.addColorStop(1, rgba(sealRgb, 0));
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(nx, ny, auraR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rgba(sealRgb, 0.94);
    ctx.beginPath();
    ctx.arc(nx, ny, 2.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = rgba(sealRgb, 0.65);
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    if (vertical) {
      ctx.moveTo(nx + 3, ny);
      ctx.lineTo(nx + 7.5, ny);
    } else {
      ctx.moveTo(nx, ny - 7.5);
      ctx.lineTo(nx, ny - 3);
    }
    ctx.stroke();
  }
}
