import { PlaybackClock } from "./clock.js";
import { SeasonalParticles } from "./particles.js";
import { LyricStage } from "./stage.js";
import { DebugDock } from "./dock.js";

const tauriApi = window.__TAURI__ || null;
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
  { text: "水晶折射出微光，照亮整片蔚蓝", tag: "CRYSTAL PIANO", translation: "" },
];

const clock = new PlaybackClock();
const particles = new SeasonalParticles(document.getElementById("ambientCanvas"));
const stage = new LyricStage(particles);
const mvStage = document.getElementById("mvStage");

let clickThrough = true;
let lyricsVisible = true;
let isPreviewMode = false;
let previewIdx = 0;
let previewPlaying = true;
let previewTimer = null;

let lyricData = { trackKey: "", format: "none", lines: [] };
let activeLineIdx = -1;
let lastUiClockUpdate = 0;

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

function startPreviewLoop() {
  clearInterval(previewTimer);
  if (!isPreviewMode || !previewPlaying) return;
  previewTimer = setInterval(() => {
    previewIdx = (previewIdx + 1) % previewLyrics.length;
    const item = previewLyrics[previewIdx];
    stage.transitionToLine(item, previewIdx, item.tag);
  }, 5000);
}

function setPreviewMode(enabled) {
  isPreviewMode = enabled;
  dock.updatePreviewButtons(enabled, previewPlaying);
  clearInterval(previewTimer);
  stage.clearImmediately();
  activeLineIdx = -1;

  if (enabled) {
    const item = previewLyrics[previewIdx];
    stage.currentSceneKey = stage.resolveSceneKey(previewIdx, item.text);
    stage.renderSceneLine(stage.currentSceneKey, item, previewIdx, item.tag);
    startPreviewLoop();
  }
  updateBodyClasses();
}

const dock = new DebugDock({
  clock,
  stage,
  particles,
  invoke,
  log: feLog,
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
  previewIdx = (previewIdx + 1) % previewLyrics.length;
  const item = previewLyrics[previewIdx];
  stage.transitionToLine(item, previewIdx, item.tag);
  startPreviewLoop();
});

function mainLoop(nowPerf) {
  const pb = clock.snapshot;
  if (lyricsVisible && (isPreviewMode || pb.isPlaying)) {
    particles.draw();
  }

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
          const tag = pb.artist ? `${pb.title} · ${pb.artist}` : (pb.title || "KAZEUTA");
          stage.transitionToLine(line, idx, tag);
        } else {
          stage.showIntroCard(pb);
        }
      } else if (idx >= 0 && stage.activeWordEls.length > 0) {
        stage.updateYrcProgress(currentMs);
      }
    } else if (pb.isPlaying) {
      stage.showIntroCard(pb);
    }
  }

  requestAnimationFrame(mainLoop);
}

async function bootstrap() {
  particles.resize();
  window.addEventListener("resize", () => particles.resize());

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
      else clearInterval(previewTimer);
    },
    onPreviewNext: () => {
      if (!isPreviewMode) return;
      previewIdx = (previewIdx + 1) % previewLyrics.length;
      const item = previewLyrics[previewIdx];
      stage.transitionToLine(item, previewIdx, item.tag);
      startPreviewLoop();
    },
    onSceneModeChanged: () => {
      if (isPreviewMode) {
        const item = previewLyrics[previewIdx];
        stage.currentSceneKey = stage.resolveSceneKey(previewIdx, item.text);
        stage.renderSceneLine(stage.currentSceneKey, item, previewIdx, item.tag);
      } else if (activeLineIdx >= 0 && lyricData.lines[activeLineIdx]) {
        const pb = clock.snapshot;
        const line = lyricData.lines[activeLineIdx];
        stage.currentSceneKey = stage.resolveSceneKey(activeLineIdx, line.text);
        stage.renderSceneLine(
          stage.currentSceneKey,
          line,
          activeLineIdx,
          pb.artist ? `${pb.title} · ${pb.artist}` : (pb.title || "KAZEUTA")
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

  updateBodyClasses();
  feLog(
    `bootstrap ok (esm=true, anim=${dock.getAnimPreset()}, season=${particles.getActiveSeason()}, track='${clock.snapshot.title}', lines=${lyricData.lines.length}, hasTimeline=${clock.snapshot.hasTimeline})`
  );
  requestAnimationFrame(mainLoop);
}

bootstrap();
