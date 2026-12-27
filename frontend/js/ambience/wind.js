import { clamp, lerp, rand, smoothstep, rgba, getStrokeRgb, drawTaperedRibbon } from "./primitives.js";

const SEASON_KEYS = ["spring", "summer", "autumn", "winter"];

const SEASON_TINTS = {
  spring: [242, 198, 208],
  summer: [186, 232, 224],
  autumn: [232, 186, 134],
  winter: [202, 230, 248],
};

// 四缕层次感更强的风丝（主丝 + 伴丝 + 尾缕 + 极细游丝）
const WIND_STRANDS = [
  { back: 0, scale: 1.0, yOff: 0, wMax: 1.05, op: 0.46 },
  { back: 44, scale: 0.78, yOff: 6.5, wMax: 0.64, op: 0.30 },
  { back: 102, scale: 0.56, yOff: -5.5, wMax: 0.52, op: 0.24 },
  { back: 164, scale: 0.36, yOff: 2.2, wMax: 0.36, op: 0.18 },
];

const LANE_OFFSETS = [
  { sign: -1, pad: 46 },
  { sign: 1, pad: 54 },
  { sign: -1, pad: 86 },
  { sign: 1, pad: 84 },
  { sign: -1, pad: 34 },
];

function mixRgb(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function drawSakuraPetal(ctx) {
  const g = ctx.createRadialGradient(-1, -4, 1, 0, 0, 12);
  g.addColorStop(0, "rgba(255, 246, 248, 0.88)");
  g.addColorStop(0.55, "rgba(248, 200, 214, 0.72)");
  g.addColorStop(1, "rgba(232, 152, 174, 0.60)");

  ctx.fillStyle = g;
  ctx.strokeStyle = "rgba(210, 132, 154, 0.62)";
  ctx.lineWidth = 0.75;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(0, -8.5);
  // 樱花瓣顶部浅缺口 + 柔和瓣弧
  ctx.bezierCurveTo(1.8, -10.8, 7.6, -7.8, 7.2, -1.2);
  ctx.bezierCurveTo(6.8, 4.4, 2.8, 8.2, 0, 9.6);
  ctx.bezierCurveTo(-2.8, 8.2, -6.8, 4.4, -7.2, -1.2);
  ctx.bezierCurveTo(-7.6, -7.8, -1.8, -10.8, 0, -8.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = "rgba(255, 246, 250, 0.48)";
  ctx.lineWidth = 0.45;
  ctx.beginPath();
  ctx.moveTo(0, 8.5);
  ctx.quadraticCurveTo(0.4, 0, 0, -6.5);
  ctx.stroke();
}

function drawMapleLeaf(ctx) {
  const g = ctx.createRadialGradient(0, -1, 1, 0, -1, 14);
  g.addColorStop(0, "rgba(248, 178, 92, 0.86)");
  g.addColorStop(0.58, "rgba(222, 98, 68, 0.76)");
  g.addColorStop(1, "rgba(176, 62, 54, 0.66)");

  ctx.fillStyle = g;
  ctx.strokeStyle = "rgba(154, 58, 46, 0.66)";
  ctx.lineWidth = 0.75;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(0, 7.2);
  ctx.lineTo(1.6, 3.4);
  ctx.lineTo(7.4, 4.8);
  ctx.lineTo(5.2, 0.6);
  ctx.lineTo(10.6, -2.4);
  ctx.lineTo(4.6, -3.4);
  ctx.lineTo(5.8, -8.2);
  ctx.lineTo(1.8, -5.8);
  ctx.lineTo(0, -12.2);
  ctx.lineTo(-1.8, -5.8);
  ctx.lineTo(-5.8, -8.2);
  ctx.lineTo(-4.6, -3.4);
  ctx.lineTo(-10.6, -2.4);
  ctx.lineTo(-5.2, 0.6);
  ctx.lineTo(-7.4, 4.8);
  ctx.lineTo(-1.6, 3.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = "rgba(255, 224, 176, 0.42)";
  ctx.lineWidth = 0.45;
  ctx.beginPath();
  ctx.moveTo(0, 11.2);
  ctx.lineTo(0, -9.8);
  ctx.moveTo(0, 2.2);
  ctx.lineTo(8.2, -2.0);
  ctx.moveTo(0, 2.2);
  ctx.lineTo(-8.2, -2.0);
  ctx.stroke();
}

function drawGinkgoLeaf(ctx) {
  const g = ctx.createRadialGradient(0, 2, 1, 0, -4, 13);
  g.addColorStop(0, "rgba(250, 222, 136, 0.86)");
  g.addColorStop(1, "rgba(218, 174, 82, 0.68)");

  ctx.fillStyle = g;
  ctx.strokeStyle = "rgba(170, 128, 54, 0.72)";
  ctx.lineWidth = 0.75;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(0, 4.8);
  ctx.bezierCurveTo(-1.2, 2.0, -10.0, -0.8, -10.6, -7.4);
  ctx.bezierCurveTo(-11.0, -12.6, -5.2, -14.8, -0.5, -10.6);
  ctx.lineTo(0, -9.4);
  ctx.lineTo(0.5, -10.6);
  ctx.bezierCurveTo(5.2, -14.8, 11.0, -12.6, 10.6, -7.4);
  ctx.bezierCurveTo(10.0, -0.8, 1.2, 2.0, 0, 4.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = "rgba(170, 128, 54, 0.45)";
  ctx.lineWidth = 0.45;
  ctx.beginPath();
  ctx.moveTo(0, 10.5);
  ctx.lineTo(0, -8.8);
  ctx.moveTo(0, 4.2);
  ctx.lineTo(-5.6, -8.2);
  ctx.moveTo(0, 4.2);
  ctx.lineTo(5.6, -8.2);
  ctx.stroke();
}

function drawSnowCrystal(ctx, palette) {
  const isLight = palette.polarity === "light";
  const coreRgb = isLight ? [242, 250, 255] : [86, 124, 158];
  const haloRgb = isLight ? [184, 224, 250] : [255, 255, 255];

  const rg = ctx.createRadialGradient(0, 0, 0.5, 0, 0, 14);
  rg.addColorStop(0, rgba(haloRgb, isLight ? 0.36 : 0.42));
  rg.addColorStop(1, rgba(haloRgb, 0));
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();

  const arm = 10.5;
  ctx.strokeStyle = rgba(coreRgb, isLight ? 0.88 : 0.74);
  ctx.lineCap = "round";
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    ctx.moveTo(0, 0);
    ctx.lineTo(cos * arm, sin * arm);

    // 两侧双层分叉冰棱
    for (const [ratio, bLen] of [[0.5, 3.6], [0.76, 2.5]]) {
      const bx = cos * arm * ratio;
      const by = sin * arm * ratio;
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(a + 0.72) * bLen, by + Math.sin(a + 0.72) * bLen);
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(a - 0.72) * bLen, by + Math.sin(a - 0.72) * bLen);
    }
  }
  ctx.stroke();

  // 中心六棱环
  ctx.lineWidth = 0.65;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const hx = Math.cos(a) * 2.8;
    const hy = Math.sin(a) * 2.8;
    if (i === 0) ctx.moveTo(hx, hy);
    else ctx.lineTo(hx, hy);
  }
  ctx.closePath();
  ctx.stroke();
}

function drawFireflyMotif(ctx, item, t, alpha) {
  const pulse = 0.65 + 0.35 * Math.sin(t * 3.8 + item.ph);
  const coreRgb = item.variant === 0 ? [255, 236, 158] : [172, 248, 234];
  const haloRgb = item.variant === 0 ? [255, 212, 118] : [132, 230, 220];

  // 尾迹光丝（柔和拖尾）
  if (item.trail && item.trail.length > 2) {
    for (let i = 1; i < item.trail.length; i++) {
      const k = i / item.trail.length;
      const p0 = item.trail[i - 1];
      const p1 = item.trail[i];
      ctx.strokeStyle = rgba(haloRgb, k * k * 0.42 * alpha * pulse);
      ctx.lineWidth = 0.8 + k * 2.0;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
  }

  // 外层柔光 + 中心流萤核
  const r = 16 * (0.88 + 0.2 * pulse);
  const rg = ctx.createRadialGradient(item.drawX, item.drawY, 0.5, item.drawX, item.drawY, r);
  rg.addColorStop(0, rgba([255, 255, 244], 0.96 * alpha * pulse));
  rg.addColorStop(0.22, rgba(coreRgb, 0.72 * alpha * pulse));
  rg.addColorStop(0.55, rgba(haloRgb, 0.24 * alpha * pulse));
  rg.addColorStop(1, rgba(haloRgb, 0));
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.arc(item.drawX, item.drawY, r, 0, Math.PI * 2);
  ctx.fill();
}

/** 氛围：风纹随季（四缕灵动风丝 + 随粒子季节切换的樱瓣/流萤/红枫银杏/冰晶雪花） */
export class WindAmbience {
  constructor() {
    this.gusts = Array.from({ length: 3 }, () => ({
      active: false,
      t: 0,
      dur: 7.5,
      laneOffset: -64,
      side: -1,
      amp: 1,
      seed: 0,
      launchedLeaf: false,
    }));
    this.leaves = Array.from({ length: 2 }, () => ({
      active: false,
      t: 0,
      dur: 9,
      x: 0,
      y: 0,
      drawX: 0,
      drawY: 0,
      vx: 64,
      ph: 0,
      season: "winter",
      variant: 0,
      laneOffset: -64,
      trail: [],
    }));
    this.nextGust = 0.4;
    this.gustCount = 0;
  }

  resolveSeason(state) {
    if (state.season && SEASON_TINTS[state.season]) {
      return state.season;
    }
    return SEASON_KEYS[Math.abs(state.lineIndex || 0) % SEASON_KEYS.length];
  }

  onSeasonChange(state) {
    const season = this.resolveSeason(state);
    this.leaves.forEach((l, i) => {
      l.season = season;
      l.variant = i % 2;
      l.trail = [];
    });
  }

  spawnGust(state) {
    const slot = this.gusts.find((s) => !s.active);
    if (!slot) return;
    const b = state.bounds;
    const lane = LANE_OFFSETS[this.gustCount % LANE_OFFSETS.length];
    let laneOffset = lane.sign * (b.halfH + lane.pad) + rand(-10, 10);
    // 顶部排版上方空间不足时，自动引流到歌词下方留白区
    if (!b.isVertical && b.top < 78 && laneOffset < 0) {
      laneOffset = b.halfH + rand(28, 76);
    }
    slot.active = true;
    slot.t = 0;
    slot.dur = rand(6.2, 8.6);
    slot.laneOffset = laneOffset;
    slot.side = this.gustCount % 2 === 0 ? -1 : 1;
    slot.amp = rand(0.84, 1.24);
    slot.seed = rand(0, 10);
    slot.launchedLeaf = false;
    this.gustCount++;
  }

  spawnLeaf(laneOffset, state, startX) {
    const leaf = this.leaves.find((l) => !l.active);
    if (!leaf) return;
    const b = state.bounds;
    const h = state.height || 720;
    leaf.active = true;
    leaf.t = 0;
    leaf.dur = rand(8.0, 10.2);
    leaf.season = this.resolveSeason(state);
    leaf.variant = Math.random() < 0.5 ? 0 : 1;
    leaf.laneOffset = laneOffset;
    leaf.trail = [];
    if (b.isVertical) {
      leaf.x = startX !== undefined ? startX : clamp(b.left - rand(28, 76), 40, (state.width || 1280) - 40);
      leaf.y = clamp(b.top - rand(10, 50), 20, h * 0.5);
      leaf.vx = rand(-14, 18);
    } else {
      leaf.x = startX !== undefined ? startX : Math.max(24, b.left - rand(60, 180));
      leaf.y = clamp(b.cy + laneOffset + rand(-6, 6), 28, h - 40);
      leaf.vx = rand(60, 86);
    }
    leaf.drawX = leaf.x;
    leaf.drawY = leaf.y;
    leaf.ph = rand(0, Math.PI * 2);
  }

  curveY(x, baseY, t, seed, amp, bounds, h) {
    const wave =
      15 * Math.sin(x * 0.0042 - t * 1.22 + seed) +
      6.2 * Math.sin(x * 0.009 + t * 0.68 + seed * 1.6) +
      2.6 * Math.sin(x * 0.017 - t * 1.9 + seed * 0.7);
    const dist = x - bounds.cx;
    const sigma = Math.max(170, bounds.halfW + 60);
    const avoid = Math.exp(-(dist * dist) / (2 * sigma * sigma));
    const dir = baseY < bounds.cy ? -1 : 1;
    // 左翼阶梯两行向右下倾斜，其余保持微上扬斜风
    const slant = bounds.sceneKey === "scene-d" ? 0.055 * dist : -0.075 * dist;
    return clamp(baseY + wave * amp + dir * 26 * avoid + slant, 24, h - 30);
  }

  onShow(state) {
    const b = state.bounds;
    this.gusts.forEach((s) => { s.active = false; s.t = 0; });
    this.leaves.forEach((l) => { l.active = false; l.t = 0; l.trail = []; });
    this.gustCount = 0;
    this.nextGust = 4.2;

    const topTight = !b.isVertical && b.top < 78;
    const g0 = this.gusts[0];
    g0.active = true;
    g0.t = 1.6;
    g0.dur = 8.0;
    g0.laneOffset = topTight ? b.halfH + 34 : -(b.halfH + 46);
    g0.side = -1;
    g0.amp = 1.05;
    g0.seed = 2.4;
    g0.launchedLeaf = true;

    const g1 = this.gusts[1];
    g1.active = true;
    g1.t = 0.35;
    g1.dur = 8.6;
    g1.laneOffset = topTight ? b.halfH + 78 : b.halfH + 54;
    g1.side = 1;
    g1.amp = 1.0;
    g1.seed = 5.8;
    g1.launchedLeaf = true;
    this.gustCount = 2;

    this.spawnLeaf(g0.laneOffset, state, b.isVertical ? b.left - 42 : Math.max(40, b.left - 110));
    this.leaves[0].t = 1.1;
  }

  onLineChange(state) {
    const activeGusts = this.gusts.filter((g) => g.active);
    if (activeGusts.length < 3) this.spawnGust(state);
    const activeLeaves = this.leaves.filter((l) => l.active);
    activeLeaves.forEach((l) => {
      l.t = Math.max(l.t, l.dur * 0.78);
    });
    if (activeLeaves.length < 2) {
      const lane = activeGusts.length ? activeGusts[activeGusts.length - 1].laneOffset : 54;
      this.spawnLeaf(
        lane,
        state,
        state.bounds.isVertical ? state.bounds.left - rand(28, 72) : Math.max(24, state.bounds.left - rand(60, 180))
      );
    }
  }

  update(dt, state) {
    const t = state.time;
    const w = state.width || 1280;
    const h = state.height || 720;
    const b = state.bounds;

    this.nextGust -= dt;
    if (this.nextGust <= 0) {
      this.spawnGust(state);
      this.nextGust = rand(5.0, 8.4);
    }

    for (const s of this.gusts) {
      if (!s.active) continue;
      s.t += dt;
      const age = s.t / s.dur;
      if (age >= 1) {
        s.active = false;
        continue;
      }
      if (!s.launchedLeaf && age > 0.14) {
        s.launchedLeaf = true;
        const count = this.leaves.filter((l) => l.active).length;
        if (count === 0 || (count === 1 && Math.random() < 0.3)) {
          const head = lerp(-260, w + 320, Math.pow(age, 0.88));
          const len = (240 + 180 * smoothstep(0, 0.16, age)) * s.amp;
          this.spawnLeaf(
            s.laneOffset,
            state,
            b.isVertical ? clamp(b.left - rand(30, 72), 36, w - 36) : clamp(head - len * 0.52, 40, w * 0.65)
          );
        }
      }
    }

    for (const l of this.leaves) {
      if (!l.active) continue;
      l.t += dt;
      const age = l.t / l.dur;
      if (age >= 1) {
        l.active = false;
        l.trail = [];
        continue;
      }
      if (b.isVertical) {
        l.x += (l.vx + 10 * Math.sin(l.t * 1.4 + l.ph)) * dt;
        l.y += (l.season === "summer" ? 28 : 50 + 24 * age) * dt;
      } else {
        const slowDown = lerp(1, 0.45, smoothstep(0.6, 1, age));
        l.x += l.vx * slowDown * dt;
        const topTight = b.top < 78;
        const lane = topTight && l.laneOffset < 0 ? b.halfH + 40 : l.laneOffset;
        const baseY = clamp(b.cy + lane, 30, h - 42);
        const sigma = Math.max(170, b.halfW + 60);
        const avoid = Math.exp(-Math.pow(l.x - b.cx, 2) / (2 * sigma * sigma));
        const slant = b.sceneKey === "scene-d" ? 0.055 * (l.x - b.cx) : -0.075 * (l.x - b.cx);
        // 夏季流萤轻盈浮升，其他季节带轻微沉降
        const verticalDrift = l.season === "summer" ? -26 * age + 14 * Math.sin(l.t * 1.9 + l.ph) : age * age * 68;
        const targetY = clamp(
          baseY + slant + 11 * Math.sin(l.x * 0.0042 - t * 1.22 + 2) + (lane < 0 ? -22 : 22) * avoid + verticalDrift,
          24,
          h - 30
        );
        l.y += (targetY - l.y) * Math.min(1, dt * 1.6);
      }

      const swayX = 8 * Math.sin(l.t * 2.1 + l.ph);
      l.drawX = l.x + swayX;
      l.drawY = l.y;

      if (l.season === "summer") {
        l.trail.push({ x: l.drawX, y: l.drawY });
        if (l.trail.length > 10) l.trail.shift();
      } else if (l.trail.length > 0) {
        l.trail = [];
      }
    }
  }

  render(ctx, w, h, state) {
    const t = state.time;
    const b = state.bounds;
    const p = state.palette;
    const isLight = p.polarity === "light";
    const activeSeason = this.resolveSeason(state);
    const baseRgb = getStrokeRgb(p);
    // 融入约 28% 当季色调，保持克制通透
    const strokeRgb = mixRgb(baseRgb, SEASON_TINTS[activeSeason] || baseRgb, isLight ? 0.30 : 0.22);
    const haloOpts = { rgb: p.haloRgb, alpha: isLight ? 0.28 : 0.34, width: 2.2 };

    for (const s of this.gusts) {
      if (!s.active) continue;
      const age = s.t / s.dur;
      const env = smoothstep(0, 0.16, age) * (1 - smoothstep(0.66, 1, age));

      if (b.isVertical) {
        // 竖排分镜：四缕落风丝带沿文字左右两侧轻盈垂落
        const headY = lerp(-200, h + 220, Math.pow(age, 0.88));
        const len = (210 + 180 * env) * s.amp;
        const baseX = s.side < 0 ? clamp(b.left - 34, 24, w - 36) : clamp(b.right + 24, 24, w - 24);

        for (const st of WIND_STRANDS) {
          const pts = [];
          const y1 = headY - st.back;
          const y0 = y1 - len * st.scale;
          const steps = 32;
          for (let i = 0; i <= steps; i++) {
            const u = i / steps;
            const y = lerp(y0, y1, u);
            const wave =
              11 * Math.sin(y * 0.008 - t * 1.2 + s.seed) +
              4.5 * Math.sin(y * 0.017 + t * 0.7) +
              2.2 * Math.sin(y * 0.029 - t * 1.6);
            const dist = y - b.cy;
            const avoid = Math.exp(-(dist * dist) / (2 * Math.max(140, b.halfH + 40) ** 2));
            pts.push({
              x: clamp(baseX + wave * s.amp + st.yOff + (s.side < 0 ? -14 : 14) * avoid, 16, w - 16),
              y,
            });
          }
          drawTaperedRibbon(
            ctx,
            pts,
            (u) => st.wMax * Math.pow(Math.sin(Math.PI * u), 0.85) * env,
            strokeRgb,
            st.op * env,
            haloOpts
          );
        }
        continue;
      }

      const head = lerp(-260, w + 320, Math.pow(age, 0.88));
      const len = (270 + 210 * env) * s.amp;
      const topTight = b.top < 78;
      const lane = topTight && s.laneOffset < 0 ? b.halfH + 38 : s.laneOffset;
      const baseY = clamp(b.cy + lane, 30, h - 42);

      for (const st of WIND_STRANDS) {
        const pts = [];
        const x1 = head - st.back;
        const x0 = x1 - len * st.scale;
        const steps = 38;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const x = lerp(x0, x1, u);
          pts.push({
            x,
            y: this.curveY(x, baseY + st.yOff, t, s.seed, s.amp, b, h) + st.yOff * 0.55,
          });
        }
        drawTaperedRibbon(
          ctx,
          pts,
          (u) => st.wMax * Math.pow(Math.sin(Math.PI * u), 0.85) * env,
          strokeRgb,
          st.op * env,
          haloOpts
        );
      }
    }

    // 随季乘风主意象（春樱瓣 / 夏流萤拖尾 / 秋红枫银杏 / 冬六棱冰晶）
    for (const l of this.leaves) {
      if (!l.active) continue;
      const age = l.t / l.dur;
      const fadeIn = smoothstep(0, 0.1, age);
      const fadeOut = 1 - smoothstep(0.72, 1, age);
      const alpha = fadeIn * fadeOut * 0.9;
      if (alpha <= 0.01) continue;

      if (l.season === "summer") {
        ctx.save();
        drawFireflyMotif(ctx, l, t, alpha);
        ctx.restore();
        continue;
      }

      const slowDown = lerp(1, 0.45, smoothstep(0.6, 1, age));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(l.drawX, l.drawY);

      if (l.season === "winter") {
        // 冰晶雪花匀速轻旋，不做扁平翻转压缩
        const spin = l.t * 0.55 * (l.variant === 0 ? 1 : -1) + l.ph;
        ctx.rotate(spin);
        ctx.scale(1.12, 1.12);
        drawSnowCrystal(ctx, p);
      } else {
        const rot = ((22 * Math.sin(l.t * 2.2 + l.ph) + 14 * (1 - slowDown)) * Math.PI) / 180;
        const flip = 0.34 + 0.66 * Math.abs(Math.cos(l.t * 1.85 + l.ph));
        ctx.rotate(rot);
        ctx.scale(flip * 1.18, 1.18);
        if (l.season === "spring") drawSakuraPetal(ctx);
        else if (l.variant === 0) drawMapleLeaf(ctx);
        else drawGinkgoLeaf(ctx);
      }

      ctx.restore();
    }
  }
}
