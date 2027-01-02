import { UI_ART } from './artManifest.js';
import { COMMUNITY_API_BASE } from '../creator/communityApi.js';
import {
  DOCS_URLS,
  ONE_LINE_AI_DISPATCH_PROMPT,
  FULL_AI_SYSTEM_PROMPT,
  DOCS_SECTIONS,
} from '../docs/shiosakiDocsContent.js';

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const docsUiState = {
  activeSectionId: DOCS_SECTIONS[0]?.id || 'quickstart',
  healthStatus: '',
  healthBusy: false,
  healthOk: null,
};

async function copyText(text, onToast, successMsg) {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(String(text || ''));
    }
    onToast?.(successMsg);
  } catch {
    onToast?.(successMsg);
  }
}

export function renderDocsView(
  containerEl,
  {
    onOpenUpload,
    onOpenGithub,
    onOpenBoards,
    onOpenTeachers,
    onOpenJam,
    onToast,
  } = {}
) {
  if (!containerEl) return;

  const rerender = () =>
    renderDocsView(containerEl, {
      onOpenUpload,
      onOpenGithub,
      onOpenBoards,
      onOpenTeachers,
      onOpenJam,
      onToast,
    });

  const codeLookup = new Map();

  const sectionsHtml = DOCS_SECTIONS.map((sec) => {
    const bulletsHtml = sec.bullets?.length
      ? `<ul class="docs-bullets">${sec.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`
      : '';

    const tableHtml = sec.table
      ? `
        <div class="docs-table-wrap">
          <div class="docs-table-cap">${esc(sec.table.caption)}</div>
          <table class="docs-table">
            <thead>
              <tr>${sec.table.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>
            </thead>
            <tbody>
              ${sec.table.rows
                .map(
                  (row) => `
                  <tr>
                    <td><code>${esc(row[0])}</code></td>
                    <td><strong>${esc(row[1])}</strong></td>
                    <td>${esc(row[2])}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>`
      : '';

    const blocksHtml = (sec.codeBlocks || [])
      .map((cb, idx) => {
        const key = `${sec.id}:${idx}`;
        codeLookup.set(key, cb.code);
        return `
          <div class="docs-code-block">
            <div class="docs-code-head">
              <span>${esc(cb.title)}</span>
              <button class="btn-secondary btn-sm" data-docs-copy="${esc(key)}">📋 Copy</button>
            </div>
            <pre><code class="lang-${esc(cb.lang)}">${esc(cb.code)}</code></pre>
          </div>`;
      })
      .join('');

    return `
      <article class="docs-section-card" id="doc-sec-${esc(sec.id)}">
        <div class="modal-eyebrow">${esc(sec.eyebrow)}</div>
        <h2>${sec.step}. ${esc(sec.title)}</h2>
        <p class="docs-intro">${esc(sec.intro)}</p>
        ${bulletsHtml}
        ${tableHtml}
        ${blocksHtml}
      </article>`;
  }).join('');

  containerEl.innerHTML = `
    <div class="docs-shell">
      <section class="docs-hero-banner" style="--hero-art: url('${esc(UI_ART.foundersCrest)}')">
        <div class="docs-hero-content">
          <div class="hero-eyebrow">📖 SHIOSAKI KEYS DOCUMENTATION · HUMAN + AI AGENT EXECUTABLE SPEC ($0)</div>
          <h1>Engineer Songs With AI, Publish Free, and Launch Playable Games.</h1>
          <p class="docs-hero-lead">
            Hand one link or prompt below to <strong>ChatGPT, Claude, Gemini, Cursor, Codex, or any local AI</strong>.
            It contains every schema, MIDI 48..95 chart rule, synced lyrics format, REST endpoint, GitHub album manifest,
            and playable deep link needed to publish and play inside Shiosaki Keys at <strong>$0 cost and 0% cut</strong>.
          </p>

          <div class="docs-dispatch-console">
            <div class="docs-dispatch-head">
              <span>🤖 HAND THIS ONE-LINE PROMPT TO ANY AI AGENT</span>
              <span class="docs-dispatch-badge">Zero-JS Static Spec Ready</span>
            </div>
            <pre class="docs-dispatch-pre">${esc(ONE_LINE_AI_DISPATCH_PROMPT)}</pre>
            <div class="docs-action-row">
              <button class="btn-gold" id="btn-docs-copy-full">📋 Copy Full AI Instructions</button>
              <button class="btn-secondary" id="btn-docs-copy-short">📋 Copy 1-Line AI Prompt</button>
              <button class="btn-secondary" id="btn-docs-open-upload">✨ Open 1-Click Song Uploader</button>
              <button class="btn-secondary" id="btn-docs-open-github">🐙 Connect GitHub Album</button>
            </div>
          </div>

          <div class="docs-spec-bar">
            <a class="docs-spec-link" href="/llms-full.txt" target="_blank" rel="noopener noreferrer">📄 /llms-full.txt (Full AI Spec) ↗</a>
            <a class="docs-spec-link" href="/SKILL.md" target="_blank" rel="noopener noreferrer">🧠 /SKILL.md (Agent Skill) ↗</a>
            <a class="docs-spec-link" href="/openapi.json" target="_blank" rel="noopener noreferrer">🔌 /openapi.json (OpenAPI 3.1) ↗</a>
            <a class="docs-spec-link" href="/docs/" target="_blank" rel="noopener noreferrer">🌐 /docs/ (Zero-JS HTML Page) ↗</a>
            <a class="docs-spec-link" href="${esc(DOCS_URLS.engineRepo)}" target="_blank" rel="noopener noreferrer">⚙️ MIT Engine Repo ↗</a>
            <button class="btn-secondary btn-sm" id="btn-docs-test-api" ${docsUiState.healthBusy ? 'disabled' : ''}>
              ${docsUiState.healthBusy ? '⏳ Checking API...' : '⚡ Test Live API (/health)'}
            </button>
          </div>
          ${docsUiState.healthStatus ? `
            <div class="docs-health-pill ${docsUiState.healthOk ? 'is-ok' : 'is-err'}">${esc(docsUiState.healthStatus)}</div>
          ` : ''}
        </div>
      </section>

      <section class="docs-video-banner" aria-label="How Shiosaki Keys Works Walkthrough Video">
        <div class="docs-video-media">
          <video
            controls
            playsinline
            preload="metadata"
            poster="/video/how-it-works-poster.jpg?v=2"
            src="/video/how-it-works.mp4?v=2"
          ></video>
        </div>
        <div class="docs-video-meta">
          <div class="modal-eyebrow">🎬 WATCH HOW IT WORKS (60 SECONDS)</div>
          <h2>From Audio &amp; AI Prompt to Glowing Keys in One Minute</h2>
          <p>Watch the full walkthrough: playing 172 free songs on LUMI or laptop keys, auto-wiring your own song and lyrics for $0, handing <code>/llms-full.txt</code> to any AI agent, linking GitHub albums, and jamming live with friends.</p>
        </div>
      </section>

      <div class="docs-layout">
        <aside class="docs-sidebar" aria-label="Documentation Sections">
          <div class="docs-toc-card">
            <h3>Execution Pipeline</h3>
            <ol class="docs-toc-list">
              ${DOCS_SECTIONS.map(
                (sec) => `
                  <li>
                    <button
                      type="button"
                      class="docs-toc-btn ${docsUiState.activeSectionId === sec.id ? 'active' : ''}"
                      data-doc-jump="${esc(sec.id)}"
                    >
                      <span class="docs-toc-step">${sec.step}</span>
                      <span>${esc(sec.navTitle)}</span>
                    </button>
                  </li>`
              ).join('')}
            </ol>
          </div>

          <div class="docs-quick-jump-card">
            <h3>Jump Straight Into App</h3>
            <div class="docs-jump-stack">
              <button type="button" class="btn-gold btn-sm" id="docs-side-upload">✨ Upload Song &amp; Lyrics Free</button>
              <button type="button" class="btn-secondary btn-sm" id="docs-side-github">🐙 Connect GitHub Repo</button>
              <button type="button" class="btn-secondary btn-sm" id="docs-side-boards">🔥 Autopilot Music Boards</button>
              <button type="button" class="btn-secondary btn-sm" id="docs-side-teachers">🏫 Teacher Studios (0% Cut)</button>
              <button type="button" class="btn-secondary btn-sm" id="docs-side-jam">🎹 Live Multiplayer Jam</button>
            </div>
          </div>
        </aside>

        <div class="docs-content-col">
          ${sectionsHtml}
        </div>
      </div>
    </div>
  `;

  containerEl.querySelector('#btn-docs-copy-full')?.addEventListener('click', () => {
    copyText(FULL_AI_SYSTEM_PROMPT, onToast, 'Copied complete AI Operator Instructions to clipboard!');
  });
  containerEl.querySelector('#btn-docs-copy-short')?.addEventListener('click', () => {
    copyText(ONE_LINE_AI_DISPATCH_PROMPT, onToast, 'Copied 1-line AI dispatch prompt to clipboard!');
  });
  containerEl.querySelector('#btn-docs-open-upload')?.addEventListener('click', () => onOpenUpload?.());
  containerEl.querySelector('#btn-docs-open-github')?.addEventListener('click', () => onOpenGithub?.());
  containerEl.querySelector('#docs-side-upload')?.addEventListener('click', () => onOpenUpload?.());
  containerEl.querySelector('#docs-side-github')?.addEventListener('click', () => onOpenGithub?.());
  containerEl.querySelector('#docs-side-boards')?.addEventListener('click', () => onOpenBoards?.());
  containerEl.querySelector('#docs-side-teachers')?.addEventListener('click', () => onOpenTeachers?.());
  containerEl.querySelector('#docs-side-jam')?.addEventListener('click', () => onOpenJam?.());

  containerEl.querySelectorAll('[data-doc-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.docJump;
      docsUiState.activeSectionId = id;
      containerEl.querySelectorAll('[data-doc-jump]').forEach((b) => {
        b.classList.toggle('active', b.dataset.docJump === id);
      });
      containerEl.querySelector(`#doc-sec-${id}`)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    });
  });

  containerEl.querySelectorAll('[data-docs-copy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const code = codeLookup.get(btn.dataset.docsCopy);
      if (code) copyText(code, onToast, 'Copied snippet to clipboard!');
    });
  });

  containerEl.querySelector('#btn-docs-test-api')?.addEventListener('click', async () => {
    docsUiState.healthBusy = true;
    docsUiState.healthStatus = `Testing ${COMMUNITY_API_BASE}/health...`;
    docsUiState.healthOk = null;
    rerender();
    const t0 = Date.now();
    try {
      const resp = await fetch(`${COMMUNITY_API_BASE}/health`);
      const data = await resp.json().catch(() => ({}));
      const ms = Date.now() - t0;
      if (resp.ok && data?.ok) {
        docsUiState.healthOk = true;
        docsUiState.healthStatus = `API LIVE (HTTP ${resp.status} in ${ms}ms) · Service: ${data.service || 'dawg-board-api'} · Live rooms: ${Number(data.rooms || 0)} · Community songs: ${Number(data.liveCommunitySongs || 0)}`;
        onToast?.('Live Shiosaki Keys API responded 200 OK!');
      } else {
        docsUiState.healthOk = false;
        docsUiState.healthStatus = `API returned HTTP ${resp.status} (${ms}ms)`;
      }
    } catch (err) {
      docsUiState.healthOk = false;
      docsUiState.healthStatus = `Could not reach ${COMMUNITY_API_BASE}/health (${err?.message || 'network error'})`;
    } finally {
      docsUiState.healthBusy = false;
      rerender();
    }
  });
}
