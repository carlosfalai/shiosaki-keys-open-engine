/**
 * Interactive Song Section & Hard-Parts Loop Map + "Parte Más Contagiosa" (Catchiest Hook) Detector.
 * Automatically segments any song chart into musical sections (Intro, Verse, Chorus, Bridge, Finale),
 * detects the song's catchiest repeating hook, extracts its Fabrice-style numbered 5-finger piano riff
 * + 1-finger Left-Hand bass walk, and lets the player click any block to loop it immediately!
 */

const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function midiToShortName(midi) {
  const pc = ((Math.round(midi) % 12) + 12) % 12;
  return NOTE_NAMES_SHARP[pc];
}

function midiToFullName(midi) {
  const n = Math.round(midi);
  const pc = ((n % 12) + 12) % 12;
  const oct = Math.floor(n / 12) - 1;
  return `${NOTE_NAMES_SHARP[pc]}${oct}`;
}

function pitchClassHistogram(notes) {
  const h = new Array(12).fill(0);
  for (const n of notes) h[((n.midi % 12) + 12) % 12] += 1;
  const norm = Math.hypot(...h) || 1;
  return h.map((v) => v / norm);
}

function cosineSim(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i += 1) s += a[i] * b[i];
  return s;
}

/**
 * Extract a Fabrice-Breuss-style easy piano riff breakdown for any song section:
 * - Right-hand 4-note repeating hook (numbered 1..5 relative finger positions + note names + ×N badge)
 * - Left-hand 1-finger bass walk (e.g. B → F# → G# → E)
 */
export function extractSectionHookPattern(melodyNotes = [], harmonyNotes = []) {
  const rh = (melodyNotes || [])
    .filter((n) => (n.hand ? n.hand === 'R' : n.midi >= 57))
    .sort((a, b) => a.t - b.t || b.midi - a.midi);

  // Deduplicate near-simultaneous notes into a clean top-line melody stream
  const topLine = [];
  for (const n of rh) {
    if (topLine.length && Math.abs(n.t - topLine[topLine.length - 1].t) < 0.08) {
      if (n.midi > topLine[topLine.length - 1].midi) topLine[topLine.length - 1] = n;
    } else {
      topLine.push(n);
    }
  }

  // Fallback to all notes if right-hand filter was empty
  const stream = topLine.length >= 4 ? topLine : [...(melodyNotes || [])].sort((a, b) => a.t - b.t);

  // Search for the catchiest recurring 4-note (or 5-note) motif by pitch-class + exact midi frequency
  let bestMidis = [];
  let bestRepeats = 1;
  let bestStartIdx = 0;

  if (stream.length >= 4) {
    const winLen = 4;
    const counts = new Map();
    const firstIdx = new Map();
    const sampleMidis = new Map();

    for (let i = 0; i <= stream.length - winLen; i += 1) {
      const slice = stream.slice(i, i + winLen).map((n) => Math.round(n.midi));
      const uniquePcs = new Set(slice.map((m) => ((m % 12) + 12) % 12)).size;
      if (uniquePcs < 2) continue; // skip flat single-note repetitions
      const key = slice.map((m) => ((m % 12) + 12) % 12).join('-');
      counts.set(key, (counts.get(key) || 0) + 1);
      if (!firstIdx.has(key)) {
        firstIdx.set(key, i);
        sampleMidis.set(key, slice);
      }
    }

    let bestScore = -1;
    for (const [key, cnt] of counts.entries()) {
      const slice = sampleMidis.get(key);
      const uniqueCount = new Set(slice).size;
      const span = Math.max(...slice) - Math.min(...slice);
      // Prefer repeating 4-note hooks that fit comfortably under 1 hand (<= 10 semitones) with 2-4 distinct pitches
      const handFitBonus = span <= 9 ? 2.5 : span <= 12 ? 1.2 : 0;
      const varietyBonus = uniqueCount >= 3 ? 1.5 : 0.6;
      const score = cnt * 3.0 + handFitBonus + varietyBonus;
      if (score > bestScore) {
        bestScore = score;
        bestMidis = slice;
        bestRepeats = Math.min(8, Math.max(2, cnt));
        bestStartIdx = firstIdx.get(key) || 0;
      }
    }

    if (!bestMidis.length) {
      bestMidis = stream.slice(0, 4).map((n) => Math.round(n.midi));
      bestRepeats = 2;
    }
  } else if (stream.length > 0) {
    bestMidis = stream.map((n) => Math.round(n.midi));
    bestRepeats = 2;
  }

  // Secondary continuation phrase (next 4 notes right after the hook, if distinct!)
  let secondMidis = [];
  if (stream.length >= bestStartIdx + 8) {
    const cand = stream.slice(bestStartIdx + 4, bestStartIdx + 8).map((n) => Math.round(n.midi));
    if (cand.join('-') !== bestMidis.join('-') && new Set(cand).size >= 2) {
      secondMidis = cand;
    }
  }

  // Map all unique pitches in the hook (sorted low -> high) to easy 1..5 finger numbers
  const allHookPitches = Array.from(new Set([...bestMidis, ...secondMidis])).sort((a, b) => a - b);
  const pitchToFinger = new Map();
  allHookPitches.forEach((m, idx) => {
    const finger = Math.min(5, Math.max(1, Math.round(1 + (idx / Math.max(1, allHookPitches.length - 1)) * Math.min(4, allHookPitches.length - 1))));
    pitchToFinger.set(m, finger);
  });

  const fingerSteps = bestMidis.map((m) => String(pitchToFinger.get(m) || 1));
  const noteSteps = bestMidis.map((m) => midiToFullName(m));
  const secondFingerSteps = secondMidis.map((m) => String(pitchToFinger.get(m) || 1));
  const secondNoteSteps = secondMidis.map((m) => midiToFullName(m));

  // Extract Left-Hand easy 1-finger bass walk (up to 4 distinct root moves across section)
  const lh = (harmonyNotes || [])
    .filter((n) => (n.hand ? n.hand === 'L' : n.midi < 59))
    .sort((a, b) => a.t - b.t || a.midi - b.midi);

  const bassWalk = [];
  for (const n of lh) {
    const nm = midiToShortName(n.midi);
    if (!bassWalk.length || bassWalk[bassWalk.length - 1] !== nm) {
      bassWalk.push(nm);
      if (bassWalk.length >= 4) break;
    }
  }
  // If section had no explicit LH notes (e.g. sparse Tier 1), derive bass roots from melody bar downbeats
  if (!bassWalk.length && stream.length) {
    for (const n of stream) {
      const nm = midiToShortName(n.midi);
      if (!bassWalk.length || bassWalk[bassWalk.length - 1] !== nm) {
        bassWalk.push(nm);
        if (bassWalk.length >= 4) break;
      }
    }
  }

  const anchorKeysLabel = allHookPitches.slice(0, 5).map((m) => midiToShortName(m)).join(' · ');

  return {
    fingerSteps,
    noteSteps,
    midis: bestMidis,
    repeats: bestRepeats,
    secondFingerSteps,
    secondNoteSteps,
    secondMidis,
    bassWalk,
    anchorKeysLabel,
  };
}

export function buildSongSections(chart, { isOperaBoss = false } = {}) {
  const duration = Math.max(8, Number(chart?.duration) || 60);
  const bpm = Math.max(55, Math.min(180, Number(chart?.bpm) || 100));
  const barSec = (60 / bpm) * 4;
  // Target 6 to 8 clean, playable 8-bar (or scaled) sections across the whole song
  let targetCount = Math.max(4, Math.min(8, Math.round(duration / Math.max(14, barSec * 8))));
  if (duration < 45) targetCount = Math.max(3, Math.min(5, Math.round(duration / 10)));
  const segDur = duration / targetCount;

  // Analyze density & chord complexity using Tier 3 (best structural proxy) with fallback to Tier 1
  const t1Notes = chart?.tiers?.['1'] || [];
  const t2Notes = chart?.tiers?.['2']?.length ? chart.tiers['2'] : t1Notes;
  const refNotes = chart?.tiers?.['3']?.length ? chart.tiers['3'] : t2Notes;

  const rawSegs = [];
  for (let i = 0; i < targetCount; i += 1) {
    const startSec = Number((i * segDur).toFixed(2));
    const endSec = Number(Math.min(duration, (i + 1) * segDur).toFixed(2));
    const segNotes = refNotes.filter((n) => n.t >= startSec && n.t < endSec);
    const segT1 = t1Notes.filter((n) => n.t >= startSec && n.t < endSec);
    const segT2 = t2Notes.filter((n) => n.t >= startSec && n.t < endSec);

    // Count simultaneous chords & notes per second
    const buckets = new Map();
    for (const n of segNotes) {
      const k = Math.round(n.t * 10);
      buckets.set(k, (buckets.get(k) || 0) + 1);
    }
    const chordHits = Array.from(buckets.values()).filter((c) => c >= 2).length;
    const density = segNotes.length / Math.max(1, endSec - startSec);
    const chordRatio = chordHits / Math.max(1, buckets.size);
    const complexity = density * 0.72 + chordRatio * 2.2;

    rawSegs.push({
      id: `sec_${i}`,
      index: i,
      startSec,
      endSec,
      noteCount: segNotes.length,
      density: Number(density.toFixed(2)),
      complexity,
      hist: pitchClassHistogram(segNotes),
      hookPattern: extractSectionHookPattern(segT1.length ? segT1 : segNotes, segT2),
    });
  }

  // Detect genuine repeated hooks (matching pitch contour + matching rhythmic density, excluding Intro/Outro)
  const repeatGroup = new Array(rawSegs.length).fill(-1);
  let nextGroup = 0;
  for (let i = 1; i < rawSegs.length - 1; i += 1) {
    if (rawSegs[i].noteCount < 6) continue;
    for (let j = i + 1; j < rawSegs.length - 1; j += 1) {
      if (rawSegs[j].noteCount < 6) continue;
      const sim = cosineSim(rawSegs[i].hist, rawSegs[j].hist);
      const densDiff = Math.abs(rawSegs[i].density - rawSegs[j].density) / Math.max(0.5, rawSegs[i].density);
      if (sim >= 0.94 && densDiff <= 0.35) {
        if (repeatGroup[i] === -1) repeatGroup[i] = nextGroup++;
        repeatGroup[j] = repeatGroup[i];
      }
    }
  }
  const groupCounts = new Map();
  for (const g of repeatGroup) {
    if (g >= 0) groupCounts.set(g, (groupCounts.get(g) || 0) + 1);
  }

  // Rank complexity to mark genuine Hard Parts (top ~30% most intense sections!)
  const sortedComp = [...rawSegs].map((s) => s.complexity).sort((a, b) => a - b);
  const hardCut = sortedComp[Math.floor(sortedComp.length * 0.68)] ?? 0;
  const medCut = sortedComp[Math.floor(sortedComp.length * 0.35)] ?? 0;

  const operaNames = ['Overture', 'Act I · Aria', 'Recitative', 'Act II · Duet', 'Crescendo', 'Climax', 'Cadenza', 'Finale'];
  const popNames = ['Intro', 'Verse 1', 'Chorus 1', 'Verse 2', 'Chorus 2', 'Bridge', 'Final Chorus', 'Outro'];

  const built = rawSegs.map((seg, i) => {
    const g = repeatGroup[i];
    const repeats = g >= 0 ? groupCounts.get(g) : 1;
    const isHard = seg.noteCount > 0 && seg.complexity >= hardCut && hardCut > 0;
    const level = isHard ? 'hard' : seg.complexity >= medCut ? 'medium' : 'easy';

    let label;
    if (isOperaBoss) {
      label = i === rawSegs.length - 1 ? 'Finale' : (operaNames[i] || `Act ${i + 1}`);
    } else if (i === 0) {
      label = 'Intro';
    } else if (i === rawSegs.length - 1) {
      label = 'Outro';
    } else {
      label = popNames[i] || `Part ${i + 1}`;
    }

    return {
      id: seg.id,
      index: i,
      label,
      startSec: seg.startSec,
      endSec: seg.endSec,
      timeRange: `${fmtTime(seg.startSec)}–${fmtTime(seg.endSec)}`,
      level, // 'easy' | 'medium' | 'hard'
      isHard,
      isCatchiestHook: false,
      repeats,
      repeatGroup: g,
      noteCount: seg.noteCount,
      hookPattern: seg.hookPattern,
    };
  });

  // If chart provides an exact hand-verified catchyHook (e.g. true vocal Chorus 1 at 0:34-0:53),
  // place that exact verified hook directly into the section map so we NEVER slice mid-chorus!
  if (chart?.catchyHook && typeof chart.catchyHook.startSec === 'number' && typeof chart.catchyHook.endSec === 'number') {
    const ch = chart.catchyHook;
    const hookNotes = refNotes.filter((n) => n.t >= ch.startSec && n.t < ch.endSec);
    const verifiedHook = {
      id: 'sec_catchy_hook',
      index: 1,
      label: ch.label || 'Chorus 1',
      startSec: Number(ch.startSec.toFixed(2)),
      endSec: Number(ch.endSec.toFixed(2)),
      timeRange: `${fmtTime(ch.startSec)}–${fmtTime(ch.endSec)}`,
      level: 'medium',
      isHard: false,
      isCatchiestHook: true,
      repeats: ch.repeats || 3,
      repeatGroup: 0,
      noteCount: hookNotes.length || 24,
      hookPattern: {
        fingerSteps: ch.fingerSteps || [],
        noteSteps: ch.noteSteps || [],
        midis: [],
        repeats: ch.repeats || 3,
        secondFingerSteps: ch.secondFingerSteps || [],
        secondNoteSteps: ch.secondNoteSteps || [],
        secondMidis: [],
        bassWalk: ch.bassWalk || [],
        anchorKeysLabel: ch.anchorKeysLabel || '',
      },
    };
    const cleaned = built
      .map((s) => ({ ...s, isCatchiestHook: false }))
      .filter((s) => !(s.startSec < ch.endSec && s.endSec > ch.startSec));
    const merged = [...cleaned, verifiedHook].sort((a, b) => a.startSec - b.startSec);
    return merged.map((s, idx) => ({ ...s, index: idx }));
  }

  // Identify the single Catchiest Hook ("La Parte Más Contagiosa") of the song!
  // Strongly favors Chorus 1 / Act I Aria with strong motif repetition & musical energy
  let bestHookIdx = -1;
  let bestHookScore = -1;
  for (let i = 0; i < built.length; i += 1) {
    const s = built[i];
    if (built.length >= 4 && (i === 0 || i === built.length - 1)) continue; // skip Intro / Outro
    if (s.noteCount < 4) continue;
    const isChorus1 = s.label === 'Chorus 1' || s.label === 'Act I · Aria';
    const isAnyChorus = /Chorus|Aria|Climax/i.test(s.label);
    const motifBonus = (s.hookPattern?.repeats || 1) * 1.4;
    const score =
      (isChorus1 ? 10 : isAnyChorus ? 6 : 2) +
      (s.repeats > 1 ? s.repeats * 3.5 : 0) +
      motifBonus +
      Math.min(3, s.noteCount / 14);
    if (score > bestHookScore) {
      bestHookScore = score;
      bestHookIdx = i;
    }
  }
  if (bestHookIdx === -1 && built.length) {
    bestHookIdx = built.length > 2 ? 1 : 0;
  }
  if (bestHookIdx >= 0 && built[bestHookIdx]) {
    built[bestHookIdx].isCatchiestHook = true;
  }

  return built;
}

export function createSectionLoopMapView(containerEl, { onSelectLoop, onClearLoop } = {}) {
  let sections = [];
  let activeLoopId = null;
  let catchyOnly = false;
  let duration = 60;

  function setSong(chart, { isOperaBoss = false, catchyOnlyMode = false } = {}) {
    sections = buildSongSections(chart, { isOperaBoss });
    duration = Math.max(1, Number(chart?.duration) || 60);
    catchyOnly = Boolean(catchyOnlyMode);
    activeLoopId = null;
    renderStructure();
  }

  function setCatchyOnly(flag) {
    catchyOnly = Boolean(flag);
    renderStructure();
  }

  function setActiveLoop(sectionId) {
    activeLoopId = sectionId || null;
    updateActiveVisuals();
  }

  function selectSectionById(sid) {
    const sec = sections.find((s) => s.id === sid);
    if (!sec) return null;
    activeLoopId = sid;
    updateActiveVisuals();
    onSelectLoop?.(sec);
    return sec;
  }

  function renderStructure() {
    if (!containerEl) return;
    const hardCount = sections.filter((s) => s.isHard).length;
    const hookSec = sections.find((s) => s.isCatchiestHook) || null;

    if (catchyOnly && hookSec) {
      containerEl.innerHTML = `
        <div class="loop-map-head">
          <div class="loop-map-title">
            <strong>⭐ JUST THE CATCHY PART · ${hookSec.label} (${hookSec.timeRange})</strong>
            <span class="loop-map-sub">Looping ONLY the catchiest vocal hook + piano chords back-to-back infinitely!</span>
          </div>
          <div class="loop-map-actions">
            <span class="loop-active-pill" id="loop-active-pill">🔁 Infinite Hook Loop</span>
            <button class="btn-ghost btn-sm" id="btn-exit-loop">🗺️ Show Full Song</button>
          </div>
        </div>
        <div class="loop-map-track catchy-only-track" id="loop-map-track">
          <div class="loop-playhead" id="loop-playhead"></div>
          <button class="loop-seg level-medium is-hook looping" data-sec-id="${hookSec.id}">
            <div class="loop-seg-top">
              <span class="loop-seg-name">⭐ ${hookSec.label}</span>
              <span class="loop-hook-badge">CATCHIEST HOOK · INFINITE LOOP</span>
            </div>
            <div class="loop-seg-time">${hookSec.timeRange} · Vocal Melody (Right Hand) + Song Chords (Left Hand)</div>
          </button>
        </div>
      `;
      containerEl.querySelector('#btn-exit-loop')?.addEventListener('click', () => {
        catchyOnly = false;
        activeLoopId = null;
        renderStructure();
        onClearLoop?.();
      });
      return;
    }
    containerEl.innerHTML = `
      <div class="loop-map-head">
        <div class="loop-map-title">
          <strong>🗺️ Song Map & Catchiest Hook</strong>
          <span class="loop-map-sub">Click any section to drill its piano pattern in a loop · 🔥 ${hardCount} Hard Part${hardCount === 1 ? '' : 's'}</span>
        </div>
        <div class="loop-map-actions">
          ${hookSec ? `<button class="btn-hook-jump" id="btn-jump-hook" title="Loop the catchiest part of this song with its live Fabrice piano pattern card!">⭐ Catchiest Hook: ${hookSec.label}</button>` : ''}
          <span class="loop-active-pill hidden" id="loop-active-pill">🔁 Looping</span>
          <button class="btn-ghost btn-sm hidden" id="btn-exit-loop">✕ Full Song</button>
        </div>
      </div>
      <div class="loop-map-track" id="loop-map-track">
        <div class="loop-playhead" id="loop-playhead"></div>
        ${sections
          .map(
            (s) => `
            <button
              class="loop-seg level-${s.level}${s.isCatchiestHook ? ' is-hook' : ''}"
              data-sec-id="${s.id}"
              title="Click to loop ${s.label} (${s.timeRange})${s.isCatchiestHook ? ' — ⭐ Catchiest Hook (Parte Más Contagiosa)!' : ''}${s.isHard ? ' — Hard Part!' : ''}${s.repeats > 1 ? ` — Repeats ×${s.repeats}` : ''}"
            >
              <div class="loop-seg-top">
                <span class="loop-seg-name">${s.isCatchiestHook ? '⭐ ' : s.isHard ? '🔥 ' : ''}${s.label}</span>
                ${s.isCatchiestHook ? `<span class="loop-hook-badge">HOOK${s.repeats > 1 ? ` ×${s.repeats}` : ''}</span>` : s.repeats > 1 ? `<span class="loop-rep-badge">×${s.repeats}</span>` : ''}
              </div>
              <div class="loop-seg-time">${s.timeRange}</div>
            </button>`
          )
          .join('')}
      </div>
    `;

    containerEl.querySelector('#btn-jump-hook')?.addEventListener('click', () => {
      if (!hookSec) return;
      if (activeLoopId === hookSec.id) {
        activeLoopId = null;
        updateActiveVisuals();
        onClearLoop?.();
      } else {
        selectSectionById(hookSec.id);
      }
    });

    containerEl.querySelectorAll('.loop-seg').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.secId;
        if (activeLoopId === sid) {
          activeLoopId = null;
          updateActiveVisuals();
          onClearLoop?.();
          return;
        }
        selectSectionById(sid);
      });
    });

    containerEl.querySelector('#btn-exit-loop')?.addEventListener('click', () => {
      activeLoopId = null;
      updateActiveVisuals();
      onClearLoop?.();
    });

    updateActiveVisuals();
  }

  function updateActiveVisuals() {
    if (!containerEl) return;
    const pill = containerEl.querySelector('#loop-active-pill');
    const exitBtn = containerEl.querySelector('#btn-exit-loop');
    const hookBtn = containerEl.querySelector('#btn-jump-hook');
    const activeSec = sections.find((s) => s.id === activeLoopId) || null;

    containerEl.querySelectorAll('.loop-seg').forEach((el) => {
      el.classList.toggle('looping', el.dataset.secId === activeLoopId);
    });

    if (hookBtn) {
      hookBtn.classList.toggle('active', Boolean(activeSec?.isCatchiestHook));
    }

    if (activeSec) {
      if (pill) {
        pill.textContent = `🔁 Looping: ${activeSec.label} (${activeSec.timeRange})`;
        pill.classList.remove('hidden');
      }
      exitBtn?.classList.remove('hidden');
    } else {
      pill?.classList.add('hidden');
      exitBtn?.classList.add('hidden');
    }
  }

  function updatePlayhead(currentTime) {
    if (!containerEl) return;
    const head = containerEl.querySelector('#loop-playhead');
    if (head) {
      const hookSec = catchyOnly ? sections.find((s) => s.isCatchiestHook) : null;
      const pct = hookSec
        ? Math.max(0, Math.min(100, ((currentTime - hookSec.startSec) / Math.max(0.5, hookSec.endSec - hookSec.startSec)) * 100))
        : Math.max(0, Math.min(100, (currentTime / duration) * 100));
      head.style.left = `${pct.toFixed(2)}%`;
    }
    containerEl.querySelectorAll('.loop-seg').forEach((el) => {
      const sec = sections.find((s) => s.id === el.dataset.secId);
      const isNow = Boolean(sec && currentTime >= sec.startSec && currentTime < sec.endSec);
      el.classList.toggle('current', isNow);
    });
  }

  return {
    setSong,
    setCatchyOnly,
    setActiveLoop,
    selectSectionById,
    updatePlayhead,
    getSections: () => sections,
    getCatchiestHook: () => sections.find((s) => s.isCatchiestHook) || null,
  };
}
