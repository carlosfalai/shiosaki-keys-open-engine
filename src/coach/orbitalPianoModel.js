import { scoreToGrade } from '../game/constants.js';
import { ORBITAL_PIANO_16_FAULTS } from './handMetrics.js';

const WINDOW_FRAMES = 60;
const NUM_CHANNELS = 56;

export function createOrbitalPianoInference({
  modelUrl = '/models/OrbitalFramesOrchestraPianoKeys.onnx',
  ort = null,
} = {}) {
  let session = null;
  let source = 'heuristic';
  const ring = new Float32Array(WINDOW_FRAMES * NUM_CHANNELS);
  let frameCount = 0;

  async function init() {
    const runtime = ort || (typeof globalThis !== 'undefined' ? globalThis.ort : null);
    if (!runtime?.InferenceSession) {
      source = 'heuristic';
      return { ready: true, source };
    }
    try {
      if (runtime.env?.wasm) {
        runtime.env.wasm.wasmPaths = '/vendor/ort/';
      }
      session = await runtime.InferenceSession.create(modelUrl, {
        executionProviders: ['wasm'],
      });
      source = 'onnx';
      return { ready: true, source };
    } catch {
      session = null;
      source = 'heuristic';
      return { ready: true, source };
    }
  }

  function pushFrame(audioChannels32, poseChannels24) {
    // Shift window left by 1 frame (56 floats)
    ring.copyWithin(0, NUM_CHANNELS);
    const offset = (WINDOW_FRAMES - 1) * NUM_CHANNELS;
    if (audioChannels32) {
      for (let i = 0; i < 32 && i < audioChannels32.length; i += 1) {
        ring[offset + i] = Number(audioChannels32[i]) || 0;
      }
    }
    if (poseChannels24) {
      for (let i = 0; i < 24 && i < poseChannels24.length; i += 1) {
        ring[offset + 32 + i] = Number(poseChannels24[i]) || 0;
      }
    }
    frameCount += 1;
  }

  async function predict() {
    if (session && (ort || globalThis.ort)?.Tensor) {
      try {
        const runtime = ort || globalThis.ort;
        const tensor = new runtime.Tensor('float32', ring.slice(), [1, WINDOW_FRAMES, NUM_CHANNELS]);
        const outputs = await session.run({ audio_pose_window: tensor });
        const faultData = Array.from(outputs.fault_probs?.data || new Float32Array(16));
        const masteryRaw = Number(outputs.mastery_score?.data?.[0] ?? 80);
        const masteryScore = Math.max(0, Math.min(100, Number(masteryRaw.toFixed(1))));
        const beatPhase = Array.from(outputs.beat_phase?.data || [0.5, 0.8]);
        const topFaults = faultData
          .map((prob, idx) => ({ ...ORBITAL_PIANO_16_FAULTS[idx], prob }))
          .filter((f) => f.prob >= 0.45)
          .sort((a, b) => b.prob - a.prob)
          .slice(0, 3);
        return {
          source: 'onnx',
          masteryScore,
          grade: scoreToGrade(masteryScore),
          beatPhase,
          topFaults,
          allFaultProbs: faultData,
        };
      } catch {
        // fall through to heuristic
      }
    }

    // Deterministic lightweight fallback from rolling pose + audio channels
    const latestOffset = (WINDOW_FRAMES - 1) * NUM_CHANNELS;
    const archRise = ring[latestOffset + 32 + 5] || 0.04;
    const wristDrop = ring[latestOffset + 32 + 6] || 0.02;
    const probs = new Array(16).fill(0.08);
    if (wristDrop > 0.14) probs[1] = 0.82;
    if (wristDrop < -0.09) probs[2] = 0.78;
    if (archRise < 0.015) probs[3] = 0.80;

    const penalty = probs.reduce((acc, p) => acc + (p > 0.45 ? 12 : 0), 0);
    const masteryScore = Math.max(35, Math.min(98, 88 - penalty));
    const topFaults = probs
      .map((prob, idx) => ({ ...ORBITAL_PIANO_16_FAULTS[idx], prob }))
      .filter((f) => f.prob >= 0.45)
      .sort((a, b) => b.prob - a.prob)
      .slice(0, 3);

    return {
      source: 'heuristic',
      masteryScore,
      grade: scoreToGrade(masteryScore),
      beatPhase: [0.5, 0.9],
      topFaults,
      allFaultProbs: probs,
    };
  }

  return {
    init,
    pushFrame,
    predict,
    getSource: () => source,
    getFrameCount: () => frameCount,
  };
}
