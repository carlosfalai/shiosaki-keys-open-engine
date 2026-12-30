# Shiosaki Keys Open Engine

**100% Free Open-Source Browser Piano and ROLI LUMI Engine. Run Independently Forever at $0.**

Shiosaki Keys Open Engine is a completely free, MIT-licensed browser piano and ROLI LUMI rhythm engine with zero upload fees, zero paid doors, and 0% platform cut. Anyone can fork this repository, wire original or pre-1931 public-domain songs and lyrics into 5-tier LUMI piano charts in one click, host public GitHub albums discoverable right inside the app, attach their own PayPal/Zelle/Venmo QR code directly for fans, jam live with other players over WebSocket/WebRTC, send followed-artist release alerts, and self-host permanently on GitHub Pages or Cloudflare Pages at $0/month.

## License and Full Commercial Rights (MIT)

This engine is released under the [MIT License](./LICENSE). Everyone has full rights under the MIT License to fork, modify, self-host, create original music and interactive piano lessons with this engine, and sell their own creations commercially while keeping 100% of what they earn.

- **Your own self-hosted copy or Teacher Studio:** Songs and lessons you keep or sell on your own self-hosted instance or Teacher Studio belong 100% to you.
- **Voluntary public drops:** Only songs you voluntarily post into the free public Shiosaki Vault or Autopilot Boards release open sharing rights so everyone can play and download them for free.

## Highlights

- **100% Free Creator Platform:** Zero upload fees, zero paywalls, zero subscriptions, and zero money flowing through the platform.
- **1-Click Zero-Sweat AI Song and Lyrics Auto-Wiring:** Drop audio plus plain, LRC, or bilingual lyrics to generate 5-tier LUMI 48-key piano charts (T1 Song Chords through T5 Master), word-synced lyrics, and Catchiest Hook loops right in the browser or via Python CLI.
- **In-Game GitHub Song and Album Search (`topic:shiosaki-keys-songs`):** Streams the full 172-song public library (led by 40 **Shiosaki Pet** tracks) from `carlosfalai/shiosaki-song-vault` and discovers any community GitHub repo tagged `shiosaki-keys-songs` containing a `shiosaki-album.json` (`shiosaki-keys-album-v1`) manifest for 1-click offline saving.
- **Direct Peer-to-Peer PayPal / Zelle / Venmo QR Codes:** Pure-JS offline ISO/IEC 18004 SVG QR generator plus optional custom PNG/JPEG/WebP QR upload so musicians and teachers get paid 100% directly (0% cut, zero platform oversight, auto-hidden on iOS App Store builds).
- **Followed-Artist Release Alerts (`Releases` Bell):** Fans who follow a musician or pin a GitHub album receive instant alerts whenever a new song, piano solo, or public-domain arrangement drops, playable in 1 click on LUMI Keys.
- **Autopilot Music Boards, Teacher Studios, and Live Multiplayer LUMI Jam:** Rolling 100-cap boards (`/piano/`, `/anime/`, `/pop/`, `/salsa/`, `/classic/`, `/b/`), free Teacher Studio lesson hosting with direct booking links, and split-hand or duel live jam rooms.

## Companion Repos and Documentation

- **Public $0 Song Vault (172 Streaming Tracks + Shiosaki Pet):** https://github.com/carlosfalai/shiosaki-song-vault
- **AI Operator Manual ("Give This to Any AI to Run at $0"):** [docs/AI_OPERATOR_MANUAL.md](./docs/AI_OPERATOR_MANUAL.md)
- **REST and WebSocket API Reference:** [docs/API_REFERENCE.md](./docs/API_REFERENCE.md)
- **Machine-Readable OpenAPI 3.1.0 Spec:** [docs/openapi.json](./docs/openapi.json)
- **Teacher and Musician Outreach Kit:** [docs/OUTREACH_KIT.md](./docs/OUTREACH_KIT.md)

## Quick Start (Local Run)

Requires Node.js 20+ (and Python 3.9+ for the zero-dependency CLI compilers).

```bash
git clone https://github.com/carlosfalai/shiosaki-keys-open-engine.git
cd shiosaki-keys-open-engine
npm install
npm test
npm run dev
```

Open `http://127.0.0.1:5177/` in Chrome or Edge (WebMIDI works natively for ROLI LUMI and standard USB MIDI keyboards).

## Permanent $0 Self-Hosting

### Option 1: GitHub Pages (1-Click Fork Deploy)
1. Fork this repository on GitHub.
2. Open **Settings -> Pages** and set **Source** to **GitHub Actions**.
3. Push any commit to `main` (or run the workflow manually). `.github/workflows/pages.yml` tests, builds `dist/`, and publishes your permanent site at `https://<your-user>.github.io/<repo>/`.

### Option 2: Cloudflare Pages ($0 Free Tier)
1. Connect your fork in Cloudflare Pages.
2. Set **Build command** to `npm run build` and **Build output directory** to `dist`.
3. Optionally point `VITE_SHIOSAKI_API_BASE` and `VITE_SHIOSAKI_JAM_WS` at your own backend worker.
4. Deploy. Static assets and charts serve globally at $0/month.

## Host Your Own Discoverable GitHub Album ($0)

1. Create any public GitHub repo containing your original or pre-1931 audio, 5-tier charts, covers, and a `shiosaki-album.json` manifest (`format: "shiosaki-keys-album-v1"`).
2. Add the GitHub repository topic **`shiosaki-keys-songs`**.
3. Players can now search your album by name or paste `your-user/your-repo` inside Shiosaki Keys to stream, play on LUMI, save offline, and scan your direct PayPal/Zelle QR code.

## Compile and Publish Songs at $0 (Pure Stdlib Python CLIs)

Both tools under `tools/` use Python 3.9+ standard library only (zero `pip install` needed).

```bash
# 1. Compile audio + lyrics into a portable 5-tier LUMI pack
python tools/compile_song_pack.py \
  --audio ./my-song.wav \
  --title "Harbor Twilight" \
  --artist "Your Name" \
  --bpm 108 \
  --key "C major" \
  --chords "C,G,Am,F" \
  --lyrics ./my-lyrics.lrc \
  --out ./harbor-twilight.shiosakipack.json

# 2. Dry-run validate (remove --dry-run to publish live for $0)
python tools/publish_to_api.py \
  --pack ./harbor-twilight.shiosakipack.json \
  --audio ./my-song.wav \
  --board piano \
  --anonymous \
  --tripcode-pass "my-secret" \
  --rights-origin original \
  --signer "Your Full Legal Name" \
  --tip-url "https://ko-fi.com/yourhandle" \
  --dry-run
```

## Repository Layout

- `src/audio/` — WebAudio piano sampler, metronome, and mic listener
- `src/coach/` — Real-time press study coach, hand metrics, and timing analysis
- `src/creator/` — Browser $0 pre-baker, community/vault API client, offline ISO/IEC 18004 QR SVG encoder (`qrCodeSvg.js`), in-game GitHub song/album search (`githubCatalogSearch.js`), and IndexedDB offline DLC vault (`offlineVault.js`)
- `src/game/` — Play engine, 5-tier chart playback, progression, setlists, and Believe Academy lessons
- `src/jam/` — Live multiplayer LUMI jam client (WebSocket + WebRTC DataChannel)
- `src/midi/` — Dual 48-key ROLI LUMI rainbow LED bridge and WebMIDI key mapper
- `src/ui/` & `src/styles/` — Waterfall stage, Song Wheel, Song Fiche, Live Jam Room, Teacher Studios, Results Coach, Release Notifications, and 100% Free Creator Studio UI
- `tools/` — Standalone `$0` song compiler (`compile_song_pack.py`) and publisher (`publish_to_api.py`)
- `docs/` — AI Operator Manual, API Reference, OpenAPI 3.1.0 spec, and Outreach Kit
- `public/data/catalog.sample.json` — Clean pre-1931 public-domain starter templates (zero copyrighted audio or artwork)
