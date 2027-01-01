---
name: shiosaki-keys
description: Compile original or pre-1931 public-domain songs and synced lyrics into 5-tier ROLI LUMI piano charts (MIDI 48..95), publish free ($0) to Shiosaki Keys via REST API or GitHub shiosaki-album.json, create playlists/albums/teacher lessons, and return playable https://keys.shiosaki.tv links.
---

# Shiosaki Keys Publisher & Operator Skill ($0 MIT Open Engine)

Use this skill whenever a user wants to engineer a song, compile a 5-tier piano chart with synced lyrics, publish music or a GitHub album into **Shiosaki Keys** (https://keys.shiosaki.tv), create a Teacher Studio lesson, or launch a live multiplayer LUMI Jam Room at **$0.00 cost** and **0% platform cut**.

## Canonical Endpoints

- **Playable Web Game:** `https://keys.shiosaki.tv`
- **REST API Base:** `https://hub.instanthpi.ai/dawg-api`
- **Live Jam WebSocket:** `wss://hub.instanthpi.ai/dawg-api/jam/ws`
- **OpenAPI 3.1.0 Spec:** `https://keys.shiosaki.tv/openapi.json`
- **Full Plain-Text Manual:** `https://keys.shiosaki.tv/llms-full.txt`
- **MIT Open Engine Repo:** `https://github.com/carlosfalai/shiosaki-keys-open-engine`
- **Public Free Song Vault:** `https://github.com/carlosfalai/shiosaki-song-vault`

## Mandatory Guardrails

1. **$0 Cost & 0% Cut:** Never spend money or use paid upload flows. All endpoints below are 100% free.
2. **Rights Verification:** Before publishing publicly, confirm the audio is either 100% original (`"rightsOrigin": "original"`) or a pre-1931 public-domain arrangement (`"rightsOrigin": "public_domain_remix"`). Never publish modern copyrighted covers publicly (direct the user to Private On-Device Practice inside `https://keys.shiosaki.tv/?view=upload`).
3. **Required Signature:** Ask the user for their legal name (`rightsSigner`, minimum 3 characters) and confirmation that they grant open sharing rights (`rightsAttested: true`) before calling `POST /artist/songs/free-prebaked`.
4. **Strict MIDI 48..95 Chart Range:** Every note in tiers `"1"` through `"5"` must stay inside MIDI `48..95` with at least 4 notes per tier and a valid `catchyHook` (`startSec < endSec`, `fingerSteps.length >= 4`, `bassWalk.length >= 2`).
5. **Size Limits:** REST `audioBase64` must be <= 5 MB (`.mp3`, `.wav`, or `.ogg`); optional `videoBase64` <= 24 MB (`.mp4` or `.ogv`); serialized `chart` JSON <= 650,000 chars. For larger catalogs, use Path B (public GitHub repo with `shiosaki-album.json`).

## Execution Steps

### Step 1: Compile Audio + Lyrics Into a 5-Tier LUMI Pack

Run the zero-dependency Python 3 compiler from `https://github.com/carlosfalai/shiosaki-keys-open-engine`:

```bash
python tools/compile_song_pack.py \
  --audio ./song.mp3 \
  --title "Song Title" \
  --artist "Artist Name" \
  --bpm 104 \
  --key "G major" \
  --lyrics ./lyrics.lrc \
  --out ./song.shiosakipack.json
```

### Step 2: Publish Free (Choose Path A or Path B)

- **Path A (Instant REST Drop -> `DAWG-S-XXXX`):**
  Run `python tools/publish_to_api.py --pack ./song.shiosakipack.json --audio ./song.mp3 --board piano --rights-origin original --signer "Full Name"` or send JSON directly to `POST https://hub.instanthpi.ai/dawg-api/artist/songs/free-prebaked`.
- **Path B (Permanent Public GitHub Album -> `?gh=owner/repo`):**
  Commit `shiosaki-album.json` (`format: "shiosaki-keys-album-v1"`) plus audio, chart, and lyrics JSON to a public GitHub repo, tag topic `shiosaki-keys-songs`, and register with `POST https://hub.instanthpi.ai/dawg-api/github/repos/connect`.

### Step 3: Verify Live Resolution & Return Playable Links

1. For Path A, call `GET https://hub.instanthpi.ai/dawg-api/codes/<shareCode>` and verify HTTP `200 OK`.
2. Return the direct playable link to the user:
   - Single song: `https://keys.shiosaki.tv/?code=<shareCode>`
   - Playlist / Album: `https://keys.shiosaki.tv/?code=DAWG-P-XXXX` or `https://keys.shiosaki.tv/?code=DAWG-A-XXXX`
   - GitHub album: `https://keys.shiosaki.tv/?gh=<owner>/<repo>`
   - Live multiplayer jam: `https://keys.shiosaki.tv/?jam=<ROOMCODE>`
