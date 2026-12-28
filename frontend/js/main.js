import { PlaybackClock } from "./clock.js";
import { SeasonalParticles } from "./particles.js";
import { AmbienceManager } from "./ambience/index.js";
import { LyricStage } from "./stage.js";
import { DebugDock } from "./dock.js";

const tauriApi = window.__TAURI__ || null;
const isBrowserPreview = !tauriApi;
const invoke = tauriApi?.core?.invoke || null;
const listen = tauriApi?.event?.listen || null;

function feLog(msg) {
  if (invoke) {
    invoke("frontend_log", { msg: String(msg) }).catch(() => {});
  }
}

window.addEventListener("error", (ev) => {
  feLog(`js error: ${ev.message} @ ${ev.filename}:${ev.lineno}`);
});
window.addEventListener("unhandledrejection", (ev) => {
  feLog(`promise rejection: ${ev.reason}`);
});

let previewLyrics = [
  { text: "揺れる二人の影、重なったままで", tag: "JAPANESE MV", translation: "摇曳的二人身影，就这样重叠着" },
  { text: "風に乗せて届く声、季節を越えて", tag: "KAZEUTA · MV", translation: "乘风而来的声音，跨越四季" },
  { text: "花びらが舞う空に、君の声を聴いた", tag: "SAKURA BREEZE", translation: "在花瓣飞舞的天空下，听见了你的声音" },
  { text: "走って", tag: "FAST CHORUS", translation: "奔跑着", durationMs: 800 },
  { text: "止まらない", tag: "FAST CHORUS", translation: "停不下来", durationMs: 850 },
  { text: "今すぐ会いたい", tag: "FAST CHORUS", translation: "现在就想见你", durationMs: 950 },
  { text: "君のもとへ", tag: "FAST CHORUS", translation: "奔向你的身旁", durationMs: 900 },
  { text: "水晶折射出微光，照亮整片蔚蓝", tag: "CRYSTAL PIANO", translation: "" },
  { text: "Shadows drift across the quiet afternoon", tag: "AFTERNOON LIGHT", translation: "光影静静掠过午后窗台" },
  { text: "遠くまで響く、約束のメロディ", tag: "FINALE", translation: "回响在远方的，约定旋律" },
];

const clock = new PlaybackClock();
const particles = new SeasonalParticles(document.getElementById("ambientCanvas"));
const ambience = new AmbienceManager(document.getElementById("ambienceCanvas"));
const stage = new LyricStage(particles);
const mvStage = document.getElementById("mvStage");

let clickThrough = true;
let lyricsVisible = true;
let isPreviewMode = false;
let previewIdx = 0;
let previewPlaying = true;
let previewTimer = null;
let previewLineStartedAt = performance.now();
let previewLineDurationMs = 5000;
const PREVIEW_LINE_DURATION_MS = 5000;

let lyricData = { trackKey: "", format: "none", lines: [] };
let activeLineIdx = -1;
let lastUiClockUpdate = 0;
let lastFramePerf = performance.now();
let currentLineTiming = { startMs: 0, durationMs: 5000 };

stage.onLineRendered = (info) => {
  ambience.onLineChange(info);
};
stage.onBoundsUpdated = (bounds) => {
  ambience.setBounds(bounds);
};

function updateStatus() {
  if (isPreviewMode) {
    dock.setStatus("预览演示模式");
    return;
  }
  const pb = clock.snapshot;
  if (!pb.hasSession || !pb.title) {
    dock.setStatus("等待播放会话…");
    return;
  }
  const fmt = lyricData.trackKey === pb.trackKey
    ? (lyricData.format === "yrc" ? "YRC 逐字" : lyricData.format === "lrc" ? "LRC" : "无歌词")
    : "加载歌词…";
  dock.setStatus(`${pb.isPlaying ? "♪" : "⏸"} ${pb.title} · ${fmt}`);
}

function updateBodyClasses() {
  document.body.classList.toggle("click-through", clickThrough);
  document.body.classList.toggle("lyrics-hidden", !lyricsVisible);
  document.body.classList.toggle("preview-mode", isPreviewMode);
  document.body.classList.toggle("playback-idle", !isPreviewMode && !clock.snapshot.isPlaying);
  updateStatus();
}

function onPlaybackEvent(snap) {
  const { trackChanged } = clock.applySnapshot(snap);
  if (trackChanged) {
    activeLineIdx = -1;
    stage.clearImmediately();
    ambience.onTrackChange(snap.trackKey);
  }
  updateBodyClasses();
}

function onLyricsEvent(payload) {
  if (!payload) return;
  lyricData = payload;
  if (!isPreviewMode && payload.trackKey === clock.snapshot.trackKey) {
    activeLineIdx = -1;
    stage.showingIntroCard = false;
    stage.activeWordEls = [];
  }
  updateStatus();
}

function makePreviewLine(item) {
  const dur = item.durationMs || PREVIEW_LINE_DURATION_MS;
  return { ...item, startMs: 0, endMs: dur };
}

function stepPreview(delta = 1, resetTimer = true) {
  previewIdx = (previewIdx + delta + previewLyrics.length) % previewLyrics.length;
  const item = previewLyrics[previewIdx];
  previewLineStartedAt = performance.now();
  previewLineDurationMs = item.durationMs || PREVIEW_LINE_DURATION_MS;
  stage.transitionToLine(makePreviewLine(item), previewIdx, item.tag);
  if (resetTimer) startPreviewLoop();
}

function startPreviewLoop() {
  clearTimeout(previewTimer);
  if (!isPreviewMode || !previewPlaying) return;
  previewTimer = setTimeout(() => stepPreview(1, true), previewLineDurationMs);
}

function setPreviewMode(enabled) {
  isPreviewMode = enabled;
  dock.updatePreviewButtons(enabled, previewPlaying);
  clearTimeout(previewTimer);
  stage.clearImmediately();
  activeLineIdx = -1;

  if (enabled) {
    const item = previewLyrics[previewIdx];
    previewLineStartedAt = performance.now();
    previewLineDurationMs = item.durationMs || PREVIEW_LINE_DURATION_MS;
    const line = makePreviewLine(item);
    stage.currentSceneKey = stage.resolveSceneKey(previewIdx, item.text);
    stage.renderSceneLine(stage.currentSceneKey, line, previewIdx, item.tag, { lineDurMs: previewLineDurationMs });
    startPreviewLoop();
  }
  updateBodyClasses();
}

const dock = new DebugDock({
  clock,
  stage,
  particles,
  ambience,
  invoke,
  log: feLog,
  isBrowserPreview,
  onModeChange: setPreviewMode,
  onSeek: (targetMs) => {
    const lines = lyricData.trackKey === clock.snapshot.trackKey ? lyricData.lines : [];
    const clamped = clock.seekToMs(targetMs, lines);
    activeLineIdx = -1;
    stage.showingIntroCard = false;
    stage.activeWordEls = [];
    dock.updateClockUI(clamped, clock.getDurationMs(lines));
  },
  onCustomLyrics: (parsed) => {
    previewLyrics = parsed;
    previewIdx = 0;
    setPreviewMode(true);
  },
});

mvStage.addEventListener("click", () => {
  if (!isPreviewMode || clickThrough || dock.isDrawerOpen()) return;
  stepPreview(1);
});

function mainLoop(nowPerf) {
  const dt = Math.min(0.05, Math.max(0, (nowPerf - lastFramePerf) / 1000));
  lastFramePerf = nowPerf;
  const pb = clock.snapshot;
  let lineProgress = 0;

  if (!isPreviewMode && pb.hasSession) {
    const currentMs = clock.getCurrentMs(nowPerf);
    const hasLyrics = lyricData.trackKey === pb.trackKey && lyricData.lines.length > 0;

    if (nowPerf - lastUiClockUpdate > 250) {
      lastUiClockUpdate = nowPerf;
      dock.updateClockUI(currentMs, clock.getDurationMs(hasLyrics ? lyricData.lines : []));
    }

    if (hasLyrics) {
      const idx = stage.findActiveLineIndex(lyricData.lines, currentMs);
      if (idx !== activeLineIdx) {
        activeLineIdx = idx;
        if (idx >= 0) {
          const line = lyricData.lines[idx];
          const dur = line.endMs > line.startMs ? line.endMs - line.startMs : 4500;
          currentLineTiming = { startMs: line.startMs, durationMs: dur };
          const tag = pb.artist ? `${pb.title} · ${pb.artist}` : (pb.title || "KAZEUTA");
          stage.transitionToLine(line, idx, tag);
        } else {
          currentLineTiming = { startMs: 0, durationMs: 5000 };
          stage.showIntroCard(pb);
        }
      } else if (idx >= 0 && stage.activeWordEls.length > 0) {
        stage.updateYrcProgress(currentMs);
      }
      if (idx >= 0 && currentLineTiming.durationMs > 0) {
        lineProgress = Math.max(0, Math.min(1, (currentMs - currentLineTiming.startMs) / currentLineTiming.durationMs));
      }
    } else if (pb.isPlaying) {
      stage.showIntroCard(pb);
    }
  } else if (isPreviewMode && previewPlaying) {
    lineProgress = Math.max(0, Math.min(1, (nowPerf - previewLineStartedAt) / Math.max(1, previewLineDurationMs)));
  }

  if (lyricsVisible && (isPreviewMode || pb.isPlaying)) {
    particles.draw();
    ambience.frame(dt, lineProgress);
  }

  requestAnimationFrame(mainLoop);
}

async function bootstrap() {
  particles.resize();
  ambience.resize();
  window.addEventListener("resize", () => {
    particles.resize();
    ambience.resize();
    ambience.setBounds(stage.measureActiveBounds());
  });

  await dock.init({
    isPreviewMode: () => isPreviewMode,
    getPreviewLyrics: () => previewLyrics,
    onRefreshStatus: updateStatus,
    onLyricsRefetched: onLyricsEvent,
    onLocalClickThrough: () => {
      clickThrough = true;
      updateBodyClasses();
    },
    onTogglePreviewPlay: () => {
      previewPlaying = !previewPlaying;
      dock.updatePreviewButtons(isPreviewMode, previewPlaying);
      if (previewPlaying) startPreviewLoop();
      else clearTimeout(previewTimer);
    },
    onPreviewNext: () => {
      if (!isPreviewMode) return;
      stepPreview(1);
    },
    onPreviewPrev: () => {
      if (!isPreviewMode) return;
      stepPreview(-1);
    },
    onSceneModeChanged: () => {
      stage.clearImmediately();
      if (isPreviewMode) {
        const item = previewLyrics[previewIdx];
        const line = makePreviewLine(item);
        const dur = line.endMs;
        stage.currentSceneKey = stage.resolveSceneKey(previewIdx, item.text);
        stage.renderSceneLine(stage.currentSceneKey, line, previewIdx, item.tag, { lineDurMs: dur });
      } else if (activeLineIdx >= 0 && lyricData.lines[activeLineIdx]) {
        const pb = clock.snapshot;
        const line = lyricData.lines[activeLineIdx];
        const dur = line.endMs > line.startMs ? line.endMs - line.startMs : 4000;
        stage.currentSceneKey = stage.resolveSceneKey(activeLineIdx, line.text);
        stage.renderSceneLine(
          stage.currentSceneKey,
          line,
          activeLineIdx,
          pb.artist ? `${pb.title} · ${pb.artist}` : (pb.title || "KAZEUTA"),
          { lineDurMs: dur }
        );
      }
    },
  });

  if (listen) {
    await listen("smtc-playback", (ev) => onPlaybackEvent(ev.payload));
    await listen("lyrics-updated", (ev) => onLyricsEvent(ev.payload));
    await listen("app-state-changed", (ev) => {
      if (!ev.payload) return;
      clickThrough = Boolean(ev.payload.clickThrough);
      lyricsVisible = Boolean(ev.payload.lyricsVisible);
      updateBodyClasses();
    });
  }

  if (invoke) {
    try {
      const init = await invoke("get_initial_state");
      if (init) {
        clickThrough = Boolean(init.clickThrough);
        lyricsVisible = Boolean(init.lyricsVisible);
        if (init.playback) onPlaybackEvent(init.playback);
        if (init.lyrics) onLyricsEvent(init.lyrics);
      }
    } catch (err) {
      feLog(`get_initial_state failed: ${err}`);
    }
  }

  if (isBrowserPreview) {
    document.body.classList.add("browser-preview");
    clickThrough = false;
    setPreviewMode(true);
  } else {
    updateBodyClasses();
  }
  feLog(
    `bootstrap ok (esm=true, anim=${dock.getAnimPreset()}, ambience=${dock.getAmbienceMode()}, palette=${dock.getPaletteKey()}, season=${particles.getActiveSeason()}, offsetMs=${clock.offsetMs}, track='${clock.snapshot.title}', lines=${lyricData.lines.length}, hasTimeline=${clock.snapshot.hasTimeline})`
  );
  requestAnimationFrame(mainLoop);
}

bootstrap();
