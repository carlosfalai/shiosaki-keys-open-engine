import { BELIEVE_LESSONS } from '../game/believeLessons.js';
import { UI_ART } from './artManifest.js';

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderBelieveAcademyView(containerEl, {
  diagnosis,
  infiniteRepeat = true,
  playlistLoop = false,
  onToggleInfiniteRepeat,
  onStartPlaylistLoop,
  onStartLesson,
  onRunPrescription,
  onResetStudy,
}) {
  const d = diagnosis;
  const issue = d.primaryIssue;

  containerEl.innerHTML = `
    <div class="believe-shell">
      <div class="believe-hero" style="--hero-art: url('${esc(UI_ART.heroPianoTide)}')">
        <div class="believe-hero-left">
          <div class="hero-eyebrow">🎓 BELIEVE PIANO ACADEMY · LIVE PRESS STUDY &amp; DIAGNOSTIC COACH</div>
          <h1>Play Easy Wins That Make You Feel Like a Real Pianist</h1>
          <p>
            Start with one hand, learn a famous 4-note pattern in 60 seconds, then bridge straight into two hands.
            Our coach studies every key you press and builds a targeted drill for your exact weakness.
          </p>
          <div class="believe-repeat-bar">
            <button class="pill-btn${infiniteRepeat ? ' active' : ''}" id="btn-believe-repeat-toggle">
              ${infiniteRepeat ? '🔁 Infinite Repeat: ON (Loops Back-to-Back)' : '🔁 Infinite Repeat: OFF'}
            </button>
            <button class="btn-secondary btn-sm${playlistLoop ? ' active' : ''}" id="btn-believe-endless-all">
              ♾️ Loop All 5 Lessons Back-to-Back
            </button>
          </div>
        </div>

        <div class="diag-card">
          <div class="diag-head">
            <span class="diag-badge">${issue.icon} LIVE PRESS DIAGNOSIS</span>
            <button class="btn-ghost btn-sm" id="btn-reset-study" title="Reset press study stats">↻ Reset</button>
          </div>
          <h3>${esc(issue.title)}</h3>
          <p>${esc(issue.explanation)}</p>

          <div class="diag-stats-row">
            <div class="diag-stat"><small>TIMING</small><strong>${esc(d.timingLabel)}</strong></div>
            <div class="diag-stat"><small>LEFT HAND</small><strong>${d.leftAcc}%</strong></div>
            <div class="diag-stat"><small>RIGHT HAND</small><strong>${d.rightAcc}%</strong></div>
            <div class="diag-stat"><small>PRESSES STUDIED</small><strong>${d.totalPresses}</strong></div>
          </div>

          <button class="btn-primary btn-lg" id="btn-run-prescription">${esc(issue.ctaLabel)}</button>
        </div>
      </div>

      <div class="believe-grid">
        ${BELIEVE_LESSONS.map((lesson) => `
          <div class="believe-card">
            <div class="believe-card-top">
              <img src="${esc(lesson.coverUrl)}" alt="${esc(lesson.title)}" />
              <span class="believe-card-badge">${esc(lesson.badge)}</span>
            </div>
            <div class="believe-card-body">
              <h3>${esc(lesson.title)}</h3>
              <div class="believe-sub">${esc(lesson.subtitle)}</div>
              <p class="believe-why">${esc(lesson.whyBelieve)}</p>

              <div class="pattern-pills-wrap">
                ${lesson.patternCards.map((pc) => `
                  <div class="fabrice-pill">
                    <span class="fp-label">${esc(pc.label)}</span>
                    <div class="fp-seq">
                      <strong>${esc(pc.pattern)}</strong>
                      <span class="fp-mult">${esc(pc.mult)}</span>
                    </div>
                  </div>
                `).join('')}
              </div>

              <div class="believe-stage-btns">
                <button class="btn-secondary btn-sm" data-lesson="${esc(lesson.id)}" data-hand="R">👉 1. Right Hand</button>
                <button class="btn-secondary btn-sm" data-lesson="${esc(lesson.id)}" data-hand="L">👈 2. Left Hand</button>
                <button class="btn-primary btn-sm" data-lesson="${esc(lesson.id)}" data-hand="both">👐 3. Bridge 2 Hands</button>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  containerEl.querySelector('#btn-believe-repeat-toggle')?.addEventListener('click', () => {
    onToggleInfiniteRepeat?.();
  });
  containerEl.querySelector('#btn-believe-endless-all')?.addEventListener('click', () => {
    onStartPlaylistLoop?.();
  });
  containerEl.querySelector('#btn-run-prescription')?.addEventListener('click', () => {
    onRunPrescription?.(issue.prescription);
  });
  containerEl.querySelector('#btn-reset-study')?.addEventListener('click', () => {
    onResetStudy?.();
  });
  containerEl.querySelectorAll('[data-lesson]').forEach((btn) => {
    btn.addEventListener('click', () => {
      onStartLesson?.(btn.dataset.lesson, btn.dataset.hand);
    });
  });
}
