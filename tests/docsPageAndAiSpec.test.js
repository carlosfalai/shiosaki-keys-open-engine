import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, it, expect, beforeAll } from 'vitest';
import {
  DOCS_URLS,
  DOCS_SECTIONS,
  ONE_LINE_AI_DISPATCH_PROMPT,
  FULL_AI_SYSTEM_PROMPT,
  buildLlmsTxt,
  buildLlmsFullTxt,
  buildAgentSkillMd,
} from '../src/docs/shiosakiDocsContent.js';
import { renderDocsView } from '../src/ui/docsView.js';

const ROOT = path.resolve(import.meta.dirname, '..');

function makeFakeContainer() {
  const listeners = new Map();
  let html = '';
  return {
    get innerHTML() { return html; },
    set innerHTML(val) {
      html = String(val);
      listeners.clear();
    },
    querySelector(sel) {
      const id = sel.startsWith('#') ? sel.slice(1) : sel;
      if (!html.includes(`id="${id}"`)) return null;
      return {
        addEventListener(evt, fn) {
          listeners.set(`${id}:${evt}`, fn);
        },
      };
    },
    querySelectorAll() {
      return [];
    },
    trigger(id, evt = 'click') {
      const fn = listeners.get(`${id}:${evt}`);
      if (fn) fn();
    },
  };
}

describe('Shiosaki Keys Human & AI-Executable Documentation', () => {
  beforeAll(() => {
    execFileSync(process.execPath, [path.join(ROOT, 'tools', 'build_public_docs.mjs')], {
      cwd: ROOT,
      stdio: 'pipe',
    });
  });

  it('defines all 7 ordered documentation sections with valid JSON code blocks', () => {
    expect(DOCS_SECTIONS.length).toBe(7);
    expect(DOCS_SECTIONS.map((s) => s.step)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(ONE_LINE_AI_DISPATCH_PROMPT).toContain(DOCS_URLS.llmsFullTxt);
    expect(FULL_AI_SYSTEM_PROMPT).toContain('POST https://hub.instanthpi.ai/dawg-api/artist/songs/free-prebaked');
    expect(FULL_AI_SYSTEM_PROMPT).toContain('MIDI 48..95');

    for (const sec of DOCS_SECTIONS) {
      for (const cb of sec.codeBlocks || []) {
        if (cb.lang === 'json') {
          expect(() => JSON.parse(cb.code)).not.toThrow();
        }
      }
    }
  });

  it('renders the interactive in-app Docs view and wires creator navigation callbacks', () => {
    const container = makeFakeContainer();
    const called = [];
    renderDocsView(container, {
      onOpenUpload: () => called.push('upload'),
      onOpenGithub: () => called.push('github'),
      onOpenBoards: () => called.push('boards'),
      onOpenTeachers: () => called.push('teachers'),
      onOpenJam: () => called.push('jam'),
      onToast: (m) => called.push(`toast:${m}`),
    });

    expect(container.innerHTML).toContain('Engineer Songs With AI, Publish Free, and Launch Playable Games.');
    expect(container.innerHTML).toContain('/llms-full.txt');
    expect(container.innerHTML).toContain('/SKILL.md');
    expect(container.innerHTML).toContain('/openapi.json');
    expect(container.innerHTML).toContain('/docs/');
    for (const sec of DOCS_SECTIONS) {
      expect(container.innerHTML).toContain(`doc-sec-${sec.id}`);
    }

    container.trigger('btn-docs-open-upload');
    container.trigger('btn-docs-open-github');
    container.trigger('docs-side-boards');
    container.trigger('docs-side-teachers');
    container.trigger('docs-side-jam');
    expect(called).toEqual(['upload', 'github', 'boards', 'teachers', 'jam']);
  });

  it('generates zero-JS static /docs/index.html, /llms.txt, /llms-full.txt, /SKILL.md, and /openapi.json with zero private leaks', () => {
    const files = {
      llms: path.join(ROOT, 'public', 'llms.txt'),
      llmsFull: path.join(ROOT, 'public', 'llms-full.txt'),
      skill: path.join(ROOT, 'public', 'SKILL.md'),
      docsHtml: path.join(ROOT, 'public', 'docs', 'index.html'),
      openapi: path.join(ROOT, 'public', 'openapi.json'),
      headers: path.join(ROOT, 'public', '_headers'),
    };

    for (const f of Object.values(files)) {
      expect(fs.existsSync(f)).toBe(true);
    }

    const llms = fs.readFileSync(files.llms, 'utf8');
    const llmsFull = fs.readFileSync(files.llmsFull, 'utf8');
    const skill = fs.readFileSync(files.skill, 'utf8');
    const docsHtml = fs.readFileSync(files.docsHtml, 'utf8');
    const openapi = JSON.parse(fs.readFileSync(files.openapi, 'utf8'));

    expect(llms).toContain('https://keys.shiosaki.tv/llms-full.txt');
    expect(llms).toContain('https://keys.shiosaki.tv/SKILL.md');
    expect(llms).toContain('https://keys.shiosaki.tv/openapi.json');

    expect(llmsFull).toContain('POST https://hub.instanthpi.ai/dawg-api/artist/songs/free-prebaked');
    expect(llmsFull).toContain('POST https://hub.instanthpi.ai/dawg-api/github/repos/connect');
    expect(llmsFull).toContain('POST https://hub.instanthpi.ai/dawg-api/collections');
    expect(llmsFull).toContain('POST https://hub.instanthpi.ai/dawg-api/teachers');
    expect(llmsFull).toContain('wss://hub.instanthpi.ai/dawg-api/jam/ws');
    expect(llmsFull).toContain('shiosaki-keys-album-v1');

    expect(skill).toMatch(/^---\nname: shiosaki-keys\n/);
    expect(skill).toContain('/artist/songs/free-prebaked');
    expect(skill).toContain('/github/repos/connect');

    expect(docsHtml).toContain('<!doctype html>');
    expect(docsHtml).toContain('src="/art/network/shiosaki-keys-logo.svg"');
    expect(docsHtml).not.toContain('src="./art/');
    expect(docsHtml).toContain('POST https://hub.instanthpi.ai/dawg-api/artist/songs/free-prebaked');
    expect(docsHtml).toContain('wss://hub.instanthpi.ai/dawg-api/jam/ws');

    expect(openapi.openapi).toBe('3.1.0');
    expect(openapi.paths['/artist/songs/free-prebaked']).toBeDefined();
    expect(openapi.paths['/github/repos/connect']).toBeDefined();

    // Privacy & prose checks across all generated AI specs
    for (const text of [llms, llmsFull, skill, docsHtml, buildLlmsTxt(), buildLlmsFullTxt(), buildAgentSkillMd()]) {
      expect(text).not.toMatch(/C:\\Users\\/i);
      expect(text).not.toContain('carlosfavielfont@gmail.com');
      expect(text).not.toMatch(/AIza[0-9A-Za-z_-]{20,}/);
      expect(text).not.toContain('—');
    }
  });
});
