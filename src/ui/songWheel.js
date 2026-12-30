import { UI_ART } from './artManifest.js';
import { isIosAppStoreBuild } from '../creator/communityApi.js';

export function renderSongWheel(containerEl, {
  catalog,
  saveState,
  activeAlbum,
  selectedSongId,
  setlistIds = [],
  endless = false,
  offlineSavedIds = new Set(),
  followingHandles = new Set(),
  friendHandles = new Set(),
  isSongUnlocked,
  onSelectAlbum,
  onFocusSong,
  onPlaySong,
  onOpenFiche,
  onAddSetlist,
  onClearSetlist,
  onShareSetlist,
  onDownloadSetlistOffline,
  onToggleEndless,
  onUnlockSong,
  onLoadShareCode,
  onSaveOffline,
  onShareSong,
  onOpenGithubSearch,
  onFollowArtist,
  onOpenTipModal,
}) {
  const albums = ['All', ...(catalog?.albums || [])];
  const filtered = (catalog?.songs || []).filter((s) => activeAlbum === 'All' || s.album === activeAlbum || (Array.isArray(s.extraAlbums) && s.extraAlbums.includes(activeAlbum)));
  const focusIdx = Math.max(0, filtered.findIndex((s) => s.id === selectedSongId));
  const focused = filtered[focusIdx] || filtered[0] || null;

  // Build up to 7-card cylindrical drum wheel window centered on focusIdx without duplicating small albums
  const wheelCards = [];
  if (filtered.length > 0 && filtered.length <= 7) {
    for (let i = 0; i < filtered.length; i += 1) {
      wheelCards.push({ song: filtered[i], offset: Math.max(-3, Math.min(3, i - focusIdx)) });
    }
  } else {
    for (let offset = -3; offset <= 3; offset += 1) {
      if (filtered.length === 0) break;
      const idx = ((focusIdx + offset) % filtered.length + filtered.length) % filtered.length;
      wheelCards.push({ song: filtered[idx], offset });
    }
  }

  const unlocked = focused ? (focused.isCommunitySong || focused.isOfflineSaved || isSongUnlocked(saveState, focused.id, focused.starCost)) : false;
  const best = focused ? saveState.bestBySong?.[focused.id] : null;
  const hasSeal = focused && saveState.operaBossSeals?.includes(focused.id);
  const isSavedOffline = focused ? Boolean(focused.isOfflineSaved || offlineSavedIds.has(focused.id) || (focused.songId && offlineSavedIds.has(focused.songId))) : false;
  const artistHandleClean = focused ? String(focused.artistHandle || '').replace(/^@+/, '').toLowerCase() : '';
  const isFriend = artistHandleClean && friendHandles.has(artistHandleClean);
  const isFollowing = artistHandleClean && (isFriend || followingHandles.has(artistHandleClean));
  const showTipBtn = Boolean(
    focused &&
    !isIosAppStoreBuild() &&
    (focused.artistTipUrl || focused.artistTipHandle || focused.artistTipQrData)
  );

  function albumPrefix(alb) {
    if (alb === 'Christmas Classics') return '🎄 ';
    if (alb === 'Shiosaki Pet') return '🐾 ';
    if (alb === 'Shiosaki Operas') return '🎭 ';
    if (alb === 'Chinese') return '🏮 ';
    if (alb === 'Community Uploads') return '🌐 ';
    if (alb === 'Downloaded Offline') return '📥 ';
    return '';
  }

  containerEl.innerHTML = `
    <div class="wheel-shell">
      <div class="wheel-code-bar" style="--bar-art: url('${esc(UI_ART.vaultTapeSwap)}')">
        <div class="wheel-code-left">
          <div>
            <div class="wheel-code-eyebrow">🔑 UNIVERSAL CODE &amp; GITHUB LAUNCHER · SONGS, ALBUMS, @ARTISTS &amp; GITHUB REPOS</div>
            <div class="wheel-code-form">
              <input type="text" id="wheel-code-input" class="creator-input" placeholder="Paste DAWG-S/P/A code, @artist, or github.com/owner/repo" />
              <button class="btn-gold btn-sm" id="btn-wheel-load-code">▶ Load</button>
              <button class="btn-secondary btn-sm" id="btn-wheel-github-search">🐙 Connect GitHub</button>
            </div>
          </div>
        </div>
        ${setlistIds.length > 0 ? `
          <div class="wheel-setlist-drawer" id="wheel-setlist-drawer">
            <span class="setlist-count-pill">🎶 Setlist Queue: ${setlistIds.length}/20</span>
            <button class="btn-secondary btn-sm" id="btn-share-setlist">🔗 Share Setlist as Playlist Code</button>
            <button class="btn-gold btn-sm" id="btn-download-setlist">⬇ Download Setlist Offline ($0 DLC)</button>
            <button class="btn-ghost btn-sm" id="btn-clear-setlist">✕ Clear</button>
          </div>
        ` : ''}
      </div>

      <div class="album-tabs" role="tablist">
        ${albums.map((alb) => `
          <button class="album-tab ${alb === activeAlbum ? 'active' : ''}" data-album="${esc(alb)}">
            ${albumPrefix(alb)}${esc(alb)}
          </button>
        `).join('')}
      </div>

      <div class="wheel-stage">
        <div class="drum-column">
          <div class="drum-header">
            <span>SONG WHEEL · ${filtered.length} TRACKS</span>
            <div class="drum-nav">
              <button class="btn-ghost btn-sm" id="wheel-prev">▲ Prev</button>
              <button class="btn-ghost btn-sm" id="wheel-next">▼ Next</button>
            </div>
          </div>
          <div class="drum-list">
            ${wheelCards.map(({ song, offset }) => {
              const abs = Math.abs(offset);
              const isOpen = song.isCommunitySong || song.isOfflineSaved || isSongUnlocked(saveState, song.id, song.starCost);
              const sBest = saveState.bestBySong?.[song.id];
              const savedFlag = song.isOfflineSaved || offlineSavedIds.has(song.id);
              return `
                <button class="drum-card offset-${abs} ${offset === 0 ? 'focused' : ''} ${song.isOperaBoss ? 'opera-card' : ''}"
                        data-song-id="${esc(song.id)}">
                  <img class="drum-thumb" src="${esc(song.coverUrl || UI_ART.heroPianoTide)}" alt="" loading="lazy" />
                  <div class="drum-info">
                    <div class="drum-title">${song.isOperaBoss ? '👑 ' : song.isOfflineSaved ? '📥 ' : song.isCommunitySong ? '🌐 ' : ''}${esc(song.title)}</div>
                    <div class="drum-sub">${esc(song.titleNative || song.artist)} · ${Math.round(song.bpm)} BPM · ${esc(song.key)}</div>
                  </div>
                  <div class="drum-badges">
                    ${savedFlag ? '<span class="offline-pill">📥</span>' : ''}
                    ${sBest ? `<span class="grade-pill">${esc(sBest.grade)}</span>` : ''}
                    ${isOpen ? '<span class="open-pill">READY</span>' : `<span class="lock-pill">★ ${song.starCost}</span>`}
                  </div>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        ${focused ? `
          <div class="spotlight-panel">
            <div class="spotlight-vinyl-stage">
              <div class="spotlight-art-wrap">
                <img class="spotlight-art" src="${esc(focused.coverUrl || UI_ART.heroPianoTide)}" alt="${esc(focused.title)}" />
                <div class="spotlight-tag">${focused.isOperaBoss ? '🎭 OPERA RECITAL BOSS' : focused.isOfflineSaved ? '📥 DOWNLOADED OFFLINE' : focused.isCommunitySong ? '🌐 COMMUNITY UPLOAD' : esc(focused.album)}</div>
                ${hasSeal ? '<div class="seal-stamp">OPERA SEAL ✓</div>' : ''}
              </div>
            </div>
            <h2 class="spotlight-title">${esc(focused.title)}</h2>
            ${focused.titleNative ? `<div class="spotlight-native">${esc(focused.titleNative)}</div>` : ''}
            <div class="spotlight-meta">
              <span>${esc(focused.artist)}</span>
              <span>·</span>
              <span>${Math.round(focused.bpm)} BPM</span>
              <span>·</span>
              <span>${esc(focused.key)}</span>
              ${focused.shareCode ? `<span>·</span><span>Code: ${esc(focused.shareCode)}</span>` : `<span>·</span><span>Rank #${focused.rank}</span>`}
            </div>
            <div class="spotlight-radar-row">
              ${renderMiniRadarSvg(focused.radar)}
              <div class="spotlight-stats">
                <div>Best Grade: <strong>${best ? esc(best.grade) : '—'}</strong></div>
                <div>Best Streak: <strong>${best ? best.maxStreak : 0}</strong></div>
                <div>Lyrics: <strong>${focused.lyricsUrl || focused.inlineLyrics?.length ? 'Multilingual Sync' : focused.isOperaBoss ? 'Opera Act Banner' : 'Instrumental Mood'}</strong></div>
                <div>Setlist Queue: <strong>${setlistIds.length}/20</strong></div>
              </div>
            </div>
            <div class="spotlight-actions">
              ${unlocked
                ? `<div class="spotlight-play-pair">
                     <button class="btn-gold btn-lg" id="btn-play-catchy">⭐ JUST THE CATCHY PART</button>
                     <button class="btn-secondary btn-lg" id="btn-play-focused">▶ FULL SONG</button>
                   </div>`
                : `<button class="btn-gold btn-lg" id="btn-unlock-focused">★ UNLOCK FOR ${focused.starCost} STARS</button>`
              }
              <div class="spotlight-subactions">
                <button class="btn-ghost btn-sm ${isSavedOffline ? 'active-pill' : ''}" id="btn-save-offline">
                  ${isSavedOffline ? '✓ Saved' : '💾 Save Song'}
                </button>
                <button class="btn-ghost btn-sm" id="btn-share-focused">🔗 Share</button>
                ${showTipBtn ? `<button class="btn-gold btn-sm" id="btn-tip-focused-artist">💝 QR Tip</button>` : ''}
                <button class="btn-secondary btn-sm" id="btn-open-fiche">Details &amp; Practice</button>
                <button class="btn-ghost btn-sm" id="btn-add-setlist">+ Setlist</button>
                <button class="btn-ghost btn-sm ${endless ? 'active-pill' : ''}" id="btn-toggle-endless">Endless: ${endless ? 'ON' : 'OFF'}</button>
              </div>
              ${focused.isCommunitySong && artistHandleClean ? `
                <div class="spotlight-community-row">
                  <button class="btn-secondary btn-sm ${isFollowing ? 'active-pill' : ''}" id="btn-follow-focused-artist">
                    ${isFriend ? `🤝 Friends (@${esc(artistHandleClean)})` : isFollowing ? `✓ Following @${esc(artistHandleClean)}` : `🤝 Follow @${esc(artistHandleClean)}`}
                  </button>
                </div>
              ` : ''}
            </div>
          </div>
        ` : ''}
      </div>
    </div>
  `;

  containerEl.querySelector('#btn-wheel-load-code')?.addEventListener('click', () => {
    const val = containerEl.querySelector('#wheel-code-input')?.value?.trim();
    if (val) onLoadShareCode?.(val);
  });
  containerEl.querySelector('#wheel-code-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const val = e.target.value?.trim();
      if (val) onLoadShareCode?.(val);
    }
  });
  containerEl.querySelector('#btn-wheel-github-search')?.addEventListener('click', () => {
    onOpenGithubSearch?.();
  });
  containerEl.querySelector('#btn-share-setlist')?.addEventListener('click', () => onShareSetlist?.());
  containerEl.querySelector('#btn-download-setlist')?.addEventListener('click', () => onDownloadSetlistOffline?.());
  containerEl.querySelector('#btn-clear-setlist')?.addEventListener('click', () => onClearSetlist?.());

  containerEl.querySelectorAll('.album-tab').forEach((btn) => {
    btn.addEventListener('click', () => onSelectAlbum(btn.dataset.album));
  });
  containerEl.querySelectorAll('.drum-card').forEach((btn) => {
    btn.addEventListener('click', () => onFocusSong(btn.dataset.songId));
  });
  containerEl.querySelector('#wheel-prev')?.addEventListener('click', () => {
    if (!filtered.length) return;
    const prevIdx = (focusIdx - 1 + filtered.length) % filtered.length;
    onFocusSong(filtered[prevIdx].id);
  });
  containerEl.querySelector('#wheel-next')?.addEventListener('click', () => {
    if (!filtered.length) return;
    const nextIdx = (focusIdx + 1) % filtered.length;
    onFocusSong(filtered[nextIdx].id);
  });
  containerEl.querySelector('#btn-play-catchy')?.addEventListener('click', () => focused && onPlaySong(focused.id, { catchyOnly: true }));
  containerEl.querySelector('#btn-play-focused')?.addEventListener('click', () => focused && onPlaySong(focused.id, { catchyOnly: false }));
  containerEl.querySelector('#btn-unlock-focused')?.addEventListener('click', () => focused && onUnlockSong(focused));
  containerEl.querySelector('#btn-open-fiche')?.addEventListener('click', () => focused && onOpenFiche(focused));
  containerEl.querySelector('#btn-save-offline')?.addEventListener('click', () => focused && onSaveOffline?.(focused));
  containerEl.querySelector('#btn-share-focused')?.addEventListener('click', () => focused && onShareSong?.(focused));
  containerEl.querySelector('#btn-add-setlist')?.addEventListener('click', () => focused && onAddSetlist(focused.id));
  containerEl.querySelector('#btn-toggle-endless')?.addEventListener('click', () => onToggleEndless());
  containerEl.querySelector('#btn-follow-focused-artist')?.addEventListener('click', () => {
    if (artistHandleClean) onFollowArtist?.(artistHandleClean, isFollowing ? 'unfollow' : 'follow');
  });
  containerEl.querySelector('#btn-tip-focused-artist')?.addEventListener('click', () => {
    if (focused && (focused.artistTipUrl || focused.artistTipHandle || focused.artistTipQrData)) {
      onOpenTipModal?.({
        artistName: focused.artist,
        artistHandle: artistHandleClean,
        tipUrl: focused.artistTipUrl || '',
        tipHandle: focused.artistTipHandle || '',
        tipQrData: focused.artistTipQrData || '',
        tipLabel: focused.artistTipLabel || 'Support Musician Directly',
      });
    }
  });
}

export function renderMiniRadarSvg(radar = { melody: 60, chords: 55, twoHand: 50, speed: 60, expression: 65 }) {
  const axes = [
    { key: 'melody', label: 'MEL' },
    { key: 'chords', label: 'CHD' },
    { key: 'twoHand', label: '2-HND' },
    { key: 'speed', label: 'SPD' },
    { key: 'expression', label: 'EXPR' },
  ];
  const cx = 68;
  const cy = 66;
  const rMax = 44;

  const pt = (idx, frac) => {
    const ang = -Math.PI / 2 + (idx * 2 * Math.PI) / axes.length;
    return [cx + Math.cos(ang) * rMax * frac, cy + Math.sin(ang) * rMax * frac];
  };

  const ring = (frac) =>
    axes.map((_, i) => pt(i, frac).map((n) => n.toFixed(1)).join(',')).join(' ');
  const poly = axes
    .map((a, i) => pt(i, Math.max(0.15, (radar[a.key] || 50) / 100)).map((n) => n.toFixed(1)).join(','))
    .join(' ');

  const labels = axes.map((a, i) => {
    const [x, y] = pt(i, 1.25);
    return `<text x="${x.toFixed(1)}" y="${(y + 3).toFixed(1)}" text-anchor="middle" fill="#b8a898" font-size="8.5" font-weight="700">${a.label}</text>`;
  }).join('');

  return `
    <svg class="radar-svg" viewBox="0 0 136 132" width="136" height="132" aria-label="Piano Skill Radar">
      <polygon points="${ring(1.0)}" fill="rgba(251,191,36,0.06)" stroke="rgba(251,191,36,0.28)" stroke-width="1"/>
      <polygon points="${ring(0.6)}" fill="none" stroke="rgba(251,191,36,0.18)" stroke-width="1"/>
      <polygon points="${poly}" fill="rgba(255,122,61,0.34)" stroke="#fbbf24" stroke-width="2"/>
      ${labels}
    </svg>
  `;
}

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
