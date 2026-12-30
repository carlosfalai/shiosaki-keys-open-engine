// Quiet / headphone acoustic piano microphone listener (C2..B5)

const MIN_HZ = 62;   // just below C2 (65.41 Hz)
const MAX_HZ = 1020; // just above B5 (987.77 Hz)

export function detectPitchMidi(samples, sampleRate = 44100) {
  if (!samples || samples.length < 512) return null;
  let rms = 0;
  for (let i = 0; i < samples.length; i += 1) {
    rms += samples[i] * samples[i];
  }
  rms = Math.sqrt(rms / samples.length);
  if (rms < 0.015) return null;

  const minLag = Math.max(16, Math.floor(sampleRate / MAX_HZ));
  const maxLag = Math.min(Math.floor(samples.length / 2), Math.ceil(sampleRate / MIN_HZ));

  const corrs = new Float32Array(maxLag + 1);
  let maxCorr = 0;

  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let sum = 0;
    let normA = 0;
    let normB = 0;
    const limit = samples.length - lag;
    for (let i = 0; i < limit; i += 2) {
      const a = samples[i];
      const b = samples[i + lag];
      sum += a * b;
      normA += a * a;
      normB += b * b;
    }
    const denom = Math.sqrt(normA * normB) + 1e-8;
    const corr = sum / denom;
    corrs[lag] = corr;
    if (corr > maxCorr) maxCorr = corr;
  }

  if (maxCorr < 0.72) return null;
  // Pick the FIRST local peak >= 92% of maxCorr to avoid octave-down subharmonic errors
  const thresh = Math.max(0.72, maxCorr * 0.92);
  let bestLag = -1;
  let bestCorr = 0;
  for (let lag = minLag + 1; lag < maxLag; lag += 1) {
    if (corrs[lag] >= thresh && corrs[lag] >= corrs[lag - 1] && corrs[lag] >= corrs[lag + 1]) {
      bestLag = lag;
      bestCorr = corrs[lag];
      break;
    }
  }
  if (bestLag < 0) return null;
  const hz = sampleRate / bestLag;
  const midi = Math.round(69 + 12 * Math.log2(hz / 440));
  if (midi < 36 || midi > 83) return null;
  return { midi, hz, confidence: bestCorr };
}

export function createMicListener({ onNoteEvent } = {}) {
  let stream = null;
  let audioCtx = null;
  let analyser = null;
  let rafId = null;
  let running = false;
  let lastMidi = null;
  let lastTriggerMs = 0;

  async function start() {
    if (running) return { ok: true };
    if (!navigator?.mediaDevices?.getUserMedia) {
      return { ok: false, reason: 'unsupported' };
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
      });
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      audioCtx = new AC();
      const source = audioCtx.createMediaStreamSource(stream);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 4096;
      source.connect(analyser);
      running = true;

      const buf = new Float32Array(analyser.fftSize);
      const loop = () => {
        if (!running) return;
        analyser.getFloatTimeDomainData(buf);
        const det = detectPitchMidi(buf, audioCtx.sampleRate);
        const now = performance.now();
        if (det && (det.midi !== lastMidi || now - lastTriggerMs > 320)) {
          if (lastMidi !== null && lastMidi !== det.midi) {
            onNoteEvent?.({ type: 'off', midi: lastMidi, velocity: 0, timestamp: now, source: 'mic' });
          }
          lastMidi = det.midi;
          lastTriggerMs = now;
          onNoteEvent?.({ type: 'on', midi: det.midi, velocity: 92, timestamp: now, source: 'mic' });
        } else if (!det && lastMidi !== null && now - lastTriggerMs > 260) {
          onNoteEvent?.({ type: 'off', midi: lastMidi, velocity: 0, timestamp: now, source: 'mic' });
          lastMidi = null;
        }
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);
      return { ok: true };
    } catch {
      return { ok: false, reason: 'denied' };
    }
  }

  function stop() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    if (audioCtx) {
      audioCtx.close().catch(() => {});
      audioCtx = null;
    }
    lastMidi = null;
  }

  return {
    start,
    stop,
    isRunning: () => running,
  };
}
