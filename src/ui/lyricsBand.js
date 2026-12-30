const LEADING_LANG_PREFIX_RE = /^\s*(?:Arabic|English)\s*:\s*/i;
const ONLY_LANG_LABEL_RE = /^(?:Arabic|English):?$/i;
const CJK_CHAR_RE = /[\u3000-\u303f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uff00-\uffef]/;
const NO_SPACE_BEFORE_RE = /^[.,!?;:)\]}»”’、。！？，；：]+$/;
const NO_SPACE_AFTER_RE = /^[(\[{«“‘]+$/;

function stripLeadingLangPrefix(s) {
  return String(s || '').replace(LEADING_LANG_PREFIX_RE, '');
}

function cleanWordTokens(rawWords = [], fallbackStart = 0) {
  const mapped = rawWords.map((w) => ({
    text: String(w.text ?? w.word ?? w.w ?? ''),
    start: Number(w.start ?? w.s ?? fallbackStart),
    end: Number(w.end ?? w.e ?? Number(w.start ?? w.s ?? fallbackStart) + 0.4),
  }));

  while (mapped.length > 0) {
    const first = mapped[0].text.trim();
    if (ONLY_LANG_LABEL_RE.test(first)) {
      mapped.shift();
      if (mapped.length > 0 && mapped[0].text.trim() === ':') {
        mapped.shift();
      }
      continue;
    }
    if (LEADING_LANG_PREFIX_RE.test(mapped[0].text)) {
      const stripped = stripLeadingLangPrefix(mapped[0].text);
      if (stripped.trim()) {
        mapped[0] = { ...mapped[0], text: stripped };
      } else {
        mapped.shift();
        continue;
      }
    }
    break;
  }

  return mapped;
}

function normalizeLyricsLines(lyricsData) {
  if (!lyricsData) return [];
  const rawLines = Array.isArray(lyricsData)
    ? lyricsData
    : Array.isArray(lyricsData.lines)
      ? lyricsData.lines
      : [];

  return rawLines.map((ln) => {
    const start = Number(ln.start ?? ln.t ?? 0);
    const end = Number(ln.end ?? start + 4.0);
    const words = Array.isArray(ln.words) ? cleanWordTokens(ln.words, start) : [];
    return {
      start,
      end,
      text: stripLeadingLangPrefix(ln.text ?? ln.line ?? ''),
      rom: stripLeadingLangPrefix(ln.rom ?? ln.pinyin ?? ''),
      en: stripLeadingLangPrefix(ln.en ?? ''),
      words,
    };
  });
}

export function renderLyricsWordsHtml(words = [], activeWordIdx = -1, primaryLine = '') {
  let cursor = 0;
  let out = '';

  for (let idx = 0; idx < words.length; idx += 1) {
    const w = words[idx];
    const txt = String(w.text ?? '');
    let sep = '';

    if (idx > 0) {
      const prevTxt = String(words[idx - 1].text ?? '');
      const alreadySpaced = /\s$/.test(prevTxt) || /^\s/.test(txt);
      if (!alreadySpaced && txt.length > 0 && prevTxt.length > 0) {
        const trimmed = txt.trim();
        const foundAt = primaryLine && trimmed ? primaryLine.indexOf(trimmed, cursor) : -1;
        if (foundAt >= cursor && foundAt - cursor <= 4) {
          const between = primaryLine.slice(cursor, foundAt);
          sep = /\s/.test(between) ? ' ' : '';
          cursor = foundAt + trimmed.length;
        } else {
          const prevLast = prevTxt[prevTxt.length - 1];
          const nextFirst = txt[0];
          const bothCjk = CJK_CHAR_RE.test(prevLast) && CJK_CHAR_RE.test(nextFirst);
          const punctTight = NO_SPACE_BEFORE_RE.test(txt) || NO_SPACE_AFTER_RE.test(prevTxt);
          sep = bothCjk || punctTight ? '' : ' ';
          if (foundAt >= 0) cursor = foundAt + trimmed.length;
        }
      }
    } else if (primaryLine && txt.trim()) {
      const foundAt = primaryLine.indexOf(txt.trim(), 0);
      if (foundAt >= 0) cursor = foundAt + txt.trim().length;
    }

    const cls = idx === activeWordIdx ? 'lyric-word active' : idx < activeWordIdx ? 'lyric-word sung' : 'lyric-word';
    out += `${sep}<span class="${cls}">${escapeHtml(txt)}</span>`;
  }

  return out;
}

export function resolveLyricsDisplay(lyricsData, songMeta = {}, timeSec = 0) {
  const lines = normalizeLyricsLines(lyricsData);
  if (lines.length > 0) {
    let active = null;
    for (let i = 0; i < lines.length; i += 1) {
      const ln = lines[i];
      if (timeSec >= ln.start - 0.15 && timeSec <= ln.end + 0.35) {
        active = ln;
        break;
      }
      if (timeSec < ln.start) {
        if (ln.start - timeSec <= 3.5) active = ln;
        break;
      }
    }
    if (active) {
      let activeWordIdx = -1;
      for (let w = 0; w < active.words.length; w += 1) {
        const wd = active.words[w];
        if (timeSec >= wd.start - 0.05 && timeSec <= wd.end + 0.12) {
          activeWordIdx = w;
          break;
        }
      }
      return {
        mode: 'karaoke',
        badge: songMeta.language || 'Lyrics',
        primaryLine: active.text,
        words: active.words,
        activeWordIdx,
        romanized: active.rom,
        english: active.en,
      };
    }
  }

  if (songMeta?.isOperaBoss) {
    const actLabel = timeSec < 60 ? 'ACT I · OVERTURE' : timeSec < 140 ? 'ACT II · CRESCENDO' : 'ACT III · FINALE';
    return {
      mode: 'opera_banner',
      badge: `${songMeta.operaCast || 'Symphonic Opera'} · ${actLabel}`,
      primaryLine: songMeta.title || 'Shiosaki Opera Recital',
      words: [],
      activeWordIdx: -1,
      romanized: songMeta.occasion || '',
      english: 'Grade B or higher stamps the Opera Boss Seal',
    };
  }

  return {
    mode: 'mood_card',
    badge: songMeta.album || 'Shiosaki Keys',
    primaryLine: songMeta.title || 'Shiosaki Harbor Session',
    words: [],
    activeWordIdx: -1,
    romanized: songMeta.titleNative || '',
    english: songMeta.occasion || `${songMeta.key || ''} · ${Math.round(songMeta.bpm || 100)} BPM`,
  };
}

export function createLyricsBandView(containerEl) {
  function render(lyricsData, songMeta, timeSec) {
    if (!containerEl) return;
    const d = resolveLyricsDisplay(lyricsData, songMeta, timeSec);
    containerEl.dataset.mode = d.mode;

    let mainHtml = '';
    if (d.mode === 'karaoke' && d.words.length > 0) {
      mainHtml = renderLyricsWordsHtml(d.words, d.activeWordIdx, d.primaryLine);
    } else {
      mainHtml = `<span class="lyric-line-plain">${escapeHtml(d.primaryLine)}</span>`;
    }

    containerEl.innerHTML = `
      <div class="lyric-badge">${escapeHtml(d.badge)}</div>
      <div class="lyric-main">${mainHtml}</div>
      ${d.romanized ? `<div class="lyric-rom">${escapeHtml(d.romanized)}</div>` : ''}
      ${d.english ? `<div class="lyric-en">${escapeHtml(d.english)}</div>` : ''}
    `;
  }

  return { render };
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
