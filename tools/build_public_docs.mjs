#!/usr/bin/env node
/**
 * Generates static, zero-JS human + AI-executable documentation artifacts into `public/`:
 *   - public/llms.txt
 *   - public/llms-full.txt
 *   - public/SKILL.md
 *   - public/openapi.json (synced from docs/openapi.json)
 *   - public/docs/AI_OPERATOR_MANUAL.md (synced from docs/AI_OPERATOR_MANUAL.md)
 *   - public/docs/API_REFERENCE.md (synced from docs/API_REFERENCE.md)
 *   - public/docs/index.html (full pre-rendered semantic HTML5 docs page, 100% readable without JS)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DOCS_URLS,
  ONE_LINE_AI_DISPATCH_PROMPT,
  FULL_AI_SYSTEM_PROMPT,
  DOCS_SECTIONS,
  buildLlmsTxt,
  buildLlmsFullTxt,
  buildAgentSkillMd,
} from '../src/docs/shiosakiDocsContent.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const PUBLIC_DOCS_DIR = path.join(PUBLIC_DIR, 'docs');
const REPO_DOCS_DIR = path.join(ROOT, 'docs');

function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildStaticDocsHtml() {
  const tocLinks = DOCS_SECTIONS.map(
    (s) => `<li><a href="#${escHtml(s.id)}"><span class="toc-step">${s.step}</span><span>${escHtml(s.navTitle)}</span></a></li>`
  ).join('\n            ');

  const sectionHtml = DOCS_SECTIONS.map((sec) => {
    const bulletsHtml = sec.bullets?.length
      ? `<ul class="doc-bullets">${sec.bullets.map((b) => `<li>${escHtml(b)}</li>`).join('')}</ul>`
      : '';

    const tableHtml = sec.table
      ? `
        <div class="doc-table-wrap">
          <div class="doc-table-cap">${escHtml(sec.table.caption)}</div>
          <table class="doc-table">
            <thead>
              <tr>${sec.table.columns.map((c) => `<th>${escHtml(c)}</th>`).join('')}</tr>
            </thead>
            <tbody>
              ${sec.table.rows
                .map(
                  (row) =>
                    `<tr><td><code>${escHtml(row[0])}</code></td><td><strong>${escHtml(row[1])}</strong></td><td>${escHtml(row[2])}</td></tr>`
                )
                .join('\n              ')}
            </tbody>
          </table>
        </div>`
      : '';

    const blocksHtml = (sec.codeBlocks || [])
      .map(
        (cb, idx) => `
        <div class="doc-code-block">
          <div class="doc-code-head">
            <span>${escHtml(cb.title)}</span>
            <button type="button" class="btn-secondary btn-sm copy-btn" data-copy-target="code-${escHtml(sec.id)}-${idx}">Copy</button>
          </div>
          <pre><code id="code-${escHtml(sec.id)}-${idx}" class="lang-${escHtml(cb.lang)}">${escHtml(cb.code)}</code></pre>
        </div>`
      )
      .join('\n');

    return `
      <article class="doc-section-card" id="${escHtml(sec.id)}">
        <div class="doc-sec-eyebrow">${escHtml(sec.eyebrow)}</div>
        <h2>${sec.step}. ${escHtml(sec.title)}</h2>
        <p class="doc-intro">${escHtml(sec.intro)}</p>
        ${bulletsHtml}
        ${tableHtml}
        ${blocksHtml}
      </article>`;
  }).join('\n');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Shiosaki Keys Documentation: Human &amp; AI Agent Publishing Guide ($0 MIT Engine)</title>
    <meta
      name="description"
      content="Complete human and AI-executable documentation for Shiosaki Keys: engineer songs and synced lyrics for $0, compile 5-tier ROLI LUMI piano charts (MIDI 48..95), publish free via REST API or GitHub shiosaki-album.json, host Teacher Studios, and launch playable game links."
    />
    <link rel="alternate" type="text/plain" href="/llms.txt" title="Shiosaki Keys LLM Discovery Index" />
    <link rel="alternate" type="text/plain" href="/llms-full.txt" title="Shiosaki Keys Complete Plain-Text AI Manual" />
    <link rel="alternate" type="text/markdown" href="/SKILL.md" title="Shiosaki Keys Agent Skill" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,700;9..144,800&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
      rel="stylesheet"
    />
    <style>
      :root {
        --bg-deep: #0b0c12;
        --bg-panel: rgba(20, 17, 25, 0.90);
        --bg-card: rgba(29, 23, 34, 0.92);
        --border: rgba(251, 191, 36, 0.24);
        --text: #faf6ef;
        --muted: #b8ab9c;
        --gold: #fbbf24;
        --cyan: #38bdf8;
        --emerald: #34d399;
        --font-display: 'Fraunces', Georgia, 'Times New Roman', serif;
        --font-sans: 'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', sans-serif;
      }
      * { box-sizing: border-box; }
      html, body {
        margin: 0;
        padding: 0;
        background: radial-gradient(circle at 22% 0%, #271b24 0%, #12111a 48%, var(--bg-deep) 100%);
        color: var(--text);
        font-family: var(--font-sans);
        min-height: 100vh;
        overflow-x: hidden;
      }
      h1, h2, h3, .brand-title { font-family: var(--font-display); letter-spacing: -0.01em; }
      a { color: #fde68a; }
      .shiosaki-network-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px 14px;
        padding: 6px 16px;
        background: linear-gradient(90deg, rgba(10, 14, 24, 0.96) 0%, rgba(20, 15, 34, 0.94) 55%, rgba(10, 14, 24, 0.96) 100%);
        border-bottom: 1px solid rgba(251, 191, 36, 0.22);
      }
      .shiosaki-network-pills { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; }
      .shiosaki-net-pill {
        display: inline-flex;
        align-items: center;
        padding: 3px 6px 4px;
        border-radius: 10px;
        border: 1px solid rgba(255, 255, 255, 0.11);
        background: rgba(10, 15, 26, 0.56);
        opacity: 0.86;
        text-decoration: none;
      }
      .shiosaki-net-pill img { height: 34px; width: auto; display: block; }
      .shiosaki-net-pill-keys.is-active {
        opacity: 1;
        background: linear-gradient(180deg, rgba(64, 34, 128, 0.86), rgba(22, 11, 48, 0.96));
        border-color: rgba(245, 197, 66, 0.86);
      }
      .shiosaki-network-tag {
        font-size: 10.5px;
        font-weight: 700;
        letter-spacing: 0.14em;
        color: rgba(245, 214, 140, 0.78);
      }
      .topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 10px 14px;
        padding: 10px 18px;
        background: linear-gradient(180deg, rgba(31, 22, 24, 0.95) 0%, rgba(18, 14, 20, 0.96) 100%);
        border-bottom: 1px solid rgba(251, 191, 36, 0.28);
        position: sticky;
        top: 0;
        z-index: 20;
        backdrop-filter: blur(12px);
      }
      .brand { display: flex; align-items: center; gap: 10px; text-decoration: none; color: inherit; }
      .brand-crest-mark {
        width: 36px; height: 36px; border-radius: 10px;
        display: inline-flex; align-items: center; justify-content: center;
        background: linear-gradient(180deg, #211c28 0%, #13111a 100%);
        border: 1px solid rgba(246, 196, 83, 0.5);
      }
      .brand-title { font-weight: 800; font-size: 16px; color: var(--gold); letter-spacing: 0.05em; }
      .brand-sub { font-size: 11px; color: var(--muted); }
      .nav-links { display: flex; gap: 7px; flex-wrap: wrap; align-items: center; }
      .nav-link {
        background: rgba(20, 18, 27, 0.8);
        color: #e4ddd3;
        border: 1px solid rgba(255, 255, 255, 0.14);
        padding: 7px 12px;
        border-radius: 8px;
        font-weight: 700;
        font-size: 13px;
        text-decoration: none;
      }
      .nav-link.active {
        color: #fde68a;
        background: rgba(246, 196, 83, 0.18);
        border-color: #f6c453;
      }
      .nav-link:hover { border-color: rgba(246, 196, 83, 0.55); color: #fff; }
      .page-wrap { max-width: 1360px; margin: 0 auto; padding: 22px 20px 52px; }
      .btn-gold, .btn-secondary {
        border-radius: 10px;
        font-family: var(--font-sans);
        font-weight: 700;
        cursor: pointer;
        border: 1px solid transparent;
        padding: 9px 15px;
        font-size: 13.5px;
        text-decoration: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
      }
      .btn-gold {
        background: linear-gradient(180deg, #f6c453 0%, #e09f24 100%);
        color: #14100b;
        font-weight: 800;
        border-color: rgba(255, 238, 186, 0.62);
      }
      .btn-secondary {
        background: rgba(26, 23, 33, 0.92);
        color: #f5efe6;
        border-color: rgba(246, 196, 83, 0.28);
      }
      .btn-sm { padding: 6px 11px; font-size: 12px; }
      .docs-hero {
        position: relative;
        overflow: hidden;
        border-radius: 18px;
        border: 1px solid rgba(251, 191, 36, 0.34);
        background: linear-gradient(135deg, rgba(24, 19, 32, 0.95) 0%, rgba(16, 14, 24, 0.94) 100%);
        padding: 26px 26px 22px;
        margin-bottom: 20px;
        box-shadow: 0 18px 40px rgba(0, 0, 0, 0.38);
      }
      .docs-hero::before {
        content: '';
        position: absolute;
        inset: 0;
        background: url('/art/ui/founders-crest.jpg') center/cover no-repeat;
        opacity: 0.16;
        pointer-events: none;
      }
      .docs-hero > * { position: relative; z-index: 1; }
      .docs-eyebrow {
        font-size: 11.5px;
        font-weight: 800;
        letter-spacing: 0.11em;
        color: var(--gold);
        margin-bottom: 8px;
      }
      .docs-hero h1 { margin: 0 0 10px; font-size: clamp(26px, 3.2vw, 38px); line-height: 1.12; }
      .docs-hero p { margin: 0 0 16px; max-width: 78ch; color: #e4ddd3; line-height: 1.55; font-size: 14.5px; }
      .dispatch-box {
        background: rgba(11, 12, 18, 0.86);
        border: 1px solid rgba(251, 191, 36, 0.35);
        border-radius: 14px;
        padding: 14px 16px;
        margin-bottom: 14px;
      }
      .dispatch-label { font-size: 12px; font-weight: 800; color: #fde68a; margin-bottom: 6px; }
      .dispatch-prompt {
        margin: 0 0 12px;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 12.5px;
        line-height: 1.5;
        color: #f4efe8;
        white-space: pre-wrap;
        word-break: break-word;
      }
      .action-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
      .spec-pills { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; align-items: center; }
      .spec-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        background: rgba(20, 18, 28, 0.86);
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 8px;
        padding: 6px 11px;
        font-size: 12px;
        font-weight: 700;
        color: #e4ddd3;
        text-decoration: none;
      }
      .spec-pill:hover { border-color: rgba(251, 191, 36, 0.55); color: #fde68a; }
      .docs-video-strip {
        display: grid;
        grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
        gap: 18px;
        align-items: center;
        background: var(--bg-card);
        border: 1px solid var(--border);
        border-radius: 16px;
        padding: 16px 18px;
        margin-bottom: 20px;
      }
      .docs-video-strip video {
        width: 100%;
        aspect-ratio: 16 / 9;
        border-radius: 12px;
        background: #07080d;
        border: 1px solid rgba(251, 191, 36, 0.28);
        display: block;
      }
      .docs-video-strip h2 { margin: 0 0 8px; font-size: 21px; }
      .docs-video-strip p { margin: 0; color: #e4ddd3; font-size: 14px; line-height: 1.55; }
      .docs-grid {
        display: grid;
        grid-template-columns: 270px minmax(0, 1fr);
        gap: 20px;
        align-items: start;
      }
      .docs-toc {
        position: sticky;
        top: 76px;
        background: var(--bg-panel);
        border: 1px solid var(--border);
        border-radius: 16px;
        padding: 16px;
      }
      .docs-toc h3 { margin: 0 0 10px; font-size: 15px; color: var(--gold); }
      .docs-toc ol { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 6px; }
      .docs-toc a {
        display: flex;
        align-items: center;
        gap: 9px;
        padding: 7px 9px;
        border-radius: 9px;
        text-decoration: none;
        color: #e5ded4;
        font-size: 13px;
        font-weight: 600;
        border: 1px solid transparent;
      }
      .docs-toc a:hover { background: rgba(251, 191, 36, 0.12); border-color: rgba(251, 191, 36, 0.35); color: #fde68a; }
      .toc-step {
        width: 22px; height: 22px; border-radius: 6px;
        display: inline-flex; align-items: center; justify-content: center;
        background: rgba(251, 191, 36, 0.16);
        color: var(--gold);
        font-size: 11.5px;
        font-weight: 800;
        flex-shrink: 0;
      }
      .docs-main { display: flex; flex-direction: column; gap: 18px; min-width: 0; }
      .doc-section-card {
        background: var(--bg-card);
        border: 1px solid var(--border);
        border-radius: 16px;
        padding: 20px 22px;
      }
      .doc-sec-eyebrow { font-size: 11px; font-weight: 800; letter-spacing: 0.1em; color: var(--gold); margin-bottom: 4px; }
      .doc-section-card h2 { margin: 0 0 10px; font-size: 22px; line-height: 1.2; }
      .doc-intro { margin: 0 0 12px; color: #e6dfd5; line-height: 1.6; max-width: 78ch; font-size: 14.5px; }
      .doc-bullets { margin: 0 0 14px; padding-left: 20px; display: flex; flex-direction: column; gap: 7px; color: #ddd5c9; font-size: 13.8px; line-height: 1.55; max-width: 78ch; }
      .doc-table-wrap { overflow-x: auto; margin: 14px 0; }
      .doc-table-cap { font-size: 12px; font-weight: 800; color: #fde68a; margin-bottom: 6px; }
      .doc-table { width: 100%; border-collapse: collapse; font-size: 13px; }
      .doc-table th, .doc-table td {
        text-align: left;
        padding: 9px 10px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        vertical-align: top;
      }
      .doc-table th { color: var(--gold); font-weight: 800; background: rgba(11, 12, 18, 0.55); }
      .doc-table code { color: var(--cyan); font-size: 12px; word-break: break-all; }
      .doc-code-block {
        margin-top: 12px;
        border: 1px solid rgba(251, 191, 36, 0.24);
        border-radius: 12px;
        overflow: hidden;
        background: rgba(10, 11, 17, 0.92);
      }
      .doc-code-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
        padding: 8px 12px;
        background: rgba(251, 191, 36, 0.09);
        border-bottom: 1px solid rgba(251, 191, 36, 0.18);
        font-size: 12.5px;
        font-weight: 700;
        color: #fde68a;
      }
      .doc-code-block pre {
        margin: 0;
        padding: 12px 14px;
        overflow-x: auto;
        font-size: 12.3px;
        line-height: 1.5;
        color: #f4efe8;
      }
      .hidden-prompt { display: none; }
      @media (max-width: 960px) {
        .docs-grid, .docs-video-strip { grid-template-columns: 1fr; }
        .docs-toc { position: static; }
        .shiosaki-network-tag { display: none; }
      }
    </style>
  </head>
  <body>
    <div class="shiosaki-network-bar" role="navigation" aria-label="Shiosaki Network Channels">
      <div class="shiosaki-network-pills">
        <a class="shiosaki-net-pill" href="https://www.shiosaki.tv/"><img src="/art/network/shiosaki-logo.svg" alt="SHIOSAKI GLOBAL" width="108" height="34" /></a>
        <a class="shiosaki-net-pill" href="https://www.shiosaki.tv/?mode=news"><img src="/art/network/shiosaki-news-logo.svg" alt="SHIOSAKI NEWS" width="108" height="34" /></a>
        <a class="shiosaki-net-pill" href="https://www.shiosaki.tv/?mode=soccer"><img src="/art/network/shiosaki-soccer-tv-logo.svg" alt="SHIOSAKI SOCCER" width="108" height="34" /></a>
        <a class="shiosaki-net-pill" href="https://www.shiosaki.tv/?mode=soccermanga"><img src="/art/network/shiosaki-soccer-news-logo.svg" alt="SHIOSAKI MANGA" width="108" height="34" /></a>
        <a class="shiosaki-net-pill shiosaki-net-pill-keys is-active" href="/"><img src="/art/network/shiosaki-keys-logo.svg" alt="SHIOSAKI KEYS" width="108" height="34" /></a>
      </div>
      <span class="shiosaki-network-tag">SHIOSAKI NETWORK · 5 FREE CHANNELS</span>
    </div>

    <header class="topbar">
      <a class="brand" href="/">
        <span class="brand-crest-mark" aria-hidden="true">
          <svg viewBox="0 0 36 36" width="22" height="22" fill="none">
            <rect x="4" y="7" width="28" height="22" rx="4" stroke="#f6c453" stroke-width="1.8"/>
            <rect x="9" y="7" width="4" height="12" rx="1.2" fill="#f6c453"/>
            <rect x="16" y="7" width="4" height="12" rx="1.2" fill="#f6c453"/>
            <rect x="23" y="7" width="4" height="12" rx="1.2" fill="#f6c453"/>
          </svg>
        </span>
        <div>
          <div class="brand-title">SHIOSAKI KEYS DOCS</div>
          <div class="brand-sub">Human &amp; AI Agent Publishing Guide · $0 MIT Engine</div>
        </div>
      </a>
      <nav class="nav-links" aria-label="Documentation Navigation">
        <a class="nav-link" href="/">Home &amp; Play Stage</a>
        <a class="nav-link" href="/?view=upload">1-Click Song Uploader</a>
        <a class="nav-link" href="/?view=github">GitHub Albums</a>
        <a class="nav-link" href="/?view=jam">Jam Rooms</a>
        <a class="nav-link active" href="/docs/" aria-current="page">Docs &amp; AI Spec</a>
      </nav>
    </header>

    <main class="page-wrap">
      <section class="docs-hero">
        <div class="docs-eyebrow">SHIOSAKI KEYS DOCUMENTATION · HUMAN + AI AGENT EXECUTABLE SPEC ($0)</div>
        <h1>Engineer Songs With AI, Publish Free, and Launch Playable Games.</h1>
        <p>
          Give this page (or <code>/llms-full.txt</code>) to ChatGPT, Claude, Gemini, Cursor, Codex, or any local agent.
          Everything needed to compile 5-tier ROLI LUMI charts (MIDI 48..95), attach synced lyrics, publish free via REST API or GitHub,
          list Teacher Studios, and return playable game links is written right here in plain static HTML and machine-readable text.
        </p>

        <div class="dispatch-box">
          <div class="dispatch-label">HAND THIS ONE-LINE COMMAND TO ANY AI AGENT</div>
          <pre class="dispatch-prompt" id="dispatch-one-liner">${escHtml(ONE_LINE_AI_DISPATCH_PROMPT)}</pre>
          <pre class="hidden-prompt" id="dispatch-full-prompt">${escHtml(FULL_AI_SYSTEM_PROMPT)}</pre>
          <div class="action-row">
            <button type="button" class="btn-gold copy-btn" data-copy-target="dispatch-full-prompt">Copy Full AI Instructions</button>
            <button type="button" class="btn-secondary copy-btn" data-copy-target="dispatch-one-liner">Copy 1-Line AI Prompt</button>
            <a class="btn-secondary" href="/?view=upload">Open 1-Click Song Uploader</a>
            <a class="btn-secondary" href="/?view=docs">Open In-App Interactive Docs</a>
          </div>
        </div>

        <div class="spec-pills">
          <a class="spec-pill" href="/llms.txt">llms.txt (Index)</a>
          <a class="spec-pill" href="/llms-full.txt">llms-full.txt (Full AI Manual)</a>
          <a class="spec-pill" href="/SKILL.md">SKILL.md (Agent Skill)</a>
          <a class="spec-pill" href="/openapi.json">openapi.json (OpenAPI 3.1.0)</a>
          <a class="spec-pill" href="/docs/AI_OPERATOR_MANUAL.md">AI_OPERATOR_MANUAL.md</a>
          <a class="spec-pill" href="/docs/API_REFERENCE.md">API_REFERENCE.md</a>
          <a class="spec-pill" href="${escHtml(DOCS_URLS.engineRepo)}" target="_blank" rel="noopener noreferrer">GitHub Engine (MIT) ↗</a>
        </div>
      </section>

      <section class="docs-video-strip" aria-label="How Shiosaki Keys Works Video">
        <video controls playsinline preload="metadata" poster="/video/how-it-works-poster.jpg?v=2" src="/video/how-it-works.mp4?v=2"></video>
        <div>
          <div class="docs-eyebrow">WATCH HOW IT WORKS (60 SECONDS)</div>
          <h2>From Audio &amp; AI Prompt to Glowing Keys in One Minute</h2>
          <p>Watch the full walkthrough: playing 172 free songs on LUMI or laptop keys, auto-wiring your own song and lyrics for $0, handing <code>/llms-full.txt</code> to any AI agent, linking GitHub albums, and jamming live with friends.</p>
        </div>
      </section>

      <div class="docs-grid">
        <aside class="docs-toc" aria-label="Documentation Sections">
          <h3>Execution Pipeline</h3>
          <ol>
            ${tocLinks}
          </ol>
        </aside>
        <div class="docs-main">
          ${sectionHtml}
        </div>
      </div>
    </main>

    <script>
      document.querySelectorAll('.copy-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var el = document.getElementById(btn.getAttribute('data-copy-target'));
          if (!el) return;
          var orig = btn.textContent;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(el.textContent || '').then(function () {
              btn.textContent = 'Copied!';
              setTimeout(function () { btn.textContent = orig; }, 1800);
            }).catch(function () {});
          }
        });
      });
    </script>
  </body>
</html>
`;
}

function main() {
  fs.mkdirSync(PUBLIC_DOCS_DIR, { recursive: true });

  fs.writeFileSync(path.join(PUBLIC_DIR, 'llms.txt'), buildLlmsTxt(), 'utf8');
  fs.writeFileSync(path.join(PUBLIC_DIR, 'llms-full.txt'), buildLlmsFullTxt(), 'utf8');
  fs.writeFileSync(path.join(PUBLIC_DIR, 'SKILL.md'), buildAgentSkillMd(), 'utf8');
  fs.writeFileSync(path.join(PUBLIC_DOCS_DIR, 'index.html'), buildStaticDocsHtml(), 'utf8');

  const syncMap = [
    [path.join(REPO_DOCS_DIR, 'openapi.json'), path.join(PUBLIC_DIR, 'openapi.json')],
    [path.join(REPO_DOCS_DIR, 'AI_OPERATOR_MANUAL.md'), path.join(PUBLIC_DOCS_DIR, 'AI_OPERATOR_MANUAL.md')],
    [path.join(REPO_DOCS_DIR, 'API_REFERENCE.md'), path.join(PUBLIC_DOCS_DIR, 'API_REFERENCE.md')],
  ];
  for (const [src, dst] of syncMap) {
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, dst);
    }
  }

  console.log('[build_public_docs] Generated public/llms.txt, public/llms-full.txt, public/SKILL.md, public/openapi.json, and public/docs/index.html');
}

main();
