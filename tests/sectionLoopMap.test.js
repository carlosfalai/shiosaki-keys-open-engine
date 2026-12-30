import { describe, it, expect } from 'vitest';
import { buildSongSections } from '../src/ui/sectionLoopMap.js';
import { createPlaySession } from '../src/game/playEngine.js';

describe('Song Section & Hard-Parts Loop Map', () => {
  it('segments a song into clickable sections, flags Hard Parts & repeats, and loops cleanly via setAbLoop', () => {
    const notesT3 = [];
    // Sparse intro (0..20s), dense repeated chorus (20..40s & 60..80s), calm verse (40..60s)
    for (let t = 2; t < 20; t += 4) notesT3.push({ t, dur: 0.5, midi: 64, hand: 'R', vel: 80, bar: 0 });
    for (const offset of [20, 60]) {
      for (let dt = 0; dt < 18; dt += 0.6) {
        notesT3.push({ t: offset + dt, dur: 0.4, midi: 64, hand: 'R', vel: 95, bar: 5 });
        notesT3.push({ t: offset + dt, dur: 0.4, midi: 48, hand: 'L', vel: 85, bar: 5 });
        notesT3.push({ t: offset + dt, dur: 0.4, midi: 55, hand: 'L', vel: 85, bar: 5 });
      }
    }
    for (let t = 40; t < 60; t += 2.5) notesT3.push({ t, dur: 0.5, midi: 67, hand: 'R', vel: 80, bar: 10 });

    const chart = { songId: 'test-map', bpm: 100, duration: 90, tiers: { '1': notesT3.slice(0, 10), '3': notesT3 } };
    const sections = buildSongSections(chart);

    expect(sections.length).toBeGreaterThanOrEqual(4);
    expect(sections.some((s) => s.isHard)).toBe(true);
    expect(sections.some((s) => s.repeats >= 2)).toBe(true);

    // Verify dynamic setAbLoop jumps to section start and wraps cleanly at section end
    const session = createPlaySession(chart, { tier: 3, waitMode: false, dynamicDifficulty: false });
    const hardSec = sections.find((s) => s.isHard);
    session.setAbLoop({ startSec: hardSec.startSec, endSec: hardSec.endSec });
    expect(session.getState().currentTime).toBeCloseTo(hardSec.startSec, 2);

    const span = hardSec.endSec - hardSec.startSec;
    session.tick(span + 0.2);
    expect(session.getState().loopWrapCount).toBe(1);
    expect(session.getState().currentTime).toBeGreaterThanOrEqual(hardSec.startSec);
    expect(session.getState().currentTime).toBeLessThan(hardSec.endSec);
  });
});
