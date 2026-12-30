/**
 * Offline Free DLC Vault (`shiosaki_offline_dlc_v1`) backed by IndexedDB in browsers
 * with a seamless in-memory Map fallback for Node / Vitest environments.
 * Supports single & batch offline song downloads, local playback hydration, and
 * portable `.shiosakipack.json` DLC pack export/import.
 */

const DB_NAME = 'shiosaki_offline_dlc_v1';
const DB_VERSION = 1;
const STORE_NAME = 'songs';

const memoryStore = new Map();
let dbPromise = null;

function hasIndexedDb() {
  return typeof indexedDB !== 'undefined' && indexedDB !== null && typeof indexedDB.open === 'function';
}

function openVaultDb() {
  if (!hasIndexedDb()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function idbPut(record) {
  const db = await openVaultDb();
  if (!db) {
    memoryStore.set(record.id, record);
    return record;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error || new Error('idb_put_failed'));
  });
}

async function idbGet(id) {
  const db = await openVaultDb();
  if (!db) {
    return memoryStore.get(id) || null;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error || new Error('idb_get_failed'));
  });
}

async function idbGetAll() {
  const db = await openVaultDb();
  if (!db) {
    return Array.from(memoryStore.values());
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
    req.onerror = () => reject(req.error || new Error('idb_get_all_failed'));
  });
}

async function idbDelete(id) {
  const db = await openVaultDb();
  if (!db) {
    return memoryStore.delete(id);
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error || new Error('idb_delete_failed'));
  });
}

function canonicalOfflineId(songOrId) {
  const raw = typeof songOrId === 'string'
    ? songOrId
    : (songOrId?.id || songOrId?.songId || '');
  return String(raw || '').trim();
}

function candidateKeys(songId) {
  const id = String(songId || '').trim();
  if (!id) return [];
  const out = [id];
  if (id.startsWith('community-')) out.push(id.slice('community-'.length));
  else out.push(`community-${id}`);
  return out;
}

function toSummary(rec) {
  if (!rec) return null;
  const { audioBytes, audioBlob, ...rest } = rec;
  return {
    ...rest,
    album: 'Downloaded Offline',
    isOfflineSaved: true,
    hasAudioBlob: Boolean(audioBlob || (audioBytes && audioBytes.byteLength > 0)),
  };
}

/**
 * Save a song (metadata + inlineChart + inlineLyrics + audio bytes/blob) into the offline DLC vault.
 */
export async function saveSongOffline(song, { fetchImpl } = {}) {
  if (!song || typeof song !== 'object') {
    throw new Error('invalid_song_object');
  }
  const id = canonicalOfflineId(song);
  if (!id) throw new Error('missing_song_id');

  const fetcher = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  let audioBytes = null;
  let audioMime = 'audio/mpeg';
  let bytes = 0;

  if (song.audioBytes instanceof ArrayBuffer) {
    audioBytes = song.audioBytes;
    audioMime = song.audioMime || 'audio/mpeg';
    bytes = audioBytes.byteLength;
  } else if (song.audioUrl && fetcher && /^https?:\/\/|^\//i.test(String(song.audioUrl))) {
    try {
      const resp = await fetcher(song.audioUrl);
      if (resp && resp.ok && typeof resp.arrayBuffer === 'function') {
        audioBytes = await resp.arrayBuffer();
        audioMime = (resp.headers && typeof resp.headers.get === 'function' && resp.headers.get('content-type'))
          || (String(song.audioUrl).endsWith('.ogg') ? 'audio/ogg' : String(song.audioUrl).endsWith('.wav') ? 'audio/wav' : 'audio/mpeg');
        bytes = audioBytes.byteLength;
      }
    } catch {
      // Keep chart + metadata saved even when audio fetch is offline/unavailable
    }
  }

  const inlineChart = song.inlineChart || song.chart || null;
  const inlineLyrics = Array.isArray(song.inlineLyrics)
    ? song.inlineLyrics
    : (Array.isArray(song.lyrics) ? song.lyrics : []);

  const record = {
    id,
    songId: String(song.songId || id.replace(/^community-/, '')),
    title: String(song.title || 'Saved Song'),
    titleNative: String(song.titleNative || ''),
    artist: String(song.artist || song.artistName || 'Community Creator'),
    artistHandle: String(song.artistHandle || ''),
    artistTipUrl: String(song.artistTipUrl || song.tipUrl || ''),
    artistTipLabel: String(song.artistTipLabel || song.tipLabel || ''),
    album: 'Downloaded Offline',
    category: String(song.category || 'community'),
    language: String(song.language || 'Community'),
    bpm: Number(song.bpm || inlineChart?.bpm || 112),
    key: String(song.key || inlineChart?.key || 'C major'),
    duration: Number(song.duration || song.seconds || inlineChart?.duration || 45),
    shareCode: String(song.shareCode || ''),
    creatorTier: String(song.creatorTier || 'basic_prebaked'),
    audioUrl: String(song.audioUrl || ''),
    videoUrl: song.videoUrl ? String(song.videoUrl) : null,
    coverUrl: String(song.coverUrl || '/art/ui/hero-piano-tide.jpg'),
    vaultPackUrl: String(song.vaultPackUrl || ''),
    inlineChart,
    inlineLyrics,
    noteCounts: song.noteCounts || (inlineChart?.tiers
      ? {
          '1': inlineChart.tiers['1']?.length || 0,
          '2': inlineChart.tiers['2']?.length || 0,
          '3': inlineChart.tiers['3']?.length || 0,
          '4': inlineChart.tiers['4']?.length || 0,
          '5': inlineChart.tiers['5']?.length || 0,
        }
      : { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 }),
    radar: song.radar || inlineChart?.radar || { melody: 82, chords: 86, twoHand: 78, speed: 70, expression: 82 },
    rank: 1,
    starCost: 0,
    isCommunitySong: true,
    isOfflineSaved: true,
    audioMime,
    audioBytes,
    bytes,
    savedAt: Date.now(),
  };

  await idbPut(record);
  return toSummary(record);
}

/**
 * Batch-download an array of songs (e.g., an artist's full catalog, album, or playlist) offline.
 */
export async function downloadSongsBatchOffline(songs, { onProgress, fetchImpl } = {}) {
  const list = Array.isArray(songs) ? songs : [];
  const saved = [];
  const failed = [];
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    try {
      const rec = await saveSongOffline(item, { fetchImpl });
      saved.push(rec);
    } catch (err) {
      failed.push({ id: canonicalOfflineId(item), error: err?.message || 'save_failed' });
    }
    if (typeof onProgress === 'function') {
      onProgress({
        done: i + 1,
        total: list.length,
        current: item,
        ok: saved.length,
        failed: failed.length,
      });
    }
  }
  return {
    ok: failed.length === 0,
    total: list.length,
    saved,
    failed,
  };
}

/**
 * List all songs currently saved in the offline DLC vault (newest first).
 */
export async function listOfflineSongs() {
  const all = await idbGetAll();
  return all
    .map(toSummary)
    .filter(Boolean)
    .sort((a, b) => Number(b.savedAt || 0) - Number(a.savedAt || 0));
}

/**
 * Hydrate an offline-saved song with a playable local Blob audio URL when audioBytes are cached.
 */
export async function getOfflineSongHydrated(songId) {
  let rec = null;
  for (const key of candidateKeys(songId)) {
    rec = await idbGet(key);
    if (rec) break;
  }
  if (!rec) return null;

  let playableAudioUrl = rec.audioUrl || '';
  if (rec.audioBytes && rec.audioBytes.byteLength > 0 && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const blob = new Blob([rec.audioBytes], { type: rec.audioMime || 'audio/mpeg' });
    playableAudioUrl = URL.createObjectURL(blob);
  }

  return {
    ...toSummary(rec),
    audioUrl: playableAudioUrl,
  };
}

export async function isSongSavedOffline(songId) {
  for (const key of candidateKeys(songId)) {
    const rec = await idbGet(key);
    if (rec) return true;
  }
  return false;
}

export async function removeOfflineSong(songId) {
  let removed = false;
  for (const key of candidateKeys(songId)) {
    const existing = await idbGet(key);
    if (existing) {
      await idbDelete(key);
      removed = true;
    }
  }
  return { ok: true, removed };
}

/**
 * Export a portable `.shiosakipack.json` DLC pack (playlist, album, or artist bundle).
 */
export function exportDlcPackJson(meta = {}, songs = []) {
  const cleanSongs = (Array.isArray(songs) ? songs : []).map((s) => ({
    id: canonicalOfflineId(s),
    songId: String(s.songId || canonicalOfflineId(s).replace(/^community-/, '')),
    title: String(s.title || 'Untitled'),
    titleNative: String(s.titleNative || ''),
    artist: String(s.artist || s.artistName || 'Community Creator'),
    artistHandle: String(s.artistHandle || ''),
    artistTipUrl: String(s.artistTipUrl || s.tipUrl || ''),
    artistTipLabel: String(s.artistTipLabel || s.tipLabel || ''),
    bpm: Number(s.bpm || s.inlineChart?.bpm || 112),
    key: String(s.key || s.inlineChart?.key || 'C major'),
    duration: Number(s.duration || s.seconds || s.inlineChart?.duration || 45),
    shareCode: String(s.shareCode || ''),
    audioUrl: String(s.audioUrl || ''),
    videoUrl: s.videoUrl ? String(s.videoUrl) : null,
    coverUrl: String(s.coverUrl || ''),
    vaultPackUrl: String(s.vaultPackUrl || ''),
    inlineChart: s.inlineChart || s.chart || null,
    inlineLyrics: Array.isArray(s.inlineLyrics) ? s.inlineLyrics : (Array.isArray(s.lyrics) ? s.lyrics : []),
  }));

  const payload = {
    format: 'shiosaki-dlc-pack',
    version: 1,
    exportedAt: new Date().toISOString(),
    meta: {
      title: String(meta.title || 'Shiosaki Free DLC Pack'),
      kind: String(meta.kind || 'playlist'),
      description: String(meta.description || ''),
      shareCode: String(meta.shareCode || ''),
      ownerHandle: String(meta.ownerHandle || meta.artistHandle || ''),
      ownerName: String(meta.ownerName || meta.artistName || ''),
      tipUrl: String(meta.tipUrl || ''),
      tipLabel: String(meta.tipLabel || ''),
    },
    songs: cleanSongs,
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Parse and validate an imported `.shiosakipack.json` (either multi-song DLC pack or single pre-baked drop).
 */
export function parseImportedDlcPackJson(rawJsonText) {
  let parsed;
  try {
    parsed = typeof rawJsonText === 'string' ? JSON.parse(rawJsonText) : rawJsonText;
  } catch {
    return { ok: false, error: 'invalid_json', meta: null, songs: [] };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'invalid_pack_object', meta: null, songs: [] };
  }

  // Case 1: Standard multi-song DLC pack
  if (parsed.format === 'shiosaki-dlc-pack' && Array.isArray(parsed.songs)) {
    const songs = parsed.songs.filter((s) => s && typeof s === 'object' && (s.title || s.id || s.songId));
    if (!songs.length) {
      return { ok: false, error: 'empty_dlc_pack', meta: parsed.meta || null, songs: [] };
    }
    return {
      ok: true,
      meta: parsed.meta || { title: 'Imported DLC Pack', kind: 'playlist' },
      songs,
    };
  }

  // Case 2: Single pre-baked song pack (`{ title, chart, lyrics, ... }`)
  if (parsed.title && (parsed.chart || parsed.inlineChart)) {
    const single = {
      id: canonicalOfflineId(parsed) || `imported-${Date.now()}`,
      songId: String(parsed.songId || `imported_${Date.now()}`),
      title: String(parsed.title),
      artist: String(parsed.artist || parsed.artistName || 'Local Creator'),
      bpm: Number(parsed.bpm || parsed.chart?.bpm || parsed.inlineChart?.bpm || 112),
      key: String(parsed.key || parsed.chart?.key || parsed.inlineChart?.key || 'C major'),
      duration: Number(parsed.duration || parsed.chart?.duration || parsed.inlineChart?.duration || 45),
      audioUrl: String(parsed.audioUrl || ''),
      videoUrl: parsed.videoUrl ? String(parsed.videoUrl) : null,
      coverUrl: String(parsed.coverUrl || ''),
      shareCode: String(parsed.shareCode || ''),
      inlineChart: parsed.inlineChart || parsed.chart,
      inlineLyrics: Array.isArray(parsed.inlineLyrics) ? parsed.inlineLyrics : (Array.isArray(parsed.lyrics) ? parsed.lyrics : []),
    };
    return {
      ok: true,
      meta: { title: single.title, kind: 'song' },
      songs: [single],
    };
  }

  return { ok: false, error: 'unrecognized_pack_format', meta: null, songs: [] };
}

/**
 * Trigger a 1-click browser file download for a portable `.shiosakipack.json` or `shiosaki-album.json`.
 */
export function triggerBrowserPackDownload(filename, jsonString) {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return false;
  }
  const safeName = String(filename || 'shiosaki-pack.shiosakipack.json').replace(/[<>:"/\\|?*]+/g, '-');
  const blob = new Blob([String(jsonString || '{}')], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
