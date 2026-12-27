export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
}

export const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

export function rgba(rgb, alpha) {
  const a = clamp(alpha, 0, 1);
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a.toFixed(4)})`;
}

export function getStrokeRgb(palette) {
  return palette.polarity === "light" ? palette.decorRgb : palette.textRgb;
}

// 复用缓冲区，避免每帧绘制大量丝带/浪峰时重复分配临时数组
let _ribbonCap = 0;
let _ux = new Float32Array(0);
let _uy = new Float32Array(0);
let _lx = new Float32Array(0);
let _ly = new Float32Array(0);

function ensureRibbonBuffers(n) {
  if (n <= _ribbonCap) return;
  _ribbonCap = Math.max(n, 64);
  _ux = new Float32Array(_ribbonCap);
  _uy = new Float32Array(_ribbonCap);
  _lx = new Float32Array(_ribbonCap);
  _ly = new Float32Array(_ribbonCap);
}

export function getDefaultBounds(w, h) {
  const halfW = Math.min(280, w * 0.28);
  const halfH = 38;
  const cx = w * 0.5;
  const cy = h * 0.48;
  return {
    cx,
    cy,
    left: cx - halfW,
    right: cx + halfW,
    top: cy - halfH,
    bottom: cy + halfH,
    width: halfW * 2,
    height: halfH * 2,
    halfW,
    halfH,
    isVertical: false,
    align: "center",
    sceneKey: "scene-center",
  };
}

/** 绘制两头尖细的丝带/枯笔/浪峰多边形 */
export function drawTaperedRibbon(ctx, pts, widthFn, colorRgb, alpha, haloOpts = null) {
  const n = pts.length;
  if (n < 2 || alpha <= 0.002) return;

  ensureRibbonBuffers(n);
  for (let i = 0; i < n; i++) {
    const prev = pts[i > 0 ? i - 1 : i];
    const next = pts[i < n - 1 ? i + 1 : i];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const hw = Math.max(0, widthFn(i / (n - 1)));
    _ux[i] = pts[i].x + nx * hw;
    _uy[i] = pts[i].y + ny * hw;
    _lx[i] = pts[i].x - nx * hw;
    _ly[i] = pts[i].y - ny * hw;
  }

  ctx.beginPath();
  ctx.moveTo(_ux[0], _uy[0]);
  for (let i = 1; i < n; i++) ctx.lineTo(_ux[i], _uy[i]);
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(_lx[i], _ly[i]);
  ctx.closePath();

  if (haloOpts && haloOpts.alpha > 0.002) {
    ctx.strokeStyle = rgba(haloOpts.rgb, haloOpts.alpha);
    ctx.lineWidth = haloOpts.width || 2.4;
    ctx.lineJoin = "round";
    ctx.stroke();
  }

  ctx.fillStyle = rgba(colorRgb, alpha);
  ctx.fill();
}
