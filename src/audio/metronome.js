/**
 * Crisp Acoustic Woodblock Metronome synced to song/lesson BPM & clock ($0, WebAudio).
 * Helps fix rushing/dragging timing immediately with accented beat-1 clicks + visual pulse.
 */
export function createMetronome() {
  let ctx = null;
  let enabled = false;
  let volume = 0.55;
  let lastBeatIndex = -1;
  let onBeatCb = null;

  function ensureCtx() {
    if (ctx) {
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(() => {});
      return ctx;
    }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC({ latencyHint: 'interactive' });
    return ctx;
  }

  function clickWoodblock(isDownbeat) {
    const audioCtx = ensureCtx();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isDownbeat ? 1320 : 880, now);
    osc.frequency.exponentialRampToValueAtTime(isDownbeat ? 620 : 420, now + 0.032);

    const peak = (isDownbeat ? 0.55 : 0.32) * volume;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  function update(currentTimeSec, bpm = 100, beatsPerBar = 4, isPaused = false) {
    if (!enabled || isPaused || currentTimeSec < 0) return;
    const safeBpm = Math.max(45, Math.min(200, Number(bpm) || 100));
    const beatSec = 60 / safeBpm;
    const beatIdx = Math.floor(currentTimeSec / beatSec);
    if (beatIdx !== lastBeatIndex && beatIdx >= 0) {
      lastBeatIndex = beatIdx;
      const beatInBar = (beatIdx % Math.max(2, beatsPerBar)) + 1;
      clickWoodblock(beatInBar === 1);
      onBeatCb?.({ beatIdx, beatInBar, isDownbeat: beatInBar === 1 });
    }
  }

  function reset() {
    lastBeatIndex = -1;
  }

  return {
    setEnabled(on) {
      enabled = Boolean(on);
      if (enabled) ensureCtx();
      else reset();
    },
    isEnabled: () => enabled,
    setVolume(v) {
      volume = Math.max(0, Math.min(1, Number(v) || 0));
    },
    onBeat(cb) {
      onBeatCb = cb;
    },
    update,
    reset,
  };
}
