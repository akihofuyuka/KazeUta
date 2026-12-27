const EXIT_MS = 180;
const LINE_LEAD_MS = 120;
const CJK_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/;
const LATIN_RE = /[A-Za-z]/;

const clampInt = (val, min, max) => Math.max(min, Math.min(max, Math.round(val)));

const isPureLatin = (text = "") => LATIN_RE.test(text) && !CJK_RE.test(text);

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

/** 数据驱动的四方位分镜配置表 */
const SCENE_SLOTS = {
  "scene-a": {
    elId: "sceneA",
    transId: "sceneATrans",
    metaId: "sceneAMeta",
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
};

const SCENE_ORDER = Object.keys(SCENE_SLOTS);

export class LyricStage {
  constructor(particles) {
    this.particles = particles;
    this.sceneMode = "auto";
    this.currentSceneKey = "scene-a";
    this.activeWordEls = [];
    this.switchTimer = null;
    this.isTransitioning = false;
    this.showingIntroCard = false;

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

  resolveSceneKey(index, text = "") {
    if (this.sceneMode !== "auto") return this.sceneMode;
    const candidate = SCENE_ORDER[Math.abs(index) % SCENE_ORDER.length];
    if (candidate === "scene-b" && isPureLatin(text)) {
      return this.currentSceneKey === "scene-d" ? "scene-c" : "scene-d";
    }
    return candidate;
  }

  clearImmediately() {
    clearTimeout(this.switchTimer);
    this.isTransitioning = false;
    this.showingIntroCard = false;
    this.activeWordEls = [];
    Object.values(this.slotRefs).forEach(({ el }) => {
      el.classList.remove("active", "is-entering", "is-exiting", "has-yrc", "has-char-anim");
    });
  }

  renderSceneLine(sceneKey, item, index, metaTag) {
    const hasYrc = Array.isArray(item.words) && item.words.length > 0;
    const registry = [];
    const transText = item.translation ? item.translation.trim() : "";

    Object.values(this.slotRefs).forEach(({ el }) => {
      el.classList.remove("active", "is-entering", "is-exiting", "has-yrc", "has-char-anim");
    });

    const ref = this.slotRefs[sceneKey];
    const lineDurMs = item.endMs > item.startMs ? item.endMs - item.startMs : 4000;
    const mainCount = hasYrc ? Math.min(item.words.length, 15) : Array.from(item.text).length;
    const transCount = Array.from(transText).length;

    ref.el.style.setProperty("--char-dur", `${clampInt(lineDurMs * 0.28, 300, 560)}ms`);
    ref.el.style.setProperty("--char-step", `${clampInt((lineDurMs * 0.24) / Math.max(mainCount, 1), 10, 32)}ms`);
    ref.el.style.setProperty("--trans-delay", `${clampInt(lineDurMs * 0.05, 40, 110)}ms`);
    ref.el.style.setProperty("--trans-dur", `${clampInt(lineDurMs * 0.24, 280, 480)}ms`);
    ref.el.style.setProperty("--trans-step", `${clampInt((lineDurMs * 0.2) / Math.max(transCount, 1), 8, 22)}ms`);
    ref.el.classList.add(hasYrc ? "has-yrc" : "has-char-anim");

    ref.renderText(item, hasYrc, registry);
    if (transText) populateChars(ref.trans, transText, "trans-char", "--ti");
    else ref.trans.innerHTML = "";
    ref.meta.textContent = metaTag || "KazeUta";

    this.activeWordEls = registry;
    ref.el.classList.add("active");
    void ref.el.offsetWidth;
    ref.el.classList.add("is-entering");

    if (this.particles) this.particles.spawnRipple(ref.anchor.x, ref.anchor.y);
  }

  transitionToLine(item, index, metaTag) {
    const nextScene = this.resolveSceneKey(index, item.text);
    const currentEl = this.slotRefs[this.currentSceneKey].el;
    const hasActive = currentEl.classList.contains("active");

    if (!hasActive || this.isTransitioning) {
      clearTimeout(this.switchTimer);
      this.isTransitioning = false;
      this.showingIntroCard = false;
      this.currentSceneKey = nextScene;
      this.renderSceneLine(this.currentSceneKey, item, index, metaTag);
      return;
    }

    this.isTransitioning = true;
    this.showingIntroCard = false;
    currentEl.classList.remove("is-entering");
    currentEl.classList.add("is-exiting");
    this.activeWordEls = [];

    const lineDurMs = item.endMs > item.startMs ? item.endMs - item.startMs : 4000;
    const exitDelay = lineDurMs < 1600 ? 70 : lineDurMs < 2600 ? 120 : EXIT_MS;
    this.switchTimer = setTimeout(() => {
      this.isTransitioning = false;
      this.currentSceneKey = nextScene;
      this.renderSceneLine(this.currentSceneKey, item, index, metaTag);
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
      if (lines[mid].startMs <= currentMs + LINE_LEAD_MS) {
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
