import { PIANIST_RANKS, VENUES } from './game/constants.js';
import { createSaveStore } from './game/progression.js';
import { createPlaySession } from './game/playEngine.js';
import { createSetlistController } from './game/setlist.js';
import { KEYBOARD_PROFILES, foldNoteIntoWindow, midiToNoteName } from './midi/keyMapper.js';
import { createLumiTransport } from './midi/lumiBridge.js';
import { createPianoEngine } from './audio/pianoEngine.js';
import { createMetronome } from './audio/metronome.js';
import { createMicListener } from './audio/micListener.js';
import { createCameraCoach } from './coach/cameraCoach.js';
import { createPressStudyTracker } from './coach/pressAnalyzer.js';
import { BELIEVE_LESSONS, getBelieveLessonSongAndChart } from './game/believeLessons.js';
import { createWaterfallRenderer } from './ui/waterfallCanvas.js';
import { createLyricsBandView } from './ui/lyricsBand.js';
import { createSectionLoopMapView } from './ui/sectionLoopMap.js';
import { renderBelieveAcademyView } from './ui/believeAcademyView.js';
import { renderSongWheel } from './ui/songWheel.js';
import { renderSongFicheModal } from './ui/songFiche.js';
import { renderResultsCoachView } from './ui/resultsCoachView.js';
import { renderStudioShopView } from './ui/studioShopView.js';
import {
  renderCreatorStudioView,
  setCreatorStudioSubTab,
  focusCreatorArtist,
  searchGithubInCreatorStudio,
  getOrCreateCreatorAccountId,
} from './ui/creatorStudioView.js';
import {
  renderJamRoomView,
  pushJamFeedItem,
  recordJamPeerNote,
  prefillJamSong,
} from './ui/jamRoomView.js';
import { renderTeacherAirbnbView } from './ui/teacherAirbnbView.js';
import { renderDocsView } from './ui/docsView.js';
import { createJamClient, assignSplitHandRole } from './jam/jamClient.js';
import { UI_ART, ALBUM_BANNER_ART, VENUE_BACKDROP_ART } from './ui/artManifest.js';
import { adaptCommunitySongToShiosaki } from './creator/browserPrebaker.js';
import {
  listCommunitySongs,
  checkSingleSongOrderStatus,
  checkSubscriberOrderStatus,
  recordCommunityPlay,
  resolveUniversalShareCode,
  createSongCollection,
  setFollowArtist,
  listMySocialConnections,
  listReleaseNotifications,
  ackReleaseNotifications,
  sanitizeDirectTipUrl,
  sanitizeTeacherBookingUrl,
  isIosAppStoreBuild,
} from './creator/communityApi.js';
import {
  renderQrCodeSvg,
  sanitizeCustomQrDataUrl,
} from './creator/qrCodeSvg.js';
import {
  checkPinnedGithubAlbumsForNewTracks,
  inspectCustomGithubRepo,
  loadGithubAlbumManifest,
  parseGithubRepoSpec,
} from './creator/githubCatalogSearch.js';
import {
  saveSongOffline,
  downloadSongsBatchOffline,
  listOfflineSongs,
  getOfflineSongHydrated,
  exportDlcPackJson,
  parseImportedDlcPackJson,
} from './creator/offlineVault.js';

const saveStore = createSaveStore();
let activeSlotId = 1;
let saveState = saveStore.loadSlot(activeSlotId);

let catalog = { totalSongs: 0, albums: [], songs: [], featuredSongId: null };
let baseCatalogSongs = [];
let baseCatalogAlbums = [];
let communityCatalogSongs = [];
let offlineCatalogSongs = [];
let offlineSavedIds = new Set();
let followingHandles = new Set();
let friendHandles = new Set();
const sharedCollectionsByAlbum = new Map(); // albumName -> songIds[]
const dynamicSongsById = new Map();
let activeView = 'home';
let activeAlbum = 'Chinese';
let selectedSongId = 'zh-wo-de-beijing-chulian-my-first-love-in-beijing';
const setlist = createSetlistController(20);

const PREFS_KEY = 'shiosaki_keys_prefs_v1';
function loadSavedPrefs() {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(PREFS_KEY) : null;
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}
function persistPrefs(opts) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PREFS_KEY, JSON.stringify({
        tier: opts.tier,
        dynamicDifficulty: opts.dynamicDifficulty,
        playMode: opts.playMode,
        colorMode: opts.colorMode,
        waitMode: opts.waitMode,
        infiniteRepeat: opts.infiniteRepeat,
      }));
    }
  } catch { /* ignore */ }
}

const TIER_LABELS = {
  1: 'T1 · SONG CHORDS (EASY)',
  2: 'T2 · 2-HAND SONG PIANO',
  3: 'T3 · VOCAL MELODY + CHORDS',
  4: 'T4 · CONCERT PIANO',
  5: 'T5 · MASTER PIANO',
};

function formatTierLabel(tier) {
  const t = Math.max(1, Math.min(5, Number(tier) || 1));
  return TIER_LABELS[t] || TIER_LABELS[1];
}

const savedPrefs = loadSavedPrefs();
let practiceOpts = {
  playMode: savedPrefs.playMode || 'color_follow',
  colorMode: savedPrefs.colorMode || 'rainbow',
  tier: Math.max(1, Math.min(5, Number(savedPrefs.tier) || 1)),
  handMode: 'both',
  speed: 1.0,
  waitMode: Boolean(savedPrefs.waitMode ?? false),
  dynamicDifficulty: Boolean(savedPrefs.dynamicDifficulty ?? false), // LOCKED by default — NEVER switches to Auto Ramp on its own!
  infiniteRepeat: Boolean(savedPrefs.infiniteRepeat ?? true), // Infinite back-to-back repeat ON by default for Believe lessons!
  believePlaylistLoop: false,
  smartPianoBlend: true,
  catchyOnly: false,
};

const pianoEngine = createPianoEngine();
pianoEngine.setVoice(saveState.activeVoiceId);
const metronome = createMetronome();
const pressStudy = createPressStudyTracker();

metronome.onBeat(({ beatInBar, isDownbeat }) => {
  const mBtn = document.getElementById('toggle-metronome');
  if (!mBtn) return;
  mBtn.textContent = `🥁 Metronome: ${beatInBar}`;
  if (isDownbeat) {
    mBtn.classList.add('metro-pulse');
    setTimeout(() => mBtn.classList.remove('metro-pulse'), 140);
  }
});

const lumiTransport = createLumiTransport();
const micListener = createMicListener({ onNoteEvent: (evt) => handleMusicalInput(evt) });

let previewAudio = null;
let currentSongMeta = null;
let currentChart = null;
let currentLyrics = null;
let playSession = null;
let paused = false;
let rafId = null;
let lastFrameMs = 0;
let startLoadToken = 0;
let lastSweepStreak = 0;
let lastLoopWrapCount = 0;
let infiniteRepeatLap = 1;
let activeLoopSection = null;
let activeCatchyOnly = false;
let patternCardDismissed = false;
let lastPatternCardKey = '';
const activeInputNotes = new Set();
let lastCameraMetrics = null;
let waterfallRenderer = null;
let lyricsView = null;
let sectionLoopMap = null;
let cameraCoach = null;
let lastJamScoreTickMs = 0;

const jamClient = createJamClient();

function renderJamStageStrip() {
  const strip = document.getElementById('jam-stage-strip');
  if (!strip) return;
  const st = jamClient.getState();
  if (!st.connected || !st.roomCode) {
    strip.classList.add('hidden');
    return;
  }
  strip.classList.remove('hidden');
  const peersHtml = (st.peers || [])
    .map((p) => {
      const isMe = p.peerId === st.peerId;
      return `<span class="jam-strip-peer ${isMe ? 'is-me' : ''}">${p.hasLumi ? '🎹' : '⌨️'} ${esc(p.name || 'Anon')}${isMe ? ' (You)' : ''} · ${esc(p.role || 'both')}${typeof p.score === 'number' ? ` · ★${p.score}` : ''}</span>`;
    })
    .join('');

  strip.innerHTML = `
    <div class="jam-strip-left">
      <span class="code-chip">${esc(st.roomCode)}</span>
      <span class="jam-strip-net">${st.transport === 'webrtc' ? '⚡ P2P' : '🌐 Relay'}</span>
      <div class="jam-strip-peers">${peersHtml}</div>
    </div>
    <div class="jam-strip-actions">
      <button class="btn-ghost btn-sm" data-strip-cheer="🔥 FIRE!">🔥</button>
      <button class="btn-ghost btn-sm" data-strip-cheer="👏 ENCORE!">👏</button>
      <button class="btn-ghost btn-sm" data-strip-cheer="🤝 NICE DUET!">🤝</button>
      <button class="btn-ghost btn-sm" id="btn-strip-leave-jam">✕ Leave Jam</button>
    </div>
  `;
  strip.querySelectorAll('[data-strip-cheer]').forEach((b) => {
    b.addEventListener('click', () => {
      jamClient.sendCheer(b.dataset.stripCheer);
      pushJamFeedItem(`You cheered: ${b.dataset.stripCheer}`);
      showToast(b.dataset.stripCheer);
    });
  });
  strip.querySelector('#btn-strip-leave-jam')?.addEventListener('click', () => {
    jamClient.disconnect();
    renderJamStageStrip();
    if (activeView === 'jam') renderJamRooms();
    showToast('Left Live Jam Room.');
  });
}

jamClient.on('open', ({ roomCode }) => {
  pushJamFeedItem(`Connected to live room ${roomCode}`);
  renderJamStageStrip();
  if (activeView === 'jam') renderJamRooms();
});

jamClient.on('close', () => {
  pushJamFeedItem('Disconnected from jam room');
  renderJamStageStrip();
  if (activeView === 'jam') renderJamRooms();
});

jamClient.on('room_state', (msg) => {
  const st = jamClient.getState();
  if (st.mode === 'coop_split' && st.role === 'both' && Array.isArray(st.peers) && st.peers.length > 0) {
    const autoRole = assignSplitHandRole(st.peers, st.peerId);
    if (autoRole !== st.role) jamClient.sendSetRole(autoRole);
  }
  renderJamStageStrip();
  if (activeView === 'jam') renderJamRooms();
});

jamClient.on('note_on', (msg) => {
  const st = jamClient.getState();
  if (msg.fromPeerId && msg.fromPeerId === st.peerId) return;
  const midi = Number(msg.midi);
  if (!Number.isFinite(midi)) return;
  const vel = Math.max(40, Math.round((Number(msg.vel) || 96) * 0.72));
  pianoEngine.warmUp();
  pianoEngine.noteOn(midi, vel);
  const peerName = msg.fromName || 'Bandmate';
  waterfallRenderer?.spawnRemoteNote?.(midi, peerName, msg.role === 'L' ? '#38bdf8' : '#fbbf24');
  recordJamPeerNote(msg.fromPeerId || peerName, peerName, midi);
  pushJamFeedItem(`🎹 ${peerName} played ${midiToNoteName(midi)}`);
  if (activeView === 'jam') renderJamRooms();
});

jamClient.on('note_off', (msg) => {
  const st = jamClient.getState();
  if (msg.fromPeerId && msg.fromPeerId === st.peerId) return;
  const midi = Number(msg.midi);
  if (Number.isFinite(midi)) pianoEngine.noteOff(midi);
});

jamClient.on('sync_start', (msg) => {
  const st = jamClient.getState();
  const targetId = msg.songId || st.songId || catalog.featuredSongId || catalog.songs[0]?.id;
  const handMode = st.mode === 'coop_split' && (st.role === 'R' || st.role === 'L') ? st.role : 'both';
  pushJamFeedItem(`▶ Sync Launch: ${msg.songTitle || targetId} (${handMode})`);
  showToast('🎹 Live Jam Sync Launch: 3… 2… 1… GO!');
  const delay = Math.max(150, Math.min(2500, (Number(msg.startAtMs) || Date.now() + 900) - Date.now()));
  setTimeout(() => {
    if (targetId) startSong(targetId, { handMode, waitMode: false });
  }, Math.min(900, delay));
});

jamClient.on('cheer', (msg) => {
  const who = msg.fromName || 'Bandmate';
  const txt = `${who}: ${msg.text || '🔥'}`;
  pushJamFeedItem(`📣 ${txt}`);
  showToast(`📣 ${txt}`);
  if (activeView === 'jam') renderJamRooms();
});

jamClient.on('score_tick', () => {
  renderJamStageStrip();
  if (activeView === 'jam') renderJamRooms();
});

jamClient.on('p2p_song_complete', async (msg) => {
  try {
    const parsed = parseImportedDlcPackJson(msg.data);
    if (parsed.ok && parsed.songs.length > 0) {
      await downloadSongsBatchOffline(parsed.songs);
      await refreshOfflineVault();
      const title = parsed.meta?.title || parsed.songs[0].title;
      pushJamFeedItem(`📡 Received P2P song "${title}" (saved offline!)`);
      showToast(`📡 Bandmate beamed "${title}" P2P — saved to Offline Vault!`);
      if (activeView === 'jam') renderJamRooms();
    }
  } catch { /* ignore */ }
});

// QWERTY fallback keys for quick laptop testing (A..L -> C4..D5)
const QWERTY_MAP = {
  KeyA: 60, KeyW: 61, KeyS: 62, KeyE: 63, KeyD: 64, KeyF: 65, KeyT: 66,
  KeyG: 67, KeyY: 68, KeyH: 69, KeyU: 70, KeyJ: 71, KeyK: 72, KeyO: 73, KeyL: 74,
  KeyZ: 48, KeyX: 50, KeyC: 52, KeyV: 53, KeyB: 55, KeyN: 57, KeyM: 59,
};

function showToast(msg) {
  const el = document.getElementById('app-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), 3200);
}

function showAudioErrorBanner(msg) {
  const el = document.getElementById('audio-error-banner');
  if (!el) return;
  el.innerHTML = `<span>Audio note: ${esc(msg)}</span> <button class="btn-ghost btn-sm" id="btn-retry-audio">↻ Retry Audio</button>`;
  el.classList.remove('hidden');
  el.querySelector('#btn-retry-audio')?.addEventListener('click', async () => {
    el.classList.add('hidden');
    if (currentSongMeta && playSession) {
      pianoEngine.loadBacking(currentSongMeta.audioUrl);
      await pianoEngine.playBacking(playSession.getState().currentTime, practiceOpts.speed);
    }
  });
}

pianoEngine.onBackingError((msg) => {
  if (activeView === 'play') showAudioErrorBanner(msg);
});

function releaseAllHeldNotes() {
  for (const m of Array.from(activeInputNotes)) {
    pianoEngine.noteOff(m);
    if (playSession) playSession.handleNoteOff(m);
  }
  activeInputNotes.clear();
}

function stopPreviewAudio() {
  if (previewAudio) {
    try { previewAudio.pause(); } catch { /* ignore */ }
    previewAudio = null;
  }
}

function playSongPreview(song) {
  stopPreviewAudio();
  if (!song?.audioUrl) return;
  try {
    const a = new Audio(song.audioUrl);
    a.volume = 0.45;
    a.loop = true;
    a.onloadedmetadata = () => {
      if (a.duration > 20) a.currentTime = 12;
    };
    a.onerror = () => {};
    a.play().catch(() => {});
    previewAudio = a;
  } catch {
    // ignore autoplay block
  }
}

function getActiveVenue() {
  return VENUES.find((v) => v.id === saveState.activeVenueId) || VENUES[0];
}

function updateAmbientBackdrop() {
  const bg = document.getElementById('ambient-world-bg');
  if (!bg) return;
  const url = VENUE_BACKDROP_ART[saveState.activeVenueId] || UI_ART.bgListeningBar;
  bg.style.backgroundImage = `url("${url}")`;
}

function updateTopBar() {
  document.getElementById('top-stars').textContent = `★ ${saveState.stars}`;
  const status = lumiTransport.getStatus();
  waterfallRenderer?.setLumiHardwareState({
    connected: status.connected,
    rgbReady: status.perKeyRgbState === 'ready',
  });
  const pill = document.getElementById('btn-lumi-status');
  const label = document.getElementById('lumi-label');
  if (status.connected) {
    pill.classList.add('connected');
    if (status.isLumi) {
      const rgbTag =
        status.perKeyRgbState === 'ready' ? ' · Per-Key RGB LIVE ✓' :
        status.perKeyRgbState === 'probing' ? ' · Activating Per-Key RGB...' :
        ' · USB Connected';
      label.textContent = `${status.profile?.name || 'LUMI Keys'}${rgbTag}`;
    } else {
      label.textContent = `MIDI Connected · ${status.deviceName}`;
    }
  } else {
    pill.classList.remove('connected');
    label.textContent = 'Connect LUMI Keys (USB)';
  }

  document.querySelectorAll('.nav-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.view === activeView);
  });
}

function switchView(viewName) {
  if (activeView === 'play' && viewName !== 'play') {
    stopPlayLoop();
  }
  if (viewName !== 'wheel') {
    stopPreviewAudio();
  }
  activeView = viewName;
  document.body.classList.toggle('playing-mode', viewName === 'play');
  if (viewName !== 'play') document.body.classList.remove('christmas-mode');
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  document.getElementById(`view-${viewName}`)?.classList.add('active');
  updateTopBar();
  if (viewName === 'play') {
    requestAnimationFrame(() => waterfallRenderer?.resize());
  }

  if (viewName === 'home') renderHome();
  if (viewName === 'believe') renderBelieveAcademy();
  if (viewName === 'wheel') renderWheel();
  if (viewName === 'jam') renderJamRooms();
  if (viewName === 'teachers') renderTeacherStudios();
  if (viewName === 'creator') renderCreatorStudio();
  if (viewName === 'docs') renderDocs();
  if (viewName === 'studio') renderStudio();
}

function runCoachPrescription(rx) {
  if (!rx) return;
  metronome.setEnabled(Boolean(rx.metronome));
  startBelieveLesson(rx.lessonId || 'believe-cinema-hack', {
    handMode: rx.handMode || 'R',
    tier: rx.tier || 1,
    speed: rx.speed || 0.85,
    waitMode: Boolean(rx.waitMode),
    dynamicDifficulty: false,
  });
  showToast(`🎯 Targeted Drill launched (${rx.metronome ? 'Metronome ON · ' : ''}${Math.round((rx.speed || 1) * 100)}% speed)!`);
}

function renderBelieveAcademy() {
  renderBelieveAcademyView(document.getElementById('view-believe'), {
    diagnosis: pressStudy.getDiagnosis(),
    infiniteRepeat: practiceOpts.infiniteRepeat,
    playlistLoop: practiceOpts.believePlaylistLoop,
    onToggleInfiniteRepeat: () => {
      practiceOpts.infiniteRepeat = !practiceOpts.infiniteRepeat;
      if (!practiceOpts.infiniteRepeat) practiceOpts.believePlaylistLoop = false;
      persistPrefs(practiceOpts);
      showToast(practiceOpts.infiniteRepeat ? '🔁 Infinite Repeat ON — lessons & songs loop back-to-back!' : '🔁 Infinite Repeat OFF');
      renderBelieveAcademy();
    },
    onStartPlaylistLoop: () => {
      practiceOpts.infiniteRepeat = true;
      practiceOpts.believePlaylistLoop = true;
      persistPrefs(practiceOpts);
      infiniteRepeatLap = 1;
      startBelieveLesson(BELIEVE_LESSONS[0].id, {
        handMode: 'R',
        tier: 1,
        waitMode: true,
        dynamicDifficulty: false,
      });
      showToast('♾️ Endless Believe Academy Playlist ON — cycling all 5 lessons back-to-back!');
    },
    onStartLesson: (lessonId, handMode) => {
      practiceOpts.believePlaylistLoop = false;
      infiniteRepeatLap = 1;
      startBelieveLesson(lessonId, {
        handMode: handMode || 'R',
        tier: handMode === 'both' ? 2 : 1,
        waitMode: true,
        dynamicDifficulty: false,
      });
    },
    onRunPrescription: (rx) => runCoachPrescription(rx),
    onResetStudy: () => {
      pressStudy.clear();
      showToast('Press study reset — play a song or lesson to gather fresh diagnostics!');
      renderBelieveAcademy();
    },
  });
}

function renderStagePatternCard(currentTime = 0) {
  const el = document.getElementById('stage-pattern-card');
  if (!el) return;

  if (patternCardDismissed || activeView !== 'play' || !currentSongMeta) {
    el.classList.add('hidden');
    return;
  }

  const bpm = Math.max(55, Number(currentChart?.bpm || currentSongMeta?.bpm) || 96);
  const beatIdx = Math.max(0, Math.floor((currentTime * bpm) / 60));

  // Case 1: Believe Academy Lesson -> show its curated Fabrice-style pattern cards with live step highlight!
  if (currentSongMeta.isBelieveLesson && Array.isArray(currentSongMeta.patternCards)) {
    const activeStep = beatIdx % 4;
    const key = `believe:${currentSongMeta.id}:${practiceOpts.handMode}:${activeStep}`;
    if (key === lastPatternCardKey) return;
    lastPatternCardKey = key;

    el.innerHTML = `
      <div class="spc-head">
        <span class="spc-eyebrow">🎓 BELIEVE PATTERN · FOLLOW THE NUMBERS</span>
        <button class="spc-close" id="spc-close" title="Hide pattern card">✕</button>
      </div>
      ${currentSongMeta.patternCards.map((pc, cardIdx) => {
        const tokens = pc.pattern.split(/\s*[-→·]\s*/).filter(Boolean);
        const isArrow = pc.pattern.includes('→');
        return `
          <div class="spc-pill">
            <div class="spc-pill-sub">${esc(pc.label)}</div>
            <div class="spc-pill-row">
              <div class="spc-steps">
                ${tokens.map((tok, ti) => {
                  const isLit = cardIdx === 0 ? ti === activeStep % tokens.length : isArrow && ti === Math.floor(beatIdx / 4) % tokens.length;
                  return `${ti > 0 ? `<span class="spc-dash">${isArrow ? '→' : '-'}</span>` : ''}<span class="spc-step${isLit ? ' active' : ''}">${esc(tok)}</span>`;
                }).join('')}
              </div>
              <span class="spc-mult">${esc(pc.mult)}</span>
            </div>
          </div>
        `;
      }).join('')}
      <div class="spc-quick-hands">
        <button class="spc-hand-btn${practiceOpts.handMode === 'R' ? ' active' : ''}" data-spc-hand="R">👉 RH</button>
        <button class="spc-hand-btn${practiceOpts.handMode === 'L' ? ' active' : ''}" data-spc-hand="L">👈 LH</button>
        <button class="spc-hand-btn${practiceOpts.handMode === 'both' ? ' active' : ''}" data-spc-hand="both">👐 2H</button>
      </div>
    `;
    el.classList.remove('hidden');
    wirePatternCardButtons(el);
    return;
  }

  // Case 2: Any song — show when looping a section OR when playing inside the song's Catchiest Hook!
  const hookSec = sectionLoopMap?.getCatchiestHook?.() || null;
  const inHookNow = Boolean(hookSec && currentTime >= hookSec.startSec && currentTime < hookSec.endSec);
  const targetSec = activeLoopSection || (inHookNow ? hookSec : null);

  if (!targetSec || !targetSec.hookPattern || !targetSec.hookPattern.fingerSteps?.length) {
    el.classList.add('hidden');
    lastPatternCardKey = '';
    return;
  }

  const hp = targetSec.hookPattern;
  const activeStep = beatIdx % hp.fingerSteps.length;
  const key = `sec:${targetSec.id}:${practiceOpts.handMode}:${activeStep}`;
  if (key === lastPatternCardKey) return;
  lastPatternCardKey = key;

  const badgeTitle = targetSec.isCatchiestHook
    ? `⭐ CATCHIEST HOOK · ${targetSec.label.toUpperCase()}`
    : `🔁 LOOP PATTERN · ${targetSec.label.toUpperCase()}`;

  el.innerHTML = `
    <div class="spc-head">
      <span class="spc-eyebrow">${esc(badgeTitle)}</span>
      <button class="spc-close" id="spc-close" title="Hide pattern card">✕</button>
    </div>
    <div class="spc-pill">
      <div class="spc-pill-sub">Right Hand Riff · Keys (${esc(hp.anchorKeysLabel)})</div>
      <div class="spc-pill-row">
        <div class="spc-steps">
          ${hp.fingerSteps.map((step, i) => `${i > 0 ? '<span class="spc-dash">-</span>' : ''}<span class="spc-step${i === activeStep ? ' active' : ''}">${esc(step)}</span>`).join('')}
        </div>
        <span class="spc-mult">×${hp.repeats}</span>
      </div>
      <div class="spc-notes-line">${esc(hp.noteSteps.join('  -  '))}</div>
    </div>
    ${hp.secondFingerSteps?.length ? `
      <div class="spc-pill">
        <div class="spc-pill-sub">Hook Answer Phrase</div>
        <div class="spc-pill-row">
          <div class="spc-steps">
            ${hp.secondFingerSteps.map((step, i) => `${i > 0 ? '<span class="spc-dash">-</span>' : ''}<span class="spc-step">${esc(step)}</span>`).join('')}
          </div>
          <span class="spc-mult">×2</span>
        </div>
        <div class="spc-notes-line">${esc(hp.secondNoteSteps.join('  -  '))}</div>
      </div>
    ` : ''}
    ${hp.bassWalk?.length ? `
      <div class="spc-bass-pill">
        <span>👈 Left Hand Bass</span>
        <strong>${esc(hp.bassWalk.join(' → '))}</strong>
      </div>
    ` : ''}
    <div class="spc-quick-hands">
      <button class="spc-hand-btn${practiceOpts.handMode === 'R' ? ' active' : ''}" data-spc-hand="R">👉 RH</button>
      <button class="spc-hand-btn${practiceOpts.handMode === 'L' ? ' active' : ''}" data-spc-hand="L">👈 LH</button>
      <button class="spc-hand-btn${practiceOpts.handMode === 'both' ? ' active' : ''}" data-spc-hand="both">👐 2H</button>
    </div>
  `;
  el.classList.remove('hidden');
  wirePatternCardButtons(el);
}

function seekStageVideoTo(sec) {
  const bgVideo = document.getElementById('stage-bg-video');
  if (!bgVideo || !bgVideo.src) return;
  const applySeek = () => {
    if (bgVideo.duration && Number.isFinite(bgVideo.duration) && bgVideo.duration > 30) {
      try { bgVideo.currentTime = sec % bgVideo.duration; } catch { /* ignore */ }
    }
  };
  if (bgVideo.readyState >= 1) {
    applySeek();
  } else {
    bgVideo.addEventListener('loadedmetadata', () => {
      if (activeLoopSection && Math.abs(activeLoopSection.startSec - sec) < 0.05) {
        applySeek();
      }
    }, { once: true });
  }
}

function enterCatchyOnly({ skipBackingPlay = false, silentToast = false } = {}) {
  if (!playSession || !sectionLoopMap) return null;
  const hook = sectionLoopMap.getCatchiestHook();
  if (!hook) return null;

  activeCatchyOnly = true;
  practiceOpts.catchyOnly = true;
  activeLoopSection = hook;
  patternCardDismissed = false;
  lastPatternCardKey = '';

  sectionLoopMap.setCatchyOnly(true);
  sectionLoopMap.setActiveLoop(hook.id);
  playSession.setAbLoop({ startSec: hook.startSec, endSec: hook.endSec });
  lastLoopWrapCount = playSession.getState().loopWrapCount || 0;

  seekStageVideoTo(hook.startSec);
  if (!skipBackingPlay && !currentSongMeta?.isBelieveLesson && !playSession.getState().waitMode && !paused) {
    pianoEngine.playBacking(hook.startSec, practiceOpts.speed).catch(() => {});
  }

  renderStagePatternCard(hook.startSec);
  sectionLoopMap.updatePlayhead(hook.startSec);
  const progEl = document.getElementById('play-progress');
  if (progEl) progEl.style.width = '0.0%';
  syncPlayHudButtons(practiceOpts);

  if (!silentToast) {
    showToast(`⭐ Catchy Part Only ON — looping ${hook.label} (${hook.timeRange}) infinitely!`);
  }
  return hook;
}

function exitCatchyOnly({ silentToast = false } = {}) {
  activeCatchyOnly = false;
  practiceOpts.catchyOnly = false;
  activeLoopSection = null;
  lastPatternCardKey = '';
  sectionLoopMap?.setCatchyOnly(false);
  sectionLoopMap?.setActiveLoop(null);
  if (playSession) {
    playSession.setAbLoop(null);
    renderStagePatternCard(playSession.getState().currentTime);
  }
  syncPlayHudButtons(practiceOpts);
  if (!silentToast) {
    showToast('🗺️ Exited Catchy Part Only — playing full song!');
  }
}

function ensureSectionLoopMap() {
  if (sectionLoopMap) return sectionLoopMap;
  sectionLoopMap = createSectionLoopMapView(document.getElementById('section-loop-map'), {
    onSelectLoop: async (sec) => {
      if (!playSession) return;
      activeLoopSection = sec;
      patternCardDismissed = false;
      lastPatternCardKey = '';
      playSession.setAbLoop({ startSec: sec.startSec, endSec: sec.endSec });
      lastLoopWrapCount = playSession.getState().loopWrapCount || 0;
      seekStageVideoTo(sec.startSec);
      if (!currentSongMeta?.isBelieveLesson && !playSession.getState().waitMode && !paused) {
        await pianoEngine.playBacking(sec.startSec, practiceOpts.speed);
      }
      renderStagePatternCard(sec.startSec);
      showToast(`🔁 Looping ${sec.isCatchiestHook ? '⭐ Catchiest Hook: ' : ''}${sec.label} (${sec.timeRange}) — learn the pattern!`);
    },
    onClearLoop: () => {
      if (!playSession) return;
      activeCatchyOnly = false;
      practiceOpts.catchyOnly = false;
      activeLoopSection = null;
      lastPatternCardKey = '';
      playSession.setAbLoop(null);
      syncPlayHudButtons(practiceOpts);
      renderStagePatternCard(playSession.getState().currentTime);
      showToast('Exited loop — playing full song!');
    },
  });
  return sectionLoopMap;
}

function wirePatternCardButtons(el) {
  el.querySelector('#spc-close')?.addEventListener('click', () => {
    patternCardDismissed = true;
    el.classList.add('hidden');
  });
  el.querySelectorAll('[data-spc-hand]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.spcHand;
      if (!next || next === practiceOpts.handMode) return;
      practiceOpts.handMode = next;
      persistPrefs(practiceOpts);
      const keepLoop = activeLoopSection;
      if (currentSongMeta?.isBelieveLesson) {
        startBelieveLesson(currentSongMeta.id, { handMode: next, tier: next === 'both' ? Math.max(2, practiceOpts.tier) : 1 });
      } else if (currentSongMeta) {
        startSong(currentSongMeta.id, {
          handMode: next,
          catchyOnly: activeCatchyOnly,
          abLoop: !activeCatchyOnly && keepLoop ? { startSec: keepLoop.startSec, endSec: keepLoop.endSec } : null,
        });
      }
      showToast(next === 'R' ? '👉 Right Hand Only — nail the catchy hook!' : next === 'L' ? '👈 Left Hand Only — lock in the bass walk!' : '👐 Both Hands Together!');
    });
  });
}

async function startBelieveLesson(lessonId, extraOpts = {}) {
  const { songMeta, chart } = getBelieveLessonSongAndChart(lessonId);
  stopPlayLoop();
  stopPreviewAudio();
  lastCameraMetrics = null;
  lastSweepStreak = 0;

  currentSongMeta = songMeta;
  currentChart = chart;
  currentLyrics = songMeta.inlineLyrics || null;

  const mergedOpts = { ...practiceOpts, ...extraOpts };
  practiceOpts.handMode = mergedOpts.handMode;
  practiceOpts.tier = mergedOpts.tier;
  practiceOpts.waitMode = Boolean(mergedOpts.waitMode);
  practiceOpts.speed = mergedOpts.speed || 1.0;

  playSession = createPlaySession(currentChart, mergedOpts);
  paused = false;
  activeLoopSection = null;
  activeCatchyOnly = false;
  practiceOpts.catchyOnly = false;
  patternCardDismissed = false;
  lastPatternCardKey = '';
  metronome.reset();

  switchView('play');
  document.getElementById('hud-song-title').textContent = `🎓 ${songMeta.title}`;
  document.getElementById('hud-song-sub').textContent = `${songMeta.titleNative} · ${songMeta.bpm} BPM · ${songMeta.key}`;
  syncPlayHudButtons(mergedOpts);

  const canvas = document.getElementById('waterfall-canvas');
  const bgVideo = document.getElementById('stage-bg-video');
  const venue = getActiveVenue();
  const hasRealVideo = Boolean(songMeta.videoUrl);
  document.body.classList.remove('christmas-mode');
  if (bgVideo) {
    if (hasRealVideo) {
      bgVideo.poster = songMeta.coverUrl || '';
      bgVideo.src = songMeta.videoUrl;
      bgVideo.currentTime = 0;
      bgVideo.playbackRate = mergedOpts.speed || 1.0;
      bgVideo.classList.remove('hidden');
      bgVideo.play().catch(() => {});
    } else {
      try { bgVideo.pause(); } catch { /* ignore */ }
      bgVideo.removeAttribute('src');
      bgVideo.classList.add('hidden');
    }
  }

  const rendererOpts = {
    profile: lumiTransport.getStatus().profile || KEYBOARD_PROFILES.lumi48,
    playMode: mergedOpts.playMode,
    colorMode: mergedOpts.colorMode,
    venue,
    songCoverUrl: songMeta.coverUrl,
    clipFrames: [],
    hasActiveVideo: hasRealVideo,
    isChristmas: false,
    bpm: songMeta.bpm,
  };
  if (!waterfallRenderer) {
    waterfallRenderer = createWaterfallRenderer(canvas, {
      ...rendererOpts,
      onPointerNote: (evt) => handleMusicalInput(evt),
    });
    window.addEventListener('resize', () => waterfallRenderer?.resize());
  } else {
    waterfallRenderer.setOptions(rendererOpts);
  }
  waterfallRenderer.setLumiHardwareState({
    connected: lumiTransport.getStatus().connected,
    rgbReady: lumiTransport.getStatus().perKeyRgbState === 'ready',
  });
  waterfallRenderer.setLastPressedLabel('');
  waterfallRenderer.resize();

  if (!lyricsView) {
    lyricsView = createLyricsBandView(document.getElementById('lyrics-band'));
  }
  ensureSectionLoopMap();
  lastLoopWrapCount = 0;
  sectionLoopMap.setSong(currentChart, { isOperaBoss: false });
  renderStagePatternCard(0);

  pianoEngine.warmUp();
  pianoEngine.setVoice(saveState.activeVoiceId);
  pianoEngine.pauseBacking();
  lumiTransport.configureForColorFollow();
  lastFrameMs = performance.now();
  rafId = requestAnimationFrame(playLoop);
}

function renderHome() {
  const el = document.getElementById('view-home');
  const featured =
    catalog.songs.find((s) => s.id === catalog.featuredSongId) ||
    catalog.songs.find((s) => s.album === 'Chinese') ||
    catalog.songs[0];
  const rank = PIANIST_RANKS[saveState.rankIndex] || PIANIST_RANKS[0];
  const lumi = lumiTransport.getStatus();
  const chineseCount = catalog.songs.filter((s) => s.album === 'Chinese').length;
  const xmasCount = catalog.songs.filter((s) => s.album === 'Christmas Classics').length;
  const operaCount = catalog.songs.filter((s) => s.isOperaBoss).length;
  const petAlbumName = catalog.albums.includes('Shiosaki Pet') ? 'Shiosaki Pet' : 'Shiosaki OST';
  const petCount = catalog.songs.filter((s) => s.album === 'Shiosaki Pet' || s.album === 'Shiosaki OST').length;
  const wheelNavBtn = document.querySelector('.nav-btn[data-view="wheel"]');
  if (wheelNavBtn) wheelNavBtn.textContent = `Song Wheel (${catalog.totalSongs})`;

  el.innerHTML = `
    <div class="home-hero" style="--hero-art: url('${esc(UI_ART.heroPianoTide)}')">
      <div class="home-hero-copy">
        <div class="hero-eyebrow">${lumi.connected ? '✓ DUAL 48-KEY LUMI READY · 100% FREE · MIT OPEN ENGINE' : '100% FREE IN-BROWSER · ZERO DOWNLOADS · MIT OPEN ENGINE'}</div>
        <h1>Follow the Glowing Keys.<br/>Master Every Song.</h1>
        <p>
          Plug in your <strong>ROLI LUMI Keys</strong> (or use laptop keys) to play <strong>${catalog.totalSongs} free songs</strong>,
          <strong>engineer your own songs and synced lyrics with AI for $0</strong>, upload tracks or GitHub albums in one click,
          jam live with friends, or learn with teachers.
        </p>
        <div class="hero-cta-row">
          <button class="btn-gold btn-lg" id="home-play-catchy">⭐ Play Catchy Part</button>
          <button class="btn-secondary btn-lg" id="home-watch-video">🎬 Watch How It Works</button>
          <button class="btn-secondary btn-lg" id="home-upload-song">✨ Upload Your Song Free</button>
          <button class="btn-secondary btn-lg" id="home-open-docs">📖 AI &amp; Creator Docs</button>
        </div>

        <div class="home-code-bar">
          <span class="home-code-label">🔑 Quick Open:</span>
          <input type="text" id="home-code-input" class="creator-input" placeholder="Paste Share Code (DAWG-S/P/A), @artist, or github.com/owner/repo" />
          <button class="btn-secondary btn-sm" id="btn-home-load-code">Open</button>
        </div>

        <div class="hero-feature-pills">
          <span class="feature-pill">Rank: ${esc(rank.name)}</span>
          <span class="hero-meta-sep">·</span>
          <span class="feature-pill">★ ${saveState.stars} Stars</span>
          <span class="hero-meta-sep">·</span>
          <span class="feature-pill">👑 ${saveState.operaBossSeals.length}/${operaCount} Opera Seals</span>
          <span class="hero-meta-sep">·</span>
          <span class="feature-pill">💾 ${offlineCatalogSongs.length} Saved</span>
          <span class="hero-meta-sep">·</span>
          <span class="feature-pill">100% Free MIT Open Engine</span>
        </div>
      </div>

      ${featured ? `
        <div class="featured-card">
          <div class="featured-media-wrap">
            <img src="${esc(featured.coverUrl || UI_ART.albumChineseLantern)}" alt="${esc(featured.title)}" />
          </div>
          <div class="featured-body">
            <div class="featured-label">🏮 FEATURED STARTER · LUMI RAINBOW COLOR-FOLLOW</div>
            <div class="featured-title">${esc(featured.title)}</div>
            <div class="featured-native">${esc(featured.titleNative)}</div>
            <div class="spotlight-meta">
              <span>${Math.round(featured.bpm)} BPM</span> · <span>${esc(featured.key)}</span> · <span>Synced Hanzi &amp; Pinyin</span>
            </div>
          </div>
        </div>
      ` : ''}
    </div>

    <section class="home-video-showcase" id="home-video-showcase" aria-label="How Shiosaki Keys Works Video">
      <div class="home-video-frame">
        <video
          id="home-how-it-works-video"
          controls
          playsinline
          preload="metadata"
          poster="/video/how-it-works-poster.jpg?v=2"
          src="/video/how-it-works.mp4?v=2"
        ></video>
      </div>
      <div class="home-video-copy">
        <div class="modal-eyebrow">🎬 60-SECOND WALKTHROUGH · 100% FREE MIT OPEN ENGINE</div>
        <h2>How Shiosaki Keys Works</h2>
        <p>See how anyone or any AI turns songs and lyrics into playable glowing-key piano games for $0 with zero downloads.</p>
        <ol class="home-video-steps">
          <li><strong>Plug In &amp; Play:</strong> Connect ROLI LUMI Keys or use laptop keys to play 172 songs immediately.</li>
          <li><strong>Engineer &amp; Upload Free:</strong> Drop an original song + lyrics in browser, or hand <code>/docs/</code> to ChatGPT, Claude, Gemini, or Codex.</li>
          <li><strong>Own &amp; Jam Live:</strong> Host GitHub albums forever, keep 100% of PayPal/Zelle QR tips, and jam two-hand duets live.</li>
        </ol>
        <div class="docs-action-row">
          <button class="btn-gold btn-sm" id="home-vid-upload">✨ Upload Your Song Free</button>
          <button class="btn-secondary btn-sm" id="home-vid-docs">📖 Open AI Docs</button>
        </div>
      </div>
    </section>

    <div class="quick-albums-grid">
      <button class="quick-album-card poster-card" data-jump-album="Christmas Classics">
        <img class="poster-thumb" src="${esc(ALBUM_BANNER_ART['Christmas Classics'])}" alt="Christmas Classics" loading="lazy" />
        <div class="poster-body">
          <h3>🎄 Christmas Classics (${xmasCount})</h3>
          <p>Jingle Bells, Silent Night, O Holy Night &amp; snowy classics</p>
        </div>
      </button>
      <button class="quick-album-card poster-card" data-jump-album="Chinese">
        <img class="poster-thumb" src="${esc(ALBUM_BANNER_ART.Chinese)}" alt="Chinese Songs" loading="lazy" />
        <div class="poster-body">
          <h3>🏮 Chinese Songs (${chineseCount})</h3>
          <p>Beijing First Love, Starlight &amp; Song Chords with Pinyin</p>
        </div>
      </button>
      <button class="quick-album-card poster-card" data-jump-album="Shiosaki Operas">
        <img class="poster-thumb" src="${esc(ALBUM_BANNER_ART['Shiosaki Operas'])}" alt="Shiosaki Operas" loading="lazy" />
        <div class="poster-body">
          <h3>🎭 ${operaCount} Symphonic Operas</h3>
          <p>Italian, German &amp; Japanese Recital Bosses — earn 6 Seals</p>
        </div>
      </button>
      <button class="quick-album-card poster-card" data-jump-album="${esc(petAlbumName)}">
        <img class="poster-thumb" src="${esc(ALBUM_BANNER_ART['Shiosaki Pet'] || ALBUM_BANNER_ART['Shiosaki OST'])}" alt="Shiosaki Pet Songs" loading="lazy" />
        <div class="poster-body">
          <h3>🐾 ${petCount} Shiosaki Pet Songs</h3>
          <p>Shiosaki Pet harbor themes, town melodies &amp; pet skirmish tracks</p>
        </div>
      </button>
      <button class="quick-album-card poster-card poster-vault" id="home-card-song-vault">
        <img class="poster-thumb" src="${esc(UI_ART.vaultTapeSwap)}" alt="Upload Songs & AI Docs" loading="lazy" />
        <div class="poster-body">
          <h3>✨ Upload Songs &amp; $0 AI Docs</h3>
          <p>Engineer songs with AI, upload tracks &amp; lyrics free, or link your GitHub album</p>
        </div>
      </button>
    </div>
  `;

  el.querySelector('#home-play-catchy')?.addEventListener('click', () => {
    if (featured) startSong(featured.id, { catchyOnly: true });
  });
  el.querySelector('#home-watch-video')?.addEventListener('click', () => {
    const card = el.querySelector('#home-video-showcase');
    const vid = el.querySelector('#home-how-it-works-video');
    card?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    if (vid && typeof vid.play === 'function') {
      vid.play().catch(() => {});
    }
  });
  el.querySelector('#home-upload-song')?.addEventListener('click', () => {
    setCreatorStudioSubTab('studio');
    switchView('creator');
  });
  el.querySelector('#home-open-docs')?.addEventListener('click', () => {
    switchView('docs');
  });
  el.querySelector('#home-vid-upload')?.addEventListener('click', () => {
    setCreatorStudioSubTab('studio');
    switchView('creator');
  });
  el.querySelector('#home-vid-docs')?.addEventListener('click', () => {
    switchView('docs');
  });
  el.querySelector('#home-card-song-vault')?.addEventListener('click', () => {
    setCreatorStudioSubTab('studio');
    switchView('creator');
  });
  el.querySelector('#btn-home-load-code')?.addEventListener('click', () => {
    const val = el.querySelector('#home-code-input')?.value?.trim();
    if (val) loadShareCode(val);
    else showToast('Paste a Share Code (DAWG-S/P/A), @artist, or github.com/owner/repo!');
  });
  el.querySelector('#home-code-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.value?.trim()) loadShareCode(e.target.value.trim());
  });
  el.querySelectorAll('[data-jump-album]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeAlbum = btn.dataset.jumpAlbum;
      const first = catalog.songs.find((s) => s.album === activeAlbum);
      if (first) selectedSongId = first.id;
      switchView('wheel');
    });
  });
}

function renderWheel() {
  renderSongWheel(document.getElementById('view-wheel'), {
    catalog,
    saveState,
    activeAlbum,
    selectedSongId,
    setlistIds: setlist.list(),
    endless: setlist.isEndless(),
    offlineSavedIds,
    followingHandles,
    friendHandles,
    isSongUnlocked: saveStore.isSongUnlocked,
    onSelectAlbum: (alb) => {
      activeAlbum = alb;
      const first = catalog.songs.find((s) => alb === 'All' || s.album === alb || (Array.isArray(s.extraAlbums) && s.extraAlbums.includes(alb)));
      if (first) selectedSongId = first.id;
      renderWheel();
    },
    onFocusSong: (sid) => {
      selectedSongId = sid;
      const song = catalog.songs.find((s) => s.id === sid);
      if (song) playSongPreview(song);
      renderWheel();
    },
    onPlaySong: (sid, opts) => startSong(sid, opts),
    onOpenFiche: (song) => openFiche(song),
    onAddSetlist: (sid) => {
      const ok = setlist.add(sid);
      showToast(ok ? `Added to Setlist (${setlist.list().length}/20)` : 'Setlist is full (max 20 songs)');
      renderWheel();
    },
    onClearSetlist: () => {
      setlist.clear();
      showToast('Setlist queue cleared.');
      renderWheel();
    },
    onShareSetlist: async () => {
      const ids = setlist.list();
      if (!ids.length) return;
      const items = ids.map((sid) => {
        const s = catalog.songs.find((x) => x.id === sid) || dynamicSongsById.get(sid);
        if (s?.isCommunitySong) return { songId: s.songId || s.id.replace(/^community-/, ''), shareCode: s.shareCode || undefined };
        return { catalogId: sid, title: s?.title || sid, artist: s?.artist || '' };
      });
      try {
        const res = await createSongCollection({
          kind: 'playlist',
          title: `My LUMI Setlist (${items.length} Songs)`,
          description: 'Shared directly from Shiosaki Keys Song Wheel',
          accountId: getOrCreateCreatorAccountId(),
          items,
        });
        const code = res?.collection?.shareCode || res?.shareCode || '';
        if (code) {
          try { await navigator.clipboard.writeText(code); } catch { /* ignore */ }
          showToast(`🔗 Minted & copied Playlist Code: ${code}!`);
        } else {
          showToast('Playlist shared!');
        }
      } catch (err) {
        showToast(err?.message || 'Could not share setlist right now.');
      }
    },
    onDownloadSetlistOffline: async () => {
      const ids = setlist.list();
      const songs = ids
        .map((sid) => catalog.songs.find((x) => x.id === sid) || dynamicSongsById.get(sid))
        .filter(Boolean);
      if (!songs.length) return;
      const res = await downloadSongsBatchOffline(songs);
      await refreshOfflineVault();
      showToast(`📥 Saved ${res.saved.length}/${res.total} setlist song(s) offline ($0 DLC)!`);
    },
    onToggleEndless: () => {
      const on = setlist.toggleEndless();
      showToast(`Endless Loop Mode: ${on ? 'ON' : 'OFF'}`);
      renderWheel();
    },
    onUnlockSong: (song) => {
      const res = saveStore.purchaseUnlock(saveState, 'song', song.id, song.starCost);
      if (res.ok) {
        saveState = res.state;
        updateTopBar();
        showToast(`Unlocked "${song.title}"!`);
        renderWheel();
      } else {
        showToast(`Need ★ ${song.starCost} Stars (you have ★ ${saveState.stars}). Or enable Free Practice in Venues & Voices!`);
      }
    },
    onLoadShareCode: (code) => loadShareCode(code),
    onSaveOffline: async (song) => {
      try {
        await saveSongOffline(song);
        await refreshOfflineVault();
        showToast(`💾 Saved "${song.title}" offline!`);
      } catch (err) {
        showToast(err?.message || 'Could not save offline.');
      }
    },
    onShareSong: async (song) => {
      if (!song) return;
      const base = `${window.location.origin}${window.location.pathname}`;
      const shareText = song.shareCode
        ? `${base}?code=${encodeURIComponent(song.shareCode)}`
        : song.githubRepo
          ? `${base}?gh=${encodeURIComponent(song.githubRepo)}`
          : `${base}?gh=${encodeURIComponent('carlosfalai/shiosaki-song-vault')}`;
      try { await navigator.clipboard.writeText(shareText); } catch { /* ignore */ }
      showToast(`🔗 Copied share link for "${song.title}"!`);
    },
    onOpenGithubSearch: () => {
      setCreatorStudioSubTab('github');
      switchView('creator');
    },
    onFollowArtist: async (handle, action) => {
      try {
        const res = await setFollowArtist({
          accountId: getOrCreateCreatorAccountId(),
          targetHandleOrId: handle,
          action,
        });
        await refreshSocialHandles();
        refreshReleaseNotifications({ showToastOnNew: false }).catch(() => {});
        showToast(action === 'unfollow' ? `Unfollowed @${handle}` : res?.isFriend ? `🤝 Friends with @${handle}!` : `✓ Following @${handle}`);
        renderWheel();
      } catch (err) {
        showToast(err?.message || 'Could not update follow.');
      }
    },
    onOpenTipModal: (info) => openDirectTipModal(info),
  });
}

function openFiche(song) {
  const modal = document.getElementById('fiche-modal');
  renderSongFicheModal(modal, {
    song,
    practiceOpts,
    onUpdateOpts: (patch) => {
      practiceOpts = { ...practiceOpts, ...patch };
      persistPrefs(practiceOpts);
      openFiche(song);
    },
    onPlay: (sid) => {
      modal.classList.add('hidden');
      startSong(sid);
    },
    onClose: () => modal.classList.add('hidden'),
  });
}

function openDirectTipModal({
  artistName = 'Creator',
  artistHandle = '',
  tipUrl = '',
  tipHandle = '',
  tipQrData = '',
  tipLabel = 'Support Creator Directly',
  isTeacher = false,
  isTeacherBooking = false,
} = {}) {
  if (isIosAppStoreBuild()) return;
  const teacherMode = Boolean(isTeacher || isTeacherBooking);
  let cleanUrl = '';
  let provider = '';
  let resolvedLabel = tipLabel;
  if (String(tipUrl || '').trim()) {
    const check = teacherMode
      ? (() => {
          const r = sanitizeTeacherBookingUrl(tipUrl);
          return { ok: r.ok, tipUrl: r.bookingUrl, tipLabel: tipLabel || `Book on ${r.provider}`, provider: r.provider };
        })()
      : sanitizeDirectTipUrl(tipUrl, tipLabel);
    if (check.ok && check.tipUrl) {
      cleanUrl = check.tipUrl;
      provider = check.provider || 'External Payment Link';
      resolvedLabel = check.tipLabel || resolvedLabel;
    }
  }
  const cleanHandle = String(tipHandle || '').trim().slice(0, 100);
  const qrCheck = sanitizeCustomQrDataUrl(tipQrData);
  const cleanQrData = qrCheck.ok ? qrCheck.dataUrl : '';

  if (!cleanUrl && !cleanHandle && !cleanQrData) {
    showToast('This creator has not added a direct payment QR, handle, or link yet.');
    return;
  }

  const qrSvg = !cleanQrData
    ? renderQrCodeSvg(cleanUrl || cleanHandle, {
        sizePx: 204,
        label: `${artistName} Payment QR Code`,
      })
    : '';

  const modal = document.getElementById('tip-modal');
  if (!modal) return;
  modal.innerHTML = `
    <div class="modal-card tip-modal-card">
      <div class="modal-head">
        <div>
          <div class="modal-eyebrow">${teacherMode ? '📅 DIRECT TEACHER PAYMENT / BOOKING · 0% PLATFORM CUT' : '💝 DIRECT PEER-TO-PEER CREATOR QR · 0% PLATFORM CUT'}</div>
          <h2>${teacherMode ? 'Book / Pay' : 'Support'} ${esc(artistName)} ${artistHandle ? `<span class="native-inline">@${esc(artistHandle)}</span>` : ''}</h2>
        </div>
        <button class="btn-ghost btn-sm" id="tip-modal-close">✕ Close</button>
      </div>
      <div class="tip-modal-body">
        <div class="tip-qr-card">
          ${cleanQrData
            ? `<img class="tip-qr-img" src="${esc(cleanQrData)}" alt="Creator Payment QR Code" />`
            : qrSvg || `<img class="tip-modal-art" src="${esc(UI_ART.tipTicket)}" alt="Direct Support" />`}
          <div class="tip-qr-caption">📱 Scan with your phone camera (PayPal / Zelle / Venmo / Cash App / Bank)</div>
        </div>

        ${cleanHandle ? `
          <div class="tip-handle-row">
            <span>Direct Handle: <strong>${esc(cleanHandle)}</strong></span>
            <button class="btn-secondary btn-sm" id="btn-tip-copy-handle">📋 Copy Handle</button>
          </div>
        ` : ''}

        ${cleanUrl ? `
          <div class="tip-url-preview">
            <span>Provider: <strong>${esc(provider)}</strong></span>
            <code>${esc(cleanUrl)}</code>
          </div>
        ` : ''}

        <p class="tip-notice">
          <strong>100% Direct Peer-to-Peer to the Creator</strong> — Shiosaki Keys takes <strong>$0 cut</strong> and never touches, holds, or oversees money exchanges.${teacherMode ? ' Technologies InstantHPI Inc. never holds, processes, takes a cut of, or oversees teacher bookings or student payments.' : ''}
        </p>

        <div class="tip-modal-actions">
          ${cleanUrl ? `
            <a class="btn-gold btn-lg tip-external-link" href="${esc(cleanUrl)}" target="_blank" rel="noopener noreferrer" id="btn-tip-external-go">
              ↗ Open Direct Payment Link
            </a>
          ` : ''}
          <button class="btn-ghost" id="tip-modal-cancel">Close</button>
        </div>
      </div>
    </div>
  `;
  modal.classList.remove('hidden');
  const close = () => modal.classList.add('hidden');
  modal.querySelector('#tip-modal-close')?.addEventListener('click', close);
  modal.querySelector('#tip-modal-cancel')?.addEventListener('click', close);
  modal.querySelector('#btn-tip-copy-handle')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(cleanHandle); } catch { /* ignore */ }
    showToast(`📋 Copied ${cleanHandle}!`);
  });
}

function rebuildMergedCatalog() {
  const byId = new Map();
  for (const s of baseCatalogSongs) {
    byId.set(s.id, { ...s, extraAlbums: [] });
  }
  for (const s of communityCatalogSongs) {
    dynamicSongsById.set(s.id, s);
    if (!byId.has(s.id)) byId.set(s.id, { ...s, extraAlbums: [] });
  }
  for (const os of offlineCatalogSongs) {
    dynamicSongsById.set(os.id, os);
    if (byId.has(os.id)) {
      const existing = byId.get(os.id);
      existing.isOfflineSaved = true;
      if (!existing.extraAlbums.includes('Downloaded Offline')) existing.extraAlbums.push('Downloaded Offline');
    } else {
      byId.set(os.id, { ...os, album: 'Downloaded Offline', isOfflineSaved: true, extraAlbums: ['Downloaded Offline'] });
    }
  }

  for (const [albumName, songIds] of sharedCollectionsByAlbum.entries()) {
    for (const sid of songIds) {
      const target = byId.get(sid);
      if (target && !target.extraAlbums.includes(albumName)) {
        target.extraAlbums.push(albumName);
      }
    }
  }

  catalog.songs = Array.from(byId.values());
  catalog.totalSongs = catalog.songs.length;

  const albums = [...baseCatalogAlbums];
  if (communityCatalogSongs.length > 0 && !albums.includes('Community Uploads')) {
    albums.push('Community Uploads');
  }
  if (offlineCatalogSongs.length > 0 && !albums.includes('Downloaded Offline')) {
    albums.push('Downloaded Offline');
  }
  for (const albumName of sharedCollectionsByAlbum.keys()) {
    if (!albums.includes(albumName)) albums.push(albumName);
  }
  catalog.albums = albums;

  const wheelNavBtn = document.querySelector('.nav-btn[data-view="wheel"]');
  if (wheelNavBtn) wheelNavBtn.textContent = `Song Wheel (${catalog.totalSongs})`;
  if (activeView === 'wheel') renderWheel();
  if (activeView === 'home') renderHome();
}

function mergeCommunitySongsIntoCatalog(rawCommunityList = []) {
  communityCatalogSongs = rawCommunityList
    .map((item) => (item?.isCommunitySong ? item : adaptCommunitySongToShiosaki(item)))
    .filter((s) => s && s.id && s.title);
  rebuildMergedCatalog();
}

async function refreshOfflineVault() {
  try {
    const list = await listOfflineSongs();
    offlineCatalogSongs = Array.isArray(list) ? list : [];
    offlineSavedIds = new Set();
    for (const s of offlineCatalogSongs) {
      offlineSavedIds.add(s.id);
      if (s.songId) offlineSavedIds.add(s.songId);
    }
    rebuildMergedCatalog();
  } catch { /* ignore */ }
  return offlineCatalogSongs;
}

async function refreshSocialHandles() {
  try {
    const social = await listMySocialConnections(getOrCreateCreatorAccountId());
    friendHandles = new Set((social?.friends || []).map((x) => String(x.handle || '').toLowerCase()).filter(Boolean));
    followingHandles = new Set(
      [...(social?.friends || []), ...(social?.following || [])]
        .map((x) => String(x.handle || '').toLowerCase())
        .filter(Boolean)
    );
  } catch { /* ignore */ }
}

function openCollectionOnSongWheel(collection) {
  if (!collection) return;
  const icon = collection.kind === 'album' ? '💿' : '🎶';
  const albumName = `${icon} ${collection.title || collection.shareCode}`;
  const ids = [];

  const registerCommunitySong = (raw) => {
    if (!raw || typeof raw !== 'object') return;
    const adapted = raw.isCommunitySong ? raw : adaptCommunitySongToShiosaki(raw);
    if (adapted?.id) {
      if (!communityCatalogSongs.some((x) => x.id === adapted.id)) {
        communityCatalogSongs.push(adapted);
      }
      dynamicSongsById.set(adapted.id, adapted);
      ids.push(adapted.id);
    }
  };

  if (Array.isArray(collection.songs)) {
    for (const raw of collection.songs) registerCommunitySong(raw);
  }
  const refs = Array.isArray(collection.items)
    ? collection.items
    : (Array.isArray(collection.songRefs) ? collection.songRefs : []);
  for (const ref of refs) {
    if (!ref) continue;
    if (ref.song && typeof ref.song === 'object') {
      registerCommunitySong(ref.song);
    } else if (ref.catalogId) {
      ids.push(ref.catalogId);
    } else if (ref.songId) {
      const cid = ref.songId.startsWith('community-') ? ref.songId : `community-${ref.songId}`;
      if (!ids.includes(cid)) ids.push(cid);
    }
  }

  const uniqueIds = Array.from(new Set(ids));
  sharedCollectionsByAlbum.set(albumName, uniqueIds);
  rebuildMergedCatalog();
  activeAlbum = albumName;
  if (uniqueIds[0]) selectedSongId = uniqueIds[0];
  switchView('wheel');
  showToast(`Opened ${albumName} (${uniqueIds.length} track${uniqueIds.length === 1 ? '' : 's'}) on Song Wheel!`);
}

async function loadShareCode(rawCode) {
  const code = String(rawCode || '').trim();
  if (!code) return null;
  const ghSpec = parseGithubRepoSpec(code);
  if (ghSpec) {
    try {
      const insp = await inspectCustomGithubRepo(code);
      if (insp.ok && insp.albums?.length) {
        const firstAlb = insp.albums[0];
        if (firstAlb.tracks?.length) {
          openGithubAlbumOnSongWheel(firstAlb);
        } else if (firstAlb.manifestUrl) {
          const loaded = await loadGithubAlbumManifest(firstAlb.manifestUrl);
          openGithubAlbumOnSongWheel(loaded);
        } else {
          searchGithubInCreatorStudio(code);
          switchView('creator');
        }
        return insp;
      }
      searchGithubInCreatorStudio(code);
      switchView('creator');
      return insp;
    } catch {
      searchGithubInCreatorStudio(code);
      switchView('creator');
      return null;
    }
  }
  try {
    const res = await resolveUniversalShareCode(code);
    if (res?.kind === 'song' && res.song) {
      const playable = adaptCommunitySongToShiosaki(res.song);
      startSong(playable, { catchyOnly: false });
      showToast(`🎹 Loaded "${playable.title}" (${playable.shareCode || code})!`);
      return res;
    }
    if ((res?.kind === 'playlist' || res?.kind === 'album') && res.collection) {
      openCollectionOnSongWheel(res.collection);
      return res;
    }
    if (res?.kind === 'artist' && res.artist) {
      focusCreatorArtist(res.artist.handle || code.replace(/^@+/, ''));
      switchView('creator');
      showToast(`🤝 Opened @${res.artist.handle} in Song Vault!`);
      return res;
    }
    showToast(`No song, playlist, album, or artist found for "${code}".`);
    return null;
  } catch (err) {
    showToast(err?.message || `Code "${code}" not found.`);
    return null;
  }
}

function joinOrCreateJamRoom({
  room,
  title = '',
  name = 'Pianist',
  tripcode = '',
  mode = 'coop_split',
  isPublic = true,
  songId = '',
} = {}) {
  const songObj = catalog.songs.find((s) => s.id === songId) || dynamicSongsById.get(songId) || catalog.songs[0] || null;
  const lumi = lumiTransport.getStatus();
  const res = jamClient.connect({
    room,
    title: title || `${room} Jam`,
    name,
    tripcode,
    role: mode === 'coop_split' ? 'both' : 'both',
    hasLumi: Boolean(lumi.connected),
    isPublic,
    mode,
    songId: songObj?.id || songId || '',
    songTitle: songObj?.title || 'Open Piano Jam',
  });
  renderJamStageStrip();
  if (activeView === 'jam') renderJamRooms();
  showToast(`🎹 Connecting to Live Jam Room ${res.roomCode}...`);
  return res;
}

function renderJamRooms() {
  renderJamRoomView(document.getElementById('view-jam'), {
    jamState: jamClient.getState(),
    catalogSongs: catalog.songs,
    offlineSongs: offlineCatalogSongs,
    lumiConnected: lumiTransport.getStatus().connected,
    onCreateOrJoinRoom: (opts) => joinOrCreateJamRoom(opts),
    onLeaveRoom: () => {
      jamClient.disconnect();
      renderJamStageStrip();
      renderJamRooms();
      showToast('Left Live Jam Room.');
    },
    onSelectRole: (role) => {
      jamClient.sendSetRole(role);
      renderJamStageStrip();
      renderJamRooms();
    },
    onSelectSong: (sid) => {
      const s = catalog.songs.find((x) => x.id === sid) || dynamicSongsById.get(sid);
      jamClient.sendSetSong({ songId: sid, songTitle: s?.title || sid });
    },
    onSyncLaunch: (sid) => {
      const s = catalog.songs.find((x) => x.id === sid) || dynamicSongsById.get(sid);
      jamClient.sendSyncStart({
        songId: sid,
        songTitle: s?.title || 'Live Jam',
        startAtMs: Date.now() + 900,
      });
    },
    onSendCheer: (txt) => {
      jamClient.sendCheer(txt);
      pushJamFeedItem(`You cheered: ${txt}`);
      renderJamRooms();
    },
    onBeamOfflineSong: (songObj) => {
      if (!songObj) return;
      const packStr = exportDlcPackJson({ title: songObj.title, kind: 'song' }, [songObj]);
      jamClient.sendP2pSongMeta({ songId: songObj.id, title: songObj.title });
      jamClient.sendP2pSongChunks(songObj.id, packStr, { meta: { title: songObj.title } });
      pushJamFeedItem(`📡 Beamed "${songObj.title}" P2P to bandmates!`);
      showToast(`📡 Beaming "${songObj.title}" P2P to your Jam Room!`);
      renderJamRooms();
    },
    onLocalPianoKey: (evt) => {
      handleMusicalInput({ ...evt, source: 'jam_piano' });
    },
    onToast: (msg) => showToast(msg),
  });
}

function startTeacherLesson(lesson, teacher = null) {
  if (!lesson) return;
  if (Array.isArray(lesson.notes) && lesson.notes.length >= 4) {
    const sorted = [...lesson.notes]
      .filter((n) => Number.isFinite(Number(n.midi)))
      .map((n) => ({
        t: Math.max(0.5, Number(n.t) || 1.0),
        dur: Math.max(0.25, Number(n.dur) || 0.5),
        midi: Math.max(48, Math.min(95, Math.round(Number(n.midi)))),
        hand: n.hand === 'L' ? 'L' : 'R',
        vel: Number(n.vel) || 92,
        bar: Math.floor((Number(n.t) || 1) / 2.5),
      }))
      .sort((a, b) => a.t - b.t || a.midi - b.midi);
    const rh = sorted.filter((n) => n.hand === 'R');
    const t1 = rh.length >= 4 ? rh : sorted;
    const duration = Number(((sorted[sorted.length - 1]?.t || 10) + 3.0).toFixed(2));
    const chart = {
      songId: lesson.lessonId || `tlesson_${Date.now()}`,
      bpm: Number(lesson.bpm) || 96,
      duration,
      key: lesson.songKey || 'C major',
      scalePcs: [0, 2, 4, 5, 7, 9, 11],
      tiers: { '1': t1, '2': sorted, '3': sorted, '4': sorted, '5': sorted },
    };
    const dynamicLesson = {
      id: `teacher_lesson_${lesson.lessonId || Date.now()}`,
      title: lesson.title || 'Teacher Interactive Lesson',
      titleNative: `${teacher?.studioName || 'Piano Teacher'} · ${lesson.patternHint || lesson.level || 'Interactive Trial'}`,
      artist: teacher?.studioName || 'Piano Teacher',
      album: 'Teacher Studio Trial',
      bpm: chart.bpm,
      key: chart.key,
      duration,
      audioUrl: '',
      videoUrl: '',
      coverUrl: UI_ART.bgListeningBar,
      clipFrames: [],
      isOperaBoss: false,
      isBelieveLesson: true,
      patternCards: lesson.patternHint
        ? [{ label: `Teacher Pattern (${lesson.handMode || 'both'})`, pattern: lesson.patternHint, mult: '×2' }]
        : [],
      inlineChart: chart,
      inlineLyrics: [
        {
          t: 0.5,
          end: duration,
          text: lesson.patternHint || lesson.title,
          rom: `${teacher?.studioName || 'Teacher Studio'} · ${chart.key} · ${Math.round(chart.bpm)} BPM`,
          en: lesson.subtitle || 'Zero-download interactive browser trial lesson',
        },
      ],
    };
    startSong(dynamicLesson, {
      handMode: lesson.handMode || 'both',
      tier: lesson.handMode === 'both' ? 2 : 1,
      waitMode: true,
    });
    showToast(`🎓 Launched "${lesson.title}" live in browser (zero download)!`);
    return;
  }
  if (lesson.songRefCode) {
    loadShareCode(lesson.songRefCode);
    return;
  }
  if (lesson.catalogId) {
    startSong(lesson.catalogId, { handMode: lesson.handMode || 'both', waitMode: true });
    return;
  }
  showToast('This lesson does not have playable notes or a linked song yet.');
}

function renderTeacherStudios() {
  renderTeacherAirbnbView(document.getElementById('view-teachers'), {
    catalogSongs: baseCatalogSongs,
    onPlayTeacherLesson: (lesson, teacher) => startTeacherLesson(lesson, teacher),
    onOpenDirectLinkModal: (info) => openDirectTipModal(info),
    onToast: (msg) => showToast(msg),
  });
}

function openGithubAlbumOnSongWheel(loadedAlbum) {
  if (!loadedAlbum || !Array.isArray(loadedAlbum.tracks) || !loadedAlbum.tracks.length) {
    showToast('This GitHub album does not contain playable tracks yet.');
    return;
  }
  const albumName = `🐙 ${loadedAlbum.title || loadedAlbum.repo || 'GitHub Album'}`;
  const ids = [];
  for (const tr of loadedAlbum.tracks) {
    if (!tr?.id) continue;
    dynamicSongsById.set(tr.id, tr);
    if (!communityCatalogSongs.some((x) => x.id === tr.id)) {
      communityCatalogSongs.push(tr);
    }
    ids.push(tr.id);
  }
  sharedCollectionsByAlbum.set(albumName, Array.from(new Set(ids)));
  rebuildMergedCatalog();
  activeAlbum = albumName;
  if (ids[0]) selectedSongId = ids[0];
  switchView('wheel');
  showToast(`🐙 Loaded "${loadedAlbum.title}" (${ids.length} track${ids.length === 1 ? '' : 's'}) onto Song Wheel!`);
}

// ==================== FOLLOWED-ARTIST RELEASE NOTIFICATIONS BELL ====================
const DESKTOP_NOTIF_KEY = 'shiosaki_desktop_notifs_v1';
let serverReleaseNotifs = [];
let githubReleaseNotifs = [];
let unreadNotifCount = 0;
const seenNotifIds = new Set();
let notifDrawerOpen = false;
let desktopNotifsEnabled = (() => {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(DESKTOP_NOTIF_KEY) === '1';
  } catch {
    return false;
  }
})();

function getMergedNotifications() {
  const byId = new Map();
  for (const n of [...githubReleaseNotifs, ...serverReleaseNotifs]) {
    if (n?.notifId && !byId.has(n.notifId)) byId.set(n.notifId, n);
  }
  return Array.from(byId.values()).sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
}

function notifKindMeta(kind) {
  switch (String(kind || 'song')) {
    case 'solo': return { pill: '🎹 NEW PIANO SOLO', label: 'New Piano Solo' };
    case 'cover_arrangement': return { pill: '🏛️ NEW CLASSIC COVER', label: 'New Classic Cover' };
    case 'album': return { pill: '💿 NEW ALBUM', label: 'New Album' };
    case 'playlist': return { pill: '🎶 NEW PLAYLIST', label: 'New Playlist' };
    case 'lesson': return { pill: '🎓 NEW LESSON', label: 'New Lesson' };
    case 'github_release': return { pill: '🐙 GITHUB DROP', label: 'New GitHub Drop' };
    default: return { pill: '🎵 NEW SONG', label: 'New Song' };
  }
}

function formatRelativeTime(createdAtSec) {
  const ts = Number(createdAtSec || 0);
  if (!ts) return 'Just now';
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - ts);
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function updateNotifBadgeUI() {
  const badge = document.getElementById('notif-unread-badge');
  const btn = document.getElementById('btn-notif-bell');
  if (badge) {
    badge.textContent = String(unreadNotifCount);
    badge.classList.toggle('hidden', unreadNotifCount <= 0);
  }
  if (btn) {
    btn.classList.toggle('has-unread', unreadNotifCount > 0);
  }
}

async function ackSingleNotif(notif) {
  if (!notif?.notifId) return;
  if (notif.source === 'github') {
    githubReleaseNotifs = githubReleaseNotifs.map((g) => (g.notifId === notif.notifId ? { ...g, unread: false } : g));
  } else {
    serverReleaseNotifs = serverReleaseNotifs.map((s) => (s.notifId === notif.notifId ? { ...s, unread: false, readAt: Math.floor(Date.now() / 1000) } : s));
    ackReleaseNotifications(getOrCreateCreatorAccountId(), { notifId: notif.notifId }).catch(() => {});
  }
  unreadNotifCount = getMergedNotifications().filter((x) => x.unread).length;
  updateNotifBadgeUI();
  if (notifDrawerOpen) renderNotifDrawer();
}

async function launchNotificationTarget(notif, { catchyOnly = false } = {}) {
  if (!notif) return;
  await ackSingleNotif(notif);
  openNotifDrawer(false);
  if (notif.song && typeof notif.song === 'object') {
    const songObj = notif.song.isGithubSong || notif.song.isCommunitySong
      ? notif.song
      : adaptCommunitySongToShiosaki(notif.song);
    if (songObj?.id) dynamicSongsById.set(songObj.id, songObj);
    await startSong(songObj, { catchyOnly });
    return;
  }
  if (notif.collection && typeof notif.collection === 'object') {
    openCollectionOnSongWheel(notif.collection);
    return;
  }
  if (notif.lesson && typeof notif.lesson === 'object') {
    startTeacherLesson(notif.lesson, {
      studioName: notif.artistName || `@${notif.artistHandle}`,
      handle: notif.artistHandle || '',
    });
    return;
  }
  if (notif.githubRepo || (notif.releaseKind === 'github_release' && notif.shareCode)) {
    await loadShareCode(notif.githubRepo || notif.shareCode);
    return;
  }
  if (notif.shareCode) {
    await loadShareCode(notif.shareCode);
    return;
  }
  showToast(`Opened release notification: ${notif.title}`);
}

function renderNotifDrawer() {
  const drawer = document.getElementById('notif-drawer');
  if (!drawer) return;
  if (!notifDrawerOpen) {
    drawer.classList.add('hidden');
    return;
  }
  const items = getMergedNotifications();
  const desktopOn = desktopNotifsEnabled && typeof Notification !== 'undefined' && Notification.permission === 'granted';

  drawer.innerHTML = `
    <div class="notif-drawer-head">
      <div>
        <strong>🔔 Followed Artist Releases</strong>
        <span class="notif-head-sub">${unreadNotifCount > 0 ? `${unreadNotifCount} unread` : 'All caught up'}</span>
      </div>
      <div class="notif-head-actions">
        <button class="btn-ghost btn-sm ${desktopOn ? 'active-pill' : ''}" id="btn-toggle-desktop-notifs" title="Enable browser desktop notifications for new drops">
          🔔 Desktop Alerts: ${desktopOn ? 'ON' : 'OFF'}
        </button>
        <button class="btn-ghost btn-sm" id="btn-notif-ack-all">✓ Mark All Read</button>
        <button class="btn-ghost btn-sm" id="btn-notif-refresh" title="Refresh releases">↻</button>
        <button class="btn-ghost btn-sm" id="btn-notif-close" title="Close">✕</button>
      </div>
    </div>

    <div class="notif-drawer-list">
      ${items.length === 0 ? `
        <div class="notif-empty">
          <p>Follow any musician or save a GitHub album to get instant alerts whenever they drop a new song, solo, or classic arrangement!</p>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:8px;">
            <button class="btn-gold btn-sm" id="btn-notif-go-github">🐙 Browse GitHub Albums</button>
            <button class="btn-secondary btn-sm" id="btn-notif-go-friends">🤝 Follow Musicians</button>
          </div>
        </div>
      ` : items.map((n, idx) => {
        const km = notifKindMeta(n.releaseKind);
        const canSave = Boolean(n.song);
        return `
          <div class="notif-item ${n.unread ? 'unread' : ''}">
            <div class="notif-item-top">
              <span class="notif-kind-pill">${esc(km.pill)}</span>
              <span class="notif-time">${esc(formatRelativeTime(n.createdAt))}</span>
            </div>
            <div class="notif-item-title">${esc(n.title || 'New Release')}</div>
            <div class="notif-item-sub">by <strong>@${esc(n.artistHandle || 'artist')}</strong>${n.albumTitle ? ` · ${esc(n.albumTitle)}` : ''}${n.bpm ? ` · ${Math.round(n.bpm)} BPM` : ''}</div>
            <div class="notif-actions-row">
              <button class="btn-gold btn-sm" data-notif-play="${idx}">▶ Play on LUMI</button>
              ${n.song ? `<button class="btn-secondary btn-sm" data-notif-catchy="${idx}">⭐ Catchy</button>` : ''}
              ${canSave ? `<button class="btn-ghost btn-sm" data-notif-save="${idx}">💾 Save</button>` : ''}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
  drawer.classList.remove('hidden');

  drawer.querySelector('#btn-notif-close')?.addEventListener('click', () => openNotifDrawer(false));
  drawer.querySelector('#btn-notif-refresh')?.addEventListener('click', () => refreshReleaseNotifications({ showToastOnNew: false }));
  drawer.querySelector('#btn-notif-ack-all')?.addEventListener('click', async () => {
    serverReleaseNotifs = serverReleaseNotifs.map((s) => ({ ...s, unread: false }));
    githubReleaseNotifs = githubReleaseNotifs.map((g) => ({ ...g, unread: false }));
    unreadNotifCount = 0;
    updateNotifBadgeUI();
    renderNotifDrawer();
    ackReleaseNotifications(getOrCreateCreatorAccountId(), { all: true }).catch(() => {});
    showToast('✓ Marked all release notifications as read.');
  });
  drawer.querySelector('#btn-toggle-desktop-notifs')?.addEventListener('click', async () => {
    if (typeof Notification === 'undefined') {
      showToast('Desktop notifications are not supported in this browser.');
      return;
    }
    if (desktopNotifsEnabled && Notification.permission === 'granted') {
      desktopNotifsEnabled = false;
      try { localStorage.setItem(DESKTOP_NOTIF_KEY, '0'); } catch { /* ignore */ }
      renderNotifDrawer();
      showToast('🔔 Desktop Alerts turned OFF.');
      return;
    }
    try {
      const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (perm === 'granted') {
        desktopNotifsEnabled = true;
        try { localStorage.setItem(DESKTOP_NOTIF_KEY, '1'); } catch { /* ignore */ }
        showToast('🔔 Desktop Alerts ON — you will get instant popups for new followed releases!');
      } else {
        showToast('Browser notification permission was not granted.');
      }
    } catch {
      showToast('Could not enable browser notifications.');
    }
    renderNotifDrawer();
  });
  drawer.querySelector('#btn-notif-go-github')?.addEventListener('click', () => {
    openNotifDrawer(false);
    setCreatorStudioSubTab('github');
    switchView('creator');
  });
  drawer.querySelector('#btn-notif-go-friends')?.addEventListener('click', () => {
    openNotifDrawer(false);
    setCreatorStudioSubTab('vault');
    switchView('creator');
  });

  drawer.querySelectorAll('[data-notif-play]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = items[Number(btn.dataset.notifPlay)];
      if (item) launchNotificationTarget(item, { catchyOnly: false });
    });
  });
  drawer.querySelectorAll('[data-notif-catchy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = items[Number(btn.dataset.notifCatchy)];
      if (item) launchNotificationTarget(item, { catchyOnly: true });
    });
  });
  drawer.querySelectorAll('[data-notif-save]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const item = items[Number(btn.dataset.notifSave)];
      if (!item?.song) return;
      const songObj = item.song.isGithubSong || item.song.isCommunitySong
        ? item.song
        : adaptCommunitySongToShiosaki(item.song);
      await saveSongOffline(songObj);
      await refreshOfflineVault();
      showToast(`💾 Saved "${songObj.title}" to Saved Songs!`);
    });
  });
}

function openNotifDrawer(open = !notifDrawerOpen) {
  notifDrawerOpen = Boolean(open);
  renderNotifDrawer();
  if (notifDrawerOpen) {
    refreshReleaseNotifications({ showToastOnNew: false }).catch(() => {});
  }
}

async function refreshReleaseNotifications({ showToastOnNew = false } = {}) {
  const acctId = getOrCreateCreatorAccountId();
  const [serverRes, ghAlerts] = await Promise.all([
    listReleaseNotifications(acctId, { limit: 25 }).catch(() => null),
    checkPinnedGithubAlbumsForNewTracks().catch(() => []),
  ]);

  if (serverRes && Array.isArray(serverRes.notifications)) {
    serverReleaseNotifs = serverRes.notifications;
  }
  if (Array.isArray(ghAlerts) && ghAlerts.length > 0) {
    for (const ga of ghAlerts) {
      if (!githubReleaseNotifs.some((x) => x.notifId === ga.notifId)) {
        githubReleaseNotifs.unshift({ ...ga, unread: true });
      }
    }
    githubReleaseNotifs = githubReleaseNotifs.slice(0, 30);
  }

  const merged = getMergedNotifications();
  unreadNotifCount = merged.filter((x) => x.unread).length;
  updateNotifBadgeUI();

  const brandNew = merged.filter((n) => n.unread && !seenNotifIds.has(n.notifId));
  for (const n of merged) seenNotifIds.add(n.notifId);

  if (showToastOnNew && brandNew.length > 0) {
    const top = brandNew[0];
    const km = notifKindMeta(top.releaseKind);
    showToast(`🔔 ${km.label} by @${top.artistHandle || 'artist'}: '${top.title}' — tap 🔔 to play on LUMI!`);
    if (desktopNotifsEnabled && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        const note = new Notification(`${km.label} by @${top.artistHandle || 'artist'}`, {
          body: `${top.title} — click to play immediately on LUMI Keys!`,
          icon: UI_ART.brandCrest,
        });
        note.onclick = () => {
          try { window.focus(); } catch { /* ignore */ }
          launchNotificationTarget(top, { catchyOnly: false });
        };
      } catch { /* ignore */ }
    }
  }

  if (notifDrawerOpen) renderNotifDrawer();
  return { unreadCount: unreadNotifCount, notifications: merged };
}

function renderCreatorStudio() {
  renderCreatorStudioView(document.getElementById('view-creator'), {
    catalogSongs: baseCatalogSongs,
    onPlayDynamicSong: (songObj, opts = {}) => startSong(songObj, opts),
    onStartJamWithSong: (songObj) => {
      if (songObj?.id) {
        dynamicSongsById.set(songObj.id, songObj);
        prefillJamSong(songObj.id);
      }
      switchView('jam');
    },
    onCommunitySongsUpdated: (rawList) => mergeCommunitySongsIntoCatalog(rawList),
    onOfflineVaultUpdated: (list) => {
      offlineCatalogSongs = Array.isArray(list) ? list : [];
      offlineSavedIds = new Set();
      for (const s of offlineCatalogSongs) {
        offlineSavedIds.add(s.id);
        if (s.songId) offlineSavedIds.add(s.songId);
      }
      rebuildMergedCatalog();
    },
    onOpenCollectionOnWheel: (coll) => openCollectionOnSongWheel(coll),
    onOpenGithubAlbumOnWheel: (loadedAlbum) => openGithubAlbumOnSongWheel(loadedAlbum),
    onResolveUniversalCode: (code) => loadShareCode(code),
    onOpenTipModal: (info) => openDirectTipModal(info),
    onSocialChanged: () => {
      refreshSocialHandles().catch(() => {});
      refreshReleaseNotifications({ showToastOnNew: false }).catch(() => {});
    },
    onReleasePublished: () => {
      refreshReleaseNotifications({ showToastOnNew: false }).catch(() => {});
    },
    onOpenDocs: () => switchView('docs'),
    onToast: (msg) => showToast(msg),
  });
}

function renderDocs() {
  renderDocsView(document.getElementById('view-docs'), {
    onOpenUpload: () => {
      setCreatorStudioSubTab('studio');
      switchView('creator');
    },
    onOpenGithub: () => {
      setCreatorStudioSubTab('github');
      switchView('creator');
    },
    onOpenBoards: () => {
      setCreatorStudioSubTab('boards');
      switchView('creator');
    },
    onOpenTeachers: () => switchView('teachers'),
    onOpenJam: () => switchView('jam'),
    onToast: (msg) => showToast(msg),
  });
}

function renderStudio() {
  renderStudioShopView(document.getElementById('view-studio'), {
    saveState,
    slots: saveStore.listSlots(),
    catalog,
    lumiStatus: lumiTransport.getStatus(),
    onSelectVenue: (vid) => {
      saveState = saveStore.saveSlot(activeSlotId, { ...saveState, activeVenueId: vid });
      waterfallRenderer?.setOptions({ venue: getActiveVenue() });
      updateAmbientBackdrop();
      showToast('Venue equipped!');
      renderStudio();
    },
    onBuyVenue: (vid, cost) => {
      const res = saveStore.purchaseUnlock(saveState, 'venue', vid, cost);
      if (res.ok) {
        saveState = res.state;
        waterfallRenderer?.setOptions({ venue: getActiveVenue() });
        updateAmbientBackdrop();
        updateTopBar();
        showToast('New Shiosaki Venue unlocked & equipped!');
        renderStudio();
      } else {
        showToast(`Play more songs to earn ★ ${cost} Stars!`);
      }
    },
    onSelectVoice: (pid) => {
      saveState = saveStore.saveSlot(activeSlotId, { ...saveState, activeVoiceId: pid });
      pianoEngine.setVoice(pid);
      playTestChord();
      renderStudio();
    },
    onBuyVoice: (pid, cost) => {
      const res = saveStore.purchaseUnlock(saveState, 'voice', pid, cost);
      if (res.ok) {
        saveState = res.state;
        pianoEngine.setVoice(pid);
        playTestChord();
        updateTopBar();
        showToast('New Piano Voice unlocked!');
        renderStudio();
      } else {
        showToast(`Need ★ ${cost} Stars to unlock this piano voice.`);
      }
    },
    onPreviewVoice: (pid) => {
      const prev = pianoEngine.getVoice();
      pianoEngine.setVoice(pid);
      playTestChord();
      setTimeout(() => pianoEngine.setVoice(prev), 800);
    },
    onSwitchSlot: (slotId) => {
      activeSlotId = slotId;
      saveState = saveStore.loadSlot(slotId);
      pianoEngine.setVoice(saveState.activeVoiceId);
      updateAmbientBackdrop();
      updateTopBar();
      showToast(`Switched to Save Slot ${slotId}`);
      renderStudio();
    },
    onToggleUnlockAll: () => {
      saveState = saveStore.toggleUnlockAll(saveState, !saveState.unlockAll);
      showToast(saveState.unlockAll ? `Free Practice ON — all ${catalog.totalSongs} songs open!` : 'Career Unlock Progression restored.');
      renderStudio();
    },
    onLedSelfTest: () => {
      const ok = lumiTransport.runLedSelfTest();
      showToast(ok ? 'Testing physical LUMI Keys lights (Chromatic Rainbow)!' : 'No USB LUMI Keys detected yet.');
    },
  });
}

function playTestChord() {
  [60, 63, 67, 72].forEach((m, i) => {
    setTimeout(() => pianoEngine.noteOn(m, 92), i * 55);
    setTimeout(() => pianoEngine.noteOff(m), i * 55 + 520);
  });
}

async function startSong(songOrId, extraOpts = {}) {
  const isObj = typeof songOrId === 'object' && songOrId !== null;
  let song = isObj
    ? songOrId
    : catalog.songs.find((s) => s.id === songOrId) || dynamicSongsById.get(songOrId);
  if (!song) return;
  if (song.isOfflineSaved || offlineSavedIds.has(song.id)) {
    const hydrated = await getOfflineSongHydrated(song.id).catch(() => null);
    if (hydrated && hydrated.audioUrl) {
      song = { ...song, ...hydrated, audioUrl: hydrated.audioUrl };
    }
  }
  if (isObj && song.id) {
    dynamicSongsById.set(song.id, song);
  }

  const myToken = ++startLoadToken;
  stopPlayLoop();
  stopPreviewAudio();
  lastCameraMetrics = null;
  lastSweepStreak = 0;

  currentSongMeta = song;
  selectedSongId = song.id;

  const errBanner = document.getElementById('audio-error-banner');
  errBanner.classList.add('hidden');

  let loadedChart;
  if (song.inlineChart) {
    loadedChart = song.inlineChart;
  } else {
    try {
      const resp = await fetch(song.chartUrl);
      if (!resp.ok) throw new Error('Chart file missing');
      loadedChart = await resp.json();
    } catch {
      showToast(`Could not load chart for ${song.title}`);
      return;
    }
  }
  if (myToken !== startLoadToken) return;

  let loadedLyrics = null;
  if (song.inlineLyrics) {
    loadedLyrics = song.inlineLyrics;
  } else if (song.lyricsUrl) {
    try {
      const lr = await fetch(song.lyricsUrl);
      if (lr.ok) loadedLyrics = await lr.json();
    } catch {
      loadedLyrics = null;
    }
  }
  if (myToken !== startLoadToken) return;

  if (song.isCommunitySong && (song.songId || song.id)) {
    recordCommunityPlay(song.songId || song.id).catch(() => {});
  }

  currentChart = loadedChart;
  currentLyrics = loadedLyrics;

  practiceOpts.speed = Number(extraOpts.speed) || 1.0;
  const mergedOpts = { ...practiceOpts, ...extraOpts, speed: practiceOpts.speed, isOperaBoss: song.isOperaBoss };
  playSession = createPlaySession(currentChart, mergedOpts);
  paused = false;
  activeLoopSection = null;
  activeCatchyOnly = false;
  practiceOpts.catchyOnly = false;
  patternCardDismissed = false;
  lastPatternCardKey = '';
  metronome.reset();

  switchView('play');
  document.getElementById('hud-song-title').textContent = `${song.isOperaBoss ? '🎭 ' : ''}${song.title}`;
  document.getElementById('hud-song-sub').textContent = `${song.album} · ${Math.round(song.bpm)} BPM · ${song.key} · ${mergedOpts.playMode === 'color_follow' ? 'LUMI Color-Follow' : 'Falling Waterfall'}`;

  syncPlayHudButtons(mergedOpts);

  const canvas = document.getElementById('waterfall-canvas');
  const bgVideo = document.getElementById('stage-bg-video');
  const venue = getActiveVenue();
  const hasRealVideo = Boolean(song.videoUrl);
  if (bgVideo) {
    if (hasRealVideo) {
      bgVideo.poster = song.coverUrl || '';
      bgVideo.src = song.videoUrl;
      bgVideo.currentTime = 0;
      bgVideo.playbackRate = mergedOpts.speed || 1.0;
      bgVideo.classList.remove('hidden');
      bgVideo.play().catch(() => {});
    } else {
      try { bgVideo.pause(); } catch { /* ignore */ }
      bgVideo.removeAttribute('src');
      bgVideo.removeAttribute('poster');
      bgVideo.classList.add('hidden');
    }
  }

  const isXmas = song.album === 'Christmas Classics' || song.category === 'christmas';
  document.body.classList.toggle('christmas-mode', isXmas);

  const rendererOpts = {
    profile: lumiTransport.getStatus().profile || KEYBOARD_PROFILES.lumi48,
    playMode: mergedOpts.playMode,
    colorMode: mergedOpts.colorMode,
    venue,
    songCoverUrl: song.coverUrl,
    clipFrames: song.clipFrames || [],
    hasActiveVideo: hasRealVideo,
    isChristmas: isXmas,
    bpm: song.bpm || 100,
  };
  if (!waterfallRenderer) {
    waterfallRenderer = createWaterfallRenderer(canvas, {
      ...rendererOpts,
      onPointerNote: (evt) => handleMusicalInput(evt),
    });
    window.addEventListener('resize', () => waterfallRenderer?.resize());
  } else {
    waterfallRenderer.setOptions(rendererOpts);
  }
  waterfallRenderer.setLumiHardwareState({
    connected: lumiTransport.getStatus().connected,
    rgbReady: lumiTransport.getStatus().perKeyRgbState === 'ready',
  });
  waterfallRenderer.setLastPressedLabel('');
  waterfallRenderer.resize();

  if (!lyricsView) {
    lyricsView = createLyricsBandView(document.getElementById('lyrics-band'));
  }
  ensureSectionLoopMap();
  lastLoopWrapCount = 0;
  sectionLoopMap.setSong(currentChart, { isOperaBoss: song.isOperaBoss });
  if (extraOpts.catchyOnly === true) {
    enterCatchyOnly({ skipBackingPlay: true });
  } else if (extraOpts.abLoop) {
    const matched = sectionLoopMap.getSections().find((s) => Math.abs(s.startSec - extraOpts.abLoop.startSec) < 0.25);
    if (matched) {
      activeLoopSection = matched;
      sectionLoopMap.setActiveLoop(matched.id);
    }
  }
  renderStagePatternCard(playSession.getState().currentTime);

  pianoEngine.warmUp();
  pianoEngine.setVoice(saveState.activeVoiceId);
  if (song.audioUrl) {
    pianoEngine.loadBacking(song.audioUrl);
    pianoEngine.setWaitModeDuck(false);
    const startSec = playSession.getState().currentTime;
    if (!mergedOpts.waitMode) {
      await pianoEngine.playBacking(startSec, mergedOpts.speed);
    }
  } else {
    pianoEngine.pauseBacking();
  }

  lumiTransport.configureForColorFollow();
  lastFrameMs = performance.now();
  rafId = requestAnimationFrame(playLoop);
}

function syncPlayHudButtons(opts) {
  const pmBtn = document.getElementById('toggle-play-mode');
  pmBtn.textContent = opts.playMode === 'color_follow' ? '⬇️ Rhythm Drop + LUMI' : '🎹 Full Screen Keyboard';
  pmBtn.classList.toggle('active', opts.playMode === 'color_follow');

  const hintEl = document.getElementById('mixer-hint');
  if (hintEl) {
    hintEl.textContent = opts.playMode === 'color_follow'
      ? 'Watch the colored notes drop to the Hit Line & tap the matching glowing key on your bound LUMIs — 5 hits unlocks Grand Piano blend!'
      : 'Full Screen Keyboard active — physical LUMI MIDI, touch/mouse, or A–L keys all work!';
  }

  const cmBtn = document.getElementById('toggle-color-mode');
  if (cmBtn) {
    cmBtn.textContent = opts.colorMode === 'rainbow' ? '🌈 Rainbow Colors' : '👐 Hand Colors';
    cmBtn.classList.toggle('active', opts.colorMode === 'rainbow');
  }

  const st = playSession?.getState();
  const waitOn = st ? st.waitMode : Boolean(opts.waitMode);
  const wmBtn = document.getElementById('toggle-wait-mode');
  wmBtn.textContent = waitOn ? '⏸ Wait Drill: ON' : '🎵 Live Song Flow';
  wmBtn.classList.toggle('active', !waitOn);

  const hmBtn = document.getElementById('toggle-hand-mode');
  if (hmBtn) {
    const hm = opts.handMode || 'both';
    hmBtn.textContent = hm === 'R' ? '👉 Right Hand' : hm === 'L' ? '👈 Left Hand' : '👐 Both Hands';
    hmBtn.classList.toggle('active', hm !== 'both');
  }

  const mBtn = document.getElementById('toggle-metronome');
  if (mBtn) {
    const mOn = metronome.isEnabled();
    mBtn.textContent = mOn ? '🥁 Metronome: ON' : '🥁 Metronome: OFF';
    mBtn.classList.toggle('active', mOn);
  }

  const catchyBtn = document.getElementById('toggle-catchy-only');
  if (catchyBtn) {
    catchyBtn.textContent = activeCatchyOnly ? '⭐ Catchy Part: ON' : '⭐ Catchy Part Only';
    catchyBtn.classList.toggle('active', activeCatchyOnly);
  }

  const rBtn = document.getElementById('toggle-infinite-repeat');
  if (rBtn) {
    const isPlaylist = Boolean(currentSongMeta?.isBelieveLesson && practiceOpts.believePlaylistLoop);
    const rOn = Boolean(practiceOpts.infiniteRepeat);
    rBtn.textContent = isPlaylist ? '♾️ All 5 Loop: ON' : rOn ? '🔁 Infinite Repeat: ON' : '🔁 Repeat: OFF';
    rBtn.classList.toggle('active', rOn);
  }

  const dynOn = st ? st.dynamicDifficulty : Boolean(opts.dynamicDifficulty);
  const curTier = st?.currentTier || opts.tier || 1;
  const tierBtn = document.getElementById('toggle-auto-tier');
  if (tierBtn) {
    tierBtn.textContent = dynOn ? '⚡ Auto' : '🔒 Locked';
    tierBtn.classList.toggle('active', dynOn);
  }
  const stageAuto = document.getElementById('stage-auto-toggle');
  if (stageAuto) {
    stageAuto.textContent = dynOn ? '⚡ AUTO RAMP' : `🔒 LOCKED T${curTier}`;
    stageAuto.classList.toggle('auto-on', dynOn);
  }
  const stageLabel = document.getElementById('stage-tier-label');
  if (stageLabel) {
    stageLabel.textContent = formatTierLabel(curTier);
  }
  const spEl = document.getElementById('play-speed');
  if (spEl) spEl.value = String(opts.speed || 1);

  document.querySelectorAll('.tier-btn, .stage-tier-btn').forEach((b) => {
    const tNum = Number(b.dataset.tier);
    b.classList.toggle('active', tNum === curTier);
    b.title = formatTierLabel(tNum);
  });
}

function stopPlayLoop() {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = null;
  metronome.reset();
  releaseAllHeldNotes();
  pianoEngine.pauseBacking();
  const bgVideo = document.getElementById('stage-bg-video');
  if (bgVideo) {
    try { bgVideo.pause(); } catch { /* ignore */ }
  }
  lumiTransport.clearAllLights();
}

function playLoop(nowMs) {
  if (!playSession || activeView !== 'play') return;
  const dt = Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000));
  lastFrameMs = nowMs;

  if (!paused) {
    let st = playSession.tick(dt);
    // Keep live-tempo clock tightly locked to backing audio so screen & LUMI lights NEVER drift from the song!
    const wrappedOnThisFrame = Boolean(st.abLoop && st.loopWrapCount !== lastLoopWrapCount);
    if (!st.waitMode && !st.finished && !wrappedOnThisFrame && pianoEngine.isBackingPlaying()) {
      if (playSession.syncClock(pianoEngine.getCurrentTime())) {
        st = playSession.getState();
      }
    }
    // Live BPM woodblock metronome (auto-pauses cleanly while waiting on a key in Wait Mode!)
    metronome.update(st.currentTime, currentChart?.bpm || currentSongMeta?.bpm || 100, 4, st.waitMode && st.waitingForKeys);
    // If an A-B section loop wrapped back to startSec, smoothly seek the backing audio & music video back too!
    if (wrappedOnThisFrame) {
      lastLoopWrapCount = st.loopWrapCount;
      const bgVideo = document.getElementById('stage-bg-video');
      if (bgVideo && bgVideo.src && bgVideo.duration > 30) {
        try { bgVideo.currentTime = st.abLoop.startSec % bgVideo.duration; } catch { /* ignore */ }
      }
      if (!st.waitMode) {
        pianoEngine.playBacking(st.abLoop.startSec, practiceOpts.speed).catch(() => {});
      }
    }
    // Keep full-length music video synced cleanly to the song clock!
    const bgVideo = document.getElementById('stage-bg-video');
    if (bgVideo && bgVideo.src && bgVideo.readyState >= 2 && bgVideo.duration > 30) {
      const targetVt = st.currentTime % bgVideo.duration;
      if (Math.abs((bgVideo.currentTime || 0) - targetVt) > 0.65) {
        try { bgVideo.currentTime = targetVt; } catch { /* ignore */ }
      }
    }
    lumiTransport.lightKeys(st.litTargetKeys, activeInputNotes);

    // Keep music & HD video flowing smoothly between notes in Wait Mode, pausing cleanly ONLY while waiting on a key!
    if (st.waitMode) {
      if (st.shouldPlayBacking) {
        pianoEngine.setWaitModeDuck(false);
        pianoEngine.playBacking(st.currentTime, st.effectiveSpeed).catch(() => {});
        if (bgVideo && bgVideo.src && bgVideo.paused) {
          bgVideo.play().catch(() => {});
        }
      } else {
        if (pianoEngine.isBackingPlaying()) pianoEngine.pauseBacking();
        if (bgVideo && bgVideo.src && !bgVideo.paused) {
          try { bgVideo.pause(); } catch { /* ignore */ }
        }
      }
    }

    document.getElementById('hud-streak').textContent = String(st.streak);
    document.getElementById('hud-acc').textContent = `${st.accuracyPct}%`;
    document.getElementById('hud-score').textContent = String(st.scorePoints);
    const progressFrac = activeCatchyOnly && activeLoopSection
      ? Math.max(
          0,
          Math.min(
            1,
            (st.currentTime - activeLoopSection.startSec) /
              Math.max(0.5, activeLoopSection.endSec - activeLoopSection.startSec)
          )
        )
      : st.progress;
    document.getElementById('play-progress').style.width = `${(progressFrac * 100).toFixed(1)}%`;
    const stageLabel = document.getElementById('stage-tier-label');
    if (stageLabel) stageLabel.textContent = formatTierLabel(st.currentTier);
    document.querySelectorAll('.tier-btn, .stage-tier-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.tier) === st.currentTier);
    });

    if (st.streak >= 25 && st.streak % 25 === 0 && st.streak !== lastSweepStreak) {
      lastSweepStreak = st.streak;
      lumiTransport.sendComboSweep();
    }

    lyricsView?.render(currentLyrics, currentSongMeta, st.currentTime);
    sectionLoopMap?.updatePlayhead(st.currentTime);
    renderStagePatternCard(st.currentTime);
    waterfallRenderer?.render(st, playSession.getUpcomingNotes(3.5), activeInputNotes, nowMs);

    if (jamClient.getState().connected && nowMs - lastJamScoreTickMs >= 1000) {
      lastJamScoreTickMs = nowMs;
      jamClient.sendScoreTick({ score: st.scorePoints, combo: st.streak, accuracy: st.accuracyPct });
    }

    if (st.finished) {
      if (practiceOpts.infiniteRepeat && currentSongMeta) {
        infiniteRepeatLap += 1;
        const carryStreak = st.streak || 0;
        if (currentSongMeta.isBelieveLesson) {
          let nextLessonId = currentSongMeta.id;
          if (practiceOpts.believePlaylistLoop) {
            const idx = BELIEVE_LESSONS.findIndex((l) => l.id === currentSongMeta.id);
            nextLessonId = BELIEVE_LESSONS[(idx + 1) % BELIEVE_LESSONS.length].id;
            showToast(`♾️ Back-to-Back Lesson #${infiniteRepeatLap} — streak ${carryStreak} carried!`);
          } else {
            showToast(`🔁 Infinite Repeat #${infiniteRepeatLap} — keep your ${carryStreak} streak rolling!`);
          }
          startBelieveLesson(nextLessonId, {
            handMode: practiceOpts.handMode,
            tier: practiceOpts.tier,
            speed: practiceOpts.speed,
            waitMode: practiceOpts.waitMode,
            dynamicDifficulty: practiceOpts.dynamicDifficulty,
            initialStreak: carryStreak,
          });
          return;
        }
        showToast(`🔁 Repeating "${currentSongMeta.title}" (Lap #${infiniteRepeatLap} · Streak ${carryStreak})!`);
        startSong(currentSongMeta.id, { initialStreak: carryStreak });
        return;
      }
      finishActiveSong();
      return;
    }
  } else {
    const st = playSession.getState();
    lumiTransport.lightKeys(st.litTargetKeys, activeInputNotes);
    waterfallRenderer?.render(st, playSession.getUpcomingNotes(3.5), activeInputNotes, nowMs);
  }

  rafId = requestAnimationFrame(playLoop);
}

function handleMusicalInput(evt) {
  if (!evt || typeof evt.midi !== 'number') return;
  const profile = lumiTransport.getStatus().profile || KEYBOARD_PROFILES.lumi48;
  const midi = foldNoteIntoWindow(evt.midi, profile);

  if (evt.type === 'on') {
    activeInputNotes.add(midi);
    waterfallRenderer?.setLastPressedLabel(`${midiToNoteName(evt.midi)} (MIDI ${evt.midi})`);
    if (evt.source !== 'remote' && jamClient.getState().connected) {
      jamClient.sendNoteOn({ midi, vel: evt.velocity || 96, hand: midi < 60 ? 'L' : 'R' });
      recordJamPeerNote(jamClient.getState().peerId, jamClient.getState().name, midi);
    }

    if (activeView === 'play' && playSession && !paused) {
      const res = playSession.handleNoteOn(midi, evt.velocity || 96);
      const st = playSession.getState();

      // Live Press Study — records every press so our Diagnostic Coach builds custom training drills!
      pressStudy.recordPress({
        midi,
        hand: midi < 60 ? 'L' : 'R',
        hit: res.hit,
        signedErrMs: res.signedErrMs ?? null,
        velocity: evt.velocity || 96,
        judgement: res.judgement || '',
      });

      // Smart On-Time Grand Piano Sound:
      // - Wrong keys & off-time taps stay 100% SILENT so mistakes NEVER clash with the real musicians!
      // - Every RIGHT key pressed AT THE RIGHT TIME plays the real Yamaha C5 Concert Grand Piano immediately,
      //   swelling even richer as your streak builds!
      if (!practiceOpts.smartPianoBlend) {
        pianoEngine.noteOn(midi, evt.velocity || 96);
      } else if (res.hit) {
        const blendFactor = Math.min(1.0, 0.72 + Math.min(6, st.streak) * 0.05);
        const blendedVel = Math.round(Math.max(76, Math.min(122, (evt.velocity || 104) * blendFactor)));
        pianoEngine.noteOn(res.matchedMidi || midi, blendedVel);
      }

      const toast = document.getElementById('judgement-toast');
      if (res.hit) {
        waterfallRenderer?.spawnHitBurst(midi, midi < 60 ? 'L' : 'R');
        toast.textContent = res.judgement.toUpperCase() + '!';
        toast.style.color = res.judgement === 'Perfect' ? '#34d399' : '#fbbf24';
      } else if (res.penalized) {
        toast.textContent = 'OFF KEY';
        toast.style.color = '#f43f5e';
      }
      clearTimeout(handleMusicalInput._jt);
      handleMusicalInput._jt = setTimeout(() => { if (toast) toast.textContent = ''; }, 550);
    } else {
      // Outside live song playback (Home / Venues & Voices test), always let user hear the real piano!
      pianoEngine.noteOn(midi, evt.velocity || 96);
    }
  } else if (evt.type === 'off') {
    activeInputNotes.delete(midi);
    pianoEngine.noteOff(midi);
    if (evt.source !== 'remote' && jamClient.getState().connected) {
      jamClient.sendNoteOff({ midi });
    }
    if (activeView === 'play' && playSession) {
      playSession.handleNoteOff(midi);
    }
  }
}

function finishActiveSong() {
  if (!playSession || !currentSongMeta) return;
  stopPlayLoop();

  const cameraOverlay = lastCameraMetrics
    ? {
        handForm: lastCameraMetrics.handFormScore,
        activeFaults: lastCameraMetrics.faults || [],
        cleanHabits: lastCameraMetrics.faults?.length ? [] : ['wrist_drop_below_keybed', 'finger_collapse_knuckle', 'posture_bench_lean'],
      }
    : null;

  const runResult = playSession.finalizeResult(cameraOverlay);
  const outcome = saveStore.recordRunResult(saveState, runResult);
  saveState = outcome.state;
  updateTopBar();

  const hasQueue = setlist.list().length > 0;
  const nextHandler = hasQueue
    ? () => {
        const adv = setlist.advance(runResult.streak);
        if (adv.songId) startSong(adv.songId, { initialStreak: adv.carriedStreak });
        else switchView('wheel');
      }
    : null;

  switchView('results');
  renderResultsCoachView(document.getElementById('view-results'), {
    song: currentSongMeta,
    runResult,
    progressionOutcome: outcome,
    saveState,
    pressDiagnosis: pressStudy.getDiagnosis(),
    onRunPrescription: (rx) => runCoachPrescription(rx),
    onRetry: () => currentSongMeta.isBelieveLesson ? startBelieveLesson(currentSongMeta.id) : startSong(currentSongMeta.id),
    onPracticeHardest8Bars: () => startSong(currentSongMeta.id, { waitMode: true, abLoop: runResult.hardest8Bars, speed: 0.75 }),
    onNextSong: nextHandler,
    onBackToWheel: () => switchView('wheel'),
  });
}

function wireGlobalControls() {
  document.getElementById('nav-home').addEventListener('click', () => switchView('home'));
  document.querySelectorAll('.nav-btn').forEach((b) => {
    b.addEventListener('click', () => switchView(b.dataset.view));
  });

  document.getElementById('btn-lumi-status').addEventListener('click', async () => {
    const st = lumiTransport.getStatus();
    if (!st.connected) {
      await lumiTransport.init();
      updateTopBar();
    }
    const ok = lumiTransport.runLedSelfTest();
    showToast(ok ? 'LUMI Keys connected — sweeping rainbow chromatic test lights (incl. Eb4)!' : 'No USB LUMI Keys detected. Plug in via USB in Chrome/Edge.');
  });

  document.getElementById('btn-cam-toggle').addEventListener('click', async () => {
    const btn = document.getElementById('btn-cam-toggle');
    const pip = document.getElementById('camera-pip');
    if (!cameraCoach) {
      cameraCoach = createCameraCoach({
        videoEl: document.getElementById('coach-video'),
        overlayCanvasEl: document.getElementById('coach-overlay'),
        onMetrics: (m) => {
          lastCameraMetrics = m;
          if (m.throttledCue) {
            document.getElementById('coach-live-cue').textContent = m.throttledCue;
          }
        },
        onAirExpression: (lvl) => pianoEngine.setAirExpression(lvl),
        onGesture: (g) => {
          if (activeView === 'wheel' && (g === 'wheel_next' || g === 'wheel_prev')) {
            document.getElementById(g === 'wheel_next' ? 'wheel-next' : 'wheel-prev')?.click();
          }
        },
      });
    }
    if (cameraCoach.getStatus().active) {
      cameraCoach.stop();
      lastCameraMetrics = null;
      pianoEngine.setAirExpression(0);
      pip.classList.add('hidden');
      btn.classList.remove('connected');
      btn.textContent = '📷 Camera Coach: OFF';
    } else {
      const res = await cameraCoach.start();
      if (res.active) {
        pip.classList.remove('hidden');
        btn.classList.add('connected');
        btn.textContent = `📷 Orbital Coach: ON`;
        showToast('Orbital Frames Camera Coach active — 100% private on-device!');
      } else {
        showToast('Camera unavailable or permission declined — playing cleanly without webcam.');
      }
    }
  });

  document.getElementById('btn-mic-toggle').addEventListener('click', async () => {
    const btn = document.getElementById('btn-mic-toggle');
    if (micListener.isRunning()) {
      micListener.stop();
      btn.classList.remove('connected');
      btn.textContent = '🎙 Mic: OFF';
    } else {
      const res = await micListener.start();
      if (res.ok) {
        btn.classList.add('connected');
        btn.textContent = '🎙 Mic: LISTENING';
        showToast('Quiet / Headphone Mic Listener active for acoustic piano!');
      } else {
        showToast('Microphone unavailable or permission denied.');
      }
    }
  });

  // Play view controls — update in-place WITHOUT wiping score or streak!
  document.getElementById('play-back').addEventListener('click', () => switchView('wheel'));
  document.getElementById('toggle-play-mode').addEventListener('click', () => {
    practiceOpts.playMode = practiceOpts.playMode === 'color_follow' ? 'waterfall' : 'color_follow';
    waterfallRenderer?.setOptions({ playMode: practiceOpts.playMode });
    syncPlayHudButtons(practiceOpts);
    document.getElementById('hud-song-sub').textContent = `${currentSongMeta?.album || ''} · ${practiceOpts.playMode === 'color_follow' ? 'LUMI Color-Follow (Eyes on Keys)' : 'Falling Waterfall + Keys'}`;
  });
  document.getElementById('toggle-color-mode')?.addEventListener('click', () => {
    practiceOpts.colorMode = practiceOpts.colorMode === 'rainbow' ? 'hands' : 'rainbow';
    waterfallRenderer?.setOptions({ colorMode: practiceOpts.colorMode });
    lumiTransport.setColorMode(practiceOpts.colorMode);
    syncPlayHudButtons(practiceOpts);
  });
  document.getElementById('toggle-wait-mode').addEventListener('click', async () => {
    practiceOpts.waitMode = !practiceOpts.waitMode;
    persistPrefs(practiceOpts);
    if (playSession) {
      playSession.setWaitMode(practiceOpts.waitMode);
      pianoEngine.setWaitModeDuck(false);
      if (practiceOpts.waitMode) {
        if (playSession.getState().waitingForKeys) pianoEngine.pauseBacking();
      } else if (!paused) {
        await pianoEngine.playBacking(playSession.getState().currentTime, practiceOpts.speed);
      }
      syncPlayHudButtons(practiceOpts);
    }
    showToast(practiceOpts.waitMode ? '⏸ Wait Mode ON — full song waits gently at every glowing key!' : '🎵 Live Song Flow ON!');
  });
  document.getElementById('toggle-hand-mode')?.addEventListener('click', () => {
    const order = ['both', 'R', 'L'];
    const next = order[(order.indexOf(practiceOpts.handMode || 'both') + 1) % order.length];
    practiceOpts.handMode = next;
    persistPrefs(practiceOpts);
    if (currentSongMeta?.isBelieveLesson) {
      startBelieveLesson(currentSongMeta.id, { handMode: next, tier: next === 'both' ? Math.max(2, practiceOpts.tier) : 1 });
    } else if (currentSongMeta) {
      startSong(currentSongMeta.id, { handMode: next, catchyOnly: activeCatchyOnly });
    }
    showToast(next === 'R' ? '👉 Right Hand Only — master melody first!' : next === 'L' ? '👈 Left Hand Only — lock in bass/chords!' : '👐 Both Hands Together!');
  });
  document.getElementById('toggle-metronome')?.addEventListener('click', () => {
    const next = !metronome.isEnabled();
    metronome.setEnabled(next);
    syncPlayHudButtons(practiceOpts);
    showToast(next ? '🥁 Woodblock Metronome ON — lock onto Beat 1 (TOC)!' : 'Metronome OFF');
  });
  document.getElementById('toggle-catchy-only')?.addEventListener('click', () => {
    if (!playSession || !sectionLoopMap) return;
    if (activeCatchyOnly) {
      exitCatchyOnly();
    } else {
      const hook = enterCatchyOnly();
      if (!hook) {
        showToast('No catchy hook section available for this song.');
      }
    }
  });
  document.getElementById('toggle-infinite-repeat')?.addEventListener('click', () => {
    if (currentSongMeta?.isBelieveLesson && practiceOpts.infiniteRepeat && !practiceOpts.believePlaylistLoop) {
      // Cycle: Repeat This Lesson -> Loop All 5 Lessons Back-to-Back -> OFF
      practiceOpts.believePlaylistLoop = true;
      showToast('♾️ Endless Believe Academy ON — looping all 5 lessons back-to-back!');
    } else if (practiceOpts.infiniteRepeat) {
      practiceOpts.infiniteRepeat = false;
      practiceOpts.believePlaylistLoop = false;
      showToast('🔁 Infinite Repeat OFF — song will grade at the end.');
    } else {
      practiceOpts.infiniteRepeat = true;
      practiceOpts.believePlaylistLoop = false;
      showToast('🔁 Infinite Repeat ON — loops this song/lesson back-to-back forever!');
    }
    persistPrefs(practiceOpts);
    syncPlayHudButtons(practiceOpts);
  });
  const toggleAutoRamp = () => {
    practiceOpts.dynamicDifficulty = !practiceOpts.dynamicDifficulty;
    persistPrefs(practiceOpts);
    if (playSession) {
      playSession.setDynamicDifficulty(practiceOpts.dynamicDifficulty);
      syncPlayHudButtons(practiceOpts);
    }
    showToast(practiceOpts.dynamicDifficulty ? 'Auto-Ramp ON — difficulty adapts as you cruise!' : `Difficulty LOCKED at Tier ${playSession?.getState().currentTier || practiceOpts.tier}`);
  };
  document.getElementById('toggle-auto-tier')?.addEventListener('click', toggleAutoRamp);
  document.getElementById('stage-auto-toggle')?.addEventListener('click', toggleAutoRamp);

  document.querySelectorAll('.tier-btn, .stage-tier-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetTier = Number(btn.dataset.tier);
      practiceOpts.tier = targetTier;
      practiceOpts.dynamicDifficulty = false;
      persistPrefs(practiceOpts);
      if (playSession) {
        playSession.setDynamicDifficulty(false);
        playSession.setTier(targetTier);
        syncPlayHudButtons(practiceOpts);
      }
      showToast(`🔒 Locked: ${formatTierLabel(targetTier)}`);
    });
  });
  document.getElementById('btn-play-pause').addEventListener('click', () => {
    paused = !paused;
    document.getElementById('btn-play-pause').textContent = paused ? '▶ Resume' : '⏯ Pause';
    const st = playSession?.getState();
    const bgVideo = document.getElementById('stage-bg-video');
    if (paused) {
      pianoEngine.pauseBacking();
      if (bgVideo) try { bgVideo.pause(); } catch { /* ignore */ }
    } else {
      if (st && !st.waitMode) pianoEngine.playBacking(st.currentTime, practiceOpts.speed);
      if (bgVideo && bgVideo.src) bgVideo.play().catch(() => {});
    }
  });

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch { /* ignore */ }
  };
  document.getElementById('btn-fullscreen')?.addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', () => {
    const isFs = Boolean(document.fullscreenElement);
    document.body.classList.toggle('is-fullscreen', isFs);
    const fsBtn = document.getElementById('btn-fullscreen');
    if (fsBtn) {
      fsBtn.textContent = isFs ? '✕ Exit Full' : '⛶ Fullscreen';
      fsBtn.classList.toggle('active', isFs);
    }
    setTimeout(() => waterfallRenderer?.resize(), 60);
  });

  document.getElementById('btn-finish-now').addEventListener('click', () => finishActiveSong());

  document.getElementById('vol-backing').addEventListener('input', (e) => {
    pianoEngine.setBackingVolume(Number(e.target.value) / 100);
  });
  document.getElementById('vol-piano').addEventListener('input', (e) => {
    pianoEngine.setPianoVolume(Number(e.target.value) / 100);
  });
  document.getElementById('play-speed').addEventListener('change', (e) => {
    practiceOpts.speed = Number(e.target.value);
    if (playSession) {
      playSession.setSpeed(practiceOpts.speed);
      const st = playSession.getState();
      if (!st.waitMode && !paused) pianoEngine.playBacking(st.currentTime, practiceOpts.speed);
    }
  });

  // Notification bell toggle & outside click close
  const bellBtn = document.getElementById('btn-notif-bell');
  const notifDrawerEl = document.getElementById('notif-drawer');
  bellBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    openNotifDrawer(!notifDrawerOpen);
  });
  document.addEventListener('click', (e) => {
    if (!notifDrawerOpen) return;
    if (notifDrawerEl && !notifDrawerEl.contains(e.target) && !bellBtn?.contains(e.target)) {
      openNotifDrawer(false);
    }
  });

  // Modal Escape / backdrop dismissal
  const ficheModal = document.getElementById('fiche-modal');
  ficheModal.addEventListener('click', (e) => {
    if (e.target === ficheModal) ficheModal.classList.add('hidden');
  });
  const tipModal = document.getElementById('tip-modal');
  tipModal?.addEventListener('click', (e) => {
    if (e.target === tipModal) tipModal.classList.add('hidden');
  });

  // Unlock WebAudio & preload Yamaha C5 Grand Piano samples on the very first click/tap/key!
  const unlockAudio = () => pianoEngine.warmUp();
  window.addEventListener('pointerdown', unlockAudio, { once: true });
  window.addEventListener('keydown', unlockAudio, { once: true });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      ficheModal.classList.add('hidden');
      tipModal?.classList.add('hidden');
      if (notifDrawerOpen) openNotifDrawer(false);
      return;
    }
    if (e.repeat || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    const midi = QWERTY_MAP[e.code];
    if (midi !== undefined) handleMusicalInput({ type: 'on', midi, velocity: 98, source: 'qwerty' });
  });
  window.addEventListener('keyup', (e) => {
    const midi = QWERTY_MAP[e.code];
    if (midi !== undefined) handleMusicalInput({ type: 'off', midi, velocity: 0, source: 'qwerty' });
  });
  window.addEventListener('beforeunload', () => {
    lumiTransport.dispose();
    pianoEngine.dispose();
  });
}

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function boot() {
  wireGlobalControls();
  window.addEventListener('pointerdown', () => pianoEngine.warmUp(), { once: true });
  lumiTransport.onNoteEvent((evt) => {
    pianoEngine.warmUp();
    handleMusicalInput(evt);
  });
  lumiTransport.onStatusChange((st) => {
    if (!st.connected) releaseAllHeldNotes();
    if (st.connected && st.profile && waterfallRenderer) {
      waterfallRenderer.setOptions({ profile: st.profile });
    }
    updateTopBar();
  });
  await lumiTransport.init();

  try {
    const resp = await fetch('/data/catalog.json');
    catalog = await resp.json();
    baseCatalogSongs = Array.isArray(catalog.songs) ? [...catalog.songs] : [];
    baseCatalogAlbums = Array.isArray(catalog.albums) ? [...catalog.albums] : [];
    if (catalog.featuredSongId) selectedSongId = catalog.featuredSongId;
  } catch {
    showToast('Catalog still loading...');
  }

  updateTopBar();
  updateAmbientBackdrop();
  renderHome();

  // Non-blocking background load of Offline Vault + Community Uploads + Social + Release Notifications
  refreshOfflineVault().catch(() => {});
  refreshSocialHandles().catch(() => {});
  refreshReleaseNotifications({ showToastOnNew: false }).catch(() => {});
  setInterval(() => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      refreshReleaseNotifications({ showToastOnNew: true }).catch(() => {});
    }
  }, 45000);
  listCommunitySongs({ limit: 40 })
    .then((res) => {
      const list = Array.isArray(res) ? res : Array.isArray(res?.songs) ? res.songs : [];
      if (list.length > 0) mergeCommunitySongsIntoCatalog(list);
    })
    .catch(() => {});

  // Handle URL deep links (?view=, ?jam=, ?gh=, ?code=, ?order_id=, ?session_id=)
  if (typeof window !== 'undefined' && window.location.search) {
    const params = new URLSearchParams(window.location.search);
    const viewParam = String(params.get('view') || '').trim().toLowerCase();
    const orderId = params.get('order_id');
    const sessionId = params.get('session_id');
    const shareCodeParam = params.get('code');
    const jamRoomParam = params.get('jam');
    const ghParam = params.get('gh');
    const albumSlugParam = params.get('album') || '';
    if (viewParam === 'docs') {
      switchView('docs');
    } else if (viewParam === 'upload') {
      setCreatorStudioSubTab('studio');
      switchView('creator');
    } else if (viewParam === 'github') {
      setCreatorStudioSubTab('github');
      switchView('creator');
    } else if (viewParam === 'boards') {
      setCreatorStudioSubTab('boards');
      switchView('creator');
    } else if (['believe', 'wheel', 'jam', 'teachers', 'creator', 'studio'].includes(viewParam)) {
      switchView(viewParam);
    } else if (jamRoomParam) {
      switchView('jam');
      joinOrCreateJamRoom({ room: jamRoomParam, name: 'Bandmate', isPublic: true });
      try { window.history.replaceState({}, '', window.location.pathname); } catch { /* ignore */ }
    } else if (ghParam) {
      (async () => {
        try {
          const res = await inspectCustomGithubRepo(ghParam);
          if (res.ok && res.albums?.length) {
            const picked = albumSlugParam
              ? (res.albums.find((a) => String(a.id || '').toLowerCase() === albumSlugParam.toLowerCase()) || res.albums[0])
              : res.albums[0];
            if (picked.tracks?.length) {
              openGithubAlbumOnSongWheel(picked);
            } else if (picked.manifestUrl) {
              const loaded = await loadGithubAlbumManifest(picked.manifestUrl);
              openGithubAlbumOnSongWheel(loaded);
            } else {
              searchGithubInCreatorStudio(ghParam);
              switchView('creator');
            }
          } else {
            searchGithubInCreatorStudio(ghParam);
            switchView('creator');
          }
        } catch {
          searchGithubInCreatorStudio(ghParam);
          switchView('creator');
        } finally {
          try { window.history.replaceState({}, '', window.location.pathname); } catch { /* ignore */ }
        }
      })();
    } else if (shareCodeParam) {
      loadShareCode(shareCodeParam).finally(() => {
        try { window.history.replaceState({}, '', window.location.pathname); } catch { /* ignore */ }
      });
    } else if (orderId) {
      checkSingleSongOrderStatus(orderId)
        .then((res) => {
          const code = res?.shareCode || res?.song?.shareCode;
          if (code) {
            showToast(`🎉 Song wired & live! Share Code: ${code}`);
            listCommunitySongs({ limit: 40 })
              .then((r) => mergeCommunitySongsIntoCatalog(Array.isArray(r) ? r : r?.songs || []))
              .catch(() => {});
          } else {
            showToast(`Order ${orderId} status: ${res?.status || 'processing'}`);
          }
        })
        .catch(() => {})
        .finally(() => {
          try { window.history.replaceState({}, '', window.location.pathname); } catch { /* ignore */ }
        });
    } else if (sessionId) {
      checkSubscriberOrderStatus(sessionId)
        .then((res) => {
          const code = res?.passCode || res?.pass?.code;
          if (code) {
            try { localStorage.setItem('shiosaki_subscriber_pass_v1', code); } catch { /* ignore */ }
            showToast(`👑 Subscriber Pass LIVE: ${code} — DAWG Gen Engine unlocked!`);
          } else {
            showToast(`Subscription checkout status: ${res?.status || 'active'}`);
          }
        })
        .catch(() => {})
        .finally(() => {
          try { window.history.replaceState({}, '', window.location.pathname); } catch { /* ignore */ }
        });
    }
  }

  window.__SHIOSAKI_KEYS__ = {
    startSong,
    playDynamicSong: (songObj, opts = {}) => startSong(songObj, opts),
    renderCreatorStudio,
    renderDocs,
    loadShareCode,
    refreshOfflineVault,
    setCreatorSubTab: (tab) => {
      setCreatorStudioSubTab(tab);
      if (activeView === 'creator') renderCreatorStudio();
    },
    startTeacherLesson,
    jam: {
      getState: () => jamClient.getState(),
      joinRoom: (opts) => joinOrCreateJamRoom(opts),
      leaveRoom: () => {
        jamClient.disconnect();
        renderJamStageStrip();
        if (activeView === 'jam') renderJamRooms();
      },
      sendNoteOn: (payload) => jamClient.sendNoteOn(payload),
      sendSyncStart: (payload) => jamClient.sendSyncStart(payload),
    },
    openDirectTipModal,
    refreshNotifications: refreshReleaseNotifications,
    openNotifDrawer,
    openGithubAlbumOnSongWheel,
    startBelieveLesson,
    switchView,
    handleMusicalInput,
    enterCatchyOnly: () => enterCatchyOnly(),
    exitCatchyOnly: () => exitCatchyOnly(),
    getCatchyOnly: () => activeCatchyOnly,
    jumpToCatchiestHook: () => {
      const hook = sectionLoopMap?.getCatchiestHook?.();
      if (hook) sectionLoopMap.selectSectionById(hook.id);
      return hook || null;
    },
    getCatalog: () => catalog,
    getPlayState: () => playSession?.getState() || null,
    getBackingPlaybackRate: () => pianoEngine.getPlaybackRate(),
    getLumiStatus: () => lumiTransport.getStatus(),
    getPressDiagnosis: () => pressStudy.getDiagnosis(),
    finishActiveSong,
  };
}

boot();
