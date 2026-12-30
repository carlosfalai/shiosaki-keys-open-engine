/**
 * Live Multiplayer LUMI Jam Client.
 * Connects to Cloudflare Durable Object WebSocket rooms (`wss://hub.instanthpi.ai/dawg-api/jam/ws`)
 * for instant <50ms MIDI note relay, co-op split-hand assignment, synchronized song starts, cheers,
 * and optional WebRTC DataChannel mesh upgrade with automatic WebSocket fallback.
 */

import { getJamWsUrl } from '../creator/communityApi.js';

export function normalizeRoomCode(raw) {
  const cleaned = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 12);
  return cleaned.length >= 2 ? cleaned : 'JAM01';
}

/**
 * Deterministically assign co-op split-hand role ('R' or 'L') based on peers currently in the room.
 * - First player in a co-op room takes Right Hand ('R').
 * - Second player takes Left Hand ('L') if 'R' is already claimed (or 'R' if 'L' is claimed).
 * - Additional players alternate or default to 'both'.
 */
export function assignSplitHandRole(peers = [], myPeerId = '') {
  const list = Array.isArray(peers) ? peers : [];
  const others = list.filter((p) => p && String(p.peerId || '') !== String(myPeerId || ''));
  const hasR = others.some((p) => p.role === 'R');
  const hasL = others.some((p) => p.role === 'L');
  if (!hasR && !hasL) return 'R';
  if (hasR && !hasL) return 'L';
  if (!hasR && hasL) return 'R';
  return others.length % 2 === 0 ? 'R' : 'L';
}

export function serializeJamMessage(msg) {
  if (!msg || typeof msg !== 'object' || !msg.type) {
    throw new Error('invalid_jam_message');
  }
  return JSON.stringify({
    ...msg,
    ts: Number.isFinite(Number(msg.ts)) ? Number(msg.ts) : Date.now(),
  });
}

export function parseJamMessage(raw) {
  if (raw && typeof raw === 'object' && typeof raw.type === 'string') return raw;
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && typeof parsed.type === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

function makePeerId() {
  return `peer_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Create a multiplayer LUMI Jam Room client.
 * Accepts optional `{ WebSocketImpl, RTCPeerConnectionImpl, wsBase }` for clean browser & Vitest use.
 */
export function createJamClient({
  WebSocketImpl = null,
  RTCPeerConnectionImpl = null,
  wsBase = null,
  enableWebRtc = true,
} = {}) {
  const listeners = new Map();
  const rtcPeers = new Map(); // remotePeerId -> { pc, dc, ready }
  const incomingP2pBuffers = new Map(); // songId -> { total, chunks: Map<idx, data>, meta }

  let ws = null;
  let state = {
    connected: false,
    roomCode: '',
    peerId: makePeerId(),
    name: 'Anonymous',
    tripcode: '',
    role: 'both',
    mode: 'coop_split',
    board: 'piano',
    songId: '',
    songTitle: '',
    peers: [],
    transport: 'disconnected',
  };

  function emit(event, payload) {
    const set = listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      try {
        fn(payload);
      } catch {
        // Isolate subscriber errors
      }
    }
  }

  function on(event, fn) {
    if (typeof fn !== 'function') return () => {};
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(fn);
    return () => off(event, fn);
  }

  function off(event, fn) {
    listeners.get(event)?.delete(fn);
  }

  function sendViaWs(msg) {
    if (!ws || ws.readyState !== 1) return false;
    try {
      ws.send(serializeJamMessage(msg));
      return true;
    } catch {
      return false;
    }
  }

  function sendFast(msg) {
    // Prefer open WebRTC DataChannels for ultra-low-latency direct peer relay; fall back to DO WebSocket
    let sentP2pCount = 0;
    const raw = serializeJamMessage({ ...msg, fromPeerId: state.peerId, fromName: state.name, role: state.role });
    for (const entry of rtcPeers.values()) {
      if (entry.ready && entry.dc && entry.dc.readyState === 'open') {
        try {
          entry.dc.send(raw);
          sentP2pCount += 1;
        } catch {}
      }
    }
    const otherPeerCount = Math.max(0, state.peers.filter((p) => p.peerId !== state.peerId).length);
    if (otherPeerCount > 0 && sentP2pCount >= otherPeerCount && (msg.type === 'note_on' || msg.type === 'note_off')) {
      state.transport = 'webrtc';
      return true;
    }
    const ok = sendViaWs(msg);
    if (ok) state.transport = sentP2pCount > 0 ? 'hybrid' : 'websocket';
    return ok;
  }

  function handleIncomingMessage(msg) {
    if (!msg || !msg.type) return;
    emit('message', msg);

    if (msg.type === 'room_state') {
      state.peers = Array.isArray(msg.peers) ? msg.peers : [];
      if (msg.songId !== undefined) state.songId = String(msg.songId || '');
      if (msg.songTitle !== undefined) state.songTitle = String(msg.songTitle || '');
      if (msg.mode) state.mode = String(msg.mode);
      emit('room_state', msg);
      if (enableWebRtc) maybeInitiateWebRtcOffers();
      return;
    }

    if (msg.type === 'rtc_signal') {
      emit('rtc_signal', msg);
      if (enableWebRtc) handleRtcSignal(msg);
      return;
    }

    if (msg.type === 'p2p_song_chunk') {
      emit('p2p_song_chunk', msg);
      const sid = String(msg.songId || '');
      const idx = Number(msg.index);
      const total = Number(msg.total);
      if (sid && Number.isInteger(idx) && Number.isInteger(total) && total > 0) {
        let buf = incomingP2pBuffers.get(sid);
        if (!buf) {
          buf = { total, chunks: new Map(), meta: msg.meta || null };
          incomingP2pBuffers.set(sid, buf);
        }
        buf.chunks.set(idx, String(msg.data || ''));
        if (buf.chunks.size >= buf.total) {
          let assembled = '';
          for (let i = 0; i < buf.total; i += 1) assembled += buf.chunks.get(i) || '';
          incomingP2pBuffers.delete(sid);
          emit('p2p_song_complete', {
            songId: sid,
            data: assembled,
            total: buf.total,
            fromPeerId: msg.fromPeerId || '',
            meta: buf.meta,
          });
        }
      }
      return;
    }

    emit(msg.type, msg);
  }

  function getRtcCtor() {
    if (RTCPeerConnectionImpl) return RTCPeerConnectionImpl;
    if (typeof globalThis !== 'undefined' && typeof globalThis.RTCPeerConnection === 'function') {
      return globalThis.RTCPeerConnection;
    }
    return null;
  }

  function setupDataChannel(remotePeerId, dc) {
    const entry = rtcPeers.get(remotePeerId);
    if (!entry) return;
    entry.dc = dc;
    dc.onopen = () => {
      entry.ready = true;
      state.transport = 'webrtc';
    };
    dc.onclose = () => {
      entry.ready = false;
      state.transport = state.connected ? 'websocket' : 'disconnected';
    };
    dc.onmessage = (ev) => {
      const parsed = parseJamMessage(typeof ev?.data === 'string' ? ev.data : '');
      if (parsed) handleIncomingMessage(parsed);
    };
  }

  async function maybeInitiateWebRtcOffers() {
    const RtcCtor = getRtcCtor();
    if (!RtcCtor || !state.connected) return;
    for (const p of state.peers) {
      const remoteId = String(p?.peerId || '');
      if (!remoteId || remoteId === state.peerId || rtcPeers.has(remoteId)) continue;
      // Tie-breaker: lexicographically lower peerId initiates offer
      if (state.peerId >= remoteId) continue;
      try {
        const pc = new RtcCtor({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
        const entry = { pc, dc: null, ready: false };
        rtcPeers.set(remoteId, entry);
        pc.onicecandidate = (ev) => {
          if (ev?.candidate) {
            sendViaWs({ type: 'rtc_signal', toPeerId: remoteId, signal: { candidate: ev.candidate } });
          }
        };
        const dc = pc.createDataChannel('shiosaki-jam', { ordered: false, maxRetransmits: 0 });
        setupDataChannel(remoteId, dc);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendViaWs({ type: 'rtc_signal', toPeerId: remoteId, signal: { sdp: offer } });
      } catch {
        rtcPeers.delete(remoteId);
      }
    }
  }

  async function handleRtcSignal(msg) {
    const RtcCtor = getRtcCtor();
    const remoteId = String(msg.fromPeerId || '');
    if (!RtcCtor || !remoteId || !msg.signal) return;
    let entry = rtcPeers.get(remoteId);
    if (!entry) {
      try {
        const pc = new RtcCtor({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
        entry = { pc, dc: null, ready: false };
        rtcPeers.set(remoteId, entry);
        pc.onicecandidate = (ev) => {
          if (ev?.candidate) {
            sendViaWs({ type: 'rtc_signal', toPeerId: remoteId, signal: { candidate: ev.candidate } });
          }
        };
        pc.ondatachannel = (ev) => {
          if (ev?.channel) setupDataChannel(remoteId, ev.channel);
        };
      } catch {
        return;
      }
    }
    try {
      const { sdp, candidate } = msg.signal;
      if (sdp) {
        await entry.pc.setRemoteDescription(sdp);
        if (sdp.type === 'offer') {
          const answer = await entry.pc.createAnswer();
          await entry.pc.setLocalDescription(answer);
          sendViaWs({ type: 'rtc_signal', toPeerId: remoteId, signal: { sdp: answer } });
        }
      } else if (candidate) {
        await entry.pc.addIceCandidate(candidate);
      }
    } catch {
      // Fall back cleanly to DO WebSocket
    }
  }

  function closeRtcAll() {
    for (const entry of rtcPeers.values()) {
      try { entry.dc?.close?.(); } catch {}
      try { entry.pc?.close?.(); } catch {}
    }
    rtcPeers.clear();
  }

  function connect({
    room = 'JAM01',
    peerId = '',
    name = 'Anonymous',
    tripcode = '',
    role = 'both',
    hasLumi = false,
    isPublic = true,
    board = 'piano',
    mode = 'coop_split',
    title = '',
    songId = '',
    songTitle = '',
  } = {}) {
    disconnect();
    const roomCode = normalizeRoomCode(room);
    const resolvedPeerId = String(peerId || state.peerId || makePeerId());
    state = {
      ...state,
      roomCode,
      peerId: resolvedPeerId,
      name: String(name || 'Anonymous').slice(0, 28),
      tripcode: String(tripcode || '').slice(0, 12),
      role: String(role || 'both'),
      mode: String(mode || 'coop_split'),
      board: String(board || 'piano'),
      songId: String(songId || ''),
      songTitle: String(songTitle || ''),
      peers: [],
      connected: false,
      transport: 'connecting',
    };

    const url = getJamWsUrl(
      {
        room: roomCode,
        peerId: resolvedPeerId,
        name: state.name,
        tripcode: state.tripcode,
        role: state.role,
        hasLumi: hasLumi ? '1' : '0',
        public: isPublic ? '1' : '0',
        board: state.board,
        mode: state.mode,
        title: title || `${roomCode} Jam`,
        songId: state.songId,
        songTitle: state.songTitle,
      },
      wsBase,
    );

    const WsCtor = WebSocketImpl || (typeof globalThis !== 'undefined' ? globalThis.WebSocket : null);
    if (!WsCtor) throw new Error('websocket_unavailable');

    const socket = new WsCtor(url);
    ws = socket;

    const handleOpen = () => {
      if (ws !== socket) return;
      state.connected = true;
      state.transport = 'websocket';
      emit('open', { roomCode, peerId: resolvedPeerId, url });
    };
    const handleClose = (ev) => {
      if (ws !== socket) return;
      state.connected = false;
      state.transport = 'disconnected';
      closeRtcAll();
      emit('close', ev || {});
    };
    const handleError = (ev) => {
      emit('error', ev || {});
    };
    const handleMessage = (ev) => {
      const parsed = parseJamMessage(typeof ev?.data === 'string' ? ev.data : '');
      if (parsed) handleIncomingMessage(parsed);
    };

    if (typeof socket.addEventListener === 'function') {
      socket.addEventListener('open', handleOpen);
      socket.addEventListener('close', handleClose);
      socket.addEventListener('error', handleError);
      socket.addEventListener('message', handleMessage);
    } else {
      socket.onopen = handleOpen;
      socket.onclose = handleClose;
      socket.onerror = handleError;
      socket.onmessage = handleMessage;
    }
    return { roomCode, peerId: resolvedPeerId, url };
  }

  function disconnect() {
    closeRtcAll();
    if (ws) {
      const old = ws;
      ws = null;
      try { old.close(); } catch {}
    }
    state.connected = false;
    state.transport = 'disconnected';
    state.peers = [];
  }

  return {
    connect,
    disconnect,
    on,
    off,
    getState: () => ({
      ...state,
      peers: [...state.peers],
      rtcPeers: Array.from(rtcPeers.keys()),
    }),
    sendNoteOn: ({ midi, vel = 96, hand = '' } = {}) => sendFast({
      type: 'note_on',
      midi: Math.round(Number(midi) || 60),
      vel: Math.max(1, Math.min(127, Math.round(Number(vel) || 96))),
      hand: hand || (state.role === 'L' ? 'L' : 'R'),
    }),
    sendNoteOff: ({ midi } = {}) => sendFast({
      type: 'note_off',
      midi: Math.round(Number(midi) || 60),
    }),
    sendSyncStart: ({ songId = '', songTitle = '', startAtMs = Date.now() + 2500, offsetSec = 0 } = {}) => sendViaWs({
      type: 'sync_start',
      songId: songId || state.songId,
      songTitle: songTitle || state.songTitle,
      startAtMs,
      offsetSec,
    }),
    sendSyncStop: () => sendViaWs({ type: 'sync_stop' }),
    sendSetRole: (role) => {
      state.role = String(role || 'both');
      return sendViaWs({ type: 'set_role', role: state.role });
    },
    sendSetSong: ({ songId = '', songTitle = '' } = {}) => {
      state.songId = String(songId || '');
      state.songTitle = String(songTitle || '');
      return sendViaWs({ type: 'set_song', songId: state.songId, songTitle: state.songTitle });
    },
    sendScoreTick: ({ score = 0, combo = 0, accuracy = 100 } = {}) => sendViaWs({
      type: 'score_tick',
      score: Math.round(Number(score) || 0),
      combo: Math.round(Number(combo) || 0),
      accuracy: Math.round(Number(accuracy) || 0),
    }),
    sendCheer: (text) => sendViaWs({ type: 'cheer', text: String(text || '').trim().slice(0, 80) }),
    sendP2pSongMeta: (meta) => sendViaWs({ type: 'p2p_song_meta', meta }),
    sendP2pSongChunks: (songId, payloadStr, { chunkSize = 12000, meta = null, toPeerId = '' } = {}) => {
      const str = String(payloadStr || '');
      const size = Math.max(256, Number(chunkSize) || 12000);
      const total = Math.max(1, Math.ceil(str.length / size));
      for (let i = 0; i < total; i += 1) {
        sendViaWs({
          type: 'p2p_song_chunk',
          songId: String(songId || ''),
          index: i,
          total,
          data: str.slice(i * size, (i + 1) * size),
          ...(i === 0 && meta ? { meta } : {}),
          ...(toPeerId ? { toPeerId } : {}),
        });
      }
      return total;
    },
  };
}
