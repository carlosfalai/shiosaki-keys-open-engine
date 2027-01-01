# Shiosaki Keys Open Engine: 100% Free $0 AI Operator Manual

Give this file to any AI coding agent (Claude, Codex, Gemini, ChatGPT, or a local model) to auto-wire songs, host GitHub albums, publish to live boards, list a Teacher Studio, or deploy an independent copy of Shiosaki Keys for $0/month.

## 100% Free Creator Platform and MIT Commercial Rights

Shiosaki Keys is a **100% free creator platform**:
- **$0 upload fees** for every song, album, playlist, and Teacher Studio.
- **0% platform cut** and zero money flowing through the platform.
- **MIT License** on `https://github.com/carlosfalai/shiosaki-keys-open-engine`: you have full rights to fork, modify, self-host, make your own music and lessons with the engine, and sell your own creations while keeping 100% of what you earn.

**Song rights rule:** Songs you keep or sell on your own self-hosted copy, GitHub Album repo, or Teacher Studio belong 100% to you. Only songs you volunteer to post into the free public Shiosaki Vault or Autopilot Boards grant open sharing rights so other players can play and download them free.

## Copy-Paste System Prompt for Any AI Agent

Copy the block below into any AI coding tool to operate the full $0 workflow from scratch:

```text
You are an operator for Shiosaki Keys Open Engine (MIT License, 100% Free Creator Platform).
Your goal is to help the user wire songs, host GitHub albums, publish free drops, or self-host an interactive 48-key ROLI LUMI and browser piano studio at $0.00 cost.

Hard Rules:
1. Spend $0.00 on paid APIs or platform fees. Every upload, chart compile, GitHub album host, and board drop costs $0.00 with 0% platform cut.
2. Public uploads and public GitHub albums must use 100% original music or remixes of pre-1931 public-domain compositions (such as Canon in D, Fur Elise, Moonlight Sonata, Ode to Joy, Clair de Lune, Gymnopedie No. 1, Greensleeves, Amazing Grace). Keep modern copyrighted songs strictly in private local practice.
3. Never commit API tokens, passwords, `.env` files, internal hostnames, or personal file paths to git.
4. Keep every piano chart inside MIDI 48..95 (LUMI 48-key window: Left Hand 48..59, Right Hand 60..79, Tier 5 upper octave up to 95).
5. Support direct peer-to-peer creator tips (`tipUrl`, `tipHandle` such as "Zelle: me@music.com" or "PayPal: @myband", and optional `tipQrData` PNG/JPEG/WebP QR image) with zero platform middleman.

Permanent Public Repositories:
- Engine (MIT): https://github.com/carlosfalai/shiosaki-keys-open-engine
- Free Public Song Vault (172 built-in songs including Shiosaki Pet): https://github.com/carlosfalai/shiosaki-song-vault

Live Public API Endpoints:
- REST API Base: https://hub.instanthpi.ai/dawg-api
- Multiplayer Jam WebSocket: wss://hub.instanthpi.ai/dawg-api/jam/ws

Workflow:
1. Take the user's audio file (`.mp3`, `.wav`, or `.ogg`, under 5 MB) plus optional lyrics (plain lines, `.lrc`, or `Native | Transliteration | English`).
2. Run `python tools/compile_song_pack.py` (or use the 1-Click Zero-Sweat AI Auto-Wire inside browser Creator Studio) to generate BPM, key, 5-tier LUMI Song-Chords chart (`T1` to `T5`), `catchyHook` chorus loop, and word-synced lyrics.
3. Publish via one of two $0 paths:
   - Path A (GitHub Album Repo): Push `shiosaki-album.json` (`format: "shiosaki-keys-album-v1"`) + audio/charts/lyrics to any public GitHub repo and tag it with topic `shiosaki-keys-songs`. Shiosaki Keys discovers, streams, and lets players 1-click save the album straight from GitHub.
   - Path B (Instant Board Drop): Post to `POST /artist/songs/free-prebaked` on `/piano/`, `/anime/`, `/pop/`, `/salsa/`, `/classic/`, or `/b/`, group into `DAWG-P-*`/`DAWG-A-*` collections, or list a Teacher Studio (`POST /teachers`).
4. For independent forever hosting, fork the engine repo and enable GitHub Pages (`.github/workflows/pages.yml`) or Cloudflare Pages at $0/month.
```

## Permanent Repositories

- **Open Engine (MIT):** `https://github.com/carlosfalai/shiosaki-keys-open-engine`
- **Public Song Vault (Free CDN / 172 Songs incl. Shiosaki Pet):** `https://github.com/carlosfalai/shiosaki-song-vault`

If our hosted server ever goes offline, your fork, your GitHub album repos, and your `.shiosakipack.json` packs keep working forever.

---

## Step 1: Fork and Run Locally ($0)

```bash
git clone https://github.com/carlosfalai/shiosaki-keys-open-engine.git
cd shiosaki-keys-open-engine
npm install
npm run dev
```

Open `http://127.0.0.1:5177` in Chrome or Edge. Plug in a ROLI LUMI Keys keyboard (24-key single block or 48-key dual-snapped blocks) or any standard USB MIDI keyboard.

Run tests and verify the production build:

```bash
npx vitest run
npm run build
```

---

## Step 2: 1-Click Zero-Sweat AI Song and Lyrics Auto-Wiring ($0)

Drop an original or pre-1931 public-domain audio track plus optional lyrics into Shiosaki Keys Creator Studio (or run the Python CLI). The engine handles every step on your own machine at $0:

1. **Audio limits:** `.mp3`, `.wav`, or `.ogg` under **5 MB** (`5,242,880` bytes). Optional `.mp4`/`.ogv` stage loop under **24 MB**.
2. **Lyrics formats:** Paste plain text, standard `.lrc` timestamps, or pipe-separated multilingual lines:
   - Two columns: `Native line | English meaning`
   - Three columns: `Native line | Romanization or Pinyin | English meaning`
   - Example:
     ```lrc
     [00:12.40] Dans la foret froide | In the cold forest
     [00:16.10] 镜子里的我啊 | jing zi li de wo a | The me inside the mirror
     ```
3. **Zero-Sweat Auto-Wire Output:**
   - Detects BPM (`55..190`) and musical key (`C major`, `A minor`, etc.) with diatonic `scalePcs`.
   - Builds all **5 LUMI Piano Tiers** inside MIDI `48..95`:
     - `T1`: Single right-hand song chords arpeggio (beats 1 and 3 in verses, 4 steady beats in the chorus hook, MIDI `60..79`).
     - `T2`: Two-hand song piano (left-hand 1-finger chord root `48..59` plus right-hand 4-beat arpeggio `60..79`).
     - `T3`: Melodic right-hand line with 8th-note hook phrasing plus left-hand chord root.
     - `T4`: Left-hand root and 5th plus right-hand melody with downbeat dyad harmony.
     - `T5`: Concert piano with active left-hand root/5th/3rd motion and right-hand octave doubling up to MIDI `95`.
   - Extracts `catchyHook` (chorus window, 4-step finger pattern, note names, and 4-bar chord walk).
   - Generates word-synced karaoke timing (`{ t, end, text, rom, en, words: [{ w, s, e }] }`) and computes the SHA-256 audio digest.

### Zero-Dependency Python CLI (`tools/compile_song_pack.py`)

```bash
python tools/compile_song_pack.py \
  --audio ./my-song.wav \
  --title "Harbor Sunrise" \
  --artist "Studio Name" \
  --bpm 104 \
  --key "G major" \
  --lyrics ./my-song.lrc \
  --out ./harbor-sunrise.shiosakipack.json
```

---

## Step 3: Host Your Own GitHub Album Repo (In-Game Auto-Discovery at $0)

Any musician, teacher, or AI agent can host unlimited songs on GitHub at $0 and have Shiosaki Keys discover, search, stream, and 1-click save them inside the game.

### 1. Add `shiosaki-album.json` to Your Public GitHub Repo

Place a `shiosaki-album.json` file at your repo root (or expose multiple albums via `albums/index.json` pointing to `albums/<slug>/shiosaki-album.json`, matching `carlosfalai/shiosaki-song-vault`):

```json
{
  "format": "shiosaki-keys-album-v1",
  "id": "harbor-sessions",
  "title": "Harbor Sunrise Sessions",
  "artist": "Your Artist Name",
  "description": "Original piano & synth pieces for 48-key LUMI practice",
  "coverUrl": "https://raw.githubusercontent.com/<owner>/<repo>/main/cover.jpg",
  "repo": "<owner>/<repo>",
  "tipUrl": "https://paypal.me/yourband",
  "tipHandle": "Zelle: me@music.com",
  "tipQrData": "",
  "tracks": [
    {
      "id": "harbor-sunrise",
      "title": "Harbor Sunrise",
      "titleNative": "",
      "artist": "Your Artist Name",
      "album": "Harbor Sunrise Sessions",
      "bpm": 104,
      "key": "G major",
      "duration": 96,
      "audioUrl": "https://raw.githubusercontent.com/<owner>/<repo>/main/audio/harbor-sunrise.mp3",
      "chartUrl": "https://raw.githubusercontent.com/<owner>/<repo>/main/charts/harbor-sunrise.json",
      "lyricsUrl": "https://raw.githubusercontent.com/<owner>/<repo>/main/lyrics/harbor-sunrise.json",
      "coverUrl": "https://raw.githubusercontent.com/<owner>/<repo>/main/cover.jpg",
      "starCost": 0,
      "isOperaBoss": false
    }
  ]
}
```

### 2. Connect Your Repo in 1 Click (Or Tag Topic `shiosaki-keys-songs`)

Connect your repo straight inside Shiosaki Keys (**Song Vault & Studio -> GitHub Songs & Albums -> Connect Your GitHub Repo**) or via REST (`POST https://hub.instanthpi.ai/dawg-api/github/repos/connect` with `{ "repo": "<owner>/<repo>", "handle": "<your_handle>" }`). Every player immediately sees your connected repo in-game and can share it with `?gh=<owner>/<repo>`. You can also add GitHub topic **`shiosaki-keys-songs`** for decentralized discovery:

```bash
gh repo edit <owner>/<repo> --add-topic shiosaki-keys-songs,shiosaki-keys-album
```

Shiosaki Keys merges `carlosfalai/shiosaki-song-vault`, all connected community repos (`GET /github/repos`), and public repos tagged `topic:shiosaki-keys-songs` inside the in-game GitHub Song Explorer. Players can also paste `owner/repo` or a GitHub URL straight into the Home or Song Wheel bar to stream, jam, share, and save offline in 1 click.

---

## Step 4: Direct Peer-to-Peer Creator QR Codes (0% Cut, Zero Middleman)

Creators and teachers keep 100% of fan support and lesson payments. No money touches Shiosaki Keys.

Attach any combination of three optional fields on your profile, song, album, GitHub manifest, or Teacher Studio:
- **`tipUrl`:** HTTPS link on an allowlisted creator/payment domain (`paypal.me`, `ko-fi.com`, `buymeacoffee.com`, `patreon.com`, `cash.app`, `venmo.com`, `buy.stripe.com`, `*.gumroad.com`, `*.bandcamp.com`).
- **`tipHandle`:** Plain text payment handle up to 100 characters, such as `Zelle: me@music.com`, `PayPal: @myband`, or `Venmo: @studio`.
- **`tipQrData`:** Optional custom uploaded QR image as a compact PNG, JPEG, or WebP base64 data URL (`data:image/(png|jpeg|webp);base64,...`, max ~130 KB; SVG and HTML payloads are blocked).

When `tipQrData` is empty, Shiosaki Keys renders a crisp scannable ISO/IEC 18004 QR code offline in the browser from your `tipUrl` or `tipHandle`. External payment links and QR codes hide on iOS App Store builds for Apple 3.1.1 compliance.

---

## Step 5: Publish Free to Autopilot Boards, Collections, Teacher Studios, and Live Jam

### A. Autopilot Boards (`POST /artist/songs/free-prebaked`)

Boards (`piano`, `anime`, `pop`, `salsa`, `classic`, `b`, plus `all` for reading) keep up to **100 live tracks per board** (the oldest unbumped track archives when track 101 lands). Plays, boosts, and replies bump a track up to the **50-bump limit**.

```bash
python tools/publish_to_api.py \
  --pack ./harbor-sunrise.shiosakipack.json \
  --audio ./my-song.mp3 \
  --board piano \
  --rights-origin original \
  --signer "Your Legal Name" \
  --tip-url "https://paypal.me/yourband"
```

Add `--anonymous --tripcode-pass "secret"` for an anonymous post with a deterministic 8-character SHA-256 `#tripcode` badge (`!Ab3xK9pQ`). The API returns a permanent `DAWG-S-XXXX` share code.

### B. Shareable Playlists (`DAWG-P-*`) and Albums (`DAWG-A-*`)

```bash
curl -X POST https://hub.instanthpi.ai/dawg-api/collections \
  -H "Content-Type: application/json" \
  -d '{
    "kind": "album",
    "title": "Beginner LUMI Etudes",
    "description": "Four slow two-hand pieces for week one",
    "artistHandle": "harbor_keys",
    "artistName": "Harbor Keys",
    "tipUrl": "https://ko-fi.com/harborkeys",
    "tipHandle": "Zelle: hello@harborkeys.com",
    "items": [
      { "shareCode": "DAWG-S-ABCD", "title": "Harbor Sunrise" }
    ]
  }'
```

### C. Free Teacher Studios (`POST /teachers`)

Teachers list their studio, attach playable browser mini-lessons, and link their own Calendly, Cal.com, Stripe, PayPal, or Zelle details with 0% platform cut:

```bash
curl -X POST https://hub.instanthpi.ai/dawg-api/teachers \
  -H "Content-Type: application/json" \
  -d '{
    "handle": "claire_piano",
    "studioName": "Claire Harbor Piano Studio",
    "headline": "First two-hand song in 30 minutes on LUMI or 61-key MIDI",
    "languages": ["English", "French"],
    "specialties": ["Pop Chords", "ROLI LUMI", "Sight Reading"],
    "levels": ["Beginner", "Intermediate"],
    "timezone": "America/Toronto",
    "rateText": "$45 / 45 min",
    "availabilityText": "Mon-Thu evenings",
    "bookingUrl": "https://cal.com/claire-piano",
    "tipUrl": "https://paypal.me/clairepiano",
    "tipHandle": "Zelle: claire@piano.example"
  }'
```

### D. Live Multiplayer LUMI Jam Rooms

Connect two players (split-hand co-op, duel, or free jam) via:

`wss://hub.instanthpi.ai/dawg-api/jam/ws?room=PIER42&peerId=p1&name=Maya&role=R&hasLumi=1&public=1&board=piano&mode=coop_split&title=Split%20Hand%20Jam`

---

## Step 6: Self-Host Forever at $0.00/Month

### GitHub Pages (Included Workflow)

1. Fork `https://github.com/carlosfalai/shiosaki-keys-open-engine`.
2. Open **Settings -> Pages** and set Source to **GitHub Actions**.
3. Push to `main`. `.github/workflows/pages.yml` builds `dist/` and deploys to `https://<your-username>.github.io/shiosaki-keys-open-engine/` for $0/month.

### Cloudflare Pages

1. Connect your fork in Cloudflare Pages.
2. Build command: `npm run build`
3. Output directory: `dist`
4. Deploy at $0/month.
