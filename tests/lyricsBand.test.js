import { describe, it, expect } from 'vitest';
import { resolveLyricsDisplay, renderLyricsWordsHtml } from '../src/ui/lyricsBand.js';

describe('Task 7: Word-Flashing Multilingual Lyrics & Opera Act Banner', () => {
  it('selects active lyric line and active word index with native, romanized, and English meaning', () => {
    const lyricsData = {
      lines: [
        {
          start: 1.0,
          end: 4.5,
          text: '我的北京初恋',
          rom: 'Wo de Beijing chulian',
          en: 'My first love in Beijing',
          words: [
            { text: '我的', start: 1.0, end: 1.8 },
            { text: '北京', start: 1.8, end: 3.0 },
            { text: '初恋', start: 3.0, end: 4.5 },
          ],
        },
      ],
    };
    const out = resolveLyricsDisplay(lyricsData, { title: 'My First Love in Beijing', isOperaBoss: false }, 2.2);
    expect(out.mode).toBe('karaoke');
    expect(out.primaryLine).toBe('我的北京初恋');
    expect(out.activeWordIdx).toBe(1);
    expect(out.romanized).toBe('Wo de Beijing chulian');
    expect(out.english).toBe('My first love in Beijing');
  });

  it('renders dramatic Opera Act Banner when an Opera Boss has no lyric JSON (Review Focus #5)', () => {
    const out = resolveLyricsDisplay(
      null,
      {
        title: 'Ashes of Pier 2',
        isOperaBoss: true,
        operaCast: 'Italian · Deep Male Baritone',
        occasion: 'Grandfather Ki oath amidst burning Pier 2',
      },
      12.0
    );
    expect(out.mode).toBe('opera_banner');
    expect(out.badge).toContain('Italian');
    expect(out.primaryLine).toContain('Ashes of Pier 2');
  });

  it('parses real DAWG top-level array lyrics with {w, s, e} word timings (Critical #1)', () => {
    const dawgArray = [
      {
        t: 7.5,
        end: 14.19,
        text: '遇见你的那天，北京的天空特别蓝，',
        words: [
          { w: '遇', s: 7.5, e: 7.918 },
          { w: '见', s: 7.918, e: 8.336 },
          { w: '你', s: 8.336, e: 8.754 },
        ],
        rom: 'yù jiàn nǐ de nà tiān',
        en: 'The day I met you, the sky over Beijing was so blue,',
      },
    ];
    const out = resolveLyricsDisplay(dawgArray, { title: 'My First Love in Beijing', language: 'Chinese' }, 8.1);
    expect(out.mode).toBe('karaoke');
    expect(out.primaryLine).toBe('遇见你的那天，北京的天空特别蓝，');
    expect(out.activeWordIdx).toBe(1);
    expect(out.words[1].text).toBe('见');
    expect(out.romanized).toContain('yù jiàn');
    expect(out.english).toContain('Beijing');
  });

  it('renders clean Shiosaki location mood card for pure instrumental OST tracks (Review Focus #5)', () => {
    const out = resolveLyricsDisplay(
      null,
      {
        title: 'Lanterns on Wet Stone',
        isOperaBoss: false,
        occasion: 'Chuo Shotengai Evening Rain',
      },
      8.0
    );
    expect(out.mode).toBe('mood_card');
    expect(out.primaryLine).toContain('Lanterns on Wet Stone');
  });

  it('keeps spaces for space-delimited French/Spanish/Arabic tokens, keeps Chinese tightly joined, and strips Arabic:/English: prefixes', () => {
    const stripTags = (html) => html.replace(/<[^>]+>/g, '');

    const french = [
      {
        t: 2.0,
        end: 6.0,
        text: 'Dans la forêt froide, sous l’ombre des pins,',
        words: [
          { w: 'Dans', s: 2.0, e: 2.4 },
          { w: 'la', s: 2.4, e: 2.7 },
          { w: 'forêt', s: 2.7, e: 3.4 },
        ],
        en: 'In the cold forest, beneath the shadow of the pines,',
      },
    ];
    const frDisp = resolveLyricsDisplay(french, { language: 'French' }, 2.8);
    const frHtml = renderLyricsWordsHtml(frDisp.words, frDisp.activeWordIdx, frDisp.primaryLine);
    expect(stripTags(frHtml)).toBe('Dans la forêt');

    const chinese = [
      {
        t: 34.0,
        end: 37.5,
        text: '我爱你',
        words: [
          { w: '我', s: 34.0, e: 34.5 },
          { w: '爱', s: 34.5, e: 35.0 },
          { w: '你', s: 35.0, e: 35.8 },
        ],
        rom: 'wǒ ài nǐ',
        en: 'I love you',
      },
    ];
    const zhDisp = resolveLyricsDisplay(chinese, { language: 'Chinese' }, 34.6);
    const zhHtml = renderLyricsWordsHtml(zhDisp.words, zhDisp.activeWordIdx, zhDisp.primaryLine);
    expect(stripTags(zhHtml)).toBe('我爱你');

    const arabic = [
      {
        t: 5.0,
        end: 9.0,
        text: 'Arabic: نداء الوحدة في قلوبنا',
        words: [
          { w: 'Arabic:', s: 5.0, e: 5.2 },
          { w: 'نداء', s: 5.2, e: 6.0 },
          { w: 'الوحدة', s: 6.0, e: 7.0 },
        ],
        en: 'English: The call of unity in our hearts',
      },
    ];
    const arDisp = resolveLyricsDisplay(arabic, { language: 'Arabic' }, 6.2);
    expect(arDisp.primaryLine).toBe('نداء الوحدة في قلوبنا');
    expect(arDisp.english).toBe('The call of unity in our hearts');
    const arHtml = renderLyricsWordsHtml(arDisp.words, arDisp.activeWordIdx, arDisp.primaryLine);
    expect(stripTags(arHtml)).toBe('نداء الوحدة');
  });
});
