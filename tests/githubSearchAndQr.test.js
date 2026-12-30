import { describe, it, expect } from 'vitest';
import {
  encodeQrMatrix,
  renderQrCodeSvg,
  sanitizeCustomQrDataUrl,
} from '../src/creator/qrCodeSvg.js';
import {
  OFFICIAL_VAULT_REPO,
  parseGithubRepoSpec,
  searchGithubSongsAndAlbums,
  inspectCustomGithubRepo,
  savePinnedGithubAlbum,
  listPinnedGithubAlbums,
  removePinnedGithubAlbum,
  checkPinnedGithubAlbumsForNewTracks,
  buildGithubAlbumJson,
  pushSongDirectlyToUserGithubRepo,
} from '../src/creator/githubCatalogSearch.js';
import { FREE_CREATOR_POLICY } from '../src/creator/communityApi.js';

describe('Offline ISO/IEC 18004 QR Code SVG Generator & Custom QR Security', () => {
  it('encodes valid QR matrices with finder patterns at all 3 corners and renders crisp SVGs', () => {
    const shortQr = encodeQrMatrix('https://paypal.me/harbor');
    expect(shortQr).toBeTruthy();
    expect([21, 25, 29, 33, 37, 41, 45]).toContain(shortQr.size);
    expect(shortQr.modules).toHaveLength(shortQr.size);

    // Check 7x7 finder outer dark ring & 3x3 dark core at all 3 corners (TL, TR, BL)
    const n = shortQr.size;
    const corners = [[0, 0], [0, n - 7], [n - 7, 0]];
    for (const [r0, c0] of corners) {
      expect(shortQr.modules[r0][c0]).toBe(true);
      expect(shortQr.modules[r0][c0 + 6]).toBe(true);
      expect(shortQr.modules[r0 + 6][c0]).toBe(true);
      expect(shortQr.modules[r0 + 1][c0 + 1]).toBe(false);
      expect(shortQr.modules[r0 + 3][c0 + 3]).toBe(true);
    }

    // Longer URL exercises higher version (V3..V7)
    const zelleSvg = renderQrCodeSvg('Zelle: harbor.music@example.com | https://ko-fi.com/harborpianist');
    expect(zelleSvg.startsWith('<svg ')).toBe(true);
    expect(zelleSvg).toContain('<path d="M');
    expect(zelleSvg.endsWith('</svg>')).toBe(true);
    expect(renderQrCodeSvg('')).toBe('');
  });

  it('rejects SVG/HTML/XSS payloads in sanitizeCustomQrDataUrl and accepts clean PNG/JPEG/WebP data URLs', () => {
    const fakePng = `data:image/png;base64,${'A'.repeat(64)}`;
    const fakeWebp = `data:image/webp;base64,${'B'.repeat(64)}`;
    expect(sanitizeCustomQrDataUrl('')).toEqual({ ok: true, dataUrl: '', error: '' });
    expect(sanitizeCustomQrDataUrl(fakePng).ok).toBe(true);
    expect(sanitizeCustomQrDataUrl(fakeWebp).ok).toBe(true);

    const svgXss = `data:image/svg+xml;base64,${'C'.repeat(64)}`;
    const htmlXss = `data:text/html;base64,${'D'.repeat(64)}`;
    const jsUrl = 'javascript:alert(1)';
    expect(sanitizeCustomQrDataUrl(svgXss).ok).toBe(false);
    expect(sanitizeCustomQrDataUrl(htmlXss).ok).toBe(false);
    expect(sanitizeCustomQrDataUrl(jsUrl).ok).toBe(false);
  });
});

describe('In-Game GitHub Song & Album Explorer + 100% Free Creator Policy', () => {
  it('exposes 100% free creator policy ($0 upload, 0% cut)', () => {
    expect(FREE_CREATOR_POLICY).toEqual({
      uploadCents: 0,
      platformCutPct: 0,
      directPeerTipsOnly: true,
    });
    expect(OFFICIAL_VAULT_REPO).toBe('carlosfalai/shiosaki-song-vault');
  });

  it('parses owner/repo, owner/repo@branch, and full GitHub URLs cleanly', () => {
    expect(parseGithubRepoSpec('carlosfalai/shiosaki-song-vault')).toEqual({
      owner: 'carlosfalai',
      repo: 'shiosaki-song-vault',
      branch: 'main',
    });
    expect(parseGithubRepoSpec('indieband/piano-drops@release')).toEqual({
      owner: 'indieband',
      repo: 'piano-drops',
      branch: 'release',
    });
    expect(parseGithubRepoSpec('https://github.com/indieband/piano-drops/tree/v2')).toEqual({
      owner: 'indieband',
      repo: 'piano-drops',
      branch: 'v2',
    });
    expect(parseGithubRepoSpec('not a valid repo!!')).toBeNull();
  });

  it('searches official vault index (Shiosaki Pet) and public GitHub topic repos via mocked fetch', async () => {
    const mockFetch = async (url) => {
      if (url.includes('/albums/index.json')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            vault: 'carlosfalai/shiosaki-song-vault',
            version: 1,
            albums: [
              {
                id: 'shiosaki-pet',
                title: 'Shiosaki Pet',
                artist: 'Shiosaki Pet Studio',
                description: '40 original harbor and sanctuary piano tracks',
                trackCount: 40,
                coverUrl: 'library/covers/theme_bunta.jpg',
                manifestUrl: 'albums/shiosaki-pet/shiosaki-album.json',
                tags: ['shiosaki pet', 'ost', 'piano'],
              },
            ],
          }),
        };
      }
      if (url.includes('/albums/shiosaki-pet/shiosaki-album.json')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            format: 'shiosaki-keys-album-v1',
            id: 'shiosaki-pet',
            title: 'Shiosaki Pet',
            artist: 'Shiosaki Pet Studio',
            tracks: [
              {
                id: 'theme_bunta',
                title: 'Master Bunta Ramen Alley',
                bpm: 86,
                key: 'G major',
                duration: 126.5,
                audioUrl: 'library/audio/theme_bunta.mp3',
                chartUrl: 'library/charts/theme_bunta.json',
              },
            ],
          }),
        };
      }
      if (url.includes('api.github.com/search/repositories')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            items: [
              {
                full_name: 'harborpianist/midnight-etudes',
                name: 'midnight-etudes',
                owner: { login: 'harborpianist' },
                description: 'Original Shiosaki Keys piano album',
                stargazers_count: 14,
                default_branch: 'main',
                html_url: 'https://github.com/harborpianist/midnight-etudes',
                topics: ['shiosaki-keys-songs'],
              },
            ],
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    };

    const res = await searchGithubSongsAndAlbums('Shiosaki Pet', { fetchImpl: mockFetch });
    expect(res.albums).toHaveLength(1);
    expect(res.albums[0].id).toBe('shiosaki-pet');
    expect(res.songs).toHaveLength(1);
    expect(res.songs[0].id).toBe('theme_bunta');
    expect(res.songs[0].isGithubSong).toBe(true);
    expect(res.repos).toHaveLength(1);
    expect(res.repos[0].fullName).toBe('harborpianist/midnight-etudes');
  });

  it('inspects custom GitHub repos, pins albums, and builds valid shiosaki-album.json manifests', async () => {
    const customFetch = async (url) => {
      if (url.endsWith('/shiosaki-album.json')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            format: 'shiosaki-keys-album-v1',
            id: 'pier-etudes',
            title: 'Pier Etudes',
            artist: 'Harbor Pianist',
            tipHandle: 'Zelle: harbor@example.com',
            tracks: [
              { id: 'etude-1', title: 'Dawn Etude', bpm: 92, key: 'C major', duration: 90, audioUrl: 'audio/etude-1.mp3' },
            ],
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    };

    const insp = await inspectCustomGithubRepo('harborpianist/pier-etudes', { fetchImpl: customFetch });
    expect(insp.ok).toBe(true);
    expect(insp.kind).toBe('album_manifest');
    expect(insp.tracks).toHaveLength(1);
    expect(insp.tracks[0].artistTipHandle).toBe('Zelle: harbor@example.com');
    expect(insp.tracks[0].audioUrl).toBe('https://raw.githubusercontent.com/harborpianist/pier-etudes/main/audio/etude-1.mp3');

    savePinnedGithubAlbum(insp.albums[0]);
    expect(listPinnedGithubAlbums().some((a) => a.id === 'pier-etudes')).toBe(true);
    removePinnedGithubAlbum('pier-etudes');
    expect(listPinnedGithubAlbums().some((a) => a.id === 'pier-etudes')).toBe(false);

    const manifestStr = buildGithubAlbumJson(
      {
        title: 'My Free Harbor Album',
        artist: 'Indie Composer',
        tipUrl: 'https://paypal.me/indiecomposer',
        tipHandle: 'Zelle: indie@music.org',
      },
      [{ id: 'track-1', title: 'Sunrise Keys', bpm: 100, key: 'D major', duration: 84, audioUrl: 'audio/track-1.mp3' }],
    );
    const parsed = JSON.parse(manifestStr);
    expect(parsed.format).toBe('shiosaki-keys-album-v1');
    expect(parsed.tipHandle).toBe('Zelle: indie@music.org');
    expect(parsed.tracks).toHaveLength(1);
  });

  it('detects newly published tracks on pinned GitHub albums via checkPinnedGithubAlbumsForNewTracks without duplicates', async () => {
    savePinnedGithubAlbum({
      id: 'harbor-live-watch',
      title: 'Harbor Live Etudes',
      artist: 'Harbor Pianist',
      repo: 'harborpianist/live-etudes',
      manifestUrl: 'https://raw.githubusercontent.com/harborpianist/live-etudes/main/shiosaki-album.json',
      knownTrackIds: ['etude-1'],
    });
    savePinnedGithubAlbum({
      id: 'offline-broken-album',
      title: 'Offline Album',
      artist: 'Ghost',
      repo: 'ghost/offline-repo',
      manifestUrl: 'https://raw.githubusercontent.com/ghost/offline-repo/main/shiosaki-album.json',
      knownTrackIds: [],
    });

    const mockFetch = async (url) => {
      if (url.includes('harborpianist/live-etudes')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            format: 'shiosaki-keys-album-v1',
            id: 'harbor-live-watch',
            title: 'Harbor Live Etudes',
            artist: 'Harbor Pianist',
            tracks: [
              { id: 'etude-1', title: 'Dawn Etude', bpm: 92, key: 'C major', duration: 90, audioUrl: 'audio/etude-1.mp3' },
              { id: 'etude-2', title: 'Midnight Nocturne Solo', bpm: 84, key: 'A minor', duration: 112, audioUrl: 'audio/etude-2.mp3' },
            ],
          }),
        };
      }
      throw new Error('network_offline');
    };

    const alerts = await checkPinnedGithubAlbumsForNewTracks({ fetchImpl: mockFetch });
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      notifId: 'gh_harbor-live-watch_etude-2',
      source: 'github',
      releaseKind: 'github_release',
      artistName: 'Harbor Pianist',
      artistHandle: 'harborpianist',
      title: 'Midnight Nocturne Solo',
      albumTitle: 'Harbor Live Etudes',
    });
    expect(alerts[0].song.id).toBe('etude-2');
    expect(alerts[0].song.audioUrl).toBe('https://raw.githubusercontent.com/harborpianist/live-etudes/main/audio/etude-2.mp3');

    // Second check should yield 0 new alerts because knownTrackIds was persisted
    const secondCheck = await checkPinnedGithubAlbumsForNewTracks({ fetchImpl: mockFetch });
    expect(secondCheck).toHaveLength(0);

    removePinnedGithubAlbum('harbor-live-watch');
    removePinnedGithubAlbum('offline-broken-album');
  });

  it('merges community-connected GitHub repos (GET /github/repos) into searchGithubSongsAndAlbums and pushes tracks directly to user GitHub repos preserving existing tracks', async () => {
    const searchMock = async (url) => {
      if (url.includes('/albums/index.json')) {
        return { ok: true, status: 200, json: async () => ({ albums: [] }) };
      }
      if (url.includes('/github/repos?')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            repos: [
              {
                repo: 'indiekeys/harbor-ballads',
                branch: 'main',
                artistHandle: 'indiekeys',
                artistName: 'Indie Keys',
                title: 'Harbor Ballads',
                description: 'Connected directly to Shiosaki Keys',
                manifestUrl: 'https://raw.githubusercontent.com/indiekeys/harbor-ballads/main/shiosaki-album.json',
                trackCount: 3,
              },
            ],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ items: [] }) };
    };

    const res = await searchGithubSongsAndAlbums('', { fetchImpl: searchMock });
    expect(res.connectedRepos).toHaveLength(1);
    expect(res.albums.some((a) => a.repo === 'indiekeys/harbor-ballads' && a.isConnectedCommunityRepo)).toBe(true);

    const calls = [];
    const existingManifest = {
      format: 'shiosaki-keys-album-v1',
      id: 'harbor-ballads',
      title: 'Harbor Ballads',
      artist: 'Indie Keys',
      tracks: [{ id: 'old-track', title: 'Old Track', audioUrl: 'audio/old-track.mp3', bpm: 90, key: 'C major' }],
    };
    const pushMock = async (url, opts = {}) => {
      calls.push({ url, method: opts.method || 'GET', auth: opts.headers?.Authorization || '', body: opts.body ? JSON.parse(opts.body) : null });
      if (opts.method === 'GET' && url.includes('/contents/shiosaki-album.json')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            sha: 'prev_manifest_sha',
            content: btoa(JSON.stringify(existingManifest)),
          }),
        };
      }
      if (opts.method === 'GET') {
        return { ok: false, status: 404, json: async () => ({}) };
      }
      return { ok: true, status: 200, json: async () => ({ content: { sha: 'new_sha' } }) };
    };

    const pushed = await pushSongDirectlyToUserGithubRepo({
      token: 'ghp_test_local_only_token',
      repoInput: 'https://github.com/indiekeys/harbor-ballads',
      songMeta: { title: 'New Pier Waltz', artist: 'Indie Keys', bpm: 102, key: 'G major', duration: 94 },
      audioBytesOrBase64: new Uint8Array([1, 2, 3, 4, 5, 6]),
      audioExt: 'mp3',
      chart: { bpm: 102, key: 'G major', duration: 94, tiers: { '1': [{ t: 1, dur: 0.5, midi: 67, hand: 'R' }] } },
      lyrics: [{ t: 1, end: 3, text: 'Harbor lights' }],
      fetchImpl: pushMock,
    });

    expect(pushed.ok).toBe(true);
    expect(pushed.repo).toBe('indiekeys/harbor-ballads');
    expect(pushed.trackCount).toBe(2);
    // Token must ONLY ever go to api.github.com (never to dawg-board-api!)
    expect(calls.every((c) => c.url.startsWith('https://api.github.com/repos/indiekeys/harbor-ballads/contents/'))).toBe(true);
    const manifestPut = calls.find((c) => c.method === 'PUT' && c.url.includes('/contents/shiosaki-album.json'));
    expect(manifestPut).toBeTruthy();
    expect(manifestPut.body.sha).toBe('prev_manifest_sha');
    const decodedManifest = JSON.parse(atob(manifestPut.body.content));
    expect(decodedManifest.tracks.map((t) => t.id)).toEqual(['old-track', 'new-pier-waltz']);
  });
});
