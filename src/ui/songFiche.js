import { renderMiniRadarSvg } from './songWheel.js';

export function renderSongFicheModal(containerEl, {
  song,
  practiceOpts,
  onUpdateOpts,
  onPlay,
  onClose,
}) {
  if (!song) {
    containerEl.innerHTML = '';
    containerEl.classList.add('hidden');
    return;
  }
  containerEl.classList.remove('hidden');

  const tiers = [
    { v: 1, label: 'T1 · Song Chords (Easy)' },
    { v: 2, label: 'T2 · 2-Hand Song Piano' },
    { v: 3, label: 'T3 · Vocal Melody + Chords' },
    { v: 4, label: 'T4 · Concert Piano' },
    { v: 5, label: 'T5 · Master Piano' },
  ];

  containerEl.innerHTML = `
    <div class="modal-card fiche-card">
      <div class="modal-head">
        <div>
          <div class="modal-eyebrow">${song.isOperaBoss ? '🎭 OPERA RECITAL BOSS' : esc(song.album)} · ${esc(song.key)} · ${Math.round(song.bpm)} BPM</div>
          <h2>${esc(song.title)} ${song.titleNative ? `<span class="native-inline">${esc(song.titleNative)}</span>` : ''}</h2>
        </div>
        <button class="btn-ghost" id="fiche-close">✕ Close</button>
      </div>

      <div class="fiche-grid">
        <div class="fiche-left">
          <img class="fiche-cover" src="${esc(song.coverUrl)}" alt="" />
          <p class="fiche-occasion">${esc(song.occasion || `${song.artist} · ${song.language}`)}</p>
          <div class="fiche-radar-box">
            ${renderMiniRadarSvg(song.radar)}
            <div class="fiche-note-counts">
              <div>Tier 1 Notes: <strong>${song.noteCounts?.['1'] || 0}</strong></div>
              <div>Tier 3 Notes: <strong>${song.noteCounts?.['3'] || 0}</strong></div>
              <div>Tier 5 Notes: <strong>${song.noteCounts?.['5'] || 0}</strong></div>
            </div>
          </div>
        </div>

        <div class="fiche-controls">
          <label class="ctrl-group">
            <span>Visual Guidance Mode</span>
            <div class="seg-row">
              <button class="seg-btn ${practiceOpts.playMode === 'color_follow' ? 'active' : ''}" data-play-mode="color_follow">✨ Eyes on LUMI (No Screen Keys)</button>
              <button class="seg-btn ${practiceOpts.playMode === 'waterfall' ? 'active' : ''}" data-play-mode="waterfall">🎹 Screen Waterfall Keys</button>
            </div>
          </label>

          <label class="ctrl-group">
            <span>Difficulty Tier</span>
            <select id="fiche-tier">
              ${tiers.map((t) => `<option value="${t.v}" ${practiceOpts.tier === t.v ? 'selected' : ''}>${t.label}</option>`).join('')}
            </select>
          </label>

          <label class="ctrl-group">
            <span>Hands</span>
            <div class="seg-row">
              <button class="seg-btn ${practiceOpts.handMode === 'both' ? 'active' : ''}" data-hand="both">Both Hands</button>
              <button class="seg-btn ${practiceOpts.handMode === 'R' ? 'active' : ''}" data-hand="R">Right Hand Only</button>
              <button class="seg-btn ${practiceOpts.handMode === 'L' ? 'active' : ''}" data-hand="L">Left Hand Only</button>
            </div>
          </label>

          <label class="ctrl-group">
            <span>Tempo Speed</span>
            <div class="seg-row">
              ${[0.5, 0.75, 1.0].map((sp) => `
                <button class="seg-btn ${practiceOpts.speed === sp ? 'active' : ''}" data-speed="${sp}">${Math.round(sp * 100)}%</button>
              `).join('')}
            </div>
          </label>

          <div class="toggle-grid">
            <button class="toggle-chip ${practiceOpts.waitMode ? 'active' : ''}" id="fiche-wait">
              🎵 Follow My Pace: ${practiceOpts.waitMode ? 'ON (Moves at your speed)' : 'OFF (Live Tempo)'}
            </button>
            <button class="toggle-chip ${practiceOpts.dynamicDifficulty ? 'active' : ''}" id="fiche-dyn">
              ⚡ Difficulty Ramp: ${practiceOpts.dynamicDifficulty ? 'ON (Increases with time)' : 'FIXED'}
            </button>
          </div>

          <button class="btn-primary btn-lg" id="fiche-play">▶ START PLAYING NOW</button>
        </div>
      </div>
    </div>
  `;

  containerEl.querySelector('#fiche-close')?.addEventListener('click', onClose);
  containerEl.querySelector('#fiche-tier')?.addEventListener('change', (e) => {
    onUpdateOpts({ tier: Number(e.target.value) });
  });
  containerEl.querySelectorAll('[data-play-mode]').forEach((b) => {
    b.addEventListener('click', () => onUpdateOpts({ playMode: b.dataset.playMode }));
  });
  containerEl.querySelectorAll('[data-hand]').forEach((b) => {
    b.addEventListener('click', () => onUpdateOpts({ handMode: b.dataset.hand }));
  });
  containerEl.querySelectorAll('[data-speed]').forEach((b) => {
    b.addEventListener('click', () => onUpdateOpts({ speed: Number(b.dataset.speed) }));
  });
  containerEl.querySelector('#fiche-wait')?.addEventListener('click', () => {
    onUpdateOpts({ waitMode: !practiceOpts.waitMode });
  });
  containerEl.querySelector('#fiche-dyn')?.addEventListener('click', () => {
    onUpdateOpts({ dynamicDifficulty: !practiceOpts.dynamicDifficulty });
  });
  containerEl.querySelector('#fiche-play')?.addEventListener('click', () => onPlay(song.id));
}

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
