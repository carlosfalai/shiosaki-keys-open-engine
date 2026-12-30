import { ORBITAL_PIANO_16_FAULTS } from '../coach/handMetrics.js';
import { PIANIST_RANKS } from '../game/constants.js';

export function renderResultsCoachView(containerEl, {
  song,
  runResult,
  progressionOutcome,
  saveState,
  pressDiagnosis,
  onRunPrescription,
  onRetry,
  onPracticeHardest8Bars,
  onNextSong,
  onBackToWheel,
}) {
  const rank = PIANIST_RANKS[saveState.rankIndex] || PIANIST_RANKS[0];
  const meters = runResult.coachMeters || { timingSync: 80, chordAccuracy: 80, velocityEvenness: 80, handForm: 85 };

  const faultCards = (runResult.activeFaults || []).slice(0, 3).map((fid) => {
    const info = ORBITAL_PIANO_16_FAULTS.find((f) => f.id === fid) || { label: fid, cue: 'Keep hands relaxed and steady.' };
    const habit = saveState.habits?.[fid];
    return `
      <div class="coach-tip">
        <div class="coach-tip-head">
          <strong>${esc(info.label)}</strong>
          <span class="habit-pill">${esc(habit?.status || 'Working on it')}</span>
        </div>
        <div>${esc(info.cue)}</div>
      </div>
    `;
  }).join('');

  const strengths = Object.entries(saveState.habits || {})
    .filter(([, h]) => h.status === 'Now a Strength')
    .slice(0, 4)
    .map(([fid]) => {
      const info = ORBITAL_PIANO_16_FAULTS.find((f) => f.id === fid);
      return `<span class="strength-pill">★ ${esc(info?.label || fid)}</span>`;
    }).join('');

  containerEl.innerHTML = `
    <div class="results-shell">
      <div class="results-hero">
        <div class="grade-burst grade-${esc(runResult.grade.replace('+', 'plus'))}">${esc(runResult.grade)}</div>
        <div class="results-headline">
          <div class="results-eyebrow">${song.isOperaBoss ? '🎭 OPERA RECITAL RESULT' : 'PERFORMANCE COMPLETE'}</div>
          <h2>${esc(song.title)}</h2>
          <div class="results-rewards">
            <span class="reward-chip gold">+${progressionOutcome.starsEarned} ★ Stars</span>
            <span class="reward-chip cyan">+${progressionOutcome.xpEarned} XP · ${esc(rank.name)}</span>
            <span class="reward-chip">Accuracy ${runResult.accuracyPct}% · Best Streak ${runResult.maxStreak}</span>
            ${progressionOutcome.operaClearedNow ? '<span class="reward-chip opera">👑 OPERA BOSS SEAL EARNED!</span>' : ''}
          </div>
        </div>
      </div>

      <div class="coach-panel">
        <h3>Orbital Frames Piano Coach Breakdown</h3>
        <div class="meter-grid">
          ${meterRow('Timing Sync', meters.timingSync)}
          ${meterRow('Chord Accuracy', meters.chordAccuracy)}
          ${meterRow('Touch Evenness', meters.velocityEvenness)}
          ${meterRow('Hand & Wrist Form', meters.handForm)}
        </div>

        <div class="coach-tips-list">
          ${faultCards || '<div class="coach-tip positive"><strong>Clean Performance!</strong> Great hand arch, level wrists, and locked-in pulse. Ready to step up a tier!</div>'}
        </div>

        ${pressDiagnosis?.primaryIssue ? `
          <div class="results-diag-banner">
            <div>
              <h4>${esc(pressDiagnosis.primaryIssue.icon)} Live Press Study: ${esc(pressDiagnosis.primaryIssue.title)}</h4>
              <p>${esc(pressDiagnosis.primaryIssue.explanation)} · Timing: <strong>${esc(pressDiagnosis.timingLabel)}</strong> · Left ${pressDiagnosis.leftAcc}% / Right ${pressDiagnosis.rightAcc}%</p>
            </div>
            <button class="btn-primary btn-sm" id="res-run-rx">${esc(pressDiagnosis.primaryIssue.ctaLabel)}</button>
          </div>
        ` : ''}

        ${strengths ? `<div class="strengths-row"><span>Now a Strength:</span> ${strengths}</div>` : ''}
      </div>

      <div class="results-actions">
        <button class="btn-gold btn-lg" id="res-retry">↻ Play Again</button>
        <button class="btn-secondary btn-lg" id="res-hard8">🎯 Practice Hardest 8 Bars (Wait Mode)</button>
        ${onNextSong ? '<button class="btn-secondary btn-lg" id="res-next">⏭ Next Song</button>' : ''}
        <button class="btn-ghost btn-lg" id="res-wheel">🎡 Back to Song Wheel</button>
      </div>
    </div>
  `;

  containerEl.querySelector('#res-retry')?.addEventListener('click', onRetry);
  containerEl.querySelector('#res-hard8')?.addEventListener('click', onPracticeHardest8Bars);
  containerEl.querySelector('#res-run-rx')?.addEventListener('click', () => onRunPrescription?.(pressDiagnosis?.primaryIssue?.prescription));
  containerEl.querySelector('#res-next')?.addEventListener('click', () => onNextSong?.());
  containerEl.querySelector('#res-wheel')?.addEventListener('click', onBackToWheel);
}

function meterRow(label, value) {
  const v = Math.max(0, Math.min(100, Math.round(value || 0)));
  return `
    <div class="meter-card">
      <div class="meter-head"><span>${esc(label)}</span><strong>${v}%</strong></div>
      <div class="meter-track"><div class="meter-fill" style="width:${v}%"></div></div>
    </div>
  `;
}

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
