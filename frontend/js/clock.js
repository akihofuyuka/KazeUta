export class PlaybackClock {
  constructor() {
    this.snapshot = {
      hasSession: false,
      sourceApp: "",
      isNetease: false,
      title: "",
      artist: "",
      status: "none",
      isPlaying: false,
      positionMs: 0,
      durationMs: 0,
      lastUpdatedUnixMs: 0,
      serverNowUnixMs: 0,
      playbackRate: 1.0,
      hasTimeline: false,
      trackKey: "",
    };
    this.anchorPosMs = 0;
    this.anchorPerfMs = performance.now();
    this.lastTrackKey = "";
    this.offsetMs = 0;
  }

  getEstimatedMs(nowPerf = performance.now()) {
    if (!this.snapshot.isPlaying) {
      return this.anchorPosMs;
    }
    const rate = this.snapshot.playbackRate > 0 ? this.snapshot.playbackRate : 1.0;
    return this.anchorPosMs + (nowPerf - this.anchorPerfMs) * rate;
  }

  getCurrentMs(nowPerf = performance.now()) {
    return this.getEstimatedMs(nowPerf) + this.offsetMs;
  }

  getDurationMs(lyricLines = []) {
    if (this.snapshot.durationMs > 5000) {
      return this.snapshot.durationMs;
    }
    if (lyricLines.length > 0) {
      const last = lyricLines[lyricLines.length - 1];
      if (last.endMs > 5000) return last.endMs;
    }
    return 240000;
  }

  seekToMs(targetMs, lyricLines = []) {
    const clamped = Math.max(0, Math.min(this.getDurationMs(lyricLines), targetMs));
    this.anchorPosMs = clamped;
    this.anchorPerfMs = performance.now();
    return clamped;
  }

  applySnapshot(snap) {
    if (!snap) return { trackChanged: false };
    const nowPerf = performance.now();
    const trackChanged = Boolean(snap.trackKey) && snap.trackKey !== this.lastTrackKey;
    const wasPlaying = this.snapshot.isPlaying;

    this.snapshot = snap;
    if (trackChanged) {
      this.lastTrackKey = snap.trackKey;
    }

    if (snap.hasTimeline) {
      const rate = snap.playbackRate > 0 ? snap.playbackRate : 1.0;
      const staleMs = snap.isPlaying
        ? Math.max(0, (snap.serverNowUnixMs || 0) - (snap.lastUpdatedUnixMs || 0))
        : 0;
      const targetPosMs = (snap.positionMs || 0) + staleMs * rate;

      if (trackChanged || !wasPlaying || !snap.isPlaying) {
        this.anchorPosMs = targetPosMs;
        this.anchorPerfMs = nowPerf;
      } else {
        const estimated = this.getEstimatedMs(nowPerf);
        const drift = targetPosMs - estimated;
        if (Math.abs(drift) >= 600) {
          this.anchorPosMs = targetPosMs;
          this.anchorPerfMs = nowPerf;
        } else if (Math.abs(drift) >= 60) {
          this.anchorPosMs = estimated + drift * 0.35;
          this.anchorPerfMs = nowPerf;
        }
      }
    } else {
      // 无时间轴播放器（如部分网易云桌面端版本）：绝不把进行中的时钟拉回 0ms
      if (trackChanged) {
        this.anchorPosMs = 0;
        this.anchorPerfMs = nowPerf;
      } else if (wasPlaying && !snap.isPlaying) {
        const rate = snap.playbackRate > 0 ? snap.playbackRate : 1.0;
        this.anchorPosMs += (nowPerf - this.anchorPerfMs) * rate;
        this.anchorPerfMs = nowPerf;
      } else if (!wasPlaying && snap.isPlaying) {
        this.anchorPerfMs = nowPerf;
      }
    }

    return { trackChanged };
  }
}
