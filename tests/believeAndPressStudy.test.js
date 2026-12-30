import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { diagnosePressHistory } from '../src/coach/pressAnalyzer.js';
import { BELIEVE_LESSONS, getBelieveLessonSongAndChart } from '../src/game/believeLessons.js';
import { buildSongSections, extractSectionHookPattern } from '../src/ui/sectionLoopMap.js';

describe('Press Study Diagnostic Coach', () => {
  it('diagnoses rushing and prescribes Metronome Lock drill', () => {
    const rushingEvents = Array.from({ length: 10 }, (_, i) => ({
      midi: 64 + (i % 4),
      hand: 'R',
      hit: true,
      signedErrMs: -78,
      velocity: 92,
    }));
    const diag = diagnosePressHistory(rushingEvents);
    expect(diag.primaryIssue.id).toBe('rushing');
    expect(diag.primaryIssue.prescription.metronome).toBe(true);
    expect(diag.primaryIssue.prescription.lessonId).toBe('believe-metronome-groove');
    expect(diag.timingLabel).toContain('Rushing');
  });

  it('diagnoses dragging and prescribes Wait Mode + Metronome', () => {
    const draggingEvents = Array.from({ length: 8 }, () => ({
      midi: 62,
      hand: 'R',
      hit: true,
      signedErrMs: 92,
      velocity: 90,
    }));
    const diag = diagnosePressHistory(draggingEvents);
    expect(diag.primaryIssue.id).toBe('dragging');
    expect(diag.primaryIssue.prescription.waitMode).toBe(true);
    expect(diag.primaryIssue.prescription.metronome).toBe(true);
  });

  it('diagnoses weak left hand and prescribes Left Hand Only drill', () => {
    const events = [
      ...Array.from({ length: 8 }, () => ({ midi: 64, hand: 'R', hit: true, signedErrMs: 5, velocity: 90 })),
      ...Array.from({ length: 6 }, (_, i) => ({ midi: 50, hand: 'L', hit: i < 2, signedErrMs: i < 2 ? 10 : null, velocity: 88 })),
    ];
    const diag = diagnosePressHistory(events);
    expect(diag.primaryIssue.id).toBe('weak_left');
    expect(diag.primaryIssue.prescription.handMode).toBe('L');
    expect(diag.leftAcc).toBeLessThan(50);
    expect(diag.rightAcc).toBe(100);
  });
});

describe('Believe Academy Mini-Lessons', () => {
  it('builds valid 5-tier charts for all 5 Believe lessons within LUMI playable range', () => {
    expect(BELIEVE_LESSONS.length).toBeGreaterThanOrEqual(5);
    for (const lesson of BELIEVE_LESSONS) {
      const { songMeta, chart } = getBelieveLessonSongAndChart(lesson.id);
      expect(songMeta.isBelieveLesson).toBe(true);
      expect(songMeta.patternCards.length).toBeGreaterThanOrEqual(2);
      expect(chart.tiers['1'].length).toBeGreaterThan(8);
      expect(chart.tiers['2'].length).toBeGreaterThan(chart.tiers['1'].length);
      for (const n of chart.tiers['2']) {
        expect(n.midi).toBeGreaterThanOrEqual(48);
        expect(n.midi).toBeLessThanOrEqual(95);
      }
    }
  });
});

describe('Catchiest Hook ("Parte Mas Contagiosa") & Fabrice Pattern Extractor', () => {
  it('detects one Catchiest Hook section and extracts numbered finger steps + bass walk', () => {
    // Build a realistic song with repeating chorus hook (E4-D#4-E4-B3 repeated) + bass walk
    const t1 = [];
    const t2 = [];
    const hookNotes = [64, 63, 64, 59];
    const bassNotes = [59, 54, 56, 52]; // B, F#, G#, E
    for (let sec = 0; sec < 120; sec += 1) {
      const midi = hookNotes[sec % 4];
      t1.push({ t: sec + 0.2, dur: 0.4, midi, hand: 'R', vel: 92 });
      t2.push({ t: sec + 0.2, dur: 0.4, midi, hand: 'R', vel: 92 });
      if (sec % 4 === 0) {
        t2.push({ t: sec + 0.2, dur: 1.5, midi: bassNotes[(sec / 4) % 4], hand: 'L', vel: 80 });
      }
    }
    const chart = { bpm: 94, duration: 120, tiers: { '1': t1, '2': t2, '3': t2 } };
    const sections = buildSongSections(chart);
    const hooks = sections.filter((s) => s.isCatchiestHook);
    expect(hooks.length).toBe(1);
    expect(hooks[0].label).toContain('Chorus');
    expect(hooks[0].hookPattern.fingerSteps.length).toBe(4);
    expect(hooks[0].hookPattern.repeats).toBeGreaterThanOrEqual(2);
    expect(hooks[0].hookPattern.bassWalk.length).toBeGreaterThanOrEqual(2);

    const direct = extractSectionHookPattern(t1.slice(0, 24), t2.slice(0, 32));
    expect(direct.fingerSteps.length).toBe(4);
    expect(direct.noteSteps.length).toBe(4);
    expect(direct.bassWalk).toContain('B');
  });

  it('honors chart.catchyHook exact startSec/endSec and exposes its song-chord bassWalk & fingerSteps', () => {
    const chartPath = path.resolve(
      process.cwd(),
      'public/data/charts/pd-canon-in-d-template.json'
    );
    const sampleChart = JSON.parse(fs.readFileSync(chartPath, 'utf8'));

    expect(sampleChart.catchyHook).toBeDefined();
    expect(sampleChart.catchyHook.startSec).toBe(0);
    expect(sampleChart.catchyHook.endSec).toBeGreaterThan(8);

    const sections = buildSongSections(sampleChart);
    const hooks = sections.filter((s) => s.isCatchiestHook);
    expect(hooks.length).toBe(1);

    const hook = hooks[0];
    expect(hook.startSec).toBe(sampleChart.catchyHook.startSec);
    expect(hook.endSec).toBe(sampleChart.catchyHook.endSec);
    expect(hook.hookPattern.bassWalk).toEqual(sampleChart.catchyHook.bassWalk);
    expect(hook.hookPattern.bassWalk.length).toBeGreaterThanOrEqual(4);
    expect(hook.hookPattern.fingerSteps).toEqual(sampleChart.catchyHook.fingerSteps);
    expect(hook.hookPattern.fingerSteps.length).toBeGreaterThanOrEqual(4);
  });
});
