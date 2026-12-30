/**
 * "BELIEVE" Mini-Lessons & Easy Single-Hand -> 2-Hand Bridge Academy.
 * Inspired by Fabrice Breuss's numbered 5-finger pattern cards (3-2-3-1, 5-4-5-3 x4 + A-G-F-E walk)
 * and the "Believe" philosophy: easy, famous musical wins that make you immediately FEEL like a real pianist!
 */

const NOTE_BASE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function m(name) {
  const letter = name[0].toUpperCase();
  let acc = 0;
  let rest = name.slice(1);
  if (rest.startsWith('#')) { acc = 1; rest = rest.slice(1); }
  else if (rest.startsWith('b')) { acc = -1; rest = rest.slice(1); }
  return (parseInt(rest, 10) + 1) * 12 + NOTE_BASE[letter] + acc;
}

function buildPatternChart(lesson) {
  const bpm = lesson.bpm;
  const beatSec = 60 / bpm;
  const introSec = beatSec * 4;
  const reps = lesson.repeats || 2;

  const rh = [];
  const lh = [];

  for (let rep = 0; rep < reps; rep += 1) {
    const repOffsetBeats = rep * lesson.cycleBeats;
    let curR = repOffsetBeats;
    for (const [noteName, beats, finger] of lesson.rightPattern) {
      const t = Number((introSec + curR * beatSec).toFixed(3));
      rh.push({
        t,
        dur: Number(Math.max(0.25, beats * beatSec * 0.9).toFixed(3)),
        midi: m(noteName),
        hand: 'R',
        vel: 94,
        bar: Math.floor(curR / 4),
        finger,
      });
      curR += beats;
    }
    let curL = repOffsetBeats;
    for (const [noteName, beats, finger] of lesson.leftPattern) {
      const t = Number((introSec + curL * beatSec).toFixed(3));
      lh.push({
        t,
        dur: Number(Math.max(0.4, beats * beatSec * 0.9).toFixed(3)),
        midi: m(noteName),
        hand: 'L',
        vel: 82,
        bar: Math.floor(curL / 4),
        finger,
      });
      curL += beats;
    }
  }

  const both = [...rh, ...lh].sort((a, b) => a.t - b.t || a.midi - b.midi);
  // Tier 3 adds Left-Hand 5ths; Tier 4-5 add full rich accompaniment
  const t3 = [...both];
  for (const n of lh) {
    t3.push({ ...n, midi: Math.min(59, n.midi + 7), vel: 74 });
  }
  t3.sort((a, b) => a.t - b.t || a.midi - b.midi);

  const duration = Number((introSec + reps * lesson.cycleBeats * beatSec + beatSec * 2).toFixed(2));

  return {
    songId: lesson.id,
    bpm,
    duration,
    key: lesson.key,
    scalePcs: [0, 2, 4, 5, 7, 9, 11],
    radar: { melody: 75, chords: 65, twoHand: 70, speed: 50, expression: 80 },
    tiers: {
      '1': rh,   // Single Right Hand — pure confidence!
      '2': both, // 2-Hand Bridge (Right Pattern + Easy 1-Finger Left Walk!)
      '3': t3,   // Rich Two-Hand Chords
      '4': t3,
      '5': t3,
    },
  };
}

export const BELIEVE_LESSONS = [
  {
    id: 'believe-cinema-hack',
    badge: '🔥 VIRAL 60-SEC WIN',
    title: 'The 4-Note Cinema Hack',
    subtitle: '3-2-3-1 · 5-4-5-3 (×4) + Left-Hand A → G → F → E',
    whyBelieve: 'Keep your right hand resting on 5 keys (C–G) and walk 1 finger down A–G–F–E on your left hand — you immediately sound like a movie soundtrack!',
    bpm: 92,
    key: 'A minor',
    cycleBeats: 16,
    repeats: 2,
    coverUrl: '/art/ui/door-basic-synth.jpg',
    videoUrl: '',
    patternCards: [
      { label: 'Step 1 · Right Hand (Keys 1–5 = C D E F G)', pattern: '3 - 2 - 3 - 1', mult: '×2' },
      { label: 'Step 2 · Right Hand Lift', pattern: '5 - 4 - 5 - 3', mult: '×2' },
      { label: 'Step 3 · Left Hand 1-Finger Bass Walk', pattern: 'A → G → F → E', mult: '×1' },
    ],
    rightPattern: [
      ['E4', 1, 3], ['D4', 1, 2], ['E4', 1, 3], ['C4', 1, 1],
      ['E4', 1, 3], ['D4', 1, 2], ['E4', 1, 3], ['C4', 1, 1],
      ['G4', 1, 5], ['F4', 1, 4], ['G4', 1, 5], ['E4', 1, 3],
      ['G4', 1, 5], ['F4', 1, 4], ['G4', 1, 5], ['E4', 1, 3],
    ],
    leftPattern: [
      ['A3', 4, 1], ['G3', 4, 2], ['F3', 4, 3], ['E3', 4, 4],
    ],
    lyricsText: [
      { t: 2.5, end: 7.5, text: 'Right Hand: 3 - 2 - 3 - 1  (E - D - E - C)', rom: 'Left Hand holds A → G', en: 'Keep all 5 right fingers parked on C D E F G!' },
      { t: 7.5, end: 13.0, text: 'Right Hand: 5 - 4 - 5 - 3  (G - F - G - E)', rom: 'Left Hand walks F → E', en: 'Hear how epic both hands sound together!' },
      { t: 13.0, end: 24.0, text: 'Repeat the loop — feel the cinema flow!', rom: 'A → G → F → E', en: 'You are playing real two-hand piano!' },
    ],
  },
  {
    id: 'believe-4chord-pop',
    badge: '🎹 100+ HIT SONGS',
    title: '4-Chord Pop Magic',
    subtitle: 'C → G → Am → F · Easy 1-Finger Bass + Melody',
    whyBelieve: 'The exact 4 chords behind hundreds of famous songs. Master 4 left-hand roots and a simple 3-note right-hand hook.',
    bpm: 96,
    key: 'C major',
    cycleBeats: 16,
    repeats: 2,
    coverUrl: '/art/ui/bg-listening-bar.jpg',
    videoUrl: '',
    patternCards: [
      { label: 'Left Hand 4 Magic Roots', pattern: 'C → G → A → F', mult: '×2' },
      { label: 'Right Hand Sparkling Pulse', pattern: 'E - G - E - C', mult: '×4' },
    ],
    rightPattern: [
      ['E4', 1, 3], ['G4', 1, 5], ['E4', 1, 3], ['C4', 1, 1],
      ['D4', 1, 2], ['G4', 1, 5], ['D4', 1, 2], ['B3', 1, 1],
      ['E4', 1, 3], ['A4', 1, 5], ['E4', 1, 3], ['C4', 1, 1],
      ['F4', 1, 4], ['A4', 1, 5], ['F4', 1, 4], ['C4', 1, 1],
    ],
    leftPattern: [
      ['C3', 4, 5], ['G3', 4, 1], ['A3', 4, 1], ['F3', 4, 2],
    ],
    lyricsText: [
      { t: 2.5, end: 7.5, text: 'C Major → G Major  (1 - 3 - 5 pulse)', rom: 'Left Hand: C → G', en: 'Relaxed wrist, smooth gentle touch' },
      { t: 7.5, end: 13.0, text: 'A Minor → F Major  (Emotional lift!)', rom: 'Left Hand: A → F', en: 'The #1 chord progression in pop music!' },
      { t: 13.0, end: 24.0, text: 'Loop cleanly — lock into the groove!', rom: 'C → G → A → F', en: 'Bridge from single hand right into both hands!' },
    ],
  },
  {
    id: 'believe-ode-to-joy',
    badge: '🏛️ FAMOUS 5-FINGER',
    title: 'Ode to Joy (Beethoven)',
    subtitle: '5-Finger Famous Classic · Zero Hand Shifting!',
    whyBelieve: 'Beethoven’s most famous melody fits inside just 5 neighboring white keys (C D E F G). Play with 1 hand in 30 seconds, then drop in 2 left-hand bass notes!',
    bpm: 100,
    key: 'C major',
    cycleBeats: 16,
    repeats: 2,
    coverUrl: '/art/ui/bg-ren-bedroom.jpg',
    videoUrl: '',
    patternCards: [
      { label: 'Phrase 1 (Keys 1–5 = C D E F G)', pattern: '3 - 3 - 4 - 5 · 5 - 4 - 3 - 2', mult: '×1' },
      { label: 'Phrase 2 Resolution', pattern: '1 - 1 - 2 - 3 · 3 - 2 - 2', mult: '×1' },
      { label: 'Left Hand Easy Bridge', pattern: 'C → G → C → G', mult: '×1' },
    ],
    rightPattern: [
      ['E4', 1, 3], ['E4', 1, 3], ['F4', 1, 4], ['G4', 1, 5],
      ['G4', 1, 5], ['F4', 1, 4], ['E4', 1, 3], ['D4', 1, 2],
      ['C4', 1, 1], ['C4', 1, 1], ['D4', 1, 2], ['E4', 1, 3],
      ['E4', 1.5, 3], ['D4', 0.5, 2], ['D4', 2, 2],
    ],
    leftPattern: [
      ['C3', 4, 5], ['G3', 4, 1], ['C3', 4, 5], ['G3', 4, 1],
    ],
    lyricsText: [
      { t: 2.0, end: 7.0, text: '3 - 3 - 4 - 5 · 5 - 4 - 3 - 2', rom: 'E - E - F - G · G - F - E - D', en: 'Zero jumping — every finger has its own key!' },
      { t: 7.0, end: 13.0, text: '1 - 1 - 2 - 3 · 3 - 2 - 2', rom: 'C - C - D - E · E - D - D', en: 'Add Left Hand C & G for full symphony power!' },
      { t: 13.0, end: 24.0, text: 'Encore! Play smoothly like Beethoven!', rom: 'Ode to Joy — 5-Finger Mastery', en: 'Ready for 2-hand songs!' },
    ],
  },
  {
    id: 'believe-canon-bridge',
    badge: '✨ 2-HAND BRIDGE',
    title: 'Canon in C (Pachelbel)',
    subtitle: 'Iconic Bass Walk + Shimmering Right-Hand Melody',
    whyBelieve: 'Everyone recognizes Pachelbel’s Canon instantly. Practice the hypnotic bass walk with Left Hand Only, then layer the easy descending melody on top!',
    bpm: 84,
    key: 'C major',
    cycleBeats: 16,
    repeats: 2,
    coverUrl: '/art/ui/album-xmas-piano.jpg',
    videoUrl: '',
    patternCards: [
      { label: 'Left Hand Iconic Bass Walk', pattern: 'C → G → A → E → F → C → F → G', mult: '×2' },
      { label: 'Right Hand Floating Melody', pattern: 'E → D → C → B → A → G → A → B', mult: '×2' },
    ],
    rightPattern: [
      ['E5', 2, 5], ['D5', 2, 4], ['C5', 2, 3], ['B4', 2, 2],
      ['A4', 2, 1], ['G4', 2, 1], ['A4', 2, 2], ['B4', 2, 3],
    ],
    leftPattern: [
      ['C3', 2, 5], ['G3', 2, 1], ['A3', 2, 1], ['E3', 2, 3],
      ['F3', 2, 2], ['C3', 2, 5], ['F3', 2, 2], ['G3', 2, 1],
    ],
    lyricsText: [
      { t: 2.5, end: 9.0, text: 'E → D → C → B   (Floating Right Hand)', rom: 'Left Bass: C → G → A → E', en: 'Slow, calm, regal — breathe on every pair!' },
      { t: 9.0, end: 15.5, text: 'A → G → A → B   (Warm Resolution)', rom: 'Left Bass: F → C → F → G', en: 'Notice how both hands move together peacefully!' },
      { t: 15.5, end: 26.0, text: 'Repeat Canon — pure elegance!', rom: 'Pachelbel Canon in C', en: 'Instant concert pianist feel!' },
    ],
  },
  {
    id: 'believe-metronome-groove',
    badge: '🥁 TIMING FIXER',
    title: 'Metronome Lock & Timing Reset',
    subtitle: 'Cures Rushing & Dragging · 1-2-3-4 Woodblock Lock',
    whyBelieve: 'Playing slightly too fast or too slow is the #1 piano habit. Lock right onto the wooden click (TOC-tick-tick-tick) until every note hits dead-center!',
    bpm: 88,
    key: 'C major',
    cycleBeats: 16,
    repeats: 2,
    coverUrl: '/art/ui/voice-harbor-synth.jpg',
    videoUrl: '',
    patternCards: [
      { label: 'Listen to Beat 1 Accent (TOC)', pattern: '1 - 2 - 3 - 4', mult: '×4' },
      { label: 'Steady 5-Finger Ladder', pattern: 'C - D - E - F · G - F - E - D', mult: '×2' },
    ],
    rightPattern: [
      ['C4', 1, 1], ['D4', 1, 2], ['E4', 1, 3], ['F4', 1, 4],
      ['G4', 1, 5], ['F4', 1, 4], ['E4', 1, 3], ['D4', 1, 2],
      ['C4', 2, 1], ['E4', 2, 3],
      ['G4', 2, 5], ['C4', 2, 1],
    ],
    leftPattern: [
      ['C3', 4, 5], ['G3', 4, 1], ['C3', 4, 5], ['C3', 4, 5],
    ],
    lyricsText: [
      { t: 2.0, end: 8.5, text: 'Count out loud: 1 · 2 · 3 · 4  (TOC - tick - tick - tick)', rom: 'C - D - E - F · G - F - E - D', en: 'Do NOT chase the beat — let the click guide your finger!' },
      { t: 8.5, end: 15.0, text: 'Hold half notes cleanly: 1-2 · 3-4', rom: 'C (hold) · E (hold) · G (hold) · C (hold)', en: 'Feel the calm space between notes!' },
      { t: 15.0, end: 26.0, text: 'Locked in! Your timing is rock-solid!', rom: 'Metronome Mastery', en: 'Take this exact steady feel back into any song!' },
    ],
  },
];

export function getBelieveLessonSongAndChart(lessonId) {
  const lesson = BELIEVE_LESSONS.find((l) => l.id === lessonId) || BELIEVE_LESSONS[0];
  const chart = buildPatternChart(lesson);
  const songMeta = {
    id: lesson.id,
    title: lesson.title,
    titleNative: lesson.subtitle,
    artist: 'Believe Piano Academy',
    album: 'Believe Academy',
    category: 'believe',
    language: 'Lesson',
    bpm: lesson.bpm,
    key: lesson.key,
    duration: chart.duration,
    occasion: lesson.whyBelieve,
    isOperaBoss: false,
    audioUrl: null, // Pure real Yamaha C5 Grand Piano + optional Metronome!
    coverUrl: lesson.coverUrl,
    videoUrl: lesson.videoUrl,
    clipFrames: [],
    lyricsUrl: null,
    inlineLyrics: lesson.lyricsText,
    patternCards: lesson.patternCards,
    isBelieveLesson: true,
  };
  return { lesson, songMeta, chart };
}
