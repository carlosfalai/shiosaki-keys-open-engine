export const KEYBOARD_PROFILES = {
  lumi48: { id: 'lumi48', name: 'Dual LUMI (48 Keys)', minMidi: 36, maxMidi: 83 },
  lumi24: { id: 'lumi24', name: 'Single LUMI (24 Keys)', minMidi: 48, maxMidi: 71 },
  midi61: { id: 'midi61', name: '61-Key MIDI', minMidi: 36, maxMidi: 96 },
  midi88: { id: 'midi88', name: '88-Key Piano', minMidi: 21, maxMidi: 108 },
};

const PITCH_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const BLACK_PCS = new Set([1, 3, 6, 8, 10]);

export function midiToNoteName(midi) {
  const num = Number(midi);
  if (!Number.isFinite(num)) return '';
  const m = Math.max(0, Math.min(127, Math.round(num)));
  const octave = Math.floor(m / 12) - 1;
  return `${PITCH_NAMES[m % 12]}${octave}`;
}

export function isBlackKey(midi) {
  const num = Number(midi);
  if (!Number.isFinite(num)) return false;
  return BLACK_PCS.has(((Math.round(num) % 12) + 12) % 12);
}

export function foldNoteIntoWindow(midi, profile = KEYBOARD_PROFILES.lumi48, octaveShift = 0) {
  const minMidi = Number.isFinite(Number(profile?.minMidi)) ? Number(profile.minMidi) : KEYBOARD_PROFILES.lumi48.minMidi;
  const maxMidi = Number.isFinite(Number(profile?.maxMidi)) ? Number(profile.maxMidi) : KEYBOARD_PROFILES.lumi48.maxMidi;
  const safeMax = Math.max(minMidi, maxMidi);
  const raw = Number(midi);
  if (!Number.isFinite(raw)) return Math.max(minMidi, Math.min(safeMax, 60));
  const shift = Number.isFinite(Number(octaveShift)) ? Number(octaveShift) : 0;
  let note = Math.round(raw) + shift * 12;
  while (note < minMidi) note += 12;
  while (note > safeMax) note -= 12;
  return Math.max(minMidi, Math.min(safeMax, note));
}

export function detectKeyboardProfile(deviceName = '') {
  const lower = String(deviceName).toLowerCase();
  if (lower.includes('lumi') || lower.includes('roli')) {
    return KEYBOARD_PROFILES.lumi48;
  }
  if (lower.includes('88')) return KEYBOARD_PROFILES.midi88;
  if (lower.includes('61')) return KEYBOARD_PROFILES.midi61;
  return KEYBOARD_PROFILES.lumi48;
}
