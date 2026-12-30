/**
 * Client-side Creator Studio Pre-Baker ($0 server compute!).
 * Decodes user audio in the browser (or synthetic AudioBuffer in tests), detects BPM, key,
 * real 50-185 Hz bass roots + major/minor song chords, builds clean 5-tier LUMI 48-key piano
 * charts (MIDI 48..95) + Catchiest Hook, parses LRC/plain/bilingual lyrics, validates legal
 * rights & anti-modern-cover compliance, and adapts community API songs into playable Shiosaki
 * Keys catalog entries.
 */

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

const KEY_TO_PC = {
  c: 0, 'b#': 0,
  'c#': 1, db: 1,
  d: 2,
  'd#': 3, eb: 3,
  e: 4, fb: 4,
  f: 5, 'e#': 5,
  'f#': 6, gb: 6,
  g: 7,
  'g#': 8, ab: 8,
  a: 9,
  'a#': 10, bb: 10,
  b: 11, cb: 11,
};

const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const MAJOR_INTERVALS = [0, 2, 4, 5, 7, 9, 11];
const MINOR_INTERVALS = [0, 2, 3, 5, 7, 8, 10];

const LUMI_MIN = 48; // C3
const LUMI_MAX = 95; // B6
const LH_MIN = 48;
const LH_MAX = 59;
const RH_MIN = 60;
const RH_MAX = 79;

export const PUBLIC_DOMAIN_SAFE_CLASSICS = [
  {
    id: 'pd-canon-in-d',
    title: 'Canon in D',
    composer: 'Johann Pachelbel',
    year: 1680,
    key: 'D major',
    bpm: 84,
    chords: ['D', 'A', 'Bm', 'F#m', 'G', 'D', 'G', 'A'],
    vibe: 'Timeless uplifting chord cycle — sounds huge in lo-fi, pop, or orchestral synth!',
  },
  {
    id: 'pd-fur-elise',
    title: 'Für Elise',
    composer: 'Ludwig van Beethoven',
    year: 1810,
    key: 'A minor',
    bpm: 120,
    chords: ['Am', 'E', 'Am', 'E'],
    vibe: 'Iconic haunting motif — amazing flipped into hip-hop, drill, or cinematic piano.',
  },
  {
    id: 'pd-moonlight-sonata',
    title: 'Moonlight Sonata (1st Mvt)',
    composer: 'Ludwig van Beethoven',
    year: 1801,
    key: 'C# minor',
    bpm: 64,
    chords: ['C#m', 'B', 'A', 'G#'],
    vibe: 'Deep midnight mood — hypnotic rolling arpeggios built for dark R&B or ballad drops.',
  },
  {
    id: 'pd-ode-to-joy',
    title: 'Ode to Joy (Symphony No. 9)',
    composer: 'Ludwig van Beethoven',
    year: 1824,
    key: 'D major',
    bpm: 116,
    chords: ['D', 'A', 'D', 'A'],
    vibe: 'Triumphant sing-along anthem — super easy 5-finger melody for festival remixes.',
  },
  {
    id: 'pd-clair-de-lune',
    title: 'Clair de Lune',
    composer: 'Claude Debussy',
    year: 1905,
    key: 'Db major',
    bpm: 68,
    chords: ['Db', 'Fm', 'Gb', 'Ab'],
    vibe: 'Dreamy shimmering moonlight harmony — pure anime-cinema atmosphere.',
  },
  {
    id: 'pd-gymnopedie-1',
    title: 'Gymnopédie No. 1',
    composer: 'Erik Satie',
    year: 1888,
    key: 'D major',
    bpm: 76,
    chords: ['G', 'D', 'G', 'D'],
    vibe: 'Cozy rainy-café nostalgia — two warm alternating chords anyone can play on day one.',
  },
  {
    id: 'pd-nocturne-op9-2',
    title: 'Nocturne in Eb Major, Op. 9 No. 2',
    composer: 'Frédéric Chopin',
    year: 1832,
    key: 'Eb major',
    bpm: 74,
    chords: ['Eb', 'Bb', 'Cm', 'Ab'],
    vibe: 'Romantic candlelit waltz — lush chords for soulful vocal hooks.',
  },
  {
    id: 'pd-swan-lake',
    title: 'Swan Lake Theme',
    composer: 'Pyotr Ilyich Tchaikovsky',
    year: 1877,
    key: 'B minor',
    bpm: 96,
    chords: ['Bm', 'Em', 'F#', 'Bm'],
    vibe: 'Dramatic gothic strings — killer energy for orchestral trap or boss-stage drops.',
  },
  {
    id: 'pd-greensleeves',
    title: 'Greensleeves',
    composer: 'Traditional English Folk',
    year: 1580,
    key: 'A minor',
    bpm: 92,
    chords: ['Am', 'G', 'F', 'E'],
    vibe: 'Medieval acoustic ballad — unforgettable minor-key melody.',
  },
  {
    id: 'pd-amazing-grace',
    title: 'Amazing Grace',
    composer: 'John Newton / Traditional',
    year: 1779,
    key: 'G major',
    bpm: 78,
    chords: ['G', 'C', 'G', 'D'],
    vibe: 'Warm gospel pentatonic progression — uplifting and effortless on LUMI keys.',
  },
  {
    id: 'pd-house-rising-sun',
    title: 'House of the Rising Sun',
    composer: 'Traditional American Folk',
    year: 1905,
    key: 'A minor',
    bpm: 108,
    chords: ['Am', 'C', 'D', 'F'],
    vibe: 'Classic rolling blues-folk arpeggio — immediately recognizable on guitar or piano.',
  },
  {
    id: 'pd-scarborough-fair',
    title: 'Scarborough Fair',
    composer: 'Traditional English Ballad',
    year: 1670,
    key: 'D minor',
    bpm: 90,
    chords: ['Dm', 'C', 'Dm', 'F'],
    vibe: 'Mystical Celtic Dorian progression — gorgeous for ambient synth or folk vocals.',
  },
];

export const HOW_WE_DID_IT_RECIPE = [
  {
    step: 1,
    title: 'Write Your Own Lyrics & Vibe (Original or Pre-1931 Classic)',
    summary: 'Start with 100% original lyrics you wrote yourself — or pick one of the 12 pre-1931 public-domain classics below and spin your own fresh beat and verses around it.',
    tip: 'Never upload covers of modern copyrighted hits to the public feed — keep modern songs strictly in Private Local Practice on your own device.',
  },
  {
    step: 2,
    title: 'Render Your Master Audio (and Optional Visual Loop)',
    summary: 'Record your own instrument/vocals or bounce your original track in your favorite DAW / AI music tool as clean MP3, WAV, or OGG (under 5 MB). Optional: export a short MP4 or OGV stage clip.',
    tip: 'Clean, punchy bass and steady tempo make auto-detected piano chords lock tightly onto your LUMI keys!',
  },
  {
    step: 3,
    title: 'Pre-Bake 5-Tier LUMI Piano Tabs Right in Your Browser ($0)',
    summary: 'Drop your audio + optional lyrics below and click Pre-Bake. Your browser detects BPM, key, bass roots, 4-bar Song Chords, and your Catchiest Hook locally with zero server wait.',
    tip: 'Test-play your track right away on your LUMI keyboard or download a portable .shiosakipack.json backup.',
  },
  {
    step: 4,
    title: 'Sign the Commercial Release & Drop Live to Everyone',
    summary: 'Type your legal name, confirm you own 100% of the rights, and publish for $0 (Pre-Baked) — or upgrade to $3.99 Auto-Wire / $9.99 Optimus Make & Wire to polish and ship across Shiosaki Keys & DAWG.',
    tip: 'You get an instant DAWG-S-XXXX share code that friends can paste straight into the Song Wheel!',
  },
];

function pcName(pc, useFlats = false) {
  return (useFlats ? FLAT_NAMES : SHARP_NAMES)[((pc % 12) + 12) % 12];
}

function midiToFullName(midi, useFlats = false) {
  const n = Math.round(midi);
  const pc = ((n % 12) + 12) % 12;
  const oct = Math.floor(n / 12) - 1;
  return `${pcName(pc, useFlats)}${oct}`;
}

function chordLabel(rootPc, isMinor, useFlats = false) {
  return `${pcName(rootPc, useFlats)}${isMinor ? 'm' : ''}`;
}

function parseKeyHint(keyHint) {
  if (!keyHint || typeof keyHint !== 'string') return null;
  const parts = keyHint.trim().split(/\s+/);
  if (!parts.length) return null;
  const tok = parts[0].toLowerCase();
  if (!(tok in KEY_TO_PC)) return null;
  const rootPc = KEY_TO_PC[tok];
  const isMinor = parts.slice(1).some((w) => /^min/i.test(w)) || /m$/.test(parts[0]);
  const useFlats = tok.includes('b') || (tok === 'f' && !isMinor) || (isMinor && [2, 7, 0, 5, 10, 3].includes(rootPc));
  const intervals = isMinor ? MINOR_INTERVALS : MAJOR_INTERVALS;
  const scalePcs = intervals.map((i) => (rootPc + i) % 12).sort((a, b) => a - b);
  return {
    rootPc,
    isMinor,
    useFlats,
    keyName: `${pcName(rootPc, useFlats)} ${isMinor ? 'minor' : 'major'}`,
    scalePcs,
  };
}

function tokenizeLineWords(text, tStart, tEnd) {
  const clean = String(text || '').trim();
  if (!clean) return [];
  const hasCjk = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(clean);
  const tokens = hasCjk
    ? Array.from(clean).filter((ch) => !/\s/.test(ch))
    : clean.split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const span = Math.max(0.15, tEnd - tStart);
  const totalWeight = tokens.reduce((acc, w) => acc + Math.max(1, w.length), 0);
  let cursor = tStart;
  return tokens.map((w, idx) => {
    const frac = Math.max(1, w.length) / totalWeight;
    const s = Number(cursor.toFixed(3));
    const e = Number((idx === tokens.length - 1 ? tEnd : cursor + span * frac).toFixed(3));
    cursor += span * frac;
    return { w, s, e };
  });
}

function splitNativeAndEnglish(rawLine) {
  const s = String(rawLine || '').trim();
  if (!s) return { text: '', en: '' };
  const pipeIdx = s.indexOf('|');
  if (pipeIdx > 0 && pipeIdx < s.length - 1) {
    return {
      text: s.slice(0, pipeIdx).trim(),
      en: s.slice(pipeIdx + 1).trim(),
    };
  }
  return { text: s, en: '' };
}

/**
 * Parse LRC (`[mm:ss.xx] text`), JSON array, or plain multi-line lyrics (including `"Native | English"`)
 * into timed Shiosaki / DAWG lyric lines: `[{ t, end, text, en, words: [{ w, s, e }] }]`.
 */
export function parseLyricsInputToTimed(rawText, durationSec = 60) {
  const dur = Math.max(4, Number(durationSec) || 60);
  if (!rawText) return [];

  // Already an array of line objects
  if (Array.isArray(rawText)) {
    return normalizeTimedLines(rawText, dur);
  }

  const trimmed = String(rawText).trim();
  if (!trimmed) return [];

  // JSON array or `{ lines: [...] }`
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.lines) ? parsed.lines : null);
      if (arr) return normalizeTimedLines(arr, dur);
    } catch {
      // Not JSON — fall through to LRC / plain text parser
    }
  }

  const rawLines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!rawLines.length) return [];

  const lrcRe = /^\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]\s*(.*)$/;
  const lrcHits = [];
  for (const line of rawLines) {
    const m = line.match(lrcRe);
    if (!m) continue;
    const mins = Number(m[1]);
    const secs = Number(m[2]);
    const fracRaw = m[3] || '0';
    const frac = Number(fracRaw) / (fracRaw.length === 3 ? 1000 : fracRaw.length === 2 ? 100 : 10);
    const t = mins * 60 + secs + frac;
    const { text, en } = splitNativeAndEnglish(m[4]);
    if (text) lrcHits.push({ t, text, en });
  }

  if (lrcHits.length >= 1) {
    lrcHits.sort((a, b) => a.t - b.t);
    return lrcHits.map((item, idx) => {
      const t = Number(Math.max(0, Math.min(dur - 0.3, item.t)).toFixed(3));
      const nextT = idx + 1 < lrcHits.length ? lrcHits[idx + 1].t : Math.min(dur, t + 3.8);
      const end = Number(Math.min(dur, Math.max(t + 0.4, Math.min(nextT, t + 6.5))).toFixed(3));
      return {
        t,
        end,
        text: item.text,
        en: item.en || '',
        words: tokenizeLineWords(item.text, t, end),
      };
    });
  }

  // Plain lines evenly distributed across the musical body of the track
  const cleanLines = rawLines
    .filter((l) => !/^\[.*\]$/.test(l)) // drop section headers like [Chorus]
    .map(splitNativeAndEnglish)
    .filter((x) => x.text.length > 0);
  if (!cleanLines.length) return [];

  const startMargin = Math.min(4.0, dur * 0.08);
  const endMargin = Math.max(startMargin + 2.0, dur * 0.94);
  const slotDur = (endMargin - startMargin) / cleanLines.length;

  return cleanLines.map((item, idx) => {
    const t = Number((startMargin + idx * slotDur).toFixed(3));
    const end = Number(Math.min(dur, t + Math.max(0.5, slotDur * 0.92)).toFixed(3));
    return {
      t,
      end,
      text: item.text,
      en: item.en || '',
      words: tokenizeLineWords(item.text, t, end),
    };
  });
}

function normalizeTimedLines(arr, dur) {
  const out = [];
  for (let i = 0; i < arr.length; i += 1) {
    const item = arr[i];
    if (!item) continue;
    if (typeof item === 'string') {
      const { text, en } = splitNativeAndEnglish(item);
      if (text) out.push({ t: null, end: null, text, en, words: null });
      continue;
    }
    const rawTxt = String(item.text || '').trim();
    if (!rawTxt) continue;
    const { text, en } = item.en ? { text: rawTxt, en: String(item.en).trim() } : splitNativeAndEnglish(rawTxt);
    const tVal = Number(item.t);
    const endVal = Number(item.end);
    const t = Number.isFinite(tVal) ? Math.max(0, Math.min(dur - 0.2, tVal)) : null;
    const end = Number.isFinite(endVal) && t !== null ? Math.min(dur, Math.max(t + 0.25, endVal)) : null;
    out.push({
      t,
      end,
      text,
      en: en || '',
      words: Array.isArray(item.words) && item.words.length ? item.words : null,
    });
  }
  if (!out.length) return [];
  const step = Math.max(0.6, (dur * 0.86) / out.length);
  return out.map((item, idx) => {
    const t = Number((item.t !== null ? item.t : Math.min(dur - 0.4, dur * 0.07 + idx * step)).toFixed(3));
    const end = Number((item.end !== null ? item.end : Math.min(dur, t + step * 0.9)).toFixed(3));
    return {
      t,
      end,
      text: item.text,
      en: item.en,
      words: item.words || tokenizeLineWords(item.text, t, end),
    };
  }).sort((a, b) => a.t - b.t);
}

/**
 * Compute Goertzel power at exact frequency `freqHz` for signal segment `samples`.
 */
function goertzelMag(samples, sr, freqHz) {
  const n = samples.length;
  if (n < 16 || freqHz <= 0 || freqHz >= sr * 0.48) return 0;
  const omega = (2 * Math.PI * freqHz) / sr;
  const coeff = 2 * Math.cos(omega);
  let s0 = 0;
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < n; i += 1) {
    // Lightweight Hann-like triangle windowing avoids spectral leakage at low cost
    const w = 1 - Math.abs((2 * i) / (n - 1) - 1);
    s0 = samples[i] * w + coeff * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  const power = s1 * s1 + s2 * s2 - coeff * s1 * s2;
  return Math.sqrt(Math.max(0, power)) / n;
}

function downsampleMono(samples, origSr, targetSr = 8000) {
  if (!samples || !samples.length) return { data: new Float32Array(targetSr), sr: targetSr };
  const stride = Math.max(1, Math.floor(origSr / targetSr));
  const outSr = origSr / stride;
  const outLen = Math.max(1, Math.floor(samples.length / stride));
  const out = new Float32Array(outLen);
  let peak = 0;
  for (let i = 0; i < outLen; i += 1) {
    const v = samples[i * stride] || 0;
    out[i] = v;
    const av = Math.abs(v);
    if (av > peak) peak = av;
  }
  if (peak > 1e-6) {
    for (let i = 0; i < outLen; i += 1) out[i] /= peak;
  }
  return { data: out, sr: outSr };
}

function estimateBpmFromMono(mono, sr, bpmHint) {
  if (Number.isFinite(Number(bpmHint)) && Number(bpmHint) >= 55 && Number(bpmHint) <= 170) {
    return Number(Number(bpmHint).toFixed(2));
  }
  const hop = Math.max(64, Math.round(sr * 0.025)); // 40 fps envelope
  const nFrames = Math.floor(mono.length / hop);
  if (nFrames < 32) return 108;

  const env = new Float32Array(nFrames);
  for (let f = 0; f < nFrames; f += 1) {
    let sum = 0;
    const base = f * hop;
    for (let j = 0; j < hop; j += 1) {
      const v = mono[base + j];
      sum += v * v;
    }
    env[f] = Math.sqrt(sum / hop);
  }
  const flux = new Float32Array(nFrames - 1);
  let mean = 0;
  for (let i = 0; i < flux.length; i += 1) {
    flux[i] = Math.max(0, env[i + 1] - env[i]);
    mean += flux[i];
  }
  mean /= Math.max(1, flux.length);
  for (let i = 0; i < flux.length; i += 1) flux[i] -= mean;

  const fps = sr / hop;
  const lagMin = Math.max(2, Math.round((fps * 60) / 146));
  const lagMax = Math.min(flux.length - 2, Math.round((fps * 60) / 72));
  if (lagMax <= lagMin) return 108;

  let bestLag = Math.round((fps * 60) / 108);
  let bestCorr = -Infinity;
  for (let lag = lagMin; lag <= lagMax; lag += 1) {
    let acc = 0;
    const lim = flux.length - lag;
    for (let i = 0; i < lim; i += 1) acc += flux[i] * flux[i + lag];
    if (acc > bestCorr) {
      bestCorr = acc;
      bestLag = lag;
    }
  }
  if (bestCorr <= 1e-6) return 108;
  return Number(Math.max(72, Math.min(146, (60 * fps) / bestLag)).toFixed(2));
}

function buildDiatonicCandidates(rootPc, isMinor) {
  const specs = isMinor
    ? [
        [0, true, 0.08],
        [3, false, 0.06],
        [5, true, 0.06],
        [7, true, 0.045],
        [7, false, 0.055],
        [8, false, 0.065],
        [10, false, 0.06],
      ]
    : [
        [0, false, 0.08],
        [2, true, 0.035],
        [4, true, 0.03],
        [5, false, 0.065],
        [7, false, 0.07],
        [9, true, 0.065],
      ];
  return specs.map(([off, min, prior]) => ({
    rootPc: (rootPc + off) % 12,
    isMinor: min,
    prior,
  }));
}

function buildChordArpeggio(rootPc, isMinor) {
  const r = 60 + (((rootPc % 12) + 12) % 12);
  if (rootPc <= 8) {
    const third = r + (isMinor ? 3 : 4);
    const fifth = r + 7;
    return { midis: [r, third, fifth, third], fingers: ['1', '3', '5', '3'] };
  }
  const fifthBelow = r - 5;
  const thirdBelow = r - (isMinor ? 9 : 8);
  return { midis: [r, fifthBelow, thirdBelow, fifthBelow], fingers: ['5', '3', '1', '3'] };
}

function lhRootMidi(rootPc) {
  return LH_MIN + (((rootPc % 12) + 12) % 12); // strictly 48..59
}

function lhFifthMidi(rootMidi) {
  return rootMidi + 7 <= LH_MAX ? rootMidi + 7 : rootMidi - 5; // strictly 48..59
}

function extractBarPitchFeatures(mono, sr, barStarts, barSec) {
  // Bass notes in 50..185 Hz (MIDI 32..54) + Mid harmonic notes in 185..1400 Hz (MIDI 55..88)
  const bassMidis = [];
  for (let m = 32; m <= 54; m += 1) {
    const f = 440 * Math.pow(2, (m - 69) / 12);
    if (f >= 50 && f <= 185) bassMidis.push({ m, pc: m % 12, f });
  }
  const midMidis = [];
  for (let m = 55; m <= 86; m += 1) {
    const f = 440 * Math.pow(2, (m - 69) / 12);
    if (f > 185 && f <= Math.min(1400, sr * 0.45)) midMidis.push({ m, pc: m % 12, f });
  }

  const bassPcList = [];
  const harmPcList = [];
  const barRms = [];
  const maxSegSamples = Math.min(Math.round(sr * 1.4), 12000);

  for (let b = 0; b < barStarts.length; b += 1) {
    const s0 = Math.max(0, Math.floor(barStarts[b] * sr));
    const s1 = Math.min(mono.length, Math.floor((barStarts[b] + barSec) * sr));
    const segLen = s1 - s0;
    if (segLen < 64) {
      bassPcList.push(new Float64Array(12));
      harmPcList.push(new Float64Array(12));
      barRms.push(0);
      continue;
    }
    // Center slice up to maxSegSamples for fast exact Goertzel evaluation
    const sliceStart = segLen > maxSegSamples ? s0 + Math.floor((segLen - maxSegSamples) / 2) : s0;
    const slice = mono.subarray(sliceStart, Math.min(s1, sliceStart + maxSegSamples));

    let sq = 0;
    for (let i = 0; i < slice.length; i += 1) sq += slice[i] * slice[i];
    barRms.push(Math.sqrt(sq / slice.length));

    const bVec = new Float64Array(12);
    for (let k = 0; k < bassMidis.length; k += 1) {
      bVec[bassMidis[k].pc] += goertzelMag(slice, sr, bassMidis[k].f);
    }
    const bSum = bVec.reduce((a, v) => a + v, 0);
    if (bSum > 1e-10) for (let i = 0; i < 12; i += 1) bVec[i] /= bSum;

    const hVec = new Float64Array(12);
    for (let k = 0; k < midMidis.length; k += 1) {
      hVec[midMidis[k].pc] += goertzelMag(slice, sr, midMidis[k].f);
    }
    const hNorm = Math.hypot(...hVec);
    if (hNorm > 1e-10) for (let i = 0; i < 12; i += 1) hVec[i] /= hNorm;

    bassPcList.push(bVec);
    harmPcList.push(hVec);
  }
  return { bassPcList, harmPcList, barRms };
}

function detectKeyFromFeatures(bassPcList, harmPcList) {
  const chroma = new Float64Array(12);
  const bass = new Float64Array(12);
  for (let b = 0; b < bassPcList.length; b += 1) {
    for (let i = 0; i < 12; i += 1) {
      bass[i] += bassPcList[b][i];
      chroma[i] += harmPcList[b][i] + 0.6 * bassPcList[b][i];
    }
  }
  const cSum = chroma.reduce((a, v) => a + v, 0);
  if (cSum < 1e-8) {
    return parseKeyHint('C major');
  }
  const cMean = cSum / 12;
  const cStd = Math.sqrt(chroma.reduce((a, v) => a + (v - cMean) ** 2, 0) / 12) + 1e-8;
  const bSum = bass.reduce((a, v) => a + v, 0) + 1e-8;

  let bestScore = -Infinity;
  let bestRoot = 0;
  let bestMinor = false;
  for (let root = 0; root < 12; root += 1) {
    for (const [isMinor, prof] of [[false, MAJOR_PROFILE], [true, MINOR_PROFILE]]) {
      const pMean = prof.reduce((a, v) => a + v, 0) / 12;
      const pStd = Math.sqrt(prof.reduce((a, v) => a + (v - pMean) ** 2, 0) / 12) + 1e-8;
      let corr = 0;
      for (let i = 0; i < 12; i += 1) {
        const pVal = prof[(i - root + 12) % 12];
        corr += ((chroma[i] - cMean) / cStd) * ((pVal - pMean) / pStd);
      }
      const bassAnchor = 2.4 * (bass[root] / bSum) + 1.0 * (bass[(root + 7) % 12] / bSum);
      const score = corr + bassAnchor;
      if (score > bestScore) {
        bestScore = score;
        bestRoot = root;
        bestMinor = isMinor;
      }
    }
  }
  const useFlats = (!bestMinor && [5, 10, 3, 8, 1].includes(bestRoot)) || (bestMinor && [2, 7, 0, 5, 10, 3].includes(bestRoot));
  const intervals = bestMinor ? MINOR_INTERVALS : MAJOR_INTERVALS;
  return {
    rootPc: bestRoot,
    isMinor: bestMinor,
    useFlats,
    keyName: `${pcName(bestRoot, useFlats)} ${bestMinor ? 'minor' : 'major'}`,
    scalePcs: intervals.map((i) => (bestRoot + i) % 12).sort((a, b) => a - b),
  };
}

function detectCatchyWindow(lyrics, barStarts, barRms, barSec, duration, title) {
  const cleanTitle = String(title || 'Song Hook').trim().slice(0, 14);
  const minWindow = Math.min(16, Math.max(4, duration * 0.4));
  const maxWindow = Math.min(24, Math.max(minWindow + 2, duration * 0.65));

  // 1. Check repeating lyrics lines
  if (lyrics.length >= 2) {
    const normMap = new Map();
    for (const ln of lyrics) {
      const key = ln.text.toLowerCase().replace(/[\s,.!?;:'"()[\]—\-…，。！？、]/g, '');
      if (key.length < 4) continue;
      if (!normMap.has(key)) normMap.set(key, []);
      normMap.get(key).push(ln);
    }
    const minChorusT = duration >= 45 ? 20 : duration * 0.15;
    let bestFirst = null;
    let bestCount = 0;
    for (const arr of normMap.values()) {
      if (arr.length < 2) continue;
      const cand = arr.find((ln) => ln.t >= minChorusT) || arr[0];
      if (arr.length > bestCount || (arr.length === bestCount && bestFirst && cand.t < bestFirst.t)) {
        bestCount = arr.length;
        bestFirst = cand;
      }
    }
    if (bestFirst) {
      const startSec = Number(Math.max(0, bestFirst.t).toFixed(2));
      const targetSpan = Math.min(maxWindow, Math.max(minWindow, Math.round(18 / Math.max(1, barSec)) * barSec));
      const endSec = Number(Math.min(duration, Math.max(startSec + minWindow, startSec + targetSpan)).toFixed(2));
      const snippet = bestFirst.text.slice(0, 14).replace(/[，。！？、,.!?;:\s]+$/, '');
      return {
        startSec,
        endSec,
        label: `Chorus 1 · ${snippet || cleanTitle}`,
        repeats: Math.min(4, Math.max(2, bestCount)),
      };
    }
  }

  // 2. Highest energy window inside 22%..62% of duration
  const winBars = Math.max(2, Math.min(barStarts.length, Math.round(Math.min(20, maxWindow) / Math.max(0.8, barSec))));
  const loT = duration * 0.22;
  const hiT = duration * 0.62;
  let bestStartBar = Math.min(barStarts.length - 1, Math.max(0, Math.floor(barStarts.length * 0.25)));
  let bestEnergy = -1;

  for (let i = 0; i <= Math.max(0, barStarts.length - winBars); i += 1) {
    const t0 = barStarts[i];
    const t1 = t0 + winBars * barSec;
    if (duration >= 30 && (t0 < loT - barSec || t1 > hiT + barSec * 2)) continue;
    let sum = 0;
    for (let j = i; j < i + winBars && j < barRms.length; j += 1) sum += barRms[j];
    const avg = sum / winBars;
    if (avg > bestEnergy) {
      bestEnergy = avg;
      bestStartBar = i;
    }
  }

  const startSec = Number((barStarts[bestStartBar] || 0).toFixed(2));
  const endSec = Number(Math.min(duration, Math.max(startSec + Math.min(4, duration - startSec), startSec + winBars * barSec)).toFixed(2));
  const nearLine = lyrics.find((ln) => ln.t >= startSec - 2 && ln.t <= endSec) || lyrics[0];
  const snippet = nearLine ? nearLine.text.slice(0, 14).replace(/[，。！？、,.!?;:\s]+$/, '') : cleanTitle;
  return {
    startSec,
    endSec,
    label: `Chorus 1 · ${snippet || cleanTitle}`,
    repeats: 2,
  };
}

function decodeSongChords(bassPcList, harmPcList, candidates, hookBarIndices) {
  const numBars = bassPcList.length;
  const numC = candidates.length;
  const templates = candidates.map((c) => {
    const v = new Float64Array(12);
    v[c.rootPc] = 1.0;
    v[(c.rootPc + (c.isMinor ? 3 : 4)) % 12] = 0.85;
    v[(c.rootPc + 7) % 12] = 0.85;
    const norm = Math.hypot(...v);
    for (let i = 0; i < 12; i += 1) v[i] /= norm;
    return v;
  });

  const emit = Array.from({ length: numBars }, () => new Float64Array(numC));
  for (let b = 0; b < numBars; b += 1) {
    const bVec = bassPcList[b];
    const hVec = harmPcList[b];
    for (let c = 0; c < numC; c += 1) {
      let sim = 0;
      for (let i = 0; i < 12; i += 1) sim += templates[c][i] * hVec[i];
      const r = candidates[c].rootPc;
      const bassScore = bVec[r] + 0.18 * bVec[(r + 7) % 12];
      emit[b][c] = 0.56 * bassScore + 0.44 * sim + candidates[c].prior;
    }
  }

  // Extract 4-bar chorus progression
  const slotScores = Array.from({ length: 4 }, () => new Float64Array(numC));
  const srcBars = hookBarIndices.length ? hookBarIndices : Array.from({ length: numBars }, (_, i) => i);
  const slotCounts = [0, 0, 0, 0];
  for (let i = 0; i < srcBars.length; i += 1) {
    const b = srcBars[i];
    if (b >= 0 && b < numBars) {
      const sl = i % 4;
      slotCounts[sl] += 1;
      for (let c = 0; c < numC; c += 1) slotScores[sl][c] += emit[b][c];
    }
  }
  for (let sl = 0; sl < 4; sl += 1) {
    if (slotCounts[sl] > 0) for (let c = 0; c < numC; c += 1) slotScores[sl][c] /= slotCounts[sl];
  }

  let bestScore = -Infinity;
  let bestProg = [0, Math.min(1, numC - 1), Math.min(2, numC - 1), Math.min(3, numC - 1)];
  for (let c0 = 0; c0 < numC; c0 += 1) {
    for (let c1 = 0; c1 < numC; c1 += 1) {
      if (c1 === c0) continue;
      for (let c2 = 0; c2 < numC; c2 += 1) {
        for (let c3 = 0; c3 < numC; c3 += 1) {
          const seq = [c0, c1, c2, c3];
          const uniq = new Set(seq).size;
          if (uniq < 3) continue;
          const rootMap = new Map();
          let clash = false;
          for (const ci of seq) {
            const { rootPc, isMinor } = candidates[ci];
            if (rootMap.has(rootPc) && rootMap.get(rootPc) !== isMinor) {
              clash = true;
              break;
            }
            rootMap.set(rootPc, isMinor);
          }
          if (clash) continue;
          let sc = slotScores[0][c0] + slotScores[1][c1] + slotScores[2][c2] + slotScores[3][c3];
          const changes = Number(c0 !== c1) + Number(c1 !== c2) + Number(c2 !== c3) + Number(c3 !== c0);
          sc += 0.055 * changes + (uniq === 4 ? 0.03 : 0) + (c0 === 0 || c3 === 0 ? 0.025 : 0);
          if (sc > bestScore) {
            bestScore = sc;
            bestProg = seq;
          }
        }
      }
    }
  }

  // Smooth per-bar decode across entire song + lock hook bars to bestProg
  const perBarIdx = new Array(numBars).fill(0);
  if (numBars > 0) {
    const dp = Array.from({ length: numBars }, () => new Float64Array(numC).fill(-1e9));
    const back = Array.from({ length: numBars }, () => new Int32Array(numC));
    for (let c = 0; c < numC; c += 1) dp[0][c] = emit[0][c];
    for (let b = 1; b < numBars; b += 1) {
      for (let cur = 0; cur < numC; cur += 1) {
        let bestPrev = 0;
        let bestVal = -1e9;
        for (let prev = 0; prev < numC; prev += 1) {
          let trans = cur === prev ? 0.025 : 0;
          if (cur !== prev && candidates[cur].rootPc === candidates[prev].rootPc) trans -= 0.18;
          const val = dp[b - 1][prev] + trans;
          if (val > bestVal) {
            bestVal = val;
            bestPrev = prev;
          }
        }
        dp[b][cur] = bestVal + emit[b][cur];
        back[b][cur] = bestPrev;
      }
    }
    let cur = 0;
    for (let c = 1; c < numC; c += 1) if (dp[numBars - 1][c] > dp[numBars - 1][cur]) cur = c;
    perBarIdx[numBars - 1] = cur;
    for (let b = numBars - 2; b >= 0; b -= 1) {
      cur = back[b + 1][cur];
      perBarIdx[b] = cur;
    }
    for (let i = 0; i < hookBarIndices.length; i += 1) {
      const b = hookBarIndices[i];
      if (b >= 0 && b < numBars) perBarIdx[b] = bestProg[i % 4];
    }
  }

  return {
    perBarChords: perBarIdx.map((i) => candidates[i]),
    hook4Bar: bestProg.map((i) => candidates[i]),
  };
}

function buildFiveTierChartFromChords({
  songId,
  title,
  bpm,
  duration,
  keyInfo,
  barStarts,
  barSec,
  beatSec,
  perBarChords,
  hook4Bar,
  hookBarSet,
  hookRaw,
}) {
  const t1 = [];
  const t2 = [];
  const t3 = [];
  const t4 = [];
  const t5 = [];

  const noteDurBeat = Number(Math.max(0.24, Math.min(0.95, beatSec * 0.92)).toFixed(3));
  const lhDurBar = Number(Math.max(0.65, barSec * 0.9).toFixed(3));
  const lhHalfDur = Number(Math.max(0.35, beatSec * 1.85).toFixed(3));

  for (let b = 0; b < barStarts.length; b += 1) {
    const t0 = barStarts[b];
    if (t0 >= duration - 0.12) break;
    const ch = perBarChords[b] || hook4Bar[b % 4];
    const arp = buildChordArpeggio(ch.rootPc, ch.isMinor).midis;
    const lRoot = lhRootMidi(ch.rootPc);
    const lFifth = lhFifthMidi(lRoot);
    const lThird = LH_MIN + ((ch.rootPc + (ch.isMinor ? 3 : 4)) % 12);

    // Tier 1: Easy 1-Hand Song Chords arpeggio (4 beats inside hook, beats 1 & 3 outside)
    const t1Steps = hookBarSet.has(b)
      ? [[0, arp[0]], [1, arp[1]], [2, arp[2]], [3, arp[3]]]
      : [[0, arp[0]], [2, arp[2]]];
    for (const [beatI, m] of t1Steps) {
      const nt = Number((t0 + beatI * beatSec).toFixed(3));
      if (nt >= duration - 0.08) break;
      t1.push({
        t: nt,
        dur: Number(Math.max(0.12, Math.min(noteDurBeat, duration - nt)).toFixed(3)),
        midi: m,
        hand: 'R',
        vel: beatI === 0 ? 94 : 84,
        bar: b,
      });
    }

    // Tier 2: 2-Hand Song Piano (LH sustained 1-finger bass root 48..59 + RH 4-beat arpeggio 60..79)
    t2.push({
      t: Number(t0.toFixed(3)),
      dur: Number(Math.max(0.2, Math.min(lhDurBar, duration - t0)).toFixed(3)),
      midi: lRoot,
      hand: 'L',
      vel: 82,
      bar: b,
    });
    for (let beatI = 0; beatI < 4; beatI += 1) {
      const nt = Number((t0 + beatI * beatSec).toFixed(3));
      if (nt >= duration - 0.08) break;
      t2.push({
        t: nt,
        dur: Number(Math.max(0.12, Math.min(noteDurBeat, duration - nt)).toFixed(3)),
        midi: arp[beatI],
        hand: 'R',
        vel: beatI === 0 ? 94 : 84,
        bar: b,
      });
    }

    // Tier 3: Melodic upper chord contour (60..79) + LH bass root (48..59)
    t3.push({
      t: Number(t0.toFixed(3)),
      dur: Number(Math.max(0.2, Math.min(lhDurBar, duration - t0)).toFixed(3)),
      midi: lRoot,
      hand: 'L',
      vel: 78,
      bar: b,
    });
    // 8th-note lyrical motif inside hook, quarter-note phrasing outside
    const t3Pattern = hookBarSet.has(b)
      ? [[0, arp[0]], [1, arp[2]], [1.5, arp[1]], [2, arp[2]], [3, arp[3]]]
      : [[0, arp[0]], [1, arp[1]], [2, arp[2]], [3, arp[1]]];
    for (const [beatOff, m] of t3Pattern) {
      const nt = Number((t0 + beatOff * beatSec).toFixed(3));
      if (nt >= duration - 0.08) break;
      t3.push({
        t: nt,
        dur: Number(Math.max(0.12, Math.min(noteDurBeat * 0.85, duration - nt)).toFixed(3)),
        midi: m,
        hand: 'R',
        vel: beatOff === 0 ? 96 : 86,
        bar: b,
      });
    }

    // Tier 4: LH root + 5th (48..59) + RH melodic line with downbeat dyad harmony (60..79)
    t4.push({
      t: Number(t0.toFixed(3)),
      dur: Number(Math.max(0.2, Math.min(lhDurBar, duration - t0)).toFixed(3)),
      midi: lRoot,
      hand: 'L',
      vel: 80,
      bar: b,
    });
    if (lFifth !== lRoot) {
      t4.push({
        t: Number(t0.toFixed(3)),
        dur: Number(Math.max(0.2, Math.min(lhDurBar, duration - t0)).toFixed(3)),
        midi: lFifth,
        hand: 'L',
        vel: 72,
        bar: b,
      });
    }
    for (const [beatOff, m] of t3Pattern) {
      const nt = Number((t0 + beatOff * beatSec).toFixed(3));
      if (nt >= duration - 0.08) break;
      const d = Number(Math.max(0.12, Math.min(noteDurBeat * 0.85, duration - nt)).toFixed(3));
      t4.push({ t: nt, dur: d, midi: m, hand: 'R', vel: beatOff === 0 ? 98 : 88, bar: b });
      if (beatOff === 0 && arp[1] !== m) {
        t4.push({ t: nt, dur: d, midi: arp[1], hand: 'R', vel: 78, bar: b });
      }
    }

    // Tier 5: Concert Piano — LH root+5th + beat-3 pulse (48..59) + RH octave-doubled motif (<= 95)
    t5.push({
      t: Number(t0.toFixed(3)),
      dur: Number(Math.max(0.18, Math.min(lhHalfDur, duration - t0)).toFixed(3)),
      midi: lRoot,
      hand: 'L',
      vel: 82,
      bar: b,
    });
    if (lFifth !== lRoot) {
      t5.push({
        t: Number(t0.toFixed(3)),
        dur: Number(Math.max(0.18, Math.min(lhHalfDur, duration - t0)).toFixed(3)),
        midi: lFifth,
        hand: 'L',
        vel: 74,
        bar: b,
      });
    }
    const tMid = Number((t0 + 2 * beatSec).toFixed(3));
    if (tMid < duration - 0.15) {
      t5.push({
        t: tMid,
        dur: Number(Math.max(0.15, Math.min(lhHalfDur, duration - tMid)).toFixed(3)),
        midi: lThird,
        hand: 'L',
        vel: 74,
        bar: b,
      });
    }
    for (let idx = 0; idx < t3Pattern.length; idx += 1) {
      const [beatOff, m] = t3Pattern[idx];
      const nt = Number((t0 + beatOff * beatSec).toFixed(3));
      if (nt >= duration - 0.08) break;
      const d = Number(Math.max(0.12, Math.min(noteDurBeat * 0.85, duration - nt)).toFixed(3));
      t5.push({ t: nt, dur: d, midi: m, hand: 'R', vel: beatOff === 0 ? 100 : 88, bar: b });
      if (idx % 2 === 0 && m + 12 <= LUMI_MAX) {
        t5.push({ t: nt, dur: d, midi: m + 12, hand: 'R', vel: 80, bar: b });
      }
    }
  }

  const sortNotes = (arr) => arr.sort((a, b) => a.t - b.t || (a.hand === 'L' ? 0 : 1) - (b.hand === 'L' ? 0 : 1) || a.midi - b.midi);
  const tiers = {
    '1': sortNotes(t1),
    '2': sortNotes(t2),
    '3': sortNotes(t3),
    '4': sortNotes(t4),
    '5': sortNotes(t5),
  };

  const arp1 = buildChordArpeggio(hook4Bar[0].rootPc, hook4Bar[0].isMinor);
  const arp2 = buildChordArpeggio(hook4Bar[1].rootPc, hook4Bar[1].isMinor);
  const bassWalk = hook4Bar.map((c) => chordLabel(c.rootPc, c.isMinor, keyInfo.useFlats));
  const catchyHook = {
    label: hookRaw.label || `Chorus 1 · ${String(title || 'Hook').slice(0, 14)}`,
    startSec: Number(hookRaw.startSec.toFixed(2)),
    endSec: Number(hookRaw.endSec.toFixed(2)),
    fingerSteps: arp1.fingers,
    noteSteps: arp1.midis.map((m) => midiToFullName(m, keyInfo.useFlats)),
    secondFingerSteps: arp2.fingers,
    secondNoteSteps: arp2.midis.map((m) => midiToFullName(m, keyInfo.useFlats)),
    bassWalk,
    anchorKeysLabel: `${bassWalk.join(' · ')} (Song Chords)`,
    repeats: Math.max(2, Number(hookRaw.repeats) || 2),
  };

  const radar = {
    melody: 84,
    chords: 88,
    twoHand: 80,
    speed: Math.max(35, Math.min(95, Math.round((bpm - 50) * 0.8 + 38))),
    expression: 84,
  };

  return {
    songId,
    bpm: Number(bpm.toFixed(2)),
    duration: Number(duration.toFixed(2)),
    key: keyInfo.keyName,
    scalePcs: keyInfo.scalePcs,
    radar,
    catchyHook,
    tiers,
  };
}

/**
 * Pre-bake an AudioBuffer (or `{ sampleRate, duration, getChannelData(0) }` mock) into a clean
 * 5-tier LUMI 48-key Song Chords chart (MIDI 48..95) + Catchiest Hook + timed lyrics.
 */
export function prebakeAudioBufferToChart(
  audioBufferLike,
  { title = 'Custom Song', keyHint = '', lyricsText = '', bpmHint = 0 } = {},
) {
  const srOrig = Number(audioBufferLike?.sampleRate) || 22050;
  const ch0 = audioBufferLike?.getChannelData ? audioBufferLike.getChannelData(0) : new Float32Array(srOrig * 8);
  const duration = Number(audioBufferLike?.duration) || (ch0.length / srOrig) || 8;
  const { data: mono, sr } = downsampleMono(ch0, srOrig, 8000);

  const bpm = estimateBpmFromMono(mono, sr, bpmHint);
  const beatSec = 60 / Math.max(55, Math.min(165, bpm));
  const barSec = beatSec * 4;

  const barStarts = [];
  for (let t = 0; t < duration - beatSec * 0.8; t += barSec) {
    barStarts.push(Number(t.toFixed(4)));
  }
  if (barStarts.length < 4) {
    // Guarantee at least 4 playable bars even on short clips
    barStarts.length = 0;
    const shortBar = Math.max(0.8, duration / 4);
    for (let i = 0; i < 4; i += 1) barStarts.push(Number((i * shortBar).toFixed(4)));
  }
  const effBarSec = barStarts.length >= 2 ? (barStarts[1] - barStarts[0]) : barSec;
  const effBeatSec = effBarSec / 4;

  const { bassPcList, harmPcList, barRms } = extractBarPitchFeatures(mono, sr, barStarts, effBarSec);
  const keyInfo = parseKeyHint(keyHint) || detectKeyFromFeatures(bassPcList, harmPcList);
  const lyrics = parseLyricsInputToTimed(lyricsText, duration);

  const hookRaw = detectCatchyWindow(lyrics, barStarts, barRms, effBarSec, duration, title);
  const hookBarIndices = [];
  for (let i = 0; i < barStarts.length; i += 1) {
    if (barStarts[i] >= hookRaw.startSec - 0.35 * effBarSec && barStarts[i] < hookRaw.endSec - 0.15 * effBarSec) {
      hookBarIndices.push(i);
    }
  }
  if (hookBarIndices.length < 2) {
    const startI = Math.min(Math.max(0, barStarts.length - 4), Math.floor(barStarts.length * 0.25));
    for (let i = startI; i < Math.min(barStarts.length, startI + 4); i += 1) hookBarIndices.push(i);
  }
  const hookStart = Math.max(0, barStarts[hookBarIndices[0]] || 0);
  const hookEnd = Math.min(duration, (barStarts[hookBarIndices[hookBarIndices.length - 1]] || 0) + effBarSec);
  hookRaw.startSec = Number(hookStart.toFixed(2));
  hookRaw.endSec = Number(Math.max(hookStart + 0.5, hookEnd).toFixed(2));

  const candidates = buildDiatonicCandidates(keyInfo.rootPc, keyInfo.isMinor);
  const { perBarChords, hook4Bar } = decodeSongChords(bassPcList, harmPcList, candidates, hookBarIndices);

  const slug = String(title || 'custom-song')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'custom-song';

  const chart = buildFiveTierChartFromChords({
    songId: `custom-${slug}`,
    title,
    bpm,
    duration,
    keyInfo,
    barStarts,
    barSec: effBarSec,
    beatSec: effBeatSec,
    perBarChords,
    hook4Bar,
    hookBarSet: new Set(hookBarIndices),
    hookRaw,
  });

  return {
    chart,
    lyrics,
    duration: chart.duration,
    bpm: chart.bpm,
    key: chart.key,
    scalePcs: chart.scalePcs,
  };
}

function bytesToBase64(bytes) {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, Math.min(bytes.length, i + chunkSize));
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

async function computeSha256Hex(arrayBuffer) {
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
    const digest = await crypto.subtle.digest('SHA-256', arrayBuffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback hash when WebCrypto subtle is unavailable
  const bytes = new Uint8Array(arrayBuffer);
  let h1 = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i += 1) {
    h1 ^= bytes[i];
    h1 = Math.imul(h1, 0x01000193) >>> 0;
  }
  return h1.toString(16).padStart(8, '0').repeat(8);
}

/**
 * Decode a browser File/Blob via WebAudio AudioContext, compute SHA-256 & base64,
 * and pre-bake 5-tier LUMI piano tabs + catchyHook locally in browser memory.
 */
export async function prebakeAudioFileInBrowser(
  audioFile,
  { title = '', lyricsText = '', keyHint = '', bpmHint = 0 } = {},
) {
  if (!audioFile || typeof audioFile.arrayBuffer !== 'function') {
    throw new Error('Please choose a valid audio file (MP3, WAV, or OGG).');
  }
  const arrayBuf = await audioFile.arrayBuffer();
  const bytes = new Uint8Array(arrayBuf);
  const sha256 = await computeSha256Hex(arrayBuf);
  const audioBase64 = bytesToBase64(bytes);

  const AudioCtx = (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext))
    || (typeof globalThis !== 'undefined' && (globalThis.AudioContext || globalThis.webkitAudioContext));
  if (!AudioCtx) {
    throw new Error('Browser WebAudio AudioContext is required to decode audio.');
  }
  const ctx = new AudioCtx();
  let audioBuffer;
  try {
    audioBuffer = await ctx.decodeAudioData(arrayBuf.slice(0));
  } finally {
    if (typeof ctx.close === 'function') {
      ctx.close().catch(() => {});
    }
  }

  const resolvedTitle = String(title || audioFile.name || 'Custom Song').replace(/\.[^.]+$/, '').trim();
  const baked = prebakeAudioBufferToChart(audioBuffer, {
    title: resolvedTitle,
    keyHint,
    lyricsText,
    bpmHint,
  });

  return {
    chart: baked.chart,
    lyrics: baked.lyrics,
    duration: baked.duration,
    bpm: baked.bpm,
    key: baked.key,
    sha256,
    audioBase64,
  };
}

/**
 * Validate rights release, anti-modern-cover compliance, and pre-baked 5-tier chart readiness.
 */
export function validatePrebakedSubmission({ title, rightsOrigin, rightsSigner, rightsAttested, chart } = {}) {
  const errors = [];
  const cleanTitle = String(title || '').trim();
  if (cleanTitle.length < 2) {
    errors.push('Song title must be at least 2 characters.');
  }

  const origin = String(rightsOrigin || '').trim().toLowerCase();
  if (origin === 'modern_cover') {
    errors.push('Covers of modern copyrighted songs cannot be published publicly — use Private Local-Device Practice ($0) instead.');
  } else if (origin !== 'original' && origin !== 'public_domain_remix') {
    errors.push('Please select whether this song is 100% Original or a Pre-1931 Public-Domain Remix.');
  }

  const signer = String(rightsSigner || '').trim();
  if (signer.length < 3) {
    errors.push('Please type your full legal name (at least 3 characters) to sign the release.');
  }

  if (rightsAttested !== true) {
    errors.push('You must check the Commercial Rights Release box before publishing.');
  }

  const tiers = chart?.tiers;
  const hasAll5 = Boolean(
    tiers
    && Array.isArray(tiers['1']) && tiers['1'].length >= 4
    && Array.isArray(tiers['2']) && tiers['2'].length >= 4
    && Array.isArray(tiers['3']) && tiers['3'].length >= 4
    && Array.isArray(tiers['4']) && tiers['4'].length >= 4
    && Array.isArray(tiers['5']) && tiers['5'].length >= 4,
  );
  if (!hasAll5) {
    errors.push('Please pre-bake your audio first so all 5 LUMI piano tiers are ready.');
  }

  const hook = chart?.catchyHook;
  const hasHook = Boolean(
    hook
    && Number.isFinite(Number(hook.startSec))
    && Number.isFinite(Number(hook.endSec))
    && Number(hook.endSec) > Number(hook.startSec)
    && Array.isArray(hook.bassWalk) && hook.bassWalk.length >= 2
    && Array.isArray(hook.fingerSteps) && hook.fingerSteps.length >= 4,
  );
  if (!hasHook) {
    errors.push('Pre-baked chart is missing its Catchiest Hook chord progression.');
  }

  return { ok: errors.length === 0, errors };
}

function synthesizeFallbackPianoChart(apiSong) {
  const bpm = Math.max(60, Math.min(165, Number(apiSong?.bpm) || 112));
  const duration = Math.max(12, Number(apiSong?.seconds || apiSong?.duration) || 45);
  const keyInfo = parseKeyHint(apiSong?.chart?.key || apiSong?.key || 'C major') || parseKeyHint('C major');
  const beatSec = 60 / bpm;
  const barSec = beatSec * 4;
  const barStarts = [];
  for (let t = 0; t < duration - beatSec; t += barSec) barStarts.push(Number(t.toFixed(4)));
  if (barStarts.length < 4) {
    barStarts.length = 0;
    const sb = duration / 4;
    for (let i = 0; i < 4; i += 1) barStarts.push(Number((i * sb).toFixed(4)));
  }
  const cands = buildDiatonicCandidates(keyInfo.rootPc, keyInfo.isMinor);
  // Classic pop 4-bar progression in the key: I -> V -> vi -> IV (or i -> VI -> III -> VII)
  const progIdx = keyInfo.isMinor ? [0, 5, 1, 6] : [0, 4, 5, 3];
  const hook4Bar = progIdx.map((i) => cands[i % cands.length]);
  const perBarChords = barStarts.map((_, idx) => hook4Bar[idx % 4]);

  const hookStartIdx = Math.min(Math.max(0, barStarts.length - 4), Math.floor(barStarts.length * 0.25));
  const hookBars = [];
  for (let i = hookStartIdx; i < Math.min(barStarts.length, hookStartIdx + 8); i += 1) hookBars.push(i);
  const hookStart = barStarts[hookBars[0]] || 0;
  const hookEnd = Math.min(duration, (barStarts[hookBars[hookBars.length - 1]] || 0) + barSec);

  return buildFiveTierChartFromChords({
    songId: `community-${apiSong?.songId || 'track'}`,
    title: apiSong?.title || 'Community Drop',
    bpm,
    duration,
    keyInfo,
    barStarts,
    barSec,
    beatSec,
    perBarChords,
    hook4Bar,
    hookBarSet: new Set(hookBars),
    hookRaw: {
      label: `Chorus 1 · ${String(apiSong?.title || 'Community Hook').slice(0, 14)}`,
      startSec: hookStart,
      endSec: hookEnd,
      repeats: 2,
    },
  });
}

/**
 * Adapt any `dawg-board-api` song object (Shiosaki Keys 5-tier OR DAWG DDR-only!) into a
 * 100% playable Shiosaki Keys catalog item.
 */
export function adaptCommunitySongToShiosaki(apiSong) {
  const songId = String(apiSong?.songId || apiSong?.id || `comm_${Date.now()}`);
  const title = String(apiSong?.title || 'Community Song').trim();
  const handle = String(apiSong?.artistHandle || 'creator').replace(/^@+/, '');
  const artistName = String(apiSong?.artistName || `@${handle}`).trim();
  const shareCode = String(apiSong?.shareCode || '').toUpperCase();
  const creatorTier = String(apiSong?.creatorTier || 'single');

  const rawChart = apiSong?.chart && typeof apiSong.chart === 'object' ? apiSong.chart : null;
  const hasValidPianoTiers = Boolean(
    rawChart?.tiers
    && Array.isArray(rawChart.tiers['1']) && rawChart.tiers['1'].length >= 4
    && Array.isArray(rawChart.tiers['2']) && rawChart.tiers['2'].length >= 4,
  );

  const inlineChart = hasValidPianoTiers ? rawChart : synthesizeFallbackPianoChart(apiSong);
  const duration = Number(inlineChart.duration || apiSong?.seconds || apiSong?.duration || 45);
  const bpm = Number(inlineChart.bpm || apiSong?.bpm || 112);
  const key = String(inlineChart.key || apiSong?.key || 'C major');
  const inlineLyrics = parseLyricsInputToTimed(apiSong?.lyrics || [], duration);

  const noteCounts = {
    '1': inlineChart.tiers?.['1']?.length || 0,
    '2': inlineChart.tiers?.['2']?.length || 0,
    '3': inlineChart.tiers?.['3']?.length || 0,
    '4': inlineChart.tiers?.['4']?.length || 0,
    '5': inlineChart.tiers?.['5']?.length || 0,
  };

  return {
    id: songId.startsWith('community-') ? songId : `community-${songId}`,
    songId,
    title,
    titleNative: `@${handle}${shareCode ? ` · ${shareCode}` : ''}`,
    artist: artistName,
    album: 'Community Uploads',
    category: 'community',
    language: 'Community',
    bpm: Number(bpm.toFixed(2)),
    key,
    duration: Number(duration.toFixed(2)),
    occasion: `Community drop by ${artistName}${shareCode ? ` (${shareCode})` : ''}`,
    isOperaBoss: false,
    operaCast: '',
    audioUrl: String(apiSong?.audioUrl || ''),
    videoUrl: apiSong?.videoUrl ? String(apiSong.videoUrl) : null,
    coverUrl: apiSong?.coverUrl
      ? String(apiSong.coverUrl)
      : '/art/ui/bg-listening-bar.jpg',
    clipFrames: [],
    lyricsUrl: null,
    chartUrl: null,
    shareCode,
    creatorTier,
    playCount: Number(apiSong?.playCount || 0),
    motionCount: Number(apiSong?.motionCount || 0),
    inlineChart,
    inlineLyrics,
    noteCounts,
    radar: inlineChart.radar || { melody: 82, chords: 86, twoHand: 78, speed: 70, expression: 82 },
    rank: 1,
    starCost: 0,
    isCommunitySong: true,
  };
}
