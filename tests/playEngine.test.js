import { describe, it, expect } from 'vitest';
import { createPlaySession } from '../src/game/playEngine.js';
import { createSetlistController } from '../src/game/setlist.js';

function makeTestChart() {
  const tier1 = [];
  const tier2 = [];
  const tier3 = [];
  for (let i = 0; i < 40; i += 1) {
    const t = 1.0 + i * 0.5;
    const bar = Math.floor(i / 4);
    tier1.push({ t, dur: 0.45, midi: 60 + (i % 5), hand: 'R', vel: 90, bar });
    tier2.push({ t, dur: 0.45, midi: 60 + (i % 5), hand: 'R', vel: 90, bar });
    if (i % 2 === 0) tier2.push({ t, dur: 0.8, midi: 48, hand: 'L', vel: 80, bar });
    tier3.push({ t, dur: 0.45, midi: 60 + (i % 5), hand: 'R', vel: 95, bar });
    tier3.push({ t, dur: 0.45, midi: 64 + (i % 5), hand: 'R', vel: 90, bar });
    tier3.push({ t, dur: 0.8, midi: 48, hand: 'L', vel: 82, bar });
  }
  return {
    songId: 'test_song',
    bpm: 120,
    duration: 22.0,
    key: 'C major',
    tiers: { '1': tier1, '2': tier2, '3': tier3, '4': tier3, '5': tier3 },
  };
}

describe('Task 5: Gameplay Engine, Wait Mode, Dynamic Auto-Difficulty & Setlists', () => {
  it('classifies Perfect/Great/Good/Miss hit windows and never breaks combo on early sustain release', () => {
    const session = createPlaySession(makeTestChart(), { tier: 1, waitMode: false, dynamicDifficulty: false });
    // Advance to 1.02s (20ms after first note at 1.0s -> Perfect)
    session.tick(1.02);
    const hit1 = session.handleNoteOn(60, 95, 1.02);
    expect(hit1.judgement).toBe('Perfect');
    expect(session.getState().streak).toBe(1);

    // Release early at 1.15s (note dur is 0.45s) -> must NOT break combo
    session.handleNoteOff(60, 1.15);
    expect(session.getState().streak).toBe(1);

    // Advance to 1.68s (180ms after 1.5s note -> Great)
    session.tick(0.66);
    const hit2 = session.handleNoteOn(61, 90, 1.68);
    expect(hit2.judgement).toBe('Great');
    expect(session.getState().streak).toBe(2);
  });

  it('forgives accidental neighbor brush in Tier 1-2 but penalizes wrong notes in Tier 3-5', () => {
    const s1 = createPlaySession(makeTestChart(), { tier: 1, waitMode: false, dynamicDifficulty: false });
    s1.tick(1.0);
    s1.handleNoteOn(60, 90, 1.0); // hit target
    const brush = s1.handleNoteOn(61, 40, 1.05); // accidental adjacent brush
    expect(brush.penalized).toBe(false);
    expect(s1.getState().streak).toBe(1);

    const s3 = createPlaySession(makeTestChart(), { tier: 3, waitMode: false, dynamicDifficulty: false });
    s3.tick(1.0);
    s3.handleNoteOn(60, 90, 1.0);
    const wrong = s3.handleNoteOn(77, 100, 1.05); // deliberate far wrong note
    expect(wrong.penalized).toBe(true);
    expect(s3.getState().wrongNotes).toBe(1);
  });

  it('pauses the song clock in Wait Mode until every required note in the active chord is pressed', () => {
    const session = createPlaySession(makeTestChart(), { tier: 2, waitMode: true, dynamicDifficulty: false });
    // First chord at t=1.0 has R:60 and L:48
    session.tick(1.3);
    let st = session.getState();
    expect(st.waitingForKeys).toBe(true);
    expect(st.currentTime).toBeCloseTo(1.0, 2);
    expect(st.litTargetKeys.has(60)).toBe(true);
    expect(st.litTargetKeys.has(48)).toBe(true);

    // Press only right hand -> still waiting for left hand 48
    session.handleNoteOn(60, 90, 1.0);
    expect(session.getState().waitingForKeys).toBe(true);

    // Press left hand 48 -> unlocks and resumes!
    session.handleNoteOn(48, 85, 1.0);
    expect(session.getState().waitingForKeys).toBe(false);
    session.tick(0.2);
    expect(session.getState().currentTime).toBeGreaterThan(1.05);
  });

  it('splices ONLY future notes beyond lookahead when Dynamic Auto-Difficulty steps up (Review Focus #3)', () => {
    const session = createPlaySession(makeTestChart(), {
      tier: 1,
      waitMode: false,
      dynamicDifficulty: true,
      progressiveRamp: false,
      lookaheadSec: 2.5,
    });
    // Play cleanly until Dynamic Auto-Difficulty steps up (1 -> 2)
    let t = 0;
    let steppedAt = null;
    for (let i = 0; i < 35; i += 1) {
      const targetT = 1.0 + i * 0.5;
      session.tick(targetT - t);
      t = targetT;
      session.handleNoteOn(60 + (i % 5), 95, t);
      if (session.getState().currentTier === 2) {
        steppedAt = t;
        break;
      }
    }
    const st = session.getState();
    expect(steppedAt).not.toBeNull();
    expect(st.currentTier).toBe(2);
    expect(st.streak).toBeGreaterThanOrEqual(28);
    // At the exact splice moment, visible notes inside lookahead must contain 0 newly spliced L notes
    const upcoming = session.getUpcomingNotes(2.5);
    expect(upcoming.length).toBeGreaterThan(0);
    const splicedLeft = upcoming.filter((n) => n.hand === 'L');
    expect(splicedLeft).toHaveLength(0);
  });

  it('never fails out mid-song and grades Opera Boss Clear at >= B', () => {
    const session = createPlaySession(makeTestChart(), {
      tier: 1,
      waitMode: false,
      dynamicDifficulty: false,
      isOperaBoss: true,
    });
    // Miss everything and finish song -> still completes with F, never crashes or aborts
    session.tick(25.0);
    const failRes = session.finalizeResult();
    expect(failRes.finished).toBe(true);
    expect(failRes.grade).toBe('F');
    expect(failRes.operaBossCleared).toBe(false);
  });

  it('does NOT award SSS+ or Opera Seal when finishing early after 1 note (Critical #3)', () => {
    const session = createPlaySession(makeTestChart(), {
      tier: 1,
      waitMode: true,
      dynamicDifficulty: false,
      isOperaBoss: true,
    });
    session.tick(1.2);
    session.handleNoteOn(60, 100, 1.0);
    const res = session.finalizeResult();
    expect(res.grade).toBe('F');
    expect(res.operaBossCleared).toBe(false);
    expect(res.accuracyPct).toBeLessThan(15);
  });

  it('accepts octave-shifted Wait Mode presses (e.g., Eb3/Eb5 matching Eb4) and updates toggles in-place without wiping streak', () => {
    const chart = {
      songId: 'eb_test',
      bpm: 100,
      duration: 15,
      key: 'C minor',
      tiers: {
        '1': [
          { t: 5.0, dur: 0.5, midi: 63, hand: 'R', vel: 90, bar: 2 }, // Eb4!
          { t: 5.6, dur: 0.5, midi: 67, hand: 'R', vel: 90, bar: 2 },
        ],
      },
    };
    const session = createPlaySession(chart, { tier: 1, waitMode: true, dynamicDifficulty: false });
    // Auto-skips quiet intro gap so player isn't stuck staring at an unlit keyboard
    expect(session.getState().currentTime).toBeGreaterThanOrEqual(4.0);
    session.tick(1.2);
    expect(session.getState().waitingForKeys).toBe(true);
    expect(session.getState().litTargetKeys.has(63)).toBe(true);

    // Pressing Eb3 (51) on an octave-shifted LUMI unlocks Eb4 (63) in Wait Mode!
    const hit = session.handleNoteOn(51, 96);
    expect(hit.hit).toBe(true);
    expect(session.getState().waitingForKeys).toBe(false);
    expect(session.getState().streak).toBe(1);

    // Toggling Wait Mode mid-song keeps score and streak intact
    session.setWaitMode(false);
    expect(session.getState().waitMode).toBe(false);
    expect(session.getState().streak).toBe(1);
  });

  it('ramps difficulty up with song progress over time even in Wait/Follow-Your-Pace mode and tracks player pressing speed', () => {
    const session = createPlaySession(makeTestChart(), {
      tier: 1,
      waitMode: true,
      dynamicDifficulty: true,
      progressiveRamp: true,
    });
    // Start of song: Tier 1, target key remains solidly lit while waiting
    session.tick(1.2);
    expect(session.getState().currentTier).toBe(1);
    expect(session.getState().litTargetKeys.has(60)).toBe(true);
    // Still lit after 3 seconds of waiting (never flashes once and vanishes!)
    session.tick(3.0);
    expect(session.getState().litTargetKeys.has(60)).toBe(true);

    // Play through notes at player's pace -> song progresses and difficulty increases over time!
    for (let i = 0; i < 20; i += 1) {
      const st = session.getState();
      const targets = Array.from(st.litTargetKeys.entries())
        .filter(([, info]) => info.state === 'wait' || info.state === 'now')
        .map(([m]) => m);
      targets.forEach((m) => session.handleNoteOn(m, 96));
      session.tick(0.55);
    }
    const after = session.getState();
    expect(after.currentTier).toBeGreaterThanOrEqual(2);
    expect(after.effectiveSpeed).toBe(1.0);
  });

  it('never drags Wait-Mode playback into slow-mo after long pauses and locks syncClock cleanly with zero drift', () => {
    const session = createPlaySession(makeTestChart(), { tier: 1, waitMode: true, dynamicDifficulty: false });
    session.tick(1.2);
    session.handleNoteOn(60, 96);
    // Simulate player pausing 4 seconds before the next key -> effectiveSpeed MUST stay 1.0!
    session.tick(4.0);
    session.handleNoteOn(61, 96);
    expect(session.getState().effectiveSpeed).toBe(1.0);

    // Switch to live mode -> syncClock immediately snaps currentTime & updates litTargetKeys
    session.setWaitMode(false);
    const synced = session.syncClock(2.45);
    expect(synced).toBe(true);
    expect(session.getState().currentTime).toBeCloseTo(2.45, 3);
    expect(session.getState().litTargetKeys.has(63)).toBe(true);
  });

  it('plays an entire song cleanly from start to finish in Wait Mode and switches tiers mid-song without freezing', () => {
    const chart = makeTestChart();
    const session = createPlaySession(chart, { tier: 1, waitMode: true, dynamicDifficulty: false });
    let guard = 0;
    while (!session.getState().finished && guard < 400) {
      guard += 1;
      const st = session.tick(0.15);
      if (st.waitingForKeys) {
        // Switch from T1 -> T2 halfway through and ensure it keeps flowing cleanly to the end!
        if (st.currentTime >= 1.5 && st.currentTier === 1) {
          session.setTier(2);
        }
        for (const midi of st.litTargetKeys.keys()) {
          session.handleNoteOn(midi, 96);
          session.handleNoteOff(midi);
        }
      }
    }
    const finalState = session.getState();
    expect(finalState.finished).toBe(true);
    expect(finalState.currentTier).toBe(2);
    expect(finalState.streak).toBeGreaterThanOrEqual(4);
  });

  it('enforces <= 20 setlist cap and carries streak across seamless Endless transitions', () => {
    const setlist = createSetlistController(20);
    for (let i = 0; i < 25; i += 1) setlist.add(`song_${i}`);
    expect(setlist.list()).toHaveLength(20);
    setlist.toggleEndless(true);
    const next = setlist.advance(42);
    expect(next.songId).toBe('song_1');
    expect(next.carriedStreak).toBe(42);
  });
});
