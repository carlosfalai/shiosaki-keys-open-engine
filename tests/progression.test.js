import { describe, it, expect } from 'vitest';
import {
  GRADE_TIERS,
  PIANIST_RANKS,
  VENUES,
  PIANO_VOICES,
  STARTER_SONG_IDS,
  OPERA_BOSS_IDS,
  scoreToGrade,
  gradeAtLeast,
} from '../src/game/constants.js';
import { createSaveStore } from '../src/game/progression.js';

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

describe('Task 1: Constants & 3-Slot Progression Core', () => {
  it('maps mastery scores to exact OrbitalFrames F..SSS+ grade tiers', () => {
    expect(GRADE_TIERS).toEqual(['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS', 'SSS+']);
    expect(scoreToGrade(98.5)).toBe('SSS+');
    expect(scoreToGrade(95.0)).toBe('SSS');
    expect(scoreToGrade(91.2)).toBe('SS');
    expect(scoreToGrade(85.0)).toBe('S');
    expect(scoreToGrade(78.0)).toBe('A');
    expect(scoreToGrade(70.0)).toBe('B');
    expect(scoreToGrade(35.0)).toBe('F');
    expect(gradeAtLeast('B', 'B')).toBe(true);
    expect(gradeAtLeast('C', 'B')).toBe(false);
    expect(PIANIST_RANKS).toHaveLength(6);
    expect(VENUES).toHaveLength(5);
    expect(PIANO_VOICES).toHaveLength(5);
    expect(STARTER_SONG_IDS).toHaveLength(8);
    expect(OPERA_BOSS_IDS).toHaveLength(6);
  });

  it('initializes 3 save slots and recovers safely from corrupted storage JSON (Review Focus #4)', () => {
    const storage = createMemoryStorage({
      'shiosaki_keys.slot.1': '{corrupted json!!!',
      'shiosaki_keys.slot.2': JSON.stringify({ version: 999, stars: 'bad' }),
    });
    const store = createSaveStore(storage);
    const slots = store.listSlots();
    expect(slots).toHaveLength(3);

    const s1 = store.loadSlot(1);
    expect(s1.stars).toBe(0);
    expect(s1.unlockedVenues).toContain('harbor_practice');
    expect(s1.unlockedVoices).toContain('concert_grand');
    expect(s1.unlockAll).toBe(false);

    const s2 = store.loadSlot(2);
    expect(s2.stars).toBe(0);
    expect(s2.rankIndex).toBe(0);

    // Partial schema v1 corruption (arrays/nulls/NaN strings inside bestBySong & habits)
    const partial = createMemoryStorage({
      'shiosaki_keys.slot.3': JSON.stringify({
        version: 1,
        stars: 10,
        bestBySong: { bad: null, arr: [1, 2], ok: { score: 'nan', grade: 'Z' } },
        habits: { badHabit: { cleanStreak: 'oops', sightings: 'bad' } },
      }),
    });
    const s3 = createSaveStore(partial).loadSlot(3);
    expect(s3.bestBySong.bad).toBeUndefined();
    expect(s3.habits.badHabit.sightings).toBe(0);
  });

  it('awards Stars/XP, climbs ranks, stamps Opera Boss Seals only at >= B, and promotes Coach Habits', () => {
    const store = createSaveStore(createMemoryStorage());
    let state = store.loadSlot(1);

    // Run 1: Opera Boss with grade C -> should NOT stamp Opera Boss Seal
    let res = store.recordRunResult(state, {
      songId: 'opera_burning_pier2',
      isOperaBoss: true,
      score: 64,
      accuracyPct: 68,
      maxStreak: 18,
      tier: 2,
      activeFaults: ['wrist_drop_below_keybed'],
      cleanHabits: [],
    });
    state = res.state;
    expect(res.grade).toBe('C');
    expect(state.operaBossSeals).not.toContain('opera_burning_pier2');
    expect(state.habits.wrist_drop_below_keybed.status).toBe('Working on it');

    // Run 2: Opera Boss with grade A -> stamps Opera Boss Seal & earns Stars
    res = store.recordRunResult(state, {
      songId: 'opera_burning_pier2',
      isOperaBoss: true,
      score: 84,
      accuracyPct: 86,
      maxStreak: 45,
      tier: 3,
      activeFaults: [],
      cleanHabits: ['wrist_drop_below_keybed'],
    });
    state = res.state;
    expect(res.grade).toBe('A');
    expect(state.operaBossSeals).toContain('opera_burning_pier2');
    expect(state.stars).toBeGreaterThan(0);
    expect(state.habits.wrist_drop_below_keybed.status).toBe('Training out');

    // Two more clean runs promote habit to "Now a Strength"
    for (let i = 0; i < 2; i++) {
      res = store.recordRunResult(state, {
        songId: 'theme_opening_title',
        isOperaBoss: false,
        score: 92,
        accuracyPct: 93,
        maxStreak: 60,
        tier: 3,
        activeFaults: [],
        cleanHabits: ['wrist_drop_below_keybed'],
      });
      state = res.state;
    }
    expect(state.habits.wrist_drop_below_keybed.status).toBe('Now a Strength');
    expect(state.rankIndex).toBeGreaterThanOrEqual(1);
  });

  it('handles Star purchases cleanly and supports Unlock All Practice Mode without spending Stars', () => {
    const store = createSaveStore(createMemoryStorage());
    let state = store.loadSlot(1);
    expect(store.isSongUnlocked(state, 'theme_opening_title', 0)).toBe(true);
    expect(store.isSongUnlocked(state, 'opera_sovereign_storm', 15)).toBe(false);

    // Insufficient stars -> blocked
    const failBuy = store.purchaseUnlock(state, 'venue', 'shotengai_lounge', 10);
    expect(failBuy.ok).toBe(false);

    // Grant stars & purchase
    state = { ...state, stars: 30 };
    const okBuy = store.purchaseUnlock(state, 'venue', 'shotengai_lounge', 10);
    expect(okBuy.ok).toBe(true);
    expect(okBuy.state.stars).toBe(20);
    expect(okBuy.state.unlockedVenues).toContain('shotengai_lounge');

    // Unlock All Practice Mode opens locked songs without deducting stars
    const practiceState = store.toggleUnlockAll(okBuy.state, true);
    expect(store.isSongUnlocked(practiceState, 'opera_sovereign_storm', 15)).toBe(true);
    expect(practiceState.stars).toBe(20);
  });
});
