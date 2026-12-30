import { describe, it, expect, vi } from 'vitest';
import {
  KEYBOARD_PROFILES,
  foldNoteIntoWindow,
  midiToNoteName,
  detectKeyboardProfile,
} from '../src/midi/keyMapper.js';
import {
  buildRoliSysex,
  encodeRoliRgb,
  createLumiTransport,
  isBackgroundOrAutomatedBrowser,
} from '../src/midi/lumiBridge.js';

describe('Task 3: Dual-LUMI 48-Key Mapper & Hardware LED Bridge', () => {
  it('folds out-of-range notes cleanly into the 48-key C2-B5 window while preserving pitch class', () => {
    expect(KEYBOARD_PROFILES.lumi48).toEqual({ id: 'lumi48', name: 'Dual LUMI (48 Keys)', minMidi: 36, maxMidi: 83 });
    expect(midiToNoteName(60)).toBe('C4');
    expect(midiToNoteName(36)).toBe('C2');
    expect(midiToNoteName(83)).toBe('B5');

    // Inside window -> unchanged
    expect(foldNoteIntoWindow(60, KEYBOARD_PROFILES.lumi48)).toBe(60);
    // Below C2 -> folded up by octaves preserving pitch class
    const foldedLow = foldNoteIntoWindow(24, KEYBOARD_PROFILES.lumi48);
    expect(foldedLow).toBe(36);
    expect(foldedLow % 12).toBe(24 % 12);
    // Above B5 -> folded down by octaves preserving pitch class
    const foldedHigh = foldNoteIntoWindow(95, KEYBOARD_PROFILES.lumi48);
    expect(foldedHigh).toBe(83);
    expect(foldedHigh % 12).toBe(95 % 12);

    // 24-key single LUMI folds into C3..B4 (48..71)
    expect(foldNoteIntoWindow(38, KEYBOARD_PROFILES.lumi24)).toBe(50);
    expect(detectKeyboardProfile('ROLI LUMI Keys BLOCK')).toEqual(KEYBOARD_PROFILES.lumi48);

    // Guards against NaN/undefined MIDI and incomplete server profile objects (never renders "undefinedNaN")
    expect(midiToNoteName(undefined)).toBe('');
    expect(midiToNoteName(NaN)).toBe('');
    expect(midiToNoteName({})).toBe('');
    expect(foldNoteIntoWindow(64, {})).toBe(64);
    expect(foldNoteIntoWindow(undefined, {})).toBe(60);
    expect(midiToNoteName(foldNoteIntoWindow(71, {}))).toBe('B4');
  });

  it('builds valid ROLI LUMI SysEx packets with 7-bit payload & checksum', () => {
    const rgb = encodeRoliRgb(255, 200, 64);
    expect(rgb).toHaveLength(5);
    expect(rgb.every((b) => b >= 0 && b <= 0x7f)).toBe(true);

    const pkt = buildRoliSysex([0x10, 0x40, 0x62, 0x00, 0x00, 0x00, 0x00, 0x00]); // night mode
    expect(pkt[0]).toBe(0xf0);
    expect(Array.from(pkt.slice(1, 5))).toEqual([0x00, 0x21, 0x10, 0x77]);
    expect(pkt[pkt.length - 1]).toBe(0xf7);
    // All inner bytes must be strictly 7-bit MIDI safe
    for (let i = 1; i < pkt.length - 1; i += 1) {
      expect(pkt[i]).toBeLessThan(0x80);
    }
  });

  it('detects ROLI LUMI Keys BLOCK, dispatches note events, sends physical key LED lights, and survives hot-unplug (Review Focus #1)', async () => {
    const sent = [];
    const mockInput = {
      id: 'in-lumi',
      name: 'ROLI LUMI Keys BLOCK',
      state: 'connected',
      onmidimessage: null,
    };
    const mockOutput = {
      id: 'out-lumi',
      name: 'ROLI LUMI Keys BLOCK',
      state: 'connected',
      send: vi.fn((bytes) => sent.push(Array.from(bytes))),
    };
    const access = {
      inputs: new Map([['in-lumi', mockInput]]),
      outputs: new Map([['out-lumi', mockOutput]]),
      onstatechange: null,
    };

    const transport = createLumiTransport({
      requestMIDIAccess: async () => access,
    });

    const received = [];
    transport.onNoteEvent((evt) => received.push(evt));

    const status = await transport.init();
    expect(status.connected).toBe(true);
    expect(status.deviceName).toContain('LUMI');

    // Simulate pressing C4 (60) at velocity 100
    mockInput.onmidimessage({ data: new Uint8Array([0x90, 60, 100]), timeStamp: 123.4 });
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({ type: 'on', midi: 60, velocity: 100 });

    // Light up physical LUMI keys (including black key Eb4 = 63!)
    sent.length = 0;
    transport.lightKeys(new Map([
      [63, { hand: 'R', state: 'wait' }],
      [48, { hand: 'L', state: 'now' }],
    ]));
    expect(sent.length).toBeGreaterThanOrEqual(2);
    // Must send Note-On for Eb4 (63)
    expect(sent.some((m) => (m[0] & 0xf0) === 0x90 && m[1] === 63 && m[2] > 0)).toBe(true);

    // Hot-unplug mid-session must not throw and must emit disconnect event
    mockOutput.send.mockImplementation(() => { throw new Error('Disconnected'); });
    access.inputs.clear();
    access.outputs.clear();
    expect(() => access.onstatechange({ port: { name: 'ROLI LUMI Keys BLOCK', state: 'disconnected' } })).not.toThrow();
    expect(transport.getStatus().connected).toBe(false);
    expect(() => transport.lightKeys(new Map([[63, { hand: 'R', state: 'now' }]]))).not.toThrow();
  });

  it('degrades gracefully when WebMIDI is unavailable or permission is denied (Review Focus #1)', async () => {
    const transport = createLumiTransport({
      requestMIDIAccess: async () => { throw new Error('SecurityError: denied'); },
    });
    const status = await transport.init();
    expect(status.connected).toBe(false);
    expect(status.reason).toBe('denied');
  });

  it('blocks server LUMI writes from automated webdriver or hidden background tabs', () => {
    const origNav = globalThis.navigator;
    const origDoc = globalThis.document;
    try {
      Object.defineProperty(globalThis, 'navigator', { value: { webdriver: true }, configurable: true });
      Object.defineProperty(globalThis, 'document', { value: { visibilityState: 'visible' }, configurable: true });
      expect(isBackgroundOrAutomatedBrowser()).toBe(true);

      Object.defineProperty(globalThis, 'navigator', { value: { webdriver: false }, configurable: true });
      Object.defineProperty(globalThis, 'document', { value: { visibilityState: 'hidden' }, configurable: true });
      expect(isBackgroundOrAutomatedBrowser()).toBe(true);

      Object.defineProperty(globalThis, 'document', { value: { visibilityState: 'visible' }, configurable: true });
      expect(isBackgroundOrAutomatedBrowser()).toBe(false);
    } finally {
      Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true });
      Object.defineProperty(globalThis, 'document', { value: origDoc, configurable: true });
    }
  });
});
