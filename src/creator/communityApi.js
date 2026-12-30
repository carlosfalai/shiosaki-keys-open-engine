/**
 * Shared Shiosaki Keys + DAWG Community Creator API client (`dawg-board-api`).
 * Strictly single pay-per-song ($0.00 Basic Pre-Baked, $3.99 Premium Wire, $9.99 Optimus Make & Wire)
 * PLUS Subscriber Passes (Premium $4.99/mo, Optimus $9.99/mo) with Regional Fair Global Pricing (PPP),
 * plus Public Song Vault, Playlists (`DAWG-P-*`), Albums (`DAWG-A-*`), Universal Codes, Friends/Follow,
 * Artist Full Catalog, and Direct Zero-Oversight Musician Tip Links.
 * ZERO song packs / ZERO multi-song bundles!
 */

export const COMMUNITY_API_BASE = (
  typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_SHIOSAKI_API_BASE
    ? String(import.meta.env.VITE_SHIOSAKI_API_BASE).replace(/\/+$/, '')
    : 'https://hub.instanthpi.ai/dawg-api'
);

export const FREE_CREATOR_POLICY = {
  uploadCents: 0,
  platformCutPct: 0,
  directPeerTipsOnly: true,
};

export const ALLOWED_TIP_DOMAINS = [
  'paypal.me',
  'paypal.com',
  'www.paypal.com',
  'ko-fi.com',
  'www.ko-fi.com',
  'buymeacoffee.com',
  'www.buymeacoffee.com',
  'patreon.com',
  'www.patreon.com',
  'cash.app',
  'venmo.com',
  'account.venmo.com',
  'buy.stripe.com',
  'gumroad.com',
  'bandcamp.com',
];

const EXACT_TIP_HOSTS = new Set([
  'paypal.me',
  'paypal.com',
  'www.paypal.com',
  'ko-fi.com',
  'www.ko-fi.com',
  'buymeacoffee.com',
  'www.buymeacoffee.com',
  'patreon.com',
  'www.patreon.com',
  'cash.app',
  'venmo.com',
  'account.venmo.com',
  'buy.stripe.com',
  'gumroad.com',
  'bandcamp.com',
]);

function detectTipProvider(host) {
  if (host.includes('paypal.')) return 'PayPal';
  if (host.includes('ko-fi.')) return 'Ko-fi';
  if (host.includes('buymeacoffee.')) return 'Buy Me a Coffee';
  if (host.includes('patreon.')) return 'Patreon';
  if (host === 'cash.app') return 'Cash App';
  if (host.includes('venmo.')) return 'Venmo';
  if (host === 'buy.stripe.com') return 'Stripe';
  if (host.endsWith('gumroad.com')) return 'Gumroad';
  if (host.endsWith('bandcamp.com')) return 'Bandcamp';
  return 'Direct Tip';
}

/**
 * Strictly validate a direct musician tip/payment URL (zero InstantHPI custody/oversight).
 * Allows empty string (no tip link) or HTTPS URL on allowlisted tip/creator domains only.
 */
export function sanitizeDirectTipUrl(rawUrl, rawLabel = '') {
  const trimmed = String(rawUrl || '').trim();
  const cleanLabel = String(rawLabel || '')
    .replace(/[^\x20-\x7e]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48);

  if (!trimmed) {
    return { ok: true, tipUrl: '', tipLabel: '', provider: '' };
  }
  if (trimmed.length > 220) {
    return { ok: false, error: 'unsupported_tip_domain', tipUrl: '', tipLabel: '', provider: '' };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'unsupported_tip_domain', tipUrl: '', tipLabel: '', provider: '' };
  }

  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    return { ok: false, error: 'unsupported_tip_domain', tipUrl: '', tipLabel: '', provider: '' };
  }

  const host = parsed.hostname.toLowerCase();
  const allowed =
    EXACT_TIP_HOSTS.has(host)
    || host.endsWith('.gumroad.com')
    || host.endsWith('.bandcamp.com');
  if (!allowed) {
    return { ok: false, error: 'unsupported_tip_domain', tipUrl: '', tipLabel: '', provider: '' };
  }

  const provider = detectTipProvider(host);
  return {
    ok: true,
    tipUrl: parsed.toString(),
    tipLabel: cleanLabel || `Support on ${provider}`,
    provider,
  };
}

/**
 * Detect whether the app is running inside an iOS App Store native shell (WKWebView / Capacitor / StoreKit)
 * so external direct payment/tip links stay cleanly hidden for Apple 3.1.1 compliance.
 */
export function isIosAppStoreBuild(envOverride = null) {
  if (envOverride && typeof envOverride === 'object') {
    if (typeof envOverride.iosAppStore === 'boolean') return envOverride.iosAppStore;
    if (envOverride.capacitorPlatform === 'ios') return true;
    const ua = String(envOverride.userAgent || '');
    const isIosUa = /iPhone|iPad|iPod/i.test(ua);
    const hasNativeBridge = Boolean(envOverride.webkitMessageHandlers || envOverride.storeKit || envOverride.nativeIos);
    return isIosUa && hasNativeBridge;
  }
  if (typeof window === 'undefined') return false;
  if (window.__SHIOSAKI_IOS_APP_STORE__ === true) return true;
  if (window.Capacitor?.getPlatform?.() === 'ios') return true;
  const ua = typeof navigator !== 'undefined' ? String(navigator.userAgent || '') : '';
  const isIosUa = /iPhone|iPad|iPod/i.test(ua);
  const hasWkBridge = Boolean(window.webkit?.messageHandlers?.storeKit || window.webkit?.messageHandlers?.shiosakiNative);
  return isIosUa && hasWkBridge;
}

export const PPP_PRICING = {
  multipliers: {
    high: 1.0,
    mid: 0.5,
    emerging: 0.2,
  },
  labels: {
    high: 'Tier 1 · US / CA / EU (Standard)',
    mid: 'Tier 2 · LATAM / E. Europe (50% Off)',
    emerging: 'Tier 3 · Emerging Markets (80% Off)',
  },
  singleSong: {
    basicPrebaked: {
      tier: 'basic_prebaked',
      baseCents: 0,
      label: 'Basic · Free Pre-Baked BYO-AI Drop',
      perSong: true,
    },
    premiumWire: {
      tier: 'single',
      baseCents: 399,
      label: 'Premium · Auto-Wire My Song',
      perSong: true,
    },
    optimusMakeWire: {
      tier: 'optimus_single',
      baseCents: 999,
      label: 'Optimus · DAWG Engine Make & Dual-Game Wire',
      perSong: true,
    },
  },
  subscriptions: {
    premiumMonthly: {
      planId: 'premium_monthly',
      baseCents: 499,
      interval: 'month',
      label: 'Premium Pass',
    },
    optimusMonthly: {
      planId: 'optimus_monthly',
      baseCents: 999,
      interval: 'month',
      label: 'Optimus Pass',
    },
  },
  computeCents(baseCents, pppTier = 'high') {
    const cents = Number(baseCents) || 0;
    if (cents <= 0) return 0;
    const mult = this.multipliers[pppTier] ?? 1.0;
    return Math.max(50, Math.round(cents * mult));
  },
  formatPrice(baseCents, pppTier = 'high', suffix = '') {
    const c = this.computeCents(baseCents, pppTier);
    return `$${(c / 100).toFixed(2)}${suffix}`;
  },
};

async function apiJson(path, options = {}) {
  const url = `${COMMUNITY_API_BASE}${path}`;
  const resp = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const err = new Error(data?.error || `HTTP ${resp.status}`);
    err.status = resp.status;
    err.data = data;
    throw err;
  }
  return data;
}

export async function listCommunitySongs({ limit = 30 } = {}) {
  const n = Math.max(1, Math.min(50, Number(limit) || 30));
  const data = await apiJson(`/artist/songs?limit=${n}`, { method: 'GET' });
  return Array.isArray(data?.songs) ? data.songs : [];
}

export async function lookupSongByCode(shareCode) {
  const code = String(shareCode || '').trim().toUpperCase();
  if (!code) throw new Error('missing_share_code');
  const data = await apiJson(`/artist/songs/by-code/${encodeURIComponent(code)}`, { method: 'GET' });
  return data?.song || null;
}

export async function verifySubscriberPass(passCode) {
  const code = String(passCode || '').trim().toUpperCase();
  if (!code) throw new Error('missing_pass_code');
  return apiJson(`/billing/pass/${encodeURIComponent(code)}`, { method: 'GET' });
}

export async function startSubscriberCheckout({ planId = 'premium_monthly', pppTier = 'high', accountId = '', returnUrl = '' } = {}) {
  return apiJson('/billing/checkout', {
    method: 'POST',
    body: JSON.stringify({
      planId,
      pppTier,
      accountId,
      ...(returnUrl ? { returnUrl } : {}),
    }),
  });
}

export async function checkSubscriberOrderStatus(sessionId) {
  const sid = String(sessionId || '').trim();
  if (!sid) throw new Error('missing_session_id');
  return apiJson(`/billing/orders/${encodeURIComponent(sid)}/status`, { method: 'GET' });
}

export async function publishWithSubscriberPass(payload) {
  return apiJson('/artist/songs/publish-with-pass', {
    method: 'POST',
    body: JSON.stringify(payload || {}),
  });
}

export async function queueDawgEngineGeneration(payload) {
  return apiJson('/artist/songs/generate-request', {
    method: 'POST',
    body: JSON.stringify(payload || {}),
  });
}

export async function startSingleSongPayCheckout(payload) {
  return apiJson('/artist/songs/checkout', {
    method: 'POST',
    body: JSON.stringify(payload || {}),
  });
}

export async function checkSingleSongOrderStatus(orderId) {
  const oid = String(orderId || '').trim();
  if (!oid) throw new Error('missing_order_id');
  return apiJson(`/artist/songs/orders/${encodeURIComponent(oid)}/status`, { method: 'GET' });
}

export async function submitFreePrebakedSong(payload) {
  const body = { ...(payload || {}) };
  if (body.tipHandle !== undefined) body.tipHandle = String(body.tipHandle || '').trim().slice(0, 100);
  if (body.tipQrData !== undefined) body.tipQrData = String(body.tipQrData || '').trim();
  if (body.releaseKind !== undefined) {
    const rk = String(body.releaseKind || '').trim().toLowerCase();
    if (['song', 'solo', 'cover_arrangement'].includes(rk)) body.releaseKind = rk;
    else delete body.releaseKind;
  }
  return apiJson('/artist/songs/free-prebaked', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function reportCommunitySong(songId, reason = 'reported') {
  const sid = String(songId || '').trim();
  if (!sid) throw new Error('missing_song_id');
  return apiJson(`/artist/songs/${encodeURIComponent(sid)}/report`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function boostCommunitySong(songId, accountId) {
  const sid = String(songId || '').trim();
  if (!sid) throw new Error('missing_song_id');
  return apiJson(`/artist/songs/${encodeURIComponent(sid)}/motion`, {
    method: 'POST',
    body: JSON.stringify({ accountId: String(accountId || 'lumi_player') }),
  });
}

export async function recordCommunityPlay(songId) {
  const sid = String(songId || '').trim();
  if (!sid) throw new Error('missing_song_id');
  return apiJson(`/artist/songs/${encodeURIComponent(sid)}/play`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

// ==================== PROFILE, DIRECT TIP LINKS, COLLECTIONS, UNIVERSAL CODES & SOCIAL ====================

export async function upsertCreatorProfile(payload = {}) {
  const body = { ...(payload || {}) };
  if (body.tipHandle !== undefined) body.tipHandle = String(body.tipHandle || '').trim().slice(0, 100);
  if (body.tipQrData !== undefined) body.tipQrData = String(body.tipQrData || '').trim();
  return apiJson('/account/register', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function getCreatorProfile(accountId) {
  const id = String(accountId || '').trim();
  if (!id) throw new Error('missing_account_id');
  const data = await apiJson(`/account/${encodeURIComponent(id)}`, { method: 'GET' });
  return data?.account || null;
}

export async function resolveUniversalShareCode(code) {
  const c = String(code || '').trim();
  if (!c) throw new Error('missing_share_code');
  return apiJson(`/codes/${encodeURIComponent(c)}`, { method: 'GET' });
}

export async function createSongCollection(payload = {}) {
  const body = { ...(payload || {}) };
  if (body.tipHandle !== undefined) body.tipHandle = String(body.tipHandle || '').trim().slice(0, 100);
  if (body.tipQrData !== undefined) body.tipQrData = String(body.tipQrData || '').trim();
  return apiJson('/collections', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function listSongCollections({ kind = 'all', owner = '', limit = 30 } = {}) {
  const qs = new URLSearchParams();
  if (kind && kind !== 'all') qs.set('kind', String(kind));
  if (owner) qs.set('owner', String(owner));
  qs.set('limit', String(Math.max(1, Math.min(50, Number(limit) || 30))));
  const data = await apiJson(`/collections?${qs.toString()}`, { method: 'GET' });
  return Array.isArray(data?.collections) ? data.collections : [];
}

export async function lookupCollectionByCode(code) {
  const c = String(code || '').trim().toUpperCase();
  if (!c) throw new Error('missing_collection_code');
  const data = await apiJson(`/collections/by-code/${encodeURIComponent(c)}`, { method: 'GET' });
  return data?.collection || null;
}

export async function recordCollectionDownload(collectionId) {
  const cid = String(collectionId || '').trim();
  if (!cid) throw new Error('missing_collection_id');
  return apiJson(`/collections/${encodeURIComponent(cid)}/download`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function listPublicArtists({ limit = 30, viewerId = '' } = {}) {
  const qs = new URLSearchParams();
  qs.set('limit', String(Math.max(1, Math.min(50, Number(limit) || 30))));
  if (viewerId) qs.set('viewerId', String(viewerId));
  const data = await apiJson(`/artists?${qs.toString()}`, { method: 'GET' });
  return Array.isArray(data?.artists) ? data.artists : [];
}

export async function getArtistCatalog(handleOrId, { viewerId = '' } = {}) {
  const target = String(handleOrId || '').trim().replace(/^@+/, '');
  if (!target) throw new Error('missing_artist_handle');
  const qs = viewerId ? `?viewerId=${encodeURIComponent(viewerId)}` : '';
  return apiJson(`/artists/${encodeURIComponent(target)}/catalog${qs}`, { method: 'GET' });
}

export async function setFollowArtist({ accountId, handle = '', displayName = '', targetHandleOrId, action = 'follow' } = {}) {
  return apiJson('/social/follow', {
    method: 'POST',
    body: JSON.stringify({
      accountId,
      handle,
      displayName,
      targetHandleOrId,
      action,
    }),
  });
}

export async function listMySocialConnections(accountId) {
  const id = String(accountId || '').trim();
  if (!id) throw new Error('missing_account_id');
  return apiJson(`/social/${encodeURIComponent(id)}/friends`, { method: 'GET' });
}

export async function listReleaseNotifications(accountId, { limit = 25 } = {}) {
  const id = String(accountId || '').trim();
  if (!id) throw new Error('missing_account_id');
  const n = Math.max(1, Math.min(50, Number(limit) || 25));
  return apiJson(`/account/${encodeURIComponent(id)}/notifications?limit=${n}`, { method: 'GET' });
}

export async function ackReleaseNotifications(accountId, { notifId = '', all = false } = {}) {
  const id = String(accountId || '').trim();
  if (!id) throw new Error('missing_account_id');
  return apiJson(`/account/${encodeURIComponent(id)}/notifications/ack`, {
    method: 'POST',
    body: JSON.stringify({
      ...(notifId ? { notifId: String(notifId).trim() } : {}),
      all: Boolean(all || !notifId),
    }),
  });
}

// ==================== AUTOPILOT MUSIC BOARDS, LIVE JAM ROOMS & TEACHER STUDIOS ====================

export const AUTOPILOT_BOARDS = [
  { id: 'all', slug: '/all/', name: 'All Boards', tagline: 'Every live community drop across all boards', icon: '🌐', cap: 100 },
  { id: 'piano', slug: '/piano/', name: 'Piano & Keys', tagline: 'Original piano pieces, ballads & LUMI drills', icon: '🎹', cap: 100 },
  { id: 'anime', slug: '/anime/', name: 'Anime & OST', tagline: 'Harbor themes, dramatic hooks & synth scores', icon: '⛩️', cap: 100 },
  { id: 'pop', slug: '/pop/', name: 'Pop & Vocals', tagline: 'Catchy choruses, C-pop, J-pop & sing-alongs', icon: '🎤', cap: 100 },
  { id: 'salsa', slug: '/salsa/', name: 'Salsa & Latin', tagline: 'Montuno grooves, brass & tropical rhythms', icon: '🎺', cap: 100 },
  { id: 'classic', slug: '/classic/', name: 'Pre-1931 Classics', tagline: 'Public-domain masterpieces & fresh remixes', icon: '🏛️', cap: 100 },
  { id: 'b', slug: '/b/', name: 'Random Jam', tagline: 'Anything original, anonymous experiments & beats', icon: '🎲', cap: 100 },
];

export const JAM_WS_BASE = (
  typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_SHIOSAKI_JAM_WS
    ? String(import.meta.env.VITE_SHIOSAKI_JAM_WS).replace(/\/+$/, '')
    : 'wss://hub.instanthpi.ai/dawg-api/jam/ws'
);

export function getJamWsUrl(params = {}, wsBaseOverride = null) {
  const base = wsBaseOverride || JAM_WS_BASE;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      qs.set(k, String(v).trim());
    }
  }
  const s = qs.toString();
  return s ? `${base}?${s}` : base;
}

export async function listAutopilotBoards() {
  const data = await apiJson('/boards', { method: 'GET' });
  return Array.isArray(data?.boards) ? data.boards : AUTOPILOT_BOARDS;
}

export async function listBoardSongs(board = 'all', { limit = 40, sort = 'bump' } = {}) {
  const b = String(board || 'all').trim().toLowerCase() || 'all';
  const qs = new URLSearchParams({
    limit: String(Math.max(1, Math.min(100, Number(limit) || 40))),
    sort: ['bump', 'new', 'top'].includes(String(sort)) ? String(sort) : 'bump',
  });
  return apiJson(`/boards/${encodeURIComponent(b)}?${qs.toString()}`, { method: 'GET' });
}

export async function listSongReplies(songId) {
  const sid = String(songId || '').trim();
  if (!sid) throw new Error('missing_song_id');
  const data = await apiJson(`/artist/songs/${encodeURIComponent(sid)}/replies`, { method: 'GET' });
  return Array.isArray(data?.replies) ? data.replies : [];
}

export async function postSongReply(songId, payload = {}) {
  const sid = String(songId || '').trim();
  if (!sid) throw new Error('missing_song_id');
  return apiJson(`/artist/songs/${encodeURIComponent(sid)}/replies`, {
    method: 'POST',
    body: JSON.stringify(payload || {}),
  });
}

export async function listLiveJamRooms() {
  const data = await apiJson('/jam/rooms', { method: 'GET' });
  return Array.isArray(data?.rooms) ? data.rooms : [];
}

export const ALLOWED_BOOKING_DOMAINS = [
  'calendly.com',
  'cal.com',
  'tidycal.com',
  'savvycal.com',
  'ko-fi.com',
  'paypal.me',
  'paypal.com',
  'buymeacoffee.com',
  'buy.stripe.com',
  'patreon.com',
  'cash.app',
  'venmo.com',
  'gumroad.com',
  'bandcamp.com',
  'zoom.us',
  'meet.google.com',
  'superprof.com',
  'preply.com',
  'italki.com',
  'linktr.ee',
];

const EXACT_BOOKING_HOSTS = new Set([
  'calendly.com',
  'www.calendly.com',
  'cal.com',
  'www.cal.com',
  'tidycal.com',
  'www.tidycal.com',
  'savvycal.com',
  'www.savvycal.com',
  'ko-fi.com',
  'www.ko-fi.com',
  'paypal.me',
  'paypal.com',
  'www.paypal.com',
  'buymeacoffee.com',
  'www.buymeacoffee.com',
  'buy.stripe.com',
  'patreon.com',
  'www.patreon.com',
  'cash.app',
  'venmo.com',
  'account.venmo.com',
  'gumroad.com',
  'bandcamp.com',
  'zoom.us',
  'meet.google.com',
  'superprof.com',
  'www.superprof.com',
  'preply.com',
  'www.preply.com',
  'italki.com',
  'www.italki.com',
  'linktr.ee',
]);

function detectBookingProvider(host) {
  if (host.includes('calendly.')) return 'Calendly';
  if (host === 'cal.com' || host.endsWith('.cal.com')) return 'Cal.com';
  if (host.includes('tidycal.')) return 'TidyCal';
  if (host.includes('savvycal.')) return 'SavvyCal';
  if (host.endsWith('zoom.us')) return 'Zoom';
  if (host === 'meet.google.com') return 'Google Meet';
  if (host.includes('superprof.')) return 'Superprof';
  if (host.includes('preply.')) return 'Preply';
  if (host.includes('italki.')) return 'italki';
  if (host === 'linktr.ee') return 'Linktree';
  return detectTipProvider(host);
}

/**
 * Strictly validate a direct teacher booking/lesson URL (zero InstantHPI custody/cut/oversight).
 */
export function sanitizeTeacherBookingUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return { ok: true, bookingUrl: '', provider: '' };
  if (trimmed.length > 240) return { ok: false, error: 'unsupported_booking_domain', bookingUrl: '', provider: '' };
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'unsupported_booking_domain', bookingUrl: '', provider: '' };
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    return { ok: false, error: 'unsupported_booking_domain', bookingUrl: '', provider: '' };
  }
  const host = parsed.hostname.toLowerCase();
  const allowed =
    EXACT_BOOKING_HOSTS.has(host)
    || host.endsWith('.gumroad.com')
    || host.endsWith('.bandcamp.com')
    || host.endsWith('.zoom.us')
    || host.endsWith('.cal.com')
    || host.endsWith('.calendly.com')
    || host.endsWith('.superprof.com');
  if (!allowed) {
    return { ok: false, error: 'unsupported_booking_domain', bookingUrl: '', provider: '' };
  }
  return {
    ok: true,
    bookingUrl: parsed.toString(),
    provider: detectBookingProvider(host),
  };
}

export async function upsertTeacherListing(payload = {}) {
  const body = { ...(payload || {}) };
  if (body.tipHandle !== undefined) body.tipHandle = String(body.tipHandle || '').trim().slice(0, 100);
  if (body.tipQrData !== undefined) body.tipQrData = String(body.tipQrData || '').trim();
  return apiJson('/teachers', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function listTeacherListings({ lang = '', level = '', q = '', limit = 40 } = {}) {
  const qs = new URLSearchParams();
  if (lang) qs.set('lang', String(lang));
  if (level) qs.set('level', String(level));
  if (q) qs.set('q', String(q));
  qs.set('limit', String(Math.max(1, Math.min(60, Number(limit) || 40))));
  const data = await apiJson(`/teachers?${qs.toString()}`, { method: 'GET' });
  return Array.isArray(data?.teachers) ? data.teachers : [];
}

export async function getTeacherListing(handleOrId) {
  const target = String(handleOrId || '').trim().replace(/^@+/, '');
  if (!target) throw new Error('missing_teacher_id');
  return apiJson(`/teachers/${encodeURIComponent(target)}`, { method: 'GET' });
}

export async function addTeacherLesson(handleOrId, payload = {}) {
  const target = String(handleOrId || '').trim().replace(/^@+/, '');
  if (!target) throw new Error('missing_teacher_id');
  return apiJson(`/teachers/${encodeURIComponent(target)}/lessons`, {
    method: 'POST',
    body: JSON.stringify(payload || {}),
  });
}

export async function deleteTeacherLesson(handleOrId, lessonId, accountId = '') {
  const target = String(handleOrId || '').trim().replace(/^@+/, '');
  const lid = String(lessonId || '').trim();
  if (!target || !lid) throw new Error('missing_lesson_id');
  const qs = accountId ? `?accountId=${encodeURIComponent(accountId)}` : '';
  return apiJson(`/teachers/${encodeURIComponent(target)}/lessons/${encodeURIComponent(lid)}${qs}`, {
    method: 'DELETE',
    body: JSON.stringify({ accountId }),
  });
}

// ==================== CONNECTED COMMUNITY GITHUB REPOS ($0 SELF-HOSTED NETWORK) ====================

export async function connectGithubRepoToPlatform(payload = {}) {
  const body = { ...(payload || {}) };
  if (body.tipHandle !== undefined) body.tipHandle = String(body.tipHandle || '').trim().slice(0, 100);
  if (body.tipQrData !== undefined) body.tipQrData = String(body.tipQrData || '').trim();
  return apiJson('/github/repos/connect', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function listConnectedGithubRepos({ q = '', limit = 40 } = {}) {
  const qs = new URLSearchParams();
  if (q) qs.set('q', String(q).trim());
  qs.set('limit', String(Math.max(1, Math.min(50, Number(limit) || 40))));
  const data = await apiJson(`/github/repos?${qs.toString()}`, { method: 'GET' });
  return Array.isArray(data?.repos) ? data.repos : [];
}

export async function disconnectGithubRepoFromPlatform(repoFull, accountId = '') {
  const parts = String(repoFull || '').trim().split('/').filter(Boolean);
  if (parts.length !== 2) throw new Error('invalid_github_repo');
  const qs = accountId ? `?accountId=${encodeURIComponent(accountId)}` : '';
  return apiJson(`/github/repos/${encodeURIComponent(parts[0])}/${encodeURIComponent(parts[1])}${qs}`, {
    method: 'DELETE',
    body: JSON.stringify({ accountId }),
  });
}
