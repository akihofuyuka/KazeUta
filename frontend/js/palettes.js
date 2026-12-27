function hexToRgb(hex) {
  const clean = String(hex || "").trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [255, 255, 255];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex([r, g, b]) {
  const to = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}

function mixRgb(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function rgbTuple(rgb) {
  return `${rgb[0]}, ${rgb[1]}, ${rgb[2]}`;
}

function rgbaStr(rgb, alpha) {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

function definePreset(spec) {
  return {
    ...spec,
    textRgb: hexToRgb(spec.text),
    accentRgb: hexToRgb(spec.accent),
    secondaryRgb: hexToRgb(spec.secondary),
    sealRgb: hexToRgb(spec.seal),
  };
}

/** 通用日系电影配色预设表（新增配色只需增加一项） */
export const PALETTE_PRESETS = {
  frost: definePreset({
    key: "frost",
    label: "霜白 · 晴夜",
    polarity: "light",
    text: "#FFFFFF",
    accent: "#F9D6DB",
    secondary: "#A0D8E8",
    seal: "#E06B58",
    unsung: "rgba(255, 249, 252, 0.72)",
    trans: "#FFF5FA",
    meta: "#F4F8FF",
    haloRgb: [10, 20, 52],
    strokeRgb: [12, 24, 62],
    scrimRgb: [14, 26, 62],
    glowRgb: [255, 232, 242],
    glowAltRgb: [160, 216, 232],
    decorRgb: [255, 249, 251],
  }),

  ink: definePreset({
    key: "ink",
    label: "墨黑 · 素纸",
    polarity: "dark",
    text: "#1C2026",
    accent: "#4D6E76",
    secondary: "#6A7A84",
    seal: "#C34B39",
    unsung: "rgba(34, 42, 52, 0.42)",
    trans: "#2E3642",
    meta: "#3C4654",
    haloRgb: [255, 253, 249],
    strokeRgb: [255, 253, 249],
    scrimRgb: [250, 248, 243],
    glowRgb: [255, 252, 244],
    glowAltRgb: [196, 174, 134],
    decorRgb: [36, 44, 52],
  }),

  celadon: definePreset({
    key: "celadon",
    label: "青瓷 · 烟雨",
    polarity: "dark",
    text: "#1F393B",
    accent: "#4B7D78",
    secondary: "#7D9B94",
    seal: "#C25644",
    unsung: "rgba(31, 57, 59, 0.42)",
    trans: "#2E4E4F",
    meta: "#3A5C5C",
    haloRgb: [248, 252, 250],
    strokeRgb: [248, 252, 250],
    scrimRgb: [242, 249, 246],
    glowRgb: [245, 252, 249],
    glowAltRgb: [168, 206, 198],
    decorRgb: [40, 68, 68],
  }),

  slate: definePreset({
    key: "slate",
    label: "靛蓝 · 远山",
    polarity: "dark",
    text: "#1C2C46",
    accent: "#4E709C",
    secondary: "#7C94B4",
    seal: "#C8553D",
    unsung: "rgba(28, 44, 70, 0.42)",
    trans: "#2D405E",
    meta: "#3A4E6E",
    haloRgb: [249, 251, 255],
    strokeRgb: [249, 251, 255],
    scrimRgb: [242, 246, 252],
    glowRgb: [246, 250, 255],
    glowAltRgb: [176, 202, 232],
    decorRgb: [36, 54, 84],
  }),

  sakura: definePreset({
    key: "sakura",
    label: "樱绯 · 暮雪",
    polarity: "light",
    text: "#FFF1F5",
    accent: "#FBC4D2",
    secondary: "#F5DFC6",
    seal: "#E8748C",
    unsung: "rgba(255, 238, 244, 0.70)",
    trans: "#FFEBF0",
    meta: "#FFF2F6",
    haloRgb: [44, 18, 36],
    strokeRgb: [50, 22, 40],
    scrimRgb: [42, 18, 34],
    glowRgb: [255, 204, 220],
    glowAltRgb: [250, 224, 196],
    decorRgb: [255, 238, 244],
  }),

  amber: definePreset({
    key: "amber",
    label: "琥珀 · 暖光",
    polarity: "light",
    text: "#FFF6E6",
    accent: "#F5CF92",
    secondary: "#E8A690",
    seal: "#E06B50",
    unsung: "rgba(255, 242, 220, 0.70)",
    trans: "#FBEED8",
    meta: "#F6E6CC",
    haloRgb: [36, 22, 14],
    strokeRgb: [42, 26, 16],
    scrimRgb: [34, 20, 12],
    glowRgb: [252, 212, 152],
    glowAltRgb: [238, 164, 134],
    decorRgb: [255, 244, 224],
  }),
};

export const PALETTE_KEYS = Object.keys(PALETTE_PRESETS);

export function normalizeHex(hex, fallback = "#FFFFFF") {
  const s = String(hex || "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toUpperCase() : fallback;
}

/** 从任意主题色自动推导明暗极性、空气护光与协调辅色 */
export function buildCustomPalette(hex) {
  const safeHex = normalizeHex(hex, "#FFFFFF");
  const rgb = hexToRgb(safeHex);
  const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  const polarity = lum >= 0.52 ? "light" : "dark";

  if (polarity === "light") {
    const deep = mixRgb(rgb, [14, 20, 38], 0.88);
    const accentRgb = mixRgb(rgb, [248, 210, 216], 0.36);
    const secondaryRgb = mixRgb(rgb, [186, 224, 236], 0.42);
    const sealRgb = [226, 108, 90];
    return {
      key: "custom",
      label: `自定义 (${safeHex})`,
      polarity,
      text: safeHex,
      accent: rgbToHex(accentRgb),
      secondary: rgbToHex(secondaryRgb),
      seal: rgbToHex(sealRgb),
      unsung: rgbaStr(rgb, 0.7),
      trans: rgbToHex(mixRgb(rgb, [255, 255, 255], 0.2)),
      meta: rgbToHex(mixRgb(rgb, [255, 255, 255], 0.14)),
      textRgb: rgb,
      accentRgb,
      secondaryRgb,
      sealRgb,
      haloRgb: deep,
      strokeRgb: mixRgb(deep, [8, 12, 24], 0.25),
      scrimRgb: deep,
      glowRgb: accentRgb,
      glowAltRgb: secondaryRgb,
      decorRgb: mixRgb(rgb, [255, 255, 255], 0.25),
    };
  }

  const ivory = [254, 252, 248];
  const accentRgb = mixRgb(rgb, [110, 146, 154], 0.42);
  const secondaryRgb = mixRgb(rgb, [146, 160, 172], 0.48);
  const sealRgb = [196, 78, 60];
  return {
    key: "custom",
    label: `自定义 (${safeHex})`,
    polarity,
    text: safeHex,
    accent: rgbToHex(accentRgb),
    secondary: rgbToHex(secondaryRgb),
    seal: rgbToHex(sealRgb),
    unsung: rgbaStr(rgb, 0.44),
    trans: rgbToHex(mixRgb(rgb, ivory, 0.16)),
    meta: rgbToHex(mixRgb(rgb, ivory, 0.26)),
    textRgb: rgb,
    accentRgb,
    secondaryRgb,
    sealRgb,
    haloRgb: ivory,
    strokeRgb: ivory,
    scrimRgb: mixRgb(ivory, rgb, 0.04),
    glowRgb: ivory,
    glowAltRgb: mixRgb(accentRgb, ivory, 0.45),
    decorRgb: mixRgb(rgb, [32, 38, 46], 0.2),
  };
}

export function resolvePalette(key, customHex = "#FFFFFF") {
  if (key === "custom") return buildCustomPalette(customHex);
  return PALETTE_PRESETS[key] || PALETTE_PRESETS.frost;
}

export function applyPaletteToDocument(palette) {
  const root = document.documentElement.style;
  root.setProperty("--text-main", palette.text);
  root.setProperty("--text-accent", palette.accent);
  root.setProperty("--text-secondary", palette.secondary);
  root.setProperty("--text-unsung", palette.unsung);
  root.setProperty("--text-trans", palette.trans);
  root.setProperty("--text-meta", palette.meta);
  root.setProperty("--seal-color", palette.seal);
  root.setProperty("--halo-rgb", rgbTuple(palette.haloRgb));
  root.setProperty("--stroke-rgb", rgbTuple(palette.strokeRgb));
  root.setProperty("--scrim-rgb", rgbTuple(palette.scrimRgb));
  root.setProperty("--glow-rgb", rgbTuple(palette.glowRgb));
  root.setProperty("--glow-alt-rgb", rgbTuple(palette.glowAltRgb));
  root.setProperty("--decor-rgb", rgbTuple(palette.decorRgb));
  document.body.dataset.polarity = palette.polarity;
}
