const EXIT_MS = 180;
const EXIT_ANIM_MS = 380;
const MAX_LINE_LEAD_MS = 120;
const MIN_DWELL_FLOOR_MS = 1200;
const MIN_DWELL_CEIL_MS = 3000;
const ULTRA_FAST_LINE_MS = 1350;
const MAX_COEXIST_SLOTS = 3;

const SCENE_CONFLICTS = {
  "scene-a": ["scene-a", "scene-c", "scene-d"],
  "scene-b": ["scene-b", "scene-c"],
  "scene-c": ["scene-c", "scene-a", "scene-b"],
  "scene-d": ["scene-d", "scene-a", "scene-center"],
  "scene-center": ["scene-center", "scene-d"],
};

const SLOT_CLASSES = [
  "active",
  "is-entering",
  "is-exiting",
  "is-lingering",
  "has-yrc",
  "has-char-anim",
  "is-fast",
];
const CJK_CHAR_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/g;
const LATIN_CHAR_RE = /[A-Za-z]/g;
const LATIN_WORD_RE = /[A-Za-z0-9']+/g;
const ENGLISH_WORD_RE = /[A-Za-z]+(?:'[A-Za-z]+)*/g;

const clampInt = (val, min, max) => Math.max(min, Math.min(max, Math.round(val)));

function shouldSkipVertical(text = "") {
  const latinChars = (text.match(LATIN_CHAR_RE) || []).length;
  if (latinChars === 0) return false;
  const cjkChars = (text.match(CJK_CHAR_RE) || []).length;
  if (cjkChars === 0) return true;
  const latinWords = (text.match(ENGLISH_WORD_RE) || []).length;
  return latinWords >= 3 || (latinChars >= 8 && latinChars / (latinChars + cjkChars) >= 0.4);
}

function computeMinDwellMs(text = "", translation = "") {
  const cjkCount = (text.match(CJK_CHAR_RE) || []).length;
  const latinWords = (text.match(LATIN_WORD_RE) || []).length;
  const transLen = Array.from(translation.trim()).length;
  const transBonus = transLen > 0 ? Math.min(350, transLen * 20) : 0;
  return clampInt(
    950 + cjkCount * 95 + latinWords * 140 + transBonus,
    MIN_DWELL_FLOOR_MS,
    MIN_DWELL_CEIL_MS
  );
}

function applyTimingVars(el, lineDurMs, isFast, mainCount, transCount) {
  if (isFast) {
    el.style.setProperty("--char-dur", `${clampInt(lineDurMs * 0.18, 110, 190)}ms`);
    el.style.setProperty("--char-step", `${lineDurMs < 850 ? 0 : clampInt((lineDurMs * 0.1) / Math.max(mainCount, 1), 0, 6)}ms`);
    el.style.setProperty("--trans-delay", `${clampInt(lineDurMs * 0.03, 0, 30)}ms`);
    el.style.setProperty("--trans-dur", `${clampInt(lineDurMs * 0.16, 100, 170)}ms`);
    el.style.setProperty("--trans-step", "0ms");
    return;
  }
  el.style.setProperty("--char-dur", `${clampInt(lineDurMs * 0.28, 240, 560)}ms`);
  el.style.setProperty("--char-step", `${clampInt((lineDurMs * 0.24) / Math.max(mainCount, 1), 10, 32)}ms`);
  el.style.setProperty("--trans-delay", `${clampInt(lineDurMs * 0.05, 40, 110)}ms`);
  el.style.setProperty("--trans-dur", `${clampInt(lineDurMs * 0.24, 240, 480)}ms`);
  el.style.setProperty("--trans-step", `${clampInt((lineDurMs * 0.2) / Math.max(transCount, 1), 8, 22)}ms`);
}

function populateChars(container, text, className = "char", varName = "--i", startIndex = 0) {
  container.innerHTML = "";
  const chars = Array.from(text);
  chars.forEach((ch, idx) => {
    const span = document.createElement("span");
    span.className = className;
    span.style.setProperty(varName, startIndex + idx);
    span.textContent = ch === " " ? "\u00A0" : ch;
    container.appendChild(span);
  });
  return chars.length;
}

function populateYrcWords(container, words, registry) {
  container.innerHTML = "";
  words.forEach((w, idx) => {
    const span = document.createElement("span");
    span.className = "yrc-word";
    span.style.setProperty("--wi", Math.min(idx, 14));
    span.textContent = w.text;
    container.appendChild(span);
    registry.push({
      el: span,
      startMs: w.startMs,
      durationMs: Math.max(w.durationMs || 1, 1),
    });
  });
}

function splitPoeticLines(text) {
  const clean = text.trim();
  for (const sep of ["，", "、", ",", "　", " "]) {
    const pos = clean.indexOf(sep);
    if (pos > 1 && pos < clean.length - 2) {
      return [clean.slice(0, pos).trim(), clean.slice(pos + 1).trim()];
    }
  }
  const mid = Math.ceil(clean.length / 2);
  return [clean.slice(0, mid), clean.slice(mid)];
}

function splitYrcWordsForStagger(words) {
  const midLen = Math.ceil(words.reduce((acc, w) => acc + w.text.length, 0) / 2);
  let acc = 0;
  let splitIdx = -1;
  for (let i = 0; i < words.length; i++) {
    acc += words[i].text.length;
    if (i > 0 && i < words.length - 1 && ["，", "、", ",", "　"].some((s) => words[i].text.includes(s))) {
      splitIdx = i + 1;
      break;
    }
    if (splitIdx === -1 && acc >= midLen && i < words.length - 1) splitIdx = i + 1;
  }
  return splitIdx > 0 && splitIdx < words.length
    ? [words.slice(0, splitIdx), words.slice(splitIdx)]
    : [words, []];
}

/** 数据驱动的五分镜配置表 */
const SCENE_SLOTS = {
  "scene-a": {
    elId: "sceneA",
    transId: "sceneATrans",
    metaId: "sceneAMeta",
    align: "left",
    anchor: { x: 0.24, y: 0.24 },
    renderText(item, hasYrc, registry) {
      const box = document.getElementById("sceneAText");
      if (hasYrc) populateYrcWords(box, item.words, registry);
      else populateChars(box, item.text);
    },
  },
  "scene-b": {
    elId: "sceneB",
    transId: "sceneBTrans",
    metaId: "sceneBMeta",
    align: "right",
    anchor: { x: 0.85, y: 0.26 },
    renderText(item, hasYrc, registry) {
      const box = document.getElementById("sceneBText");
      if (hasYrc) {
        populateYrcWords(
          box,
          item.words.map((w) => ({ ...w, text: w.text.replace(/[，,]/g, " ") })),
          registry
        );
      } else {
        populateChars(box, item.text.replace(/[，,]/g, " "));
      }
    },
  },
  "scene-c": {
    elId: "sceneC",
    transId: "sceneCTrans",
    metaId: "sceneCMeta",
    align: "center",
    anchor: { x: 0.50, y: 0.18 },
    renderText(item, hasYrc, registry) {
      const box = document.getElementById("sceneCText");
      if (hasYrc) populateYrcWords(box, item.words, registry);
      else populateChars(box, item.text);
      document.getElementById("sceneCGhost").textContent = item.text;
    },
  },
  "scene-d": {
    elId: "sceneD",
    transId: "sceneDTrans",
    metaId: "sceneDMeta",
    textSelector: ".stagger-line",
    align: "left",
    anchor: { x: 0.22, y: 0.34 },
    renderText(item, hasYrc, registry) {
      const box1 = document.getElementById("sceneDLine1");
      const box2 = document.getElementById("sceneDLine2");
      if (hasYrc) {
        const [w1, w2] = splitYrcWordsForStagger(item.words);
        populateYrcWords(box1, w1, registry);
        populateYrcWords(box2, w2, registry);
      } else {
        const [l1, l2] = splitPoeticLines(item.text);
        const c1 = populateChars(box1, l1, "char", "--i", 0);
        populateChars(box2, l2, "char", "--i", c1 + 2);
      }
    },
  },
  "scene-center": {
    elId: "sceneCenter",
    transId: "sceneCenterTrans",
    metaId: "sceneCenterMeta",
    textSelector: ".center-lyric",
    align: "center",
    anchor: { x: 0.50, y: 0.48 },
    renderText(item, hasYrc, registry) {
      const box = document.getElementById("sceneCenterText");
      if (hasYrc) populateYrcWords(box, item.words, registry);
      else populateChars(box, item.text);
    },
  },
};

const AUTO_SCENE_ORDER = ["scene-a", "scene-b", "scene-c", "scene-d", "scene-center"];
const getScenePool = (text = "") => (shouldSkipVertical(text) ? AUTO_SCENE_ORDER.filter((key) => key !== "scene-b") : AUTO_SCENE_ORDER);
const SCENE_ORDER = Object.keys(SCENE_SLOTS);
const ANIM_ORDER = ["hop", "float", "slide", "bloom"];
const pickRandom = (list) => list[Math.floor(Math.random() * list.length)];

export class LyricStage {
  constructor(particles) {
    this.particles = particles;
    this.sceneMode = "auto";
    this.animMode = "auto";
    this.fastStagger = true;
    this.fastSnap = true;
    this.showTranslation = true;
    this.currentSceneKey = "scene-a";
    this.activeWordEls = [];
    this.switchTimer = null;
    this.boundsRafId = null;
    this.isTransitioning = false;
    this.showingIntroCard = false;
    this.liveSlots = new Map();
    this.ghostTimers = new Map();
    this.onLineRendered = null;
    this.onBoundsUpdated = null;

    this.slotRefs = Object.fromEntries(
      SCENE_ORDER.map((key) => {
        const slot = SCENE_SLOTS[key];
        return [
          key,
          {
            ...slot,
            el: document.getElementById(slot.elId),
            trans: document.getElementById(slot.transId),
            meta: document.getElementById(slot.metaId),
          },
        ];
      })
    );
  }

  setFastOptions({ stagger, snap }) {
    if (typeof stagger === "boolean") this.fastStagger = stagger;
    if (typeof snap === "boolean") this.fastSnap = snap;
    if (!this.fastStagger) {
      for (const key of SCENE_ORDER) {
        this.clearGhost(key);
        if (key !== this.currentSceneKey) this.retireSlot(key, false);
      }
    }
  }

  setShowTranslation(enabled) {
    this.showTranslation = Boolean(enabled);
    document.body.classList.toggle("hide-translation", !this.showTranslation);
    if (this.onBoundsUpdated) {
      this.onBoundsUpdated(this.measureActiveBounds());
    }
  }

  resolveAnimKey() {
    if (this.animMode !== "auto") return this.animMode;
    return pickRandom(ANIM_ORDER);
  }

  resolveSceneKey(_index, text = "") {
    if (this.sceneMode !== "auto") return this.sceneMode;
    return pickRandom(getScenePool(text));
  }

  clearSlotTimers(sceneKey) {
    const slot = this.liveSlots.get(sceneKey);
    if (!slot) return;
    clearTimeout(slot.lingerTimer);
    clearTimeout(slot.exitTimer);
    slot.lingerTimer = null;
    slot.exitTimer = null;
  }

  clearGhost(sceneKey) {
    const timers = this.ghostTimers.get(sceneKey);
    if (timers) {
      clearTimeout(timers.fadeTimer);
      clearTimeout(timers.removeTimer);
      this.ghostTimers.delete(sceneKey);
    }
    const el = this.slotRefs[sceneKey]?.el;
    if (el) el.querySelectorAll(".linger-ghost").forEach((n) => n.remove());
  }

  retireSlot(sceneKey, immediate = false) {
    const ref = this.slotRefs[sceneKey];
    if (!ref) return;
    this.clearSlotTimers(sceneKey);
    if (immediate) {
      this.clearGhost(sceneKey);
      ref.el.classList.remove(...SLOT_CLASSES);
      this.liveSlots.delete(sceneKey);
      return;
    }
    const slot = this.liveSlots.get(sceneKey);
    if (!slot || slot.exiting) return;
    slot.exiting = true;
    ref.el.classList.remove("is-entering");
    ref.el.classList.add("is-exiting");
    slot.exitTimer = setTimeout(() => {
      ref.el.classList.remove(...SLOT_CLASSES);
      this.liveSlots.delete(sceneKey);
    }, EXIT_ANIM_MS);
  }

  demoteSlotToLinger(sceneKey, remainingMs) {
    const ref = this.slotRefs[sceneKey];
    const slot = this.liveSlots.get(sceneKey);
    if (!ref || !slot || slot.exiting) return;
    ref.el.querySelectorAll(".yrc-word").forEach((wordEl) => {
      wordEl.classList.add("is-sung");
      wordEl.classList.remove("is-singing");
      wordEl.style.setProperty("--p", "100%");
    });
    ref.el.classList.add("is-lingering");
    clearTimeout(slot.lingerTimer);
    slot.lingerTimer = setTimeout(() => {
      this.retireSlot(sceneKey, false);
    }, Math.max(200, remainingMs));
  }

  spawnFixedGhost(sceneKey, text, remainingMs) {
    this.clearGhost(sceneKey);
    const clean = (text || "").trim();
    const ref = this.slotRefs[sceneKey];
    if (!clean || !ref) return;

    const ghost = document.createElement("div");
    ghost.className = "linger-ghost";
    ghost.setAttribute("aria-hidden", "true");
    ghost.textContent = clean;
    ref.el.appendChild(ghost);
    void ghost.offsetWidth;
    ghost.classList.add("is-visible");

    const holdMs = Math.min(Math.max(remainingMs, 450), 2200);
    const fadeTimer = setTimeout(() => {
      ghost.classList.add("is-fading");
      const removeTimer = setTimeout(() => {
        ghost.remove();
        this.ghostTimers.delete(sceneKey);
      }, 340);
      this.ghostTimers.set(sceneKey, { fadeTimer: null, removeTimer });
    }, holdMs);
    this.ghostTimers.set(sceneKey, { fadeTimer, removeTimer: null });
  }

  pickNonConflictingScene(text, excludeKeys) {
    const pool = getScenePool(text);
    const blocked = new Set();
    for (const key of excludeKeys) {
      for (const conflict of SCENE_CONFLICTS[key] || [key]) {
        blocked.add(conflict);
      }
    }
    const free = pool.filter((key) => !blocked.has(key));
    return free.length > 0 ? pickRandom(free) : null;
  }

  oldestActiveKey(keys) {
    let oldest = null;
    let oldestAt = Infinity;
    for (const key of keys) {
      const slot = this.liveSlots.get(key);
      if (slot && slot.shownAt < oldestAt) {
        oldestAt = slot.shownAt;
        oldest = key;
      }
    }
    return oldest;
  }

  measureActiveBounds() {
    const ref = this.slotRefs[this.currentSceneKey];
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    const isVertical = this.currentSceneKey === "scene-b";
    const align = ref?.align || "center";

    const fallbackBounds = (anchorX, anchorY) => {
      const cx = anchorX * w;
      const cy = anchorY * h;
      const halfW = isVertical ? 48 : Math.min(240, w * 0.24);
      const halfH = isVertical ? 148 : 56;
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
        isVertical,
        align,
        sceneKey: this.currentSceneKey,
      };
    };

    if (!ref?.el) return fallbackBounds(0.5, 0.48);

    const nodes = ref.textSelector
      ? Array.from(ref.el.querySelectorAll(ref.textSelector))
      : Array.from(ref.el.querySelectorAll(".lyric-line, .vertical-lyric, .wide-lyric, .center-lyric, .stagger-line"));
    if (this.showTranslation && ref.trans && ref.trans.textContent?.trim()) nodes.push(ref.trans);
    if (ref.meta && ref.meta.textContent?.trim()) nodes.push(ref.meta);

    let left = Infinity;
    let right = -Infinity;
    let top = Infinity;
    let bottom = -Infinity;

    for (const node of nodes) {
      const r = node.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      if (r.left < left) left = r.left;
      if (r.right > right) right = r.right;
      if (r.top < top) top = r.top;
      if (r.bottom > bottom) bottom = r.bottom;
    }

    const width = right - left;
    const height = bottom - top;
    if (!Number.isFinite(width) || width < 10 || height < 10) {
      return fallbackBounds(ref.anchor.x, ref.anchor.y);
    }

    return {
      cx: left + width * 0.5,
      cy: top + height * 0.5,
      left,
      right,
      top,
      bottom,
      width,
      height,
      halfW: width * 0.5,
      halfH: height * 0.5,
      isVertical,
      align,
      sceneKey: this.currentSceneKey,
    };
  }

  clearImmediately() {
    clearTimeout(this.switchTimer);
    if (this.boundsRafId !== null) {
      cancelAnimationFrame(this.boundsRafId);
      this.boundsRafId = null;
    }
    this.isTransitioning = false;
    this.showingIntroCard = false;
    this.activeWordEls = [];
    SCENE_ORDER.forEach((key) => {
      this.clearSlotTimers(key);
      this.clearGhost(key);
      this.slotRefs[key].el.classList.remove(...SLOT_CLASSES);
    });
    this.liveSlots.clear();
  }

  renderSceneLine(sceneKey, item, index, metaTag, opts = {}) {
    const hasYrc = Array.isArray(item.words) && item.words.length > 0;
    const registry = [];
    const transText = item.translation ? item.translation.trim() : "";
    const lineDurMs = opts.lineDurMs ?? (item.endMs > item.startMs ? item.endMs - item.startMs : 4000);
    const isFast = this.fastSnap && lineDurMs < ULTRA_FAST_LINE_MS;
    const preserveOthers = Boolean(opts.preserveOthers);
    const keepGhost = Boolean(opts.keepGhost);

    if (!preserveOthers) {
      for (const key of SCENE_ORDER) {
        if (key !== sceneKey) this.retireSlot(key, true);
      }
    }

    this.clearSlotTimers(sceneKey);
    if (!keepGhost) this.clearGhost(sceneKey);

    const ref = this.slotRefs[sceneKey];
    ref.el.classList.remove(...SLOT_CLASSES);

    const mainCount = hasYrc ? Math.min(item.words.length, 15) : Array.from(item.text).length;
    const transCount = Array.from(transText).length;

    applyTimingVars(ref.el, lineDurMs, isFast, mainCount, transCount);
    ref.el.dataset.anim = this.resolveAnimKey();
    ref.el.classList.add(hasYrc ? "has-yrc" : "has-char-anim");
    ref.el.classList.toggle("is-fast", isFast);

    ref.renderText(item, hasYrc, registry);
    if (transText) populateChars(ref.trans, transText, "trans-char", "--ti");
    else ref.trans.innerHTML = "";
    ref.meta.textContent = metaTag || "KazeUta";

    this.activeWordEls = registry;
    ref.el.classList.add("active");
    void ref.el.offsetWidth;
    ref.el.classList.add("is-entering");

    const now = performance.now();
    this.liveSlots.set(sceneKey, {
      shownAt: now,
      minUntil: now + computeMinDwellMs(item.text, this.showTranslation ? transText : ""),
      text: item.text || "",
      lingerTimer: null,
      exitTimer: null,
      exiting: false,
    });

    if (this.particles && !keepGhost) {
      this.particles.spawnRipple(ref.anchor.x, ref.anchor.y);
    }
    if (this.onLineRendered) {
      this.onLineRendered({
        bounds: this.measureActiveBounds(),
        lineIndex: index,
        lineDurationMs: lineDurMs,
        sceneKey,
      });
    }
    if (this.onBoundsUpdated) {
      if (this.boundsRafId !== null) cancelAnimationFrame(this.boundsRafId);
      this.boundsRafId = requestAnimationFrame(() => {
        this.boundsRafId = null;
        this.onBoundsUpdated(this.measureActiveBounds());
      });
    }
  }

  transitionWithGhost(sceneKey, prevText, remainingMs, item, index, metaTag, lineDurMs) {
    this.spawnFixedGhost(sceneKey, prevText, remainingMs);
    this.currentSceneKey = sceneKey;
    this.renderSceneLine(sceneKey, item, index, metaTag, {
      preserveOthers: false,
      keepGhost: true,
      lineDurMs,
    });
  }

  transitionToLine(item, index, metaTag) {
    const now = performance.now();
    const lineDurMs = item.endMs > item.startMs ? item.endMs - item.startMs : 4000;
    const prevKey = this.currentSceneKey;
    const prevSlot = this.liveSlots.get(prevKey);
    const remainingMs = prevSlot && !prevSlot.exiting && !this.showingIntroCard
      ? prevSlot.minUntil - now
      : 0;

    if (this.fastStagger && remainingMs > 180) {
      clearTimeout(this.switchTimer);
      this.isTransitioning = false;
      this.showingIntroCard = false;

      if (this.sceneMode === "auto") {
        let activeKeys = [...this.liveSlots.entries()]
          .filter(([, s]) => !s.exiting)
          .map(([k]) => k);

        if (activeKeys.length >= MAX_COEXIST_SLOTS) {
          const oldest = this.oldestActiveKey(activeKeys);
          if (oldest) {
            this.retireSlot(oldest, false);
            activeKeys = activeKeys.filter((k) => k !== oldest);
          }
        }

        let nextScene = this.pickNonConflictingScene(item.text, activeKeys);
        while (!nextScene && activeKeys.length > 0) {
          const oldest = this.oldestActiveKey(activeKeys);
          if (!oldest) break;
          this.retireSlot(oldest, false);
          activeKeys = activeKeys.filter((k) => k !== oldest);
          nextScene = this.pickNonConflictingScene(item.text, activeKeys);
        }

        if (nextScene && nextScene !== prevKey) {
          if (this.liveSlots.has(prevKey) && !this.liveSlots.get(prevKey).exiting) {
            this.demoteSlotToLinger(prevKey, remainingMs);
          }
          this.currentSceneKey = nextScene;
          this.renderSceneLine(nextScene, item, index, metaTag, { preserveOthers: true, lineDurMs });
          return;
        }

        const fallbackScene = this.resolveSceneKey(index, item.text);
        this.transitionWithGhost(fallbackScene, prevSlot.text, remainingMs, item, index, metaTag, lineDurMs);
        return;
      }

      this.transitionWithGhost(this.sceneMode, prevSlot.text, remainingMs, item, index, metaTag, lineDurMs);
      return;
    }

    for (const [k, s] of this.liveSlots) {
      if (k !== prevKey && !s.exiting) this.retireSlot(k, false);
    }

    const nextScene = this.resolveSceneKey(index, item.text);
    const currentEl = this.slotRefs[prevKey].el;
    const hasActive = currentEl.classList.contains("active");

    if (!hasActive || this.isTransitioning || (this.fastSnap && lineDurMs < ULTRA_FAST_LINE_MS)) {
      clearTimeout(this.switchTimer);
      this.isTransitioning = false;
      this.showingIntroCard = false;
      this.currentSceneKey = nextScene;
      this.renderSceneLine(nextScene, item, index, metaTag, { preserveOthers: false, lineDurMs });
      return;
    }

    this.clearSlotTimers(prevKey);
    this.isTransitioning = true;
    this.showingIntroCard = false;
    currentEl.classList.remove("is-entering");
    currentEl.classList.add("is-exiting");
    this.activeWordEls = [];

    const exitDelay = lineDurMs < 2600 ? 110 : EXIT_MS;
    this.switchTimer = setTimeout(() => {
      this.isTransitioning = false;
      this.currentSceneKey = nextScene;
      this.renderSceneLine(nextScene, item, index, metaTag, { preserveOthers: false, lineDurMs });
    }, exitDelay);
  }

  showIntroCard(playback) {
    if (this.showingIntroCard || !playback.title) return;
    clearTimeout(this.switchTimer);
    this.isTransitioning = false;
    this.showingIntroCard = true;
    this.currentSceneKey = "scene-c";
    this.renderSceneLine(
      "scene-c",
      { text: `♪ ${playback.title}`, words: [], translation: playback.artist || "" },
      0,
      playback.isNetease ? "NETEASE · SMTC" : "SMTC"
    );
  }

  findActiveLineIndex(lines, currentMs) {
    let lo = 0;
    let hi = lines.length - 1;
    let ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const lead = mid === 0 || (!this.fastSnap && !this.fastStagger)
        ? MAX_LINE_LEAD_MS
        : Math.min(MAX_LINE_LEAD_MS, Math.round(Math.max(0, lines[mid].startMs - lines[mid - 1].startMs) * 0.12));
      if (lines[mid].startMs <= currentMs + lead) {
        ans = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return ans;
  }

  updateYrcProgress(currentMs) {
    for (let i = 0; i < this.activeWordEls.length; i++) {
      const { el, startMs, durationMs } = this.activeWordEls[i];
      if (currentMs >= startMs + durationMs) {
        el.classList.add("is-sung");
        el.classList.remove("is-singing");
        el.style.setProperty("--p", "100%");
      } else if (currentMs >= startMs) {
        const p = Math.max(0, Math.min(1, (currentMs - startMs) / durationMs));
        el.classList.remove("is-sung");
        el.classList.add("is-singing");
        el.style.setProperty("--p", `${(p * 100).toFixed(1)}%`);
      } else {
        el.classList.remove("is-sung", "is-singing");
        el.style.setProperty("--p", "0%");
      }
    }
  }
}
