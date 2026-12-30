import { KEYBOARD_PROFILES, isBlackKey, midiToNoteName, foldNoteIntoWindow } from '../midi/keyMapper.js';

const RAINBOW_12 = [
  '#ff3b30', // C  - Coral Red
  '#ff7619', // C# - Tangerine
  '#ffb300', // D  - Warm Gold
  '#ffe020', // Eb - Bright Lemon Yellow
  '#8ce626', // E  - Lime
  '#22d366', // F  - Emerald
  '#14c8b4', // F# - Teal
  '#0eb9f5', // G  - Sky Cyan
  '#3b82f6', // Ab - Cobalt Blue
  '#765cff', // A  - Indigo Violet
  '#ba55ff', // Bb - Orchid Purple
  '#f43f8e', // B  - Magenta Rose
];

function sanitizeProfile(p) {
  if (p && Number.isFinite(Number(p.minMidi)) && Number.isFinite(Number(p.maxMidi))) {
    return { ...p, minMidi: Number(p.minMidi), maxMidi: Number(p.maxMidi) };
  }
  return KEYBOARD_PROFILES.lumi48;
}

export function createWaterfallRenderer(
  canvasEl,
  {
    profile = KEYBOARD_PROFILES.lumi48,
    playMode = 'color_follow', // 'color_follow' (DAWG-style drop-down rhythm timing + physical LUMI, NO fake piano keyboard!) | 'waterfall' (optional full screen keyboard)
    colorMode = 'rainbow',     // 'rainbow' (12 vivid distinct colors!) | 'hands'
    showNoteLabels = true,
    lookaheadSec = 3.4,
    venue = null,
    songCoverUrl = '',
    clipFrames = [],
    hasActiveVideo: initialHasActiveVideo = false,
    isChristmas = false,
    bpm = 100,
    onPointerNote,
  } = {}
) {
  const ctx = canvasEl.getContext('2d');
  let opts = { profile: sanitizeProfile(profile), playMode, colorMode, showNoteLabels, lookaheadSec, venue, songCoverUrl, clipFrames, isChristmas, bpm };
  let keyRects = [];
  const activePointers = new Map();
  const hitBursts = [];
  const remoteSparks = [];
  let lastHitPulseMs = 0;
  let venueImg = null;
  let venueImgUrl = '';
  let clipImages = [];
  let clipUrlsSig = '';
  let hasActiveVideo = Boolean(initialHasActiveVideo);
  let lastPressedLabel = '';
  let lumiConnected = false;
  let lumiRgbReady = false;

  // Soft parallax winter snowflakes (rendered strictly in Christmas / Festive Mode!)
  const snowflakes = Array.from({ length: 68 }, (_, i) => ({
    x: ((i * 53 + 17) % 1000) / 1000,
    y: ((i * 89 + 31) % 1000) / 1000,
    r: 1.4 + (i % 5) * 0.9,
    speed: 0.032 + (i % 6) * 0.011,
    sway: 0.012 + (i % 4) * 0.006,
    phase: i * 0.73,
    alpha: 0.45 + (i % 4) * 0.14,
  }));

  // Lively festive dancers tucked cleanly on the left & right stage wings — react live to BPM & your hits!
  const DANCERS = [
    { side: 'L', offset: 54, scale: 1.0, scarf: '#f43f5e', hat: true, phase: 0.0 },
    { side: 'L', offset: 118, scale: 1.12, scarf: '#34d399', hat: true, phase: 1.1 },
    { side: 'L', offset: 178, scale: 0.92, scarf: '#fbbf24', hat: false, phase: 2.3 },
    { side: 'R', offset: 178, scale: 0.94, scarf: '#38bdf8', hat: false, phase: 0.6 },
    { side: 'R', offset: 118, scale: 1.10, scarf: '#f43f5e', hat: true, phase: 1.7 },
    { side: 'R', offset: 54, scale: 1.02, scarf: '#fbbf24', hat: true, phase: 2.8 },
  ];

  function syncVenueImage() {
    const url = opts.songCoverUrl || opts.venue?.artUrl || '';
    if (url === venueImgUrl) return;
    venueImgUrl = url;
    if (!url || typeof Image === 'undefined') {
      venueImg = null;
      return;
    }
    const img = new Image();
    img.src = url;
    venueImg = img;
  }
  syncVenueImage();

  function syncClipFrames() {
    const urls = Array.isArray(opts.clipFrames) ? opts.clipFrames : [];
    const sig = urls.join('|');
    if (sig === clipUrlsSig) return;
    clipUrlsSig = sig;
    if (!urls.length || typeof Image === 'undefined') {
      clipImages = [];
      return;
    }
    clipImages = urls.map((u) => {
      const img = new Image();
      img.src = u;
      return img;
    });
  }
  syncClipFrames();

  function drawAnimatedImageCover(img, w, h, phase, alpha = 0.56) {
    if (!img || !img.complete || !img.naturalWidth) return;
    // Smooth cinema Ken Burns gentle zoom + slow drift so the scene ALWAYS feels alive!
    const zoom = 1.04 + 0.07 * (0.5 + 0.5 * Math.sin(phase));
    const panX = Math.sin(phase * 0.7) * 18;
    const panY = Math.cos(phase * 0.55) * 10;
    const baseScale = Math.max(w / img.naturalWidth, h / img.naturalHeight) * zoom;
    const dw = img.naturalWidth * baseScale;
    const dh = img.naturalHeight * baseScale;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, (w - dw) / 2 + panX, (h - dh) / 2 + panY, dw, dh);
    ctx.restore();
  }

  function midiToLaneX(midi, w) {
    const { minMidi, maxMidi } = opts.profile;
    const span = Math.max(1, maxMidi - minMidi);
    const padX = Math.max(54, w * 0.06);
    const usableW = Math.max(120, w - padX * 2);
    const folded = foldNoteIntoWindow(midi, opts.profile);
    const norm = (folded - minMidi) / span;
    return padX + norm * usableW;
  }

  function buildKeyGeometry(w, h) {
    if (opts.playMode !== 'waterfall') {
      keyRects = [];
      return { keyTop: h - 74, keyHeight: 74, whiteW: 0 };
    }
    const { minMidi, maxMidi } = opts.profile;
    const whiteMidis = [];
    for (let m = minMidi; m <= maxMidi; m += 1) {
      if (!isBlackKey(m)) whiteMidis.push(m);
    }
    const keyHeight = Math.min(165, Math.round(h * 0.32));
    const keyTop = h - keyHeight;
    const whiteW = w / Math.max(1, whiteMidis.length);

    const rects = [];
    const whiteXByMidi = new Map();
    whiteMidis.forEach((m, idx) => {
      const x = idx * whiteW;
      whiteXByMidi.set(m, x);
      rects.push({ midi: m, isBlack: false, x, y: keyTop, w: whiteW, h: keyHeight });
    });

    for (let m = minMidi; m <= maxMidi; m += 1) {
      if (!isBlackKey(m)) continue;
      const prevWhiteX = whiteXByMidi.get(m - 1);
      if (prevWhiteX === undefined) continue;
      const bw = whiteW * 0.66;
      const bh = keyHeight * 0.62;
      rects.push({ midi: m, isBlack: true, x: prevWhiteX + whiteW - bw * 0.5, y: keyTop, w: bw, h: bh });
    }
    keyRects = rects;
    return { keyTop, keyHeight, whiteW };
  }

  function noteColor(midi, hand, state = 'now') {
    if (state === 'hit') return '#34d399';
    if (opts.colorMode === 'rainbow') {
      const hex = RAINBOW_12[((midi % 12) + 12) % 12];
      return state === 'soon' ? `${hex}77` : hex;
    }
    if (hand === 'L') return state === 'soon' ? 'rgba(56, 189, 248, 0.45)' : '#38bdf8';
    return state === 'soon' ? 'rgba(251, 191, 36, 0.45)' : '#ff8a4c';
  }

  function spawnHitBurst(midi, hand) {
    lastHitPulseMs = performance.now();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvasEl.width / dpr;
    const h = canvasEl.height / dpr;
    if (opts.playMode === 'color_follow') {
      hitBursts.push({
        x: midiToLaneX(midi, w),
        y: h - 74,
        color: noteColor(midi, hand, 'hit'),
        born: performance.now(),
      });
      return;
    }
    const r = keyRects.find((k) => k.midi === midi);
    if (!r) return;
    hitBursts.push({
      x: r.x + r.w / 2,
      y: r.y,
      color: noteColor(midi, hand, 'hit'),
      born: performance.now(),
    });
  }

  function spawnRemoteNote(midi, peerName = 'Friend', color = '#38bdf8') {
    const midiNum = Number(midi);
    if (!Number.isFinite(midiNum)) return;
    const folded = foldNoteIntoWindow(midiNum, opts.profile);
    const noteName = midiToNoteName(folded);
    if (!noteName) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvasEl.width / dpr;
    const h = canvasEl.height / dpr;
    let x = midiToLaneX(folded, w);
    let y = h - 74;
    if (opts.playMode === 'waterfall') {
      const r = keyRects.find((k) => k.midi === folded);
      if (r) {
        x = r.x + r.w / 2;
        y = r.y;
      }
    }
    remoteSparks.push({
      x,
      y,
      label: `${String(peerName || 'Friend').slice(0, 14)} · ${noteName}`,
      color: color || '#38bdf8',
      born: performance.now(),
    });
    if (remoteSparks.length > 28) remoteSparks.shift();
  }

  function drawRemoteSparks(nowMs) {
    for (let i = remoteSparks.length - 1; i >= 0; i -= 1) {
      const sp = remoteSparks[i];
      const age = (nowMs - sp.born) / 1100;
      if (age >= 1) {
        remoteSparks.splice(i, 1);
        continue;
      }
      const alpha = Math.max(0, 1 - age * age);
      const liftY = sp.y - 26 - age * 46;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = sp.color;
      ctx.lineWidth = 2.6;
      ctx.shadowColor = sp.color;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 14 + age * 26, 0, Math.PI * 2);
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.font = '800 11px system-ui, sans-serif';
      const tw = ctx.measureText(sp.label).width;
      const bw = tw + 14;
      const bh = 20;
      ctx.fillStyle = 'rgba(11, 12, 18, 0.86)';
      roundRect(ctx, sp.x - bw / 2, liftY - bh / 2, bw, bh, 9);
      ctx.fill();
      ctx.strokeStyle = sp.color;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#f0f9ff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sp.label, sp.x, liftY);
      ctx.restore();
    }
  }

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvasEl.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width || 1100));
    const h = Math.max(260, Math.round(rect.height || 470));
    if (canvasEl.width !== Math.round(w * dpr) || canvasEl.height !== Math.round(h * dpr)) {
      canvasEl.width = Math.round(w * dpr);
      canvasEl.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildKeyGeometry(w, h);
  }

  function drawDawgRhythmDropStage(w, h, playState, upcomingNotes, litMap, activeInputs, nowMs) {
    const hitY = h - 74;
    const tNow = playState?.currentTime || 0;
    const dur = Math.max(12, playState?.duration || 120);

    // 1. Live Animated Video Clip Backdrop:
    //    - Real MP4 <video> shines underneath when hasActiveVideo is true
    //    - Otherwise smoothly plays the song's multi-frame music-video clip reel (crossfade + Ken Burns)
    //    - Fallback: continuously animated Ken Burns motion on the song's unique Shiosaki artwork!
    if (hasActiveVideo) {
      ctx.clearRect(0, 0, w, h);
    } else {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#071124');
      bg.addColorStop(0.65, '#0c1b36');
      bg.addColorStop(1, '#060c1a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const loadedClips = clipImages.filter((im) => im.complete && im.naturalWidth > 0);
      if (loadedClips.length >= 2) {
        // Sync real music-video shots cleanly across the song (one shot every ~6.5s with silky 1.5s crossfade!)
        const shotSec = Math.max(5.5, Math.min(9.0, dur / loadedClips.length));
        const rawPos = (tNow + nowMs * 0.00008) / shotSec;
        const idxA = Math.floor(rawPos) % loadedClips.length;
        const idxB = (idxA + 1) % loadedClips.length;
        const frac = rawPos - Math.floor(rawPos);
        const fadeStart = 0.76;
        const blend = frac > fadeStart ? (frac - fadeStart) / (1 - fadeStart) : 0;

        drawAnimatedImageCover(loadedClips[idxA], w, h, nowMs * 0.00045 + idxA, 0.90 * (1 - blend));
        if (blend > 0.001) {
          drawAnimatedImageCover(loadedClips[idxB], w, h, nowMs * 0.00045 + idxB, 0.90 * blend);
        }
      } else if (venueImg && venueImg.complete && venueImg.naturalWidth > 0) {
        drawAnimatedImageCover(venueImg, w, h, nowMs * 0.0005, 0.86);
      }
    }

    // Light cinema framing wash only at top/bottom edges so the actual music video shines bright & clear!
    const vig = ctx.createLinearGradient(0, 0, 0, h);
    vig.addColorStop(0, 'rgba(6, 12, 26, 0.30)');
    vig.addColorStop(0.22, 'rgba(6, 12, 26, 0.04)');
    vig.addColorStop(0.75, 'rgba(6, 12, 26, 0.08)');
    vig.addColorStop(1, 'rgba(5, 10, 22, 0.52)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Optional Christmas Holiday Magic (soft snowfall, twinkling fairy lights & beat-synced dancing crowd!)
    if (opts.isChristmas) {
      drawChristmasFestiveLayer(w, h, hitY, playState, nowMs);
    }

    // 2. Clean unobstructed music video stage (ZERO cluttered vertical grid/divider/drop lines!)
    const { minMidi, maxMidi } = opts.profile;
    const midSplit = Math.round((minMidi + maxMidi) / 2);
    const splitX = midiToLaneX(midSplit, w);

    ctx.save();
    ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('◀ LEFT LUMI', splitX * 0.5, h - 16);
    ctx.fillText('RIGHT LUMI ▶', splitX + (w - splitX) * 0.5, h - 16);
    ctx.restore();

    // 3. DAWG-Style Drop-Down Rhythm Notes (pure clean pills gliding over the bright HD video — no vertical trails!)
    const travelTop = 104;
    const travelH = Math.max(120, hitY - travelTop);
    const pxPerSec = travelH / opts.lookaheadSec;

    for (const n of upcomingNotes) {
      if (n.status === 'hit') continue;
      const dt = n.t - tNow;
      if (dt < -0.25 || dt > opts.lookaheadSec + 0.15) continue;

      const x = midiToLaneX(n.midi, w);
      const pillW = n.hand === 'L' ? 42 : 48;
      const pillH = Math.max(28, Math.min(72, (n.dur || 0.4) * pxPerSec * 0.55));
      // Center of the pill lands DEAD-CENTER on the dotted Hit Line right at dt = 0!
      const centerY = hitY - dt * pxPerSec;
      const topY = centerY - pillH / 2;
      const col = noteColor(n.midi, n.hand, 'now');
      const isHot = Math.abs(dt) <= 0.35;

      ctx.save();
      // Glowing rounded rhythm pill
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = isHot ? 26 : 14;
      roundRect(ctx, x - pillW / 2, topY, pillW, pillH, 12);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Crisp highlight rim + note name inside pill
      ctx.strokeStyle = isHot ? '#ffffff' : 'rgba(255,255,255,0.45)';
      ctx.lineWidth = isHot ? 2.5 : 1.2;
      ctx.stroke();

      ctx.fillStyle = '#071021';
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(midiToNoteName(foldNoteIntoWindow(n.midi, opts.profile)), x, topY + pillH / 2);
      ctx.restore();
    }

    // 4. Clean Semi-Broken Translucent Hit Line + Transparent Dashed Landing Ring(s)
    ctx.save();
    ctx.globalAlpha = 0.65;
    ctx.strokeStyle = opts.venue?.accent || '#fbbf24';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([12, 9]);
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(28, hitY);
    ctx.lineTo(w - 28, hitY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Show the transparent dashed landing ring on the Hit Line for the next falling beat (dim 'soon' -> bright 'now'!)
    const activeEntries = Array.from(litMap.entries())
      .filter(([, info]) => info.state === 'wait' || info.state === 'now')
      .sort((a, b) => a[0] - b[0]);

    let ringEntries = Array.from(litMap.entries())
      .filter(([, info]) => info.state === 'wait' || info.state === 'now' || info.state === 'soon')
      .sort((a, b) => a[0] - b[0]);
    if (ringEntries.length === 0) {
      const nextUpcoming = upcomingNotes.find((n) => n.status === 'pending' && (n.t - tNow) >= -0.25 && (n.t - tNow) <= opts.lookaheadSec);
      if (nextUpcoming) {
        ringEntries = upcomingNotes
          .filter((n) => n.status === 'pending' && Math.abs(n.t - nextUpcoming.t) <= 0.05)
          .map((n) => [foldNoteIntoWindow(n.midi, opts.profile), { hand: n.hand, state: 'soon', t: n.t }]);
      }
    }

    // Pure transparent semi-broken dashed target ring on the Hit Line (zero opaque fill inside!)
    for (const [midi, info] of ringEntries) {
      const x = midiToLaneX(midi, w);
      const col = noteColor(midi, info.hand, 'now');
      const dt = typeof info.t === 'number' ? Math.max(0, info.t - tNow) : 0;
      const proximity = Math.max(0, Math.min(1, 1 - dt / Math.max(0.5, opts.lookaheadSec)));
      const ringR = 23;

      ctx.save();
      // Keep interior 100% transparent — only crisp semi-broken dashed outline + precision Hit-Line ticks!
      ctx.globalAlpha = 0.50 + proximity * 0.45;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.2 + proximity * 1.0;
      ctx.setLineDash([7, 6]);
      ctx.shadowColor = col;
      ctx.shadowBlur = 8 + proximity * 12;
      ctx.beginPath();
      ctx.arc(x, hitY, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Subtle translucent note label just below the ring so center stays completely clear & transparent
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 0.78;
      ctx.fillStyle = col;
      ctx.font = '800 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(midiToNoteName(midi), x, hitY + ringR + 5);
      ctx.restore();
    }

    // Echo currently pressed physical LUMI finger touches along the Hit Line
    for (const pressedMidi of activeInputs) {
      const x = midiToLaneX(pressedMidi, w);
      ctx.save();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 3;
      ctx.shadowColor = '#34d399';
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(x, hitY, 27, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Top-Right LUMI Status + Smart Piano Blend card (Top-Left Difficulty T1-T5 is now a real interactive HTML overlay!)
    const cardW = 286;
    const cardX = w - cardW - 20;
    const cardY = 16;
    ctx.save();
    ctx.fillStyle = 'rgba(7, 16, 33, 0.78)';
    roundRect(ctx, cardX, cardY, cardW, 54, 12);
    ctx.fill();
    ctx.strokeStyle = lumiRgbReady ? 'rgba(52, 211, 153, 0.55)' : 'rgba(148, 163, 184, 0.28)';
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = lumiRgbReady ? '#34d399' : '#fbbf24';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.fillText(
      lumiRgbReady ? '● DUAL LUMI LIGHTS LIVE (1:1 SYNC)' : lumiConnected ? '● LUMI CONNECTED · SYNCING LIGHTS' : '● PLUG IN USB LUMI KEYS',
      cardX + 12,
      cardY + 20
    );

    const streak = playState?.streak || 0;
    ctx.fillStyle = streak > 0 ? '#34d399' : '#e2e8f0';
    ctx.font = '600 12px system-ui, sans-serif';
    const blendStatus = streak > 0
      ? `🎹 On-Time Grand Piano ACTIVE · Streak ${streak}`
      : `🎹 On-Time Piano Ready · Mistakes Stay Silent`;
    ctx.fillText(blendStatus, cardX + 12, cardY + 40);

    // Bottom status line showing exact active lit key(s) on the physical LUMI
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.88)';
    ctx.font = '700 12px system-ui, sans-serif';
    const litNames = activeEntries.map(([m]) => midiToNoteName(m)).filter(Boolean);
    const litText = litNames.length
      ? `TAP LIT LUMI KEY${litNames.length > 1 ? 'S' : ''}: ${litNames.join(' + ')}`
      : (lastPressedLabel ? `LUMI Touched: ${lastPressedLabel}` : 'Watch notes drop to the gold line & tap the matching lit LUMI key!');
    ctx.fillText(litText, w / 2, h - 18);
    ctx.restore();

    // 7. Hit burst rings along the Hit Line
    for (let i = hitBursts.length - 1; i >= 0; i -= 1) {
      const b = hitBursts[i];
      const age = (nowMs - b.born) / 420;
      if (age >= 1) {
        hitBursts.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = 1 - age;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 16 + age * 40, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    drawRemoteSparks(nowMs);
  }

  function drawChristmasFestiveLayer(w, h, hitY, playState, nowMs) {
    const bpm = Math.max(60, Math.min(160, Number(opts.bpm) || 108));
    const beatPhase = (nowMs / 1000) * (bpm / 60) * Math.PI;
    const streak = playState?.streak || 0;
    const energyBoost = Math.min(1.0, streak / 10);
    const hitAge = Math.max(0, 1 - (nowMs - lastHitPulseMs) / 380);

    // 1. Twinkling warm holiday fairy-light garland along the top edge
    const lightCols = ['#fbbf24', '#f43f5e', '#34d399', '#38bdf8', '#fde047'];
    const bulbCount = Math.max(14, Math.floor(w / 62));
    ctx.save();
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.25)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i <= bulbCount; i += 1) {
      const bx = (i / bulbCount) * w;
      const sag = Math.sin((i / bulbCount) * Math.PI * 4) * 6;
      if (i === 0) ctx.moveTo(bx, 6 + sag);
      else ctx.lineTo(bx, 6 + sag);
    }
    ctx.stroke();

    for (let i = 1; i < bulbCount; i += 1) {
      const bx = (i / bulbCount) * w;
      const by = 8 + Math.sin((i / bulbCount) * Math.PI * 4) * 6;
      const col = lightCols[i % lightCols.length];
      const twinkle = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(beatPhase + i * 0.9));
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 10 + hitAge * 10;
      ctx.beginPath();
      ctx.arc(bx, by, 3.6 + hitAge * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 2. Soft parallax drifting winter snowfall
    ctx.save();
    for (const f of snowflakes) {
      const sx = ((f.x + Math.sin(nowMs * 0.0008 + f.phase) * f.sway) % 1 + 1) % 1 * w;
      const sy = ((f.y + (nowMs * 0.000045 * (1 + energyBoost * 0.45)) * f.speed * 10) % 1) * h;
      ctx.globalAlpha = f.alpha;
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#bae6fd';
      ctx.shadowBlur = f.r > 3 ? 6 : 0;
      ctx.beginPath();
      ctx.arc(sx, sy, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 3. Lively beat-synced dancing crowd along left & right stage wings (reacts to your hits & streak!)
    const floorY = h - 8;
    for (const d of DANCERS) {
      const dx = d.side === 'L' ? d.offset : w - d.offset;
      const bounce = Math.abs(Math.sin(beatPhase + d.phase)) * (8 + energyBoost * 10 + hitAge * 12);
      const sway = Math.sin(beatPhase * 0.5 + d.phase) * (5 + energyBoost * 6);
      const armWave = Math.sin(beatPhase + d.phase * 1.4) * (0.65 + energyBoost * 0.45 + hitAge * 0.5);
      const s = d.scale;
      const by = floorY - bounce;

      ctx.save();
      ctx.translate(dx + sway, by);
      ctx.scale(s, s);

      // Warm holiday rim glow under dancer when you nail a streak!
      if (energyBoost > 0.1 || hitAge > 0.1) {
        ctx.globalAlpha = 0.25 + hitAge * 0.35;
        ctx.fillStyle = d.scarf;
        ctx.beginPath();
        ctx.ellipse(0, bounce + 2, 24, 6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 0.88;

      // Cozy coat torso silhouette
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.quadraticCurveTo(-16, -28, -9, -42);
      ctx.lineTo(9, -42);
      ctx.quadraticCurveTo(16, -28, 14, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Dancing raised arms swaying to your playing!
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      // Left arm
      ctx.beginPath();
      ctx.moveTo(-10, -34);
      ctx.lineTo(-22, -44 - armWave * 16);
      ctx.stroke();
      // Right arm
      ctx.beginPath();
      ctx.moveTo(10, -34);
      ctx.lineTo(22, -44 + armWave * 16);
      ctx.stroke();

      // Festive colored winter scarf
      ctx.strokeStyle = d.scarf;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-9, -41);
      ctx.lineTo(9, -41);
      ctx.moveTo(4, -41);
      ctx.lineTo(9 + sway * 0.35, -24);
      ctx.stroke();

      // Head
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(0, -52, 9.5, 0, Math.PI * 2);
      ctx.fill();

      // Cute red & white Santa hat bobbing on the beat!
      if (d.hat) {
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(-10, -58);
        ctx.quadraticCurveTo(-2, -76, 12 + sway * 0.3, -68);
        ctx.lineTo(9, -58);
        ctx.closePath();
        ctx.fill();
        // Fluffy white brim & pom-pom
        ctx.fillStyle = '#ffffff';
        roundRect(ctx, -11, -61, 22, 5, 3);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(13 + sway * 0.3, -68, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function render(playState, upcomingNotes = [], activeInputs = new Set(), nowMs = performance.now()) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvasEl.width / dpr;
    const h = canvasEl.height / dpr;

    const rawLitMap = playState?.litTargetKeys || new Map();
    const litMap = new Map();
    for (const [m, info] of rawLitMap.entries()) {
      const midiNum = Number(m);
      if (!Number.isFinite(midiNum)) continue;
      litMap.set(foldNoteIntoWindow(midiNum, opts.profile), info);
    }

    // DEFAULT MODE: DAWG-style drop-down rhythm highway + 1:1 physical LUMI sync (ZERO virtual piano keyboard!)
    if (opts.playMode === 'color_follow') {
      keyRects = [];
      drawDawgRhythmDropStage(w, h, playState, upcomingNotes, litMap, activeInputs, nowMs);
      return;
    }

    // OPTIONAL FULL SCREEN KEYBOARD MODE (only if player explicitly clicks toggle)
    const { keyTop } = buildKeyGeometry(w, h);

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#071021');
    bg.addColorStop(0.65, '#0e1b33');
    bg.addColorStop(1, '#091120');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    if (venueImg && venueImg.complete && venueImg.naturalWidth > 0) {
      ctx.save();
      ctx.globalAlpha = 0.24;
      const scale = Math.max(w / venueImg.naturalWidth, keyTop / venueImg.naturalHeight);
      const dw = venueImg.naturalWidth * scale;
      const dh = venueImg.naturalHeight * scale;
      ctx.drawImage(venueImg, (w - dw) / 2, (keyTop - dh) / 2, dw, dh);
      ctx.restore();
    }

    const rectByMidi = new Map(keyRects.map((k) => [k.midi, k]));
    for (const k of keyRects) {
      if (!k.isBlack && k.midi % 12 === 0) {
        ctx.strokeStyle = k.midi === 60 ? 'rgba(251, 191, 36, 0.5)' : 'rgba(148, 163, 184, 0.16)';
        ctx.lineWidth = k.midi === 60 ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(k.x, 0);
        ctx.lineTo(k.x, keyTop);
        ctx.stroke();
      }
    }

    const tNow = playState?.currentTime || 0;
    const pxPerSec = keyTop / opts.lookaheadSec;
    for (const n of upcomingNotes) {
      if (n.status === 'hit') continue;
      const kr = rectByMidi.get(foldNoteIntoWindow(n.midi, opts.profile));
      if (!kr) continue;
      const dt = n.t - tNow;
      const bottomY = keyTop - dt * pxPerSec;
      const barH = Math.max(18, n.dur * pxPerSec);
      const topY = bottomY - barH;
      if (bottomY < 0 || topY > keyTop) continue;

      const col = noteColor(n.midi, n.hand, 'now');
      ctx.save();
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 14;
      roundRect(ctx, kr.x + 2, topY, Math.max(8, kr.w - 4), barH, 6);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.strokeStyle = opts.venue?.accent || (playState?.waitingForKeys ? '#fbbf24' : '#38bdf8');
    ctx.lineWidth = 3;
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(0, keyTop);
    ctx.lineTo(w, keyTop);
    ctx.stroke();
    ctx.restore();

    const whites = keyRects.filter((k) => !k.isBlack);
    const blacks = keyRects.filter((k) => k.isBlack);

    for (const k of whites) {
      const lit = litMap.get(k.midi);
      const pressed = activeInputs.has(k.midi);
      ctx.save();
      if (pressed) {
        ctx.fillStyle = lit ? '#34d399' : '#60a5fa';
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = 20;
      } else if (lit) {
        ctx.fillStyle = noteColor(k.midi, lit.hand, lit.state);
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = 22;
      } else {
        ctx.fillStyle = '#f1f5f9';
      }
      roundRect(ctx, k.x + 1, k.y + 1, k.w - 2, k.h - 2, 5);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1;
      ctx.stroke();

      if (opts.showNoteLabels && (k.midi % 12 === 0 || lit || pressed)) {
        ctx.fillStyle = lit || pressed ? '#071021' : '#334155';
        ctx.font = k.midi === 60 ? '800 11px system-ui, sans-serif' : '700 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(midiToNoteName(k.midi), k.x + k.w / 2, k.y + k.h - 14);
      }
      ctx.restore();
    }

    for (const k of blacks) {
      const lit = litMap.get(k.midi);
      const pressed = activeInputs.has(k.midi);
      ctx.save();
      if (pressed) {
        ctx.fillStyle = lit ? '#10b981' : '#3b82f6';
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = 22;
      } else if (lit) {
        ctx.fillStyle = noteColor(k.midi, lit.hand, lit.state);
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = 24;
      } else {
        ctx.fillStyle = '#0f172a';
      }
      roundRect(ctx, k.x, k.y, k.w, k.h, 4);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = lit || pressed ? '#ffffff' : '#334155';
      ctx.lineWidth = lit || pressed ? 2 : 1;
      ctx.stroke();

      if (opts.showNoteLabels && (lit || pressed)) {
        ctx.fillStyle = '#071021';
        ctx.font = '800 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(midiToNoteName(k.midi), k.x + k.w / 2, k.y + k.h - 10);
      }
      ctx.restore();
    }

    for (let i = hitBursts.length - 1; i >= 0; i -= 1) {
      const b = hitBursts[i];
      const age = (nowMs - b.born) / 420;
      if (age >= 1) {
        hitBursts.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = 1 - age;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 12 + age * 36, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    drawRemoteSparks(nowMs);
  }

  function hitTestKey(clientX, clientY) {
    if (opts.playMode !== 'waterfall') return null;
    const rect = canvasEl.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    for (const k of keyRects) {
      if (k.isBlack && x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h) return k.midi;
    }
    for (const k of keyRects) {
      if (!k.isBlack && x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h) return k.midi;
    }
    return null;
  }

  const onDown = (e) => {
    const m = hitTestKey(e.clientX, e.clientY);
    if (m !== null) {
      activePointers.set(e.pointerId, m);
      onPointerNote?.({ type: 'on', midi: m, velocity: 100, source: 'touch' });
    }
  };
  const onUp = (e) => {
    const m = activePointers.get(e.pointerId);
    if (m !== undefined) {
      activePointers.delete(e.pointerId);
      onPointerNote?.({ type: 'off', midi: m, velocity: 0, source: 'touch' });
    }
  };

  canvasEl.addEventListener('pointerdown', onDown);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);

  return {
    resize,
    render,
    spawnHitBurst,
    spawnRemoteNote,
    setLastPressedLabel(label) { lastPressedLabel = label || ''; },
    setLumiHardwareState({ connected, rgbReady } = {}) {
      lumiConnected = Boolean(connected);
      lumiRgbReady = Boolean(rgbReady);
    },
    setOptions(patch) {
      opts = {
        ...opts,
        ...patch,
        profile: sanitizeProfile(patch.profile !== undefined ? patch.profile : opts.profile),
      };
      if ('hasActiveVideo' in patch) hasActiveVideo = Boolean(patch.hasActiveVideo);
      syncVenueImage();
      syncClipFrames();
    },
    dispose() {
      canvasEl.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    },
  };
}

function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
