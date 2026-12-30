#!/usr/bin/env python3
"""
Shiosaki Keys Open Engine — $0 Standalone API Publisher CLI.

Zero pip installs / pure Python 3.9+ standard library.
Publishes:
  1. A compiled `.shiosakipack.json` + audio file to `POST /artist/songs/free-prebaked`
     (supporting Autopilot Boards `/piano/`, `/anime/`, `/pop/`, `/salsa/`, `/classic/`, `/b/`,
     anonymous mode, deterministic `#tripcode`, and optional 0%-cut direct musician tip link).
  2. A shareable Playlist (`DAWG-P-*`) or Album (`DAWG-A-*`) to `POST /collections`.
  3. A Teacher Studio listing (`POST /teachers`) or hosted interactive Lesson (`POST /teachers/:handle/lessons`).

Use `--dry-run` to validate and inspect the exact JSON request without sending network traffic.
Licensed under the MIT License — full commercial rights for makers.
"""

from __future__ import annotations

import argparse
import base64
import json
import mimetypes
import sys
import urllib.error
import urllib.request
from pathlib import Path

DEFAULT_API_BASE = "https://hub.instanthpi.ai/dawg-api"
ALLOWED_BOARDS = ("all", "piano", "anime", "pop", "salsa", "classic", "b")
ALLOWED_RIGHTS_ORIGINS = ("original", "public_domain_remix")


def post_json(url: str, payload: dict) -> dict:
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "User-Agent": "shiosaki-keys-open-cli/1.0",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return json.loads(raw) if raw else {"ok": True, "status": resp.status}
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {exc.code} from {url}: {err_body}") from exc


def resolve_audio_path(pack_path: Path, pack: dict, audio_override: str) -> Path:
    if audio_override:
        p = Path(audio_override)
        if not p.is_file():
            raise FileNotFoundError(f"Audio file not found: {p}")
        return p
    recorded = str(pack.get("audioFile") or "").strip()
    if recorded:
        cand = Path(recorded)
        if cand.is_file():
            return cand
        sibling = pack_path.parent / recorded
        if sibling.is_file():
            return sibling
    raise FileNotFoundError("Provide --audio <file> (audio file not found alongside pack JSON).")


def build_song_payload(args: argparse.Namespace) -> tuple[str, dict]:
    pack_path = Path(args.pack)
    if not pack_path.is_file():
        raise FileNotFoundError(f"Pack JSON not found: {pack_path}")
    pack = json.loads(pack_path.read_text(encoding="utf-8"))

    origin = args.rights_origin.strip().lower()
    if origin not in ALLOWED_RIGHTS_ORIGINS:
        raise ValueError(f"--rights-origin must be one of {ALLOWED_RIGHTS_ORIGINS}; modern copyrighted covers are not allowed publicly.")

    board = args.board.strip().lower()
    if board not in ALLOWED_BOARDS:
        raise ValueError(f"--board must be one of {ALLOWED_BOARDS}")

    signer = args.signer.strip()
    if not args.dry_run and len(signer) < 3:
        raise ValueError("--signer (your full legal name, >= 3 chars) is required to sign the public commercial release.")

    chart = pack.get("chart")
    if not isinstance(chart, dict) or not isinstance(chart.get("tiers"), dict):
        raise ValueError("Pack JSON is missing valid 5-tier `chart.tiers`. Compile with compile_song_pack.py first.")
    for tier_k in ("1", "2", "3", "4", "5"):
        if not isinstance(chart["tiers"].get(tier_k), list) or len(chart["tiers"][tier_k]) < 4:
            raise ValueError(f"Chart tier '{tier_k}' must contain at least 4 notes.")

    audio_path = resolve_audio_path(pack_path, pack, args.audio)
    audio_bytes = audio_path.read_bytes()
    if len(audio_bytes) > 20 * 1024 * 1024:
        raise ValueError(f"Audio file exceeds 20 MB vault limit ({len(audio_bytes)} bytes).")

    audio_mime = pack.get("audioMime") or mimetypes.guess_type(audio_path.name)[0] or "audio/mpeg"
    audio_b64 = base64.b64encode(audio_bytes).decode("ascii")

    payload = {
        "title": pack["title"],
        "artistName": "Anonymous" if args.anonymous else (args.artist or pack.get("artist") or "Independent Artist"),
        "language": pack.get("language") or "English",
        "bpm": pack.get("bpm") or chart.get("bpm") or 100,
        "key": pack.get("key") or chart.get("key") or "C major",
        "seconds": pack.get("duration") or chart.get("duration") or 30,
        "board": board,
        "anonymous": bool(args.anonymous),
        "rightsOrigin": origin,
        "rightsSigner": signer or "Dry Run Signer",
        "rightsAttested": True,
        "audioFilename": audio_path.name,
        "audioMime": audio_mime,
        "audioBase64": audio_b64,
        "audioSha256": pack.get("audioSha256") or "",
        "chart": chart,
        "lyrics": pack.get("lyrics") or [],
    }
    if args.tripcode_pass:
        payload["tripcodePass"] = args.tripcode_pass
    if args.account_id and not args.anonymous:
        payload["accountId"] = args.account_id
    if args.handle and not args.anonymous:
        payload["artistHandle"] = args.handle
    if args.tip_url:
        payload["tipUrl"] = args.tip_url
    if args.tip_label:
        payload["tipLabel"] = args.tip_label

    endpoint = f"{args.api_base.rstrip('/')}/artist/songs/free-prebaked"
    return endpoint, payload


def build_collection_payload(args: argparse.Namespace) -> tuple[str, dict]:
    if not args.title or len(args.title.strip()) < 2:
        raise ValueError("--title (2..60 chars) is required for collection publishing.")
    items = []
    if args.codes:
        for raw_code in args.codes.split(","):
            code = raw_code.strip()
            if not code:
                continue
            if code.upper().startswith("DAWG-S-"):
                items.append({"shareCode": code.upper()})
            else:
                items.append({"catalogId": code})
    if not items:
        raise ValueError("Provide --codes with 1..50 comma-separated DAWG-S-XXXX share codes or catalog song IDs.")

    payload = {
        "kind": args.kind,
        "title": args.title.strip(),
        "description": args.description.strip(),
        "ownerAccountId": args.account_id or "cli_creator",
        "ownerHandle": args.handle or "open_creator",
        "ownerName": args.artist or "Open Engine Creator",
        "items": items,
    }
    if args.tip_url:
        payload["tipUrl"] = args.tip_url
    if args.tip_label:
        payload["tipLabel"] = args.tip_label
    endpoint = f"{args.api_base.rstrip('/')}/collections"
    return endpoint, payload


def build_teacher_payload(args: argparse.Namespace) -> tuple[str, dict]:
    if not args.studio_name:
        raise ValueError("--studio-name is required for teacher studio publishing.")
    payload = {
        "ownerAccountId": args.account_id or "cli_teacher",
        "handle": args.handle or "piano_studio",
        "studioName": args.studio_name.strip(),
        "headline": args.headline.strip(),
        "bio": args.description.strip(),
        "languages": [x.strip() for x in args.languages.split(",") if x.strip()] or ["English"],
        "levels": [x.strip() for x in args.levels.split(",") if x.strip()] or ["Beginner"],
        "rateText": args.rate_text.strip(),
        "bookingUrl": args.booking_url.strip(),
        "tipUrl": args.tip_url.strip(),
    }
    endpoint = f"{args.api_base.rstrip('/')}/teachers"
    return endpoint, payload


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8")
        except Exception:
            pass
    parser = argparse.ArgumentParser(
        description="Publish a compiled Shiosaki Keys song pack, playlist/album, or Teacher Studio listing at $0."
    )
    parser.add_argument("--mode", choices=("song", "collection", "teacher"), default="song")
    parser.add_argument("--api-base", default=DEFAULT_API_BASE, help=f"API base URL (default: {DEFAULT_API_BASE})")
    parser.add_argument("--pack", default="", help="Path to compiled .shiosakipack.json (required for --mode song)")
    parser.add_argument("--audio", default="", help="Optional path to audio file (defaults to audioFile in pack)")
    parser.add_argument("--board", default="piano", choices=ALLOWED_BOARDS, help="Autopilot board (default: piano)")
    parser.add_argument("--anonymous", action="store_true", help="Publish anonymously without an account")
    parser.add_argument("--tripcode-pass", default="", help="Optional #tripcode secret (hashed server-side)")
    parser.add_argument("--rights-origin", default="original", choices=ALLOWED_RIGHTS_ORIGINS, help="Copyright origin")
    parser.add_argument("--signer", default="", help="Full legal name signing the public release")
    parser.add_argument("--account-id", default="", help="Optional creator account ID")
    parser.add_argument("--handle", default="", help="Optional @handle")
    parser.add_argument("--artist", default="", help="Optional display name override")
    parser.add_argument("--tip-url", default="", help="Optional HTTPS direct musician tip link (0%% platform cut)")
    parser.add_argument("--tip-label", default="", help="Optional tip button label")
    # Collection / Teacher optional flags
    parser.add_argument("--kind", choices=("playlist", "album"), default="playlist")
    parser.add_argument("--title", default="", help="Collection title")
    parser.add_argument("--codes", default="", help="Comma-separated DAWG-S-XXXX or catalog IDs for collections")
    parser.add_argument("--studio-name", default="", help="Teacher studio name")
    parser.add_argument("--headline", default="", help="Teacher studio headline")
    parser.add_argument("--description", default="", help="Description or bio")
    parser.add_argument("--languages", default="English", help="Comma-separated teaching languages")
    parser.add_argument("--levels", default="Beginner,Intermediate", help="Comma-separated teaching levels")
    parser.add_argument("--rate-text", default="", help="Optional teacher rate display text")
    parser.add_argument("--booking-url", default="", help="Direct HTTPS booking URL (Calendly, Cal.com, Zoom, etc.)")
    parser.add_argument("--dry-run", action="store_true", help="Validate and print request summary without sending")
    args = parser.parse_args(argv)

    if args.mode == "song":
        endpoint, payload = build_song_payload(args)
    elif args.mode == "collection":
        endpoint, payload = build_collection_payload(args)
    else:
        endpoint, payload = build_teacher_payload(args)

    if args.dry_run:
        preview = dict(payload)
        if "audioBase64" in preview:
            preview["audioBase64"] = f"<base64 {len(payload['audioBase64'])} chars>"
        if "tripcodePass" in preview:
            preview["tripcodePass"] = "<redacted>"
        if "chart" in preview:
            preview["chart"] = {
                "songId": payload["chart"]["songId"],
                "bpm": payload["chart"]["bpm"],
                "key": payload["chart"]["key"],
                "tierCounts": {k: len(v) for k, v in payload["chart"]["tiers"].items()},
                "catchyHook": payload["chart"]["catchyHook"],
            }
        print(json.dumps({"dryRun": True, "endpoint": endpoint, "payload": preview}, ensure_ascii=False, indent=2))
        return 0

    resp = post_json(endpoint, payload)
    print(json.dumps(resp, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
