import { VENUE_BACKDROP_ART, PIANO_VOICE_ART } from '../ui/artManifest.js';

export const GRADE_TIERS = ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS', 'SSS+'];

export function scoreToGradeIndex(score) {
  const s = Math.max(0, Math.min(100, Number(score) || 0));
  if (s >= 98) return 9;
  if (s >= 95) return 8;
  if (s >= 91) return 7;
  if (s >= 85) return 6;
  if (s >= 78) return 5;
  if (s >= 70) return 4;
  if (s >= 60) return 3;
  if (s >= 50) return 2;
  if (s >= 40) return 1;
  return 0;
}

export function scoreToGrade(score) {
  return GRADE_TIERS[scoreToGradeIndex(score)];
}

export function gradeAtLeast(grade, minimumGrade) {
  const a = GRADE_TIERS.indexOf(grade);
  const b = GRADE_TIERS.indexOf(minimumGrade);
  if (a < 0 || b < 0) return false;
  return a >= b;
}

export const PIANIST_RANKS = [
  { id: 'harbor_apprentice', name: 'Harbor Apprentice', minXp: 0, badge: 'I' },
  { id: 'alley_keys', name: 'Alley Keys', minXp: 150, badge: 'II' },
  { id: 'shotengai_regular', name: 'Shotengai Regular', minXp: 450, badge: 'III' },
  { id: 'minato_sessionist', name: 'Minato Sessionist', minXp: 950, badge: 'IV' },
  { id: 'pier2_soloist', name: 'Pier 2 Soloist', minXp: 1700, badge: 'V' },
  { id: 'grand_opera_maestro', name: 'Grand Opera Maestro', minXp: 2800, badge: 'VI' },
];

export const VENUES = [
  {
    id: 'harbor_practice',
    name: 'Harbor Practice Room',
    subtitle: 'Warm timber loft above the Shiosaki docks',
    cost: 0,
    artUrl: VENUE_BACKDROP_ART.harbor_practice,
    accent: '#38bdf8',
    glow: '#fbbf24',
  },
  {
    id: 'shotengai_lounge',
    name: 'Rainy Shotengai Lounge',
    subtitle: 'Lantern glow and wet stone melodies',
    cost: 10,
    artUrl: VENUE_BACKDROP_ART.shotengai_lounge,
    accent: '#f59e0b',
    glow: '#f97316',
  },
  {
    id: 'minato_studio',
    name: 'Minato Sound Studio',
    subtitle: 'Cedar listening bar & analog tape warmth',
    cost: 22,
    artUrl: VENUE_BACKDROP_ART.minato_studio,
    accent: '#22d3ee',
    glow: '#a78bfa',
  },
  {
    id: 'pier2_sunset',
    name: 'Pier 2 Sunset Stage',
    subtitle: 'Sea breeze grand piano beside the breakwater',
    cost: 40,
    artUrl: VENUE_BACKDROP_ART.pier2_sunset,
    accent: '#fb7185',
    glow: '#fbbf24',
  },
  {
    id: 'opera_cathedral',
    name: 'Grand Opera Cathedral',
    subtitle: 'Cathedral of One Hundred Lanterns recital hall',
    cost: 65,
    artUrl: VENUE_BACKDROP_ART.opera_cathedral,
    accent: '#f43f5e',
    glow: '#fde047',
  },
];

export const PIANO_VOICES = [
  {
    id: 'concert_grand',
    name: 'Concert Grand',
    description: 'Rich resonant acoustic concert piano',
    artUrl: PIANO_VOICE_ART.concert_grand,
    cost: 0,
  },
  {
    id: 'felt_upright',
    name: 'Warm Felt Upright',
    description: 'Intimate muted studio felt tone for late-night practice',
    artUrl: PIANO_VOICE_ART.felt_upright,
    cost: 8,
  },
  {
    id: 'rhodes_electric',
    name: 'Side-B Rhodes Electric',
    description: 'Silky 1980s Shiosaki coastal lounge bell electric piano',
    artUrl: PIANO_VOICE_ART.rhodes_electric,
    cost: 16,
  },
  {
    id: 'cathedral_opera',
    name: 'Cathedral Organ & Piano',
    description: 'Grand piano layered with symphonic opera pipe shimmer',
    artUrl: PIANO_VOICE_ART.cathedral_opera,
    cost: 28,
  },
  {
    id: 'harbor_synth',
    name: 'Harbor Synth Keys',
    description: 'Luminous poly-synth brass & celesta sparkle',
    artUrl: PIANO_VOICE_ART.harbor_synth,
    cost: 40,
  },
];

export const OPERA_BOSS_IDS = [
  'opera_burning_pier2',
  'opera_sovereign_storm',
  'opera_elder_mochi_snow',
  'opera_sixth_lock_abyss',
  'opera_nunosaki_final',
  'opera_hyakki_cathedral',
];

export const STARTER_SONG_IDS = [
  'zh-wo-de-beijing-chulian-my-first-love-in-beijing',
  'zh-hope-is-my-starlight',
  'theme_opening_title',
  'theme_shotengai_rain',
  'shop_harbor_audio_row',
  'opera_elder_mochi_snow',
  'opera_burning_pier2',
  '00-theme-overnight-delivery',
];
