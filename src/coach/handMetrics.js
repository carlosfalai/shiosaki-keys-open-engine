export const ORBITAL_PIANO_16_FAULTS = [
  { id: 'left_right_hand_desync', label: 'Left & Right Hand Sync', cue: 'Land both hands together on the beat' },
  { id: 'wrist_drop_below_keybed', label: 'Wrist Drop Below Keys', cue: 'Lift wrists gently level with the keys' },
  { id: 'wrist_elevated_tension', label: 'Raised Tense Wrists', cue: 'Relax shoulders and lower wrists slightly' },
  { id: 'finger_collapse_knuckle', label: 'Flat Finger Knuckles', cue: 'Arch your fingers softly like holding a ball' },
  { id: 'polyphonic_chord_miss', label: 'Chord Note Clarity', cue: 'Press all lit chord notes together cleanly' },
  { id: 'voicing_melody_buried', label: 'Melody Balance', cue: 'Play your right-hand melody slightly brighter' },
  { id: 'velocity_uneven_scale', label: 'Even Finger Strength', cue: 'Keep each finger touch smooth and even' },
  { id: 'sustain_pedal_blur', label: 'Sustain Clarity', cue: 'Lift sustain cleanly between chord changes' },
  { id: 'sustain_pedal_gap', label: 'Sustain Flow', cue: 'Connect phrases smoothly without gaps' },
  { id: 'arpeggio_thumb_accent', label: 'Smooth Thumb Pass', cue: 'Keep your thumb light on passing notes' },
  { id: 'tempo_rushing_passage', label: 'Steady Tempo (Rushing)', cue: 'Breathe and settle slightly back into the pulse' },
  { id: 'tempo_dragging_passage', label: 'Steady Tempo (Dragging)', cue: 'Stay right on top of the lit key pulse' },
  { id: 'articulation_staccato_muddy', label: 'Crisp Detached Notes', cue: 'Release short notes briskly off the keys' },
  { id: 'articulation_legato_broken', label: 'Smooth Connected Lines', cue: 'Hold each key until the next lit key arrives' },
  { id: 'dynamic_contrast_narrow', label: 'Expressive Dynamics', cue: 'Shape loud crests and soft passages' },
  { id: 'posture_bench_lean', label: 'Bench & Shoulder Balance', cue: 'Sit tall with level, relaxed shoulders' },
];

export function evaluateHandFrame(
  handsLandmarks = [],
  poseLandmarks = null,
  calibrationBounds = { leftX: 0.08, rightX: 0.92, keybedY: 0.70 },
  gestureState = null
) {
  const faults = [];
  let archTotal = 0;
  let wristTotal = 0;
  let handCount = 0;
  let highestLift = 0;
  let leftHandCount = 0;
  let rightHandCount = 0;
  const poseChannels24 = new Float32Array(24);

  const keybedY = calibrationBounds?.keybedY ?? 0.70;
  const midX = ((calibrationBounds?.leftX ?? 0.08) + (calibrationBounds?.rightX ?? 0.92)) / 2;

  for (let h = 0; h < Math.min(2, handsLandmarks.length); h += 1) {
    const pts = handsLandmarks[h];
    if (!pts || pts.length < 21) continue;
    handCount += 1;

    const wrist = pts[0];
    const fingerGroups = [
      [5, 6, 8],
      [9, 10, 12],
      [13, 14, 16],
      [17, 18, 20],
    ];

    let mcpAvgY = 0;
    let pipAvgY = 0;
    let tipAvgY = 0;
    for (const [mcp, pip, tip] of fingerGroups) {
      mcpAvgY += pts[mcp].y;
      pipAvgY += pts[pip].y;
      tipAvgY += pts[tip].y;
    }
    mcpAvgY /= 4;
    pipAvgY /= 4;
    tipAvgY /= 4;

    // Arch score: in front/angled view, curved fingers lift PIP above the MCP-TIP line
    const lineMidY = (mcpAvgY + tipAvgY) * 0.5;
    const archRise = lineMidY - pipAvgY; // positive when knuckles arch cleanly upward
    const archScore = Math.max(20, Math.min(100, Math.round(52 + archRise * 520)));
    archTotal += archScore;

    if (archRise < 0.015) {
      faults.push('finger_collapse_knuckle');
    }

    // Wrist level relative to knuckles (MCP)
    const wristDrop = wrist.y - mcpAvgY; // > 0.14 = wrist dropped below keybed; < -0.09 = tense elevated wrist
    let wristScore = 94;
    if (wristDrop > 0.14) {
      wristScore = Math.max(25, Math.round(92 - (wristDrop - 0.14) * 420));
      faults.push('wrist_drop_below_keybed');
    } else if (wristDrop < -0.09) {
      wristScore = Math.max(30, Math.round(92 - (-0.09 - wristDrop) * 420));
      faults.push('wrist_elevated_tension');
    }
    wristTotal += wristScore;

    // Zone balance & Airwave lift height
    if (wrist.x < midX) leftHandCount += 1;
    else rightHandCount += 1;

    const liftAboveKeybed = Math.max(0, Math.min(1, (keybedY - wrist.y) / 0.48));
    if (liftAboveKeybed > highestLift) highestLift = liftAboveKeybed;

    // Pack normalized 12 channels per hand into 24-channel OrbitalFrames pose vector
    const base = h * 12;
    poseChannels24[base + 0] = wrist.x;
    poseChannels24[base + 1] = wrist.y;
    poseChannels24[base + 2] = mcpAvgY;
    poseChannels24[base + 3] = pipAvgY;
    poseChannels24[base + 4] = tipAvgY;
    poseChannels24[base + 5] = archRise;
    poseChannels24[base + 6] = wristDrop;
    poseChannels24[base + 7] = liftAboveKeybed;
    poseChannels24[base + 8] = pts[4].x - pts[20].x; // hand span
    poseChannels24[base + 9] = pts[8].y - pts[0].y;
    poseChannels24[base + 10] = pts[12].y - pts[0].y;
    poseChannels24[base + 11] = pts[20].y - pts[0].y;
  }

  // OrbitalFrames Creators & Stage shoulder balance (> 8 deg tilt warning)
  let shoulderTiltDeg = 0;
  if (poseLandmarks?.leftShoulder && poseLandmarks?.rightShoulder) {
    const dx = Math.abs(poseLandmarks.rightShoulder.x - poseLandmarks.leftShoulder.x) || 0.001;
    const dy = Math.abs(poseLandmarks.rightShoulder.y - poseLandmarks.leftShoulder.y);
    shoulderTiltDeg = Number(((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(1));
    if (shoulderTiltDeg > 8.0) {
      faults.push('posture_bench_lean');
    }
  }

  // Airwave mid-air gesture detection (swipe left/right when hand lifted high, open palm hold)
  let gestureEvent = null;
  if (gestureState && handsLandmarks.length > 0 && highestLift > 0.65) {
    const primaryWristX = handsLandmarks[0][0].x;
    if (typeof gestureState.lastAirX === 'number') {
      const dx = primaryWristX - gestureState.lastAirX;
      if (dx > 0.18) gestureEvent = 'wheel_next';
      else if (dx < -0.18) gestureEvent = 'wheel_prev';
    }
    gestureState.lastAirX = primaryWristX;
  } else if (gestureState) {
    gestureState.lastAirX = null;
  }

  const archScore = handCount ? Math.round(archTotal / handCount) : 88;
  const wristLevelScore = handCount ? Math.round(wristTotal / handCount) : 90;
  const uniqueFaults = Array.from(new Set(faults));
  const firstFaultObj = uniqueFaults.length
    ? ORBITAL_PIANO_16_FAULTS.find((f) => f.id === uniqueFaults[0])
    : null;

  return {
    handCount,
    archScore,
    wristLevelScore,
    handFormScore: Math.round(archScore * 0.5 + wristLevelScore * 0.5 - (shoulderTiltDeg > 8 ? 10 : 0)),
    shoulderTiltDeg,
    zoneBalance: { leftHands: leftHandCount, rightHands: rightHandCount },
    airExpression: Number(highestLift.toFixed(2)),
    gestureEvent,
    poseChannels24,
    faults: uniqueFaults,
    cueText: firstFaultObj ? firstFaultObj.cue : handCount ? 'Hands arched & wrists level — great form!' : null,
  };
}

export function createCueThrottler(minGapMs = 4500) {
  let lastCue = '';
  let lastAt = -Infinity;
  return {
    push(cueText, nowMs = performance.now()) {
      if (!cueText) return null;
      if (cueText === lastCue && nowMs - lastAt < minGapMs) return null;
      if (nowMs - lastAt < minGapMs * 0.55) return null;
      lastCue = cueText;
      lastAt = nowMs;
      return cueText;
    },
    reset() {
      lastCue = '';
      lastAt = -Infinity;
    },
  };
}
