#!/usr/bin/env python3
"""
Shiosaki Keys Open Engine — $0 Standalone Song, Lyrics & 5-Tier LUMI Chart Compiler.

Zero pip installs / pure Python 3.9+ standard library.
Compiles any audio file (.wav/.mp3/.ogg/.m4a) + optional LRC/plain/trilingual lyrics
into a portable `shiosaki-keys-pack-v1` JSON file with:
  - SHA-256 audio fingerprint & metadata
  - 5-Tier Song-Chords-first LUMI 48-key piano chart (MIDI 48..95, T1..T5)
  - Catchiest Hook 4-bar chord loop (`catchyHook`)
  - Word-synced multilingual lyrics (`Native | Transliteration | English` or `Native | English`)

Licensed under the MIT License — full commercial rights for makers.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import mimetypes
import re
import struct
import sys
import wave
from datetime import datetime, timezone
from pathlib import Path

SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A#", "Bb", "B"]
FLAT_NAMES[9] = "A"  # Fix index 9 cleanly

KEY_TO_PC = {
    "c": 0, "b#": 0,
    "c#": 1, "db": 1,
    "d": 2,
    "d#": 3, "eb": 3,
    "e": 4, "fb": 4,
    "f": 5, "e#": 5,
    "f#": 6, "gb": 6,
    "g": 7,
    "g#": 8, "ab": 8,
    "a": 9,
    "a#": 10, "bb": 10,
    "b": 11, "cb": 11,
}

MAJOR_INTERVALS = [0, 2, 4, 5, 7, 9, 11]
MINOR_INTERVALS = [0, 2, 3, 5, 7, 8, 10]

LUMI_MIN = 48  # C3
LUMI_MAX = 95  # B6
LH_MIN = 48
LH_MAX = 59
RH_MIN = 60
RH_MAX = 79

CJK_RE = re.compile(r"[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]")
LRC_RE = re.compile(r"^\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]\s*(.*)$")


def pc_name(pc: int, use_flats: bool = False) -> str:
    table = FLAT_NAMES if use_flats else SHARP_NAMES
    return table[pc % 12]


def midi_to_name(midi: int, use_flats: bool = False) -> str:
    n = int(round(midi))
    pc = n % 12
    octv = (n // 12) - 1
    return f"{pc_name(pc, use_flats)}{octv}"


def chord_label(root_pc: int, is_minor: bool, use_flats: bool = False) -> str:
    return f"{pc_name(root_pc, use_flats)}{'m' if is_minor else ''}"


def parse_key_string(key_str: str) -> dict:
    raw = (key_str or "C major").strip()
    parts = raw.split()
    tok = parts[0].lower() if parts else "c"
    is_minor = any(p.lower().startswith("min") for p in parts[1:]) or (len(tok) > 1 and tok.endswith("m") and tok not in KEY_TO_PC)
    if tok.endswith("m") and tok[:-1] in KEY_TO_PC and tok not in KEY_TO_PC:
        tok = tok[:-1]
    root_pc = KEY_TO_PC.get(tok, 0)
    use_flats = ("b" in tok) or (tok == "f" and not is_minor) or (is_minor and root_pc in (2, 7, 0, 5, 10, 3))
    intervals = MINOR_INTERVALS if is_minor else MAJOR_INTERVALS
    scale_pcs = sorted((root_pc + i) % 12 for i in intervals)
    return {
        "rootPc": root_pc,
        "isMinor": is_minor,
        "useFlats": use_flats,
        "keyName": f"{pc_name(root_pc, use_flats)} {'minor' if is_minor else 'major'}",
        "scalePcs": scale_pcs,
    }


def parse_chord_token(tok: str) -> tuple[int, bool] | None:
    s = tok.strip()
    if not s:
        return None
    m = re.match(r"^([A-Ga-g][#b]?)(m|min|maj|dim|7|m7)?$", s)
    if not m:
        return None
    root = KEY_TO_PC.get(m.group(1).lower())
    if root is None:
        return None
    qual = (m.group(2) or "").lower()
    is_minor = qual.startswith("m") and not qual.startswith("maj")
    return (root, is_minor)


def default_four_bar_progression(key_info: dict) -> list[tuple[int, bool]]:
    r = key_info["rootPc"]
    if key_info["isMinor"]:
        # i - VI - III - VII (iconic pop/cinematic minor walk)
        return [
            (r, True),
            ((r + 8) % 12, False),
            ((r + 3) % 12, False),
            ((r + 10) % 12, False),
        ]
    # I - V - vi - IV (iconic Song Chords walk)
    return [
        (r, False),
        ((r + 7) % 12, False),
        ((r + 9) % 12, True),
        ((r + 5) % 12, False),
    ]


def build_chord_arpeggio(root_pc: int, is_minor: bool) -> dict:
    """Build a comfortable 4-note RH chord arpeggio inside MIDI 60..79."""
    third = (root_pc + (3 if is_minor else 4)) % 12
    fifth = (root_pc + 7) % 12

    root_m = 60 + ((root_pc - 0) % 12)
    if root_m > 69:
        root_m -= 12
    if root_m < RH_MIN:
        root_m += 12

    def place_above(pc: int, floor_m: int) -> int:
        val = floor_m + ((pc - floor_m) % 12)
        if val <= floor_m:
            val += 12
        return min(RH_MAX, max(RH_MIN, val))

    m1 = root_m
    m2 = place_above(third, m1)
    m3 = place_above(fifth, m2)
    m4 = min(RH_MAX, m1 + 12) if (m1 + 12) <= RH_MAX else m2
    return {
        "midis": [m1, m2, m3, m4],
        "fingers": [1, 2, 3, 5],
    }


def lh_midi(pc: int) -> int:
    return LH_MIN + (pc % 12)


def detect_audio_duration(audio_path: Path, override_sec: float | None = None) -> float:
    if override_sec is not None and override_sec > 0:
        return round(float(override_sec), 2)
    ext = audio_path.suffix.lower()
    if ext == ".wav":
        try:
            with wave.open(str(audio_path), "rb") as wf:
                frames = wf.getnframes()
                rate = wf.getframerate()
                if rate > 0 and frames > 0:
                    return round(frames / float(rate), 2)
        except Exception:
            pass
    # Fallback estimate for compressed audio (~128 kbps = 16 KB/s), clamped to sensible range
    size = audio_path.stat().st_size
    est = max(4.0, min(600.0, size / 16000.0))
    return round(est, 2)


def split_multilingual_line(raw: str) -> tuple[str, str, str]:
    """Support `Native | Transliteration | English` OR `Native | English` OR plain text."""
    parts = [p.strip() for p in raw.split("|")]
    if len(parts) >= 3:
        return parts[0], parts[1], parts[2]
    if len(parts) == 2:
        return parts[0], "", parts[1]
    return raw.strip(), "", ""


def tokenize_words(text: str, t_start: float, t_end: float) -> list[dict]:
    clean = text.strip()
    if not clean:
        return []
    if CJK_RE.search(clean):
        tokens = [ch for ch in clean if not ch.isspace()]
    else:
        tokens = [w for w in clean.split() if w]
    if not tokens:
        return []
    span = max(0.15, t_end - t_start)
    weights = [max(1, len(tok)) for tok in tokens]
    total_w = float(sum(weights))
    cursor = t_start
    out = []
    for idx, (tok, w) in enumerate(zip(tokens, weights)):
        s = round(cursor, 3)
        e = round(t_end if idx == len(tokens) - 1 else cursor + span * (w / total_w), 3)
        cursor += span * (w / total_w)
        out.append({"w": tok, "s": s, "e": e})
    return out


def parse_lyrics_file(lyrics_path: Path | None, duration: float) -> list[dict]:
    if not lyrics_path or not lyrics_path.is_file():
        return []
    raw_text = lyrics_path.read_text(encoding="utf-8", errors="replace").strip()
    if not raw_text:
        return []

    # JSON array support
    if raw_text.startswith("[") or raw_text.startswith("{"):
        try:
            parsed = json.loads(raw_text)
            arr = parsed if isinstance(parsed, list) else parsed.get("lines", [])
            if isinstance(arr, list) and arr:
                out = []
                for idx, item in enumerate(arr):
                    if not isinstance(item, dict):
                        continue
                    t = float(item.get("t", idx * 3.0))
                    end = float(item.get("end", min(duration, t + 3.0)))
                    text = str(item.get("text", "")).strip()
                    if not text:
                        continue
                    words = item.get("words") if isinstance(item.get("words"), list) and item["words"] else tokenize_words(text, t, end)
                    out.append({
                        "t": round(t, 3),
                        "end": round(max(t + 0.2, end), 3),
                        "text": text,
                        "rom": str(item.get("rom", "")).strip(),
                        "en": str(item.get("en", "")).strip(),
                        "words": words,
                    })
                return out
        except Exception:
            pass

    lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
    lrc_hits = []
    for ln in lines:
        m = LRC_RE.match(ln)
        if not m:
            continue
        mins = int(m.group(1))
        secs = int(m.group(2))
        frac_raw = m.group(3) or "0"
        denom = 1000.0 if len(frac_raw) == 3 else (100.0 if len(frac_raw) == 2 else 10.0)
        t = mins * 60.0 + secs + (int(frac_raw) / denom)
        text, rom, en = split_multilingual_line(m.group(4))
        if text:
            lrc_hits.append((t, text, rom, en))

    out = []
    if lrc_hits:
        lrc_hits.sort(key=lambda x: x[0])
        for idx, (t, text, rom, en) in enumerate(lrc_hits):
            next_t = lrc_hits[idx + 1][0] if idx + 1 < len(lrc_hits) else duration
            end = max(t + 0.4, min(duration, next_t))
            out.append({
                "t": round(t, 3),
                "end": round(end, 3),
                "text": text,
                "rom": rom,
                "en": en,
                "words": tokenize_words(text, t, end),
            })
        return out

    # Plain multi-line lyrics evenly paced across the song duration
    lead = min(2.0, duration * 0.08)
    usable = max(2.0, duration - lead - 0.5)
    step = usable / max(1, len(lines))
    for idx, ln in enumerate(lines):
        text, rom, en = split_multilingual_line(ln)
        if not text:
            continue
        t = lead + idx * step
        end = min(duration, t + step * 0.92)
        out.append({
            "t": round(t, 3),
            "end": round(max(t + 0.3, end), 3),
            "text": text,
            "rom": rom,
            "en": en,
            "words": tokenize_words(text, t, end),
        })
    return out


def build_five_tier_chart(
    song_id: str,
    title: str,
    bpm: float,
    duration: float,
    key_info: dict,
    chords_4bar: list[tuple[int, bool]],
) -> dict:
    bpm = max(55.0, min(180.0, float(bpm)))
    beat_sec = 60.0 / bpm
    bar_sec = beat_sec * 4.0

    bar_starts = []
    t_cur = 0.0
    while t_cur < duration - beat_sec * 0.5:
        bar_starts.append(round(t_cur, 4))
        t_cur += bar_sec
    if len(bar_starts) < 4:
        bar_starts = [round(i * (duration / 4.0), 4) for i in range(4)]
        bar_sec = duration / 4.0
        beat_sec = bar_sec / 4.0

    # Place Catchiest Hook around 25% into the track (4 bars long)
    hook_start_idx = min(max(0, len(bar_starts) - 4), len(bar_starts) // 4)
    hook_indices = set(range(hook_start_idx, min(len(bar_starts), hook_start_idx + 4)))

    t1, t2, t3, t4, t5 = [], [], [], [], []
    note_dur_beat = max(0.15, beat_sec * 0.85)
    lh_dur_bar = max(0.3, bar_sec * 0.90)
    lh_half_dur = max(0.2, beat_sec * 1.85)

    for b_idx, t0 in enumerate(bar_starts):
        root_pc, is_minor = chords_4bar[b_idx % len(chords_4bar)]
        arp = build_chord_arpeggio(root_pc, is_minor)["midis"]
        l_root = lh_midi(root_pc)
        l_fifth = lh_midi((root_pc + 7) % 12)
        l_third = lh_midi((root_pc + (3 if is_minor else 4)) % 12)

        # Tier 1: Song Chords Arpeggio (RH only, 4 notes per bar)
        for step_i, midi_val in enumerate(arp):
            nt = round(t0 + step_i * beat_sec, 3)
            if nt >= duration - 0.05:
                break
            t1.append({
                "t": nt,
                "dur": round(max(0.12, min(note_dur_beat, duration - nt)), 3),
                "midi": midi_val,
                "hand": "R",
                "vel": 94 if step_i == 0 else 84,
                "bar": b_idx,
            })

        # Tier 2: Song Chords Arpeggio + Left-Hand Bass Root
        t2.append({
            "t": round(t0, 3),
            "dur": round(max(0.2, min(lh_dur_bar, duration - t0)), 3),
            "midi": l_root,
            "hand": "L",
            "vel": 76,
            "bar": b_idx,
        })
        for step_i, midi_val in enumerate(arp):
            nt = round(t0 + step_i * beat_sec, 3)
            if nt >= duration - 0.05:
                break
            t2.append({
                "t": nt,
                "dur": round(max(0.12, min(note_dur_beat, duration - nt)), 3),
                "midi": midi_val,
                "hand": "R",
                "vel": 94 if step_i == 0 else 84,
                "bar": b_idx,
            })

        # Tier 3: Melodic upper contour + LH root (richer 8th-note hook motif inside hook)
        t3.append({
            "t": round(t0, 3),
            "dur": round(max(0.2, min(lh_dur_bar, duration - t0)), 3),
            "midi": l_root,
            "hand": "L",
            "vel": 78,
            "bar": b_idx,
        })
        pattern = (
            [(0.0, arp[0]), (1.0, arp[2]), (1.5, arp[1]), (2.0, arp[2]), (3.0, arp[3])]
            if b_idx in hook_indices
            else [(0.0, arp[0]), (1.0, arp[1]), (2.0, arp[2]), (3.0, arp[1])]
        )
        for beat_off, midi_val in pattern:
            nt = round(t0 + beat_off * beat_sec, 3)
            if nt >= duration - 0.05:
                break
            t3.append({
                "t": nt,
                "dur": round(max(0.12, min(note_dur_beat * 0.85, duration - nt)), 3),
                "midi": midi_val,
                "hand": "R",
                "vel": 96 if beat_off == 0 else 86,
                "bar": b_idx,
            })

        # Tier 4: LH Root+5th + RH melody with downbeat dyad harmony
        t4.append({
            "t": round(t0, 3),
            "dur": round(max(0.2, min(lh_dur_bar, duration - t0)), 3),
            "midi": l_root,
            "hand": "L",
            "vel": 80,
            "bar": b_idx,
        })
        if l_fifth != l_root:
            t4.append({
                "t": round(t0, 3),
                "dur": round(max(0.2, min(lh_dur_bar, duration - t0)), 3),
                "midi": l_fifth,
                "hand": "L",
                "vel": 72,
                "bar": b_idx,
            })
        for beat_off, midi_val in pattern:
            nt = round(t0 + beat_off * beat_sec, 3)
            if nt >= duration - 0.05:
                break
            dur_n = round(max(0.12, min(note_dur_beat * 0.85, duration - nt)), 3)
            t4.append({"t": nt, "dur": dur_n, "midi": midi_val, "hand": "R", "vel": 98 if beat_off == 0 else 88, "bar": b_idx})
            if beat_off == 0 and arp[1] != midi_val:
                t4.append({"t": nt, "dur": dur_n, "midi": arp[1], "hand": "R", "vel": 78, "bar": b_idx})

        # Tier 5: Concert Piano (LH root+5th + beat-3 pulse + RH octave-doubled motif)
        t5.append({
            "t": round(t0, 3),
            "dur": round(max(0.18, min(lh_half_dur, duration - t0)), 3),
            "midi": l_root,
            "hand": "L",
            "vel": 82,
            "bar": b_idx,
        })
        if l_fifth != l_root:
            t5.append({
                "t": round(t0, 3),
                "dur": round(max(0.18, min(lh_half_dur, duration - t0)), 3),
                "midi": l_fifth,
                "hand": "L",
                "vel": 74,
                "bar": b_idx,
            })
        t_mid = round(t0 + 2.0 * beat_sec, 3)
        if t_mid < duration - 0.15:
            t5.append({
                "t": t_mid,
                "dur": round(max(0.15, min(lh_half_dur, duration - t_mid)), 3),
                "midi": l_third,
                "hand": "L",
                "vel": 74,
                "bar": b_idx,
            })
        for p_idx, (beat_off, midi_val) in enumerate(pattern):
            nt = round(t0 + beat_off * beat_sec, 3)
            if nt >= duration - 0.05:
                break
            dur_n = round(max(0.12, min(note_dur_beat * 0.85, duration - nt)), 3)
            t5.append({"t": nt, "dur": dur_n, "midi": midi_val, "hand": "R", "vel": 100 if beat_off == 0 else 88, "bar": b_idx})
            if p_idx % 2 == 0 and midi_val + 12 <= LUMI_MAX:
                t5.append({"t": nt, "dur": dur_n, "midi": midi_val + 12, "hand": "R", "vel": 80, "bar": b_idx})

    def sort_notes(arr: list[dict]) -> list[dict]:
        return sorted(arr, key=lambda n: (n["t"], 0 if n["hand"] == "L" else 1, n["midi"]))

    tiers = {
        "1": sort_notes(t1),
        "2": sort_notes(t2),
        "3": sort_notes(t3),
        "4": sort_notes(t4),
        "5": sort_notes(t5),
    }

    arp1 = build_chord_arpeggio(chords_4bar[0][0], chords_4bar[0][1])
    arp2 = build_chord_arpeggio(chords_4bar[1 % len(chords_4bar)][0], chords_4bar[1 % len(chords_4bar)][1])
    bass_walk = [chord_label(c[0], c[1], key_info["useFlats"]) for c in chords_4bar[:4]]
    hook_start_sec = round(bar_starts[hook_start_idx], 2)
    hook_end_idx = min(len(bar_starts) - 1, hook_start_idx + 3)
    hook_end_sec = round(min(duration, bar_starts[hook_end_idx] + bar_sec), 2)

    catchy_hook = {
        "label": f"Chorus 1 · {title[:18]}",
        "startSec": hook_start_sec,
        "endSec": max(round(hook_start_sec + 0.5, 2), hook_end_sec),
        "fingerSteps": arp1["fingers"],
        "noteSteps": [midi_to_name(m, key_info["useFlats"]) for m in arp1["midis"]],
        "secondFingerSteps": arp2["fingers"],
        "secondNoteSteps": [midi_to_name(m, key_info["useFlats"]) for m in arp2["midis"]],
        "bassWalk": bass_walk,
        "anchorKeysLabel": f"{' · '.join(bass_walk)} (Song Chords)",
        "repeats": 2,
    }

    radar = {
        "melody": 84,
        "chords": 88,
        "twoHand": 80,
        "speed": max(35, min(95, int(round((bpm - 50) * 0.8 + 38)))),
        "expression": 84,
    }

    return {
        "songId": song_id,
        "bpm": round(bpm, 2),
        "duration": round(duration, 2),
        "key": key_info["keyName"],
        "scalePcs": key_info["scalePcs"],
        "radar": radar,
        "catchyHook": catchy_hook,
        "tiers": tiers,
    }


def compile_song_pack(
    audio_path: Path,
    title: str,
    artist: str = "Independent Artist",
    bpm: float = 100.0,
    key_str: str = "C major",
    lyrics_path: Path | None = None,
    chords_csv: str = "",
    language: str = "English",
    duration_override: float | None = None,
) -> dict:
    if not audio_path.is_file():
        raise FileNotFoundError(f"Audio file not found: {audio_path}")
    audio_bytes = audio_path.read_bytes()
    if len(audio_bytes) == 0:
        raise ValueError(f"Audio file is empty: {audio_path}")

    sha256_hex = hashlib.sha256(audio_bytes).hexdigest()
    mime, _ = mimetypes.guess_type(audio_path.name)
    if not mime:
        ext = audio_path.suffix.lower()
        mime = {".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".m4a": "audio/mp4"}.get(ext, "audio/mpeg")

    duration = detect_audio_duration(audio_path, duration_override)
    key_info = parse_key_string(key_str)

    parsed_chords: list[tuple[int, bool]] = []
    if chords_csv:
        for tok in chords_csv.split(","):
            hit = parse_chord_token(tok)
            if hit:
                parsed_chords.append(hit)
    if not parsed_chords:
        parsed_chords = default_four_bar_progression(key_info)
    while len(parsed_chords) < 4:
        parsed_chords.append(parsed_chords[-1])

    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-") or "custom-song"
    song_id = f"custom-{slug[:40]}"

    chart = build_five_tier_chart(
        song_id=song_id,
        title=title,
        bpm=bpm,
        duration=duration,
        key_info=key_info,
        chords_4bar=parsed_chords[:4],
    )
    lyrics = parse_lyrics_file(lyrics_path, duration)

    return {
        "format": "shiosaki-keys-pack-v1",
        "version": 1,
        "createdAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "songId": song_id,
        "title": title.strip(),
        "artist": artist.strip() or "Independent Artist",
        "language": language.strip() or "English",
        "bpm": chart["bpm"],
        "key": chart["key"],
        "duration": chart["duration"],
        "audioFile": audio_path.name,
        "audioMime": mime,
        "audioBytes": len(audio_bytes),
        "audioSha256": sha256_hex,
        "noteCounts": {k: len(v) for k, v in chart["tiers"].items()},
        "chart": chart,
        "lyrics": lyrics,
    }


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8")
        except Exception:
            pass
    parser = argparse.ArgumentParser(
        description="Compile audio + optional lyrics into a portable $0 Shiosaki Keys 5-tier LUMI piano pack (.shiosakipack.json)."
    )
    parser.add_argument("--audio", required=True, help="Path to audio file (.wav, .mp3, .ogg, .m4a)")
    parser.add_argument("--title", required=True, help="Song title")
    parser.add_argument("--artist", default="Independent Artist", help="Artist or composer name")
    parser.add_argument("--bpm", type=float, default=100.0, help="Tempo in BPM (default: 100)")
    parser.add_argument("--key", default="C major", help="Musical key (e.g. 'C major', 'A minor', 'Db major')")
    parser.add_argument("--chords", default="", help="Optional comma-separated 4-bar chord walk (e.g. 'C,G,Am,F')")
    parser.add_argument("--language", default="English", help="Song language label")
    parser.add_argument("--duration", type=float, default=None, help="Optional explicit duration in seconds")
    parser.add_argument("--lyrics", default="", help="Optional path to .lrc, .txt, or .json lyrics file")
    parser.add_argument("--out", required=True, help="Output path for compiled .shiosakipack.json")
    args = parser.parse_args(argv)

    audio_path = Path(args.audio)
    lyrics_path = Path(args.lyrics) if args.lyrics else None
    out_path = Path(args.out)

    pack = compile_song_pack(
        audio_path=audio_path,
        title=args.title,
        artist=args.artist,
        bpm=args.bpm,
        key_str=args.key,
        lyrics_path=lyrics_path,
        chords_csv=args.chords,
        language=args.language,
        duration_override=args.duration,
    )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(pack, ensure_ascii=False, indent=2), encoding="utf-8")
    print(
        f"OK! Compiled {pack['format']} -> {out_path} "
        f"(title={pack['title']!r}, {pack['bpm']} BPM, {pack['key']}, {pack['duration']}s, "
        f"T1={pack['noteCounts']['1']}..T5={pack['noteCounts']['5']} notes, "
        f"lyrics={len(pack['lyrics'])} lines, sha256={pack['audioSha256'][:12]}...)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
