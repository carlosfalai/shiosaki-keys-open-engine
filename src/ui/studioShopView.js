import { VENUES, PIANO_VOICES, OPERA_BOSS_IDS, PIANIST_RANKS } from '../game/constants.js';

export function renderStudioShopView(containerEl, {
  saveState,
  slots,
  catalog,
  lumiStatus,
  onSelectVenue,
  onBuyVenue,
  onSelectVoice,
  onBuyVoice,
  onPreviewVoice,
  onSwitchSlot,
  onToggleUnlockAll,
  onLedSelfTest,
}) {
  const rank = PIANIST_RANKS[saveState.rankIndex] || PIANIST_RANKS[0];
  const operaSongs = (catalog?.songs || []).filter((s) => OPERA_BOSS_IDS.includes(s.id));

  containerEl.innerHTML = `
    <div class="studio-shell">
      <div class="studio-banner">
        <div>
          <div class="modal-eyebrow">CAREER STUDIO & UNLOCKS</div>
          <h2>${esc(saveState.playerName)} · ${esc(rank.name)}</h2>
          <p>Earn Stars on every song to unlock Shiosaki venues, concert piano voices, and all 6 Opera Recital Bosses.</p>
        </div>
        <div class="studio-balance">
          <div class="star-big">★ ${saveState.stars}</div>
          <div class="xp-sub">${saveState.xp} XP · ${saveState.operaBossSeals.length}/6 Opera Seals</div>
        </div>
      </div>

      <section class="studio-section">
        <h3>Shiosaki Venues (5 Unlockable Stages)</h3>
        <div class="card-grid venues-grid">
          ${VENUES.map((v) => {
            const owned = saveState.unlockedVenues.includes(v.id);
            const active = saveState.activeVenueId === v.id;
            return `
              <div class="shop-card ${active ? 'selected' : ''}">
                <img class="shop-img" src="${esc(v.artUrl)}" alt="${esc(v.name)}" />
                <div class="shop-body">
                  <div class="shop-title">${esc(v.name)}</div>
                  <div class="shop-desc">${esc(v.subtitle)}</div>
                  ${active
                    ? '<span class="equipped-pill">EQUIPPED</span>'
                    : owned
                      ? `<button class="btn-secondary btn-sm" data-equip-venue="${esc(v.id)}">Use Venue</button>`
                      : `<button class="btn-gold btn-sm" data-buy-venue="${esc(v.id)}" data-cost="${v.cost}">Unlock · ★ ${v.cost}</button>`
                  }
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <section class="studio-section">
        <h3>Piano Voices (Live Low-Latency Sound)</h3>
        <div class="card-grid voices-grid">
          ${PIANO_VOICES.map((p) => {
            const owned = saveState.unlockedVoices.includes(p.id);
            const active = saveState.activeVoiceId === p.id;
            return `
              <div class="shop-card voice-card ${active ? 'selected' : ''}">
                ${p.artUrl ? `<img class="shop-img voice-img" src="${esc(p.artUrl)}" alt="${esc(p.name)}" loading="lazy" />` : ''}
                <div class="shop-body">
                  <div class="shop-title">🎹 ${esc(p.name)}</div>
                  <div class="shop-desc">${esc(p.description)}</div>
                  <div class="voice-btn-row">
                    <button class="btn-ghost btn-sm" data-preview-voice="${esc(p.id)}">🔊 Hear Chord</button>
                    ${active
                      ? '<span class="equipped-pill">ACTIVE</span>'
                      : owned
                        ? `<button class="btn-secondary btn-sm" data-equip-voice="${esc(p.id)}">Select</button>`
                        : `<button class="btn-gold btn-sm" data-buy-voice="${esc(p.id)}" data-cost="${p.cost}">Unlock · ★ ${p.cost}</button>`
                    }
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <section class="studio-section">
        <h3>🎭 6 Shiosaki Opera Boss Seals (Clear with Grade B or Higher)</h3>
        <div class="opera-wall">
          ${operaSongs.map((op) => {
            const cleared = saveState.operaBossSeals.includes(op.id);
            return `
              <div class="opera-seal-card ${cleared ? 'cleared' : ''}">
                ${op.coverUrl ? `<img class="seal-thumb" src="${esc(op.coverUrl)}" alt="${esc(op.title)}" loading="lazy" />` : `<div class="seal-icon">${cleared ? '👑' : '🎭'}</div>`}
                <div class="seal-meta">
                  <div class="seal-title">${cleared ? '👑 ' : '🎭 '}${esc(op.title)}</div>
                  <div class="seal-cast">${esc(op.operaCast || op.language)}</div>
                </div>
                <div class="seal-status">${cleared ? 'SEALED' : 'AWAITING'}</div>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <section class="studio-section settings-row">
        <div class="settings-box">
          <h4>Save Slots (3 Profiles)</h4>
          <div class="slot-row">
            ${slots.map((sl) => `
              <button class="slot-btn ${sl.slotId === saveState.slotId ? 'active' : ''}" data-slot="${sl.slotId}">
                <strong>Slot ${sl.slotId}</strong>
                <span>★ ${sl.stars} · ${esc(sl.rank.name)}</span>
              </button>
            `).join('')}
          </div>
        </div>

        <div class="settings-box">
          <h4>LUMI Hardware & Free Practice</h4>
          <div class="settings-actions">
            <button class="btn-secondary" id="studio-led-test">
              ✨ Test LUMI Key Lights (${lumiStatus.connected ? esc(lumiStatus.deviceName) : 'Not Connected'})
            </button>
            <button class="toggle-chip ${saveState.unlockAll ? 'active' : ''}" id="studio-unlock-all">
              🔓 Unlock All ${catalog?.totalSongs || 172} Songs (Free Practice): ${saveState.unlockAll ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      </section>
    </div>
  `;

  containerEl.querySelectorAll('[data-equip-venue]').forEach((b) => b.addEventListener('click', () => onSelectVenue(b.dataset.equipVenue)));
  containerEl.querySelectorAll('[data-buy-venue]').forEach((b) => b.addEventListener('click', () => onBuyVenue(b.dataset.buyVenue, Number(b.dataset.cost))));
  containerEl.querySelectorAll('[data-equip-voice]').forEach((b) => b.addEventListener('click', () => onSelectVoice(b.dataset.equipVoice)));
  containerEl.querySelectorAll('[data-buy-voice]').forEach((b) => b.addEventListener('click', () => onBuyVoice(b.dataset.buyVoice, Number(b.dataset.cost))));
  containerEl.querySelectorAll('[data-preview-voice]').forEach((b) => b.addEventListener('click', () => onPreviewVoice(b.dataset.previewVoice)));
  containerEl.querySelectorAll('[data-slot]').forEach((b) => b.addEventListener('click', () => onSwitchSlot(Number(b.dataset.slot))));
  containerEl.querySelector('#studio-unlock-all')?.addEventListener('click', onToggleUnlockAll);
  containerEl.querySelector('#studio-led-test')?.addEventListener('click', onLedSelfTest);
}

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
