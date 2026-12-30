import { describe, it, expect } from 'vitest';
import {
  ORBITAL_PIANO_16_FAULTS,
  evaluateHandFrame,
  createCueThrottler,
} from '../src/coach/handMetrics.js';
import { createOrbitalPianoInference } from '../src/coach/orbitalPianoModel.js';

function makeHandLandmarks({ wristY = 0.72, mcpY = 0.60, pipY = 0.56, tipY = 0.64, xBase = 0.65 } = {}) {
  // 21 MediaPipe hand landmarks (0=wrist, 5/9/13/17=MCP, 6/10/14/18=PIP, 8/12/16/20=TIP)
  const pts = [];
  for (let i = 0; i < 21; i += 1) {
    pts.push({ x: xBase, y: mcpY, z: 0 });
  }
  pts[0] = { x: xBase, y: wristY, z: 0 };
  const fingers = [
    [5, 6, 7, 8],
    [9, 10, 11, 12],
    [13, 14, 15, 16],
    [17, 18, 19, 20],
  ];
  fingers.forEach(([mcp, pip, dip, tip], idx) => {
    const fx = xBase + (idx - 1.5) * 0.03;
    pts[mcp] = { x: fx, y: mcpY, z: 0 };
    pts[pip] = { x: fx, y: pipY, z: -0.02 };
    pts[dip] = { x: fx, y: (pipY + tipY) / 2, z: -0.01 };
    pts[tip] = { x: fx, y: tipY, z: 0.01 };
  });
  return pts;
}

describe('Task 6: Orbital Frames Piano AI (16 Faults), Bench Posture & Airwave Gestures', () => {
  it('exposes all 16 trained OrbitalFramesOrchestraPianoKeys fault labels', () => {
    expect(ORBITAL_PIANO_16_FAULTS).toHaveLength(16);
    expect(ORBITAL_PIANO_16_FAULTS.map((f) => f.id)).toContain('wrist_drop_below_keybed');
    expect(ORBITAL_PIANO_16_FAULTS.map((f) => f.id)).toContain('finger_collapse_knuckle');
    expect(ORBITAL_PIANO_16_FAULTS.map((f) => f.id)).toContain('posture_bench_lean');
  });

  it('scores arched hand high, catches collapsed knuckles, dropped wrist, and >8 deg shoulder tilt', () => {
    const goodHand = makeHandLandmarks({ wristY: 0.62, mcpY: 0.58, pipY: 0.51, tipY: 0.63 });
    const good = evaluateHandFrame([goodHand], { leftShoulder: { x: 0.35, y: 0.30 }, rightShoulder: { x: 0.65, y: 0.30 } });
    expect(good.archScore).toBeGreaterThanOrEqual(80);
    expect(good.faults).not.toContain('finger_collapse_knuckle');
    expect(good.faults).not.toContain('wrist_drop_below_keybed');

    // Collapsed flat fingers + dropped wrist + tilted shoulders (>8 deg)
    const badHand = makeHandLandmarks({ wristY: 0.84, mcpY: 0.60, pipY: 0.61, tipY: 0.60 });
    const bad = evaluateHandFrame([badHand], { leftShoulder: { x: 0.35, y: 0.25 }, rightShoulder: { x: 0.65, y: 0.34 } });
    expect(bad.archScore).toBeLessThan(60);
    expect(bad.faults).toContain('finger_collapse_knuckle');
    expect(bad.faults).toContain('wrist_drop_below_keybed');
    expect(bad.faults).toContain('posture_bench_lean');
  });

  it('detects Airwave hand-lift expression height and throttles live coaching cues', () => {
    const liftedHand = makeHandLandmarks({ wristY: 0.25, mcpY: 0.20, pipY: 0.16, tipY: 0.12 });
    const res = evaluateHandFrame([liftedHand], null, { leftX: 0.1, rightX: 0.9, keybedY: 0.72 });
    expect(res.airExpression).toBeGreaterThan(0.5);

    const throttler = createCueThrottler(4500);
    expect(throttler.push('Lift wrists gently', 1000)).toBe('Lift wrists gently');
    expect(throttler.push('Lift wrists gently', 2500)).toBeNull();
    expect(throttler.push('Lift wrists gently', 6000)).toBe('Lift wrists gently');
  });

  it('runs rolling [1, 60, 56] OrbitalFrames piano inference with clean fallback when ONNX is absent', async () => {
    const model = createOrbitalPianoInference({ ort: null });
    await model.init();
    for (let i = 0; i < 60; i += 1) {
      model.pushFrame(new Float32Array(32), new Float32Array(24));
    }
    const pred = await model.predict();
    expect(pred.source).toBe('heuristic');
    expect(pred.masteryScore).toBeGreaterThanOrEqual(0);
    expect(pred.masteryScore).toBeLessThanOrEqual(100);
    expect(pred.allFaultProbs).toHaveLength(16);
  });
});
