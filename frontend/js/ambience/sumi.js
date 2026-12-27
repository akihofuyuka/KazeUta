import { clamp, rgba, getStrokeRgb } from "./primitives.js";

const GOLD_SILK_RGB = [196, 162, 98];

const SILK_THREADS = [
  { amp: 14, freq: 1.5, speed: 0.36, phase: 0.4, gold: false, spanScale: 1.18, xOff: -0.04, side: "top" },
  { amp: 16, freq: 1.3, speed: 0.29, phase: 2.3, gold: false, spanScale: 1.28, xOff: 0.03, side: "bottom1" },
  { amp: 10, freq: 1.8, speed: 0.42, phase: 4.1, gold: true, spanScale: 0.92, xOff: 0.08, side: "bottom2" },
];

/** 氛围：纸丝（三缕随微风轻漾的和纸游丝与金箔丝，横竖排版自适应） */
export class SumiSilkAmbience {
  constructor() {
    this.breezeImpulse = 0;
  }

  onShow() {
    this.breezeImpulse = 0.48;
  }

  onLineChange() {
    this.breezeImpulse = Math.min(1.0, this.breezeImpulse + 0.52);
  }

  update(dt) {
    this.breezeImpulse *= Math.exp(-dt * 1.45);
  }

  render(ctx, w, h, state) {
    const t = state.time;
    const b = state.bounds;
    const lineRgb = getStrokeRgb(state.palette);
    const wind = 1 + this.breezeImpulse * 0.55;
    const vertical = Boolean(b.isVertical);
    const segs = 48;

    for (const th of SILK_THREADS) {
      const threadRgb = th.gold ? GOLD_SILK_RGB : lineRgb;
      const peakA = th.gold ? 0.42 + this.breezeImpulse * 0.14 : 0.28 + this.breezeImpulse * 0.08;

      const spanPx = vertical
        ? clamp(Math.max(220, b.height * th.spanScale), 200, h * 0.8)
        : clamp(Math.max(360, b.width * th.spanScale), 300, w * 0.82);

      const start = vertical
        ? clamp(b.cy - spanPx * 0.5, 22, Math.max(22, h - spanPx - 22))
        : b.align === "left"
          ? clamp(b.left - 24, 20, Math.max(20, w - spanPx - 24))
          : clamp(b.cx - spanPx * 0.5 + w * th.xOff, 20, Math.max(20, w - spanPx - 24));

      const fixed = vertical
        ? th.side === "top"
          ? clamp(b.right + 20, 24, w - 24)
          : th.side === "bottom1"
            ? clamp(b.left - 22, 24, w - 24)
            : clamp(b.left - 38, 24, w - 24)
        : th.side === "top"
          ? clamp(b.top - 26, 22, h - 42)
          : th.side === "bottom1"
            ? clamp(b.bottom + 18, 42, h - 34)
            : clamp(b.bottom + 32, 46, h - 24);

      const grad = vertical
        ? ctx.createLinearGradient(fixed, start, fixed, start + spanPx)
        : ctx.createLinearGradient(start, fixed, start + spanPx, fixed);
      grad.addColorStop(0, rgba(threadRgb, 0));
      grad.addColorStop(0.2, rgba(threadRgb, peakA * 0.74));
      grad.addColorStop(0.54, rgba(threadRgb, peakA));
      grad.addColorStop(0.84, rgba(threadRgb, peakA * 0.68));
      grad.addColorStop(1, rgba(threadRgb, 0));

      const amp = th.amp * (vertical ? 0.8 : 1.0) * wind;
      const wave2Ratio = vertical ? 0.3 : 0.36;

      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const along = start + u * spanPx;
        const w1 = Math.sin(u * Math.PI * th.freq + t * th.speed + th.phase) * amp;
        const w2 = Math.cos(u * Math.PI * th.freq * 1.9 - t * th.speed * 0.72 + th.phase) * (th.amp * wave2Ratio);
        const across = fixed + (w1 + w2) * (0.28 + 0.72 * Math.sin(u * Math.PI));
        const x = vertical ? across : along;
        const y = vertical ? along : across;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = grad;
      ctx.lineWidth = th.gold ? 0.9 : 0.72;
      ctx.stroke();
      ctx.restore();
    }
  }
}
