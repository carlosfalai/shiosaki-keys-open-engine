import { UI_ART } from './artManifest.js';
import {
  PUBLIC_DOMAIN_SAFE_CLASSICS,
  HOW_WE_DID_IT_RECIPE,
  prebakeAudioFileInBrowser,
  validatePrebakedSubmission,
  adaptCommunitySongToShiosaki,
} from '../creator/browserPrebaker.js';
import {
  FREE_CREATOR_POLICY,
  sanitizeDirectTipUrl,
  isIosAppStoreBuild,
  listCommunitySongs,
  submitFreePrebakedSong,
  reportCommunitySong,
  boostCommunitySong,
  upsertCreatorProfile,
  getCreatorProfile,
  createSongCollection,
  listSongCollections,
  recordCollectionDownload,
  listPublicArtists,
  getArtistCatalog,
  setFollowArtist,
  listMySocialConnections,
  AUTOPILOT_BOARDS,
  COMMUNITY_API_BASE,
  JAM_WS_BASE,
  listAutopilotBoards,
  listBoardSongs,
  listSongReplies,
  postSongReply,
  connectGithubRepoToPlatform,
} from '../creator/communityApi.js';
import {
  saveSongOffline,
  downloadSongsBatchOffline,
  listOfflineSongs,
  removeOfflineSong,
  exportDlcPackJson,
  parseImportedDlcPackJson,
  triggerBrowserPackDownload,
} from '../creator/offlineVault.js';
import {
  renderQrCodeSvg,
  sanitizeCustomQrDataUrl,
  compressQrImageFile,
} from '../creator/qrCodeSvg.js';
import {
  OFFICIAL_VAULT_REPO,
  parseGithubRepoSpec,
  loadGithubAlbumManifest,
  searchGithubSongsAndAlbums,
  inspectCustomGithubRepo,
  savePinnedGithubAlbum,
  listPinnedGithubAlbums,
  removePinnedGithubAlbum,
  buildGithubAlbumJson,
  pushSongDirectlyToUserGithubRepo,
} from '../creator/githubCatalogSearch.js';

const ACCOUNT_STORAGE_KEY = 'shiosaki_creator_acct_v1';
const PROFILE_STORAGE_KEY = 'shiosaki_creator_profile_v1';
const USER_GH_TARGET_KEY = 'shiosaki_user_gh_target_v1';

function loadUserGithubTarget() {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(USER_GH_TARGET_KEY) : null;
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveUserGithubTarget(cfg) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(USER_GH_TARGET_KEY, JSON.stringify(cfg));
  } catch { /* ignore */ }
}

export function getOrCreateCreatorAccountId() {
  try {
    if (typeof localStorage === 'undefined') return 'acct_local';
    let id = localStorage.getItem(ACCOUNT_STORAGE_KEY);
    if (!id) {
      id = `sk_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
      localStorage.setItem(ACCOUNT_STORAGE_KEY, id);
    }
    return id;
  } catch {
    return 'acct_local';
  }
}

function readStorage(key, fallback = '') {
  try {
    return (typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null) || fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key, val) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, val);
  } catch { /* ignore */ }
}

function loadSavedProfile() {
  try {
    const raw = readStorage(PROFILE_STORAGE_KEY, '');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveLocalProfile(p) {
  writeStorage(PROFILE_STORAGE_KEY, JSON.stringify(p));
}

const savedProf = loadSavedProfile();
const savedGhTarget = loadUserGithubTarget();

const GITHUB_QUICK_CHIPS = [
  { label: '🐾 Shiosaki Pet', q: 'Shiosaki Pet' },
  { label: '🎭 Operas', q: 'Operas' },
  { label: '🏮 Chinese', q: 'Chinese' },
  { label: '💃 Salsa', q: 'Salsa' },
  { label: '🇫🇷 French', q: 'French' },
  { label: '🇯🇵 Japanese', q: 'Japanese' },
  { label: '🎄 Christmas', q: 'Christmas' },
];

const uiState = {
  subTab: 'github', // 'github' (default!) | 'studio' | 'vault' | 'boards' | 'open-engine'
  rightsOrigin: 'original', // 'original' | 'public_domain_remix' | 'modern_cover'
  rightsSigner: '',
  rightsAttested: false,
  showRecipe: false,
  showClassics: false,
  shareCodeInput: '',
  // GitHub Songs & Albums Explorer
  ghQuery: '',
  ghLoading: false,
  ghLoadedOnce: false,
  ghSourceNote: '',
  ghError: '',
  ghAlbums: [],
  ghSongs: [],
  ghRepos: [],
  ghExpandedAlbums: new Map(), // albumKey -> { open, loading, data, error }
  ghSavingAlbumKey: '',
  ghSaveProgress: null, // { done, total, label }
  ghConnectedRepos: [],
  ghConnectRepoInput: savedGhTarget.repo || '',
  ghConnectHandleInput: savedProf.handle || '',
  ghConnectBusy: false,
  ghConnectStatus: '',
  ghLastConnected: null,
  ghDirectPushOpen: false,
  ghTargetRepo: savedGhTarget.repo || '',
  ghTargetBranch: savedGhTarget.branch || 'main',
  ghTargetToken: savedGhTarget.token || '',
  pinnedGithubAlbums: listPinnedGithubAlbums(),
  // My Creator Profile & Direct PayPal/Zelle/Venmo QR Code
  profileHandle: savedProf.handle || '',
  profileDisplayName: savedProf.displayName || '',
  profileBio: savedProf.bio || '',
  profileTipUrl: savedProf.tipUrl || '',
  profileTipLabel: savedProf.tipLabel || '',
  profileTipHandle: savedProf.tipHandle || '',
  profileTipQrData: savedProf.tipQrData || '',
  profileBusy: false,
  profileStatus: '',
  profileRegistered: Boolean(savedProf.registered || savedProf.handle),
  profileLoadedServer: false,
  // Shareable Playlist / Album Builder
  collKind: 'playlist', // 'playlist' | 'album'
  collTitle: '',
  collDesc: '',
  collSelectedKeys: new Set(),
  collBusy: false,
  collMinted: null,
  // Friends & Musicians Directory
  friendHandleInput: '',
  socialTab: 'friends', // 'friends' | 'discover'
  socialLoadedOnce: false,
  socialLoading: false,
  friends: [],
  following: [],
  followers: [],
  publicArtists: [],
  selectedArtistHandle: '',
  selectedArtistCatalog: null,
  selectedArtistLoading: false,
  batchProgress: null, // { done, total, label }
  // Collections & Offline Vault
  collectionsLoadedOnce: false,
  collections: [],
  offlineLoadedOnce: false,
  offlineSongs: [],
  // Free 1-Click AI Upload ($0)
  freeReleaseKind: 'song', // 'song' | 'solo' | 'cover_arrangement'
  freeBoard: 'piano',
  basicTitle: '',
  basicArtist: '',
  basicKey: '',
  basicBpm: '',
  basicLyrics: '',
  basicBusy: false,
  basicStatus: '',
  prebaked: null,
  // Private Local-Device Practice ($0, zero upload)
  localTitle: '',
  localLyrics: '',
  localBusy: false,
  localStatus: '',
  // Community Feed
  communityLoading: false,
  communityLoadedOnce: false,
  communitySongs: [],
  communityError: '',
  // Autopilot 4chan-Style Music Boards
  activeBoard: 'piano',
  boardSort: 'bump', // 'bump' | 'new' | 'top'
  boardsMeta: AUTOPILOT_BOARDS,
  boardSongs: [],
  boardLoading: false,
  boardLoadedKey: '',
  expandedRepliesBySong: new Map(), // songId -> { open, loading, replies }
  replyDraftBySong: new Map(),
  replySageBySong: new Map(),
  replyTripBySong: new Map(),
  // Board Instant Anonymous / #tripcode Drop
  boardDropOpen: false,
  boardDropBoard: 'piano',
  boardDropTitle: '',
  boardDropAnonymous: true,
  boardDropTripcode: '',
  boardDropLyrics: '',
  boardDropBusy: false,
  boardDropStatus: '',
};

let pendingBoardAudioFile = null;
let pendingBoardVideoFile = null;
let pendingBasicAudioFile = null;
let pendingBasicVideoFile = null;
let pendingLocalAudioFile = null;
let pendingLocalVideoFile = null;
const activeBlobUrls = [];

const AI_OPERATOR_PROMPT = `You are operating the 100% free, open-source MIT Shiosaki Keys Piano & ROLI LUMI Engine ($0 upload fees, 0% platform cut).
Permanent public repos:
- Engine, CLI compilers & 1-click GitHub Pages self-host: https://github.com/carlosfalai/shiosaki-keys-open-engine
- Public $0 Song Vault & Free DLC storage: https://github.com/carlosfalai/shiosaki-song-vault
- Live REST API: ${COMMUNITY_API_BASE}
- Live Multiplayer LUMI Jam WebSocket: ${JAM_WS_BASE}

Workflow:
1. Create 100% original music or pre-1931 public-domain arrangements only (no modern copyrighted covers on public boards).
2. Compile audio (.mp3/.wav/.ogg) + plain/karaoke/bilingual lyrics into a 5-tier LUMI piano chart (MIDI 48..95, T1 Song Chords -> T5 Master + catchyHook) using tools/compile_song_pack.py or src/creator/browserPrebaker.js.
3. Publish free via tools/publish_to_api.py or POST /artist/songs/free-prebaked (supports releaseKind: song|solo|cover_arrangement, board: piano|anime|pop|salsa|classic|b, anonymous, tripcodePass, tipUrl, tipHandle, tipQrData). Followers receive instant 🔔 release alerts playable in 1 click on LUMI.
4. Or host your own public GitHub Album repo with shiosaki-album.json (format shiosaki-keys-album-v1) + GitHub topic "shiosaki-keys-songs" so Shiosaki Keys discovers, streams, and pins your album automatically at $0.`;

export function setCreatorStudioSubTab(tab) {
  const allowed = new Set(['github', 'studio', 'vault', 'boards', 'open-engine']);
  uiState.subTab = allowed.has(tab) ? tab : 'github';
}

export function focusCreatorArtist(handleOrId) {
  uiState.subTab = 'vault';
  uiState.selectedArtistHandle = String(handleOrId || '').replace(/^@+/, '').trim();
  uiState.selectedArtistCatalog = null;
}

export function searchGithubInCreatorStudio(query = '') {
  uiState.subTab = 'github';
  uiState.ghQuery = String(query || '').trim();
  uiState.ghLoadedOnce = false;
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

function getVideoExt(file) {
  const name = String(file?.name || '').toLowerCase();
  if (name.endsWith('.ogv')) return 'ogv';
  return 'mp4';
}

function buildLocalPlayableSong({ title, artist, prebaked, audioBlobUrl, videoBlobUrl, isLocalPrivate = true }) {
  const safeId = `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const cleanTitle = title || 'My Local Song';
  return {
    id: safeId,
    title: cleanTitle,
    titleNative: isLocalPrivate ? 'Private Local Practice · On-Device Only' : 'Pre-Baked Preview',
    artist: artist || 'Local Creator',
    album: isLocalPrivate ? 'Private Local Practice' : 'Community Uploads',
    bpm: Math.round(prebaked.bpm || 100),
    key: prebaked.key || 'C major',
    duration: prebaked.duration || prebaked.chart?.duration || 60,
    audioUrl: audioBlobUrl,
    videoUrl: videoBlobUrl || '',
    coverUrl: UI_ART.heroPianoTide,
    clipFrames: [],
    rank: 0,
    starCost: 0,
    isOperaBoss: false,
    isLocalPrivate,
    radar: prebaked.chart?.radar || { melody: 75, chords: 80, twoHand: 74, speed: 68, expression: 78 },
    noteCounts: {
      '1': prebaked.chart?.tiers?.['1']?.length || 0,
      '2': prebaked.chart?.tiers?.['2']?.length || 0,
      '3': prebaked.chart?.tiers?.['3']?.length || 0,
      '4': prebaked.chart?.tiers?.['4']?.length || 0,
      '5': prebaked.chart?.tiers?.['5']?.length || 0,
    },
    inlineChart: prebaked.chart,
    inlineLyrics: prebaked.lyrics || [],
  };
}

function renderRecipeItems() {
  const items = Array.isArray(HOW_WE_DID_IT_RECIPE)
    ? HOW_WE_DID_IT_RECIPE
    : Array.isArray(HOW_WE_DID_IT_RECIPE?.steps)
      ? HOW_WE_DID_IT_RECIPE.steps
      : [];
  return items
    .map((item, idx) => {
      if (typeof item === 'string') {
        return `<div class="recipe-step"><span class="recipe-num">${idx + 1}</span><div><p>${esc(item)}</p></div></div>`;
      }
      const heading = item.title || item.heading || `Step ${item.step || idx + 1}`;
      const body = item.summary || item.body || item.description || item.instruction || '';
      const tip = item.tip ? String(item.tip) : '';
      const tips = Array.isArray(item.tips) ? item.tips : Array.isArray(item.details) ? item.details : [];
      return `
        <div class="recipe-step">
          <span class="recipe-num">${esc(item.step || idx + 1)}</span>
          <div>
            <strong>${esc(heading)}</strong>
            ${body ? `<p>${esc(body)}</p>` : ''}
            ${tip ? `<p class="recipe-tip">💡 ${esc(tip)}</p>` : ''}
            ${tips.length ? `<ul>${tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
          </div>
        </div>
      `;
    })
    .join('');
}

function albumKeyFor(alb, idx = 0) {
  return String(alb?.manifestUrl || `${alb?.repo || OFFICIAL_VAULT_REPO}:${alb?.id || idx}`);
}

export function renderCreatorStudioView(
  containerEl,
  {
    catalogSongs = [],
    onPlayDynamicSong,
    onStartJamWithSong,
    onCommunitySongsUpdated,
    onOfflineVaultUpdated,
    onOpenCollectionOnWheel,
    onOpenGithubAlbumOnWheel,
    onResolveUniversalCode,
    onOpenTipModal,
    onSocialChanged,
    onReleasePublished,
    onOpenDocs,
    onToast,
    initialCommunitySongs = null,
  } = {}
) {
  if (!containerEl) return;

  if (Array.isArray(initialCommunitySongs) && !uiState.communityLoadedOnce) {
    uiState.communitySongs = initialCommunitySongs;
  }

  const toast = (msg) => onToast?.(msg);
  const iosShell = isIosAppStoreBuild();
  const isModernCover = uiState.rightsOrigin === 'modern_cover';
  const rightsReady = !isModernCover && uiState.rightsSigner.trim().length >= 3 && uiState.rightsAttested;
  const publicDisabledAttr = isModernCover ? 'disabled' : '';
  const acctId = getOrCreateCreatorAccountId();

  const rerender = () =>
    renderCreatorStudioView(containerEl, {
      catalogSongs,
      onPlayDynamicSong,
      onStartJamWithSong,
      onCommunitySongsUpdated,
      onOfflineVaultUpdated,
      onOpenCollectionOnWheel,
      onOpenGithubAlbumOnWheel,
      onResolveUniversalCode,
      onOpenTipModal,
      onSocialChanged,
      onReleasePublished,
      onOpenDocs,
      onToast,
    });

  async function runGithubSearch(queryOverride = null) {
    const q = queryOverride !== null ? String(queryOverride).trim() : uiState.ghQuery.trim();
    if (queryOverride !== null) uiState.ghQuery = q;
    if (uiState.ghLoading) return;
    uiState.ghLoading = true;
    uiState.ghError = '';
    rerender();
    try {
      const repoSpec = parseGithubRepoSpec(q);
      if (repoSpec) {
        const res = await inspectCustomGithubRepo(q);
        if (res.ok) {
          uiState.ghAlbums = res.albums || [];
          uiState.ghSongs = res.tracks || [];
          uiState.ghRepos = [];
          uiState.ghSourceNote = `Inspected GitHub repo ${res.repo} (${res.kind})`;
        } else {
          uiState.ghAlbums = [];
          uiState.ghSongs = [];
          uiState.ghRepos = [];
          uiState.ghError = `No shiosaki-album.json, albums/index.json, or *.shiosakipack.json found in ${res.repo || q}.`;
          uiState.ghSourceNote = '';
        }
      } else {
        const res = await searchGithubSongsAndAlbums(q);
        uiState.ghAlbums = Array.isArray(res.albums) ? res.albums : [];
        uiState.ghSongs = Array.isArray(res.songs) ? res.songs : [];
        uiState.ghRepos = Array.isArray(res.repos) ? res.repos : [];
        uiState.ghConnectedRepos = Array.isArray(res.connectedRepos) ? res.connectedRepos : [];
        uiState.ghSourceNote = res.sourceNote || '';
      }
      uiState.ghLoadedOnce = true;
    } catch (err) {
      uiState.ghError = err?.message || 'GitHub search is unavailable right now.';
      uiState.ghLoadedOnce = true;
    } finally {
      uiState.ghLoading = false;
      rerender();
    }
  }

  async function ensureGithubAlbumLoaded(alb, idx = 0) {
    const key = albumKeyFor(alb, idx);
    const existing = uiState.ghExpandedAlbums.get(key);
    if (existing?.data) return existing.data;
    if (Array.isArray(alb?.tracks) && alb.tracks.length > 0) {
      uiState.ghExpandedAlbums.set(key, { open: Boolean(existing?.open), loading: false, data: alb, error: '' });
      return alb;
    }
    const target = alb?.manifestUrl || alb?.repo;
    if (!target) throw new Error('missing_manifest_url');
    const loaded = await loadGithubAlbumManifest(target);
    uiState.ghExpandedAlbums.set(key, { open: Boolean(existing?.open), loading: false, data: loaded, error: '' });
    return loaded;
  }

  async function refreshCommunityFeed(silent = false) {
    if (uiState.communityLoading) return;
    uiState.communityLoading = true;
    uiState.communityError = '';
    if (!silent) rerender();
    try {
      const res = await listCommunitySongs({ limit: 40 });
      const rawList = Array.isArray(res) ? res : Array.isArray(res?.songs) ? res.songs : [];
      uiState.communitySongs = rawList;
      uiState.communityLoadedOnce = true;
      onCommunitySongsUpdated?.(rawList);
    } catch (err) {
      uiState.communityError = err?.message || 'Community feed is offline right now.';
      uiState.communityLoadedOnce = true;
    } finally {
      uiState.communityLoading = false;
      rerender();
    }
  }

  async function refreshOfflineShelf() {
    try {
      uiState.offlineSongs = await listOfflineSongs();
      uiState.pinnedGithubAlbums = listPinnedGithubAlbums();
      uiState.offlineLoadedOnce = true;
      onOfflineVaultUpdated?.(uiState.offlineSongs);
    } catch {
      uiState.offlineLoadedOnce = true;
    }
    rerender();
  }

  async function refreshSocialAndCollections() {
    if (uiState.socialLoading) return;
    uiState.socialLoading = true;
    try {
      const [artists, collections, social, prof] = await Promise.all([
        listPublicArtists({ limit: 30, viewerId: acctId }).catch(() => []),
        listSongCollections({ kind: 'all', limit: 30 }).catch(() => []),
        listMySocialConnections(acctId).catch(() => ({ friends: [], following: [], followers: [] })),
        (!uiState.profileLoadedServer && uiState.profileRegistered)
          ? getCreatorProfile(acctId).catch(() => null)
          : Promise.resolve(null),
      ]);
      uiState.publicArtists = Array.isArray(artists) ? artists : [];
      uiState.collections = Array.isArray(collections) ? collections : [];
      uiState.friends = Array.isArray(social?.friends) ? social.friends : [];
      uiState.following = Array.isArray(social?.following) ? social.following : [];
      uiState.followers = Array.isArray(social?.followers) ? social.followers : [];
      if (prof && !uiState.profileLoadedServer) {
        uiState.profileLoadedServer = true;
        if (!uiState.profileHandle && prof.handle) uiState.profileHandle = prof.handle;
        if (!uiState.profileDisplayName && prof.displayName) uiState.profileDisplayName = prof.displayName;
        if (!uiState.profileBio && prof.bio) uiState.profileBio = prof.bio;
        if (!uiState.profileTipUrl && prof.tipUrl) uiState.profileTipUrl = prof.tipUrl;
        if (!uiState.profileTipLabel && prof.tipLabel) uiState.profileTipLabel = prof.tipLabel;
        if (!uiState.profileTipHandle && prof.tipHandle) uiState.profileTipHandle = prof.tipHandle;
        if (!uiState.profileTipQrData && prof.tipQrData) uiState.profileTipQrData = prof.tipQrData;
      }
      uiState.socialLoadedOnce = true;
      uiState.collectionsLoadedOnce = true;
    } finally {
      uiState.socialLoading = false;
      rerender();
    }
  }

  async function loadSelectedArtist(handleOrId) {
    const clean = String(handleOrId || '').replace(/^@+/, '').trim();
    if (!clean) return;
    uiState.selectedArtistHandle = clean;
    uiState.selectedArtistLoading = true;
    rerender();
    try {
      const data = await getArtistCatalog(clean, { viewerId: acctId });
      uiState.selectedArtistCatalog = data || null;
    } catch (err) {
      toast(err?.message || `Could not load @${clean}'s catalog.`);
      uiState.selectedArtistCatalog = null;
    } finally {
      uiState.selectedArtistLoading = false;
      rerender();
    }
  }

  async function refreshBoardSongs(force = false) {
    const key = `${uiState.activeBoard}:${uiState.boardSort}`;
    if (!force && (uiState.boardLoading || uiState.boardLoadedKey === key)) return;
    uiState.boardLoading = true;
    rerender();
    try {
      const [boardsRes, songsRes] = await Promise.all([
        listAutopilotBoards().catch(() => AUTOPILOT_BOARDS),
        listBoardSongs(uiState.activeBoard, { limit: 40, sort: uiState.boardSort }).catch(() => ({ songs: [] })),
      ]);
      if (Array.isArray(boardsRes) && boardsRes.length) uiState.boardsMeta = boardsRes;
      uiState.boardSongs = Array.isArray(songsRes?.songs) ? songsRes.songs : [];
      uiState.boardLoadedKey = key;
    } finally {
      uiState.boardLoading = false;
      rerender();
    }
  }

  if (uiState.subTab === 'github' && !uiState.ghLoadedOnce && !uiState.ghLoading) {
    runGithubSearch();
  }
  if (uiState.subTab === 'boards' && uiState.boardLoadedKey !== `${uiState.activeBoard}:${uiState.boardSort}` && !uiState.boardLoading) {
    refreshBoardSongs(false);
  }
  if (!uiState.communityLoadedOnce && !uiState.communityLoading) {
    refreshCommunityFeed(true);
  }
  if (!uiState.offlineLoadedOnce) {
    refreshOfflineShelf();
  }
  if (uiState.subTab === 'vault' && !uiState.socialLoadedOnce && !uiState.socialLoading) {
    refreshSocialAndCollections();
  }
  if (uiState.selectedArtistHandle && !uiState.selectedArtistCatalog && !uiState.selectedArtistLoading) {
    loadSelectedArtist(uiState.selectedArtistHandle);
  }

  const adaptedCommunity = uiState.communitySongs.map((raw) =>
    raw.isCommunitySong ? raw : adaptCommunitySongToShiosaki(raw)
  );
  const adaptedById = new Map(adaptedCommunity.map((s) => [s.id, s]));
  const offlineIdSet = new Set();
  for (const os of uiState.offlineSongs) {
    offlineIdSet.add(os.id);
    if (os.songId) offlineIdSet.add(os.songId);
  }
  const pinnedIds = new Set((uiState.pinnedGithubAlbums || []).map((a) => a.id));
  const followingHandles = new Set(
    [...uiState.friends, ...uiState.following]
      .map((x) => String(x.handle || '').replace(/^@+/, '').toLowerCase())
      .filter(Boolean)
  );
  const friendHandles = new Set(
    uiState.friends
      .map((x) => String(x.handle || '').replace(/^@+/, '').toLowerCase())
      .filter(Boolean)
  );

  const featuredCatalogSlice = (catalogSongs || [])
    .filter((s) => !s.isCommunitySong && !s.isOfflineSaved)
    .slice(0, 14);

  const builderCandidates = [
    ...adaptedCommunity.map((s) => ({
      key: `comm:${s.songId || s.id}`,
      badge: '🌐 Community',
      title: s.title,
      artist: s.artist,
      ref: { songId: s.songId || s.id.replace(/^community-/, ''), shareCode: s.shareCode || undefined },
      songObj: s,
    })),
    ...featuredCatalogSlice.map((s) => ({
      key: `cat:${s.id}`,
      badge: `🎹 ${s.album}`,
      title: s.title,
      artist: s.artist,
      ref: { catalogId: s.id, title: s.title, artist: s.artist },
      songObj: s,
    })),
  ];

  // ==================== TAB 1: GITHUB SONGS & ALBUMS (DEFAULT) ====================
  const renderGithubTab = () => `
    <!-- 1-CLICK CONNECT YOUR GITHUB & SHARE SONGS WITH EVERYONE -->
    <section class="creator-section vault-banner-card gh-connect-card" id="github-connect-section">
      <div class="vault-card-banner" style="--banner-img: url('${esc(UI_ART.vaultTapeSwap)}')">
        <div class="vault-banner-overlay">
          <div>
            <div class="modal-eyebrow">🔗 CONNECT YOUR GITHUB REPO · 100% DECENTRALIZED · $0 HOSTING FOREVER</div>
            <h2>Connect Your GitHub &amp; Share Songs With Everyone</h2>
            <p class="creator-sec-sub">
              Link any public GitHub repo (with <code>shiosaki-album.json</code>) so every player can find, play, jam, and save your songs — or turn on 1-click browser push so our AI Auto-Wirer uploads songs straight into your own GitHub!
            </p>
          </div>
        </div>
        <span class="direct-zero-badge">$0 Cost · Followers Get Instant 🔔 LUMI Alerts</span>
      </div>

      <div class="gh-connect-grid">
        <div class="creator-field">
          <label for="gh-connect-repo-input">Your Public GitHub Repository (<code>owner/repo</code> or full URL)</label>
          <input
            type="text"
            id="gh-connect-repo-input"
            class="creator-input"
            placeholder="e.g. https://github.com/yourname/my-lumi-songs"
            value="${esc(uiState.ghConnectRepoInput)}"
          />
        </div>
        <div class="creator-field">
          <label for="gh-connect-handle-input">Your @Handle (for Followers &amp; Alerts)</label>
          <input
            type="text"
            id="gh-connect-handle-input"
            class="creator-input"
            placeholder="e.g. minato_keys"
            value="${esc(uiState.ghConnectHandleInput || uiState.profileHandle)}"
          />
        </div>
        <button class="btn-gold" id="btn-connect-github-repo" ${uiState.ghConnectBusy ? 'disabled' : ''}>
          ${uiState.ghConnectBusy ? '⏳ Verifying Repo...' : '🔗 Connect GitHub Repo'}
        </button>
      </div>

      ${uiState.ghConnectStatus ? `<div class="door-status" style="margin-bottom:10px;">${esc(uiState.ghConnectStatus)}</div>` : ''}

      ${uiState.ghLastConnected ? `
        <div class="gh-connect-result" id="gh-connect-result">
          <div>
            <strong>✓ Connected to Shiosaki Keys:</strong>
            <span class="code-chip">🐙 ${esc(uiState.ghLastConnected.repo)}</span>
            <span>${esc(uiState.ghLastConnected.title)} (${Number(uiState.ghLastConnected.trackCount || 0)} tracks)</span>
          </div>
          <div class="community-actions">
            <button class="btn-gold btn-sm" id="btn-connected-open-wheel">🎡 Play on Song Wheel</button>
            <button class="btn-secondary btn-sm" id="btn-connected-copy-share">🔗 Copy Share Link (?gh=${esc(uiState.ghLastConnected.repo)})</button>
          </div>
        </div>
      ` : ''}

      <div class="community-actions">
        <button class="btn-secondary btn-sm" id="toggle-gh-direct-push">
          🐙 ${uiState.ghDirectPushOpen ? 'Hide Browser-to-GitHub Direct Push Setup' : 'Setup 1-Click Browser Push to Your Own GitHub (Optional)'}
        </button>
        <button class="btn-ghost btn-sm" id="btn-gh-download-starter">
          📦 Download Starter shiosaki-album.json Template
        </button>
      </div>

      ${uiState.ghDirectPushOpen ? `
        <div class="gh-push-drawer" id="gh-direct-push-drawer">
          <div class="zero-oversight-note">
            🔒 <strong>100% Client-Side Privacy:</strong> Your optional fine-grained GitHub token stays strictly inside your own browser and talks directly to <code>api.github.com</code> — it is never sent to our servers.
          </div>
          <div class="gh-push-grid">
            <div class="creator-field">
              <label for="gh-target-repo">Target GitHub Repo (<code>owner/repo</code>)</label>
              <input type="text" id="gh-target-repo" class="creator-input" placeholder="yourname/my-lumi-songs" value="${esc(uiState.ghTargetRepo)}" />
            </div>
            <div class="creator-field">
              <label for="gh-target-branch">Branch</label>
              <input type="text" id="gh-target-branch" class="creator-input" placeholder="main" value="${esc(uiState.ghTargetBranch)}" />
            </div>
            <div class="creator-field">
              <label for="gh-target-token">Fine-Grained GitHub Token (Contents: Read &amp; Write on that repo)</label>
              <input type="password" id="gh-target-token" class="creator-input" placeholder="github_pat_... (stored in your browser only)" value="${esc(uiState.ghTargetToken)}" />
            </div>
          </div>
          <div class="community-actions">
            <button class="btn-gold btn-sm" id="btn-save-gh-target">💾 Save Browser GitHub Target</button>
            ${uiState.ghTargetToken ? `<button class="btn-ghost btn-sm" id="btn-clear-gh-target">✕ Clear Saved Token</button>` : ''}
            <button class="btn-secondary btn-sm" id="btn-jump-upload-to-gh">✨ Go to 1-Click AI Upload &amp; Push Song</button>
          </div>
        </div>
      ` : ''}
    </section>

    <section class="creator-section vault-banner-card" id="github-explorer-section">
      <div class="vault-card-banner" style="--banner-img: url('${esc(UI_ART.bgListeningBar)}')">
        <div class="vault-banner-overlay">
          <div>
            <div class="modal-eyebrow">🐙 $0 DIRECT GITHUB STREAMING · ZERO DOWNLOADS · 1-CLICK SHARE, JAM &amp; SAVE</div>
            <h2>Search &amp; Share GitHub Songs &amp; Albums</h2>
            <p class="creator-sec-sub">
              Stream <strong>carlosfalai/shiosaki-song-vault</strong> (including <strong>🐾 Shiosaki Pet</strong>) and every creator’s connected GitHub repo — share links, jam together live, or save offline in 1 click!
            </p>
          </div>
        </div>
        <span class="direct-zero-badge">Auto-Watches Pinned Albums for 🔔 New Drops</span>
      </div>

      <div class="gh-search-bar">
        <input
          type="text"
          id="gh-search-input"
          class="creator-input"
          placeholder="Search 'Shiosaki Pet', 'Salsa', song title, or paste github.com/owner/repo..."
          value="${esc(uiState.ghQuery)}"
        />
        <button class="btn-gold" id="btn-gh-search" ${uiState.ghLoading ? 'disabled' : ''}>
          ${uiState.ghLoading ? '⏳ Searching...' : '🔍 Search GitHub'}
        </button>
        ${uiState.ghQuery ? `<button class="btn-ghost btn-sm" id="btn-gh-clear">✕ All Albums</button>` : ''}
      </div>

      <div class="gh-quick-chips">
        ${GITHUB_QUICK_CHIPS.map((c) => `
          <button class="pill-btn ${uiState.ghQuery.toLowerCase() === c.q.toLowerCase() ? 'active' : ''}" data-gh-chip="${esc(c.q)}">${esc(c.label)}</button>
        `).join('')}
      </div>

      <div class="gh-host-tip">
        💡 Host your own album on GitHub with <code>shiosaki-album.json</code> + topic <code>shiosaki-keys-songs</code> and our game finds it automatically!
        ${uiState.ghSourceNote ? `<span class="gh-source-note"> · ${esc(uiState.ghSourceNote)}</span>` : ''}
      </div>

      ${uiState.ghSaveProgress ? `
        <div class="batch-progress-wrap" style="margin: 10px 0;">
          <span>${esc(uiState.ghSaveProgress.label)} (${uiState.ghSaveProgress.done}/${uiState.ghSaveProgress.total})</span>
          <div class="batch-progress-track"><div class="batch-progress-fill" style="width:${Math.round((uiState.ghSaveProgress.done / Math.max(1, uiState.ghSaveProgress.total)) * 100)}%"></div></div>
        </div>
      ` : ''}

      ${uiState.ghError ? `<div class="door-status" style="margin-bottom:10px;">${esc(uiState.ghError)}</div>` : ''}
      ${uiState.ghLoading ? `<p class="creator-sec-sub">Searching GitHub albums &amp; public repositories...</p>` : ''}

      ${uiState.ghAlbums.length > 0 ? `
        <div class="gh-albums-grid" id="gh-albums-grid">
          ${uiState.ghAlbums.map((alb, idx) => {
            const key = albumKeyFor(alb, idx);
            const exp = uiState.ghExpandedAlbums.get(key) || { open: false, loading: false, data: null, error: '' };
            const loaded = exp.data || (Array.isArray(alb.tracks) && alb.tracks.length ? alb : null);
            const isPinned = pinnedIds.has(alb.id);
            const hasCreatorQr = !iosShell && Boolean(
              alb.tipUrl || alb.tipHandle || alb.tipQrData ||
              loaded?.tipUrl || loaded?.tipHandle || loaded?.tipQrData
            );
            const repoBadge = alb.repo || OFFICIAL_VAULT_REPO;
            return `
              <div class="gh-album-card ${exp.open ? 'expanded' : ''}" data-gh-album-card="${esc(alb.id || key)}">
                <div class="gh-album-top">
                  <img class="gh-album-cover" src="${esc(alb.coverUrl || UI_ART.albumOstBreakwater)}" alt="${esc(alb.title)}" loading="lazy" />
                  <div class="gh-album-info">
                    <div class="gh-album-title">${alb.emoji ? `${esc(alb.emoji)} ` : ''}${esc(alb.title)}</div>
                    <div class="gh-album-sub">by ${esc(alb.artist || repoBadge.split('/')[0])} · <strong>${Number(alb.trackCount || loaded?.tracks?.length || 0)} tracks</strong></div>
                    ${alb.description ? `<p class="gh-album-desc">${esc(alb.description)}</p>` : ''}
                    <div class="gh-album-badges">
                      <span class="code-chip">🐙 ${esc(repoBadge)}</span>
                      ${isPinned ? `<span class="pass-live-badge">✓ Saved &amp; Watched</span>` : ''}
                    </div>
                  </div>
                </div>
                <div class="community-actions">
                  <button class="btn-gold btn-sm" data-gh-toggle-tracks="${idx}">
                    ${exp.open ? '▲ Hide Tracks' : '📂 View Tracks & Play'}
                  </button>
                  <button class="btn-secondary btn-sm" data-gh-load-wheel="${idx}">🎡 Load on Song Wheel</button>
                  <button class="btn-secondary btn-sm" data-gh-save-album="${idx}" ${uiState.ghSavingAlbumKey === key ? 'disabled' : ''}>
                    ${uiState.ghSavingAlbumKey === key ? '⏳ Saving...' : isPinned ? '✓ Re-Sync Album' : '💾 Save Whole Album'}
                  </button>
                  <button class="btn-ghost btn-sm" data-gh-share-album="${idx}">🔗 Share With Friends</button>
                  ${hasCreatorQr ? `<button class="btn-secondary btn-sm" data-gh-creator-qr="${idx}">💝 Creator QR</button>` : ''}
                </div>

                ${exp.open ? `
                  <div class="gh-tracklist">
                    ${exp.loading ? `<small class="creator-sec-sub">Loading album tracks from GitHub...</small>` : ''}
                    ${exp.error ? `<small class="creator-sec-sub">${esc(exp.error)}</small>` : ''}
                    ${loaded?.tracks?.length ? loaded.tracks.map((tr, tIdx) => {
                      const savedTrack = offlineIdSet.has(tr.id);
                      return `
                        <div class="mini-track-row">
                          <span class="gh-track-title"><strong>${tIdx + 1}.</strong> ${esc(tr.title)} <small>· ${Math.round(tr.bpm || 100)} BPM · ${esc(tr.key || 'C major')}</small></span>
                          <div class="mini-track-btns">
                            <button class="btn-gold btn-sm" data-gh-track-play="${idx}:${tIdx}">▶ Play</button>
                            <button class="btn-secondary btn-sm" data-gh-track-catchy="${idx}:${tIdx}">⭐ Catchy</button>
                            <button class="btn-ghost btn-sm" data-gh-track-jam="${idx}:${tIdx}">🎹 Jam</button>
                            <button class="btn-ghost btn-sm ${savedTrack ? 'active-pill' : ''}" data-gh-track-save="${idx}:${tIdx}">${savedTrack ? '✓ Saved' : '💾 Save'}</button>
                          </div>
                        </div>
                      `;
                    }).join('') : (!exp.loading ? '<small class="creator-sec-sub">No tracks listed in this manifest.</small>' : '')}
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      ` : (!uiState.ghLoading ? `
        <div class="community-empty">
          No GitHub albums matched "${esc(uiState.ghQuery)}". Try clicking <strong>🐾 Shiosaki Pet</strong> above or pasting a repository like <code>carlosfalai/shiosaki-song-vault</code>!
        </div>
      ` : '')}

      ${uiState.ghSongs.length > 0 ? `
        <div class="gh-subblock">
          <h3>🎵 Matching Tracks (${uiState.ghSongs.length})</h3>
          <div class="gh-tracklist">
            ${uiState.ghSongs.slice(0, 20).map((tr, sIdx) => {
              const savedTrack = offlineIdSet.has(tr.id);
              return `
                <div class="mini-track-row">
                  <span class="gh-track-title"><strong>${esc(tr.title)}</strong> <small>· ${esc(tr.album)} · ${Math.round(tr.bpm || 100)} BPM</small></span>
                  <div class="mini-track-btns">
                    <button class="btn-gold btn-sm" data-gh-song-play="${sIdx}">▶ Play</button>
                    <button class="btn-secondary btn-sm" data-gh-song-catchy="${sIdx}">⭐ Catchy</button>
                    <button class="btn-ghost btn-sm" data-gh-song-jam="${sIdx}">🎹 Jam</button>
                    <button class="btn-ghost btn-sm ${savedTrack ? 'active-pill' : ''}" data-gh-song-save="${sIdx}">${savedTrack ? '✓ Saved' : '💾 Save'}</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      ` : ''}

      ${uiState.ghConnectedRepos.length > 0 ? `
        <div class="gh-subblock">
          <h3>🔗 Connected Community GitHub Repositories (${uiState.ghConnectedRepos.length})</h3>
          <div class="gh-repos-grid">
            ${uiState.ghConnectedRepos.map((cr) => `
              <div class="gh-repo-card">
                <div>
                  <div><strong>🐙 ${esc(cr.title || cr.repo)}</strong> <span class="gh-connected-pill">✓ CONNECTED</span></div>
                  <div class="gh-album-sub">${esc(cr.repo)} · by @${esc(cr.artistHandle || cr.repo.split('/')[0])} · ${Number(cr.trackCount || 0)} tracks</div>
                </div>
                <div class="mini-track-btns">
                  <button class="btn-gold btn-sm" data-gh-open-repo="${esc(cr.repo)}">📂 Open</button>
                  <button class="btn-secondary btn-sm" data-gh-copy-repo-share="${esc(cr.repo)}">🔗 Share</button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      ${uiState.ghRepos.length > 0 ? `
        <div class="gh-subblock">
          <h3>🌍 Community GitHub Repositories (<code>topic:shiosaki-keys-songs</code>)</h3>
          <div class="gh-repos-grid">
            ${uiState.ghRepos.map((r) => `
              <div class="gh-repo-card">
                <div>
                  <strong>🐙 ${esc(r.fullName)}</strong>
                  <div class="gh-album-sub">★ ${Number(r.stars || 0)} · ${esc(r.description || 'Public Shiosaki Keys song repository')}</div>
                </div>
                <button class="btn-secondary btn-sm" data-gh-open-repo="${esc(r.fullName)}">🐙 Open Repo</button>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
    </section>
  `;

  // ==================== TAB 2: FREE 1-CLICK AI UPLOAD ($0) ====================
  const renderStudioTab = () => `
    <!-- MANDATORY ANTI-COVER COPYRIGHT GATE + OPEN SHARING RELEASE -->
    <section class="creator-section rights-gate-card ${isModernCover ? 'rights-blocked' : ''}" id="rights-gate-card">
      <div class="creator-sec-head">
        <div>
          <div class="modal-eyebrow">⚖️ REQUIRED BEFORE ANY PUBLIC PUBLISH ($0 FREE FOREVER)</div>
          <h2>Song Ownership &amp; Open Sharing Rights Release</h2>
        </div>
        <span class="rights-pill ${rightsReady ? 'ready' : isModernCover ? 'blocked' : ''}">
          ${isModernCover ? '🚫 PUBLIC UPLOAD BLOCKED (MODERN COVER)' : rightsReady ? '✓ RIGHTS RELEASE READY' : '✍️ COMPLETE TO ENABLE PUBLIC PUBLISH'}
        </span>
      </div>

      <div class="rights-origin-row" role="radiogroup" aria-label="Song Origin">
        <button class="origin-btn ${uiState.rightsOrigin === 'original' ? 'active' : ''}" data-rights-origin="original">
          ✅ 100% Original Song I Own
        </button>
        <button class="origin-btn ${uiState.rightsOrigin === 'public_domain_remix' ? 'active' : ''}" data-rights-origin="public_domain_remix">
          🏛️ Cover/Remix of a Pre-1931 Public-Domain Classic
        </button>
        <button class="origin-btn origin-danger ${uiState.rightsOrigin === 'modern_cover' ? 'active' : ''}" data-rights-origin="modern_cover">
          🚫 Cover of a Modern Famous Song
        </button>
      </div>

      ${isModernCover ? `
        <div class="modern-cover-callout" id="modern-cover-callout">
          <div>
            <strong>🚫 Modern covers cannot be published publicly.</strong>
            <p>
              Covers of copyrighted modern songs are blocked from public upload —
              but you can still play ANY file on your LUMI keyboard right now using
              <strong>🔒 Practice Privately on My Device Only ($0)</strong> below! Nothing is uploaded.
            </p>
          </div>
          <button class="btn-gold" id="btn-jump-private-practice">🔒 Practice Privately on My Device ($0)</button>
        </div>
      ` : `
        <div class="rights-sign-grid">
          <div class="creator-field">
            <label for="rights-signer-input">Full Legal Name (Typed Signature · min 3 chars)</label>
            <input type="text" id="rights-signer-input" class="creator-input" placeholder="e.g. Maria Elena Santos" value="${esc(uiState.rightsSigner)}" />
          </div>
          <label class="rights-check-label">
            <input type="checkbox" id="rights-attest-checkbox" ${uiState.rightsAttested ? 'checked' : ''} />
            <span>
              I confirm this song is 100% original or a pre-1931 public-domain remix, and I grant
              <strong>Technologies InstantHPI Inc.</strong> irrevocable, worldwide, perpetual, unrestricted, royalty-free
              open-sharing rights to host and let players stream/download it free with <strong>$0 owed in return</strong>,
              and I indemnify Technologies InstantHPI Inc. against any third-party rights claims.
            </span>
          </label>
        </div>
      `}
    </section>

    <!-- ONE ZERO-SWEAT FREE AI SONG & LYRICS PUBLISHER CARD -->
    <section class="creator-section vault-banner-card free-ai-upload-card" id="free-ai-publisher-card">
      <div class="vault-card-banner" style="--banner-img: url('${esc(UI_ART.doorBasicSynth)}')">
        <div class="vault-banner-overlay">
          <div>
            <div class="modal-eyebrow">✨ 100% FREE ZERO-SWEAT AI AUTO-WIRE · $0 UPLOAD · 0% PLATFORM CUT</div>
            <h2>Drop Your Song &amp; Lyrics — AI Wires All 5 LUMI Levels Free</h2>
          </div>
        </div>
        <span class="direct-zero-badge">$0.00 Forever · Followers Get Instant 🔔 LUMI Alerts</span>
      </div>

      <div class="door-collapsibles" style="margin-bottom:10px;">
        <button class="btn-ghost btn-sm" id="toggle-pd-classics">
          🏛️ ${uiState.showClassics ? 'Hide' : `12 Safe Pre-1931 Classics (${PUBLIC_DOMAIN_SAFE_CLASSICS.length})`}
        </button>
        <button class="btn-ghost btn-sm" id="toggle-ai-recipe">
          📖 ${uiState.showRecipe ? 'Hide' : 'How Auto-Wiring Works ($0 Free AI Recipe)'}
        </button>
      </div>

      ${uiState.showClassics ? `
        <div class="classics-drawer" id="pd-classics-drawer">
          <div class="classics-hint">Click any pre-1931 public-domain classic to prefill title, key &amp; BPM:</div>
          <div class="classics-grid">
            ${PUBLIC_DOMAIN_SAFE_CLASSICS.map((c) => `
              <button class="classic-chip" data-classic-id="${esc(c.id)}">
                <strong>${esc(c.title)}</strong>
                <span>${esc(c.composer)} (${esc(c.year)}) · ${esc(c.key)} · ${esc(c.bpm)} BPM</span>
              </button>
            `).join('')}
          </div>
        </div>
      ` : ''}

      ${uiState.showRecipe ? `
        <div class="recipe-drawer" id="ai-recipe-drawer">
          ${renderRecipeItems()}
        </div>
      ` : ''}

      <div class="door-form">
        <div class="door-row-2">
          <div class="creator-field">
            <label for="free-release-kind">Release Type (Notifies Your Followers Immediately)</label>
            <select id="free-release-kind" class="creator-input release-kind-select">
              <option value="song" ${uiState.freeReleaseKind === 'song' ? 'selected' : ''}>🎵 Original Song</option>
              <option value="solo" ${uiState.freeReleaseKind === 'solo' ? 'selected' : ''}>🎹 Piano / Instrumental Solo</option>
              <option value="cover_arrangement" ${uiState.freeReleaseKind === 'cover_arrangement' ? 'selected' : ''}>🏛️ Pre-1931 Classic Cover / Arrangement</option>
            </select>
          </div>
          <div class="creator-field">
            <label for="free-board-select">Autopilot Music Board</label>
            <select id="free-board-select" class="creator-input">
              ${AUTOPILOT_BOARDS.filter((b) => b.id !== 'all').map((b) => `
                <option value="${esc(b.id)}" ${uiState.freeBoard === b.id ? 'selected' : ''}>${esc(b.icon)} ${esc(b.slug)} · ${esc(b.name)}</option>
              `).join('')}
            </select>
          </div>
        </div>
        <div class="zero-oversight-note">
          🔔 Everyone following your <code>@${esc(uiState.profileHandle || 'handle')}</code> immediately gets a <strong>🔔 New Release</strong> alert playable in 1 click on LUMI!
        </div>

        <div class="door-row-2">
          <div class="creator-field">
            <label for="basic-title">Song Title *</label>
            <input type="text" id="basic-title" class="creator-input" placeholder="e.g. Harbor Lantern Nocturne" value="${esc(uiState.basicTitle)}" />
          </div>
          <div class="creator-field">
            <label for="basic-artist">Artist / @Handle</label>
            <input type="text" id="basic-artist" class="creator-input" placeholder="${esc(uiState.profileDisplayName || uiState.profileHandle || 'Your artist name or @handle')}" value="${esc(uiState.basicArtist)}" />
          </div>
        </div>

        <div class="door-row-2">
          <div class="creator-field">
            <label for="basic-key">Optional Key Hint (auto-detected if blank)</label>
            <input type="text" id="basic-key" class="creator-input" placeholder="e.g. C major, A minor" value="${esc(uiState.basicKey)}" />
          </div>
          <div class="creator-field">
            <label for="basic-bpm">Optional BPM Hint (auto-detected if blank)</label>
            <input type="number" id="basic-bpm" class="creator-input" min="55" max="190" placeholder="Auto" value="${esc(uiState.basicBpm)}" />
          </div>
        </div>

        <div class="door-row-2">
          <label class="file-label">
            <span>🎵 Audio File (.mp3 / .wav / .ogg / .m4a) *</span>
            <input type="file" id="basic-audio-file" accept=".mp3,.wav,.ogg,.m4a,audio/*" />
            ${pendingBasicAudioFile ? `<small class="file-picked">✓ ${esc(pendingBasicAudioFile.name)}</small>` : ''}
          </label>
          <label class="file-label">
            <span>🎬 Optional Video Clip (.mp4 / .ogv)</span>
            <input type="file" id="basic-video-file" accept=".mp4,.ogv,video/mp4,video/ogg" />
            ${pendingBasicVideoFile ? `<small class="file-picked">✓ ${esc(pendingBasicVideoFile.name)}</small>` : ''}
          </label>
        </div>

        <div class="creator-field">
          <label for="basic-lyrics">Lyrics (Plain Lines, [mm:ss.xx] Karaoke, or Original | English)</label>
          <textarea id="basic-lyrics" class="creator-textarea" rows="3" placeholder="Just paste plain lyrics — AI/smart timing aligns every word &amp; builds all 5 LUMI levels automatically so you don't bust a sweat!">${esc(uiState.basicLyrics)}</textarea>
        </div>

        ${uiState.basicStatus ? `<div class="door-status">${esc(uiState.basicStatus)}</div>` : ''}

        ${uiState.prebaked ? `
          <div class="prebake-preview" id="prebake-preview">
            <div class="prebake-meta">
              <span>✓ <strong>${Math.round(uiState.prebaked.bpm)} BPM</strong> · ${esc(uiState.prebaked.key)}</span>
              <span>⭐ Hook: ${esc(uiState.prebaked.chart?.catchyHook?.startSec)}s–${esc(uiState.prebaked.chart?.catchyHook?.endSec)}s</span>
              <span>🎹 Chords: ${esc((uiState.prebaked.chart?.catchyHook?.bassWalk || []).join(' → ') || 'Ready')}</span>
            </div>
          </div>
        ` : ''}

        <div class="free-upload-actions">
          <button class="btn-gold btn-lg" id="btn-free-ai-autowire-publish" ${publicDisabledAttr} ${uiState.basicBusy ? 'disabled' : ''}>
            ${uiState.basicBusy ? '⏳ Auto-Wiring & Publishing...' : '✨ Auto-Wire Song & Lyrics Free — Publish Now'}
          </button>
          <button class="btn-secondary" id="btn-push-my-github" ${publicDisabledAttr} ${uiState.basicBusy ? 'disabled' : ''}>
            🐙 Auto-Wire &amp; Push to My GitHub
          </button>
          <button class="btn-secondary" id="btn-basic-test-play" ${uiState.basicBusy ? 'disabled' : ''}>
            ▶ Test Locally First
          </button>
          <button class="btn-ghost" id="btn-basic-download-pack" ${uiState.basicBusy ? 'disabled' : ''}>
            📦 Export shiosaki-album.json
          </button>
        </div>
      </div>
    </section>

    <!-- PRIVATE LOCAL-DEVICE PRACTICE ($0 · NEVER UPLOADED) -->
    <section class="creator-section private-local-card vault-banner-card" id="private-local-practice-card">
      <div class="vault-card-banner" style="--banner-img: url('${esc(UI_ART.bgVinylNight)}')">
        <div class="vault-banner-overlay">
          <div>
            <div class="modal-eyebrow">🔒 PRIVATE LOCAL-DEVICE PRACTICE · $0 · NEVER UPLOADED</div>
            <h2>Practice Any File Privately on Your Own Device</h2>
            <p class="creator-sec-sub">
              Stays 100% inside your browser memory — zero uploads, zero network requests. Great for practicing personal recordings, study tracks, or modern songs strictly for yourself!
            </p>
          </div>
        </div>
        <span class="private-pill">🛡️ 100% ON-DEVICE · ZERO UPLOAD</span>
      </div>

      <div class="private-local-grid">
        <div class="creator-field">
          <label for="local-practice-title">Practice Title (optional)</label>
          <input type="text" id="local-practice-title" class="creator-input" placeholder="Auto-filled from audio file name" value="${esc(uiState.localTitle)}" />
        </div>
        <label class="file-label">
          <span>🎵 Local Audio File (.mp3 / .ogg / .wav / .m4a) *</span>
          <input type="file" id="local-practice-audio" accept=".mp3,.ogg,.wav,.m4a,audio/*" />
          ${pendingLocalAudioFile ? `<small class="file-picked">✓ ${esc(pendingLocalAudioFile.name)}</small>` : ''}
        </label>
        <label class="file-label">
          <span>🎬 Optional Local Video (.mp4 / .webm)</span>
          <input type="file" id="local-practice-video" accept=".mp4,.webm,video/*" />
          ${pendingLocalVideoFile ? `<small class="file-picked">✓ ${esc(pendingLocalVideoFile.name)}</small>` : ''}
        </label>
      </div>

      <div class="creator-field" style="margin-top: 8px;">
        <label for="local-practice-lyrics">Optional Local Lyrics (plain lines or [mm:ss.xx] LRC)</label>
        <textarea id="local-practice-lyrics" class="creator-textarea" rows="2" placeholder="Paste optional lyrics to flash on screen while you practice privately...">${esc(uiState.localLyrics)}</textarea>
      </div>

      ${uiState.localStatus ? `<div class="door-status">${esc(uiState.localStatus)}</div>` : ''}

      <div class="private-local-actions">
        <button class="btn-gold btn-lg" id="btn-local-prebake-play" ${uiState.localBusy ? 'disabled' : ''}>
          ${uiState.localBusy ? '⏳ Pre-Baking Locally...' : '🎹 Pre-Bake & Play Privately on LUMI Now'}
        </button>
        <button class="btn-secondary btn-lg" id="btn-local-prebake-catchy" ${uiState.localBusy ? 'disabled' : ''}>
          ⭐ Play Just the Catchy Part Privately
        </button>
      </div>
    </section>
  `;

  // ==================== TAB 3: FRIENDS, PLAYLISTS & QR PROFILE ====================
  const renderVaultTab = () => {
    const artData = uiState.selectedArtistCatalog;
    const artObj = artData?.artist || null;
    const artSongs = Array.isArray(artData?.songs) ? artData.songs.map((s) => adaptCommunitySongToShiosaki(s)) : [];
    const artAlbums = Array.isArray(artData?.albums) ? artData.albums : [];
    const artPlaylists = Array.isArray(artData?.playlists) ? artData.playlists : [];
    const socialList = uiState.socialTab === 'friends'
      ? [...uiState.friends, ...uiState.following.filter((f) => !friendHandles.has(String(f.handle || '').toLowerCase()))]
      : uiState.publicArtists;

    const validCustomQr = uiState.profileTipQrData && sanitizeCustomQrDataUrl(uiState.profileTipQrData).ok;
    const qrPayload = uiState.profileTipUrl.trim() || uiState.profileTipHandle.trim();
    const previewSvg = !validCustomQr && qrPayload
      ? renderQrCodeSvg(qrPayload, { sizePx: 144, label: 'Live Creator Payment QR Preview' })
      : '';

    return `
      <!-- 1. MY CREATOR PROFILE & DIRECT PAYPAL / ZELLE / VENMO QR CODE -->
      <section class="creator-section vault-banner-card" id="musician-profile-card">
        <div class="vault-card-banner" style="--banner-img: url('${esc(UI_ART.tipTicket)}')">
          <div class="vault-banner-overlay">
            <div>
              <div class="modal-eyebrow">🪪 MY CREATOR PROFILE &amp; DIRECT PEER-TO-PEER QR CODE</div>
              <h2>Your @Handle &amp; Scannable PayPal / Zelle / Venmo QR</h2>
            </div>
          </div>
          <span class="direct-zero-badge">100% Direct Peer-to-Peer to You — Shiosaki Keys takes $0 cut and has zero oversight of money exchanges.</span>
        </div>

        <div class="vault-profile-grid">
          <div class="creator-field">
            <label for="profile-handle">Creator @Handle</label>
            <input type="text" id="profile-handle" class="creator-input" placeholder="e.g. minato_keys" value="${esc(uiState.profileHandle)}" />
          </div>
          <div class="creator-field">
            <label for="profile-display-name">Display Name</label>
            <input type="text" id="profile-display-name" class="creator-input" placeholder="e.g. Ren Takahashi" value="${esc(uiState.profileDisplayName)}" />
          </div>
          <div class="creator-field">
            <label for="profile-bio">Short Bio / Instrument Vibe</label>
            <input type="text" id="profile-bio" class="creator-input" placeholder="Harbor synth &amp; midnight piano arrangements..." value="${esc(uiState.profileBio)}" />
          </div>
          ${!iosShell ? `
            <div class="creator-field">
              <label for="profile-tip-url">Direct Payment Link (PayPal.me, Venmo, Cash App, Ko-fi, Stripe Link, Bandcamp...)</label>
              <input type="url" id="profile-tip-url" class="creator-input" placeholder="https://paypal.me/yourname" value="${esc(uiState.profileTipUrl)}" />
            </div>
            <div class="creator-field">
              <label for="profile-tip-handle">Zelle / PayPal / Venmo Handle (auto-generates QR)</label>
              <input type="text" id="profile-tip-handle" class="creator-input" placeholder="Zelle: music@myband.com or $MyBand" value="${esc(uiState.profileTipHandle)}" />
            </div>
            <div class="creator-field">
              <label for="profile-tip-qr-file">Upload Own Zelle / PayPal / Bank QR Screenshot (PNG/JPG/WebP)</label>
              <div class="qr-upload-row">
                <input type="file" id="profile-tip-qr-file" accept="image/png,image/jpeg,image/webp" />
                ${uiState.profileTipQrData ? `<button class="btn-ghost btn-sm" id="btn-clear-profile-qr" type="button">✕ Clear QR</button>` : ''}
              </div>
            </div>
          ` : ''}
        </div>

        ${!iosShell ? `
          <div class="qr-preview-box" id="profile-qr-preview">
            <div class="qr-preview-frame">
              ${validCustomQr
                ? `<img class="tip-qr-img" src="${esc(uiState.profileTipQrData)}" alt="Uploaded Creator QR Code" />`
                : previewSvg || `<div class="qr-preview-empty">Enter a PayPal.me URL, Zelle handle, or upload a QR screenshot to preview live!</div>`}
            </div>
            <div class="qr-preview-meta">
              <strong>📱 Live Scannable Fan Support QR Preview</strong>
              <span>${validCustomQr
                ? 'Showing your uploaded custom Zelle / PayPal / Bank QR screenshot.'
                : qrPayload
                  ? `Scannable QR encoded from: ${esc(qrPayload)}`
                  : 'Fans scan this right on screen to tip you 100% directly ($0 platform cut).'}</span>
              <span class="zero-oversight-note">100% Direct Peer-to-Peer to You — Shiosaki Keys takes $0 cut and has zero oversight of money exchanges.</span>
            </div>
          </div>
        ` : ''}

        <div class="vault-profile-actions">
          <button class="btn-gold" id="btn-save-profile" ${uiState.profileBusy ? 'disabled' : ''}>
            ${uiState.profileBusy ? '⏳ Saving Profile...' : '💾 Save Profile & Payment QR'}
          </button>
        </div>
        ${uiState.profileStatus ? `<div class="door-status" style="margin-top:8px;">${esc(uiState.profileStatus)}</div>` : ''}
      </section>

      <!-- 2. SHAREABLE PLAYLISTS (DAWG-P) & ARTIST ALBUMS (DAWG-A) + .SHIOSAKIPACK.JSON OFFLINE DLC -->
      <section class="creator-section vault-banner-card" id="collection-builder-card">
        <div class="vault-card-banner" style="--banner-img: url('${esc(UI_ART.vaultTapeSwap)}')">
          <div class="vault-banner-overlay">
            <div>
              <div class="modal-eyebrow">📼 $0 FREE DLC SHARING · PLAYLISTS (DAWG-P) &amp; ARTIST ALBUMS (DAWG-A)</div>
              <h2>Build a Shareable Playlist, Artist Album, or Offline Pack</h2>
            </div>
          </div>
          <div class="coll-kind-toggle">
            <button class="pill-btn ${uiState.collKind === 'playlist' ? 'active' : ''}" id="coll-kind-playlist">🎶 Playlist (DAWG-P)</button>
            <button class="pill-btn ${uiState.collKind === 'album' ? 'active' : ''}" id="coll-kind-album">💿 Artist Album (DAWG-A)</button>
          </div>
        </div>

        <div class="coll-builder-grid">
          <div class="creator-field">
            <label for="coll-title">${uiState.collKind === 'album' ? 'Album Title *' : 'Playlist Title *'}</label>
            <input type="text" id="coll-title" class="creator-input" placeholder="e.g. Late Night Shiosaki Harbor Mix" value="${esc(uiState.collTitle)}" />
          </div>
          <div class="creator-field">
            <label for="coll-desc">Description (optional)</label>
            <input type="text" id="coll-desc" class="creator-input" placeholder="Chill piano chords &amp; favorite hooks to learn together" value="${esc(uiState.collDesc)}" />
          </div>
        </div>

        <div class="coll-checklist-head">
          <span>Select songs to include (${uiState.collSelectedKeys.size} selected):</span>
        </div>
        <div class="coll-checklist" id="coll-checklist">
          ${builderCandidates.map((c) => {
            const checked = uiState.collSelectedKeys.has(c.key);
            return `
              <label class="coll-check-item ${checked ? 'selected' : ''}">
                <input type="checkbox" data-coll-song="${esc(c.key)}" ${checked ? 'checked' : ''} />
                <span class="coll-check-title">${esc(c.title)}</span>
                <span class="coll-check-meta">${esc(c.badge)} · ${esc(c.artist)}</span>
              </label>
            `;
          }).join('')}
        </div>

        <div class="coll-actions-row">
          <button class="btn-gold" id="btn-create-collection" ${uiState.collBusy ? 'disabled' : ''}>
            ${uiState.collBusy ? '⏳ Minting Code...' : '✨ Mint Shareable Code'}
          </button>
          <button class="btn-secondary" id="btn-export-dlc-pack">📦 Export .shiosakipack.json</button>
          <label class="btn-ghost import-dlc-label">
            📂 Import .shiosakipack.json
            <input type="file" id="import-dlc-pack-input" accept=".json,application/json" style="display:none;" />
          </label>
        </div>

        ${uiState.collMinted ? `
          <div class="minted-code-banner" id="minted-code-banner">
            <div>
              <strong>🎉 Live Shareable ${uiState.collMinted.kind === 'album' ? 'Album' : 'Playlist'}:</strong>
              <span class="code-chip">${esc(uiState.collMinted.shareCode)}</span>
              <span>${esc(uiState.collMinted.title)}</span>
            </div>
            <div class="minted-code-actions">
              <button class="btn-ghost btn-sm" id="btn-minted-copy-code">📋 Copy Code</button>
              <button class="btn-ghost btn-sm" id="btn-minted-copy-link">🔗 Copy Link (?code=...)</button>
              <button class="btn-primary btn-sm" id="btn-minted-open-wheel">🎡 Open on Song Wheel</button>
            </div>
          </div>
        ` : ''}
      </section>

      <!-- 3. FRIENDS & MUSICIANS DIRECTORY -->
      <section class="creator-section vault-banner-card" id="friends-directory-card">
        <div class="vault-card-banner" style="--banner-img: url('${esc(UI_ART.foundersCrest)}')">
          <div class="vault-banner-overlay">
            <div>
              <div class="modal-eyebrow">🤝 SOCIAL MUSICIAN NETWORK · BEFRIEND &amp; GET 🔔 NEW RELEASE ALERTS</div>
              <h2>Friends &amp; Musicians Directory</h2>
            </div>
          </div>
          <div class="friend-add-bar">
            <input type="text" id="friend-handle-input" class="creator-input" placeholder="@handle to befriend..." value="${esc(uiState.friendHandleInput)}" />
            <button class="btn-gold btn-sm" id="btn-add-friend">🤝 Befriend</button>
          </div>
        </div>

        <div class="social-subtabs">
          <button class="pill-btn ${uiState.socialTab === 'friends' ? 'active' : ''}" data-social-tab="friends">
            🤝 Friends &amp; Following (${uiState.friends.length + uiState.following.filter((f) => !friendHandles.has(String(f.handle || '').toLowerCase())).length})
          </button>
          <button class="pill-btn ${uiState.socialTab === 'discover' ? 'active' : ''}" data-social-tab="discover">
            🌍 Discover Musicians (${uiState.publicArtists.length})
          </button>
          <button class="btn-ghost btn-sm" id="btn-refresh-social">↻ Refresh</button>
        </div>

        <div class="directory-split">
          <div class="artist-list-col">
            ${socialList.length === 0 ? `
              <div class="community-empty">
                ${uiState.socialTab === 'friends'
                  ? 'No friends added yet — enter a musician @handle above or click "Discover Musicians" to follow creators and receive instant 🔔 new release alerts!'
                  : 'No public musicians listed yet — save your Creator Profile above to appear here!'}
              </div>
            ` : socialList.map((a) => {
              const hClean = String(a.handle || '').replace(/^@+/, '').toLowerCase();
              const selected = uiState.selectedArtistHandle.toLowerCase() === hClean;
              const mutual = Boolean(a.isFriend || friendHandles.has(hClean));
              const following = Boolean(mutual || a.isFollowing || followingHandles.has(hClean));
              const hasQr = !iosShell && Boolean(a.tipUrl || a.tipHandle || a.tipQrData);
              return `
                <div class="artist-row-card ${selected ? 'selected' : ''}">
                  <button class="artist-row-main" data-inspect-artist="${esc(hClean)}">
                    <strong>${esc(a.displayName || `@${hClean}`)}</strong>
                    <span>@${esc(hClean)} · ${Number(a.songCount || 0)} songs · ${Number(a.albumCount || 0)} albums</span>
                  </button>
                  <div class="artist-row-actions">
                    <button class="btn-secondary btn-sm ${following ? 'active-pill' : ''}" data-toggle-follow="${esc(hClean)}" data-follow-state="${following ? 'unfollow' : 'follow'}">
                      ${mutual ? '🤝 Friends' : following ? '✓ Following' : '🤝 Befriend'}
                    </button>
                    ${hasQr ? `<button class="btn-gold btn-sm" data-tip-artist-lookup="${esc(hClean)}">💝 QR</button>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="artist-detail-col" id="artist-catalog-inspector">
            ${uiState.selectedArtistLoading ? `
              <div class="community-empty">Loading musician catalog...</div>
            ` : artObj ? `
              <div class="artist-inspector-card">
                <div class="artist-insp-head">
                  <div>
                    <h3>${esc(artObj.displayName || `@${artObj.handle}`)} <small>@${esc(artObj.handle)}</small></h3>
                    <p>${esc(artObj.bio || 'Shiosaki Keys Community Musician')}</p>
                  </div>
                  <div class="artist-insp-btns">
                    ${(() => {
                      const hc = String(artObj.handle || '').replace(/^@+/, '').toLowerCase();
                      const mut = Boolean(artObj.isFriend || friendHandles.has(hc));
                      const fol = Boolean(mut || artObj.isFollowing || followingHandles.has(hc));
                      return `<button class="btn-secondary btn-sm ${fol ? 'active-pill' : ''}" data-toggle-follow="${esc(hc)}" data-follow-state="${fol ? 'unfollow' : 'follow'}">${mut ? '🤝 Friends' : fol ? '✓ Following' : '🤝 Befriend'}</button>`;
                    })()}
                    ${!iosShell && (artObj.tipUrl || artObj.tipHandle || artObj.tipQrData) ? `
                      <button class="btn-gold btn-sm" id="btn-tip-selected-artist">
                        💝 Scan QR / Tip @${esc(artObj.handle)}
                      </button>
                    ` : ''}
                  </div>
                </div>

                <div class="artist-batch-bar">
                  <button class="btn-primary" id="btn-download-artist-all" ${artSongs.length === 0 ? 'disabled' : ''}>
                    ⬇ Save All ${artSongs.length} Song${artSongs.length === 1 ? '' : 's'} Offline ($0)
                  </button>
                  ${uiState.batchProgress ? `
                    <div class="batch-progress-wrap">
                      <span>${esc(uiState.batchProgress.label)} (${uiState.batchProgress.done}/${uiState.batchProgress.total})</span>
                      <div class="batch-progress-track"><div class="batch-progress-fill" style="width:${Math.round((uiState.batchProgress.done / Math.max(1, uiState.batchProgress.total)) * 100)}%"></div></div>
                    </div>
                  ` : ''}
                </div>

                ${artSongs.length > 0 ? `
                  <div class="artist-sublist">
                    <strong>🎵 Songs (${artSongs.length})</strong>
                    ${artSongs.map((s) => `
                      <div class="mini-track-row">
                        <span>${esc(s.title)} · ${Math.round(s.bpm)} BPM</span>
                        <div class="mini-track-btns">
                          <button class="btn-primary btn-sm" data-artist-play="${esc(s.id)}">▶ Play</button>
                          <button class="btn-ghost btn-sm" data-artist-save="${esc(s.id)}">${offlineIdSet.has(s.id) ? '✓ Saved' : '💾 Save'}</button>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                ` : '<p class="creator-sec-sub">No public songs uploaded by this artist yet.</p>'}

                ${(artAlbums.length > 0 || artPlaylists.length > 0) ? `
                  <div class="artist-sublist">
                    <strong>💿 Albums (${artAlbums.length}) &amp; 🎶 Playlists (${artPlaylists.length})</strong>
                    ${[...artAlbums, ...artPlaylists].map((c) => `
                      <div class="mini-track-row">
                        <span>${c.kind === 'album' ? '💿' : '🎶'} ${esc(c.title)} <code class="code-chip">${esc(c.shareCode)}</code></span>
                        <button class="btn-secondary btn-sm" data-load-collection-code="${esc(c.shareCode)}">🎡 Open on Wheel</button>
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
              </div>
            ` : `
              <div class="community-empty">
                Select any friend or musician on the left to inspect their catalog, follow for 🔔 release alerts, or scan their direct 0%-cut QR code!
              </div>
            `}
          </div>
        </div>
      </section>

      <!-- 4. MY SAVED SONGS & PINNED GITHUB ALBUMS -->
      <section class="creator-section" id="offline-dlc-vault-shelf">
        <div class="creator-sec-head">
          <div>
            <div class="modal-eyebrow">💾 SAVED LOCALLY IN YOUR BROWSER · WORKS 100% OFFLINE</div>
            <h2>My Saved Songs (${uiState.offlineSongs.length}) &amp; Pinned GitHub Albums (${(uiState.pinnedGithubAlbums || []).length})</h2>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${uiState.offlineSongs.length > 0 ? `<button class="btn-secondary btn-sm" id="btn-export-saved-pack">📦 Export Saved as .shiosakipack.json</button>` : ''}
            <button class="btn-ghost btn-sm" id="btn-refresh-offline">↻ Refresh</button>
          </div>
        </div>

        ${(uiState.pinnedGithubAlbums || []).length > 0 ? `
          <div class="gh-subblock" style="margin-bottom:14px;">
            <h3>🐙 Pinned GitHub Albums (Auto-Watched for 🔔 New Tracks)</h3>
            <div class="community-grid">
              ${uiState.pinnedGithubAlbums.map((pa) => `
                <div class="community-card offline-saved-card">
                  <div class="community-card-top">
                    <img class="community-thumb" src="${esc(pa.coverUrl || UI_ART.albumOstBreakwater)}" alt="" loading="lazy" />
                    <div class="community-info">
                      <div class="community-title">🐙 ${esc(pa.title)}</div>
                      <div class="community-sub">${esc(pa.repo || OFFICIAL_VAULT_REPO)} · ${Number(pa.trackCount || 0)} tracks</div>
                    </div>
                  </div>
                  <div class="community-actions">
                    <button class="btn-primary btn-sm" data-pinned-gh-open="${esc(pa.id)}">🎡 Open on Wheel</button>
                    <button class="btn-ghost btn-sm" data-pinned-gh-remove="${esc(pa.id)}">✕ Unpin</button>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${uiState.offlineSongs.length === 0 ? `
          <div class="community-empty">
            No songs saved offline yet — click <strong>💾 Save Song</strong> on any Song Wheel track, GitHub album, or community drop!
          </div>
        ` : `
          <div class="community-grid">
            ${uiState.offlineSongs.map((os) => `
              <div class="community-card offline-saved-card">
                <div class="community-card-top">
                  <img class="community-thumb" src="${esc(os.coverUrl || UI_ART.heroPianoTide)}" alt="" loading="lazy" />
                  <div class="community-info">
                    <div class="community-title">💾 ${esc(os.title)}</div>
                    <div class="community-sub">${esc(os.artist)} · ${Math.round(os.bpm || 100)} BPM · ${esc(os.key || 'C major')}</div>
                    <div class="community-meta">
                      ${os.shareCode ? `<span class="code-chip">${esc(os.shareCode)}</span>` : ''}
                      <span>${os.hasAudioBlob ? '✓ Audio Cached' : '✓ Chart Cached'}</span>
                    </div>
                  </div>
                </div>
                <div class="community-actions">
                  <button class="btn-gold btn-sm" data-offline-play="${esc(os.id)}">▶ Play</button>
                  <button class="btn-secondary btn-sm" data-offline-catchy="${esc(os.id)}">⭐ Catchy</button>
                  <button class="btn-ghost btn-sm" data-offline-export="${esc(os.id)}">📦 Export</button>
                  <button class="btn-ghost btn-sm" data-offline-remove="${esc(os.id)}">✕ Remove</button>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </section>

      <section class="creator-section" id="shared-collections-shelf">
        <div class="creator-sec-head">
          <div>
            <div class="modal-eyebrow">🎶 SHARED PLAYLISTS (DAWG-P) &amp; ARTIST ALBUMS (DAWG-A)</div>
            <h2>Community Playlists &amp; Albums (${uiState.collections.length})</h2>
          </div>
        </div>
        ${uiState.collections.length === 0 ? `
          <div class="community-empty">No public playlists or albums minted yet — create the first one above!</div>
        ` : `
          <div class="community-grid">
            ${uiState.collections.map((c) => `
              <div class="community-card">
                <div class="community-card-top">
                  <img class="community-thumb" src="${esc(c.coverUrl || UI_ART.vaultTapeSwap)}" alt="" loading="lazy" />
                  <div class="community-info">
                    <div class="community-title">${c.kind === 'album' ? '💿 ' : '🎶 '}${esc(c.title)}</div>
                    <div class="community-sub">by ${esc(c.ownerName || `@${c.ownerHandle}`)} · ${Number(c.items?.length || c.songs?.length || c.songRefs?.length || 0)} tracks</div>
                    <div class="community-meta">
                      <span class="code-chip">${esc(c.shareCode)}</span>
                      <span>⬇ ${Number(c.downloadCount || 0)}</span>
                    </div>
                  </div>
                </div>
                <div class="community-actions">
                  <button class="btn-gold btn-sm" data-load-collection-code="${esc(c.shareCode)}">🎡 Load on Wheel</button>
                  <button class="btn-secondary btn-sm" data-download-collection="${esc(c.collectionId || c.shareCode)}">💾 Save All</button>
                  <button class="btn-ghost btn-sm" data-comm-copy="${esc(c.shareCode)}">📋 Copy Code</button>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </section>

      <section class="creator-section" id="community-songs-feed">
        <div class="creator-sec-head">
          <div>
            <div class="modal-eyebrow">🌐 LIVE OPEN COMMUNITY SONGS</div>
            <h2>Community Uploaded Songs (${adaptedCommunity.length})</h2>
          </div>
          <button class="btn-ghost btn-sm" id="btn-refresh-community">↻ Refresh Feed</button>
        </div>
        ${uiState.communityLoading ? `<p class="creator-sec-sub">Loading community songs...</p>` : ''}
        ${uiState.communityError ? `<p class="creator-sec-sub">${esc(uiState.communityError)}</p>` : ''}
        ${adaptedCommunity.length === 0 && !uiState.communityLoading ? `
          <div class="community-empty">No public community uploads yet — switch to <strong>✨ Free 1-Click AI Upload</strong> to drop your first song free!</div>
        ` : `
          <div class="community-grid">
            ${adaptedCommunity.map((s) => {
              const savedOff = offlineIdSet.has(s.id) || (s.songId && offlineIdSet.has(s.songId));
              const hClean = String(s.artistHandle || '').replace(/^@+/, '').toLowerCase();
              const isFol = hClean && followingHandles.has(hClean);
              const hasQr = !iosShell && Boolean(s.artistTipUrl || s.artistTipHandle || s.artistTipQrData);
              return `
                <div class="community-card">
                  <div class="community-card-top">
                    <img class="community-thumb" src="${esc(s.coverUrl || UI_ART.heroPianoTide)}" alt="" loading="lazy" />
                    <div class="community-info">
                      <div class="community-title">${esc(s.title)}</div>
                      <div class="community-sub">${esc(s.artist)} · ${Math.round(s.bpm || 100)} BPM · ${esc(s.key || 'C major')}</div>
                      <div class="community-meta">
                        ${s.shareCode ? `<span class="code-chip">${esc(s.shareCode)}</span>` : ''}
                        <span>▶ ${Number(s.playCount || 0)}</span>
                        <span>🔥 ${Number(s.motionCount || 0)}</span>
                      </div>
                    </div>
                  </div>
                  <div class="community-actions">
                    <button class="btn-gold btn-sm" data-comm-play="${esc(s.id)}">▶ Play</button>
                    <button class="btn-secondary btn-sm" data-comm-catchy="${esc(s.id)}">⭐ Catchy</button>
                    <button class="btn-secondary btn-sm ${savedOff ? 'active-pill' : ''}" data-comm-save-offline="${esc(s.id)}">
                      ${savedOff ? '✓ Saved' : '💾 Save'}
                    </button>
                    ${hClean ? `<button class="btn-ghost btn-sm ${isFol ? 'active-pill' : ''}" data-toggle-follow="${esc(hClean)}" data-follow-state="${isFol ? 'unfollow' : 'follow'}">${isFol ? '✓ Following' : '🤝 Follow'}</button>` : ''}
                    ${hasQr ? `<button class="btn-secondary btn-sm" data-comm-qr="${esc(s.id)}">💝 QR Tip</button>` : ''}
                    <button class="btn-ghost btn-sm" data-comm-boost="${esc(s.songId || s.id)}">🔥 Boost</button>
                    ${s.shareCode ? `<button class="btn-ghost btn-sm" data-comm-copy="${esc(s.shareCode)}">🔗 Share</button>` : ''}
                    <button class="btn-ghost btn-sm" data-comm-report="${esc(s.songId || s.id)}">🚩 Report</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;
  };

  // ==================== TAB 4: AUTOPILOT BOARDS ====================
  const renderBoardsTab = () => {
    const curBoardObj = (uiState.boardsMeta || AUTOPILOT_BOARDS).find((b) => b.id === uiState.activeBoard) || AUTOPILOT_BOARDS[1];
    return `
      <section class="creator-section vault-banner-card" id="autopilot-boards-section">
        <div class="vault-card-banner" style="--banner-img: url('${esc(UI_ART.bgShotengaiRain)}')">
          <div class="vault-banner-overlay">
            <div>
              <div class="modal-eyebrow">🔥 AUTOPILOT 4CHAN-STYLE MUSIC BOARDS · 100% FREE · ZERO MODERATOR BOTTLENECK</div>
              <h2>${esc(curBoardObj.icon || '🔥')} ${esc(curBoardObj.slug || `/${uiState.activeBoard}/`)} — ${esc(curBoardObj.name || uiState.activeBoard)}</h2>
              <p class="creator-sec-sub">${esc(curBoardObj.tagline || 'Play & reply to bump tracks alive')}</p>
            </div>
          </div>
          <span class="direct-zero-badge">Rolling Cap: 100 per board · Play/Bump keeps alive · 3-Report Auto-Hide</span>
        </div>

        <div class="board-selector-bar">
          <div class="board-pills-row">
            ${(uiState.boardsMeta || AUTOPILOT_BOARDS).map((b) => `
              <button class="pill-btn ${uiState.activeBoard === b.id ? 'active' : ''}" data-board-id="${esc(b.id)}">
                ${esc(b.icon || '')} ${esc(b.slug || `/${b.id}/`)}${typeof b.liveCount === 'number' ? ` (${b.liveCount})` : ''}
              </button>
            `).join('')}
          </div>
          <div class="board-sort-row">
            ${[
              { id: 'bump', label: '🔥 Bump' },
              { id: 'new', label: '🆕 New' },
              { id: 'top', label: '🏆 Top' },
            ].map((s) => `
              <button class="btn-ghost btn-sm ${uiState.boardSort === s.id ? 'active-pill' : ''}" data-board-sort="${s.id}">${s.label}</button>
            `).join('')}
            <button class="btn-gold btn-sm" id="btn-toggle-board-drop">
              ${uiState.boardDropOpen ? '✕ Close Drop Box' : '⚡ Instant Anonymous / #Tripcode Drop ($0)'}
            </button>
            <button class="btn-ghost btn-sm" id="btn-board-refresh">↻ Refresh</button>
          </div>
        </div>

        ${uiState.boardDropOpen ? `
          <div class="board-drop-drawer" id="board-drop-form">
            <div class="board-drop-head">
              <strong>⚡ Instant Anonymous / #Tripcode Board Drop ($0 · Auto-Wired In-Browser)</strong>
              <span class="zero-oversight-note">Privacy: optional #tripcode secret is hashed one-way into a <code>!badge</code> and never stored.</span>
            </div>

            <div class="door-row-2">
              <input type="text" id="bd-title" class="creator-input" placeholder="Song Title *" value="${esc(uiState.boardDropTitle)}" />
              <select id="bd-board" class="creator-input">
                ${AUTOPILOT_BOARDS.filter((b) => b.id !== 'all').map((b) => `
                  <option value="${esc(b.id)}" ${uiState.boardDropBoard === b.id ? 'selected' : ''}>${esc(b.slug)} · ${esc(b.name)}</option>
                `).join('')}
              </select>
            </div>

            <div class="door-row-2">
              <label class="rights-check-label">
                <input type="checkbox" id="bd-anonymous" ${uiState.boardDropAnonymous ? 'checked' : ''} />
                <span>Post as <strong>Anonymous</strong> (no account required!)</span>
              </label>
              <input type="password" id="bd-tripcode" class="creator-input" placeholder="Optional #tripcode secret (hashed to !Ab3xK9pQ)" value="${esc(uiState.boardDropTripcode)}" />
            </div>

            <div class="rights-origin-row">
              <button class="origin-btn ${uiState.rightsOrigin === 'original' ? 'active' : ''}" data-rights-origin="original">✅ 100% Original</button>
              <button class="origin-btn ${uiState.rightsOrigin === 'public_domain_remix' ? 'active' : ''}" data-rights-origin="public_domain_remix">🏛️ Pre-1931 Classic Remix</button>
              <button class="origin-btn origin-danger ${uiState.rightsOrigin === 'modern_cover' ? 'active' : ''}" data-rights-origin="modern_cover">🚫 Modern Cover (Blocked)</button>
            </div>

            ${isModernCover ? `
              <div class="modern-cover-callout">
                <div><strong>🚫 Modern covers are blocked from public boards.</strong> Use Private Local Practice ($0) instead!</div>
                <button class="btn-gold btn-sm" id="btn-jump-private-practice">🔒 Practice Privately ($0)</button>
              </div>
            ` : `
              <div class="door-row-2">
                <input type="text" id="bd-signer" class="creator-input" placeholder="Full Legal Name Signature (min 3 chars) *" value="${esc(uiState.rightsSigner)}" />
                <label class="rights-check-label">
                  <input type="checkbox" id="bd-attest" ${uiState.rightsAttested ? 'checked' : ''} />
                  <span>I own full rights &amp; release this song freely for open sharing ($0 owed).</span>
                </label>
              </div>
              <div class="door-row-2">
                <label class="file-label">
                  <span>🎵 Audio (.mp3 / .ogg / .wav) *</span>
                  <input type="file" id="bd-audio-file" accept=".mp3,.ogg,.wav,.m4a,audio/*" />
                  ${pendingBoardAudioFile ? `<small class="file-picked">✓ ${esc(pendingBoardAudioFile.name)}</small>` : ''}
                </label>
                <label class="file-label">
                  <span>🎬 Optional Video (.mp4 / .ogv)</span>
                  <input type="file" id="bd-video-file" accept=".mp4,.ogv,video/mp4,video/ogg" />
                  ${pendingBoardVideoFile ? `<small class="file-picked">✓ ${esc(pendingBoardVideoFile.name)}</small>` : ''}
                </label>
              </div>
              <textarea id="bd-lyrics" class="creator-textarea" rows="2" placeholder="Optional lyrics (plain, LRC, or Native | English)...">${esc(uiState.boardDropLyrics)}</textarea>
              <button class="btn-gold" id="btn-bd-publish" ${uiState.boardDropBusy ? 'disabled' : ''}>
                ${uiState.boardDropBusy ? '⏳ Auto-Wiring & Dropping...' : `🔥 Auto-Wire & Drop on /${esc(uiState.boardDropBoard)}/ ($0)`}
              </button>
            `}
            ${uiState.boardDropStatus ? `<div class="door-status">${esc(uiState.boardDropStatus)}</div>` : ''}
          </div>
        ` : ''}

        ${uiState.boardLoading ? `<p class="creator-sec-sub">Loading board threads...</p>` : ''}
        ${uiState.boardSongs.length === 0 && !uiState.boardLoading ? `
          <div class="community-empty">
            No live tracks on <code>/${esc(uiState.activeBoard)}/</code> yet — click <strong>⚡ Instant Anonymous / #Tripcode Drop ($0)</strong> above to drop the first track!
          </div>
        ` : `
          <div class="board-cards-grid">
            ${uiState.boardSongs.map((raw, idx) => {
              const s = adaptCommunitySongToShiosaki(raw);
              const pos = Number(raw.catalogPosition || idx + 1);
              const sinking = pos >= 85;
              const repState = uiState.expandedRepliesBySong.get(s.songId) || { open: false, loading: false, replies: [] };
              const savedOff = offlineIdSet.has(s.id) || (s.songId && offlineIdSet.has(s.songId));
              return `
                <div class="board-song-card ${sinking ? 'sinking-warn' : ''}">
                  <div class="board-card-top">
                    <span class="board-pos-pill ${sinking ? 'warn' : ''}">#${pos} / 100${sinking ? ' ⚠️ SINKING' : ''}</span>
                    <span class="board-author-pill">
                      ${esc(raw.artistName || 'Anonymous')}
                      ${raw.tripcode ? `<code class="tripcode-pill">${esc(raw.tripcode)}</code>` : ''}
                    </span>
                    <span class="board-bump-pill">🔥 ${Number(raw.bumpCount || 0)} bumps</span>
                  </div>
                  <div class="community-card-top">
                    <img class="community-thumb" src="${esc(s.coverUrl || UI_ART.heroPianoTide)}" alt="" loading="lazy" />
                    <div class="community-info">
                      <div class="community-title">${esc(s.title)}</div>
                      <div class="community-sub">/${esc(raw.board || uiState.activeBoard)}/ · ${Math.round(s.bpm || 100)} BPM · ${esc(s.key || 'C major')}</div>
                      <div class="community-meta">
                        ${s.shareCode ? `<span class="code-chip">${esc(s.shareCode)}</span>` : ''}
                        <span>▶ ${Number(raw.playCount || 0)}</span>
                      </div>
                    </div>
                  </div>
                  <div class="community-actions">
                    <button class="btn-primary btn-sm" data-board-play="${esc(s.songId)}">▶ Play (Bumps!)</button>
                    <button class="btn-gold btn-sm" data-board-catchy="${esc(s.songId)}">⭐ Catchy</button>
                    <button class="btn-secondary btn-sm" data-board-jam="${esc(s.songId)}">🎹 Jam Live</button>
                    <button class="btn-ghost btn-sm ${savedOff ? 'active-pill' : ''}" data-board-save="${esc(s.songId)}">${savedOff ? '✓ Saved' : '💾 Save'}</button>
                    <button class="btn-ghost btn-sm" data-board-replies="${esc(s.songId)}">💬 Replies (${Number(raw.replyCount || repState.replies.length || 0)})</button>
                    <button class="btn-ghost btn-sm" data-board-report="${esc(s.songId)}">🚩 Report (${Number(raw.reportCount || 0)}/3)</button>
                  </div>

                  ${repState.open ? `
                    <div class="board-replies-drawer">
                      ${repState.loading ? '<small>Loading replies...</small>' : ''}
                      <div class="board-replies-list">
                        ${repState.replies.length === 0 && !repState.loading
                          ? '<small class="creator-sec-sub">No jam notes yet — be the first to bump this track!</small>'
                          : repState.replies.map((r) => `
                            <div class="board-reply-row">
                              <strong>${esc(r.authorName || 'Anonymous')}</strong>
                              ${r.tripcode ? `<code class="tripcode-pill">${esc(r.tripcode)}</code>` : ''}
                              <span>${esc(r.body)}</span>
                            </div>
                          `).join('')
                        }
                      </div>
                      <div class="board-reply-form">
                        <input type="text" class="creator-input" data-reply-body="${esc(s.songId)}" placeholder="Short jam note (2-180 chars)..." value="${esc(uiState.replyDraftBySong.get(s.songId) || '')}" />
                        <input type="password" class="creator-input reply-trip-in" data-reply-trip="${esc(s.songId)}" placeholder="#trip (opt)" value="${esc(uiState.replyTripBySong.get(s.songId) || '')}" />
                        <label class="reply-sage-lbl"><input type="checkbox" data-reply-sage="${esc(s.songId)}" ${uiState.replySageBySong.get(s.songId) ? 'checked' : ''} /> Sage</label>
                        <button class="btn-gold btn-sm" data-reply-submit="${esc(s.songId)}">Post</button>
                      </div>
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;
  };

  // ==================== TAB 5: OPEN MIT ENGINE & $0 AI GUIDE ====================
  const renderOpenEngineTab = () => `
    <section class="creator-section vault-banner-card" id="open-engine-guide-section">
      <div class="vault-card-banner" style="--banner-img: url('${esc(UI_ART.foundersCrest)}')">
        <div class="vault-banner-overlay">
          <div>
            <div class="modal-eyebrow">📖 100% OPEN-SOURCE MIT ENGINE · $0 AI OPERATOR GUIDE</div>
            <h2>Own It Forever. Fork It. Keep 100% of Everything.</h2>
          </div>
        </div>
        <span class="direct-zero-badge">MIT LICENSE · $0 UPLOAD FEES · 0% PLATFORM CUT</span>
      </div>

      <div class="mit-guarantee-box">
        <h3>🛡️ MIT Full Commercial Rights &amp; Independence Guarantee</h3>
        <p>
          <strong>Download, fork, self-host permanently at $0/mo, build your own music &amp; lessons, and share or sell them directly keeping 100% of what you earn.</strong>
          Zero paid tiers, zero upload fees, zero corporate lock-in — if we ever go offline, your community keeps running forever on GitHub Pages or Cloudflare Pages.
        </p>
        <p class="mit-distinction">
          Songs you keep or sell on your own self-hosted copy, GitHub repo, or Teacher Studio belong 100% to you; only songs you voluntarily post into the free public Shiosaki Vault / Autopilot Boards release open sharing rights so everyone can play &amp; download them free.
        </p>
      </div>

      <div class="open-repos-grid">
        <a class="open-repo-card" href="https://github.com/carlosfalai/shiosaki-keys-open-engine" target="_blank" rel="noopener noreferrer">
          <div class="modal-eyebrow">⚙️ PERMANENT PUBLIC ENGINE REPO (MIT)</div>
          <h3>carlosfalai/shiosaki-keys-open-engine ↗</h3>
          <p>Full browser LUMI piano engine, zero-dependency Python song/lyrics/5-tier chart CLI compilers, OpenAPI 3.1.0 spec, AI Operator Manual, and 1-click GitHub Pages workflow.</p>
        </a>
        <a class="open-repo-card" href="https://github.com/carlosfalai/shiosaki-song-vault" target="_blank" rel="noopener noreferrer">
          <div class="modal-eyebrow">🌐 PERMANENT $0 PUBLIC SONG VAULT</div>
          <h3>carlosfalai/shiosaki-song-vault ↗</h3>
          <p>Open community song audio, 5-tier LUMI piano charts, 🐾 Shiosaki Pet albums, and portable <code>.shiosakipack.json</code> free packs mirrored at zero bandwidth cost.</p>
        </a>
      </div>

      <div class="ai-prompt-box">
        <div class="ai-prompt-head">
          <strong>🤖 Give This Prompt to Any AI (Claude, Codex, Gemini, ChatGPT, Local Model)</strong>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn-gold btn-sm" id="btn-copy-ai-prompt">📋 Copy $0 AI Operator Prompt</button>
            <button class="btn-secondary btn-sm" id="btn-open-full-docs">📖 Open Full AI &amp; API Docs</button>
          </div>
        </div>
        <pre class="ai-prompt-pre">${esc(AI_OPERATOR_PROMPT)}</pre>
      </div>

      <div class="api-ref-card">
        <div class="modal-eyebrow">🔌 MACHINE-READABLE OPENAPI 3.1.0 &amp; LIVE ENDPOINTS</div>
        <div class="api-endpoints-grid">
          <div><strong>REST Base:</strong> <code>${esc(COMMUNITY_API_BASE)}</code></div>
          <div><strong>Live Jam WebSocket:</strong> <code>${esc(JAM_WS_BASE)}</code></div>
          <div><strong>GitHub Album Discovery:</strong> <code>shiosaki-album.json</code> + topic <code>shiosaki-keys-songs</code></div>
          <div><strong>Free AI Auto-Wire Drop:</strong> <code>POST /artist/songs/free-prebaked</code> (<code>releaseKind</code>, <code>board</code>, <code>tipHandle</code>, <code>tipQrData</code>)</div>
          <div><strong>Followed Release Alerts:</strong> <code>GET /account/:id/notifications</code> · <code>POST /account/:id/notifications/ack</code></div>
          <div><strong>Teacher Studios (0% Cut):</strong> <code>POST /teachers</code> · <code>GET /teachers</code> · <code>POST /teachers/:handle/lessons</code></div>
        </div>
      </div>
    </section>
  `;

  containerEl.innerHTML = `
    <div class="creator-shell">
      <!-- 100% FREE OPEN-SOURCE HERO + UNIVERSAL SHARE CODE -->
      <div class="creator-hero" style="--hero-art: url('${esc(UI_ART.bgCounterGoro)}')">
        <div class="creator-hero-copy">
          <div class="hero-eyebrow">🌐 100% FREE OPEN MUSIC PLATFORM · $${FREE_CREATOR_POLICY.uploadCents} UPLOAD FEES · ${FREE_CREATOR_POLICY.platformCutPct}% CUT</div>
          <h1>100% Free Open Music Platform · Connect GitHub &amp; Auto-Wire Songs in 1 Click</h1>
          <p>
            <strong>$0 upload fees · 0% platform cut · zero downloads.</strong> Connect your own GitHub repository so everyone can play &amp; share your songs,
            drop original tracks &amp; piano solos with 1-click AI auto-wiring, and display your own PayPal / Zelle / Venmo QR code directly to fans.
          </p>
        </div>

        <div class="share-code-box">
          <div class="share-code-head">🔑 UNIVERSAL CODE &amp; GITHUB LAUNCHER</div>
          <p>Enter <code>DAWG-S/P/A-...</code>, <code>@handle</code>, or <code>github.com/owner/repo</code> to load immediately.</p>
          <div class="share-code-row">
            <input type="text" id="creator-share-code-input" class="creator-input" placeholder="DAWG-S-XXXX / @artist / owner/repo" value="${esc(uiState.shareCodeInput)}" />
            <button class="btn-gold" id="btn-play-share-code">▶ Load / Play</button>
          </div>
          <div class="share-code-quick">
            <button class="btn-ghost btn-sm" id="btn-jump-private-top">🔒 Practice Privately on My Device ($0)</button>
          </div>
        </div>
      </div>

      <!-- 5 COMPACT WRAPPED SUB-TABS -->
      <div class="creator-subtabs creator-subtabs-5" role="tablist">
        <button class="creator-subtab-btn ${uiState.subTab === 'github' ? 'active' : ''}" data-creator-tab="github">
          🐙 GitHub Songs &amp; Albums
        </button>
        <button class="creator-subtab-btn ${uiState.subTab === 'studio' ? 'active' : ''}" data-creator-tab="studio">
          ✨ Free 1-Click AI Upload
        </button>
        <button class="creator-subtab-btn ${uiState.subTab === 'vault' ? 'active' : ''}" data-creator-tab="vault">
          🌐 Friends, Playlists &amp; QR Profile
        </button>
        <button class="creator-subtab-btn ${uiState.subTab === 'boards' ? 'active' : ''}" data-creator-tab="boards">
          🔥 Autopilot Boards
        </button>
        <button class="creator-subtab-btn ${uiState.subTab === 'open-engine' ? 'active' : ''}" data-creator-tab="open-engine">
          📖 Open MIT Engine &amp; $0 AI Guide
        </button>
      </div>

      ${uiState.subTab === 'github'
        ? renderGithubTab()
        : uiState.subTab === 'studio'
          ? renderStudioTab()
          : uiState.subTab === 'vault'
            ? renderVaultTab()
            : uiState.subTab === 'boards'
              ? renderBoardsTab()
              : renderOpenEngineTab()}
    </div>
  `;

  // --- Wire Sub-Tabs ---
  containerEl.querySelectorAll('[data-creator-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.subTab = btn.dataset.creatorTab;
      rerender();
    });
  });

  // --- Wire Jump to Private Local Practice ---
  const scrollToPrivate = () => {
    if (uiState.subTab !== 'studio') {
      uiState.subTab = 'studio';
      rerender();
    }
    setTimeout(() => {
      containerEl.querySelector('#private-local-practice-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };
  containerEl.querySelector('#btn-jump-private-top')?.addEventListener('click', scrollToPrivate);
  containerEl.querySelector('#btn-jump-private-practice')?.addEventListener('click', scrollToPrivate);

  // --- Wire Universal Share Code ---
  containerEl.querySelector('#creator-share-code-input')?.addEventListener('input', (e) => {
    uiState.shareCodeInput = e.target.value;
  });
  containerEl.querySelector('#btn-play-share-code')?.addEventListener('click', () => {
    const code = uiState.shareCodeInput.trim();
    if (!code) {
      toast('Enter a code (DAWG-S-..., DAWG-P-..., DAWG-A-...) or @artist handle!');
      return;
    }
    onResolveUniversalCode?.(code);
  });

  // --- Wire Follow / Befriend Buttons ---
  containerEl.querySelectorAll('[data-toggle-follow]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = btn.dataset.toggleFollow;
      const action = btn.dataset.followState === 'unfollow' ? 'unfollow' : 'follow';
      try {
        const res = await setFollowArtist({
          accountId: acctId,
          handle: uiState.profileHandle.trim() || undefined,
          displayName: uiState.profileDisplayName.trim() || undefined,
          targetHandleOrId: target,
          action,
        });
        toast(
          action === 'unfollow'
            ? `Unfollowed @${target}`
            : res?.isFriend
              ? `🤝 Friends with @${target}! You'll get 🔔 release alerts.`
              : `✓ Following @${target}! You'll get 🔔 release alerts.`
        );
        onSocialChanged?.();
        await refreshSocialAndCollections();
        if (uiState.selectedArtistHandle.toLowerCase() === target.toLowerCase()) {
          await loadSelectedArtist(target);
        }
      } catch (err) {
        toast(err?.message || 'Could not update follow status.');
      }
    });
  });

  // ==================== TAB 1: GITHUB SONGS & ALBUMS WIRING ====================
  if (uiState.subTab === 'github') {
    containerEl.querySelector('#gh-connect-repo-input')?.addEventListener('input', (e) => {
      uiState.ghConnectRepoInput = e.target.value;
    });
    containerEl.querySelector('#gh-connect-handle-input')?.addEventListener('input', (e) => {
      uiState.ghConnectHandleInput = e.target.value;
    });
    containerEl.querySelector('#btn-connect-github-repo')?.addEventListener('click', async () => {
      const repoVal = uiState.ghConnectRepoInput.trim();
      const spec = parseGithubRepoSpec(repoVal);
      if (!spec) {
        uiState.ghConnectStatus = 'Enter a valid GitHub repo like "owner/repo" or "https://github.com/owner/repo".';
        toast(uiState.ghConnectStatus);
        rerender();
        return;
      }
      const handleVal = (uiState.ghConnectHandleInput || uiState.profileHandle || spec.owner).trim().replace(/^@+/, '');
      const tipCheck = sanitizeDirectTipUrl(iosShell ? '' : uiState.profileTipUrl, uiState.profileTipLabel);
      uiState.ghConnectBusy = true;
      uiState.ghConnectStatus = `Verifying ${spec.owner}/${spec.repo} on GitHub & connecting to Shiosaki Keys...`;
      rerender();
      try {
        const res = await connectGithubRepoToPlatform({
          repo: `${spec.owner}/${spec.repo}`,
          branch: spec.branch || 'main',
          accountId: acctId,
          handle: handleVal,
          displayName: uiState.profileDisplayName.trim() || handleVal,
          tipUrl: tipCheck.ok ? tipCheck.tipUrl : '',
          tipHandle: iosShell ? '' : uiState.profileTipHandle.trim().slice(0, 100),
          tipQrData: iosShell ? '' : uiState.profileTipQrData,
        });
        uiState.ghLastConnected = res?.connectedRepo || null;
        uiState.ghConnectStatus = `✓ Connected ${spec.owner}/${spec.repo}! Every player can now find, play, and share your GitHub songs.`;
        toast(uiState.ghConnectStatus);
        onReleasePublished?.();
        await runGithubSearch('');
      } catch (err) {
        const hint = err?.data?.hint ? ` — ${err.data.hint}` : '';
        uiState.ghConnectStatus = `${err?.message || 'Could not connect GitHub repo'}${hint}`;
        toast(uiState.ghConnectStatus);
      } finally {
        uiState.ghConnectBusy = false;
        rerender();
      }
    });

    containerEl.querySelector('#btn-connected-open-wheel')?.addEventListener('click', async () => {
      const cr = uiState.ghLastConnected;
      if (!cr) return;
      try {
        const insp = await inspectCustomGithubRepo(`${cr.repo}@${cr.branch || 'main'}`);
        if (insp.ok && insp.albums?.length) {
          const first = insp.albums[0];
          const loaded = first.tracks?.length ? first : await loadGithubAlbumManifest(first.manifestUrl);
          onOpenGithubAlbumOnWheel?.(loaded);
        }
      } catch (err) {
        toast(err?.message || 'Could not open connected GitHub album.');
      }
    });
    containerEl.querySelector('#btn-connected-copy-share')?.addEventListener('click', async () => {
      const cr = uiState.ghLastConnected;
      if (!cr?.repo) return;
      const shareUrl = `${window.location.origin}${window.location.pathname}?gh=${encodeURIComponent(cr.repo)}`;
      try { await navigator.clipboard.writeText(shareUrl); } catch { /* ignore */ }
      toast(`🔗 Copied shareable GitHub link: ${shareUrl}`);
    });
    containerEl.querySelectorAll('[data-gh-copy-repo-share]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const repo = btn.dataset.ghCopyRepoShare;
        if (!repo) return;
        const shareUrl = `${window.location.origin}${window.location.pathname}?gh=${encodeURIComponent(repo)}`;
        try { await navigator.clipboard.writeText(shareUrl); } catch { /* ignore */ }
        toast(`🔗 Copied share link for ${repo}!`);
      });
    });

    containerEl.querySelector('#toggle-gh-direct-push')?.addEventListener('click', () => {
      uiState.ghDirectPushOpen = !uiState.ghDirectPushOpen;
      rerender();
    });
    containerEl.querySelector('#btn-gh-download-starter')?.addEventListener('click', () => {
      const starterJson = buildGithubAlbumJson(
        {
          title: 'My Shiosaki Piano Album',
          artist: uiState.profileDisplayName.trim() || uiState.profileHandle.trim() || 'Independent Musician',
          description: 'Free playable Shiosaki Keys album hosted on my GitHub.',
          repo: uiState.ghConnectRepoInput.trim() || 'yourname/my-lumi-songs',
          tipUrl: iosShell ? '' : uiState.profileTipUrl.trim(),
          tipHandle: iosShell ? '' : uiState.profileTipHandle.trim(),
        },
        []
      );
      triggerBrowserPackDownload('shiosaki-album.json', starterJson);
      toast('📦 Downloaded starter shiosaki-album.json! Drop it in your public GitHub repo or use 1-Click Auto-Wire.');
    });

    containerEl.querySelector('#gh-target-repo')?.addEventListener('input', (e) => { uiState.ghTargetRepo = e.target.value; });
    containerEl.querySelector('#gh-target-branch')?.addEventListener('input', (e) => { uiState.ghTargetBranch = e.target.value; });
    containerEl.querySelector('#gh-target-token')?.addEventListener('input', (e) => { uiState.ghTargetToken = e.target.value; });
    containerEl.querySelector('#btn-save-gh-target')?.addEventListener('click', () => {
      const spec = parseGithubRepoSpec(uiState.ghTargetRepo);
      if (!spec) {
        toast('Enter your target GitHub repo as owner/repo (e.g. yourname/my-lumi-songs).');
        return;
      }
      const cleanRepo = `${spec.owner}/${spec.repo}`;
      const cleanBranch = (uiState.ghTargetBranch || spec.branch || 'main').trim() || 'main';
      uiState.ghTargetRepo = cleanRepo;
      uiState.ghTargetBranch = cleanBranch;
      uiState.ghConnectRepoInput = cleanRepo;
      saveUserGithubTarget({ repo: cleanRepo, branch: cleanBranch, token: uiState.ghTargetToken.trim() });
      toast(`💾 Saved ${cleanRepo} (${cleanBranch}) in your browser for 1-click GitHub push!`);
      rerender();
    });
    containerEl.querySelector('#btn-clear-gh-target')?.addEventListener('click', () => {
      uiState.ghTargetToken = '';
      saveUserGithubTarget({ repo: uiState.ghTargetRepo, branch: uiState.ghTargetBranch, token: '' });
      toast('Cleared browser-saved GitHub token.');
      rerender();
    });
    containerEl.querySelector('#btn-jump-upload-to-gh')?.addEventListener('click', () => {
      uiState.subTab = 'studio';
      rerender();
    });

    containerEl.querySelector('#gh-search-input')?.addEventListener('input', (e) => {
      uiState.ghQuery = e.target.value;
    });
    containerEl.querySelector('#gh-search-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') runGithubSearch();
    });
    containerEl.querySelector('#btn-gh-search')?.addEventListener('click', () => runGithubSearch());
    containerEl.querySelector('#btn-gh-clear')?.addEventListener('click', () => runGithubSearch(''));

    containerEl.querySelectorAll('[data-gh-chip]').forEach((btn) => {
      btn.addEventListener('click', () => runGithubSearch(btn.dataset.ghChip));
    });
    containerEl.querySelectorAll('[data-gh-open-repo]').forEach((btn) => {
      btn.addEventListener('click', () => runGithubSearch(btn.dataset.ghOpenRepo));
    });

    containerEl.querySelectorAll('[data-gh-toggle-tracks]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.dataset.ghToggleTracks);
        const alb = uiState.ghAlbums[idx];
        if (!alb) return;
        const key = albumKeyFor(alb, idx);
        const cur = uiState.ghExpandedAlbums.get(key) || { open: false, loading: false, data: null, error: '' };
        if (cur.open) {
          uiState.ghExpandedAlbums.set(key, { ...cur, open: false });
          rerender();
          return;
        }
        uiState.ghExpandedAlbums.set(key, { ...cur, open: true, loading: !cur.data, error: '' });
        rerender();
        if (!cur.data) {
          try {
            const loaded = await ensureGithubAlbumLoaded(alb, idx);
            uiState.ghExpandedAlbums.set(key, { open: true, loading: false, data: loaded, error: '' });
          } catch (err) {
            uiState.ghExpandedAlbums.set(key, { open: true, loading: false, data: null, error: err?.message || 'Could not load tracks.' });
          }
          rerender();
        }
      });
    });

    containerEl.querySelectorAll('[data-gh-load-wheel]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.dataset.ghLoadWheel);
        const alb = uiState.ghAlbums[idx];
        if (!alb) return;
        try {
          const loaded = await ensureGithubAlbumLoaded(alb, idx);
          onOpenGithubAlbumOnWheel?.(loaded);
        } catch (err) {
          toast(err?.message || 'Could not load GitHub album.');
        }
      });
    });

    containerEl.querySelectorAll('[data-gh-save-album]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.dataset.ghSaveAlbum);
        const alb = uiState.ghAlbums[idx];
        if (!alb) return;
        const key = albumKeyFor(alb, idx);
        uiState.ghSavingAlbumKey = key;
        uiState.ghSaveProgress = { done: 0, total: Number(alb.trackCount || 1), label: `Saving "${alb.title}"...` };
        rerender();
        try {
          const loaded = await ensureGithubAlbumLoaded(alb, idx);
          savePinnedGithubAlbum(loaded);
          uiState.pinnedGithubAlbums = listPinnedGithubAlbums();
          const res = await downloadSongsBatchOffline(loaded.tracks || [], {
            onProgress: ({ done, total }) => {
              uiState.ghSaveProgress = { done, total, label: `Saving "${loaded.title}"...` };
              rerender();
            },
          });
          toast(`💾 Saved "${loaded.title}" (${res.saved.length}/${res.total} tracks) & pinned for 🔔 release alerts!`);
          await refreshOfflineShelf();
        } catch (err) {
          toast(err?.message || 'Could not save GitHub album.');
        } finally {
          uiState.ghSavingAlbumKey = '';
          uiState.ghSaveProgress = null;
          rerender();
        }
      });
    });

    containerEl.querySelectorAll('[data-gh-share-album]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.dataset.ghShareAlbum);
        const alb = uiState.ghAlbums[idx];
        if (!alb) return;
        const repo = alb.repo || OFFICIAL_VAULT_REPO;
        const url = `${window.location.origin}${window.location.pathname}?gh=${encodeURIComponent(repo)}${alb.id ? `&album=${encodeURIComponent(alb.id)}` : ''}`;
        try { await navigator.clipboard.writeText(url); } catch { /* ignore */ }
        toast(`🔗 Copied GitHub Album link (${alb.title})!`);
      });
    });

    containerEl.querySelectorAll('[data-gh-creator-qr]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.ghCreatorQr);
        const alb = uiState.ghAlbums[idx];
        if (!alb) return;
        const key = albumKeyFor(alb, idx);
        const loaded = uiState.ghExpandedAlbums.get(key)?.data || alb;
        onOpenTipModal?.({
          artistName: loaded.artist || alb.artist || 'GitHub Creator',
          artistHandle: String(loaded.repo || alb.repo || '').split('/')[0] || '',
          tipUrl: loaded.tipUrl || alb.tipUrl || '',
          tipHandle: loaded.tipHandle || alb.tipHandle || '',
          tipQrData: loaded.tipQrData || alb.tipQrData || '',
          tipLabel: loaded.tipLabel || alb.tipLabel || 'Support Creator Directly',
        });
      });
    });

    // Track buttons inside expanded albums
    const findAlbumTrack = (pair) => {
      const [aIdxStr, tIdxStr] = String(pair || '').split(':');
      const aIdx = Number(aIdxStr);
      const tIdx = Number(tIdxStr);
      const alb = uiState.ghAlbums[aIdx];
      if (!alb) return null;
      const key = albumKeyFor(alb, aIdx);
      const loaded = uiState.ghExpandedAlbums.get(key)?.data || alb;
      return loaded?.tracks?.[tIdx] || null;
    };
    containerEl.querySelectorAll('[data-gh-track-play]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tr = findAlbumTrack(btn.dataset.ghTrackPlay);
        if (tr) onPlayDynamicSong?.(tr, { catchyOnly: false });
      });
    });
    containerEl.querySelectorAll('[data-gh-track-catchy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tr = findAlbumTrack(btn.dataset.ghTrackCatchy);
        if (tr) onPlayDynamicSong?.(tr, { catchyOnly: true });
      });
    });
    containerEl.querySelectorAll('[data-gh-track-jam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tr = findAlbumTrack(btn.dataset.ghTrackJam);
        if (tr) onStartJamWithSong?.(tr);
      });
    });
    containerEl.querySelectorAll('[data-gh-track-save]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const tr = findAlbumTrack(btn.dataset.ghTrackSave);
        if (!tr) return;
        await saveSongOffline(tr);
        toast(`💾 Saved "${tr.title}" offline!`);
        await refreshOfflineShelf();
      });
    });

    // Direct search-matched songs
    containerEl.querySelectorAll('[data-gh-song-play]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tr = uiState.ghSongs[Number(btn.dataset.ghSongPlay)];
        if (tr) onPlayDynamicSong?.(tr, { catchyOnly: false });
      });
    });
    containerEl.querySelectorAll('[data-gh-song-catchy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tr = uiState.ghSongs[Number(btn.dataset.ghSongCatchy)];
        if (tr) onPlayDynamicSong?.(tr, { catchyOnly: true });
      });
    });
    containerEl.querySelectorAll('[data-gh-song-jam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tr = uiState.ghSongs[Number(btn.dataset.ghSongJam)];
        if (tr) onStartJamWithSong?.(tr);
      });
    });
    containerEl.querySelectorAll('[data-gh-song-save]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const tr = uiState.ghSongs[Number(btn.dataset.ghSongSave)];
        if (!tr) return;
        await saveSongOffline(tr);
        toast(`💾 Saved "${tr.title}" offline!`);
        await refreshOfflineShelf();
      });
    });
    return;
  }

  // ==================== TAB 3: FRIENDS, PLAYLISTS & QR PROFILE WIRING ====================
  if (uiState.subTab === 'vault') {
    const refreshLiveQrPreview = () => {
      const box = containerEl.querySelector('#profile-qr-preview');
      if (!box) return;
      const validCustom = uiState.profileTipQrData && sanitizeCustomQrDataUrl(uiState.profileTipQrData).ok;
      const payload = uiState.profileTipUrl.trim() || uiState.profileTipHandle.trim();
      const svg = !validCustom && payload ? renderQrCodeSvg(payload, { sizePx: 144, label: 'Live Creator Payment QR Preview' }) : '';
      const frame = box.querySelector('.qr-preview-frame');
      if (frame) {
        frame.innerHTML = validCustom
          ? `<img class="tip-qr-img" src="${esc(uiState.profileTipQrData)}" alt="Uploaded Creator QR Code" />`
          : svg || `<div class="qr-preview-empty">Enter a PayPal.me URL, Zelle handle, or upload a QR screenshot to preview live!</div>`;
      }
    };

    containerEl.querySelector('#profile-handle')?.addEventListener('input', (e) => { uiState.profileHandle = e.target.value; });
    containerEl.querySelector('#profile-display-name')?.addEventListener('input', (e) => { uiState.profileDisplayName = e.target.value; });
    containerEl.querySelector('#profile-bio')?.addEventListener('input', (e) => { uiState.profileBio = e.target.value; });
    containerEl.querySelector('#profile-tip-url')?.addEventListener('input', (e) => {
      uiState.profileTipUrl = e.target.value;
      refreshLiveQrPreview();
    });
    containerEl.querySelector('#profile-tip-handle')?.addEventListener('input', (e) => {
      uiState.profileTipHandle = e.target.value;
      refreshLiveQrPreview();
    });
    containerEl.querySelector('#profile-tip-qr-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        uiState.profileTipQrData = await compressQrImageFile(file);
        toast('✓ Uploaded your payment QR image!');
        rerender();
      } catch (err) {
        toast(err?.message || 'Please upload a PNG, JPEG, or WebP QR code image.');
      }
    });
    containerEl.querySelector('#btn-clear-profile-qr')?.addEventListener('click', () => {
      uiState.profileTipQrData = '';
      rerender();
    });

    containerEl.querySelector('#btn-save-profile')?.addEventListener('click', async () => {
      const handle = uiState.profileHandle.trim().replace(/^@+/, '');
      if (handle.length < 2) {
        toast('Choose a creator @handle (at least 2 characters).');
        return;
      }
      const tipCheck = sanitizeDirectTipUrl(iosShell ? '' : uiState.profileTipUrl, uiState.profileTipLabel);
      if (!tipCheck.ok) {
        uiState.profileStatus = 'Payment URL must be HTTPS on PayPal.me, Venmo, Cash App, Ko-fi, BuyMeACoffee, Stripe Link, Patreon, Gumroad, or Bandcamp.';
        toast(uiState.profileStatus);
        rerender();
        return;
      }
      uiState.profileBusy = true;
      uiState.profileStatus = '';
      rerender();
      try {
        const cleanTipHandle = iosShell ? '' : uiState.profileTipHandle.trim().slice(0, 100);
        const cleanTipQr = iosShell ? '' : uiState.profileTipQrData;
        await upsertCreatorProfile({
          accountId: acctId,
          handle,
          displayName: uiState.profileDisplayName.trim() || handle,
          bio: uiState.profileBio.trim(),
          tipUrl: tipCheck.tipUrl,
          tipLabel: tipCheck.tipLabel,
          tipHandle: cleanTipHandle,
          tipQrData: cleanTipQr,
        });
        uiState.profileRegistered = true;
        saveLocalProfile({
          registered: true,
          handle,
          displayName: uiState.profileDisplayName.trim() || handle,
          bio: uiState.profileBio.trim(),
          tipUrl: tipCheck.tipUrl,
          tipLabel: tipCheck.tipLabel,
          tipHandle: cleanTipHandle,
          tipQrData: cleanTipQr,
        });
        uiState.profileStatus = `✓ Profile saved as @${handle}! Direct 0%-cut payment QR is active.`;
        toast(uiState.profileStatus);
        onSocialChanged?.();
        await refreshSocialAndCollections();
      } catch (err) {
        uiState.profileStatus = err?.message || 'Could not save profile right now.';
        toast(uiState.profileStatus);
      } finally {
        uiState.profileBusy = false;
        rerender();
      }
    });

    // Playlist / Album Builder
    containerEl.querySelector('#coll-kind-playlist')?.addEventListener('click', () => { uiState.collKind = 'playlist'; rerender(); });
    containerEl.querySelector('#coll-kind-album')?.addEventListener('click', () => { uiState.collKind = 'album'; rerender(); });
    containerEl.querySelector('#coll-title')?.addEventListener('input', (e) => { uiState.collTitle = e.target.value; });
    containerEl.querySelector('#coll-desc')?.addEventListener('input', (e) => { uiState.collDesc = e.target.value; });
    containerEl.querySelectorAll('[data-coll-song]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const k = cb.dataset.collSong;
        if (cb.checked) uiState.collSelectedKeys.add(k);
        else uiState.collSelectedKeys.delete(k);
        rerender();
      });
    });

    containerEl.querySelector('#btn-create-collection')?.addEventListener('click', async () => {
      const title = uiState.collTitle.trim();
      if (title.length < 2) {
        toast('Enter a Playlist or Album title (at least 2 chars).');
        return;
      }
      const chosen = builderCandidates.filter((c) => uiState.collSelectedKeys.has(c.key));
      if (chosen.length === 0) {
        toast('Select at least 1 song for your Playlist or Album!');
        return;
      }
      const tipCheck = sanitizeDirectTipUrl(iosShell ? '' : uiState.profileTipUrl, uiState.profileTipLabel);
      uiState.collBusy = true;
      rerender();
      try {
        const res = await createSongCollection({
          kind: uiState.collKind,
          title,
          description: uiState.collDesc.trim(),
          accountId: acctId,
          handle: uiState.profileHandle.trim() || undefined,
          displayName: uiState.profileDisplayName.trim() || undefined,
          tipUrl: tipCheck.ok ? tipCheck.tipUrl : '',
          tipLabel: tipCheck.ok ? tipCheck.tipLabel : '',
          tipHandle: iosShell ? '' : uiState.profileTipHandle.trim().slice(0, 100),
          tipQrData: iosShell ? '' : uiState.profileTipQrData,
          items: chosen.map((c) => c.ref),
        });
        uiState.collMinted = res?.collection || res;
        toast(`✨ Minted ${uiState.collMinted?.shareCode || 'collection'}!`);
        onReleasePublished?.();
        await refreshSocialAndCollections();
      } catch (err) {
        toast(err?.message || 'Could not create collection right now.');
      } finally {
        uiState.collBusy = false;
        rerender();
      }
    });

    containerEl.querySelector('#btn-export-dlc-pack')?.addEventListener('click', () => {
      const chosen = builderCandidates.filter((c) => uiState.collSelectedKeys.has(c.key));
      const songsToPack = chosen.length > 0 ? chosen.map((c) => c.songObj) : adaptedCommunity.slice(0, 10);
      if (songsToPack.length === 0) {
        toast('Select at least 1 song to export into a .shiosakipack.json file!');
        return;
      }
      const title = uiState.collTitle.trim() || 'Shiosaki Free Pack';
      const jsonText = exportDlcPackJson(
        {
          title,
          kind: uiState.collKind,
          description: uiState.collDesc.trim(),
          shareCode: uiState.collMinted?.shareCode || '',
          ownerHandle: uiState.profileHandle.trim(),
          ownerName: uiState.profileDisplayName.trim(),
          tipUrl: iosShell ? '' : uiState.profileTipUrl,
          tipLabel: iosShell ? '' : uiState.profileTipLabel,
        },
        songsToPack
      );
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'shiosaki-pack';
      triggerBrowserPackDownload(`${slug}.shiosakipack.json`, jsonText);
      toast(`📦 Exported ${songsToPack.length} song(s) as ${slug}.shiosakipack.json!`);
    });

    containerEl.querySelector('#import-dlc-pack-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = parseImportedDlcPackJson(text);
        if (!parsed.ok) {
          toast(`Invalid pack file (${parsed.error}).`);
          return;
        }
        const batch = await downloadSongsBatchOffline(parsed.songs);
        toast(`📂 Imported ${batch.saved.length} song(s) from "${parsed.meta?.title || file.name}" into Saved Songs!`);
        await refreshOfflineShelf();
      } catch (err) {
        toast(err?.message || 'Could not import pack.');
      }
    });

    containerEl.querySelector('#btn-minted-copy-code')?.addEventListener('click', async () => {
      const code = uiState.collMinted?.shareCode || '';
      if (!code) return;
      try { await navigator.clipboard.writeText(code); } catch { /* ignore */ }
      toast(`📋 Copied ${code}`);
    });
    containerEl.querySelector('#btn-minted-copy-link')?.addEventListener('click', async () => {
      const code = uiState.collMinted?.shareCode || '';
      if (!code) return;
      const link = `${window.location.origin}${window.location.pathname}?code=${encodeURIComponent(code)}`;
      try { await navigator.clipboard.writeText(link); } catch { /* ignore */ }
      toast(`🔗 Copied share link for ${code}!`);
    });
    containerEl.querySelector('#btn-minted-open-wheel')?.addEventListener('click', () => {
      if (uiState.collMinted) onOpenCollectionOnWheel?.(uiState.collMinted);
    });

    // Friends & Directory
    containerEl.querySelector('#friend-handle-input')?.addEventListener('input', (e) => { uiState.friendHandleInput = e.target.value; });
    containerEl.querySelector('#btn-add-friend')?.addEventListener('click', async () => {
      const handle = uiState.friendHandleInput.trim().replace(/^@+/, '');
      if (!handle) {
        toast('Enter a musician @handle to befriend!');
        return;
      }
      try {
        const res = await setFollowArtist({
          accountId: acctId,
          handle: uiState.profileHandle.trim() || undefined,
          displayName: uiState.profileDisplayName.trim() || undefined,
          targetHandleOrId: handle,
          action: 'follow',
        });
        uiState.friendHandleInput = '';
        toast(res?.isFriend ? `🤝 Friends with @${handle}!` : `✓ Following @${handle}!`);
        onSocialChanged?.();
        await refreshSocialAndCollections();
        await loadSelectedArtist(handle);
      } catch (err) {
        toast(err?.message || `Could not find @${handle}.`);
      }
    });

    containerEl.querySelectorAll('[data-social-tab]').forEach((btn) => {
      btn.addEventListener('click', () => { uiState.socialTab = btn.dataset.socialTab; rerender(); });
    });
    containerEl.querySelector('#btn-refresh-social')?.addEventListener('click', () => refreshSocialAndCollections());
    containerEl.querySelectorAll('[data-inspect-artist]').forEach((btn) => {
      btn.addEventListener('click', () => loadSelectedArtist(btn.dataset.inspectArtist));
    });

    const allSocialLookup = [...uiState.friends, ...uiState.following, ...uiState.publicArtists];
    containerEl.querySelectorAll('[data-tip-artist-lookup]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const h = btn.dataset.tipArtistLookup;
        const a = allSocialLookup.find((x) => String(x.handle || '').replace(/^@+/, '').toLowerCase() === h);
        if (!a) return;
        onOpenTipModal?.({
          artistName: a.displayName || `@${h}`,
          artistHandle: h,
          tipUrl: a.tipUrl || '',
          tipHandle: a.tipHandle || '',
          tipQrData: a.tipQrData || '',
          tipLabel: a.tipLabel || 'Support Musician Directly',
        });
      });
    });

    const artObjNow = uiState.selectedArtistCatalog?.artist || null;
    containerEl.querySelector('#btn-tip-selected-artist')?.addEventListener('click', () => {
      if (!artObjNow) return;
      onOpenTipModal?.({
        artistName: artObjNow.displayName || `@${artObjNow.handle}`,
        artistHandle: artObjNow.handle || '',
        tipUrl: artObjNow.tipUrl || '',
        tipHandle: artObjNow.tipHandle || '',
        tipQrData: artObjNow.tipQrData || '',
        tipLabel: artObjNow.tipLabel || 'Support Musician Directly',
      });
    });

    const artistSongsAdapted = Array.isArray(uiState.selectedArtistCatalog?.songs)
      ? uiState.selectedArtistCatalog.songs.map((s) => adaptCommunitySongToShiosaki(s))
      : [];
    const artistSongMap = new Map(artistSongsAdapted.map((s) => [s.id, s]));

    containerEl.querySelector('#btn-download-artist-all')?.addEventListener('click', async () => {
      if (!artistSongsAdapted.length) return;
      uiState.batchProgress = { done: 0, total: artistSongsAdapted.length, label: 'Saving Songs Offline...' };
      rerender();
      const res = await downloadSongsBatchOffline(artistSongsAdapted, {
        onProgress: ({ done, total }) => {
          uiState.batchProgress = { done, total, label: 'Saving Songs Offline...' };
          rerender();
        },
      });
      uiState.batchProgress = null;
      toast(`💾 Saved ${res.saved.length}/${res.total} songs offline!`);
      await refreshOfflineShelf();
    });

    containerEl.querySelectorAll('[data-artist-play]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = artistSongMap.get(btn.dataset.artistPlay);
        if (s) onPlayDynamicSong?.(s, { catchyOnly: false });
      });
    });
    containerEl.querySelectorAll('[data-artist-save]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const s = artistSongMap.get(btn.dataset.artistSave);
        if (!s) return;
        await saveSongOffline(s);
        toast(`💾 Saved "${s.title}" offline!`);
        await refreshOfflineShelf();
      });
    });

    // Pinned GitHub Albums & Saved Songs shelf actions
    containerEl.querySelector('#btn-refresh-offline')?.addEventListener('click', () => refreshOfflineShelf());
    containerEl.querySelector('#btn-export-saved-pack')?.addEventListener('click', () => {
      if (!uiState.offlineSongs.length) return;
      const jsonText = exportDlcPackJson(
        { title: 'My Shiosaki Saved Songs', kind: 'playlist', ownerHandle: uiState.profileHandle.trim() },
        uiState.offlineSongs
      );
      triggerBrowserPackDownload('my-shiosaki-saved-songs.shiosakipack.json', jsonText);
      toast(`📦 Exported ${uiState.offlineSongs.length} saved song(s)!`);
    });
    containerEl.querySelectorAll('[data-pinned-gh-open]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pa = (uiState.pinnedGithubAlbums || []).find((x) => x.id === btn.dataset.pinnedGhOpen);
        if (!pa) return;
        try {
          const loaded = await loadGithubAlbumManifest(pa.manifestUrl || pa.repo);
          onOpenGithubAlbumOnWheel?.(loaded);
        } catch (err) {
          toast(err?.message || 'Could not load pinned GitHub album.');
        }
      });
    });
    containerEl.querySelectorAll('[data-pinned-gh-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiState.pinnedGithubAlbums = removePinnedGithubAlbum(btn.dataset.pinnedGhRemove);
        toast('Unpinned GitHub album.');
        rerender();
      });
    });
    containerEl.querySelectorAll('[data-offline-play]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = uiState.offlineSongs.find((x) => x.id === btn.dataset.offlinePlay);
        if (s) onPlayDynamicSong?.(s, { catchyOnly: false });
      });
    });
    containerEl.querySelectorAll('[data-offline-catchy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = uiState.offlineSongs.find((x) => x.id === btn.dataset.offlineCatchy);
        if (s) onPlayDynamicSong?.(s, { catchyOnly: true });
      });
    });
    containerEl.querySelectorAll('[data-offline-export]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = uiState.offlineSongs.find((x) => x.id === btn.dataset.offlineExport);
        if (!s) return;
        const jsonText = exportDlcPackJson({ title: s.title, kind: 'playlist' }, [s]);
        const slug = String(s.title || 'song').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'song';
        triggerBrowserPackDownload(`${slug}.shiosakipack.json`, jsonText);
        toast(`📦 Exported "${s.title}"!`);
      });
    });
    containerEl.querySelectorAll('[data-offline-remove]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await removeOfflineSong(btn.dataset.offlineRemove);
        toast('Removed song from saved vault.');
        await refreshOfflineShelf();
      });
    });

    // Shared Collections Shelf actions
    containerEl.querySelectorAll('[data-load-collection-code]').forEach((btn) => {
      btn.addEventListener('click', () => onResolveUniversalCode?.(btn.dataset.loadCollectionCode));
    });
    containerEl.querySelectorAll('[data-download-collection]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const c = uiState.collections.find((x) => (x.collectionId || x.shareCode) === btn.dataset.downloadCollection);
        if (!c) return;
        const fromSongs = (Array.isArray(c.songs) ? c.songs : []).map((s) => adaptCommunitySongToShiosaki(s));
        const fromItems = (Array.isArray(c.items) ? c.items : [])
          .map((item) => {
            if (item?.song) return adaptCommunitySongToShiosaki(item.song);
            if (item?.catalogId) return (catalogSongs || []).find((cs) => cs.id === item.catalogId) || null;
            return null;
          })
          .filter(Boolean);
        const byId = new Map();
        for (const s of [...fromSongs, ...fromItems]) {
          if (s?.id && !byId.has(s.id)) byId.set(s.id, s);
        }
        const songsToSave = Array.from(byId.values());
        if (!songsToSave.length) {
          toast('No downloadable tracks found in this collection.');
          return;
        }
        const batch = await downloadSongsBatchOffline(songsToSave);
        if (c.collectionId) recordCollectionDownload(c.collectionId).catch(() => {});
        toast(`💾 Saved ${batch.saved.length} song(s) from "${c.title}" offline!`);
        await refreshOfflineShelf();
      });
    });

    // Community Feed actions
    containerEl.querySelector('#btn-refresh-community')?.addEventListener('click', () => refreshCommunityFeed(false));
    containerEl.querySelectorAll('[data-comm-play]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = adaptedById.get(btn.dataset.commPlay);
        if (s) onPlayDynamicSong?.(s, { catchyOnly: false });
      });
    });
    containerEl.querySelectorAll('[data-comm-catchy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = adaptedById.get(btn.dataset.commCatchy);
        if (s) onPlayDynamicSong?.(s, { catchyOnly: true });
      });
    });
    containerEl.querySelectorAll('[data-comm-save-offline]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const s = adaptedById.get(btn.dataset.commSaveOffline);
        if (!s) return;
        await saveSongOffline(s);
        toast(`💾 Saved "${s.title}" offline!`);
        await refreshOfflineShelf();
      });
    });
    containerEl.querySelectorAll('[data-comm-qr]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = adaptedById.get(btn.dataset.commQr);
        if (!s) return;
        onOpenTipModal?.({
          artistName: s.artist,
          artistHandle: String(s.artistHandle || '').replace(/^@+/, ''),
          tipUrl: s.artistTipUrl || '',
          tipHandle: s.artistTipHandle || '',
          tipQrData: s.artistTipQrData || '',
          tipLabel: s.artistTipLabel || 'Support Musician Directly',
        });
      });
    });
    containerEl.querySelectorAll('[data-comm-boost]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await boostCommunitySong(btn.dataset.commBoost, acctId);
          toast('🔥 Boosted! Thanks for supporting this creator!');
          await refreshCommunityFeed(true);
        } catch (err) {
          toast(err?.message || 'Could not boost song right now.');
        }
      });
    });
    containerEl.querySelectorAll('[data-comm-copy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const code = btn.dataset.commCopy;
        try { await navigator.clipboard.writeText(code); } catch { /* ignore */ }
        toast(`🔗 Copied Share Code: ${code}`);
      });
    });
    containerEl.querySelectorAll('[data-comm-report]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await reportCommunitySong(btn.dataset.commReport, 'user_report');
          toast('🚩 Reported for review — thank you for keeping the community clean.');
        } catch (err) {
          toast(err?.message || 'Could not submit report right now.');
        }
      });
    });
    return;
  }

  // ==================== TAB 4: AUTOPILOT BOARDS WIRING ====================
  if (uiState.subTab === 'boards') {
    containerEl.querySelectorAll('[data-board-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiState.activeBoard = btn.dataset.boardId;
        uiState.boardLoadedKey = '';
        refreshBoardSongs(true);
      });
    });
    containerEl.querySelectorAll('[data-board-sort]').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiState.boardSort = btn.dataset.boardSort;
        uiState.boardLoadedKey = '';
        refreshBoardSongs(true);
      });
    });
    containerEl.querySelector('#btn-board-refresh')?.addEventListener('click', () => refreshBoardSongs(true));
    containerEl.querySelector('#btn-toggle-board-drop')?.addEventListener('click', () => {
      uiState.boardDropOpen = !uiState.boardDropOpen;
      if (uiState.activeBoard !== 'all') uiState.boardDropBoard = uiState.activeBoard;
      rerender();
    });

    containerEl.querySelectorAll('[data-rights-origin]').forEach((btn) => {
      btn.addEventListener('click', () => { uiState.rightsOrigin = btn.dataset.rightsOrigin; rerender(); });
    });
    containerEl.querySelector('#bd-title')?.addEventListener('input', (e) => { uiState.boardDropTitle = e.target.value; });
    containerEl.querySelector('#bd-board')?.addEventListener('change', (e) => { uiState.boardDropBoard = e.target.value; });
    containerEl.querySelector('#bd-anonymous')?.addEventListener('change', (e) => { uiState.boardDropAnonymous = Boolean(e.target.checked); });
    containerEl.querySelector('#bd-tripcode')?.addEventListener('input', (e) => { uiState.boardDropTripcode = e.target.value; });
    containerEl.querySelector('#bd-signer')?.addEventListener('input', (e) => { uiState.rightsSigner = e.target.value; });
    containerEl.querySelector('#bd-attest')?.addEventListener('change', (e) => { uiState.rightsAttested = Boolean(e.target.checked); });
    containerEl.querySelector('#bd-lyrics')?.addEventListener('input', (e) => { uiState.boardDropLyrics = e.target.value; });
    containerEl.querySelector('#bd-audio-file')?.addEventListener('change', (e) => {
      const f = e.target.files?.[0] || null;
      pendingBoardAudioFile = f;
      if (f && !uiState.boardDropTitle) uiState.boardDropTitle = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      rerender();
    });
    containerEl.querySelector('#bd-video-file')?.addEventListener('change', (e) => {
      pendingBoardVideoFile = e.target.files?.[0] || null;
      rerender();
    });

    containerEl.querySelector('#btn-bd-publish')?.addEventListener('click', async () => {
      if (uiState.rightsOrigin === 'modern_cover') {
        toast('Modern covers cannot be posted on public boards.');
        return;
      }
      if (!pendingBoardAudioFile) {
        toast('Pick an audio file (.mp3 / .ogg / .wav) first!');
        return;
      }
      const title = uiState.boardDropTitle.trim() || pendingBoardAudioFile.name.replace(/\.[^.]+$/, '');
      if (!uiState.rightsAttested || uiState.rightsSigner.trim().length < 3) {
        toast('Type your full legal name (min 3 chars) and check the rights release box first.');
        return;
      }
      uiState.boardDropBusy = true;
      uiState.boardDropStatus = 'Auto-wiring 5-tier LUMI chart & posting to autopilot board...';
      rerender();
      try {
        const baked = await prebakeAudioFileInBrowser(pendingBoardAudioFile, {
          title,
          lyricsText: uiState.boardDropLyrics,
        });
        const videoBase64 = pendingBoardVideoFile ? await readFileAsBase64(pendingBoardVideoFile) : undefined;
        const videoExt = pendingBoardVideoFile ? getVideoExt(pendingBoardVideoFile) : undefined;
        const res = await submitFreePrebakedSong({
          title,
          artist: uiState.boardDropAnonymous ? 'Anonymous' : (uiState.profileDisplayName.trim() || 'Independent Creator'),
          anonymous: uiState.boardDropAnonymous,
          board: uiState.boardDropBoard,
          tripcodePass: uiState.boardDropTripcode.trim() || undefined,
          audioBase64: baked.audioBase64,
          videoBase64,
          videoExt,
          chart: baked.chart,
          lyrics: baked.lyrics,
          rightsOrigin: uiState.rightsOrigin,
          rightsSigner: uiState.rightsSigner.trim(),
          rightsAttested: true,
          rightsSha256: baked.sha256,
          accountId: uiState.boardDropAnonymous ? undefined : acctId,
        });
        uiState.boardDropStatus = `🔥 Dropped on /${uiState.boardDropBoard}/! Share Code: ${res?.shareCode || 'LIVE'}`;
        uiState.boardDropTitle = '';
        uiState.boardDropTripcode = '';
        pendingBoardAudioFile = null;
        pendingBoardVideoFile = null;
        toast(uiState.boardDropStatus);
        uiState.activeBoard = uiState.boardDropBoard;
        onReleasePublished?.();
        await refreshBoardSongs(true);
      } catch (err) {
        uiState.boardDropStatus = err?.message || 'Could not drop track onto board.';
        toast(uiState.boardDropStatus);
      } finally {
        uiState.boardDropBusy = false;
        rerender();
      }
    });

    const boardMap = new Map(uiState.boardSongs.map((raw) => [String(raw.songId || raw.id), adaptCommunitySongToShiosaki(raw)]));
    containerEl.querySelectorAll('[data-board-play]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = boardMap.get(btn.dataset.boardPlay);
        if (s) onPlayDynamicSong?.(s, { catchyOnly: false });
      });
    });
    containerEl.querySelectorAll('[data-board-catchy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = boardMap.get(btn.dataset.boardCatchy);
        if (s) onPlayDynamicSong?.(s, { catchyOnly: true });
      });
    });
    containerEl.querySelectorAll('[data-board-jam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = boardMap.get(btn.dataset.boardJam);
        if (s) onStartJamWithSong?.(s);
      });
    });
    containerEl.querySelectorAll('[data-board-save]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const s = boardMap.get(btn.dataset.boardSave);
        if (!s) return;
        await saveSongOffline(s);
        toast(`💾 Saved "${s.title}" offline!`);
        await refreshOfflineShelf();
      });
    });
    containerEl.querySelectorAll('[data-board-report]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await reportCommunitySong(btn.dataset.boardReport, 'board_report');
          toast('🚩 Reported (3 reports auto-hide on autopilot boards).');
          await refreshBoardSongs(true);
        } catch (err) {
          toast(err?.message || 'Could not report track.');
        }
      });
    });
    containerEl.querySelectorAll('[data-board-replies]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const sid = btn.dataset.boardReplies;
        const cur = uiState.expandedRepliesBySong.get(sid) || { open: false, loading: false, replies: [] };
        if (cur.open) {
          uiState.expandedRepliesBySong.set(sid, { ...cur, open: false });
          rerender();
          return;
        }
        uiState.expandedRepliesBySong.set(sid, { ...cur, open: true, loading: true });
        rerender();
        try {
          const replies = await listSongReplies(sid);
          uiState.expandedRepliesBySong.set(sid, { open: true, loading: false, replies });
        } catch {
          uiState.expandedRepliesBySong.set(sid, { open: true, loading: false, replies: [] });
        }
        rerender();
      });
    });
    containerEl.querySelectorAll('[data-reply-body]').forEach((inp) => {
      inp.addEventListener('input', (e) => uiState.replyDraftBySong.set(inp.dataset.replyBody, e.target.value));
    });
    containerEl.querySelectorAll('[data-reply-trip]').forEach((inp) => {
      inp.addEventListener('input', (e) => uiState.replyTripBySong.set(inp.dataset.replyTrip, e.target.value));
    });
    containerEl.querySelectorAll('[data-reply-sage]').forEach((cb) => {
      cb.addEventListener('change', (e) => uiState.replySageBySong.set(cb.dataset.replySage, Boolean(e.target.checked)));
    });
    containerEl.querySelectorAll('[data-reply-submit]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const sid = btn.dataset.replySubmit;
        const body = String(uiState.replyDraftBySong.get(sid) || '').trim();
        if (body.length < 2) {
          toast('Write a short jam note (at least 2 chars)!');
          return;
        }
        try {
          await postSongReply(sid, {
            body,
            authorName: uiState.profileDisplayName.trim() || 'Anonymous',
            tripcodePass: String(uiState.replyTripBySong.get(sid) || '').trim() || undefined,
            sage: Boolean(uiState.replySageBySong.get(sid)),
          });
          uiState.replyDraftBySong.set(sid, '');
          const replies = await listSongReplies(sid).catch(() => []);
          uiState.expandedRepliesBySong.set(sid, { open: true, loading: false, replies });
          toast(uiState.replySageBySong.get(sid) ? '💬 Posted reply (sage — not bumped).' : '🔥 Posted reply & bumped track!');
          await refreshBoardSongs(true);
        } catch (err) {
          toast(err?.message || 'Could not post reply.');
        }
      });
    });
    return;
  }

  // ==================== TAB 5: OPEN MIT ENGINE WIRING ====================
  if (uiState.subTab === 'open-engine') {
    containerEl.querySelector('#btn-copy-ai-prompt')?.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(AI_OPERATOR_PROMPT); } catch { /* ignore */ }
      toast('📋 Copied $0 AI Operator Prompt to clipboard!');
    });
    containerEl.querySelector('#btn-open-full-docs')?.addEventListener('click', () => {
      onOpenDocs?.();
    });
    return;
  }

  // ==================== TAB 2: FREE 1-CLICK AI UPLOAD + PRIVATE PRACTICE WIRING ====================
  containerEl.querySelectorAll('[data-rights-origin]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.rightsOrigin = btn.dataset.rightsOrigin;
      if (uiState.rightsOrigin === 'public_domain_remix') {
        uiState.freeReleaseKind = 'cover_arrangement';
      }
      rerender();
    });
  });
  containerEl.querySelector('#rights-signer-input')?.addEventListener('input', (e) => {
    uiState.rightsSigner = e.target.value;
    const pill = containerEl.querySelector('.rights-pill');
    const readyNow = uiState.rightsOrigin !== 'modern_cover' && uiState.rightsSigner.trim().length >= 3 && uiState.rightsAttested;
    if (pill && uiState.rightsOrigin !== 'modern_cover') {
      pill.textContent = readyNow ? '✓ RIGHTS RELEASE READY' : '✍️ COMPLETE TO ENABLE PUBLIC PUBLISH';
      pill.classList.toggle('ready', readyNow);
    }
  });
  containerEl.querySelector('#rights-attest-checkbox')?.addEventListener('change', (e) => {
    uiState.rightsAttested = Boolean(e.target.checked);
    rerender();
  });

  containerEl.querySelector('#toggle-ai-recipe')?.addEventListener('click', () => { uiState.showRecipe = !uiState.showRecipe; rerender(); });
  containerEl.querySelector('#toggle-pd-classics')?.addEventListener('click', () => { uiState.showClassics = !uiState.showClassics; rerender(); });
  containerEl.querySelectorAll('[data-classic-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const c = PUBLIC_DOMAIN_SAFE_CLASSICS.find((x) => x.id === btn.dataset.classicId);
      if (!c) return;
      uiState.rightsOrigin = 'public_domain_remix';
      uiState.freeReleaseKind = 'cover_arrangement';
      uiState.freeBoard = 'classic';
      uiState.basicTitle = `${c.title} (My Arrangement)`;
      uiState.basicKey = c.key || '';
      uiState.basicBpm = String(c.bpm || '');
      toast(`🏛️ Selected pre-1931 classic: ${c.title} (${c.year}) — 100% public domain!`);
      rerender();
    });
  });

  containerEl.querySelector('#free-release-kind')?.addEventListener('change', (e) => {
    uiState.freeReleaseKind = e.target.value;
    if (e.target.value === 'cover_arrangement' && uiState.rightsOrigin === 'original') {
      uiState.rightsOrigin = 'public_domain_remix';
      rerender();
    }
  });
  containerEl.querySelector('#free-board-select')?.addEventListener('change', (e) => { uiState.freeBoard = e.target.value; });
  containerEl.querySelector('#basic-title')?.addEventListener('input', (e) => { uiState.basicTitle = e.target.value; });
  containerEl.querySelector('#basic-artist')?.addEventListener('input', (e) => { uiState.basicArtist = e.target.value; });
  containerEl.querySelector('#basic-key')?.addEventListener('input', (e) => { uiState.basicKey = e.target.value; });
  containerEl.querySelector('#basic-bpm')?.addEventListener('input', (e) => { uiState.basicBpm = e.target.value; });
  containerEl.querySelector('#basic-lyrics')?.addEventListener('input', (e) => { uiState.basicLyrics = e.target.value; });

  containerEl.querySelector('#basic-audio-file')?.addEventListener('change', (e) => {
    const f = e.target.files?.[0] || null;
    pendingBasicAudioFile = f;
    uiState.prebaked = null;
    if (f && !uiState.basicTitle) {
      uiState.basicTitle = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
    }
    rerender();
  });
  containerEl.querySelector('#basic-video-file')?.addEventListener('change', (e) => {
    pendingBasicVideoFile = e.target.files?.[0] || null;
    rerender();
  });

  async function ensureFreePrebaked() {
    if (uiState.prebaked) return uiState.prebaked;
    if (!pendingBasicAudioFile) throw new Error('Pick an audio file (.mp3 / .wav / .ogg / .m4a) first!');
    const res = await prebakeAudioFileInBrowser(pendingBasicAudioFile, {
      title: uiState.basicTitle.trim() || pendingBasicAudioFile.name.replace(/\.[^.]+$/, ''),
      lyricsText: uiState.basicLyrics,
      keyHint: uiState.basicKey.trim() || undefined,
      bpmHint: uiState.basicBpm ? Number(uiState.basicBpm) : undefined,
    });
    const audioBlobUrl = URL.createObjectURL(pendingBasicAudioFile);
    activeBlobUrls.push(audioBlobUrl);
    let videoBlobUrl = '';
    let videoBase64 = '';
    let videoExt = '';
    if (pendingBasicVideoFile) {
      videoBlobUrl = URL.createObjectURL(pendingBasicVideoFile);
      activeBlobUrls.push(videoBlobUrl);
      videoBase64 = await readFileAsBase64(pendingBasicVideoFile);
      videoExt = getVideoExt(pendingBasicVideoFile);
    }
    uiState.prebaked = {
      ...res,
      title: uiState.basicTitle.trim() || pendingBasicAudioFile.name.replace(/\.[^.]+$/, ''),
      artist: uiState.basicArtist.trim() || uiState.profileDisplayName.trim() || 'Independent Creator',
      audioBlobUrl,
      videoBlobUrl,
      videoBase64,
      videoExt,
    };
    return uiState.prebaked;
  }

  containerEl.querySelector('#btn-free-ai-autowire-publish')?.addEventListener('click', async () => {
    if (uiState.rightsOrigin === 'modern_cover') {
      toast('Modern covers cannot be published publicly — use Private Local Practice ($0) below!');
      return;
    }
    if (!uiState.rightsAttested || uiState.rightsSigner.trim().length < 3) {
      toast('Type your full legal name (min 3 chars) and check the open-sharing rights box above first.');
      return;
    }
    if (!pendingBasicAudioFile && !uiState.prebaked) {
      toast('Choose an audio file (.mp3 / .wav / .ogg / .m4a) first!');
      return;
    }
    const tipCheck = sanitizeDirectTipUrl(iosShell ? '' : uiState.profileTipUrl, uiState.profileTipLabel);
    uiState.basicBusy = true;
    uiState.basicStatus = 'Auto-wiring 5-tier LUMI piano chart & word-synced lyrics in browser, then publishing free ($0)...';
    rerender();
    try {
      const baked = await ensureFreePrebaked();
      const title = uiState.basicTitle.trim() || baked.title;
      const check = validatePrebakedSubmission({
        title,
        rightsOrigin: uiState.rightsOrigin,
        rightsSigner: uiState.rightsSigner.trim(),
        rightsAttested: uiState.rightsAttested,
        chart: baked.chart,
      });
      if (!check.ok) {
        throw new Error(check.errors[0] || 'Please sign the Rights Release above first.');
      }
      const res = await submitFreePrebakedSong({
        title,
        artist: uiState.basicArtist.trim() || uiState.profileDisplayName.trim() || 'Independent Creator',
        board: uiState.freeBoard,
        releaseKind: uiState.freeReleaseKind,
        audioBase64: baked.audioBase64,
        videoBase64: baked.videoBase64 || undefined,
        videoExt: baked.videoExt || undefined,
        chart: baked.chart,
        lyrics: baked.lyrics,
        rightsOrigin: uiState.rightsOrigin,
        rightsSigner: uiState.rightsSigner.trim(),
        rightsAttested: true,
        rightsSha256: baked.sha256,
        tipUrl: tipCheck.ok ? tipCheck.tipUrl : '',
        tipLabel: tipCheck.ok ? tipCheck.tipLabel : '',
        tipHandle: iosShell ? '' : uiState.profileTipHandle.trim().slice(0, 100),
        tipQrData: iosShell ? '' : uiState.profileTipQrData,
        accountId: acctId,
      });
      const code = res?.shareCode || res?.song?.shareCode || '';
      uiState.basicStatus = code
        ? `🎉 LIVE ($0)! Share Code: ${code} — followers notified on 🔔 Releases!`
        : '🎉 LIVE ($0) in Community Uploads — followers notified!';
      toast(uiState.basicStatus);
      onReleasePublished?.();
      await refreshCommunityFeed(true);
    } catch (err) {
      uiState.basicStatus = err?.message || 'Could not auto-wire and publish right now.';
      toast(uiState.basicStatus);
    } finally {
      uiState.basicBusy = false;
      rerender();
    }
  });

  containerEl.querySelector('#btn-push-my-github')?.addEventListener('click', async () => {
    if (uiState.rightsOrigin === 'modern_cover') {
      toast('Modern covers cannot be published publicly — use Private Local Practice ($0) below!');
      return;
    }
    if (!uiState.ghTargetRepo || !uiState.ghTargetToken) {
      uiState.subTab = 'github';
      uiState.ghDirectPushOpen = true;
      toast('Enter your GitHub repo & fine-grained token in "Setup 1-Click Browser Push to Your Own GitHub" first!');
      rerender();
      return;
    }
    if (!pendingBasicAudioFile && !uiState.prebaked) {
      toast('Choose an audio file (.mp3 / .wav / .ogg / .m4a) first!');
      return;
    }
    const tipCheck = sanitizeDirectTipUrl(iosShell ? '' : uiState.profileTipUrl, uiState.profileTipLabel);
    uiState.basicBusy = true;
    uiState.basicStatus = `Auto-wiring 5-tier LUMI chart & pushing directly from your browser to github.com/${uiState.ghTargetRepo}...`;
    rerender();
    try {
      const baked = await ensureFreePrebaked();
      const title = uiState.basicTitle.trim() || baked.title;
      const artist = uiState.basicArtist.trim() || uiState.profileDisplayName.trim() || 'Independent Creator';
      const extMatch = String(pendingBasicAudioFile?.name || '').match(/\.([a-z0-9]+)$/i);
      const audioExt = extMatch ? extMatch[1].toLowerCase() : 'mp3';
      const pushed = await pushSongDirectlyToUserGithubRepo({
        token: uiState.ghTargetToken,
        repoInput: uiState.ghTargetRepo,
        branch: uiState.ghTargetBranch || 'main',
        songMeta: { title, artist, bpm: baked.bpm, key: baked.key, duration: baked.duration },
        audioBytesOrBase64: baked.audioBase64,
        audioExt,
        chart: baked.chart,
        lyrics: baked.lyrics,
        tipUrl: tipCheck.ok ? tipCheck.tipUrl : '',
        tipHandle: iosShell ? '' : uiState.profileTipHandle.trim().slice(0, 100),
        tipQrData: iosShell ? '' : uiState.profileTipQrData,
      });
      await connectGithubRepoToPlatform({
        repo: pushed.repo,
        branch: pushed.branch,
        accountId: acctId,
        handle: (uiState.profileHandle || pushed.repo.split('/')[0]).trim().replace(/^@+/, ''),
        displayName: artist,
        tipUrl: tipCheck.ok ? tipCheck.tipUrl : '',
        tipHandle: iosShell ? '' : uiState.profileTipHandle.trim().slice(0, 100),
        tipQrData: iosShell ? '' : uiState.profileTipQrData,
      }).catch(() => {});
      uiState.basicStatus = `🎉 Pushed to github.com/${pushed.repo} (${pushed.trackCount} tracks) & connected to Shiosaki Keys! Share link: ?gh=${pushed.repo}`;
      toast(uiState.basicStatus);
      onReleasePublished?.();
    } catch (err) {
      uiState.basicStatus = err?.message || 'Could not push to your GitHub repo — check your repo name and Contents Read/Write token.';
      toast(uiState.basicStatus);
    } finally {
      uiState.basicBusy = false;
      rerender();
    }
  });

  containerEl.querySelector('#btn-basic-test-play')?.addEventListener('click', async () => {
    uiState.basicBusy = true;
    uiState.basicStatus = 'Auto-wiring 5-tier LUMI preview locally...';
    rerender();
    try {
      const baked = await ensureFreePrebaked();
      const playable = buildLocalPlayableSong({
        title: uiState.basicTitle.trim() || baked.title,
        artist: uiState.basicArtist.trim() || baked.artist,
        prebaked: baked,
        audioBlobUrl: baked.audioBlobUrl,
        videoBlobUrl: baked.videoBlobUrl,
        isLocalPrivate: false,
      });
      uiState.basicStatus = `✓ Auto-wired ${Math.round(baked.bpm)} BPM · ${baked.key} — launching local LUMI preview!`;
      onPlayDynamicSong?.(playable, { catchyOnly: false });
    } catch (err) {
      uiState.basicStatus = err?.message || 'Could not decode audio file.';
      toast(uiState.basicStatus);
    } finally {
      uiState.basicBusy = false;
      rerender();
    }
  });

  containerEl.querySelector('#btn-basic-download-pack')?.addEventListener('click', async () => {
    uiState.basicBusy = true;
    rerender();
    try {
      const baked = await ensureFreePrebaked();
      const title = uiState.basicTitle.trim() || baked.title || 'My Shiosaki Album';
      const artist = uiState.basicArtist.trim() || uiState.profileDisplayName.trim() || 'Independent Creator';
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'song';
      const manifestJson = buildGithubAlbumJson(
        {
          id: slug,
          title,
          artist,
          description: 'Self-hosted free playable Shiosaki Keys album (tag repo with shiosaki-keys-songs).',
          tipUrl: iosShell ? '' : uiState.profileTipUrl.trim(),
          tipHandle: iosShell ? '' : uiState.profileTipHandle.trim(),
          tipQrData: iosShell ? '' : uiState.profileTipQrData,
        },
        [
          {
            id: slug,
            title,
            artist,
            bpm: baked.bpm,
            key: baked.key,
            duration: baked.duration,
            audioUrl: `audio/${slug}.mp3`,
            inlineChart: baked.chart,
            inlineLyrics: baked.lyrics,
          },
        ]
      );
      triggerBrowserPackDownload('shiosaki-album.json', manifestJson);
      toast('📦 Exported shiosaki-album.json! Push to GitHub + topic "shiosaki-keys-songs" to host free forever.');
    } catch (err) {
      toast(err?.message || 'Attach an audio file first to export your GitHub album manifest.');
    } finally {
      uiState.basicBusy = false;
      rerender();
    }
  });

  // Private Local-Device Practice ($0 · NEVER UPLOADED)
  containerEl.querySelector('#local-practice-title')?.addEventListener('input', (e) => { uiState.localTitle = e.target.value; });
  containerEl.querySelector('#local-practice-lyrics')?.addEventListener('input', (e) => { uiState.localLyrics = e.target.value; });
  containerEl.querySelector('#local-practice-audio')?.addEventListener('change', (e) => {
    const f = e.target.files?.[0] || null;
    pendingLocalAudioFile = f;
    if (f && !uiState.localTitle) {
      uiState.localTitle = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
    }
    rerender();
  });
  containerEl.querySelector('#local-practice-video')?.addEventListener('change', (e) => {
    pendingLocalVideoFile = e.target.files?.[0] || null;
    rerender();
  });

  async function launchPrivateLocalPractice(catchyOnly = false) {
    if (!pendingLocalAudioFile) {
      toast('Choose a local audio file (.mp3 / .ogg / .wav) to practice privately!');
      return;
    }
    uiState.localBusy = true;
    uiState.localStatus = 'Auto-wiring 5-tier LUMI piano chords locally in your browser (zero upload)...';
    rerender();
    try {
      const title = uiState.localTitle.trim() || pendingLocalAudioFile.name.replace(/\.[^.]+$/, '');
      const prebaked = await prebakeAudioFileInBrowser(pendingLocalAudioFile, {
        title,
        lyricsText: uiState.localLyrics,
      });
      const audioBlobUrl = URL.createObjectURL(pendingLocalAudioFile);
      activeBlobUrls.push(audioBlobUrl);
      const videoBlobUrl = pendingLocalVideoFile ? URL.createObjectURL(pendingLocalVideoFile) : '';
      if (videoBlobUrl) activeBlobUrls.push(videoBlobUrl);

      const localSong = buildLocalPlayableSong({
        title,
        artist: 'My Device (Private)',
        prebaked,
        audioBlobUrl,
        videoBlobUrl,
        isLocalPrivate: true,
      });
      uiState.localStatus = `✓ Ready! Playing "${title}" privately on your LUMI Keys (never uploaded).`;
      onPlayDynamicSong?.(localSong, { catchyOnly });
    } catch (err) {
      uiState.localStatus = `Could not decode local audio: ${err?.message || 'try MP3/WAV/OGG'}`;
      toast(uiState.localStatus);
    } finally {
      uiState.localBusy = false;
      rerender();
    }
  }

  containerEl.querySelector('#btn-local-prebake-play')?.addEventListener('click', () => launchPrivateLocalPractice(false));
  containerEl.querySelector('#btn-local-prebake-catchy')?.addEventListener('click', () => launchPrivateLocalPractice(true));
}

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
