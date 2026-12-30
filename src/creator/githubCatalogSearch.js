/**
 * In-Game GitHub Song & Album Explorer ($0 open-access discovery & streaming).
 * Searches both the official `carlosfalai/shiosaki-song-vault` album index and public
 * GitHub repositories tagged `topic:shiosaki-keys-songs`, loads `shiosaki-album.json`
 * manifests into playable Shiosaki Keys tracks, pins favorite GitHub albums locally, and
 * exports ready-to-push `shiosaki-album.json` manifests for independent musicians.
 */

export const OFFICIAL_VAULT_REPO = 'carlosfalai/shiosaki-song-vault';

import { COMMUNITY_API_BASE } from './communityApi.js';

const PINNED_STORAGE_KEY = 'shiosaki_pinned_gh_albums_v1';
let memoryPinnedAlbums = [];

function getFetch(fetchImpl) {
  if (typeof fetchImpl === 'function') return fetchImpl;
  if (typeof fetch === 'function') return fetch;
  throw new Error('fetch_unavailable');
}

function readPinnedRaw() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      const raw = localStorage.getItem(PINNED_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      }
      return [];
    }
  } catch {}
  return [...memoryPinnedAlbums];
}

function writePinnedRaw(list) {
  memoryPinnedAlbums = [...list];
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(list));
    }
  } catch {}
}

/**
 * Parse `"owner/repo"`, `"owner/repo@branch"`, or `"https://github.com/owner/repo(/tree/branch)?"`
 * into `{ owner, repo, branch }` or `null`.
 */
export function parseGithubRepoSpec(input) {
  const raw = String(input || '').trim().replace(/\/+$/, '');
  if (!raw) return null;

  // Full GitHub URL
  const urlMatch = raw.match(
    /^https?:\/\/(?:www\.)?github\.com\/([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+?)(?:\.git)?(?:\/(?:tree|blob)\/([^/?#]+))?(?:[/?#].*)?$/i,
  );
  if (urlMatch) {
    return {
      owner: urlMatch[1],
      repo: urlMatch[2],
      branch: urlMatch[3] || 'main',
    };
  }

  // Raw GitHub URL
  const rawMatch = raw.match(
    /^https?:\/\/raw\.githubusercontent\.com\/([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)\/([^/?#]+)/i,
  );
  if (rawMatch) {
    return {
      owner: rawMatch[1],
      repo: rawMatch[2],
      branch: rawMatch[3] || 'main',
    };
  }

  // Shorthand owner/repo or owner/repo@branch
  const shortMatch = raw.match(/^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+?)(?:@([a-zA-Z0-9_./-]+))?$/);
  if (shortMatch) {
    return {
      owner: shortMatch[1],
      repo: shortMatch[2],
      branch: shortMatch[3] || 'main',
    };
  }

  return null;
}

function resolveRawUrl(rawOrRelative, repoFull, branch = 'main') {
  const u = String(rawOrRelative || '').trim();
  if (!u) return '';
  if (/^https?:\/\//i.test(u) || u.startsWith('/') || u.startsWith('data:') || u.startsWith('blob:')) {
    return u;
  }
  const cleanRel = u.replace(/^\.?\//, '');
  return `https://raw.githubusercontent.com/${repoFull}/${branch}/${cleanRel}`;
}

function normalizeGithubTrack(track, { albumTitle, repoFull, branch, albumMeta = {} }) {
  const id = String(track?.id || track?.songId || `gh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const audioUrl = resolveRawUrl(track?.audioUrl || '', repoFull, branch);
  const chartUrl = track?.chartUrl ? resolveRawUrl(track.chartUrl, repoFull, branch) : null;
  const lyricsUrl = track?.lyricsUrl ? resolveRawUrl(track.lyricsUrl, repoFull, branch) : null;
  const coverUrl = resolveRawUrl(track?.coverUrl || albumMeta?.coverUrl || '/art/ui/bg-listening-bar.jpg', repoFull, branch);
  const inlineChart = track?.inlineChart || track?.chart || null;
  const inlineLyrics = Array.isArray(track?.inlineLyrics)
    ? track.inlineLyrics
    : (Array.isArray(track?.lyrics) ? track.lyrics : null);

  return {
    id,
    songId: String(track?.songId || id),
    title: String(track?.title || id),
    titleNative: String(track?.titleNative || ''),
    artist: String(track?.artist || albumMeta?.artist || repoFull.split('/')[0] || 'GitHub Creator'),
    album: String(track?.album || albumTitle || 'GitHub Album'),
    category: String(track?.category || 'github'),
    language: String(track?.language || 'Music'),
    bpm: Number(track?.bpm || inlineChart?.bpm || 108),
    key: String(track?.key || inlineChart?.key || 'C major'),
    duration: Number(track?.duration || track?.seconds || inlineChart?.duration || 60),
    audioUrl,
    videoUrl: track?.videoUrl ? resolveRawUrl(track.videoUrl, repoFull, branch) : null,
    coverUrl,
    clipFrames: [],
    chartUrl,
    lyricsUrl,
    inlineChart,
    inlineLyrics,
    radar: track?.radar || inlineChart?.radar || { melody: 82, chords: 86, twoHand: 78, speed: 68, expression: 82 },
    noteCounts: track?.noteCounts || { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
    rank: Number(track?.rank || 1),
    starCost: 0,
    isOperaBoss: Boolean(track?.isOperaBoss),
    isGithubSong: true,
    githubRepo: repoFull,
    githubBranch: branch,
    artistTipUrl: String(track?.artistTipUrl || track?.tipUrl || albumMeta?.tipUrl || ''),
    artistTipLabel: String(track?.artistTipLabel || track?.tipLabel || albumMeta?.tipLabel || ''),
    artistTipHandle: String(track?.artistTipHandle || track?.tipHandle || albumMeta?.tipHandle || ''),
    artistTipQrData: String(track?.artistTipQrData || track?.tipQrData || albumMeta?.tipQrData || ''),
  };
}

/**
 * Fetch `albums/index.json` from a GitHub vault repository (defaults to `carlosfalai/shiosaki-song-vault`).
 */
export async function fetchVaultAlbumsIndex({
  repo = OFFICIAL_VAULT_REPO,
  branch = 'main',
  fetchImpl,
} = {}) {
  const fetcher = getFetch(fetchImpl);
  const url = `https://raw.githubusercontent.com/${repo}/${branch}/albums/index.json`;
  const resp = await fetcher(url);
  if (!resp || !resp.ok) {
    throw new Error(`vault_index_http_${resp?.status || 0}`);
  }
  const data = await resp.json();
  const albums = Array.isArray(data?.albums) ? data.albums : [];
  return {
    vault: String(data?.vault || repo),
    version: Number(data?.version || 1),
    albums: albums.map((a) => ({
      ...a,
      repo: String(a?.repo || repo),
      branch: String(a?.branch || branch),
      coverUrl: resolveRawUrl(a?.coverUrl || '', repo, branch),
      manifestUrl: resolveRawUrl(a?.manifestUrl || '', repo, branch),
    })),
  };
}

/**
 * Load a `shiosaki-album.json` manifest from either a direct URL or a GitHub repo spec (`owner/repo`),
 * returning normalized playable Shiosaki Keys tracks + album metadata.
 */
export async function loadGithubAlbumManifest(manifestUrlOrSpec, { fetchImpl } = {}) {
  const fetcher = getFetch(fetchImpl);
  const rawInput = String(manifestUrlOrSpec || '').trim();
  if (!rawInput) throw new Error('missing_manifest_url');

  let manifestUrl = rawInput;
  let repoFull = OFFICIAL_VAULT_REPO;
  let branch = 'main';

  const spec = parseGithubRepoSpec(rawInput);
  if (/^https?:\/\/raw\.githubusercontent\.com\//i.test(rawInput)) {
    manifestUrl = rawInput;
    if (spec) {
      repoFull = `${spec.owner}/${spec.repo}`;
      branch = spec.branch;
    }
  } else if (spec) {
    repoFull = `${spec.owner}/${spec.repo}`;
    branch = spec.branch;
    manifestUrl = `https://raw.githubusercontent.com/${repoFull}/${branch}/shiosaki-album.json`;
  }

  const resp = await fetcher(manifestUrl);
  if (!resp || !resp.ok) {
    throw new Error(`album_manifest_http_${resp?.status || 0}`);
  }
  const data = await resp.json();
  if (data?.repo && parseGithubRepoSpec(data.repo)) {
    const p = parseGithubRepoSpec(data.repo);
    repoFull = `${p.owner}/${p.repo}`;
  }

  const albumTitle = String(data?.title || repoFull.split('/')[1] || 'GitHub Album');
  const rawTracks = Array.isArray(data?.tracks) ? data.tracks : (Array.isArray(data?.songs) ? data.songs : []);
  const tracks = rawTracks.map((t) => normalizeGithubTrack(t, { albumTitle, repoFull, branch, albumMeta: data }));

  return {
    id: String(data?.id || `gh-${repoFull.replace('/', '-')}`),
    format: String(data?.format || 'shiosaki-keys-album-v1'),
    title: albumTitle,
    artist: String(data?.artist || repoFull.split('/')[0] || 'GitHub Creator'),
    description: String(data?.description || ''),
    coverUrl: resolveRawUrl(data?.coverUrl || tracks[0]?.coverUrl || '/art/ui/bg-listening-bar.jpg', repoFull, branch),
    manifestUrl,
    repo: repoFull,
    branch,
    tipUrl: String(data?.tipUrl || ''),
    tipLabel: String(data?.tipLabel || ''),
    tipHandle: String(data?.tipHandle || ''),
    tipQrData: String(data?.tipQrData || ''),
    trackCount: tracks.length,
    tracks,
  };
}

/**
 * Search ALL three free GitHub discovery sources in parallel:
 * 1) Official Shiosaki Song Vault (`carlosfalai/shiosaki-song-vault/albums/index.json`)
 * 2) Community Connected GitHub Repos registered via `POST /github/repos/connect` (`GET /github/repos`)
 * 3) Public GitHub repositories tagged `topic:shiosaki-keys-songs`
 * Gracefully degrades on rate limits or offline networks without throwing.
 */
export async function searchGithubSongsAndAlbums(query = '', { fetchImpl, apiBase = COMMUNITY_API_BASE } = {}) {
  const fetcher = getFetch(fetchImpl);
  const q = String(query || '').trim().toLowerCase();
  const albums = [];
  const songs = [];
  const repos = [];
  const connectedRepos = [];
  const seenManifestUrls = new Set();
  const seenRepoNames = new Set();
  const notes = [];

  // 1. Official Shiosaki Song Vault albums/index.json
  try {
    const idx = await fetchVaultAlbumsIndex({ repo: OFFICIAL_VAULT_REPO, branch: 'main', fetchImpl: fetcher });
    const allVaultAlbums = idx.albums || [];
    const matchedAlbums = q
      ? allVaultAlbums.filter((a) => {
          const hay = `${a.title || ''} ${a.artist || ''} ${a.description || ''} ${(a.tags || []).join(' ')}`.toLowerCase();
          return hay.includes(q);
        })
      : allVaultAlbums;

    for (const a of matchedAlbums) {
      if (a.manifestUrl) seenManifestUrls.add(a.manifestUrl);
      albums.push(a);
    }

    if (q) {
      const toInspect = (matchedAlbums.length ? matchedAlbums : allVaultAlbums).slice(0, 4);
      for (const alb of toInspect) {
        if (!alb.manifestUrl) continue;
        try {
          const loaded = await loadGithubAlbumManifest(alb.manifestUrl, { fetchImpl: fetcher });
          for (const tr of loaded.tracks) {
            const hay = `${tr.title} ${tr.titleNative} ${tr.artist} ${tr.album} ${tr.key}`.toLowerCase();
            if (hay.includes(q)) songs.push(tr);
          }
        } catch {}
      }
    }
    notes.push(`Official Vault (${allVaultAlbums.length} albums)`);
  } catch {
    notes.push('Official Vault offline');
  }

  // 2. Community-Connected GitHub Repos registered with Shiosaki Keys (`GET /github/repos`)
  try {
    const qs = new URLSearchParams({ limit: '40' });
    if (q) qs.set('q', q);
    const connResp = await fetcher(`${String(apiBase || COMMUNITY_API_BASE).replace(/\/+$/, '')}/github/repos?${qs.toString()}`);
    if (connResp && connResp.ok) {
      const connData = await connResp.json().catch(() => ({}));
      const list = Array.isArray(connData?.repos) ? connData.repos : [];
      for (const r of list) {
        if (!r || !r.repo) continue;
        connectedRepos.push(r);
        seenRepoNames.add(String(r.repo).toLowerCase());
        const mUrl = String(r.manifestUrl || '').trim();
        const isVaultIndex = /\/albums\/index\.json$/i.test(mUrl);
        if (mUrl && !isVaultIndex && !seenManifestUrls.has(mUrl)) {
          seenManifestUrls.add(mUrl);
          albums.unshift({
            id: `conn-${String(r.repo).replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`,
            title: r.title || r.repo,
            artist: r.artistName || `@${r.artistHandle || r.repo.split('/')[0]}`,
            description: r.description || `Connected community GitHub album (${r.repo})`,
            coverUrl: r.coverUrl || '/art/ui/vault-tape-swap.jpg',
            manifestUrl: mUrl,
            repo: r.repo,
            branch: r.branch || 'main',
            trackCount: Number(r.trackCount || 0),
            tipUrl: r.tipUrl || '',
            tipHandle: r.tipHandle || '',
            tipQrData: r.tipQrData || '',
            isConnectedCommunityRepo: true,
          });
        }
      }
      if (connectedRepos.length > 0) {
        notes.push(`Connected Creators (${connectedRepos.length})`);
      }
    }
  } catch {}

  // 3. Public GitHub community repositories tagged `topic:shiosaki-keys-songs`
  try {
    const ghQuery = q
      ? `topic:shiosaki-keys-songs ${q}`
      : 'topic:shiosaki-keys-songs';
    const searchUrl = `https://api.github.com/search/repositories?q=${encodeURIComponent(ghQuery)}&sort=updated&per_page=15`;
    const resp = await fetcher(searchUrl, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (resp && resp.ok) {
      const data = await resp.json();
      const items = Array.isArray(data?.items) ? data.items : [];
      for (const r of items) {
        if (!r || !r.full_name) continue;
        if (seenRepoNames.has(String(r.full_name).toLowerCase())) continue;
        repos.push({
          fullName: String(r.full_name),
          name: String(r.name || ''),
          owner: String(r.owner?.login || r.full_name.split('/')[0] || ''),
          description: String(r.description || ''),
          stars: Number(r.stargazers_count || 0),
          defaultBranch: String(r.default_branch || 'main'),
          htmlUrl: String(r.html_url || `https://github.com/${r.full_name}`),
          topics: Array.isArray(r.topics) ? r.topics : [],
        });
      }
      notes.push(`GitHub Public Repos (${repos.length})`);
    } else if (resp && resp.status === 403) {
      notes.push('GitHub search rate-limited (official & connected vaults still live)');
    }
  } catch {
    notes.push('GitHub search unavailable');
  }

  return {
    albums,
    songs,
    repos,
    connectedRepos,
    sourceNote: notes.join(' · '),
  };
}

/**
 * Inspect ANY public GitHub repository (`owner/repo` or URL) by probing:
 * 1) `albums/index.json` (multi-album vault)
 * 2) `shiosaki-album.json` (single creator album)
 * 3) `songs/index.json` or GitHub Contents API for `*.shiosakipack.json` packs.
 */
export async function inspectCustomGithubRepo(repoInput, { fetchImpl } = {}) {
  const fetcher = getFetch(fetchImpl);
  const spec = parseGithubRepoSpec(repoInput);
  if (!spec) {
    return { ok: false, error: 'invalid_github_repo', albums: [], tracks: [], repo: '' };
  }
  const repoFull = `${spec.owner}/${spec.repo}`;
  const branch = spec.branch || 'main';

  // Probe 1: albums/index.json
  try {
    const idx = await fetchVaultAlbumsIndex({ repo: repoFull, branch, fetchImpl: fetcher });
    if (idx.albums.length > 0) {
      return { ok: true, kind: 'vault_index', repo: repoFull, branch, albums: idx.albums, tracks: [] };
    }
  } catch {}

  // Probe 2: shiosaki-album.json at root
  try {
    const album = await loadGithubAlbumManifest(
      `https://raw.githubusercontent.com/${repoFull}/${branch}/shiosaki-album.json`,
      { fetchImpl: fetcher },
    );
    if (album.tracks.length > 0) {
      return { ok: true, kind: 'album_manifest', repo: repoFull, branch, albums: [album], tracks: album.tracks };
    }
  } catch {}

  // Probe 3: GitHub Contents API for `*.shiosakipack.json` in repo root or `songs/`
  const tracks = [];
  for (const dir of ['', 'songs']) {
    try {
      const apiUrl = `https://api.github.com/repos/${repoFull}/contents/${dir}?ref=${encodeURIComponent(branch)}`;
      const resp = await fetcher(apiUrl, { headers: { Accept: 'application/vnd.github+json' } });
      if (!resp || !resp.ok) continue;
      const entries = await resp.json();
      if (!Array.isArray(entries)) continue;
      for (const entry of entries) {
        if (entry?.type === 'file' && /\.shiosakipack\.json$/i.test(entry.name || '') && entry.download_url) {
          try {
            const pResp = await fetcher(entry.download_url);
            if (!pResp || !pResp.ok) continue;
            const pack = await pResp.json();
            const packSongs = Array.isArray(pack?.songs) ? pack.songs : (pack?.title ? [pack] : []);
            for (const ps of packSongs) {
              tracks.push(normalizeGithubTrack(ps, { albumTitle: pack?.meta?.title || spec.repo, repoFull, branch, albumMeta: pack?.meta || {} }));
            }
          } catch {}
        }
      }
    } catch {}
  }

  if (tracks.length > 0) {
    const syntheticAlbum = {
      id: `gh-${spec.owner}-${spec.repo}`,
      title: spec.repo,
      artist: spec.owner,
      description: `Imported from github.com/${repoFull}`,
      coverUrl: tracks[0].coverUrl,
      repo: repoFull,
      branch,
      trackCount: tracks.length,
      tracks,
    };
    return { ok: true, kind: 'pack_files', repo: repoFull, branch, albums: [syntheticAlbum], tracks };
  }

  return { ok: false, error: 'no_shiosaki_manifest_found', repo: repoFull, branch, albums: [], tracks: [] };
}

export function listPinnedGithubAlbums() {
  return readPinnedRaw();
}

export function savePinnedGithubAlbum(album) {
  if (!album || !album.id) return readPinnedRaw();
  const prev = readPinnedRaw().find((a) => a.id === album.id);
  const list = readPinnedRaw().filter((a) => a.id !== album.id);
  const knownTrackIds = Array.isArray(album.knownTrackIds)
    ? album.knownTrackIds.map((x) => String(x)).filter(Boolean)
    : (Array.isArray(album.tracks)
        ? album.tracks.map((t) => String(t?.id || t?.songId || '')).filter(Boolean)
        : (Array.isArray(prev?.knownTrackIds) ? prev.knownTrackIds : []));
  const clean = {
    id: String(album.id),
    title: String(album.title || 'GitHub Album'),
    artist: String(album.artist || ''),
    description: String(album.description || ''),
    coverUrl: String(album.coverUrl || '/art/ui/bg-listening-bar.jpg'),
    manifestUrl: String(album.manifestUrl || ''),
    repo: String(album.repo || ''),
    branch: String(album.branch || 'main'),
    trackCount: Number(album.trackCount || album.tracks?.length || knownTrackIds.length || 0),
    knownTrackIds,
    pinnedAt: Date.now(),
  };
  list.unshift(clean);
  writePinnedRaw(list.slice(0, 40));
  return list;
}

export function removePinnedGithubAlbum(albumId) {
  const next = readPinnedRaw().filter((a) => a.id !== String(albumId || ''));
  writePinnedRaw(next);
  return next;
}

/**
 * Poll each pinned GitHub album's `manifestUrl` (gracefully skipping failed/offline repos),
 * compare track IDs against saved `knownTrackIds`, update `knownTrackIds`, and return any
 * brand-new tracks as ready-to-play release notification items.
 */
export async function checkPinnedGithubAlbumsForNewTracks({ fetchImpl } = {}) {
  const pinned = readPinnedRaw();
  if (!pinned.length) return [];

  const updated = [];
  const alerts = [];
  let changed = false;
  const nowSec = Math.floor(Date.now() / 1000);

  for (const alb of pinned) {
    const target = alb.manifestUrl || alb.repo;
    if (!target) {
      updated.push(alb);
      continue;
    }
    try {
      const loaded = await loadGithubAlbumManifest(target, { fetchImpl });
      const known = new Set(Array.isArray(alb.knownTrackIds) ? alb.knownTrackIds.map(String) : []);
      const allIds = [];
      for (const tr of loaded.tracks) {
        const tid = String(tr.id || tr.songId || '');
        if (!tid) continue;
        allIds.push(tid);
        if (!known.has(tid)) {
          alerts.push({
            notifId: `gh_${alb.id}_${tid}`,
            source: 'github',
            releaseKind: 'github_release',
            artistName: tr.artist || loaded.artist || alb.artist || 'GitHub Creator',
            artistHandle: String(loaded.repo || alb.repo || '').split('/')[0] || 'github',
            title: tr.title,
            albumTitle: loaded.title || alb.title,
            song: tr,
            createdAt: nowSec,
          });
        }
      }
      const prevIds = Array.isArray(alb.knownTrackIds) ? alb.knownTrackIds : [];
      if (allIds.length !== prevIds.length || allIds.some((id, i) => prevIds[i] !== id)) {
        changed = true;
      }
      updated.push({
        ...alb,
        title: loaded.title || alb.title,
        artist: loaded.artist || alb.artist,
        trackCount: loaded.tracks.length,
        knownTrackIds: allIds,
      });
    } catch {
      updated.push(alb);
    }
  }

  if (changed) {
    writePinnedRaw(updated);
  }
  return alerts;
}

/**
 * Produce a ready-to-push `shiosaki-album.json` manifest (format `shiosaki-keys-album-v1`)
 * so any musician or AI can host their own public GitHub Album repo at $0.
 */
export function buildGithubAlbumJson(meta = {}, songs = []) {
  const slug = String(meta.id || meta.title || 'my-shiosaki-album')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'my-shiosaki-album';

  const tracks = (Array.isArray(songs) ? songs : []).map((s, idx) => ({
    id: String(s.id || s.songId || `${slug}-track-${idx + 1}`),
    title: String(s.title || `Track ${idx + 1}`),
    titleNative: String(s.titleNative || ''),
    artist: String(s.artist || meta.artist || 'Independent Musician'),
    album: String(meta.title || s.album || 'My Shiosaki Album'),
    bpm: Number(s.bpm || s.inlineChart?.bpm || 108),
    key: String(s.key || s.inlineChart?.key || 'C major'),
    duration: Number(s.duration || s.seconds || s.inlineChart?.duration || 60),
    audioUrl: String(s.audioUrl || `audio/${s.id || `track-${idx + 1}`}.mp3`),
    chartUrl: s.chartUrl ? String(s.chartUrl) : undefined,
    lyricsUrl: s.lyricsUrl ? String(s.lyricsUrl) : undefined,
    coverUrl: String(s.coverUrl || meta.coverUrl || ''),
    ...(s.inlineChart || s.chart ? { inlineChart: s.inlineChart || s.chart } : {}),
    ...(Array.isArray(s.inlineLyrics || s.lyrics) ? { inlineLyrics: s.inlineLyrics || s.lyrics } : {}),
  }));

  const manifest = {
    format: 'shiosaki-keys-album-v1',
    id: slug,
    title: String(meta.title || 'My Shiosaki Album'),
    artist: String(meta.artist || 'Independent Musician'),
    description: String(meta.description || 'Free playable Shiosaki Keys album hosted on GitHub.'),
    coverUrl: String(meta.coverUrl || ''),
    repo: String(meta.repo || ''),
    ...(meta.tipUrl ? { tipUrl: String(meta.tipUrl) } : {}),
    ...(meta.tipLabel ? { tipLabel: String(meta.tipLabel) } : {}),
    ...(meta.tipHandle ? { tipHandle: String(meta.tipHandle) } : {}),
    ...(meta.tipQrData ? { tipQrData: String(meta.tipQrData) } : {}),
    tracks,
  };

  return JSON.stringify(manifest, null, 2);
}

function encodeUtf8ToBase64(text) {
  const bytes = new TextEncoder().encode(String(text || ''));
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, Math.min(bytes.length, i + chunk)));
  }
  return btoa(bin);
}

function encodeBytesToBase64(input) {
  if (typeof input === 'string') {
    return input.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  }
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input || []);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, Math.min(bytes.length, i + chunk)));
  }
  return btoa(bin);
}

function decodeBase64ToUtf8(b64) {
  const cleaned = String(b64 || '').replace(/\s+/g, '');
  const bin = atob(cleaned);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/**
 * Push an auto-wired song directly from the user's browser into THEIR OWN GitHub repository.
 * Runs 100% client-side against `https://api.github.com/repos/<owner>/<repo>/contents/...`
 * so the creator's personal GitHub token is NEVER sent to Shiosaki Keys / InstantHPI servers.
 */
export async function pushSongDirectlyToUserGithubRepo({
  token,
  repoInput,
  branch = '',
  songMeta = {},
  audioBytesOrBase64,
  audioExt = 'mp3',
  chart = null,
  lyrics = [],
  tipUrl = '',
  tipHandle = '',
  tipQrData = '',
  fetchImpl,
} = {}) {
  const fetcher = getFetch(fetchImpl);
  const cleanToken = String(token || '').trim();
  if (!cleanToken) throw new Error('missing_github_token');
  const spec = parseGithubRepoSpec(repoInput);
  if (!spec) throw new Error('invalid_github_repo');
  const repoFull = `${spec.owner}/${spec.repo}`;
  const targetBranch = String(branch || spec.branch || 'main').trim() || 'main';
  const safeExt = String(audioExt || 'mp3').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp3';
  const title = String(songMeta.title || 'My Shiosaki Track').trim() || 'My Shiosaki Track';
  const slug = String(songMeta.id || title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64) || `track-${Date.now().toString(36)}`;

  const ghHeaders = {
    Authorization: `Bearer ${cleanToken}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };

  async function putRepoFile(path, base64Content, message) {
    const encodedPath = path.split('/').map((seg) => encodeURIComponent(seg)).join('/');
    const url = `https://api.github.com/repos/${repoFull}/contents/${encodedPath}`;
    let sha;
    const getResp = await fetcher(`${url}?ref=${encodeURIComponent(targetBranch)}`, {
      method: 'GET',
      headers: ghHeaders,
    });
    if (getResp && getResp.ok) {
      const existing = await getResp.json().catch(() => null);
      if (existing?.sha) sha = existing.sha;
    }
    const putResp = await fetcher(url, {
      method: 'PUT',
      headers: ghHeaders,
      body: JSON.stringify({
        message,
        content: base64Content,
        branch: targetBranch,
        ...(sha ? { sha } : {}),
      }),
    });
    if (!putResp || !putResp.ok) {
      const errData = await putResp?.json?.().catch(() => ({}));
      throw new Error(errData?.message || `github_push_http_${putResp?.status || 0}`);
    }
    return putResp.json().catch(() => ({}));
  }

  const audioPath = `audio/${slug}.${safeExt}`;
  const audioB64 = encodeBytesToBase64(audioBytesOrBase64);
  if (!audioB64) throw new Error('missing_audio_data');
  await putRepoFile(audioPath, audioB64, `shiosaki: add audio ${slug}.${safeExt}`);

  let existingManifest = null;
  let manifestSha;
  const manifestApiUrl = `https://api.github.com/repos/${repoFull}/contents/shiosaki-album.json`;
  try {
    const mGet = await fetcher(`${manifestApiUrl}?ref=${encodeURIComponent(targetBranch)}`, {
      method: 'GET',
      headers: ghHeaders,
    });
    if (mGet && mGet.ok) {
      const mData = await mGet.json().catch(() => null);
      if (mData?.sha) manifestSha = mData.sha;
      if (mData?.content) {
        existingManifest = JSON.parse(decodeBase64ToUtf8(mData.content));
      }
    }
  } catch {
    existingManifest = null;
  }

  const prevTracks = Array.isArray(existingManifest?.tracks) ? existingManifest.tracks : [];
  const nextTrack = {
    id: slug,
    title,
    titleNative: String(songMeta.titleNative || ''),
    artist: String(songMeta.artist || existingManifest?.artist || spec.owner),
    album: String(existingManifest?.title || songMeta.album || spec.repo),
    bpm: Number(songMeta.bpm || chart?.bpm || 108),
    key: String(songMeta.key || chart?.key || 'C major'),
    duration: Number(songMeta.duration || chart?.duration || 60),
    audioUrl: audioPath,
    coverUrl: String(songMeta.coverUrl || existingManifest?.coverUrl || ''),
    ...(chart ? { inlineChart: chart } : {}),
    ...(Array.isArray(lyrics) && lyrics.length ? { inlineLyrics: lyrics } : {}),
  };

  const mergedTracks = [...prevTracks.filter((t) => String(t?.id || '') !== slug), nextTrack];
  const updatedManifest = {
    format: 'shiosaki-keys-album-v1',
    id: String(existingManifest?.id || spec.repo.toLowerCase().replace(/[^a-z0-9]+/g, '-')),
    title: String(existingManifest?.title || songMeta.album || spec.repo),
    artist: String(existingManifest?.artist || songMeta.artist || spec.owner),
    description: String(existingManifest?.description || 'Playable Shiosaki Keys album hosted on GitHub.'),
    coverUrl: String(existingManifest?.coverUrl || songMeta.coverUrl || ''),
    repo: repoFull,
    ...(tipUrl || existingManifest?.tipUrl ? { tipUrl: String(tipUrl || existingManifest.tipUrl) } : {}),
    ...(tipHandle || existingManifest?.tipHandle ? { tipHandle: String(tipHandle || existingManifest.tipHandle) } : {}),
    ...(tipQrData || existingManifest?.tipQrData ? { tipQrData: String(tipQrData || existingManifest.tipQrData) } : {}),
    tracks: mergedTracks,
  };

  const putManifestResp = await fetcher(manifestApiUrl, {
    method: 'PUT',
    headers: ghHeaders,
    body: JSON.stringify({
      message: `shiosaki: update shiosaki-album.json (${title})`,
      content: encodeUtf8ToBase64(JSON.stringify(updatedManifest, null, 2)),
      branch: targetBranch,
      ...(manifestSha ? { sha: manifestSha } : {}),
    }),
  });
  if (!putManifestResp || !putManifestResp.ok) {
    const errData = await putManifestResp?.json?.().catch(() => ({}));
    throw new Error(errData?.message || `github_manifest_http_${putManifestResp?.status || 0}`);
  }

  return {
    ok: true,
    repo: repoFull,
    branch: targetBranch,
    trackId: slug,
    trackCount: mergedTracks.length,
    manifestUrl: `https://raw.githubusercontent.com/${repoFull}/${targetBranch}/shiosaki-album.json`,
  };
}
