import { KEYBOARD_PROFILES, detectKeyboardProfile, foldNoteIntoWindow } from './keyMapper.js';
import { BlocksLink } from './blocks/blocks.js';
import {
  beginApiMode,
  endApiMode,
  setLightingMode,
  setKeyOn,
  setKeyOff,
  turnOffAllKeys,
} from './blocks/lights.js';

// ROLI Manufacturer ID (00 21 10) + LUMI/BLOCKS SysEx protocol
const ROLI_HEADER = [0xf0, 0x00, 0x21, 0x10, 0x77];

// 12 vivid distinct LUMI rainbow colors per pitch class (C..B, including black keys like Eb!)
export const RAINBOW_RGB_12 = [
  [255, 59, 48],   // C  - Coral Red
  [255, 118, 25],  // C# - Tangerine
  [255, 179, 0],   // D  - Warm Gold
  [255, 224, 32],  // Eb - Bright Lemon Yellow
  [140, 230, 38],  // E  - Lime
  [34, 211, 102],  // F  - Emerald
  [20, 200, 180],  // F# - Teal
  [14, 185, 245],  // G  - Sky Cyan
  [59, 130, 246],  // Ab - Cobalt Blue
  [118, 92, 255],  // A  - Indigo Violet
  [186, 85, 255],  // Bb - Orchid Purple
  [244, 63, 142],  // B  - Magenta Rose
];

export function computeRoliChecksum(bytes) {
  let c = bytes.length;
  for (let i = 0; i < bytes.length; i += 1) {
    c = (c * 3 + bytes[i]) & 0xff;
  }
  return c & 0x7f;
}

export function encodeRoliRgb(r, g, b) {
  const R = Math.max(0, Math.min(255, Math.round(r)));
  const G = Math.max(0, Math.min(255, Math.round(g)));
  const B = Math.max(0, Math.min(255, Math.round(b)));
  return [
    (((B & 0x03) << 5) | 0x04) & 0x7f,
    (((B >> 2) & 0x3f) | (G & 0x01)) & 0x7f,
    (G >> 1) & 0x7f,
    R & 0x7f,
    ((R >> 7) | 0x7e) & 0x7f,
  ];
}

export function buildRoliSysex(commandBytes, deviceId = 0x37) {
  const cmd = Array.from(commandBytes, (b) => b & 0x7f);
  const checksum = computeRoliChecksum(cmd);
  return new Uint8Array([...ROLI_HEADER, deviceId & 0x7f, ...cmd, checksum, 0xf7]);
}

export function rgbToArgb(r, g, b) {
  return (0xff000000 | ((r & 0xff) << 16) | ((g & 0xff) << 8) | (b & 0xff)) >>> 0;
}

export function isBackgroundOrAutomatedBrowser() {
  if (typeof navigator !== 'undefined' && navigator.webdriver === true) return true;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return true;
  return false;
}

function isLumiPort(name = '') {
  const s = String(name).toLowerCase();
  return s.includes('lumi') || s.includes('roli') || s.includes('piano m');
}

function colorForKey(midi, info, colorMode = 'rainbow') {
  if (info.state === 'hit') return [34, 235, 120];
  let rgb;
  if (colorMode === 'hands') {
    rgb = info.hand === 'L' ? [14, 185, 245] : [255, 138, 48];
  } else {
    rgb = RAINBOW_RGB_12[((midi % 12) + 12) % 12];
  }
  if (info.state === 'soon') {
    return [Math.round(rgb[0] * 0.28), Math.round(rgb[1] * 0.28), Math.round(rgb[2] * 0.28)];
  }
  return rgb;
}

export function createLumiTransport({ requestMIDIAccess, enableNativeBridge } = {}) {
  let midiAccess = null;
  let activeInput = null;
  let activeOutput = null;
  let nativeEventSource = null;
  let usingServerBridge = false;
  let lastServerKeysSig = '';
  let lastServerPushMs = 0;
  let blocksLink = null;
  let sysexSupported = false;
  let colorMode = 'rainbow';
  let lastDesiredKeys = new Map();
  let lastPressedSet = new Set();

  function postServerKeys(desiredMap, pressedSet, force = false) {
    if (!usingServerBridge || isBackgroundOrAutomatedBrowser()) return;
    const entries = [];
    for (const [m, info] of desiredMap.entries()) {
      entries.push([m, { hand: info.hand, state: info.state, fill: typeof info.fill === 'number' ? info.fill : 1 }]);
    }
    entries.sort((a, b) => a[0] - b[0]);
    const pressed = Array.from(pressedSet).sort((a, b) => a - b);
    const sig = `${colorMode}|${JSON.stringify(entries)}|${pressed.join(',')}`;
    const now = Date.now();
    // Self-heal every 1.2s while keys are lit so another tab or reconnect can NEVER leave the LUMI dark!
    const staleHeartbeat = entries.length > 0 && (now - lastServerPushMs) > 1200;
    if (!force && !staleHeartbeat && sig === lastServerKeysSig) return;
    lastServerKeysSig = sig;
    lastServerPushMs = now;

    fetch('/api/lumi/keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ litKeys: entries, pressedKeys: pressed, colorMode }),
    }).catch(() => {});
  }

  let status = {
    connected: false,
    isLumi: false,
    deviceName: '',
    profile: KEYBOARD_PROFILES.lumi48,
    blockCount: 0,
    perKeyRgbState: 'idle', // idle | probing | ready | fallback
    sysexSupported: false,
    reason: 'not_initialized',
  };

  const listeners = new Set();
  const statusListeners = new Set();
  const currentlyLitFallback = new Map();
  const activeTimers = new Set();

  function trackTimer(fn, ms) {
    const id = setTimeout(() => {
      activeTimers.delete(id);
      fn();
    }, ms);
    activeTimers.add(id);
    return id;
  }

  function cancelPendingTimers() {
    for (const id of activeTimers) clearTimeout(id);
    activeTimers.clear();
  }

  function emitStatus() {
    for (const cb of statusListeners) {
      try { cb({ ...status }); } catch { /* ignore */ }
    }
  }

  function safeSend(bytes) {
    if (usingServerBridge) return false;
    if (!activeOutput) return false;
    try {
      activeOutput.send(bytes);
      return true;
    } catch {
      return false;
    }
  }

  // Compute each snapped LUMI block's exact physical MIDI base note (left-to-right!)
  function getPhysicalBlocks() {
    const info = blocksLink?.info;
    if (!info || !info.blocks || info.blocks.length === 0) return [];
    const baseOctave = typeof blocksLink.octave === 'number' ? blocksLink.octave : 0;
    const transpose = typeof blocksLink.transpose === 'number' ? blocksLink.transpose : 0;
    return info.blocks.map((block, i) => {
      const octOffset = info.offsets?.[i] ?? i * 2;
      const minMidi = 48 + (baseOctave + octOffset) * 12 + transpose;
      return {
        serial: block.serial,
        index: block.index,
        minMidi,
        maxMidi: minMidi + 23,
      };
    });
  }

  function syncProfileFromTopology() {
    const pBlocks = getPhysicalBlocks();
    if (pBlocks.length === 0) return;
    const minMidi = Math.min(...pBlocks.map((b) => b.minMidi));
    const maxMidi = Math.max(...pBlocks.map((b) => b.maxMidi));
    const totalKeys = maxMidi - minMidi + 1;
    status = {
      ...status,
      blockCount: pBlocks.length,
      profile: {
        id: totalKeys >= 48 ? 'lumi48' : 'lumi24',
        name: pBlocks.length >= 2 ? `Dual LUMI (${totalKeys} Keys)` : `Single LUMI (${totalKeys} Keys)`,
        minMidi,
        maxMidi,
      },
    };
    emitStatus();
  }

  let lastFrameSig = '';

  function pushBlocksRgbFrames(desiredMap, pressedSet = new Set(), force = false) {
    if (!blocksLink || status.perKeyRgbState !== 'ready') return false;
    const pBlocks = getPhysicalBlocks();
    if (pBlocks.length === 0) return false;

    const totalRange = status.profile;
    // Build deterministic signature so steadily-lit keys NEVER resend redundant packets or flicker!
    const sigParts = [];
    for (const [m, info] of desiredMap.entries()) sigParts.push(`${m}:${info.hand}:${info.state}`);
    sigParts.sort();
    const pressParts = Array.from(pressedSet).sort((a, b) => a - b);
    const sig = `${colorMode}|${totalRange.minMidi}-${totalRange.maxMidi}|${sigParts.join(',')}|P:${pressParts.join(',')}`;
    if (!force && sig === lastFrameSig) return true;
    lastFrameSig = sig;

    let pushedAny = false;

    for (const blk of pBlocks) {
      const frame24 = Array.from({ length: 24 }, () => [0, 0, 0]);

      // 1. Paint target notes (folded into the active physical multi-LUMI range!)
      for (const [rawMidi, info] of desiredMap.entries()) {
        const mappedMidi = foldNoteIntoWindow(rawMidi, totalRange);
        const keyIdx = mappedMidi - blk.minMidi;
        if (keyIdx >= 0 && keyIdx < 24) {
          frame24[keyIdx] = colorForKey(mappedMidi, info, colorMode);
        }
      }

      // 2. Paint currently pressed keys in bright emerald green / white flash under fingers
      for (const pressedMidi of pressedSet) {
        const keyIdx = pressedMidi - blk.minMidi;
        if (keyIdx >= 0 && keyIdx < 24) {
          const isTarget = Array.from(desiredMap.keys()).some(
            (m) => foldNoteIntoWindow(m, totalRange) === pressedMidi
          );
          frame24[keyIdx] = isTarget ? [40, 255, 130] : [90, 175, 255];
        }
      }

      if (blocksLink.setKeyFrame(blk.serial, frame24, 1.0)) {
        pushedAny = true;
      }
    }
    return pushedAny;
  }

  function startBlocksEngine() {
    stopBlocksEngine();
    if (usingServerBridge) return;
    if (!status.isLumi || !sysexSupported || !activeOutput) return;

    blocksLink = new BlocksLink({
      send: (bytes) => safeSend(bytes),
      onChange: () => {
        syncProfileFromTopology();
        if (status.perKeyRgbState === 'ready') {
          pushBlocksRgbFrames(lastDesiredKeys, lastPressedSet);
        }
      },
      onLightsState: (state) => {
        status = {
          ...status,
          perKeyRgbState: state === 'ready' ? 'ready' : state === 'failed' ? 'fallback' : 'probing',
        };
        syncProfileFromTopology();
        if (state === 'ready') {
          pushBlocksRgbFrames(lastDesiredKeys, lastPressedSet, true);
        } else if (state === 'failed') {
          // Fallback to program-event PLAYING_SONG mode for older firmware
          try {
            beginApiMode(activeOutput, 0);
            setLightingMode(activeOutput, 1, 1, 0);
            turnOffAllKeys(activeOutput, 0);
          } catch { /* ignore */ }
        }
        emitStatus();
      },
    });
    blocksLink.start();
    blocksLink.startLights();
    status = { ...status, perKeyRgbState: 'probing' };
    emitStatus();
  }

  function stopBlocksEngine() {
    if (blocksLink) {
      try { blocksLink.stopLights(); } catch { /* ignore */ }
      try { blocksLink.stop(); } catch { /* ignore */ }
      blocksLink = null;
    }
  }

  function handleMidiMessage(event) {
    const data = event?.data;
    if (!data || data.length < 2) return;

    // Route incoming ROLI SysEx replies directly into BlocksLink (topology, ACKs, LittleFoot ready!)
    if (data[0] === 0xf0) {
      if (blocksLink) {
        try { blocksLink.feed(data); } catch { /* ignore */ }
      }
      return;
    }

    const statusByte = data[0];
    const msgType = statusByte & 0xf0;
    const channel = statusByte & 0x0f;
    const note = data[1];
    const vel = data.length > 2 ? data[2] : 0;
    const timestamp = typeof event.timeStamp === 'number' ? event.timeStamp : performance.now();

    if (msgType === 0x90 && vel > 0) {
      const evt = { type: 'on', midi: note, velocity: vel, channel, timestamp, source: 'midi' };
      for (const cb of listeners) cb(evt);
    } else if (msgType === 0x80 || (msgType === 0x90 && vel === 0)) {
      const evt = { type: 'off', midi: note, velocity: 0, channel, timestamp, source: 'midi' };
      for (const cb of listeners) cb(evt);
    } else if (msgType === 0xb0 && note === 64) {
      const evt = { type: 'sustain', value: vel >= 64, raw: vel, timestamp, source: 'midi' };
      for (const cb of listeners) cb(evt);
    }
  }

  function pickPorts() {
    if (!midiAccess) return;
    if (activeInput) activeInput.onmidimessage = null;

    const inputs = Array.from(midiAccess.inputs.values()).filter((p) => p.state !== 'disconnected');
    const outputs = Array.from(midiAccess.outputs.values()).filter((p) => p.state !== 'disconnected');

    activeInput = inputs.find((p) => isLumiPort(p.name)) || inputs[0] || null;
    activeOutput =
      outputs.find((p) => isLumiPort(p.name)) ||
      outputs.find((p) => !String(p.name).toLowerCase().includes('wavetable')) ||
      null;

    if (activeInput) {
      activeInput.onmidimessage = handleMidiMessage;
    }

    const name = activeInput?.name || activeOutput?.name || '';
    const connected = Boolean(activeInput || activeOutput);
    if (!connected) {
      cancelPendingTimers();
      stopBlocksEngine();
      currentlyLitFallback.clear();
    }
    status = {
      connected,
      isLumi: isLumiPort(name),
      deviceName: name,
      profile: detectKeyboardProfile(name),
      blockCount: connected && isLumiPort(name) ? 2 : 0,
      perKeyRgbState: connected && isLumiPort(name) && sysexSupported ? 'probing' : 'idle',
      sysexSupported,
      reason: connected ? 'connected' : 'no_device',
    };

    if (connected && status.isLumi && sysexSupported) {
      startBlocksEngine();
    }
    emitStatus();
  }

  function applyServerStatus(s) {
    if (!s) return;
    const connected = Boolean(s.connected);
    const name = s.deviceName || '';
    const validProfile =
      s.profile &&
      Number.isFinite(Number(s.profile.minMidi)) &&
      Number.isFinite(Number(s.profile.maxMidi))
        ? {
            ...s.profile,
            minMidi: Number(s.profile.minMidi),
            maxMidi: Number(s.profile.maxMidi),
          }
        : detectKeyboardProfile(name);
    status = {
      connected,
      isLumi: Boolean(s.isLumi ?? (connected && isLumiPort(name))),
      deviceName: name,
      profile: validProfile,
      blockCount: Number(s.blockCount) || (connected ? 2 : 0),
      perKeyRgbState: s.perKeyRgbState || (connected ? 'probing' : 'idle'),
      sysexSupported: true,
      reason: s.reason || (connected ? 'connected' : 'disconnected'),
    };
    if (status.perKeyRgbState === 'ready' && lastDesiredKeys.size > 0) {
      postServerKeys(lastDesiredKeys, lastPressedSet, true);
    }
    emitStatus();
  }

  async function tryConnectNativeBridge() {
    const allowNative = enableNativeBridge ?? (typeof window !== 'undefined' && typeof EventSource !== 'undefined' && !requestMIDIAccess);
    if (!allowNative) return false;
    try {
      const resp = await fetch('/api/lumi/status');
      if (!resp.ok) return false;
      const st = await resp.json();
      if (!st || !st.serverManaged) return false;

      usingServerBridge = true;
      sysexSupported = true;
      applyServerStatus(st);

      nativeEventSource = new EventSource('/api/lumi/stream');
      nativeEventSource.addEventListener('status', (ev) => {
        try {
          applyServerStatus(JSON.parse(ev.data));
        } catch { /* ignore */ }
      });
      nativeEventSource.addEventListener('note', (ev) => {
        try {
          const evt = JSON.parse(ev.data);
          for (const cb of listeners) cb(evt);
        } catch { /* ignore */ }
      });

      return true;
    } catch {
      usingServerBridge = false;
      return false;
    }
  }

  async function init() {
    // 1. Prefer native Windows WinMM LUMI bridge on localhost (works in ALL browsers including IDE tab with zero SysEx popups!)
    const nativeOk = await tryConnectNativeBridge();
    if (nativeOk) {
      return { ...status };
    }

    const req =
      requestMIDIAccess ||
      (typeof navigator !== 'undefined' && navigator.requestMIDIAccess
        ? (opts) => navigator.requestMIDIAccess(opts)
        : null);

    if (!req) {
      status = { ...status, connected: false, reason: 'unsupported' };
      emitStatus();
      return { ...status };
    }

    try {
      midiAccess = await req({ sysex: true });
      sysexSupported = true;
    } catch {
      try {
        midiAccess = await req({ sysex: false });
        sysexSupported = false;
      } catch {
        status = { ...status, connected: false, reason: 'denied' };
        emitStatus();
        return { ...status };
      }
    }

    midiAccess.onstatechange = () => {
      try {
        pickPorts();
      } catch {
        cancelPendingTimers();
        stopBlocksEngine();
        status = { ...status, connected: false, reason: 'disconnected' };
        emitStatus();
      }
    };

    pickPorts();
    return { ...status };
  }

  function lightKeys(activeKeysMap, pressedSet = new Set()) {
    lastDesiredKeys = activeKeysMap instanceof Map ? new Map(activeKeysMap) : new Map();
    lastPressedSet = pressedSet instanceof Set ? new Set(pressedSet) : new Set();

    if (usingServerBridge) {
      postServerKeys(lastDesiredKeys, lastPressedSet);
      return;
    }

    if (!activeOutput || !status.connected) {
      currentlyLitFallback.clear();
      return;
    }

    // Primary path: Real Per-Key 24-bit RGB LittleFoot Renderer across ALL snapped LUMI blocks!
    if (status.perKeyRgbState === 'ready' && pushBlocksRgbFrames(lastDesiredKeys, lastPressedSet)) {
      return;
    }

    // Fallback path (older firmware / generic MIDI light keyboards / unit tests):
    // Send BOTH ROLI programEvent setKeyOn(midi, argb) AND standard MIDI Note-On
    const desired = lastDesiredKeys;
    for (const [midi, prev] of Array.from(currentlyLitFallback.entries())) {
      if (!desired.has(midi)) {
        if (status.isLumi && sysexSupported) {
          try { setKeyOff(activeOutput, midi, 0); setKeyOff(activeOutput, midi, 1); } catch { /* ignore */ }
        }
        safeSend([0x80 | prev.channel, midi & 0x7f, 0x00]);
        currentlyLitFallback.delete(midi);
      }
    }

    for (const [midi, info] of desired.entries()) {
      const [r, g, b] = colorForKey(midi, info, colorMode);
      const argb = rgbToArgb(r, g, b);
      const channel = info.hand === 'L' ? 1 : 0;
      const vel = info.state === 'now' || info.state === 'wait' ? 127 : 54;
      const prev = currentlyLitFallback.get(midi);
      if (!prev || prev.argb !== argb || prev.vel !== vel) {
        if (status.isLumi && sysexSupported) {
          try {
            setKeyOn(activeOutput, midi, argb, 0);
            setKeyOn(activeOutput, midi, argb, 1);
          } catch { /* ignore */ }
        }
        safeSend([0x90 | channel, midi & 0x7f, vel]);
        currentlyLitFallback.set(midi, { channel, vel, argb });
      }
    }
  }

  let visibilityHandler = null;
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    visibilityHandler = () => {
      if (document.visibilityState === 'visible') {
        if (usingServerBridge) {
          postServerKeys(lastDesiredKeys, lastPressedSet, true);
        } else if (status.perKeyRgbState === 'ready') {
          pushBlocksRgbFrames(lastDesiredKeys, lastPressedSet, true);
        }
      }
    };
    document.addEventListener('visibilitychange', visibilityHandler);
  }

  function clearAllLights() {
    cancelPendingTimers();
    lastDesiredKeys = new Map();
    lastPressedSet = new Set();
    if (usingServerBridge) {
      lastServerKeysSig = '';
      if (!isBackgroundOrAutomatedBrowser()) {
        fetch('/api/lumi/clear', { method: 'POST' }).catch(() => {});
      }
      return;
    }
    if (status.perKeyRgbState === 'ready') {
      pushBlocksRgbFrames(lastDesiredKeys, lastPressedSet);
    }
    for (const [midi, prev] of Array.from(currentlyLitFallback.entries())) {
      if (status.isLumi && sysexSupported && activeOutput) {
        try { setKeyOff(activeOutput, midi, 0); setKeyOff(activeOutput, midi, 1); } catch { /* ignore */ }
      }
      safeSend([0x80 | prev.channel, midi & 0x7f, 0x00]);
    }
    currentlyLitFallback.clear();
  }

  function sendComboSweep() {
    if (usingServerBridge) {
      if (!status.connected || isBackgroundOrAutomatedBrowser()) return;
      fetch('/api/lumi/sweep', { method: 'POST' }).catch(() => {});
      return;
    }
    if (!status.connected || status.perKeyRgbState !== 'ready') return;
    const pBlocks = getPhysicalBlocks();
    if (!pBlocks.length) return;
    // Brief full-rainbow wave across all 48 keys!
    pBlocks.forEach((blk) => {
      const wave = Array.from({ length: 24 }, (_, i) => RAINBOW_RGB_12[(blk.minMidi + i) % 12]);
      blocksLink.setKeyFrame(blk.serial, wave, 1.0);
    });
    trackTimer(() => pushBlocksRgbFrames(lastDesiredKeys, lastPressedSet), 420);
  }

  function runLedSelfTest() {
    if (!status.connected) return false;
    if (usingServerBridge) {
      if (isBackgroundOrAutomatedBrowser()) return false;
      fetch('/api/lumi/test', { method: 'POST' }).catch(() => {});
      return true;
    }
    cancelPendingTimers();
    const { minMidi, maxMidi } = status.profile;
    // Sweep 12 distinct rainbow colors across BOTH snapped LUMI blocks including Eb!
    const stepNotes = [];
    for (let m = minMidi; m <= maxMidi; m += 3) stepNotes.push(m);
    stepNotes.forEach((m, idx) => {
      trackTimer(() => {
        lightKeys(new Map([[m, { hand: m < 60 ? 'L' : 'R', state: 'now' }]]));
      }, idx * 110);
    });
    // Hold a full 6-note multi-color rainbow chord across both blocks (incl. Eb!)
    trackTimer(() => {
      const chord = new Map();
      const base = minMidi + 12;
      [0, 3, 7, 12, 15, 19].forEach((off) => {
        const note = Math.min(maxMidi, base + off);
        chord.set(note, { hand: off < 12 ? 'L' : 'R', state: 'wait' });
      });
      lightKeys(chord);
    }, stepNotes.length * 110 + 80);
    trackTimer(() => clearAllLights(), stepNotes.length * 110 + 1300);
    return true;
  }

  return {
    init,
    getStatus: () => ({ ...status }),
    setColorMode(mode) {
      colorMode = mode === 'hands' ? 'hands' : 'rainbow';
      if (usingServerBridge) {
        postServerKeys(lastDesiredKeys, lastPressedSet, true);
      } else if (status.perKeyRgbState === 'ready') {
        pushBlocksRgbFrames(lastDesiredKeys, lastPressedSet);
      }
    },
    configureForColorFollow() {
      if (!usingServerBridge && status.connected && status.isLumi && sysexSupported && !blocksLink) {
        startBlocksEngine();
      }
    },
    onNoteEvent(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    onStatusChange(cb) {
      statusListeners.add(cb);
      return () => statusListeners.delete(cb);
    },
    lightKeys,
    clearAllLights,
    sendComboSweep,
    runLedSelfTest,
    dispose() {
      clearAllLights();
      if (visibilityHandler && typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
        document.removeEventListener('visibilitychange', visibilityHandler);
        visibilityHandler = null;
      }
      if (nativeEventSource) {
        try { nativeEventSource.close(); } catch { /* ignore */ }
        nativeEventSource = null;
      }
      if (status.isLumi && sysexSupported && activeOutput && status.perKeyRgbState === 'fallback') {
        try { endApiMode(activeOutput, 0); } catch { /* ignore */ }
      }
      stopBlocksEngine();
      if (activeInput) activeInput.onmidimessage = null;
      if (midiAccess) midiAccess.onstatechange = null;
      listeners.clear();
      statusListeners.clear();
    },
  };
}
