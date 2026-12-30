import { describe, it, expect } from 'vitest';
import {
  ALLOWED_TIP_DOMAINS,
  sanitizeDirectTipUrl,
  isIosAppStoreBuild,
} from '../src/creator/communityApi.js';
import {
  saveSongOffline,
  downloadSongsBatchOffline,
  listOfflineSongs,
  getOfflineSongHydrated,
  isSongSavedOffline,
  removeOfflineSong,
  exportDlcPackJson,
  parseImportedDlcPackJson,
} from '../src/creator/offlineVault.js';

function makeMockSong(id, title) {
  return {
    id: `community-${id}`,
    songId: id,
    title,
    artist: 'Harbor Pianist',
    artistHandle: 'harbor_pianist',
    artistTipUrl: 'https://ko-fi.com/harborpianist',
    artistTipLabel: 'Buy me a matcha',
    bpm: 110,
    key: 'C major',
    duration: 24,
    shareCode: `DAWG-S-${id.slice(-4).toUpperCase()}`,
    audioUrl: `https://raw.githubusercontent.com/carlosfalai/shiosaki-song-vault/main/songs/${id}/audio.wav`,
    inlineChart: {
      songId: `community-${id}`,
      bpm: 110,
      duration: 24,
      key: 'C major',
      scalePcs: [0, 2, 4, 5, 7, 9, 11],
      catchyHook: {
        label: `Chorus 1 · ${title}`,
        startSec: 4,
        endSec: 12,
        fingerSteps: ['1', '3', '5', '3'],
        noteSteps: ['C4', 'E4', 'G4', 'E4'],
        secondFingerSteps: ['1', '3', '5', '3'],
        secondNoteSteps: ['G4', 'B4', 'D5', 'B4'],
        bassWalk: ['C', 'G', 'Am', 'F'],
        anchorKeysLabel: 'C · G · Am · F (Song Chords)',
        repeats: 2,
      },
      tiers: {
        '1': [{ t: 0, dur: 0.5, midi: 60, hand: 'R', vel: 90, bar: 0 }],
        '2': [{ t: 0, dur: 0.5, midi: 48, hand: 'L', vel: 82, bar: 0 }],
        '3': [{ t: 0, dur: 0.5, midi: 64, hand: 'R', vel: 90, bar: 0 }],
        '4': [{ t: 0, dur: 0.5, midi: 67, hand: 'R', vel: 90, bar: 0 }],
        '5': [{ t: 0, dur: 0.5, midi: 72, hand: 'R', vel: 90, bar: 0 }],
      },
    },
    inlineLyrics: [{ t: 2, end: 6, text: 'Harbor glow', en: 'Harbor glow', words: [{ w: 'Harbor', s: 2, e: 4 }, { w: 'glow', s: 4, e: 6 }] }],
  };
}

describe('Direct Musician Tip Links & Apple 3.1.1 Guard', () => {
  it('allows empty tip URL and allowlisted HTTPS creator payment domains', () => {
    expect(ALLOWED_TIP_DOMAINS).toContain('ko-fi.com');
    expect(ALLOWED_TIP_DOMAINS).toContain('paypal.me');
    expect(ALLOWED_TIP_DOMAINS).toContain('bandcamp.com');

    expect(sanitizeDirectTipUrl('')).toEqual({ ok: true, tipUrl: '', tipLabel: '', provider: '' });

    const kofi = sanitizeDirectTipUrl('https://ko-fi.com/shiosakipianist', 'Tip on Ko-fi');
    expect(kofi.ok).toBe(true);
    expect(kofi.provider).toBe('Ko-fi');
    expect(kofi.tipLabel).toBe('Tip on Ko-fi');

    const bandcamp = sanitizeDirectTipUrl('https://harborjazz.bandcamp.com/album/pier-nights');
    expect(bandcamp.ok).toBe(true);
    expect(bandcamp.provider).toBe('Bandcamp');

    const gumroad = sanitizeDirectTipUrl('https://minatosound.gumroad.com/l/sheets');
    expect(gumroad.ok).toBe(true);
    expect(gumroad.provider).toBe('Gumroad');

    const stripeLink = sanitizeDirectTipUrl('https://buy.stripe.com/test_abc123');
    expect(stripeLink.ok).toBe(true);
    expect(stripeLink.provider).toBe('Stripe');
  });

  it('hard-rejects HTTP, credentials, javascript:, and non-allowlisted domains', () => {
    expect(sanitizeDirectTipUrl('http://ko-fi.com/insecure').ok).toBe(false);
    expect(sanitizeDirectTipUrl('https://evil.example/pay').ok).toBe(false);
    expect(sanitizeDirectTipUrl('https://user:pass@ko-fi.com/test').ok).toBe(false);
    expect(sanitizeDirectTipUrl('javascript:alert(1)').ok).toBe(false);
    expect(sanitizeDirectTipUrl('https://ko-fi.com.evil.com/phish').ok).toBe(false);
  });

  it('detects iOS App Store native shell builds cleanly for Apple 3.1.1 hiding', () => {
    expect(isIosAppStoreBuild({ iosAppStore: true })).toBe(true);
    expect(isIosAppStoreBuild({ iosAppStore: false })).toBe(false);
    expect(isIosAppStoreBuild({ capacitorPlatform: 'ios' })).toBe(true);
    expect(isIosAppStoreBuild({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)', webkitMessageHandlers: true })).toBe(true);
    expect(isIosAppStoreBuild({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' })).toBe(false);
  });
});

describe('Offline DLC Vault & .shiosakipack.json Export/Import', () => {
  it('saves, hydrates, lists, batch-downloads, and removes offline songs', async () => {
    const fakeWav = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]).buffer;
    const mockFetch = async () => ({
      ok: true,
      headers: { get: () => 'audio/wav' },
      arrayBuffer: async () => fakeWav.slice(0),
    });

    const s1 = makeMockSong('vault_0001', 'Pier Lanterns');
    const s2 = makeMockSong('vault_0002', 'Rainy Shotengai');
    const s3 = makeMockSong('vault_0003', 'Cedar Dawn');

    const saved1 = await saveSongOffline(s1, { fetchImpl: mockFetch });
    expect(saved1.id).toBe('community-vault_0001');
    expect(saved1.album).toBe('Downloaded Offline');
    expect(saved1.hasAudioBlob).toBe(true);
    expect(saved1.bytes).toBe(12);
    expect(await isSongSavedOffline('community-vault_0001')).toBe(true);
    expect(await isSongSavedOffline('vault_0001')).toBe(true);

    const progressSteps = [];
    const batch = await downloadSongsBatchOffline([s2, s3], {
      fetchImpl: mockFetch,
      onProgress: (p) => progressSteps.push(p.done),
    });
    expect(batch.ok).toBe(true);
    expect(batch.saved).toHaveLength(2);
    expect(progressSteps).toEqual([1, 2]);

    const list = await listOfflineSongs();
    expect(list.length).toBeGreaterThanOrEqual(3);

    const hydrated = await getOfflineSongHydrated('vault_0002');
    expect(hydrated).toBeTruthy();
    expect(hydrated.title).toBe('Rainy Shotengai');
    expect(hydrated.inlineChart.catchyHook.bassWalk).toEqual(['C', 'G', 'Am', 'F']);

    await removeOfflineSong('vault_0001');
    await removeOfflineSong('vault_0002');
    await removeOfflineSong('vault_0003');
    expect(await isSongSavedOffline('vault_0001')).toBe(false);
  });

  it('roundtrips multi-song and single-song .shiosakipack.json DLC packs cleanly', () => {
    const s1 = makeMockSong('pack_a1b2', 'Midnight Pier');
    const s2 = makeMockSong('pack_c3d4', 'Golden Harbor');
    const jsonStr = exportDlcPackJson(
      {
        title: 'Harbor Nights Album',
        kind: 'album',
        shareCode: 'DAWG-A-9K2M',
        ownerHandle: 'harbor_pianist',
        tipUrl: 'https://ko-fi.com/harborpianist',
      },
      [s1, s2],
    );

    const parsed = parseImportedDlcPackJson(jsonStr);
    expect(parsed.ok).toBe(true);
    expect(parsed.meta.title).toBe('Harbor Nights Album');
    expect(parsed.meta.kind).toBe('album');
    expect(parsed.meta.shareCode).toBe('DAWG-A-9K2M');
    expect(parsed.songs).toHaveLength(2);
    expect(parsed.songs[0].title).toBe('Midnight Pier');
    expect(parsed.songs[1].inlineChart.catchyHook.bassWalk).toEqual(['C', 'G', 'Am', 'F']);

    const bad = parseImportedDlcPackJson('{not valid json');
    expect(bad.ok).toBe(false);
    expect(bad.error).toBe('invalid_json');
  });
});
