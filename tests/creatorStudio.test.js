import { describe, it, expect } from 'vitest';
import {
  PUBLIC_DOMAIN_SAFE_CLASSICS,
  HOW_WE_DID_IT_RECIPE,
  parseLyricsInputToTimed,
  prebakeAudioBufferToChart,
  validatePrebakedSubmission,
  adaptCommunitySongToShiosaki,
} from '../src/creator/browserPrebaker.js';
import { COMMUNITY_API_BASE, PPP_PRICING } from '../src/creator/communityApi.js';

function makeSyntheticSongBuffer({ sampleRate = 22050, duration = 28, bpm = 120 } = {}) {
  const totalSamples = Math.floor(sampleRate * duration);
  const pcm = new Float32Array(totalSamples);
  const barSec = (60 / bpm) * 4;
  // 4-bar pop progression in C major: C (65.4Hz) -> G (98.0Hz) -> Am (110.0Hz) -> F (87.3Hz)
  const bars = [
    { bass: 65.41, tri: [261.63, 329.63, 392.0] },
    { bass: 98.0, tri: [392.0, 493.88, 587.33] },
    { bass: 110.0, tri: [220.0, 261.63, 329.63] },
    { bass: 87.31, tri: [349.23, 440.0, 523.25] },
  ];
  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / sampleRate;
    const barIdx = Math.floor(t / barSec) % 4;
    const ch = bars[barIdx];
    const beatPhase = (t % (60 / bpm)) / (60 / bpm);
    const env = Math.exp(-beatPhase * 2.4);
    let s = 0.55 * Math.sin(2 * Math.PI * ch.bass * t);
    for (const f of ch.tri) s += 0.14 * env * Math.sin(2 * Math.PI * f * t);
    pcm[i] = s;
  }
  return {
    sampleRate,
    duration,
    numberOfChannels: 1,
    getChannelData: () => pcm,
  };
}

describe('Creator Studio — browserPrebaker & communityApi', () => {
  it('provides 12 pre-1931 public-domain classics and a 4-step BYO-AI guide', () => {
    expect(PUBLIC_DOMAIN_SAFE_CLASSICS).toHaveLength(12);
    for (const item of PUBLIC_DOMAIN_SAFE_CLASSICS) {
      expect(item.year).toBeLessThan(1931);
      expect(item.title.length).toBeGreaterThan(2);
      expect(Array.isArray(item.chords)).toBe(true);
      expect(item.chords.length).toBeGreaterThanOrEqual(4);
    }
    expect(HOW_WE_DID_IT_RECIPE).toHaveLength(4);
  });

  it('pre-bakes synthetic PCM audio into valid 5-tier LUMI charts strictly inside MIDI 48..95 + catchyHook', () => {
    const buf = makeSyntheticSongBuffer({ duration: 32, bpm: 120 });
    const lrc = [
      '[00:02.00] Midnight harbor lights | Lumières du port',
      '[00:08.00] Play the golden keys | Joue les touches dorées',
      '[00:12.00] Shine across the bay | Brille sur la baie',
      '[00:18.00] Play the golden keys | Joue les touches dorées',
    ].join('\n');

    const baked = prebakeAudioBufferToChart(buf, {
      title: 'Harbor Sunset',
      keyHint: 'C major',
      bpmHint: 120,
      lyricsText: lrc,
    });

    expect(baked.chart.key).toBe('C major');
    expect(baked.chart.bpm).toBe(120);
    expect(baked.chart.duration).toBe(32);

    // Verify all 5 tiers are populated and strictly inside LUMI 48..95 range
    for (const tierKey of ['1', '2', '3', '4', '5']) {
      const notes = baked.chart.tiers[tierKey];
      expect(Array.isArray(notes)).toBe(true);
      expect(notes.length).toBeGreaterThanOrEqual(8);
      for (const n of notes) {
        expect(Number.isFinite(n.t)).toBe(true);
        expect(Number.isFinite(n.dur)).toBe(true);
        expect(n.dur).toBeGreaterThan(0);
        expect(n.midi).toBeGreaterThanOrEqual(48);
        expect(n.midi).toBeLessThanOrEqual(95);
        if (tierKey === '1' || tierKey === '2') {
          if (n.hand === 'L') {
            expect(n.midi).toBeGreaterThanOrEqual(48);
            expect(n.midi).toBeLessThanOrEqual(59);
          } else {
            expect(n.midi).toBeGreaterThanOrEqual(60);
            expect(n.midi).toBeLessThanOrEqual(79);
          }
        }
      }
    }

    // Verify catchyHook schema
    const hook = baked.chart.catchyHook;
    expect(hook).toBeTruthy();
    expect(hook.startSec).toBeGreaterThanOrEqual(0);
    expect(hook.endSec).toBeGreaterThan(hook.startSec);
    expect(hook.endSec).toBeLessThanOrEqual(32);
    expect(hook.fingerSteps).toHaveLength(4);
    expect(hook.noteSteps).toHaveLength(4);
    expect(hook.secondFingerSteps).toHaveLength(4);
    expect(hook.secondNoteSteps).toHaveLength(4);
    expect(hook.bassWalk).toHaveLength(4);
    expect(hook.anchorKeysLabel).toContain('(Song Chords)');
    expect(hook.repeats).toBeGreaterThanOrEqual(2);
  });

  it('parses LRC, bilingual Native | English, and plain lyrics into timed word lines', () => {
    const lrcParsed = parseLyricsInputToTimed(
      '[00:04.50] Bonjour la mer | Hello the sea\n[00:08.00] Sous les étoiles | Under the stars',
      30,
    );
    expect(lrcParsed).toHaveLength(2);
    expect(lrcParsed[0].t).toBe(4.5);
    expect(lrcParsed[0].text).toBe('Bonjour la mer');
    expect(lrcParsed[0].en).toBe('Hello the sea');
    expect(lrcParsed[0].words.map((w) => w.w)).toEqual(['Bonjour', 'la', 'mer']);

    const plainParsed = parseLyricsInputToTimed('Line one\nLine two\nLine three', 24);
    expect(plainParsed).toHaveLength(3);
    expect(plainParsed[0].t).toBeLessThan(plainParsed[1].t);
    expect(plainParsed[1].t).toBeLessThan(plainParsed[2].t);
    expect(plainParsed[2].end).toBeLessThanOrEqual(24);
  });

  it('hard-rejects modern_cover and unsigned submissions in validatePrebakedSubmission', () => {
    const buf = makeSyntheticSongBuffer({ duration: 20, bpm: 120 });
    const { chart } = prebakeAudioBufferToChart(buf, { title: 'Valid Drop', keyHint: 'C major', bpmHint: 120 });

    const coverRes = validatePrebakedSubmission({
      title: 'Pop Hit Cover',
      rightsOrigin: 'modern_cover',
      rightsSigner: 'Jane Creator',
      rightsAttested: true,
      chart,
    });
    expect(coverRes.ok).toBe(false);
    expect(coverRes.errors.some((e) => /modern copyrighted/i.test(e))).toBe(true);

    const shortSigRes = validatePrebakedSubmission({
      title: 'My Original',
      rightsOrigin: 'original',
      rightsSigner: 'Jo',
      rightsAttested: true,
      chart,
    });
    expect(shortSigRes.ok).toBe(false);

    const okRes = validatePrebakedSubmission({
      title: 'My Original',
      rightsOrigin: 'original',
      rightsSigner: 'Jane Creator',
      rightsAttested: true,
      chart,
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.errors).toEqual([]);
  });

  it('adapts both Shiosaki 5-tier and DAWG DDR-only community songs into playable Shiosaki catalog items', () => {
    const ddrOnlySong = {
      songId: 'as_1700000_abc',
      shareCode: 'DAWG-S-7K9P',
      artistHandle: 'shiba_dj',
      artistName: 'Shiba DJ',
      title: 'Alley Bounce',
      bpm: 118,
      seconds: 36,
      audioUrl: 'https://instanthpi.ai/games/dawg-songs/as_1700000_abc.mp3',
      videoUrl: 'https://instanthpi.ai/games/dawg-songs/as_1700000_abc_mv.mp4',
      creatorTier: 'optimus',
      playCount: 42,
      motionCount: 9,
      chart: { lanes: [{ t: 1, lane: 0 }] }, // DDR-only chart without piano tiers!
      lyrics: [{ t: 2, end: 5, text: 'Bounce down the pier' }],
    };

    const adapted = adaptCommunitySongToShiosaki(ddrOnlySong);
    expect(adapted.album).toBe('Community Uploads');
    expect(adapted.isCommunitySong).toBe(true);
    expect(adapted.shareCode).toBe('DAWG-S-7K9P');
    expect(adapted.videoUrl).toBe(ddrOnlySong.videoUrl);
    expect(adapted.inlineChart.tiers['1'].length).toBeGreaterThanOrEqual(8);
    expect(adapted.inlineChart.tiers['2'].length).toBeGreaterThanOrEqual(8);
    expect(adapted.inlineChart.catchyHook.bassWalk).toHaveLength(4);
    expect(adapted.inlineLyrics).toHaveLength(1);
    for (const n of [...adapted.inlineChart.tiers['1'], ...adapted.inlineChart.tiers['2']]) {
      expect(n.midi).toBeGreaterThanOrEqual(48);
      expect(n.midi).toBeLessThanOrEqual(95);
    }
  });

  it('enforces strictly single pay-per-song + subscriber passes with ZERO song packs / bundles in PPP_PRICING', () => {
    expect(COMMUNITY_API_BASE).toBe('https://hub.instanthpi.ai/dawg-api');
    expect(PPP_PRICING.multipliers).toEqual({ high: 1.0, mid: 0.5, emerging: 0.2 });
    expect(PPP_PRICING.formatPrice(399, 'high')).toBe('$3.99');
    expect(PPP_PRICING.formatPrice(399, 'mid')).toBe('$2.00');
    expect(PPP_PRICING.formatPrice(399, 'emerging')).toBe('$0.80');
    expect(PPP_PRICING.formatPrice(999, 'high')).toBe('$9.99');
    expect(PPP_PRICING.formatPrice(499, 'high', '/mo')).toBe('$4.99/mo');
    expect(PPP_PRICING.formatPrice(999, 'high', '/mo')).toBe('$9.99/mo');

    const serialized = JSON.stringify(PPP_PRICING).toLowerCase();
    expect(serialized).not.toMatch(/pack|bundle|5-song|ep_pack|dlc/);
  });
});
