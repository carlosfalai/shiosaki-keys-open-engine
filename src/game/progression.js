import {
  PIANIST_RANKS,
  STARTER_SONG_IDS,
  scoreToGrade,
  gradeAtLeast,
} from './constants.js';

const SCHEMA_VERSION = 1;
const SLOT_IDS = [1, 2, 3];

export function createDefaultSlotState(slotId = 1) {
  return {
    version: SCHEMA_VERSION,
    slotId,
    playerName: `Pianist ${slotId}`,
    stars: 0,
    xp: 0,
    rankIndex: 0,
    activeVenueId: 'harbor_practice',
    activeVoiceId: 'concert_grand',
    unlockedVenues: ['harbor_practice'],
    unlockedVoices: ['concert_grand'],
    unlockedSongs: [...STARTER_SONG_IDS],
    operaBossSeals: [],
    unlockAll: false,
    playMode: 'color_follow',
    bestBySong: {},
    habits: {},
    totalRuns: 0,
    updatedAt: null,
  };
}

function sanitizeSlotState(raw, slotId) {
  const def = createDefaultSlotState(slotId);
  if (!raw || typeof raw !== 'object' || raw.version !== SCHEMA_VERSION) {
    return def;
  }
  const num = (v, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback);
  const strArr = (v, fallback) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : fallback);

  const unlockedVenues = Array.from(new Set(['harbor_practice', ...strArr(raw.unlockedVenues, def.unlockedVenues)]));
  const unlockedVoices = Array.from(new Set(['concert_grand', ...strArr(raw.unlockedVoices, def.unlockedVoices)]));
  const unlockedSongs = Array.from(new Set([...STARTER_SONG_IDS, ...strArr(raw.unlockedSongs, def.unlockedSongs)]));
  const operaBossSeals = Array.from(new Set(strArr(raw.operaBossSeals, [])));

  const cleanBestBySong = {};
  if (raw.bestBySong && typeof raw.bestBySong === 'object' && !Array.isArray(raw.bestBySong)) {
    for (const [sid, val] of Object.entries(raw.bestBySong)) {
      if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
      cleanBestBySong[sid] = {
        score: Math.round(num(val.score, 0)),
        grade: typeof val.grade === 'string' && ['F','E','D','C','B','A','S','SS','SSS','SSS+'].includes(val.grade) ? val.grade : 'F',
        accuracyPct: Math.round(num(val.accuracyPct, 0)),
        maxStreak: Math.floor(num(val.maxStreak, 0)),
        highestTier: Math.max(1, Math.min(5, Math.floor(num(val.highestTier, 1)))),
      };
    }
  }

  const cleanHabits = {};
  if (raw.habits && typeof raw.habits === 'object' && !Array.isArray(raw.habits)) {
    for (const [hid, val] of Object.entries(raw.habits)) {
      if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
      cleanHabits[hid] = {
        cleanStreak: Math.floor(num(val.cleanStreak, 0)),
        sightings: Math.floor(num(val.sightings, 0)),
        status: ['Working on it', 'Training out', 'Now a Strength'].includes(val.status) ? val.status : 'Working on it',
      };
    }
  }

  const xp = num(raw.xp, 0);
  return {
    ...def,
    playerName: typeof raw.playerName === 'string' && raw.playerName.trim() ? raw.playerName.trim().slice(0, 28) : def.playerName,
    stars: Math.floor(num(raw.stars, 0)),
    xp: Math.floor(xp),
    rankIndex: computeRankIndex(xp),
    activeVenueId: unlockedVenues.includes(raw.activeVenueId) ? raw.activeVenueId : 'harbor_practice',
    activeVoiceId: unlockedVoices.includes(raw.activeVoiceId) ? raw.activeVoiceId : 'concert_grand',
    unlockedVenues,
    unlockedVoices,
    unlockedSongs,
    operaBossSeals,
    unlockAll: Boolean(raw.unlockAll),
    playMode: raw.playMode === 'waterfall' ? 'waterfall' : 'color_follow',
    bestBySong: cleanBestBySong,
    habits: cleanHabits,
    totalRuns: Math.floor(num(raw.totalRuns, 0)),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
  };
}

export function computeRankIndex(xp) {
  let idx = 0;
  for (let i = 0; i < PIANIST_RANKS.length; i += 1) {
    if (xp >= PIANIST_RANKS[i].minXp) idx = i;
  }
  return idx;
}

export function computeRunRewards({ score, tier = 1, maxStreak = 0, isOperaBoss = false }) {
  const grade = scoreToGrade(score);
  const tierBonus = Math.max(1, Math.min(5, Number(tier) || 1));
  const baseStars =
    gradeAtLeast(grade, 'SSS') ? 8 :
    gradeAtLeast(grade, 'S') ? 6 :
    gradeAtLeast(grade, 'A') ? 5 :
    gradeAtLeast(grade, 'B') ? 4 :
    gradeAtLeast(grade, 'C') ? 2 : 1;
  const operaBonus = isOperaBoss && gradeAtLeast(grade, 'B') ? 4 : 0;
  const starsEarned = baseStars + Math.floor(tierBonus / 2) + operaBonus;
  const xpEarned = Math.round(score * (1 + tierBonus * 0.25) + Math.min(100, maxStreak) + (operaBonus ? 80 : 0));
  return { grade, starsEarned, xpEarned };
}

function updateHabits(prevHabits, activeFaults = [], cleanHabits = []) {
  const next = { ...prevHabits };
  for (const fault of activeFaults) {
    const prev = next[fault] || { cleanStreak: 0, sightings: 0, status: 'Working on it' };
    next[fault] = {
      cleanStreak: 0,
      sightings: prev.sightings + 1,
      status: 'Working on it',
    };
  }
  for (const habit of cleanHabits) {
    if (activeFaults.includes(habit)) continue;
    const prev = next[habit];
    if (!prev) continue;
    const cleanStreak = (prev.cleanStreak || 0) + 1;
    const status = cleanStreak >= 3 ? 'Now a Strength' : 'Training out';
    next[habit] = {
      ...prev,
      cleanStreak,
      status,
    };
  }
  return next;
}

export function createSaveStore(storage = globalThis.localStorage) {
  const keyFor = (slotId) => `shiosaki_keys.slot.${slotId}`;

  function loadSlot(slotId) {
    try {
      const text = storage?.getItem?.(keyFor(slotId));
      if (!text) return createDefaultSlotState(slotId);
      const parsed = JSON.parse(text);
      return sanitizeSlotState(parsed, slotId);
    } catch {
      return createDefaultSlotState(slotId);
    }
  }

  function saveSlot(slotId, state) {
    const clean = sanitizeSlotState({ ...state, slotId, updatedAt: new Date().toISOString() }, slotId);
    try {
      storage?.setItem?.(keyFor(slotId), JSON.stringify(clean));
    } catch {
      // Storage quota or private mode; return clean state in memory
    }
    return clean;
  }

  function resetSlot(slotId) {
    const def = createDefaultSlotState(slotId);
    try {
      storage?.removeItem?.(keyFor(slotId));
    } catch {
      // ignore
    }
    return def;
  }

  function listSlots() {
    return SLOT_IDS.map((id) => {
      const s = loadSlot(id);
      return {
        slotId: id,
        playerName: s.playerName,
        stars: s.stars,
        rank: PIANIST_RANKS[s.rankIndex],
        totalRuns: s.totalRuns,
        operaBossSeals: s.operaBossSeals.length,
        updatedAt: s.updatedAt,
      };
    });
  }

  function recordRunResult(state, runResult) {
    const {
      songId,
      isOperaBoss = false,
      score = 0,
      accuracyPct = 0,
      maxStreak = 0,
      tier = 1,
      activeFaults = [],
      cleanHabits = [],
    } = runResult;

    const { grade, starsEarned, xpEarned } = computeRunRewards({
      score,
      tier,
      maxStreak,
      isOperaBoss,
    });

    const newXp = state.xp + xpEarned;
    const newRankIndex = computeRankIndex(newXp);
    const rankedUp = newRankIndex > state.rankIndex;

    const operaClearedNow = Boolean(isOperaBoss && gradeAtLeast(grade, 'B'));
    const newOperaSeal = operaClearedNow && !state.operaBossSeals.includes(songId);
    const operaBossSeals = newOperaSeal
      ? [...state.operaBossSeals, songId]
      : [...state.operaBossSeals];

    const prevBest = state.bestBySong[songId];
    const bestScore = Math.max(prevBest?.score || 0, Math.round(score));
    const bestGrade = prevBest && gradeAtLeast(prevBest.grade, grade) ? prevBest.grade : grade;

    const nextState = saveSlot(state.slotId, {
      ...state,
      stars: state.stars + starsEarned,
      xp: newXp,
      rankIndex: newRankIndex,
      operaBossSeals,
      totalRuns: state.totalRuns + 1,
      bestBySong: {
        ...state.bestBySong,
        [songId]: {
          score: bestScore,
          grade: bestGrade,
          accuracyPct: Math.max(prevBest?.accuracyPct || 0, Math.round(accuracyPct)),
          maxStreak: Math.max(prevBest?.maxStreak || 0, maxStreak),
          highestTier: Math.max(prevBest?.highestTier || 1, tier),
        },
      },
      habits: updateHabits(state.habits, activeFaults, cleanHabits),
    });

    return {
      state: nextState,
      grade,
      starsEarned,
      xpEarned,
      rankedUp,
      newRank: PIANIST_RANKS[newRankIndex],
      operaClearedNow,
      newOperaSeal,
    };
  }

  function isSongUnlocked(state, songId, songCost = 0) {
    if (state.unlockAll) return true;
    if (songCost <= 0) return true;
    return state.unlockedSongs.includes(songId);
  }

  function purchaseUnlock(state, category, itemId, cost) {
    const price = Math.max(0, Math.floor(Number(cost) || 0));
    const field =
      category === 'venue' ? 'unlockedVenues' :
      category === 'voice' ? 'unlockedVoices' :
      category === 'song' ? 'unlockedSongs' : null;
    if (!field) return { ok: false, reason: 'invalid_category', state };
    if (state[field].includes(itemId)) return { ok: true, alreadyOwned: true, state };
    if (state.stars < price) return { ok: false, reason: 'insufficient_stars', state };

    const patch = {
      ...state,
      stars: state.stars - price,
      [field]: [...state[field], itemId],
    };
    if (category === 'venue') patch.activeVenueId = itemId;
    if (category === 'voice') patch.activeVoiceId = itemId;
    const saved = saveSlot(state.slotId, patch);
    return { ok: true, state: saved };
  }

  function toggleUnlockAll(state, enabled) {
    return saveSlot(state.slotId, { ...state, unlockAll: Boolean(enabled) });
  }

  return {
    listSlots,
    loadSlot,
    saveSlot,
    resetSlot,
    recordRunResult,
    purchaseUnlock,
    toggleUnlockAll,
    isSongUnlocked,
  };
}
