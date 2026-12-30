/**
 * Live Press Study & Diagnostic Coach.
 * Studies EVERY key press (timing offset, Left vs Right hand balance, chord sync, velocity control)
 * and automatically builds a targeted Training Prescription (Metronome, Slowdown, Single-Hand Isolation,
 * Wait Mode, or Believe Mini-Lesson) to fix the exact issue!
 */

const STORAGE_KEY = 'shiosaki_keys_press_study_v1';

export function diagnosePressHistory(events = []) {
  const hits = events.filter((e) => e.hit);
  const misses = events.filter((e) => !e.hit);
  const total = events.length;

  const signedErrs = hits.map((h) => h.signedErrMs).filter((x) => typeof x === 'number' && Number.isFinite(x));
  const meanSignedMs = signedErrs.length
    ? Math.round(signedErrs.reduce((a, b) => a + b, 0) / signedErrs.length)
    : 0;
  const meanAbsMs = signedErrs.length
    ? Math.round(signedErrs.reduce((a, b) => a + Math.abs(b), 0) / signedErrs.length)
    : 0;

  const leftAll = events.filter((e) => e.hand === 'L');
  const rightAll = events.filter((e) => e.hand === 'R');
  const leftAcc = leftAll.length ? Math.round((leftAll.filter((e) => e.hit).length / leftAll.length) * 100) : 100;
  const rightAcc = rightAll.length ? Math.round((rightAll.filter((e) => e.hit).length / rightAll.length) * 100) : 100;

  const vels = hits.map((h) => h.velocity).filter((v) => typeof v === 'number');
  let velSpread = 0;
  if (vels.length >= 4) {
    const avg = vels.reduce((a, b) => a + b, 0) / vels.length;
    velSpread = Math.round(Math.sqrt(vels.reduce((a, v) => a + (v - avg) ** 2, 0) / vels.length));
  }

  const accuracyPct = total > 0 ? Math.round((hits.length / total) * 100) : 100;

  // Determine #1 root issue & build exact actionable training prescription
  const issues = [];

  if (signedErrs.length >= 5 && meanSignedMs < -45) {
    issues.push({
      id: 'rushing',
      severity: Math.abs(meanSignedMs),
      icon: '⏱️',
      title: `Playing Too Fast (Rushing by ${Math.abs(meanSignedMs)}ms)`,
      explanation: 'Your fingers are landing ahead of the beat. Locking onto a steady woodblock click cures rushing fast.',
      ctaLabel: '🥁 Start Metronome Lock Drill (75% Speed)',
      prescription: {
        lessonId: 'believe-metronome-groove',
        metronome: true,
        speed: 0.75,
        waitMode: false,
        handMode: 'R',
        tier: 1,
      },
    });
  } else if (signedErrs.length >= 5 && meanSignedMs > 55) {
    issues.push({
      id: 'dragging',
      severity: Math.abs(meanSignedMs),
      icon: '🐢',
      title: `Arriving Slightly Late (Dragging by +${meanSignedMs}ms)`,
      explanation: 'You are finding the right key a split-second after the beat. Wait Mode + Metronome builds instant muscle memory.',
      ctaLabel: '⏸ Start Wait-Mode + Metronome Drill',
      prescription: {
        lessonId: 'believe-cinema-hack',
        metronome: true,
        speed: 0.75,
        waitMode: true,
        handMode: 'R',
        tier: 1,
      },
    });
  }

  if (leftAll.length >= 4 && leftAcc < 72 && leftAcc + 12 < rightAcc) {
    issues.push({
      id: 'weak_left',
      severity: 95 - leftAcc,
      icon: '👈',
      title: `Left Hand Needs Independence (${leftAcc}% vs Right ${rightAcc}%)`,
      explanation: 'Isolating Left Hand Only for 60 seconds makes 2-hand songs feel effortless right after.',
      ctaLabel: '👈 Practice Left-Hand Bass Walk Lesson',
      prescription: {
        lessonId: 'believe-cinema-hack',
        metronome: true,
        speed: 0.85,
        waitMode: true,
        handMode: 'L',
        tier: 2,
      },
    });
  }

  if (total >= 8 && accuracyPct < 68) {
    issues.push({
      id: 'key_finding',
      severity: 100 - accuracyPct,
      icon: '🎯',
      title: `Key-Finding Needs a Slower Step (${accuracyPct}% hits)`,
      explanation: 'Start with a super-easy 5-finger single-hand Believe lesson in Wait Mode so every press builds confidence.',
      ctaLabel: '✨ Launch Easy 5-Finger Believe Lesson',
      prescription: {
        lessonId: 'believe-ode-to-joy',
        metronome: false,
        speed: 0.75,
        waitMode: true,
        handMode: 'R',
        tier: 1,
      },
    });
  }

  if (velSpread > 24) {
    issues.push({
      id: 'touch_control',
      severity: velSpread,
      icon: '🎹',
      title: `Uneven Key Pressure (Touch Spread ±${velSpread})`,
      explanation: 'Some keys are pressed much harder than others. Slow 4-chord pulse drills even out all 5 fingers.',
      ctaLabel: '🎹 Practice Smooth 4-Chord Touch Control',
      prescription: {
        lessonId: 'believe-4chord-pop',
        metronome: true,
        speed: 0.85,
        waitMode: false,
        handMode: 'both',
        tier: 2,
      },
    });
  }

  issues.sort((a, b) => b.severity - a.severity);

  const primary = issues[0] || {
    id: 'ready_to_level_up',
    severity: 0,
    icon: '🌟',
    title: total >= 5 ? 'Great Control — Ready to Bridge to Two Hands!' : 'Play Any Song or Lesson for Live Press Study',
    explanation: total >= 5
      ? 'Your timing and accuracy look solid! Try bridging single-hand melodies into full 2-hand accompaniment.'
      : 'As you play on your LUMI Keys, we study your timing, hand balance, and touch to build personalized mini-drills.',
    ctaLabel: '🌉 Launch 1-Hand → 2-Hand Cinema Bridge',
    prescription: {
      lessonId: 'believe-cinema-hack',
      metronome: true,
      speed: 1.0,
      waitMode: true,
      handMode: 'both',
      tier: 2,
    },
  };

  return {
    totalPresses: total,
    accuracyPct,
    meanSignedMs,
    meanAbsMs,
    leftAcc,
    rightAcc,
    velSpread,
    timingLabel:
      signedErrs.length < 4 ? 'Gathering presses...' :
      meanSignedMs < -45 ? `Rushing (${meanSignedMs}ms)` :
      meanSignedMs > 55 ? `Dragging (+${meanSignedMs}ms)` :
      'Locked on the Beat ✓',
    primaryIssue: primary,
    allIssues: issues,
  };
}

export function createPressStudyTracker() {
  let events = [];

  try {
    if (typeof localStorage !== 'undefined') {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      if (Array.isArray(saved)) events = saved.slice(-160);
    }
  } catch { /* ignore */ }

  function save() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(events.slice(-160)));
      }
    } catch { /* ignore */ }
  }

  return {
    recordPress({ midi, hand, hit, signedErrMs = null, velocity = 96, judgement = '' }) {
      events.push({
        t: Date.now(),
        midi,
        hand: hand || (midi < 60 ? 'L' : 'R'),
        hit: Boolean(hit),
        signedErrMs,
        velocity,
        judgement,
      });
      if (events.length > 160) events = events.slice(-160);
      save();
    },
    getDiagnosis() {
      return diagnosePressHistory(events);
    },
    clear() {
      events = [];
      save();
    },
  };
}
