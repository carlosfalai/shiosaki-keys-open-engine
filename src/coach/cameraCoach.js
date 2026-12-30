import { evaluateHandFrame, createCueThrottler } from './handMetrics.js';
import { createOrbitalPianoInference } from './orbitalPianoModel.js';

export function createCameraCoach({
  videoEl,
  overlayCanvasEl,
  onMetrics,
  onGesture,
  onAirExpression,
} = {}) {
  let stream = null;
  let running = false;
  let rafId = null;
  let calibrating = false;
  let calibrationBounds = { leftX: 0.08, rightX: 0.92, keybedY: 0.72 };
  const gestureState = { lastAirX: null };
  const throttler = createCueThrottler(4500);
  const orbitalModel = createOrbitalPianoInference();
  let lastOrbitalResult = null;
  let frameIdx = 0;

  let status = {
    active: false,
    reason: 'off',
    aiEngine: 'heuristic',
    calibrating: false,
  };

  function drawHud(ctx, w, h, metrics, orbital) {
    ctx.clearRect(0, 0, w, h);

    // Draw Orbital Frames keybed guide line & 48-key alignment bracket
    const lx = calibrationBounds.leftX * w;
    const rx = calibrationBounds.rightX * w;
    const ky = calibrationBounds.keybedY * h;

    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(lx, ky);
    ctx.lineTo(rx, ky);
    ctx.stroke();
    ctx.setLineDash([]);

    // Corner brackets (Orbital Frames signature reticle)
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.5;
    const br = 12;
    ctx.beginPath();
    ctx.moveTo(lx, ky - br); ctx.lineTo(lx, ky); ctx.lineTo(lx + br, ky);
    ctx.moveTo(rx - br, ky); ctx.lineTo(rx, ky); ctx.lineTo(rx, ky - br);
    ctx.stroke();

    // Status pill inside camera HUD
    ctx.fillStyle = 'rgba(10, 18, 34, 0.72)';
    ctx.fillRect(8, 8, w - 16, 26);
    ctx.fillStyle = orbital?.source === 'onnx' ? '#34d399' : '#38bdf8';
    ctx.font = 'bold 11px system-ui, sans-serif';
    const tag = orbital?.source === 'onnx' ? 'ORBITAL FRAMES AI · ON-DEVICE' : 'ORBITAL FRAMES CAM MIRROR';
    ctx.fillText(tag, 14, 25);

    if (metrics?.airExpression > 0.35) {
      ctx.fillStyle = 'rgba(251, 191, 36, 0.9)';
      ctx.fillText(`AIR SWELL ${Math.round(metrics.airExpression * 100)}%`, w - 108, 25);
    }
    ctx.restore();
  }

  // Lightweight local motion/skin-centroid tracker when webcam is active (zero external CDN lock-in)
  const sampleCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const sampleCtx = sampleCanvas ? sampleCanvas.getContext('2d', { willReadFrequently: true }) : null;
  if (sampleCanvas) {
    sampleCanvas.width = 64;
    sampleCanvas.height = 48;
  }
  let prevLuma = null;

  function estimateHandsFromVideo() {
    if (!sampleCtx || !videoEl || videoEl.readyState < 2) return [];
    sampleCtx.drawImage(videoEl, 0, 0, 64, 48);
    const img = sampleCtx.getImageData(0, 0, 64, 48).data;
    const curLuma = new Float32Array(64 * 48);
    let leftSumX = 0, leftSumY = 0, leftW = 0;
    let rightSumX = 0, rightSumY = 0, rightW = 0;

    for (let y = 0; y < 48; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        const idx = (y * 64 + x) * 4;
        const l = (img[idx] * 0.299 + img[idx + 1] * 0.587 + img[idx + 2] * 0.114) / 255;
        curLuma[y * 64 + x] = l;
        if (prevLuma) {
          const diff = Math.abs(l - prevLuma[y * 64 + x]);
          if (diff > 0.08) {
            if (x < 32) { leftSumX += (x / 64) * diff; leftSumY += (y / 48) * diff; leftW += diff; }
            else { rightSumX += (x / 64) * diff; rightSumY += (y / 48) * diff; rightW += diff; }
          }
        }
      }
    }
    prevLuma = curLuma;

    const mkPseudoHand = (cx, cy) => {
      const pts = [];
      for (let i = 0; i < 21; i += 1) pts.push({ x: cx, y: cy, z: 0 });
      pts[0] = { x: cx, y: Math.min(0.95, cy + 0.08), z: 0 };
      [5, 9, 13, 17].forEach((m) => { pts[m] = { x: cx, y: cy, z: 0 }; });
      [6, 10, 14, 18].forEach((p) => { pts[p] = { x: cx, y: Math.max(0.05, cy - 0.045), z: 0 }; });
      [8, 12, 16, 20].forEach((t) => { pts[t] = { x: cx, y: Math.min(0.95, cy + 0.02), z: 0 }; });
      return pts;
    };

    const hands = [];
    if (leftW > 0.4) hands.push(mkPseudoHand(leftSumX / leftW, leftSumY / leftW));
    if (rightW > 0.4) hands.push(mkPseudoHand(rightSumX / rightW, rightSumY / rightW));
    return hands;
  }

  async function start() {
    if (running) return { ...status };
    const modelRes = await orbitalModel.init();
    status.aiEngine = modelRes.source;

    if (!navigator?.mediaDevices?.getUserMedia) {
      status = { ...status, active: false, reason: 'unsupported' };
      return { ...status };
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 360 } },
        audio: false,
      });
      if (videoEl) {
        videoEl.srcObject = stream;
        await videoEl.play().catch(() => {});
      }
      running = true;
      status = { ...status, active: true, reason: 'live' };

      const loop = async () => {
        if (!running) return;
        frameIdx += 1;
        const hands = estimateHandsFromVideo();
        const metrics = evaluateHandFrame(hands, null, calibrationBounds, gestureState);
        orbitalModel.pushFrame(new Float32Array(32), metrics.poseChannels24);

        if (frameIdx % 12 === 0) {
          lastOrbitalResult = await orbitalModel.predict();
        }
        const cue = throttler.push(metrics.cueText, performance.now());
        onAirExpression?.(metrics.airExpression);
        if (metrics.gestureEvent) onGesture?.(metrics.gestureEvent);
        onMetrics?.({ ...metrics, throttledCue: cue, orbital: lastOrbitalResult });

        if (overlayCanvasEl) {
          const ctx = overlayCanvasEl.getContext('2d');
          if (ctx) drawHud(ctx, overlayCanvasEl.width, overlayCanvasEl.height, metrics, lastOrbitalResult);
        }
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);
      return { ...status };
    } catch {
      status = { ...status, active: false, reason: 'denied' };
      return { ...status };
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
    if (videoEl) videoEl.srcObject = null;
    status = { ...status, active: false, reason: 'off' };
  }

  return {
    start,
    stop,
    setCalibration(bounds) {
      calibrationBounds = { ...calibrationBounds, ...bounds };
      calibrating = false;
      status.calibrating = false;
    },
    startCalibration() {
      calibrating = true;
      status.calibrating = true;
    },
    getStatus: () => ({ ...status }),
    getLastOrbitalResult: () => lastOrbitalResult,
  };
}
