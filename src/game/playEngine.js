import { scoreToGrade, gradeAtLeast } from './constants.js';

const PERFECT_WIN = 0.14;
const GREAT_WIN = 0.28;
const GOOD_WIN = 0.42; // Forgiving +/-420ms window in live play so natural taps land cleanly & play piano!
const WAIT_TOLERANCE = 0.04;
const LIVE_LUMI_TOUCH_LEAD_SEC = 0.35; // Matches human reaction time (~250ms) so "flash bright -> tap" lands DEAD-CENTER on the beat!
const LIVE_LUMI_DIM_LEAD_SEC = 2.8;    // Soft 12% dim preview on ONLY the single next falling note/chord!

function cloneTierNotes(chart, tier, handMode) {
  const raw = chart?.tiers?.[String(tier)] || chart?.tiers?.['1'] || [];
  let seq = 0;
  return raw
    .filter((n) => handMode === 'both' || n.hand === handMode)
    .map((n) => ({
      uid: `n_${tier}_${seq++}`,
      t: Number(n.t),
      dur: Math.max(0.15, Number(n.dur) || 0.4),
      midi: Number(n.midi),
      hand: n.hand === 'L' ? 'L' : 'R',
      vel: Number(n.vel) || 90,
      bar: Number(n.bar) || 0,
      status: 'pending', // pending | hit | missed
      hitErrorMs: null,
      hitVel: null,
    }))
    .sort((a, b) => a.t - b.t || a.midi - b.midi);
}

export function createPlaySession(chart, options = {}) {
  const {
    tier: initialTier = 1,
    dynamicDifficulty: initialDynamic = true,
    progressiveRamp = true,
    waitMode: initialWaitMode = false,
    handMode = 'both',
    speed: initialSpeed = 1.0,
    isOperaBoss = false,
    lookaheadSec = 2.5,
    abLoop: initialAbLoop = null, // { startSec, endSec }
    initialStreak = 0,
  } = options;

  let abLoop = initialAbLoop ? { startSec: Number(initialAbLoop.startSec) || 0, endSec: Number(initialAbLoop.endSec) || 10 } : null;
  let loopWrapCount = 0;

  let currentTier = Math.max(1, Math.min(5, Number(initialTier) || 1));
  let dynamicDifficulty = Boolean(initialDynamic);
  let waitMode = Boolean(initialWaitMode);
  let speed = Math.max(0.5, Math.min(1.5, Number(initialSpeed) || 1.0));
  let effectiveSpeed = speed;
  let hasStarted = false;
  let notes = cloneTierNotes(chart, currentTier, handMode);
  const duration = Math.max(4, Number(chart?.duration) || (notes.length ? notes[notes.length - 1].t + 2 : 30));

  // In Wait Mode, start cleanly ~1.2s before the first note so you watch it glide right onto the dotted Hit Line!
  const firstNoteTime = notes.length ? notes[0].t : 0;
  let currentTime = abLoop
    ? Math.max(0, abLoop.startSec - 0.5)
    : waitMode && firstNoteTime > 1.5
      ? Math.max(0, firstNoteTime - 1.0)
      : 0;
  let waitingForKeys = false;
  let finished = false;
  let scorePoints = 0;
  let streak = initialStreak;
  let maxStreak = initialStreak;
  let perfectCount = 0;
  let greatCount = 0;
  let goodCount = 0;
  let missCount = 0;
  let wrongNotes = 0;
  let lastJudgement = null;
  let lastTierChange = null;
  let lastDynCheckTime = 0;

  const recentEvents = []; // { t, ok }
  const handErrorsMs = { L: [], R: [] };
  const hitVelocities = [];
  const barMisses = new Map();
  const heldNotes = new Set();

  function getActiveWaitGroup() {
    // Earliest pending note(s) at or before currentTime + WAIT_TOLERANCE (ignoring any stale past notes before a seek)
    let earliest = null;
    for (let i = 0; i < notes.length; i += 1) {
      const n = notes[i];
      if (n.status === 'pending') {
        earliest = n;
        break;
      }
    }
    if (!earliest) return [];
    if (earliest.t > currentTime + WAIT_TOLERANCE) return [];
    return notes.filter((n) => n.status === 'pending' && Math.abs(n.t - earliest.t) <= 0.05);
  }

  function computeLitTargetKeys() {
    const map = new Map();
    if (waitMode) {
      // STRICT 1:1 MATCH: ONLY light the exact active note(s) you must touch NOW (zero confusing 'soon' extra keys!)
      const wg = getActiveWaitGroup();
      if (wg.length > 0) {
        for (const n of wg) {
          map.set(n.midi, { hand: n.hand, state: 'wait', t: n.t });
        }
      } else {
        const nextPending = notes.find((n) => n.status === 'pending');
        if (nextPending) {
          for (const n of notes) {
            if (n.status === 'pending' && Math.abs(n.t - nextPending.t) <= 0.05) {
              map.set(n.midi, { hand: n.hand, state: 'wait', t: n.t });
            }
          }
        }
      }
      return map;
    }

    // Live-tempo mode (STRICT 1:1 single next beat group):
    // Smoothly fills from 0.0 (soft faint whisper glow) -> 1.0 (100% completely bright & opaque right at the exact Hit Line moment!)
    const nextGroupAnchor = notes.find(
      (n) => n.status === 'pending' && (n.t - currentTime) >= -GOOD_WIN && (n.t - currentTime) <= LIVE_LUMI_DIM_LEAD_SEC
    );
    if (nextGroupAnchor) {
      const dt = nextGroupAnchor.t - currentTime;
      const state = dt <= LIVE_LUMI_TOUCH_LEAD_SEC ? 'now' : 'soon';
      // Smooth 16-step brightness fill on physical LUMI key (faint 6% -> 100% completely solid thick color right at the press beat!)
      const rawFill = dt <= 0.14 ? 1.0 : Math.max(0, Math.min(1, 1 - (dt - 0.14) / Math.max(0.5, LIVE_LUMI_DIM_LEAD_SEC - 0.14)));
      const fill = Math.round(rawFill * 16) / 16;
      for (let i = 0; i < notes.length; i += 1) {
        const n = notes[i];
        if (n.status !== 'pending') continue;
        if (Math.abs(n.t - nextGroupAnchor.t) <= 0.05) {
          map.set(n.midi, { hand: n.hand, state, t: n.t, fill });
        }
      }
    }
    return map;
  }

  function spliceFutureTier(newTier) {
    const clamped = Math.max(1, Math.min(5, newTier));
    if (clamped === currentTier) return false;
    const spliceCutoff = currentTime + lookaheadSec + 0.05;
    const kept = notes.filter((n) => n.t <= spliceCutoff);
    const future = cloneTierNotes(chart, clamped, handMode).filter((n) => n.t > spliceCutoff);
    notes = [...kept, ...future];
    currentTier = clamped;
    lastTierChange = { tier: clamped, at: currentTime };
    return true;
  }

  function maybeEvaluateDynamicDifficulty() {
    if (!dynamicDifficulty) return;

    // Performance-aware progressive difficulty ramp:
    // NEVER force-jump to harder tiers if the player is still warming up — only step up when cruising (>= 75% acc & streak >= 4)!
    if (progressiveRamp) {
      const progress = Math.max(0, Math.min(1, currentTime / duration));
      const totalJudged = perfectCount + greatCount + goodCount + missCount;
      const hits = perfectCount + greatCount + goodCount;
      const acc = totalJudged > 0 ? hits / totalJudged : 1.0;
      const targetRampTier =
        progress >= 0.88 ? 5 :
        progress >= 0.72 ? 4 :
        progress >= 0.54 ? 3 :
        progress >= 0.35 ? 2 : 1;
      if (targetRampTier > currentTier && hits >= 8 && acc >= 0.75 && streak >= 4) {
        const spliceCut = waitMode ? currentTime + 0.15 : currentTime + lookaheadSec + 0.05;
        const kept = notes.filter((n) => n.t <= spliceCut);
        const future = cloneTierNotes(chart, targetRampTier, handMode).filter((n) => n.t > spliceCut);
        notes = [...kept, ...future];
        currentTier = targetRampTier;
        lastTierChange = { tier: targetRampTier, at: currentTime };
        return;
      }
    }

    if (waitMode) return;
    if (currentTime - lastDynCheckTime < 15.0) return;
    lastDynCheckTime = currentTime;
    const windowStart = currentTime - 15.0;
    const windowEvts = recentEvents.filter((e) => e.t >= windowStart);
    if (windowEvts.length < 6) return;
    const hits = windowEvts.filter((e) => e.ok).length;
    const ratio = hits / windowEvts.length;
    if (ratio >= 0.80 && currentTier < 5) {
      spliceFutureTier(currentTier + 1);
    } else if (ratio <= 0.45 && currentTier > 1) {
      spliceFutureTier(currentTier - 1);
    }
  }

  function tick(dtSec) {
    if (finished) return getState();
    const rawDt = Math.max(0, Number(dtSec) || 0);
    effectiveSpeed = speed;
    const step = rawDt * speed;

    if (waitMode) {
      const nextPending = notes.find((n) => n.status === 'pending');
      if (nextPending && currentTime + step >= nextPending.t) {
        currentTime = nextPending.t;
        waitingForKeys = true;
      } else {
        waitingForKeys = false;
        currentTime += step;
      }
      maybeEvaluateDynamicDifficulty();
    } else {
      waitingForKeys = false;
      currentTime += step;
      // Mark expired unhit notes as Miss
      for (let i = 0; i < notes.length; i += 1) {
        const n = notes[i];
        if (n.status === 'pending' && currentTime - n.t > GOOD_WIN) {
          n.status = 'missed';
          missCount += 1;
          streak = 0;
          lastJudgement = { judgement: 'Miss', midi: n.midi, at: currentTime };
          recentEvents.push({ t: currentTime, ok: false });
          barMisses.set(n.bar, (barMisses.get(n.bar) || 0) + 1);
        }
      }
      maybeEvaluateDynamicDifficulty();
    }

    if (abLoop && currentTime >= abLoop.endSec) {
      currentTime = abLoop.startSec;
      loopWrapCount += 1;
      for (const n of notes) {
        if (n.t >= abLoop.startSec - 0.1 && n.t <= abLoop.endSec + 0.1) {
          n.status = 'pending';
        }
      }
    } else if (currentTime >= duration) {
      // Mark any remaining notes as missed if past duration
      for (const n of notes) {
        if (n.status === 'pending' && !waitMode) {
          n.status = 'missed';
          missCount += 1;
        }
      }
      finished = true;
    }

    return getState();
  }

  function handleNoteOn(midi, velocity = 96, eventTimeSec = currentTime) {
    heldNotes.add(midi);
    const t = typeof eventTimeSec === 'number' ? eventTimeSec : currentTime;

    // Candidate matching
    let match = null;
    let bestAbsErr = Infinity;

    if (waitMode) {
      const wg = getActiveWaitGroup();
      const candidates = wg.length > 0
        ? wg
        : (() => {
            const np = notes.find((n) => n.status === 'pending');
            return np ? notes.filter((n) => n.status === 'pending' && Math.abs(n.t - np.t) <= 0.05) : [];
          })();
      // Exact MIDI match first; fallback to same pitch class (handles LUMI hardware octave shift cleanly!)
      match =
        candidates.find((n) => n.midi === midi) ||
        candidates.find((n) => ((n.midi - midi) % 12 + 12) % 12 === 0) ||
        null;
      if (match) {
        hasStarted = true;
        bestAbsErr = 0.015;
        effectiveSpeed = speed;
        // Advance clock cleanly to the played note so Wait Mode resumes immediately at full normal speed!
        if (match.t > currentTime) currentTime = match.t;
      }
    } else {
      for (let i = 0; i < notes.length; i += 1) {
        const n = notes[i];
        if (n.status !== 'pending') continue;
        if (n.t - t > GOOD_WIN) break;
        const exact = n.midi === midi;
        // Tier 1-2: forgive octave shifts across the two bound LUMIs if pitch class matches cleanly!
        const samePitchClass = currentTier <= 2 && (((n.midi - midi) % 12 + 12) % 12 === 0);
        if (!exact && !samePitchClass) continue;
        const err = Math.abs(t - n.t);
        const effErr = exact ? err : err + 0.015;
        if (err <= GOOD_WIN && effErr < bestAbsErr) {
          bestAbsErr = effErr;
          match = n;
        }
      }
    }

    if (match) {
      match.status = 'hit';
      const signedErrMs = Math.round((t - match.t) * 1000);
      match.hitErrorMs = signedErrMs;
      match.hitVel = velocity;

      let judgement = 'Good';
      let pts = 60;
      if (bestAbsErr <= PERFECT_WIN) {
        judgement = 'Perfect';
        pts = 100;
        perfectCount += 1;
      } else if (bestAbsErr <= GREAT_WIN) {
        judgement = 'Great';
        pts = 85;
        greatCount += 1;
      } else {
        goodCount += 1;
      }

      streak += 1;
      if (streak > maxStreak) maxStreak = streak;
      scorePoints += pts + Math.min(40, streak * 2);
      handErrorsMs[match.hand].push(signedErrMs);
      hitVelocities.push(velocity);
      recentEvents.push({ t: currentTime, ok: true });
      lastJudgement = { judgement, midi, signedErrMs, at: currentTime };

      if (waitMode) {
        const remaining = getActiveWaitGroup();
        waitingForKeys = remaining.length > 0;
        // Gently nudge clock past the just-completed beat so the next beat flows right in immediately!
        if (!waitingForKeys) {
          currentTime = Math.max(currentTime, match.t + 0.01);
        }
      }
      return { hit: true, judgement, penalized: false, signedErrMs, midi, matchedMidi: match.midi };
    }

    // No target note matched -> Tier 1-2 forgives gentle adjacent neighbor brush
    const isSoftNeighborBrush =
      currentTier <= 2 &&
      velocity < 65 &&
      notes.some(
        (n) => Math.abs(n.t - t) <= 0.35 && Math.abs(n.midi - midi) <= 1
      );

    if (isSoftNeighborBrush) {
      return { hit: false, judgement: 'Brush', penalized: false, midi };
    }

    if (currentTier >= 3) {
      wrongNotes += 1;
      lastJudgement = { judgement: 'Wrong', midi, at: currentTime };
      return { hit: false, judgement: 'Wrong', penalized: true, midi };
    }

    return { hit: false, judgement: 'Extra', penalized: false, midi };
  }

  function handleNoteOff(midi) {
    // Early release on sustained notes never breaks combo (per spec)
    heldNotes.delete(midi);
  }

  function getUpcomingNotes(windowSec = lookaheadSec) {
    return notes.filter((n) => n.t >= currentTime - 0.4 && n.t <= currentTime + windowSec);
  }

  function getHardest8BarsRange() {
    let worstBar = 0;
    let worstCount = -1;
    for (const [bar, count] of barMisses.entries()) {
      if (count > worstCount) {
        worstCount = count;
        worstBar = bar;
      }
    }
    const barSec = (60 / Math.max(55, chart?.bpm || 100)) * 4;
    const startSec = Math.max(0, Math.floor(worstBar / 4) * 4 * barSec);
    const endSec = Math.min(duration, startSec + 8 * barSec);
    return { startSec, endSec, worstBar };
  }

  function computeMetrics(cameraHandFormScore = 88, includeUnplayed = false) {
    const remainingPending = includeUnplayed ? notes.filter((n) => n.status === 'pending').length : 0;
    const totalJudged = perfectCount + greatCount + goodCount + missCount + remainingPending;
    const hits = perfectCount + greatCount + goodCount;
    const rawAcc = totalJudged > 0 ? (hits / totalJudged) * 100 : 0;
    const weightedAcc =
      totalJudged > 0
        ? ((perfectCount * 1.0 + greatCount * 0.88 + goodCount * 0.7) / totalJudged) * 100
        : 0;
    const penalty = Math.min(35, wrongNotes * 2.0);
    const masteryScore = Math.max(0, Math.min(100, Number((weightedAcc - penalty).toFixed(1))));

    const allErrs = [...handErrorsMs.L, ...handErrorsMs.R].map(Math.abs);
    const meanAbsErr = allErrs.length ? allErrs.reduce((a, b) => a + b, 0) / allErrs.length : 90;
    const timingSync = Math.max(0, Math.min(100, Math.round(100 - meanAbsErr * 0.55)));
    const chordAccuracy = Math.max(0, Math.min(100, Math.round(rawAcc - penalty * 0.6)));

    let velocityEvenness = 82;
    if (hitVelocities.length >= 4) {
      const meanV = hitVelocities.reduce((a, b) => a + b, 0) / hitVelocities.length;
      const variance = hitVelocities.reduce((acc, v) => acc + (v - meanV) ** 2, 0) / hitVelocities.length;
      velocityEvenness = Math.max(35, Math.min(100, Math.round(100 - Math.sqrt(variance) * 1.4)));
    }

    const activeFaults = [];
    const cleanHabits = [];
    const signedAll = [...handErrorsMs.L, ...handErrorsMs.R];
    const meanSigned = signedAll.length ? signedAll.reduce((a, b) => a + b, 0) / signedAll.length : 0;
    if (meanSigned < -35) activeFaults.push('tempo_rushing_passage');
    else cleanHabits.push('tempo_rushing_passage');

    if (meanSigned > 35) activeFaults.push('tempo_dragging_passage');
    else cleanHabits.push('tempo_dragging_passage');

    if (chordAccuracy < 72) activeFaults.push('polyphonic_chord_miss');
    else cleanHabits.push('polyphonic_chord_miss');

    if (velocityEvenness < 68) activeFaults.push('velocity_uneven_scale');
    else cleanHabits.push('velocity_uneven_scale');

    return {
      accuracyPct: Number(rawAcc.toFixed(1)),
      masteryScore,
      timingSync,
      chordAccuracy,
      velocityEvenness,
      handForm: Math.round(cameraHandFormScore),
      activeFaults,
      cleanHabits,
    };
  }

  function finalizeResult(cameraOverlay = null) {
    finished = true;
    const handForm = cameraOverlay?.handForm ?? 88;
    const metrics = computeMetrics(handForm, true);
    const mergedFaults = Array.from(new Set([...metrics.activeFaults, ...(cameraOverlay?.activeFaults || [])]));
    const mergedClean = Array.from(new Set([...metrics.cleanHabits, ...(cameraOverlay?.cleanHabits || [])])).filter(
      (h) => !mergedFaults.includes(h)
    );
    const grade = scoreToGrade(metrics.masteryScore);
    return {
      finished: true,
      songId: chart?.songId || 'unknown',
      isOperaBoss,
      tier: currentTier,
      score: metrics.masteryScore,
      scorePoints,
      grade,
      operaBossCleared: Boolean(isOperaBoss && gradeAtLeast(grade, 'B')),
      accuracyPct: metrics.accuracyPct,
      streak,
      maxStreak,
      counts: { perfect: perfectCount, great: greatCount, good: goodCount, miss: missCount, wrong: wrongNotes },
      coachMeters: {
        timingSync: metrics.timingSync,
        chordAccuracy: metrics.chordAccuracy,
        velocityEvenness: metrics.velocityEvenness,
        handForm: metrics.handForm,
      },
      activeFaults: mergedFaults,
      cleanHabits: mergedClean,
      hardest8Bars: getHardest8BarsRange(),
    };
  }

  function getState() {
    const totalJudged = perfectCount + greatCount + goodCount + missCount;
    const hits = perfectCount + greatCount + goodCount;
    const accuracyPct = totalJudged > 0 ? Math.round((hits / totalJudged) * 100) : 100;
    // In Wait Mode: play smoothly whenever NOT waiting on a key (including the clean intro glide into Note 1 AND outro after the final note!)
    const shouldPlayBacking = waitMode ? (!waitingForKeys && !finished) : !finished;
    return {
      currentTime,
      duration,
      progress: Math.max(0, Math.min(1, currentTime / duration)),
      currentTier,
      dynamicDifficulty,
      waitMode,
      waitingForKeys,
      effectiveSpeed: waitMode ? effectiveSpeed : speed,
      shouldPlayBacking,
      finished,
      scorePoints,
      streak,
      maxStreak,
      accuracyPct,
      wrongNotes,
      lastJudgement,
      lastTierChange,
      litTargetKeys: computeLitTargetKeys(),
      heldNotes: new Set(heldNotes),
      abLoop: abLoop ? { ...abLoop } : null,
      loopWrapCount,
    };
  }

  function syncClock(audioTimeSec) {
    if (finished || waitMode) return false;
    if (typeof audioTimeSec === 'number' && Number.isFinite(audioTimeSec) && audioTimeSec > 0) {
      const drift = audioTimeSec - currentTime;
      if (Math.abs(drift) > 0.015 && Math.abs(drift) < 2.0) {
        currentTime = audioTimeSec;
        return true;
      }
    }
    return false;
  }

  return {
    tick,
    syncClock,
    setWaitMode(enabled) {
      waitMode = Boolean(enabled);
      if (waitMode) {
        // Clear any stale notes strictly behind the current playhead so Wait Mode never freezes on old off-screen notes!
        for (const n of notes) {
          if (n.status === 'pending' && n.t < currentTime - 0.35) {
            n.status = 'missed';
          }
        }
      } else {
        waitingForKeys = false;
      }
    },
    setDynamicDifficulty(enabled) {
      dynamicDifficulty = Boolean(enabled);
    },
    setTier(newTier) {
      const clamped = Math.max(1, Math.min(5, Number(newTier) || 1));
      if (clamped === currentTier) return false;
      const spliceCutoff = waitMode ? currentTime + 0.05 : currentTime + 0.25;
      const kept = notes.filter((n) => n.t <= spliceCutoff);
      const future = cloneTierNotes(chart, clamped, handMode).filter((n) => n.t > spliceCutoff);
      notes = [...kept, ...future];
      if (waitMode) {
        for (const n of notes) {
          if (n.status === 'pending' && n.t < currentTime - 0.15) n.status = 'missed';
        }
      }
      currentTier = clamped;
      lastTierChange = { tier: clamped, at: currentTime };
      return true;
    },
    setAbLoop(range) {
      if (!range) {
        abLoop = null;
        return;
      }
      const startSec = Math.max(0, Number(range.startSec) || 0);
      const endSec = Math.min(duration, Math.max(startSec + 2, Number(range.endSec) || duration));
      abLoop = { startSec, endSec };
      currentTime = startSec;
      waitingForKeys = false;
      finished = false;
      for (const n of notes) {
        if (n.t < startSec - 0.1) {
          // Ensure Wait Mode inside a looped section NEVER gets stuck on earlier Intro/Verse notes!
          if (n.status === 'pending') n.status = 'missed';
        } else if (n.t <= endSec + 0.1) {
          n.status = 'pending';
        }
      }
    },
    setSpeed(newSpeed) {
      speed = Math.max(0.5, Math.min(1.5, Number(newSpeed) || 1.0));
      effectiveSpeed = speed;
    },
    handleNoteOn,
    handleNoteOff,
    getState,
    getUpcomingNotes,
    getHardest8BarsRange,
    finalizeResult,
  };
}
