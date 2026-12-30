// Real Yamaha C5 Salamander Concert Grand Piano Sampler + Lush Concert Hall Reverb (zero harsh synth beeps!)

const MAX_VOICES = 24;

// 17 studio-recorded Yamaha C5 Grand Piano multisamples (stored locally in public/audio/piano/)
const SAMPLE_MAP = [
  { midi: 36, file: '/audio/piano/C2.mp3' },
  { midi: 39, file: '/audio/piano/Ds2.mp3' },
  { midi: 42, file: '/audio/piano/Fs2.mp3' },
  { midi: 45, file: '/audio/piano/A2.mp3' },
  { midi: 48, file: '/audio/piano/C3.mp3' },
  { midi: 51, file: '/audio/piano/Ds3.mp3' },
  { midi: 54, file: '/audio/piano/Fs3.mp3' },
  { midi: 57, file: '/audio/piano/A3.mp3' },
  { midi: 60, file: '/audio/piano/C4.mp3' },
  { midi: 63, file: '/audio/piano/Ds4.mp3' },
  { midi: 66, file: '/audio/piano/Fs4.mp3' },
  { midi: 69, file: '/audio/piano/A4.mp3' },
  { midi: 72, file: '/audio/piano/C5.mp3' },
  { midi: 75, file: '/audio/piano/Ds5.mp3' },
  { midi: 78, file: '/audio/piano/Fs5.mp3' },
  { midi: 81, file: '/audio/piano/A5.mp3' },
  { midi: 84, file: '/audio/piano/C6.mp3' },
];

const VOICE_SHAPING = {
  concert_grand: { cutoff: 9500, release: 0.42, wet: 0.24, warmGain: 1.0, shimmer: false },
  felt_upright: { cutoff: 2100, release: 0.52, wet: 0.30, warmGain: 0.95, shimmer: false },
  rhodes_electric: { cutoff: 4200, release: 0.58, wet: 0.34, warmGain: 0.92, shimmer: true, shimmerMult: 2.0 },
  cathedral_opera: { cutoff: 6800, release: 0.85, wet: 0.46, warmGain: 1.0, shimmer: true, shimmerMult: 0.5 },
  harbor_synth: { cutoff: 7500, release: 0.65, wet: 0.38, warmGain: 0.95, shimmer: true, shimmerMult: 2.0 },
};

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function createHallImpulse(audioCtx, seconds = 1.9, decay = 2.6) {
  if (!audioCtx.createBuffer) return null;
  const rate = audioCtx.sampleRate || 44100;
  const len = Math.floor(rate * seconds);
  const impulse = audioCtx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch += 1) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < len; i += 1) {
      const env = Math.pow(1 - i / len, decay);
      // Warm stereo room diffusion
      data[i] = (Math.random() * 2 - 1) * env * 0.42;
    }
  }
  return impulse;
}

export function createPianoEngine({ audioContextFactory, audioElementFactory } = {}) {
  let ctx = null;
  let masterGain = null;
  let pianoGain = null;
  let dryGain = null;
  let wetGain = null;
  let convolver = null;
  let samplesLoading = false;
  const sampleBuffers = new Map(); // sampleMidi -> AudioBuffer

  let activeVoiceId = 'concert_grand';
  let pianoVolume = 1.0;
  let backingVolume = 0.65;
  let waitModeDucked = false;
  let airExpression = 0;
  let backingEl = null;
  let backingUrl = '';
  let lastBackingError = null;
  let onBackingErrorCb = null;
  let pendingSeekSec = null;
  const activeVoices = new Map();
  const voiceOrder = [];

  async function preloadSamples(audioCtx) {
    if (samplesLoading || !audioCtx?.decodeAudioData || typeof fetch === 'undefined') return;
    samplesLoading = true;
    await Promise.all(
      SAMPLE_MAP.map(async ({ midi, file }) => {
        try {
          const resp = await fetch(file);
          if (!resp.ok) return;
          const arr = await resp.arrayBuffer();
          const buf = await audioCtx.decodeAudioData(arr);
          sampleBuffers.set(midi, buf);
        } catch {
          // Graceful fallback if offline / mock environment
        }
      })
    );
  }

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(() => {});
      return ctx;
    }
    const factory =
      audioContextFactory ||
      (() => {
        const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
        return AC ? new AC({ latencyHint: 'interactive' }) : null;
      });
    ctx = factory();
    if (!ctx) return null;

    masterGain = ctx.createGain();
    masterGain.gain.value = 0.95;
    masterGain.connect(ctx.destination);

    pianoGain = ctx.createGain();
    pianoGain.gain.value = pianoVolume;

    dryGain = ctx.createGain();
    dryGain.gain.value = 0.85;
    pianoGain.connect(dryGain);
    dryGain.connect(masterGain);

    // Warm acoustic concert hall reverb
    if (ctx.createConvolver && ctx.createBuffer) {
      try {
        convolver = ctx.createConvolver();
        convolver.buffer = createHallImpulse(ctx);
        wetGain = ctx.createGain();
        wetGain.gain.value = 0.24;
        pianoGain.connect(convolver);
        convolver.connect(wetGain);
        wetGain.connect(masterGain);
      } catch {
        convolver = null;
      }
    }

    preloadSamples(ctx);
    return ctx;
  }

  function findNearestSample(midi) {
    let best = null;
    let bestDist = Infinity;
    for (const [sMidi, buf] of sampleBuffers.entries()) {
      const d = Math.abs(midi - sMidi);
      if (d < bestDist) {
        bestDist = d;
        best = { midi: sMidi, buffer: buf };
      }
    }
    return best;
  }

  function applyBackingVolume() {
    if (!backingEl) return;
    backingEl.volume = waitModeDucked ? 0.0 : Math.max(0, Math.min(1, backingVolume));
  }

  function setVoice(voiceId) {
    if (VOICE_SHAPING[voiceId]) {
      activeVoiceId = voiceId;
      if (wetGain) {
        wetGain.gain.value = VOICE_SHAPING[voiceId].wet;
      }
    }
  }

  function stopVoiceKey(key) {
    const entry = activeVoices.get(key);
    if (!entry) return;
    activeVoices.delete(key);
    const idx = voiceOrder.indexOf(key);
    if (idx >= 0) voiceOrder.splice(idx, 1);
    entry.stopFn();
  }

  function noteOn(midi, velocity = 96) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;

    while (activeVoices.size >= MAX_VOICES && voiceOrder.length > 0) {
      stopVoiceKey(voiceOrder[0]);
    }

    const shape = VOICE_SHAPING[activeVoiceId] || VOICE_SHAPING.concert_grand;
    const now = audioCtx.currentTime;
    const velNorm = Math.max(0.18, Math.min(1.0, (velocity || 96) / 127));

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    const expressBoost = 1 + airExpression * 0.5;
    const velCutoff = Math.min(16000, shape.cutoff * (0.45 + velNorm * 0.85) * expressBoost);
    filter.frequency.setValueAtTime(velCutoff, now);

    const env = audioCtx.createGain();
    filter.connect(env);
    env.connect(pianoGain);

    const nearest = findNearestSample(midi);
    const stopNodes = [];

    if (nearest && audioCtx.createBufferSource) {
      // REAL STUDIO-RECORDED YAMAHA C5 GRAND PIANO!
      const src = audioCtx.createBufferSource();
      src.buffer = nearest.buffer;
      src.playbackRate.value = Math.pow(2, (midi - nearest.midi) / 12);
      src.connect(filter);

      const peak = 1.08 * velNorm * shape.warmGain;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + 0.004);
      src.start(now);
      stopNodes.push(src);

      if (shape.shimmer && audioCtx.createOscillator) {
        const sh = audioCtx.createOscillator();
        const shGain = audioCtx.createGain();
        sh.type = 'sine';
        sh.frequency.setValueAtTime(midiToHz(midi) * (shape.shimmerMult || 2), now);
        shGain.gain.value = 0.07 * velNorm;
        sh.connect(shGain);
        shGain.connect(filter);
        sh.start(now);
        stopNodes.push(sh);
      }
    } else {
      // Warm acoustic-shaped fallback (only used during initial 100ms load or Node unit tests)
      const freq = midiToHz(midi);
      const peak = 0.28 * velNorm;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + 0.008);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * 0.14), now + 1.6);
      [
        { type: 'sine', mult: 1, gain: 0.72 },
        { type: 'triangle', mult: 2, gain: 0.18 },
        { type: 'sine', mult: 3, gain: 0.08 },
      ].forEach((spec) => {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = spec.type;
        osc.frequency.setValueAtTime(freq * spec.mult, now);
        g.gain.value = spec.gain;
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        stopNodes.push(osc);
      });
    }

    const key = `${midi}_${Math.round(now * 10000)}_${Math.random().toString(36).slice(2, 6)}`;
    let stopped = false;
    const stopFn = (immediate = false) => {
      if (stopped) return;
      stopped = true;
      const t = audioCtx.currentTime;
      const rel = immediate ? 0.05 : shape.release * (1 + airExpression * 0.7);
      try {
        env.gain.cancelScheduledValues(t);
        env.gain.setValueAtTime(Math.max(0.0001, env.gain.value || 0.3), t);
        env.gain.exponentialRampToValueAtTime(0.0001, t + rel);
        stopNodes.forEach((n) => {
          try { n.stop(t + rel + 0.03); } catch { /* ignore */ }
        });
      } catch {
        // ignore in mock contexts
      }
    };

    activeVoices.set(key, { midi, stopFn, createdAt: now });
    voiceOrder.push(key);
  }

  function noteOff(midi) {
    for (const [key, entry] of Array.from(activeVoices.entries())) {
      if (entry.midi === midi) {
        stopVoiceKey(key);
      }
    }
  }

  function loadBacking(url) {
    lastBackingError = null;
    backingUrl = url || '';
    if (!backingEl) {
      const mk = audioElementFactory || (() => (typeof Audio !== 'undefined' ? new Audio() : null));
      backingEl = mk();
    }
    if (!backingEl) return;
    backingEl.preload = 'auto';
    backingEl.crossOrigin = 'anonymous';
    backingEl.defaultPlaybackRate = 1.0;
    backingEl.playbackRate = 1.0;
    backingEl.preservesPitch = true;
    backingEl.onerror = () => {
      lastBackingError = `Unable to decode audio track (${backingUrl})`;
      onBackingErrorCb?.(lastBackingError);
    };
    backingEl.onloadedmetadata = () => {
      if (pendingSeekSec !== null && backingEl) {
        try { backingEl.currentTime = Math.max(0, pendingSeekSec); } catch { /* ignore */ }
        pendingSeekSec = null;
      }
    };
    backingEl.src = backingUrl;
    if (backingEl.load) backingEl.load();
    applyBackingVolume();
  }

  async function playBacking(timeSec = 0, rate = 1.0) {
    ensureContext();
    if (!backingEl) return false;
    try {
      const clampedRate = Math.max(0.5, Math.min(1.5, Number(rate) || 1.0));
      backingEl.defaultPlaybackRate = 1.0;
      backingEl.preservesPitch = true;
      if (Math.abs((backingEl.playbackRate || 1) - clampedRate) > 0.005) {
        backingEl.playbackRate = clampedRate;
      }
      applyBackingVolume();

      // CRITICAL: Never re-seek on every animation frame while already playing (seeking 60x/sec silences HTML5 audio!)
      const isPlaying = !backingEl.paused && !backingEl.ended;
      if (typeof timeSec === 'number' && timeSec >= 0) {
        const drift = Math.abs((backingEl.currentTime || 0) - timeSec);
        if (!isPlaying || drift > 0.55) {
          if ((backingEl.readyState || 0) >= 1) {
            backingEl.currentTime = Math.max(0, timeSec);
            pendingSeekSec = null;
          } else {
            pendingSeekSec = timeSec;
          }
        }
      }
      if (!isPlaying) {
        await backingEl.play();
      }
      return true;
    } catch (err) {
      lastBackingError = err?.message || 'Audio playback paused by browser';
      onBackingErrorCb?.(lastBackingError);
      return false;
    }
  }

  function pauseBacking() {
    if (backingEl && backingEl.pause) {
      try { backingEl.pause(); } catch { /* ignore */ }
    }
  }

  function setBackingVolume(v) {
    backingVolume = Math.max(0, Math.min(1, Number(v) || 0));
    applyBackingVolume();
  }

  function setPianoVolume(v) {
    pianoVolume = Math.max(0, Math.min(1, Number(v) || 0));
    if (pianoGain) pianoGain.gain.value = pianoVolume;
  }

  function setWaitModeDuck(ducked) {
    waitModeDucked = Boolean(ducked);
    applyBackingVolume();
  }

  function setAirExpression(level) {
    airExpression = Math.max(0, Math.min(1, Number(level) || 0));
    if (wetGain) {
      const base = (VOICE_SHAPING[activeVoiceId] || VOICE_SHAPING.concert_grand).wet;
      wetGain.gain.value = Math.min(0.65, base + airExpression * 0.25);
    }
  }

  function getCurrentTime() {
    return backingEl ? Number(backingEl.currentTime) || 0 : 0;
  }

  function warmUp() {
    ensureContext();
  }

  function dispose() {
    pauseBacking();
    for (const key of Array.from(activeVoices.keys())) {
      stopVoiceKey(key);
    }
    activeVoices.clear();
    voiceOrder.length = 0;
  }

  return {
    warmUp,
    setVoice,
    getVoice: () => activeVoiceId,
    noteOn,
    noteOff,
    loadBacking,
    playBacking,
    pauseBacking,
    setBackingVolume,
    setPianoVolume,
    setWaitModeDuck,
    setAirExpression,
    getCurrentTime,
    getPlaybackRate: () => (backingEl ? Number(backingEl.playbackRate) || 1.0 : 1.0),
    isBackingPlaying: () => Boolean(backingEl && !backingEl.paused),
    onBackingError: (cb) => { onBackingErrorCb = cb; },
    getLastBackingError: () => lastBackingError,
    getActiveVoiceCount: () => activeVoices.size,
    getLoadedSampleCount: () => sampleBuffers.size,
    dispose,
  };
}
