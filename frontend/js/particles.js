export const SEASON_LABELS = {
  winter: "冬",
  spring: "春",
  summer: "夏",
  autumn: "秋",
};

const AUTUMN_COLORS = [
  "rgba(232, 96, 68, ALPHA)",
  "rgba(244, 152, 66, ALPHA)",
  "rgba(218, 68, 74, ALPHA)",
  "rgba(248, 198, 92, ALPHA)",
];

export function detectCurrentSeason(date = new Date()) {
  const m = date.getMonth() + 1;
  if (m >= 3 && m <= 5) return "spring";
  if (m >= 6 && m <= 8) return "summer";
  if (m >= 9 && m <= 11) return "autumn";
  return "winter";
}

function drawFourPointStar(ctx, size) {
  ctx.beginPath();
  ctx.moveTo(0, -size * 1.8);
  ctx.quadraticCurveTo(0, 0, size * 1.8, 0);
  ctx.quadraticCurveTo(0, 0, 0, size * 1.8);
  ctx.quadraticCurveTo(0, 0, -size * 1.8, 0);
  ctx.quadraticCurveTo(0, 0, 0, -size * 1.8);
  ctx.closePath();
  ctx.fill();
}

function drawRadialGlow(ctx, radius, innerColor, outerColor, midColor) {
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  g.addColorStop(0, innerColor);
  if (midColor) g.addColorStop(0.45, midColor);
  g.addColorStop(1, outerColor);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawSnowflake(ctx, size, alpha) {
  ctx.strokeStyle = `rgba(242, 250, 255, ${alpha.toFixed(3)})`;
  ctx.lineWidth = Math.max(0.85, size * 0.12);
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    ctx.moveTo(0, 0);
    ctx.lineTo(cos * size, sin * size);
    const bx = cos * size * 0.62;
    const by = sin * size * 0.62;
    const bLen = size * 0.34;
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a + 0.72) * bLen, by + Math.sin(a + 0.72) * bLen);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a - 0.72) * bLen, by + Math.sin(a - 0.72) * bLen);
  }
  ctx.stroke();
}

function drawSakuraPetal(ctx, size, alpha) {
  ctx.fillStyle = `rgba(255, 214, 226, ${alpha.toFixed(3)})`;
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.5);
  ctx.bezierCurveTo(size * 1.1, -size * 1.25, size * 1.45, size * 0.6, 0, size * 1.15);
  ctx.bezierCurveTo(-size * 1.45, size * 0.6, -size * 1.1, -size * 1.25, 0, -size * 0.5);
  ctx.closePath();
  ctx.fill();
}

function drawMapleLeaf(ctx, size, colorTpl, alpha) {
  ctx.fillStyle = colorTpl.replace("ALPHA", alpha.toFixed(3));
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? size * (i === 0 ? 1.28 : 1.0) : size * 0.44;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function baseParticle(w, h) {
  return {
    x: Math.random() * w,
    y: Math.random() * h,
    phase: Math.random() * Math.PI * 2,
    phaseSpeed: 0.015 + Math.random() * 0.02,
    angle: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 0.02,
  };
}

function wrapDownward(p, w, h) {
  if (p.y > h + 28) { p.y = -28; p.x = Math.random() * w; }
  if (p.x > w + 28) p.x = -28;
  if (p.x < -28) p.x = w + 28;
}

/** 季节粒子策略表：新增主题只需在这里加一项 */
export const SEASON_STRATEGIES = {
  winter: {
    ripple: "rgba(220, 244, 255, ALPHA)",
    sway: 0.16,
    wrap: wrapDownward,
    create(w, h, idx) {
      const kind = idx % 3 === 0 ? "flake" : idx % 5 === 1 ? "glint" : "snowdot";
      return {
        ...baseParticle(w, h),
        kind,
        size: kind === "flake" ? 5.2 + Math.random() * 4.5 : kind === "glint" ? 2.2 + Math.random() * 1.8 : 1.6 + Math.random() * 2.4,
        vx: -0.24 + Math.random() * 0.48,
        vy: kind === "flake" ? 0.4 + Math.random() * 0.55 : 0.28 + Math.random() * 0.6,
        alpha: kind === "flake" ? 0.56 + Math.random() * 0.34 : 0.38 + Math.random() * 0.44,
        spin: kind === "flake" ? (Math.random() - 0.5) * 0.016 : 0,
      };
    },
    draw(ctx, p, a) {
      if (p.kind === "flake") drawSnowflake(ctx, p.size, a);
      else if (p.kind === "glint") { ctx.fillStyle = `rgba(220, 244, 255, ${a.toFixed(3)})`; drawFourPointStar(ctx, p.size); }
      else drawRadialGlow(ctx, p.size * 1.4, `rgba(255, 255, 255, ${a.toFixed(3)})`, "rgba(210, 236, 255, 0)");
    },
  },

  spring: {
    ripple: "rgba(255, 232, 242, ALPHA)",
    sway: 0.32,
    wrap: wrapDownward,
    create(w, h, idx) {
      const kind = idx % 3 === 0 ? "petal" : "star";
      return {
        ...baseParticle(w, h),
        kind,
        size: kind === "petal" ? 4.4 + Math.random() * 3.4 : 2 + Math.random() * 2.2,
        vx: 0.16 + Math.random() * 0.42,
        vy: 0.32 + Math.random() * 0.45,
        alpha: kind === "petal" ? 0.55 + Math.random() * 0.35 : 0.3 + Math.random() * 0.45,
        spin: (Math.random() - 0.5) * 0.026,
      };
    },
    draw(ctx, p, a) {
      if (p.kind === "petal") drawSakuraPetal(ctx, p.size, a);
      else { ctx.fillStyle = `rgba(255, 248, 252, ${a.toFixed(3)})`; drawFourPointStar(ctx, p.size); }
    },
  },

  summer: {
    ripple: "rgba(216, 252, 238, ALPHA)",
    sway: 0.16,
    wrap(p, w, h) {
      if (p.y < -36) { p.y = h + 36; p.x = Math.random() * w; }
      if (p.x > w + 28) p.x = -28;
      if (p.x < -28) p.x = w + 28;
    },
    create(w, h, idx) {
      const kind = idx % 2 === 0 ? "firefly" : "bokeh";
      return {
        ...baseParticle(w, h),
        kind,
        size: kind === "bokeh" ? 10 + Math.random() * 18 : 2.6 + Math.random() * 2.4,
        vx: (Math.random() - 0.5) * 0.28,
        vy: -(0.18 + Math.random() * 0.34),
        alpha: kind === "bokeh" ? 0.11 + Math.random() * 0.14 : 0.52 + Math.random() * 0.42,
        hue: idx % 4 === 0 ? "aqua" : "gold",
      };
    },
    draw(ctx, p, a) {
      if (p.kind === "firefly") {
        const core = p.hue === "aqua" ? "180, 252, 240" : "255, 238, 170";
        drawRadialGlow(
          ctx,
          p.size * 3.4,
          `rgba(${core}, ${Math.min(1, a * 1.15).toFixed(3)})`,
          `rgba(${core}, 0)`,
          `rgba(${core}, ${(a * 0.4).toFixed(3)})`
        );
      } else {
        drawRadialGlow(
          ctx,
          p.size,
          `rgba(255, 252, 246, ${a.toFixed(3)})`,
          "rgba(160, 224, 238, 0)",
          `rgba(160, 224, 238, ${(a * 0.42).toFixed(3)})`
        );
      }
    },
  },

  autumn: {
    ripple: "rgba(255, 224, 184, ALPHA)",
    sway: 0.32,
    wrap: wrapDownward,
    create(w, h, idx) {
      const kind = idx % 3 === 0 ? "maple" : "mote";
      return {
        ...baseParticle(w, h),
        kind,
        size: kind === "maple" ? 5.6 + Math.random() * 4.4 : 2 + Math.random() * 2.2,
        vx: 0.2 + Math.random() * 0.5,
        vy: 0.38 + Math.random() * 0.55,
        alpha: kind === "maple" ? 0.56 + Math.random() * 0.34 : 0.3 + Math.random() * 0.4,
        color: AUTUMN_COLORS[idx % AUTUMN_COLORS.length],
        spin: (Math.random() - 0.5) * 0.032,
      };
    },
    draw(ctx, p, a) {
      if (p.kind === "maple") drawMapleLeaf(ctx, p.size, p.color, a);
      else { ctx.fillStyle = `rgba(255, 226, 172, ${a.toFixed(3)})`; drawFourPointStar(ctx, p.size); }
    },
  },
};

export class SeasonalParticles {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.width = 0;
    this.height = 0;
    this.mode = "auto";
    this.activeSeason = detectCurrentSeason();
    this.particles = [];
    this.ripples = [];
  }

  getActiveSeason() {
    return this.activeSeason;
  }

  setMode(mode) {
    this.mode = mode || "auto";
    const resolved = this.mode === "auto" ? detectCurrentSeason() : this.mode;
    const changed = resolved !== this.activeSeason;
    this.activeSeason = resolved;
    if (this.width > 0 && (changed || this.particles.length === 0)) {
      this.initParticles();
    }
    if (this.activeSeason === "off") {
      this.ctx.clearRect(0, 0, this.width, this.height);
    }
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.particles.length === 0 && this.activeSeason !== "off") {
      this.initParticles();
    }
  }

  spawnRipple(nx, ny) {
    if (this.activeSeason === "off") return;
    this.ripples.push({ x: nx * this.width, y: ny * this.height, radius: 14, maxRadius: 170, alpha: 0.44 });
  }

  initParticles() {
    const strategy = SEASON_STRATEGIES[this.activeSeason];
    if (!strategy) {
      this.particles = [];
      return;
    }
    const count = Math.min(44, Math.max(22, Math.floor(this.width / 36)));
    this.particles = Array.from({ length: count }, (_, i) => strategy.create(this.width, this.height, i));
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    const strategy = SEASON_STRATEGIES[this.activeSeason];
    if (!strategy) return;

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.radius += (r.maxRadius - r.radius) * 0.048 + 0.9;
      r.alpha *= 0.95;
      ctx.save();
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.strokeStyle = strategy.ripple.replace("ALPHA", r.alpha.toFixed(3));
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
      if (r.alpha < 0.01) this.ripples.splice(i, 1);
    }

    for (const p of this.particles) {
      p.x += p.vx + Math.sin(p.phase) * strategy.sway;
      p.y += p.vy;
      p.phase += p.phaseSpeed;
      p.angle += p.spin;
      strategy.wrap(p, this.width, this.height);

      const alpha = p.alpha * (0.62 + 0.38 * Math.sin(p.phase));
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      strategy.draw(ctx, p, alpha);
      ctx.restore();
    }
  }
}
