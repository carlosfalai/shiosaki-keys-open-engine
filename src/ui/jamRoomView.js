import { UI_ART } from './artManifest.js';
import { listLiveJamRooms } from '../creator/communityApi.js';
import { normalizeRoomCode } from '../jam/jamClient.js';
import { midiToNoteName, isBlackKey } from '../midi/keyMapper.js';

const JAM_PIANO_KEYS = Array.from({ length: 18 }, (_, i) => 60 + i); // C4..F5

const jamUi = {
  lobbyRooms: [],
  lobbyLoading: false,
  lobbyLoadedOnce: false,
  joinCodeInput: '',
  roomTitle: 'Harbor Night Jam',
  playerName: '',
  tripcodeInput: '',
  mode: 'coop_split', // 'coop_split' | 'duel' | 'free_jam'
  isPublic: true,
  selectedSongId: '',
  recentNoteByPeer: new Map(), // peerId -> { note, atMs }
  liveFeed: [], // [{ text, at }]
};

export function pushJamFeedItem(text) {
  const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  jamUi.liveFeed.unshift({ text: String(text || ''), at: ts });
  if (jamUi.liveFeed.length > 24) jamUi.liveFeed.length = 24;
}

export function recordJamPeerNote(peerId, peerName, midi) {
  const noteName = midiToNoteName(midi) || `MIDI ${midi}`;
  jamUi.recentNoteByPeer.set(String(peerId || peerName || 'peer'), {
    note: noteName,
    atMs: Date.now(),
  });
}

export function prefillJamSong(songId) {
  if (songId) jamUi.selectedSongId = songId;
}

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'SHIO';
  for (let i = 0; i < 4; i += 1) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function modeLabel(mode) {
  if (mode === 'duel') return '⚔️ Live Score Battle';
  if (mode === 'free_jam') return '🎹 Free-Jam Open Piano';
  return '🤝 Co-op Split-Hands Duet';
}

export function renderJamRoomView(
  containerEl,
  {
    jamState,
    catalogSongs = [],
    offlineSongs = [],
    lumiConnected = false,
    onCreateOrJoinRoom,
    onLeaveRoom,
    onSelectRole,
    onSelectSong,
    onSyncLaunch,
    onSendCheer,
    onBeamOfflineSong,
    onLocalPianoKey,
    onToast,
  } = {}
) {
  if (!containerEl) return;

  const toast = (m) => onToast?.(m);
  const st = jamState || { connected: false, peers: [] };
  const connected = Boolean(st.connected && st.roomCode);

  if (!jamUi.selectedSongId && catalogSongs.length > 0) {
    jamUi.selectedSongId = catalogSongs[0].id;
  }

  const rerender = () =>
    renderJamRoomView(containerEl, {
      jamState,
      catalogSongs,
      offlineSongs,
      lumiConnected,
      onCreateOrJoinRoom,
      onLeaveRoom,
      onSelectRole,
      onSelectSong,
      onSyncLaunch,
      onSendCheer,
      onBeamOfflineSong,
      onLocalPianoKey,
      onToast,
    });

  async function refreshLobby(silent = false) {
    if (jamUi.lobbyLoading) return;
    jamUi.lobbyLoading = true;
    if (!silent) rerender();
    try {
      const rooms = await listLiveJamRooms();
      jamUi.lobbyRooms = Array.isArray(rooms) ? rooms : [];
      jamUi.lobbyLoadedOnce = true;
    } catch {
      jamUi.lobbyLoadedOnce = true;
    } finally {
      jamUi.lobbyLoading = false;
      rerender();
    }
  }

  if (!connected && !jamUi.lobbyLoadedOnce && !jamUi.lobbyLoading) {
    refreshLobby(true);
  }

  const songOptions = catalogSongs.slice(0, 80);
  const nowMs = Date.now();

  containerEl.innerHTML = `
    <div class="jam-shell">
      <div class="jam-hero" style="--hero-art: url('${esc(UI_ART.bgShotengaiRain)}')">
        <div class="jam-hero-copy">
          <div class="hero-eyebrow">🎹 100% IN-BROWSER · ZERO DOWNLOADS · LIVE MULTIPLAYER LUMI JAM</div>
          <h1>Jam Live With Friends on LUMI Keys</h1>
          <p>
            Play split-hand duets (Right Hand + Left Hand), score battles, or open free-jam sessions right inside your browser.
            Plug in your USB LUMI keyboard, tap the jam piano below, or invite a friend with one link!
          </p>
        </div>

        <div class="jam-join-box">
          <div class="share-code-head">🔑 JOIN ANY ROOM BY CODE</div>
          <div class="share-code-row">
            <input type="text" id="jam-code-input" class="creator-input" placeholder="e.g. SHIO4K9A" value="${esc(jamUi.joinCodeInput)}" />
            <button class="btn-gold" id="btn-jam-join-code">🎹 Join Room</button>
          </div>
          <div class="jam-hw-badge">
            ${lumiConnected ? '✓ Physical USB LUMI Ready for Live Jam' : '⌨️ Laptop Keys (A–L) &amp; Clickable Piano Ready (or Plug USB LUMI!)'}
          </div>
        </div>
      </div>

      ${!connected ? `
        <div class="jam-lobby-grid">
          <!-- CREATE LIVE JAM ROOM -->
          <section class="creator-section" id="jam-create-card">
            <div class="creator-sec-head">
              <div>
                <div class="modal-eyebrow">✨ START A LIVE SESSION</div>
                <h2>Create Live Jam Room</h2>
              </div>
            </div>

            <div class="door-form">
              <div class="creator-field">
                <label for="jam-room-title">Room Title</label>
                <input type="text" id="jam-room-title" class="creator-input" placeholder="Harbor Night Jam" value="${esc(jamUi.roomTitle)}" />
              </div>
              <div class="door-row-2">
                <div class="creator-field">
                  <label for="jam-player-name">Your Display Name</label>
                  <input type="text" id="jam-player-name" class="creator-input" placeholder="Anonymous Pianist" value="${esc(jamUi.playerName)}" />
                </div>
                <div class="creator-field">
                  <label for="jam-tripcode-input">Optional #Tripcode Badge</label>
                  <input type="password" id="jam-tripcode-input" class="creator-input" placeholder="Optional secret for !badge" value="${esc(jamUi.tripcodeInput)}" />
                </div>
              </div>

              <div class="door-row-2">
                <div class="creator-field">
                  <label for="jam-mode-select">Jam Mode</label>
                  <select id="jam-mode-select" class="creator-input">
                    <option value="coop_split" ${jamUi.mode === 'coop_split' ? 'selected' : ''}>🤝 Co-op Split-Hands Duet</option>
                    <option value="duel" ${jamUi.mode === 'duel' ? 'selected' : ''}>⚔️ Live Score Battle</option>
                    <option value="free_jam" ${jamUi.mode === 'free_jam' ? 'selected' : ''}>🎹 Free-Jam Open Piano</option>
                  </select>
                </div>
                <div class="creator-field">
                  <label for="jam-song-select">Song to Jam Together</label>
                  <select id="jam-song-select" class="creator-input">
                    ${songOptions.map((s) => `<option value="${esc(s.id)}" ${s.id === jamUi.selectedSongId ? 'selected' : ''}>${esc(s.title)} (${esc(s.album)})</option>`).join('')}
                  </select>
                </div>
              </div>

              <label class="rights-check-label">
                <input type="checkbox" id="jam-is-public" ${jamUi.isPublic ? 'checked' : ''} />
                <span>List in Autopilot Public Jam Lobby (auto-closes cleanly when everyone leaves)</span>
              </label>

              <button class="btn-gold btn-lg" id="btn-jam-create">🎹 Launch Live Jam Room Now</button>
            </div>
          </section>

          <!-- AUTOPILOT PUBLIC JAM LOBBY -->
          <section class="creator-section" id="jam-public-lobby">
            <div class="creator-sec-head">
              <div>
                <div class="modal-eyebrow">🌐 AUTOPILOT PUBLIC LOBBY · ZERO DOWNLOADS</div>
                <h2>Live Public Jam Rooms (${jamUi.lobbyRooms.length})</h2>
              </div>
              <button class="btn-ghost btn-sm" id="btn-jam-refresh-lobby">↻ Refresh Lobby</button>
            </div>

            ${jamUi.lobbyLoading ? `<p class="creator-sec-sub">Scanning active rooms...</p>` : ''}
            ${jamUi.lobbyRooms.length === 0 && !jamUi.lobbyLoading ? `
              <div class="community-empty">
                No public rooms active right now — create one on the left and share the <code>?jam=...</code> invite link with a friend!
              </div>
            ` : `
              <div class="jam-room-list">
                ${jamUi.lobbyRooms.map((r) => `
                  <div class="jam-lobby-row">
                    <div>
                      <div class="jam-lobby-title">
                        <strong>${esc(r.title || r.roomCode)}</strong>
                        <span class="code-chip">${esc(r.roomCode)}</span>
                        <span class="jam-mode-pill">${esc(modeLabel(r.mode))}</span>
                      </div>
                      <div class="jam-lobby-sub">
                        Host: ${esc(r.hostName || 'Anonymous')} · 👥 ${Number(r.peerCount || 1)} player(s) · 🎹 ${Number(r.lumiCount || 0)} LUMI · ${esc(r.songTitle || 'Open Jam')}
                      </div>
                    </div>
                    <button class="btn-primary btn-sm" data-join-lobby-room="${esc(r.roomCode)}">🎹 Join Room</button>
                  </div>
                `).join('')}
              </div>
            `}
          </section>
        </div>
      ` : `
        <!-- ACTIVE JAM ROOM CONSOLE -->
        <section class="creator-section jam-console-card" id="jam-active-console">
          <div class="jam-console-head">
            <div class="jam-console-title-row">
              <span class="code-chip jam-code-big" id="jam-active-code">${esc(st.roomCode)}</span>
              <div>
                <h2>${esc(modeLabel(st.mode))} · ${esc(st.songTitle || 'Open Piano Jam')}</h2>
                <div class="jam-console-meta">
                  <span class="jam-transport-badge">
                    ${st.transport === 'webrtc' ? '⚡ WebRTC Direct P2P' : st.transport === 'hybrid' ? '⚡ Hybrid P2P + Relay' : '🌐 Live Cloud Relay'}
                  </span>
                  <span>👥 ${st.peers?.length || 1} connected</span>
                </div>
              </div>
            </div>

            <div class="jam-console-top-btns">
              <button class="btn-secondary btn-sm" id="btn-jam-copy-link">🔗 Copy Invite Link (?jam=${esc(st.roomCode)})</button>
              <button class="btn-gold btn-sm" id="btn-jam-sync-launch">▶ 3-2-1 Sync Launch Together</button>
              <button class="btn-ghost btn-sm" id="btn-jam-leave">✕ Leave Room</button>
            </div>
          </div>

          <div class="jam-controls-bar">
            <div class="jam-role-group">
              <span>Your Hand Role:</span>
              ${[
                { id: 'both', label: '👐 Both' },
                { id: 'R', label: '👉 Right Hand' },
                { id: 'L', label: '👈 Left Hand' },
                { id: 'free', label: '🎹 Free Jam' },
              ].map((r) => `
                <button class="pill-btn ${st.role === r.id ? 'active' : ''}" data-jam-role="${r.id}">${r.label}</button>
              `).join('')}
            </div>

            <div class="jam-song-picker-inline">
              <select id="jam-active-song-select" class="creator-input">
                ${songOptions.map((s) => `<option value="${esc(s.id)}" ${s.id === (st.songId || jamUi.selectedSongId) ? 'selected' : ''}>${esc(s.title)}</option>`).join('')}
              </select>
              ${offlineSongs.length > 0 ? `
                <button class="btn-secondary btn-sm" id="btn-jam-beam-p2p">📡 Beam Offline Song P2P</button>
              ` : ''}
            </div>
          </div>

          <!-- LIVE BAND ROSTER & FEED -->
          <div class="jam-active-grid">
            <div class="jam-roster-panel">
              <div class="jam-panel-label">🎸 LIVE BAND ROSTER</div>
              <div class="jam-roster-list" id="jam-roster-list">
                ${(st.peers || []).map((p) => {
                  const isMe = p.peerId === st.peerId;
                  const recent = jamUi.recentNoteByPeer.get(p.peerId);
                  const noteFresh = recent && (nowMs - recent.atMs < 4000) ? recent.note : '';
                  return `
                    <div class="jam-peer-row ${isMe ? 'is-me' : ''}">
                      <div class="jam-peer-left">
                        <strong>${esc(p.name || 'Anonymous')}${isMe ? ' (You)' : ''}</strong>
                        ${p.tripcode ? `<span class="tripcode-pill">${esc(p.tripcode)}</span>` : ''}
                        <span class="jam-hw-chip">${p.hasLumi ? '🎹 LUMI' : '⌨️ Keys'}</span>
                        <span class="jam-role-chip">${esc(p.role || 'both')}</span>
                      </div>
                      <div class="jam-peer-right">
                        ${noteFresh ? `<span class="jam-note-flash">${esc(p.name || 'Peer')} · ${esc(noteFresh)}</span>` : ''}
                        ${typeof p.score === 'number' ? `<span class="jam-score-chip">★ ${p.score} · ${p.combo || 0}x</span>` : ''}
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>

              <div class="jam-cheers-row">
                <button class="btn-ghost btn-sm" data-jam-cheer="🔥 FIRE!">🔥 FIRE!</button>
                <button class="btn-ghost btn-sm" data-jam-cheer="🎹 CLEAN CHORD!">🎹 CLEAN CHORD!</button>
                <button class="btn-ghost btn-sm" data-jam-cheer="👏 ENCORE!">👏 ENCORE!</button>
                <button class="btn-ghost btn-sm" data-jam-cheer="🤝 NICE DUET!">🤝 NICE DUET!</button>
              </div>
            </div>

            <div class="jam-feed-panel">
              <div class="jam-panel-label">📡 LIVE ROOM ACTIVITY</div>
              <div class="jam-live-feed" id="jam-live-feed">
                ${jamUi.liveFeed.length === 0
                  ? '<div class="jam-feed-empty">Tap any key below or on your LUMI keyboard — your bandmates hear &amp; see it live!</div>'
                  : jamUi.liveFeed.map((f) => `<div class="jam-feed-item"><small>${esc(f.at)}</small> ${esc(f.text)}</div>`).join('')
                }
              </div>
            </div>
          </div>

          <!-- INTERACTIVE 2-OCTAVE IN-BROWSER JAM PIANO STRIP (C4..F5) -->
          <div class="jam-piano-wrap">
            <div class="jam-panel-label">🎹 LIVE IN-BROWSER JAM PIANO (CLICK OR PRESS A–L OR USB LUMI)</div>
            <div class="jam-piano-strip" id="jam-piano-strip">
              ${JAM_PIANO_KEYS.map((midi) => {
                const black = isBlackKey(midi);
                return `
                  <button
                    class="jam-key ${black ? 'is-black' : 'is-white'}"
                    data-jam-midi="${midi}"
                    title="${esc(midiToNoteName(midi))}"
                  >${esc(midiToNoteName(midi))}</button>
                `;
              }).join('')}
            </div>
          </div>
        </section>
      `}
    </div>
  `;

  // --- Wire Join by Code ---
  containerEl.querySelector('#jam-code-input')?.addEventListener('input', (e) => {
    jamUi.joinCodeInput = e.target.value;
  });
  containerEl.querySelector('#btn-jam-join-code')?.addEventListener('click', () => {
    const code = normalizeRoomCode(jamUi.joinCodeInput);
    onCreateOrJoinRoom?.({
      room: code,
      name: jamUi.playerName.trim() || 'Pianist',
      tripcode: jamUi.tripcodeInput.trim(),
      mode: jamUi.mode,
      isPublic: true,
      songId: jamUi.selectedSongId,
    });
  });

  if (!connected) {
    containerEl.querySelector('#jam-room-title')?.addEventListener('input', (e) => { jamUi.roomTitle = e.target.value; });
    containerEl.querySelector('#jam-player-name')?.addEventListener('input', (e) => { jamUi.playerName = e.target.value; });
    containerEl.querySelector('#jam-tripcode-input')?.addEventListener('input', (e) => { jamUi.tripcodeInput = e.target.value; });
    containerEl.querySelector('#jam-mode-select')?.addEventListener('change', (e) => { jamUi.mode = e.target.value; });
    containerEl.querySelector('#jam-song-select')?.addEventListener('change', (e) => { jamUi.selectedSongId = e.target.value; });
    containerEl.querySelector('#jam-is-public')?.addEventListener('change', (e) => { jamUi.isPublic = Boolean(e.target.checked); });

    containerEl.querySelector('#btn-jam-create')?.addEventListener('click', () => {
      const code = generateRoomCode();
      onCreateOrJoinRoom?.({
        room: code,
        title: jamUi.roomTitle.trim() || 'Harbor Night Jam',
        name: jamUi.playerName.trim() || 'Host Pianist',
        tripcode: jamUi.tripcodeInput.trim(),
        mode: jamUi.mode,
        isPublic: jamUi.isPublic,
        songId: jamUi.selectedSongId,
      });
    });

    containerEl.querySelector('#btn-jam-refresh-lobby')?.addEventListener('click', () => refreshLobby(false));
    containerEl.querySelectorAll('[data-join-lobby-room]').forEach((btn) => {
      btn.addEventListener('click', () => {
        onCreateOrJoinRoom?.({
          room: btn.dataset.joinLobbyRoom,
          name: jamUi.playerName.trim() || 'Bandmate',
          tripcode: jamUi.tripcodeInput.trim(),
          mode: jamUi.mode,
          isPublic: true,
          songId: jamUi.selectedSongId,
        });
      });
    });
    return;
  }

  // --- Wire Active Room Console ---
  containerEl.querySelector('#btn-jam-copy-link')?.addEventListener('click', async () => {
    const url = `${window.location.origin}${window.location.pathname}?jam=${encodeURIComponent(st.roomCode)}`;
    try { await navigator.clipboard.writeText(url); } catch { /* ignore */ }
    toast(`🔗 Copied Live Jam Invite Link (${st.roomCode})!`);
  });
  containerEl.querySelector('#btn-jam-sync-launch')?.addEventListener('click', () => {
    const sid = containerEl.querySelector('#jam-active-song-select')?.value || st.songId || jamUi.selectedSongId;
    onSyncLaunch?.(sid);
  });
  containerEl.querySelector('#btn-jam-leave')?.addEventListener('click', () => onLeaveRoom?.());

  containerEl.querySelectorAll('[data-jam-role]').forEach((btn) => {
    btn.addEventListener('click', () => onSelectRole?.(btn.dataset.jamRole));
  });
  containerEl.querySelector('#jam-active-song-select')?.addEventListener('change', (e) => {
    jamUi.selectedSongId = e.target.value;
    onSelectSong?.(e.target.value);
  });
  containerEl.querySelector('#btn-jam-beam-p2p')?.addEventListener('click', () => {
    if (offlineSongs[0]) onBeamOfflineSong?.(offlineSongs[0]);
  });
  containerEl.querySelectorAll('[data-jam-cheer]').forEach((btn) => {
    btn.addEventListener('click', () => onSendCheer?.(btn.dataset.jamCheer));
  });
  containerEl.querySelectorAll('[data-jam-midi]').forEach((btn) => {
    const midi = Number(btn.dataset.jamMidi);
    btn.addEventListener('pointerdown', () => {
      btn.classList.add('pressed');
      onLocalPianoKey?.({ type: 'on', midi, velocity: 100 });
    });
    const rel = () => {
      if (btn.classList.contains('pressed')) {
        btn.classList.remove('pressed');
        onLocalPianoKey?.({ type: 'off', midi, velocity: 0 });
      }
    };
    btn.addEventListener('pointerup', rel);
    btn.addEventListener('pointerleave', rel);
  });
}

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
