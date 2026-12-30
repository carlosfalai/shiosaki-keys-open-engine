import { describe, it, expect, vi } from 'vitest';
import { createPianoEngine } from '../src/audio/pianoEngine.js';
import { detectPitchMidi } from '../src/audio/micListener.js';
import { PIANO_VOICES } from '../src/game/constants.js';

function createMockAudioContext() {
  const createdOscillators = [];
  const makeGain = () => ({
    gain: {
      value: 1,
      setValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      cancelScheduledValues: vi.fn(),
    },
    connect: vi.fn(),
    disconnect: vi.fn(),
  });
  return {
    currentTime: 0,
    state: 'running',
    destination: {},
    resume: vi.fn(async () => {}),
    createGain: vi.fn(makeGain),
    createBiquadFilter: vi.fn(() => ({
      type: 'lowpass',
      frequency: { value: 2000, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      Q: { value: 1 },
      connect: vi.fn(),
    })),
    createOscillator: vi.fn(() => {
      const osc = {
        type: 'triangle',
        frequency: { value: 440, setValueAtTime: vi.fn() },
        detune: { value: 0 },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        disconnect: vi.fn(),
      };
      createdOscillators.push(osc);
      return osc;
    }),
    _oscillators: createdOscillators,
  };
}

describe('Task 4: 5-Voice Piano Synth, Wait Mode Ducking & Quiet Mic Listener', () => {
  it('caps polyphonic voices at <= 24 and switches cleanly across all 5 unlockable piano voices', () => {
    const ctx = createMockAudioContext();
    const engine = createPianoEngine({ audioContextFactory: () => ctx });

    for (const v of PIANO_VOICES) {
      expect(() => engine.setVoice(v.id)).not.toThrow();
    }

    for (let m = 36; m < 76; m += 1) {
      engine.noteOn(m, 100);
    }
    expect(engine.getActiveVoiceCount()).toBeLessThanOrEqual(24);

    engine.noteOff(60);
    engine.dispose();
  });

  it('ducks/mutes backing track cleanly in Wait Mode while keeping live piano audible', () => {
    const ctx = createMockAudioContext();
    const fakeAudio = {
      src: '',
      volume: 0.8,
      playbackRate: 1,
      currentTime: 0,
      paused: true,
      play: vi.fn(async () => { fakeAudio.paused = false; }),
      pause: vi.fn(() => { fakeAudio.paused = true; }),
      load: vi.fn(),
    };
    const engine = createPianoEngine({
      audioContextFactory: () => ctx,
      audioElementFactory: () => fakeAudio,
    });
    engine.loadBacking('/audio/test-track.mp3');
    engine.setBackingVolume(0.8);
    expect(fakeAudio.volume).toBeCloseTo(0.8, 2);

    engine.setWaitModeDuck(true);
    expect(fakeAudio.volume).toBeLessThanOrEqual(0.05);

    engine.setWaitModeDuck(false);
    expect(fakeAudio.volume).toBeCloseTo(0.8, 2);
    expect(fakeAudio.defaultPlaybackRate).toBe(1.0);
    expect(fakeAudio.playbackRate).toBe(1.0);
    expect(fakeAudio.preservesPitch).toBe(true);
  });

  it('keeps defaultPlaybackRate=1, preservesPitch=true, and applies exact playbackRate updates (>0.005)', async () => {
    const ctx = createMockAudioContext();
    const fakeAudio = {
      src: '',
      volume: 0.8,
      defaultPlaybackRate: 0.5,
      playbackRate: 0.98,
      preservesPitch: false,
      currentTime: 0,
      readyState: 2,
      paused: true,
      play: vi.fn(async () => { fakeAudio.paused = false; }),
      pause: vi.fn(() => { fakeAudio.paused = true; }),
      load: vi.fn(),
    };
    const engine = createPianoEngine({
      audioContextFactory: () => ctx,
      audioElementFactory: () => fakeAudio,
    });
    engine.loadBacking('/audio/test-track.mp3');
    expect(fakeAudio.defaultPlaybackRate).toBe(1.0);
    expect(fakeAudio.playbackRate).toBe(1.0);
    expect(fakeAudio.preservesPitch).toBe(true);

    fakeAudio.playbackRate = 0.99; // 0.01 drift (> 0.005)
    await engine.playBacking(0, 1.0);
    expect(fakeAudio.playbackRate).toBe(1.0);
    expect(engine.getPlaybackRate()).toBe(1.0);
  });

  it('detects synthetic C4 (261.63 Hz) and A4 (440 Hz) accurately and returns null on silence', () => {
    const sr = 44100;
    const len = 4096;
    const makeSine = (hz) => {
      const buf = new Float32Array(len);
      for (let i = 0; i < len; i += 1) buf[i] = 0.5 * Math.sin((2 * Math.PI * hz * i) / sr);
      return buf;
    };

    const c4 = detectPitchMidi(makeSine(261.63), sr);
    expect(c4).not.toBeNull();
    expect(c4.midi).toBe(60);

    const a4 = detectPitchMidi(makeSine(440.0), sr);
    expect(a4).not.toBeNull();
    expect(a4.midi).toBe(69);

    const silence = new Float32Array(len);
    expect(detectPitchMidi(silence, sr)).toBeNull();
  });
});
