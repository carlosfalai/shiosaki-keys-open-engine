import { UI_ART } from './artManifest.js';
import {
  isIosAppStoreBuild,
  sanitizeTeacherBookingUrl,
  sanitizeDirectTipUrl,
  upsertTeacherListing,
  listTeacherListings,
  getTeacherListing,
  addTeacherLesson,
  deleteTeacherLesson,
} from '../creator/communityApi.js';
import {
  renderQrCodeSvg,
  sanitizeCustomQrDataUrl,
  compressQrImageFile,
} from '../creator/qrCodeSvg.js';
import { getOrCreateCreatorAccountId } from './creatorStudioView.js';

const LESSON_NOTE_PRESETS = {
  cinema_4note: {
    label: '4-Note Cinema Starter (E4-D4-E4-C4 + A-G-F-E)',
    pattern: '3 - 2 - 3 - 1 · 5 - 4 - 5 - 3',
    bpm: 92,
    key: 'A minor',
    notes: [
      { t: 1.0, dur: 0.6, midi: 64, hand: 'R' },
      { t: 1.65, dur: 0.6, midi: 62, hand: 'R' },
      { t: 2.3, dur: 0.6, midi: 64, hand: 'R' },
      { t: 2.95, dur: 0.6, midi: 60, hand: 'R' },
      { t: 1.0, dur: 2.4, midi: 57, hand: 'L' },
      { t: 3.6, dur: 0.6, midi: 67, hand: 'R' },
      { t: 4.25, dur: 0.6, midi: 65, hand: 'R' },
      { t: 4.9, dur: 0.6, midi: 67, hand: 'R' },
      { t: 5.55, dur: 0.6, midi: 64, hand: 'R' },
      { t: 3.6, dur: 2.4, midi: 55, hand: 'L' },
      { t: 6.2, dur: 0.6, midi: 64, hand: 'R' },
      { t: 6.85, dur: 0.6, midi: 62, hand: 'R' },
      { t: 7.5, dur: 0.6, midi: 64, hand: 'R' },
      { t: 8.15, dur: 0.6, midi: 60, hand: 'R' },
      { t: 6.2, dur: 2.4, midi: 53, hand: 'L' },
    ],
  },
  pop_4chord: {
    label: 'Pop 4-Chord Piano (C → G → Am → F)',
    pattern: '1 - 3 - 5 - 3 · C → G → A → F',
    bpm: 96,
    key: 'C major',
    notes: [
      { t: 1.0, dur: 0.55, midi: 60, hand: 'R' },
      { t: 1.62, dur: 0.55, midi: 64, hand: 'R' },
      { t: 2.25, dur: 0.55, midi: 67, hand: 'R' },
      { t: 2.87, dur: 0.55, midi: 64, hand: 'R' },
      { t: 1.0, dur: 2.3, midi: 48, hand: 'L' },
      { t: 3.5, dur: 0.55, midi: 62, hand: 'R' },
      { t: 4.12, dur: 0.55, midi: 67, hand: 'R' },
      { t: 4.75, dur: 0.55, midi: 71, hand: 'R' },
      { t: 5.37, dur: 0.55, midi: 67, hand: 'R' },
      { t: 3.5, dur: 2.3, midi: 55, hand: 'L' },
      { t: 6.0, dur: 0.55, midi: 60, hand: 'R' },
      { t: 6.62, dur: 0.55, midi: 64, hand: 'R' },
      { t: 7.25, dur: 0.55, midi: 69, hand: 'R' },
      { t: 7.87, dur: 0.55, midi: 64, hand: 'R' },
      { t: 6.0, dur: 2.3, midi: 57, hand: 'L' },
    ],
  },
  salsa_montuno: {
    label: 'Salsa Montuno Groove (Am → F → Dm → E)',
    pattern: '1 - 3 - 5 - 3 · Montuno',
    bpm: 108,
    key: 'A minor',
    notes: [
      { t: 1.0, dur: 0.45, midi: 69, hand: 'R' },
      { t: 1.55, dur: 0.45, midi: 64, hand: 'R' },
      { t: 2.1, dur: 0.45, midi: 60, hand: 'R' },
      { t: 2.65, dur: 0.45, midi: 64, hand: 'R' },
      { t: 1.0, dur: 2.0, midi: 57, hand: 'L' },
      { t: 3.2, dur: 0.45, midi: 69, hand: 'R' },
      { t: 3.75, dur: 0.45, midi: 65, hand: 'R' },
      { t: 4.3, dur: 0.45, midi: 60, hand: 'R' },
      { t: 4.85, dur: 0.45, midi: 65, hand: 'R' },
      { t: 3.2, dur: 2.0, midi: 53, hand: 'L' },
    ],
  },
  custom: {
    label: 'Custom JSON Notes Array',
    pattern: '1 - 2 - 3 - 5',
    bpm: 96,
    key: 'C major',
    notes: [],
  },
};

const teacherUi = {
  subTab: 'browse', // 'browse' | 'host'
  search: '',
  langFilter: 'All',
  levelFilter: 'All',
  loading: false,
  loadedOnce: false,
  teachers: [],
  selectedTeacherHandle: '',
  selectedTeacherDetail: null,
  selectedLoading: false,
  // Host Studio form
  handle: '',
  studioName: '',
  headline: '',
  bio: '',
  languages: 'English, French',
  levels: 'Beginner, Intermediate',
  timezone: 'America/Toronto',
  rateText: '$40 / 45 min (Direct)',
  availabilityText: 'Weeknights & Saturdays',
  bookingUrl: '',
  tipUrl: '',
  tipHandle: '',
  tipQrData: '',
  hostBusy: false,
  hostStatus: '',
  // Add Hosted Lesson form
  lessonTitle: '',
  lessonSubtitle: '',
  lessonLevel: 'Beginner',
  lessonLanguage: 'English',
  lessonBpm: '92',
  lessonKey: 'A minor',
  lessonHandMode: 'both',
  lessonPattern: '3 - 2 - 3 - 1 · 5 - 4 - 5 - 3',
  lessonSongCode: '',
  lessonCatalogId: '',
  lessonPreset: 'cinema_4note',
  lessonCustomNotes: '',
  lessonBusy: false,
  lessonStatus: '',
};

export function renderTeacherAirbnbView(
  containerEl,
  {
    catalogSongs = [],
    onPlayTeacherLesson,
    onOpenDirectLinkModal,
    onToast,
  } = {}
) {
  if (!containerEl) return;

  const toast = (m) => onToast?.(m);
  const iosShell = isIosAppStoreBuild();
  const acctId = getOrCreateCreatorAccountId();

  const rerender = () =>
    renderTeacherAirbnbView(containerEl, {
      catalogSongs,
      onPlayTeacherLesson,
      onOpenDirectLinkModal,
      onToast,
    });

  async function refreshTeachers(silent = false) {
    if (teacherUi.loading) return;
    teacherUi.loading = true;
    if (!silent) rerender();
    try {
      const list = await listTeacherListings({
        lang: teacherUi.langFilter === 'All' ? '' : teacherUi.langFilter,
        level: teacherUi.levelFilter === 'All' ? '' : teacherUi.levelFilter,
        q: teacherUi.search.trim(),
        limit: 40,
      });
      teacherUi.teachers = Array.isArray(list) ? list : [];
      teacherUi.loadedOnce = true;
    } catch {
      teacherUi.loadedOnce = true;
    } finally {
      teacherUi.loading = false;
      rerender();
    }
  }

  async function inspectTeacher(handleOrId) {
    const clean = String(handleOrId || '').replace(/^@+/, '').trim();
    if (!clean) return;
    teacherUi.selectedTeacherHandle = clean;
    teacherUi.selectedLoading = true;
    rerender();
    try {
      const data = await getTeacherListing(clean);
      teacherUi.selectedTeacherDetail = data || null;
    } catch (err) {
      toast(err?.message || `Could not open @${clean}'s studio.`);
      teacherUi.selectedTeacherDetail = null;
    } finally {
      teacherUi.selectedLoading = false;
      rerender();
    }
  }

  if (!teacherUi.loadedOnce && !teacherUi.loading) {
    refreshTeachers(true);
  }

  const detailTeacher = teacherUi.selectedTeacherDetail?.teacher || null;
  const detailLessons = Array.isArray(teacherUi.selectedTeacherDetail?.lessons)
    ? teacherUi.selectedTeacherDetail.lessons
    : [];

  const renderBrowseTab = () => `
    <section class="creator-section" id="teacher-browse-section">
      <div class="teacher-filter-bar">
        <input type="text" id="teacher-search" class="creator-input" placeholder="Search studio name, genre, or teacher..." value="${esc(teacherUi.search)}" />
        <select id="teacher-lang-filter" class="creator-input">
          ${['All', 'English', 'French', 'Spanish', 'Mandarin', 'Japanese', 'Arabic'].map((l) => `
            <option value="${l}" ${teacherUi.langFilter === l ? 'selected' : ''}>🌐 ${l === 'All' ? 'All Languages' : l}</option>
          `).join('')}
        </select>
        <select id="teacher-level-filter" class="creator-input">
          ${['All', 'Beginner', 'Intermediate', 'Advanced'].map((lv) => `
            <option value="${lv}" ${teacherUi.levelFilter === lv ? 'selected' : ''}>🎹 ${lv === 'All' ? 'All Levels' : lv}</option>
          `).join('')}
        </select>
        <button class="btn-secondary btn-sm" id="btn-teacher-refresh">↻ Refresh</button>
      </div>

      ${teacherUi.loading ? `<p class="creator-sec-sub">Loading piano teacher studios...</p>` : ''}

      <div class="teacher-split">
        <div class="teacher-cards-col">
          ${teacherUi.teachers.length === 0 && !teacherUi.loading ? `
            <div class="community-empty">
              No teacher studios match right now — click <strong>🏠 Host Your Studio (Free)</strong> above to list your studio and host free interactive LUMI sample lessons!
            </div>
          ` : teacherUi.teachers.map((t) => {
            const langs = Array.isArray(t.languages) ? t.languages.join(', ') : '';
            const levels = Array.isArray(t.levels) ? t.levels.join(' · ') : '';
            const selected = teacherUi.selectedTeacherHandle.toLowerCase() === String(t.handle || '').toLowerCase();
            return `
              <div class="teacher-card ${selected ? 'selected' : ''}">
                <div class="teacher-card-head">
                  <div>
                    <h3>${esc(t.studioName || `@${t.handle}`)}</h3>
                    <div class="teacher-handle">@${esc(t.handle)} · ${esc(t.timezone || 'UTC')}</div>
                  </div>
                  <span class="teacher-rate-pill">${esc(t.rateText || 'Direct Booking')}</span>
                </div>
                ${t.headline ? `<p class="teacher-headline">${esc(t.headline)}</p>` : ''}
                <div class="teacher-meta-pills">
                  ${langs ? `<span class="feature-pill">🌐 ${esc(langs)}</span>` : ''}
                  ${levels ? `<span class="feature-pill">🎹 ${esc(levels)}</span>` : ''}
                  ${t.availabilityText ? `<span class="feature-pill">🕒 ${esc(t.availabilityText)}</span>` : ''}
                  <span class="feature-pill">🎓 ${Number(t.lessonCount || t.lessons?.length || 0)} Hosted Lesson(s)</span>
                </div>
                <div class="teacher-card-actions">
                  <button class="btn-gold btn-sm" data-view-teacher="${esc(t.handle)}">🎹 View Studio &amp; Try Lessons</button>
                  ${!iosShell && (t.bookingUrl || t.tipUrl || t.tipHandle || t.tipQrData) ? `
                    <button
                      class="btn-secondary btn-sm"
                      data-book-teacher-handle="${esc(t.handle)}"
                    >💝 Scan QR / Pay Directly (0% Cut)</button>
                  ` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="teacher-detail-col" id="teacher-studio-detail">
          ${teacherUi.selectedLoading ? `
            <div class="community-empty">Loading teacher studio &amp; interactive lessons...</div>
          ` : detailTeacher ? `
            <div class="teacher-detail-card">
              <div class="teacher-detail-head">
                <div>
                  <div class="modal-eyebrow">🏫 TEACHER STUDIO · ZERO-DOWNLOAD BROWSER TRIALS</div>
                  <h2>${esc(detailTeacher.studioName)} <small>@${esc(detailTeacher.handle)}</small></h2>
                  <p>${esc(detailTeacher.bio || detailTeacher.headline || 'Interactive LUMI piano coaching')}</p>
                </div>
                ${!iosShell && (detailTeacher.bookingUrl || detailTeacher.tipUrl || detailTeacher.tipHandle || detailTeacher.tipQrData) ? `
                  <button
                    class="btn-gold"
                    data-book-teacher-handle="${esc(detailTeacher.handle)}"
                  >💝 Scan QR / Pay Directly (0% Cut)</button>
                ` : ''}
              </div>

              <div class="teacher-lessons-wrap">
                <h3>🎓 Hosted Interactive Lessons (${detailLessons.length})</h3>
                ${detailLessons.length === 0 ? `
                  <p class="creator-sec-sub">This teacher hasn't added interactive sample lessons yet.</p>
                ` : detailLessons.map((les) => `
                  <div class="teacher-lesson-card">
                    <div class="tl-top">
                      <div>
                        <strong>${esc(les.title)}</strong>
                        ${les.subtitle ? `<div class="tl-sub">${esc(les.subtitle)}</div>` : ''}
                      </div>
                      <span class="code-chip">${esc(les.level)} · ${Math.round(les.bpm || 96)} BPM · ${esc(les.songKey || 'C major')}</span>
                    </div>
                    ${les.patternHint ? `
                      <div class="fabrice-pill">
                        <span class="fp-label">Teacher Pattern · Hand: ${esc(les.handMode || 'both')}</span>
                        <div class="fp-seq"><strong>${esc(les.patternHint)}</strong><span class="fp-mult">LIVE</span></div>
                      </div>
                    ` : ''}
                    <div class="tl-actions">
                      <button class="btn-primary btn-sm" data-try-teacher-lesson="${esc(les.lessonId)}">▶ Try Lesson Live (Zero Download)</button>
                      ${detailTeacher.ownerAccountId === acctId ? `
                        <button class="btn-ghost btn-sm" data-del-teacher-lesson="${esc(les.lessonId)}">✕ Remove</button>
                      ` : ''}
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : `
            <div class="community-empty">
              Select any piano teacher on the left to inspect their studio, try their interactive LUMI lessons right in your browser, and book 100% directly with 0% platform cut!
            </div>
          `}
        </div>
      </div>
    </section>
  `;

  const renderHostTab = () => `
    <div class="host-studio-grid">
      <section class="creator-section vault-banner-card" id="teacher-host-form-card">
        <div class="vault-card-banner" style="--banner-img: url('${esc(UI_ART.tipTicket)}')">
          <div class="vault-banner-overlay">
            <div>
              <div class="modal-eyebrow">🏠 AIRBNB-STYLE FREE STUDIO HOSTING · 0% PLATFORM CUT</div>
              <h2>Publish or Update Your Piano Teacher Studio</h2>
            </div>
          </div>
          <span class="direct-zero-badge">0% Cut · Keep 100% of Student Payments</span>
        </div>

        <div class="door-form">
          <div class="door-row-2">
            <div class="creator-field">
              <label for="t-handle">Teacher @Handle *</label>
              <input type="text" id="t-handle" class="creator-input" placeholder="e.g. claire_piano_mtl" value="${esc(teacherUi.handle)}" />
            </div>
            <div class="creator-field">
              <label for="t-studio-name">Studio Name *</label>
              <input type="text" id="t-studio-name" class="creator-input" placeholder="e.g. Claire's Jazz &amp; Pop Piano Loft" value="${esc(teacherUi.studioName)}" />
            </div>
          </div>

          <div class="creator-field">
            <label for="t-headline">Short Headline</label>
            <input type="text" id="t-headline" class="creator-input" placeholder="Play real pop chords &amp; anime hooks from lesson 1 on LUMI!" value="${esc(teacherUi.headline)}" />
          </div>

          <div class="creator-field">
            <label for="t-bio">Studio Bio &amp; Teaching Style</label>
            <textarea id="t-bio" class="creator-textarea" rows="2" placeholder="Tell students your teaching approach, genres, and what they will master...">${esc(teacherUi.bio)}</textarea>
          </div>

          <div class="door-row-2">
            <div class="creator-field">
              <label for="t-languages">Languages (comma-separated)</label>
              <input type="text" id="t-languages" class="creator-input" placeholder="English, French, Spanish" value="${esc(teacherUi.languages)}" />
            </div>
            <div class="creator-field">
              <label for="t-levels">Levels (comma-separated)</label>
              <input type="text" id="t-levels" class="creator-input" placeholder="Beginner, Intermediate, Advanced" value="${esc(teacherUi.levels)}" />
            </div>
          </div>

          <div class="door-row-2">
            <div class="creator-field">
              <label for="t-timezone">Timezone</label>
              <input type="text" id="t-timezone" class="creator-input" placeholder="America/Toronto" value="${esc(teacherUi.timezone)}" />
            </div>
            <div class="creator-field">
              <label for="t-rate">Direct Lesson Rate</label>
              <input type="text" id="t-rate" class="creator-input" placeholder="$40 / 45 min" value="${esc(teacherUi.rateText)}" />
            </div>
          </div>

          <div class="creator-field">
            <label for="t-availability">Availability</label>
            <input type="text" id="t-availability" class="creator-input" placeholder="Tue–Thu evenings &amp; Saturday mornings" value="${esc(teacherUi.availabilityText)}" />
          </div>

          ${!iosShell ? `
            <div class="door-row-2">
              <div class="creator-field">
                <label for="t-booking-url">Direct Booking / Payment Link (Calendly, Cal.com, Stripe, Ko-fi, PayPal, Zoom...)</label>
                <input type="url" id="t-booking-url" class="creator-input" placeholder="https://calendly.com/yourstudio" value="${esc(teacherUi.bookingUrl)}" />
              </div>
              <div class="creator-field">
                <label for="t-tip-url">Optional Direct PayPal / Ko-fi / Venmo Link</label>
                <input type="url" id="t-tip-url" class="creator-input" placeholder="https://paypal.me/yourstudio" value="${esc(teacherUi.tipUrl)}" />
              </div>
            </div>
            <div class="door-row-2">
              <div class="creator-field">
                <label for="t-tip-handle">Zelle / PayPal / Venmo Handle (auto-generates scannable QR)</label>
                <input type="text" id="t-tip-handle" class="creator-input" placeholder="Zelle: studio@myband.com or PayPal: @yourstudio" value="${esc(teacherUi.tipHandle)}" />
              </div>
              <div class="creator-field">
                <label for="t-tip-qr-file">Or Upload Your Own Zelle / Bank QR Screenshot (PNG/JPG/WebP)</label>
                <div class="qr-upload-row">
                  <input type="file" id="t-tip-qr-file" accept="image/png,image/jpeg,image/webp" />
                  ${teacherUi.tipQrData ? `<button class="btn-ghost btn-sm" id="btn-t-clear-qr" type="button">✕ Clear QR</button>` : ''}
                </div>
              </div>
            </div>
            ${(() => {
              const validCustom = teacherUi.tipQrData && sanitizeCustomQrDataUrl(teacherUi.tipQrData).ok;
              const qrTarget = teacherUi.bookingUrl.trim() || teacherUi.tipUrl.trim() || teacherUi.tipHandle.trim();
              const svg = !validCustom && qrTarget ? renderQrCodeSvg(qrTarget, { sizePx: 120, label: 'Teacher Payment QR Preview' }) : '';
              if (!validCustom && !svg) return '';
              return `
                <div class="qr-preview-box" id="t-qr-preview">
                  <div class="qr-preview-frame">
                    ${validCustom ? `<img class="tip-qr-img" src="${esc(teacherUi.tipQrData)}" alt="Teacher QR Preview" />` : svg}
                  </div>
                  <div class="qr-preview-meta">
                    <strong>📱 Live Scannable Student Payment QR</strong>
                    <span>${validCustom ? 'Using your uploaded Zelle / PayPal / Bank QR image.' : `Auto-encoded from: ${esc(qrTarget)}`}</span>
                  </div>
                </div>
              `;
            })()}
          ` : ''}

          <div class="zero-oversight-note">
            ⚖️ Technologies InstantHPI Inc. never holds, processes, takes a cut of, or oversees teacher bookings or student payments.
          </div>

          <button class="btn-gold btn-lg" id="btn-save-teacher-studio" ${teacherUi.hostBusy ? 'disabled' : ''}>
            ${teacherUi.hostBusy ? '⏳ Publishing Studio...' : '🏠 Save & Publish Teacher Studio (Free)'}
          </button>
          ${teacherUi.hostStatus ? `<div class="door-status">${esc(teacherUi.hostStatus)}</div>` : ''}
        </div>
      </section>

      <section class="creator-section" id="teacher-add-lesson-card">
        <div class="creator-sec-head">
          <div>
            <div class="modal-eyebrow">🎓 ZERO-DOWNLOAD INTERACTIVE TRIALS</div>
            <h2>Host a Song / Interactive Lesson on Your Studio</h2>
          </div>
        </div>

        <div class="door-form">
          <div class="door-row-2">
            <div class="creator-field">
              <label for="tl-title">Lesson Title *</label>
              <input type="text" id="tl-title" class="creator-input" placeholder="e.g. Left-Hand Cinema Bass Walk" value="${esc(teacherUi.lessonTitle)}" />
            </div>
            <div class="creator-field">
              <label for="tl-subtitle">Short Subtitle</label>
              <input type="text" id="tl-subtitle" class="creator-input" placeholder="Master 4-chord ballads in 5 minutes" value="${esc(teacherUi.lessonSubtitle)}" />
            </div>
          </div>

          <div class="door-row-2">
            <div class="creator-field">
              <label for="tl-level">Level</label>
              <select id="tl-level" class="creator-input">
                ${['Beginner', 'Intermediate', 'Advanced'].map((lv) => `<option value="${lv}" ${teacherUi.lessonLevel === lv ? 'selected' : ''}>${lv}</option>`).join('')}
              </select>
            </div>
            <div class="creator-field">
              <label for="tl-language">Language</label>
              <input type="text" id="tl-language" class="creator-input" value="${esc(teacherUi.lessonLanguage)}" />
            </div>
          </div>

          <div class="door-row-2">
            <div class="creator-field">
              <label for="tl-bpm">BPM</label>
              <input type="number" id="tl-bpm" class="creator-input" min="55" max="180" value="${esc(teacherUi.lessonBpm)}" />
            </div>
            <div class="creator-field">
              <label for="tl-key">Key</label>
              <input type="text" id="tl-key" class="creator-input" value="${esc(teacherUi.lessonKey)}" />
            </div>
          </div>

          <div class="door-row-2">
            <div class="creator-field">
              <label for="tl-hand-mode">Hand Focus</label>
              <select id="tl-hand-mode" class="creator-input">
                <option value="both" ${teacherUi.lessonHandMode === 'both' ? 'selected' : ''}>👐 Both Hands</option>
                <option value="R" ${teacherUi.lessonHandMode === 'R' ? 'selected' : ''}>👉 Right Hand Only</option>
                <option value="L" ${teacherUi.lessonHandMode === 'L' ? 'selected' : ''}>👈 Left Hand Only</option>
              </select>
            </div>
            <div class="creator-field">
              <label for="tl-pattern">Numbered Pattern Pill (e.g. 3 - 2 - 3 - 1)</label>
              <input type="text" id="tl-pattern" class="creator-input" value="${esc(teacherUi.lessonPattern)}" />
            </div>
          </div>

          <div class="door-row-2">
            <div class="creator-field">
              <label for="tl-song-code">Optional Share Code (DAWG-S-* / DAWG-P-*)</label>
              <input type="text" id="tl-song-code" class="creator-input" placeholder="DAWG-S-XXXX" value="${esc(teacherUi.lessonSongCode)}" />
            </div>
            <div class="creator-field">
              <label for="tl-catalog-id">Or Built-in Library Song</label>
              <select id="tl-catalog-id" class="creator-input">
                <option value="">(Use interactive starter notes below)</option>
                ${catalogSongs.slice(0, 35).map((s) => `<option value="${esc(s.id)}" ${teacherUi.lessonCatalogId === s.id ? 'selected' : ''}>${esc(s.title)}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="creator-field">
            <label for="tl-notes-preset">Interactive Notes Preset (Zero-Download Instant Browser Play)</label>
            <select id="tl-notes-preset" class="creator-input">
              ${Object.entries(LESSON_NOTE_PRESETS).map(([k, v]) => `
                <option value="${k}" ${teacherUi.lessonPreset === k ? 'selected' : ''}>${esc(v.label)}</option>
              `).join('')}
            </select>
          </div>

          ${teacherUi.lessonPreset === 'custom' ? `
            <textarea id="tl-custom-notes" class="creator-textarea" rows="3" placeholder='[{"t":1.0,"dur":0.5,"midi":60,"hand":"R"}, ...]'>${esc(teacherUi.lessonCustomNotes)}</textarea>
          ` : ''}

          <button class="btn-primary btn-lg" id="btn-add-teacher-lesson" ${teacherUi.lessonBusy ? 'disabled' : ''}>
            ${teacherUi.lessonBusy ? '⏳ Hosting Lesson...' : '✨ Add Interactive Lesson to My Studio'}
          </button>
          ${teacherUi.lessonStatus ? `<div class="door-status">${esc(teacherUi.lessonStatus)}</div>` : ''}
        </div>
      </section>
    </div>
  `;

  containerEl.innerHTML = `
    <div class="teacher-shell">
      <div class="creator-hero" style="--hero-art: url('${esc(UI_ART.bgListeningBar)}')">
        <div class="creator-hero-copy">
          <div class="hero-eyebrow">🏫 AIRBNB-STYLE PIANO TEACHER STUDIOS · 0% PLATFORM CUT</div>
          <h1>Host Lessons Free. Teach on LUMI. Keep 100%.</h1>
          <p>
            Host your songs &amp; interactive lessons free — students try your lesson right in the browser with
            <strong>zero downloads</strong>, then book &amp; pay you <strong>100% directly</strong> (0% platform cut, zero InstantHPI oversight).
          </p>
        </div>
        <div class="share-code-box">
          <div class="share-code-head">💎 WHY TEACHERS LOVE SHIOSAKI KEYS</div>
          <p>Free permanent MIT engine, instant LUMI/browser trial lessons, and direct Calendly / Cal.com / Stripe / PayPal links.</p>
        </div>
      </div>

      <div class="creator-subtabs" role="tablist">
        <button class="creator-subtab-btn ${teacherUi.subTab === 'browse' ? 'active' : ''}" data-teacher-tab="browse">
          🌍 Browse Piano Teachers (${teacherUi.teachers.length})
        </button>
        <button class="creator-subtab-btn ${teacherUi.subTab === 'host' ? 'active' : ''}" data-teacher-tab="host">
          🏠 Host Your Studio (Free)
        </button>
      </div>

      ${teacherUi.subTab === 'browse' ? renderBrowseTab() : renderHostTab()}
    </div>
  `;

  containerEl.querySelectorAll('[data-teacher-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      teacherUi.subTab = btn.dataset.teacherTab;
      rerender();
    });
  });

  // Wire Direct Booking / QR Payment External Confirmation Modal
  containerEl.querySelectorAll('[data-book-teacher-handle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const h = String(btn.dataset.bookTeacherHandle || '').toLowerCase();
      const t =
        (detailTeacher && String(detailTeacher.handle || '').toLowerCase() === h ? detailTeacher : null) ||
        teacherUi.teachers.find((x) => String(x.handle || '').toLowerCase() === h);
      if (!t) return;
      onOpenDirectLinkModal?.({
        artistName: t.studioName || `@${t.handle}`,
        artistHandle: t.handle || '',
        tipUrl: t.bookingUrl || t.tipUrl || '',
        tipHandle: t.tipHandle || '',
        tipQrData: t.tipQrData || '',
        tipLabel: 'Book / Pay Teacher Directly (0% Cut)',
        isTeacher: true,
        isTeacherBooking: true,
      });
    });
  });

  if (teacherUi.subTab === 'browse') {
    containerEl.querySelector('#teacher-search')?.addEventListener('input', (e) => { teacherUi.search = e.target.value; });
    containerEl.querySelector('#teacher-search')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') refreshTeachers(false);
    });
    containerEl.querySelector('#teacher-lang-filter')?.addEventListener('change', (e) => {
      teacherUi.langFilter = e.target.value;
      refreshTeachers(false);
    });
    containerEl.querySelector('#teacher-level-filter')?.addEventListener('change', (e) => {
      teacherUi.levelFilter = e.target.value;
      refreshTeachers(false);
    });
    containerEl.querySelector('#btn-teacher-refresh')?.addEventListener('click', () => refreshTeachers(false));
    containerEl.querySelectorAll('[data-view-teacher]').forEach((btn) => {
      btn.addEventListener('click', () => inspectTeacher(btn.dataset.viewTeacher));
    });
    containerEl.querySelectorAll('[data-try-teacher-lesson]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const les = detailLessons.find((x) => x.lessonId === btn.dataset.tryTeacherLesson);
        if (les) onPlayTeacherLesson?.(les, detailTeacher);
      });
    });
    containerEl.querySelectorAll('[data-del-teacher-lesson]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!detailTeacher) return;
        try {
          await deleteTeacherLesson(detailTeacher.handle, btn.dataset.delTeacherLesson, acctId);
          toast('Removed hosted lesson.');
          await inspectTeacher(detailTeacher.handle);
        } catch (err) {
          toast(err?.message || 'Could not remove lesson.');
        }
      });
    });
    return;
  }

  // Host Studio wiring
  containerEl.querySelector('#t-handle')?.addEventListener('input', (e) => { teacherUi.handle = e.target.value; });
  containerEl.querySelector('#t-studio-name')?.addEventListener('input', (e) => { teacherUi.studioName = e.target.value; });
  containerEl.querySelector('#t-headline')?.addEventListener('input', (e) => { teacherUi.headline = e.target.value; });
  containerEl.querySelector('#t-bio')?.addEventListener('input', (e) => { teacherUi.bio = e.target.value; });
  containerEl.querySelector('#t-languages')?.addEventListener('input', (e) => { teacherUi.languages = e.target.value; });
  containerEl.querySelector('#t-levels')?.addEventListener('input', (e) => { teacherUi.levels = e.target.value; });
  containerEl.querySelector('#t-timezone')?.addEventListener('input', (e) => { teacherUi.timezone = e.target.value; });
  containerEl.querySelector('#t-rate')?.addEventListener('input', (e) => { teacherUi.rateText = e.target.value; });
  containerEl.querySelector('#t-availability')?.addEventListener('input', (e) => { teacherUi.availabilityText = e.target.value; });
  containerEl.querySelector('#t-booking-url')?.addEventListener('input', (e) => { teacherUi.bookingUrl = e.target.value; });
  containerEl.querySelector('#t-tip-url')?.addEventListener('input', (e) => { teacherUi.tipUrl = e.target.value; });
  containerEl.querySelector('#t-tip-handle')?.addEventListener('input', (e) => { teacherUi.tipHandle = e.target.value; });
  containerEl.querySelector('#t-tip-qr-file')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      teacherUi.tipQrData = await compressQrImageFile(file);
      toast('✓ Uploaded custom payment QR code!');
      rerender();
    } catch (err) {
      toast(err?.message || 'Please upload a PNG, JPEG, or WebP QR code image.');
    }
  });
  containerEl.querySelector('#btn-t-clear-qr')?.addEventListener('click', () => {
    teacherUi.tipQrData = '';
    rerender();
  });

  containerEl.querySelector('#btn-save-teacher-studio')?.addEventListener('click', async () => {
    const handle = teacherUi.handle.trim().replace(/^@+/, '');
    const studioName = teacherUi.studioName.trim();
    if (handle.length < 2 || studioName.length < 2) {
      toast('Enter both a Teacher @Handle and Studio Name.');
      return;
    }
    const bookCheck = sanitizeTeacherBookingUrl(iosShell ? '' : teacherUi.bookingUrl);
    if (!bookCheck.ok) {
      teacherUi.hostStatus = 'Booking URL must be HTTPS on Calendly, Cal.com, TidyCal, Stripe, Ko-fi, PayPal, Zoom, Superprof, Preply, italki, etc.';
      toast(teacherUi.hostStatus);
      rerender();
      return;
    }
    const tipCheck = sanitizeDirectTipUrl(iosShell ? '' : teacherUi.tipUrl);
    if (!tipCheck.ok) {
      teacherUi.hostStatus = 'Tip URL must be HTTPS on an allowlisted direct payment domain.';
      toast(teacherUi.hostStatus);
      rerender();
      return;
    }
    teacherUi.hostBusy = true;
    teacherUi.hostStatus = '';
    rerender();
    try {
      const langs = teacherUi.languages.split(',').map((s) => s.trim()).filter(Boolean);
      const levels = teacherUi.levels.split(',').map((s) => s.trim()).filter(Boolean);
      await upsertTeacherListing({
        accountId: acctId,
        handle,
        studioName,
        headline: teacherUi.headline.trim(),
        bio: teacherUi.bio.trim(),
        languages: langs.length ? langs : ['English'],
        levels: levels.length ? levels : ['Beginner'],
        timezone: teacherUi.timezone.trim() || 'UTC',
        rateText: teacherUi.rateText.trim(),
        availabilityText: teacherUi.availabilityText.trim(),
        bookingUrl: bookCheck.bookingUrl,
        tipUrl: tipCheck.tipUrl,
        tipHandle: iosShell ? '' : teacherUi.tipHandle.trim().slice(0, 100),
        tipQrData: iosShell ? '' : teacherUi.tipQrData,
      });
      teacherUi.hostStatus = `✓ Teacher Studio "${studioName}" (@${handle}) is LIVE! Add interactive sample lessons on the right.`;
      toast(teacherUi.hostStatus);
      await refreshTeachers(true);
    } catch (err) {
      teacherUi.hostStatus = err?.message || 'Could not save teacher studio.';
      toast(teacherUi.hostStatus);
    } finally {
      teacherUi.hostBusy = false;
      rerender();
    }
  });

  // Add Hosted Lesson wiring
  containerEl.querySelector('#tl-title')?.addEventListener('input', (e) => { teacherUi.lessonTitle = e.target.value; });
  containerEl.querySelector('#tl-subtitle')?.addEventListener('input', (e) => { teacherUi.lessonSubtitle = e.target.value; });
  containerEl.querySelector('#tl-level')?.addEventListener('change', (e) => { teacherUi.lessonLevel = e.target.value; });
  containerEl.querySelector('#tl-language')?.addEventListener('input', (e) => { teacherUi.lessonLanguage = e.target.value; });
  containerEl.querySelector('#tl-bpm')?.addEventListener('input', (e) => { teacherUi.lessonBpm = e.target.value; });
  containerEl.querySelector('#tl-key')?.addEventListener('input', (e) => { teacherUi.lessonKey = e.target.value; });
  containerEl.querySelector('#tl-hand-mode')?.addEventListener('change', (e) => { teacherUi.lessonHandMode = e.target.value; });
  containerEl.querySelector('#tl-pattern')?.addEventListener('input', (e) => { teacherUi.lessonPattern = e.target.value; });
  containerEl.querySelector('#tl-song-code')?.addEventListener('input', (e) => { teacherUi.lessonSongCode = e.target.value; });
  containerEl.querySelector('#tl-catalog-id')?.addEventListener('change', (e) => { teacherUi.lessonCatalogId = e.target.value; });
  containerEl.querySelector('#tl-notes-preset')?.addEventListener('change', (e) => {
    teacherUi.lessonPreset = e.target.value;
    const p = LESSON_NOTE_PRESETS[e.target.value];
    if (p && e.target.value !== 'custom') {
      teacherUi.lessonPattern = p.pattern;
      teacherUi.lessonBpm = String(p.bpm);
      teacherUi.lessonKey = p.key;
    }
    rerender();
  });
  containerEl.querySelector('#tl-custom-notes')?.addEventListener('input', (e) => { teacherUi.lessonCustomNotes = e.target.value; });

  containerEl.querySelector('#btn-add-teacher-lesson')?.addEventListener('click', async () => {
    const handle = teacherUi.handle.trim().replace(/^@+/, '');
    if (!handle) {
      toast('Save your Teacher Studio @Handle on the left first!');
      return;
    }
    const title = teacherUi.lessonTitle.trim();
    if (title.length < 2) {
      toast('Enter a Lesson Title (at least 2 characters).');
      return;
    }
    let notes = [];
    if (teacherUi.lessonPreset === 'custom') {
      try {
        notes = JSON.parse(teacherUi.lessonCustomNotes || '[]');
      } catch {
        toast('Custom notes must be valid JSON array.');
        return;
      }
    } else if (!teacherUi.lessonSongCode.trim() && !teacherUi.lessonCatalogId) {
      notes = LESSON_NOTE_PRESETS[teacherUi.lessonPreset]?.notes || [];
    }
    teacherUi.lessonBusy = true;
    teacherUi.lessonStatus = '';
    rerender();
    try {
      await addTeacherLesson(handle, {
        accountId: acctId,
        title,
        subtitle: teacherUi.lessonSubtitle.trim(),
        level: teacherUi.lessonLevel,
        language: teacherUi.lessonLanguage.trim() || 'English',
        bpm: Number(teacherUi.lessonBpm) || 96,
        songKey: teacherUi.lessonKey.trim() || 'C major',
        handMode: teacherUi.lessonHandMode,
        patternHint: teacherUi.lessonPattern.trim(),
        songRefCode: teacherUi.lessonSongCode.trim(),
        catalogId: teacherUi.lessonCatalogId,
        notes,
      });
      teacherUi.lessonTitle = '';
      teacherUi.lessonSubtitle = '';
      teacherUi.lessonStatus = `✓ Hosted lesson "${title}" on @${handle}! Students can try it live with zero downloads.`;
      toast(teacherUi.lessonStatus);
      await refreshTeachers(true);
    } catch (err) {
      teacherUi.lessonStatus = err?.message || 'Could not add lesson.';
      toast(teacherUi.lessonStatus);
    } finally {
      teacherUi.lessonBusy = false;
      rerender();
    }
  });
}

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
