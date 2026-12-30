import { describe, it, expect } from 'vitest';
import {
  AUTOPILOT_BOARDS,
  JAM_WS_BASE,
  getJamWsUrl,
  ALLOWED_BOOKING_DOMAINS,
  sanitizeTeacherBookingUrl,
} from '../src/creator/communityApi.js';
import {
  createJamClient,
  normalizeRoomCode,
  assignSplitHandRole,
  serializeJamMessage,
  parseJamMessage,
} from '../src/jam/jamClient.js';

function createMockWebSocketHub() {
  const rooms = new Map();
  class MockWebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      this._listeners = new Map();
      const parsed = new URL(url);
      this.room = parsed.searchParams.get('room') || 'JAM01';
      this.peerId = parsed.searchParams.get('peerId') || 'p';
      this.name = parsed.searchParams.get('name') || 'Anon';
      this.role = parsed.searchParams.get('role') || 'both';
      if (!rooms.has(this.room)) rooms.set(this.room, new Set());
      rooms.get(this.room).add(this);
      queueMicrotask(() => {
        this.readyState = 1;
        this._emit('open', {});
        this._broadcastRoomState();
      });
    }
    addEventListener(ev, fn) {
      if (!this._listeners.has(ev)) this._listeners.set(ev, new Set());
      this._listeners.get(ev).add(fn);
    }
    _emit(ev, payload) {
      for (const fn of this._listeners.get(ev) || []) fn(payload);
    }
    _broadcastRoomState() {
      const peers = Array.from(rooms.get(this.room) || []).map((s) => ({
        peerId: s.peerId,
        name: s.name,
        role: s.role,
      }));
      const msg = JSON.stringify({ type: 'room_state', roomCode: this.room, peers });
      for (const sock of rooms.get(this.room) || []) {
        sock._emit('message', { data: msg });
      }
    }
    send(raw) {
      const data = JSON.parse(raw);
      const relay = JSON.stringify({ ...data, fromPeerId: this.peerId, fromName: this.name });
      for (const sock of rooms.get(this.room) || []) {
        if (data.type === 'sync_start' || data.type === 'cheer') {
          sock._emit('message', { data: relay });
        } else if (sock !== this) {
          sock._emit('message', { data: relay });
        }
      }
    }
    close() {
      this.readyState = 3;
      rooms.get(this.room)?.delete(this);
      this._emit('close', {});
    }
  }
  return MockWebSocket;
}

describe('Autopilot 4chan-Style Music Boards & Jam URLs', () => {
  it('defines all 7 autopilot boards with 100-track rolling auto-prune cap', () => {
    expect(AUTOPILOT_BOARDS.map((b) => b.id)).toEqual(['all', 'piano', 'anime', 'pop', 'salsa', 'classic', 'b']);
    for (const b of AUTOPILOT_BOARDS) {
      expect(b.cap).toBe(100);
      expect(b.slug.startsWith('/') && b.slug.endsWith('/')).toBe(true);
    }
  });

  it('builds clean jam WebSocket URLs and normalizes room codes', () => {
    expect(JAM_WS_BASE).toBe('wss://hub.instanthpi.ai/dawg-api/jam/ws');
    expect(normalizeRoomCode('  shiosaki-01!! ')).toBe('SHIOSAKI-01');
    expect(normalizeRoomCode('')).toBe('JAM01');
    const url = getJamWsUrl({ room: 'HARBOR7', peerId: 'p1', role: 'R', mode: 'coop_split' });
    expect(url).toContain('wss://hub.instanthpi.ai/dawg-api/jam/ws?');
    expect(url).toContain('room=HARBOR7');
    expect(url).toContain('role=R');
  });

  it('deterministically assigns complementary split-hand roles and parses jam messages safely', () => {
    expect(assignSplitHandRole([], 'p1')).toBe('R');
    expect(assignSplitHandRole([{ peerId: 'p1', role: 'R' }], 'p2')).toBe('L');
    expect(assignSplitHandRole([{ peerId: 'p1', role: 'L' }], 'p2')).toBe('R');

    const serialized = serializeJamMessage({ type: 'note_on', midi: 64, vel: 96 });
    const parsed = parseJamMessage(serialized);
    expect(parsed.type).toBe('note_on');
    expect(parsed.midi).toBe(64);
    expect(parseJamMessage('{bad json')).toBeNull();
  });
});

describe('Live Multiplayer LUMI Jam Client (2-Peer Mock WebSocket + P2P Chunking)', () => {
  it('relays note_on, sync_start, cheer, and reassembles P2P song chunks between 2 peers', async () => {
    const MockWs = createMockWebSocketHub();
    const peer1 = createJamClient({ WebSocketImpl: MockWs, enableWebRtc: false });
    const peer2 = createJamClient({ WebSocketImpl: MockWs, enableWebRtc: false });

    const p2Notes = [];
    const p2Starts = [];
    const p2CompletedSongs = [];

    peer2.on('note_on', (m) => p2Notes.push(m));
    peer2.on('sync_start', (m) => p2Starts.push(m));
    peer2.on('p2p_song_complete', (m) => p2CompletedSongs.push(m));

    peer1.connect({ room: 'SMOKE99', peerId: 'p1', name: 'PianistA', role: 'R' });
    peer2.connect({ room: 'SMOKE99', peerId: 'p2', name: 'PianistB', role: 'L' });

    await new Promise((r) => setTimeout(r, 15));

    expect(peer1.getState().connected).toBe(true);
    expect(peer2.getState().peers).toHaveLength(2);

    peer1.sendNoteOn({ midi: 67, vel: 102, hand: 'R' });
    peer1.sendSyncStart({ songId: 'zh-hope-is-my-starlight', songTitle: 'Hope is My Starlight', startAtMs: 999999 });

    const fakePack = JSON.stringify({ title: 'Harbor Jam', data: 'A'.repeat(1200) });
    const chunkCount = peer1.sendP2pSongChunks('song_p2p_1', fakePack, { chunkSize: 400, meta: { title: 'Harbor Jam' } });
    expect(chunkCount).toBeGreaterThanOrEqual(3);

    expect(p2Notes).toHaveLength(1);
    expect(p2Notes[0].midi).toBe(67);
    expect(p2Notes[0].fromPeerId).toBe('p1');
    expect(p2Starts).toHaveLength(1);
    expect(p2Starts[0].songId).toBe('zh-hope-is-my-starlight');
    expect(p2CompletedSongs).toHaveLength(1);
    expect(p2CompletedSongs[0].data).toBe(fakePack);

    peer1.disconnect();
    peer2.disconnect();
  });
});

describe('Airbnb-Style Teacher Studio Booking URL Allowlist (0% Cut, Zero Custody)', () => {
  it('accepts trusted direct booking & lesson domains and rejects untrusted/HTTP URLs', () => {
    expect(ALLOWED_BOOKING_DOMAINS).toContain('calendly.com');
    expect(ALLOWED_BOOKING_DOMAINS).toContain('cal.com');
    expect(ALLOWED_BOOKING_DOMAINS).toContain('superprof.com');
    expect(ALLOWED_BOOKING_DOMAINS).toContain('preply.com');

    expect(sanitizeTeacherBookingUrl('')).toEqual({ ok: true, bookingUrl: '', provider: '' });
    expect(sanitizeTeacherBookingUrl('https://calendly.com/sensei-harbor/30min').ok).toBe(true);
    expect(sanitizeTeacherBookingUrl('https://cal.com/piano-teacher/lumi').provider).toBe('Cal.com');
    expect(sanitizeTeacherBookingUrl('https://us02web.zoom.us/j/123456789').provider).toBe('Zoom');
    expect(sanitizeTeacherBookingUrl('https://preply.com/en/tutor/12345').provider).toBe('Preply');
    expect(sanitizeTeacherBookingUrl('https://ko-fi.com/pianocoach').provider).toBe('Ko-fi');

    expect(sanitizeTeacherBookingUrl('http://calendly.com/insecure').ok).toBe(false);
    expect(sanitizeTeacherBookingUrl('https://evil.example/book').ok).toBe(false);
    expect(sanitizeTeacherBookingUrl('https://user:pass@calendly.com/test').ok).toBe(false);
    expect(sanitizeTeacherBookingUrl('javascript:alert(1)').ok).toBe(false);
  });
});
