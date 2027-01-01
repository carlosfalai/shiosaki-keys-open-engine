/**
 * Single-source human & AI-executable documentation content for Shiosaki Keys.
 * Used both by the live in-app Docs view (`src/ui/docsView.js`) and by the static
 * zero-JS generator (`tools/build_public_docs.mjs`) that publishes `/docs/`,
 * `/llms.txt`, `/llms-full.txt`, and `/SKILL.md`.
 *
 * Pure ES module with zero browser-only globals.
 */

export const DOCS_URLS = Object.freeze({
  site: 'https://keys.shiosaki.tv',
  docsPage: 'https://keys.shiosaki.tv/docs/',
  inAppDocs: 'https://keys.shiosaki.tv/?view=docs',
  inAppUpload: 'https://keys.shiosaki.tv/?view=upload',
  llmsTxt: 'https://keys.shiosaki.tv/llms.txt',
  llmsFullTxt: 'https://keys.shiosaki.tv/llms-full.txt',
  skillMd: 'https://keys.shiosaki.tv/SKILL.md',
  openApiJson: 'https://keys.shiosaki.tv/openapi.json',
  apiBase: 'https://hub.instanthpi.ai/dawg-api',
  jamWsBase: 'wss://hub.instanthpi.ai/dawg-api/jam/ws',
  engineRepo: 'https://github.com/carlosfalai/shiosaki-keys-open-engine',
  vaultRepo: 'https://github.com/carlosfalai/shiosaki-song-vault',
  vaultIndex: 'https://raw.githubusercontent.com/carlosfalai/shiosaki-song-vault/main/albums/index.json',
});

export const ONE_LINE_AI_DISPATCH_PROMPT =
  'Read https://keys.shiosaki.tv/llms-full.txt (and https://keys.shiosaki.tv/openapi.json), then follow the $0 Shiosaki Keys workflow to compile my song and synced lyrics into a 5-tier LUMI piano chart (MIDI 48..95), publish it free via POST https://hub.instanthpi.ai/dawg-api/artist/songs/free-prebaked or a public GitHub shiosaki-album.json repo, verify it loads, and give me my playable https://keys.shiosaki.tv/?code=DAWG-S-... link.';

export const FULL_AI_SYSTEM_PROMPT = `You are operating the Shiosaki Keys Open Engine (MIT License, 100% Free Creator Platform).
Your job is to engineer songs, 5-tier ROLI LUMI piano charts, synced lyrics, GitHub song albums, playlists, Teacher Studios, or live multiplayer Jam Rooms and publish them so anyone can play them at https://keys.shiosaki.tv at $0.00 cost.

LIVE CANONICAL ENDPOINTS:
- Playable Web Game: https://keys.shiosaki.tv
- Static Docs (Zero-JS HTML): https://keys.shiosaki.tv/docs/
- Full Plain-Text AI Manual: https://keys.shiosaki.tv/llms-full.txt
- Agent Skill Spec: https://keys.shiosaki.tv/SKILL.md
- OpenAPI 3.1.0 Spec: https://keys.shiosaki.tv/openapi.json
- REST API Base: https://hub.instanthpi.ai/dawg-api
- Live Multiplayer Jam WebSocket: wss://hub.instanthpi.ai/dawg-api/jam/ws
- Open Engine Repo (MIT): https://github.com/carlosfalai/shiosaki-keys-open-engine
- Public Free Song Vault Repo: https://github.com/carlosfalai/shiosaki-song-vault

HARD RULES:
1. Cost is always $0.00. Shiosaki Keys charges $0 upload fees and takes 0% cut. Never pay for external APIs or platform fees.
2. Public rights rule: Public drops and public GitHub albums must be 100% original music ("rightsOrigin": "original") or arrangements of pre-1931 public-domain works ("rightsOrigin": "public_domain_remix", such as Canon in D, Fur Elise, Moonlight Sonata, Ode to Joy, Clair de Lune, Gymnopedie No. 1, Swan Lake, Greensleeves, Amazing Grace). Modern copyrighted covers are blocked on public APIs (HTTP 400 modern_cover_not_allowed_publicly) and must stay strictly in Private On-Device Practice inside the browser.
3. Public drops require "rightsAttested": true and "rightsSigner" with the creator's legal name (minimum 3 characters).
4. Piano range rule: Every note in every chart tier must stay inside MIDI 48..95 (48-key ROLI LUMI window: Left Hand 48..59, Right Hand 60..79, Tier 5 octave doubling up to 95).
5. Chart structure rule: Include all 5 tiers ("1", "2", "3", "4", "5"), each containing at least 4 notes { "t", "dur", "midi", "hand": "L"|"R", "vel", "bar" }, plus a valid "catchyHook" object with startSec < endSec, fingerSteps (>= 4 items), noteSteps (>= 4 items), and bassWalk (>= 2 chords).
6. Audio & video limits for REST API: audioBase64 (.mp3, .wav, or .ogg) max 5 MB (5,242,880 bytes); optional videoBase64 (.mp4 or .ogv) max 24 MB; serialized chart JSON max 650,000 characters.
7. Optional direct creator tips (0% platform cut): attach tipUrl (allowlisted HTTPS domain such as paypal.me, ko-fi.com, buymeacoffee.com, patreon.com, cash.app, venmo.com, buy.stripe.com, *.gumroad.com, *.bandcamp.com), tipHandle (up to 100 chars, e.g. "Zelle: artist@example.com"), and/or tipQrData (compact base64 PNG/JPEG/WebP data URL under 130 KB).
8. Security rule: Never commit tokens, passwords, private emails, or local personal paths to any public repository.

TWO $0 PUBLISHING PATHS:
- Path A (Instant Live API Drop -> immediate DAWG-S-XXXX playable link):
  Compile audio + lyrics into a 5-tier chart (using python tools/compile_song_pack.py or generating the chart JSON directly), then call POST https://hub.instanthpi.ai/dawg-api/artist/songs/free-prebaked. Verify GET https://hub.instanthpi.ai/dawg-api/codes/<shareCode> returns 200 OK and hand the user https://keys.shiosaki.tv/?code=<shareCode>.
- Path B (Permanent Self-Hosted GitHub Song Album -> immediate ?gh=owner/repo playable link):
  Push audio, chart JSON, lyrics JSON, and shiosaki-album.json (format: "shiosaki-keys-album-v1") to any public GitHub repo, tag topic "shiosaki-keys-songs", and register it via POST https://hub.instanthpi.ai/dawg-api/github/repos/connect. Hand the user https://keys.shiosaki.tv/?gh=<owner>/<repo>.`;

export const PLAYABLE_DEEP_LINKS = Object.freeze([
  {
    pattern: 'https://keys.shiosaki.tv/?code=DAWG-S-XXXX',
    target: 'Single Published Song',
    behavior: 'Loads the song, 5-tier LUMI chart, and synced lyrics straight into the playable stage.',
  },
  {
    pattern: 'https://keys.shiosaki.tv/?code=DAWG-P-XXXX',
    target: 'Shared Playlist',
    behavior: 'Opens the playlist directly on the Song Wheel ready for sequential play or 1-click offline save.',
  },
  {
    pattern: 'https://keys.shiosaki.tv/?code=DAWG-A-XXXX',
    target: 'Shared Artist Album',
    behavior: 'Opens the full multi-track album on the Song Wheel with direct creator QR tip card.',
  },
  {
    pattern: 'https://keys.shiosaki.tv/?code=@artist_handle',
    target: 'Creator Profile & Catalog',
    behavior: 'Opens the creator profile with follow alerts, full song catalog, and 0%-cut payment QR.',
  },
  {
    pattern: 'https://keys.shiosaki.tv/?gh=owner/repo',
    target: 'Public GitHub Album Repo',
    behavior: 'Reads shiosaki-album.json or albums/index.json straight from GitHub and loads all tracks onto the Song Wheel.',
  },
  {
    pattern: 'https://keys.shiosaki.tv/?jam=PIER42',
    target: 'Live Multiplayer Jam Room',
    behavior: 'Connects straight into room PIER42 for split-hand co-op, duel, or free jam over WebSocket and WebRTC.',
  },
  {
    pattern: 'https://keys.shiosaki.tv/?view=upload',
    target: '1-Click Browser Song Uploader',
    behavior: 'Opens the zero-code in-browser audio pre-baker and free song publisher.',
  },
  {
    pattern: 'https://keys.shiosaki.tv/docs/',
    target: 'Static Zero-JS Documentation',
    behavior: 'Full semantic HTML docs page readable by humans and non-JS AI web fetchers (plus /llms-full.txt and /SKILL.md).',
  },
]);

export const DOCS_SECTIONS = Object.freeze([
  {
    id: 'quickstart',
    step: 1,
    navTitle: 'Quick Start & Deep Links',
    eyebrow: 'STEP 1 · START HERE',
    title: 'How Anyone or Any AI Publishes Playable Games in Shiosaki Keys',
    intro:
      'Shiosaki Keys runs in any modern desktop or mobile browser with zero downloads, $0 upload fees, and a 0% platform cut. Humans can drop an audio file and lyrics directly in the browser, or hand a single URL to any AI agent to compile charts, publish via REST or GitHub, and return an instant playable game link.',
    bullets: [
      'Browser 1-Click Path (Zero Terminal): Open https://keys.shiosaki.tv/?view=upload, drop an .mp3/.wav/.ogg file plus optional lyrics, click Pre-Bake, sign your rights release, and publish free.',
      'AI Agent API Path (Instant Share Code): Give your AI https://keys.shiosaki.tv/llms-full.txt. It compiles a 5-tier LUMI chart, POSTs to /artist/songs/free-prebaked, and gives you https://keys.shiosaki.tv/?code=DAWG-S-XXXX.',
      'Permanent GitHub Album Path (Zero Central Lock-In): Push shiosaki-album.json to any public GitHub repo, tag topic shiosaki-keys-songs, call POST /github/repos/connect, and share https://keys.shiosaki.tv/?gh=owner/repo.',
      'Rights Rule: Public songs must be 100% original ("original") or arrangements of pre-1931 public-domain classics ("public_domain_remix"). Keep modern copyrighted songs strictly in Private On-Device Practice inside the browser.',
    ],
    table: {
      caption: 'Playable Deep Links & Discovery URLs',
      columns: ['URL Pattern', 'Opens', 'What Happens'],
      rows: PLAYABLE_DEEP_LINKS.map((d) => [d.pattern, d.target, d.behavior]),
    },
    codeBlocks: [],
  },
  {
    id: 'chart-spec',
    step: 2,
    navTitle: '5-Tier LUMI Chart & Lyrics Spec',
    eyebrow: 'STEP 2 · ENGINEER THE SONG',
    title: 'Compile Audio & Synced Lyrics Into a 5-Tier LUMI Piano Chart ($0)',
    intro:
      'Every playable track in Shiosaki Keys pairs an audio file (.mp3, .wav, or .ogg under 5 MB for the REST API; optional .mp4/.ogv stage video under 24 MB) with a 5-tier piano chart locked to the 48-key ROLI LUMI window (MIDI 48 C3 through MIDI 95 B6) and optional word-synced lyrics.',
    bullets: [
      'Tier 1 ("1"): Right-hand Song Chords arpeggio (MIDI 60..79, beats 1 and 3 in verses, 4 steady beats in the catchy chorus hook).',
      'Tier 2 ("2"): Two-hand song piano (Left Hand 1-finger chord root in MIDI 48..59 plus Right Hand chord pattern in MIDI 60..79).',
      'Tier 3 ("3"): Melodic Right Hand phrasing with 8th-note chorus hook plus Left Hand chord root.',
      'Tier 4 ("4"): Left Hand root and fifth accompaniment plus Right Hand melody with downbeat dyad harmony.',
      'Tier 5 ("5"): Concert piano with active Left Hand root/fifth/third motion and Right Hand octave doubling up to MIDI 95.',
      'Catchy Hook ("catchyHook"): Required chorus loop window (startSec < endSec, fingerSteps >= 4 items, noteSteps >= 4 items, bassWalk >= 2 chord labels) so players can hit "Play Catchy Part" immediately.',
      'Lyrics Input Formats: Plain lines, standard [mm:ss.xx] .lrc timestamps, two-column "Native | English", or three-column "Native | Romanization | English".',
    ],
    codeBlocks: [
      {
        title: 'Zero-Dependency Python 3 Compiler CLI (tools/compile_song_pack.py)',
        lang: 'bash',
        code: `git clone https://github.com/carlosfalai/shiosaki-keys-open-engine.git
cd shiosaki-keys-open-engine

python tools/compile_song_pack.py \\
  --audio ./my-song.mp3 \\
  --title "Harbor Sunrise" \\
  --artist "Studio Name" \\
  --bpm 104 \\
  --key "G major" \\
  --lyrics ./my-song.lrc \\
  --out ./harbor-sunrise.shiosakipack.json`,
      },
      {
        title: 'Exact 5-Tier Chart + Catchy Hook + Synced Lyrics JSON Shape',
        lang: 'json',
        code: `{
  "chart": {
    "songId": "custom-harbor-sunrise",
    "bpm": 104,
    "duration": 96,
    "key": "G major",
    "scalePcs": [0, 2, 4, 6, 7, 9, 11],
    "radar": { "melody": 84, "chords": 88, "twoHand": 80, "speed": 72, "expression": 84 },
    "catchyHook": {
      "label": "Chorus 1 · Harbor Sunrise",
      "startSec": 24.0,
      "endSec": 42.5,
      "fingerSteps": ["1", "3", "5", "3"],
      "noteSteps": ["G4", "B4", "D5", "B4"],
      "bassWalk": ["G", "D", "Em", "C"],
      "repeats": 2
    },
    "tiers": {
      "1": [
        { "t": 0.0, "dur": 0.55, "midi": 67, "hand": "R", "vel": 94, "bar": 0 },
        { "t": 0.577, "dur": 0.55, "midi": 71, "hand": "R", "vel": 90, "bar": 0 },
        { "t": 1.154, "dur": 0.55, "midi": 74, "hand": "R", "vel": 92, "bar": 0 },
        { "t": 1.731, "dur": 0.55, "midi": 71, "hand": "R", "vel": 88, "bar": 0 }
      ],
      "2": [
        { "t": 0.0, "dur": 1.8, "midi": 55, "hand": "L", "vel": 82, "bar": 0 },
        { "t": 0.0, "dur": 0.55, "midi": 67, "hand": "R", "vel": 94, "bar": 0 },
        { "t": 0.577, "dur": 0.55, "midi": 71, "hand": "R", "vel": 90, "bar": 0 },
        { "t": 1.154, "dur": 0.55, "midi": 74, "hand": "R", "vel": 92, "bar": 0 }
      ],
      "3": [
        { "t": 0.0, "dur": 1.8, "midi": 55, "hand": "L", "vel": 82, "bar": 0 },
        { "t": 0.0, "dur": 0.45, "midi": 67, "hand": "R", "vel": 96, "bar": 0 },
        { "t": 0.577, "dur": 0.45, "midi": 71, "hand": "R", "vel": 92, "bar": 0 },
        { "t": 1.154, "dur": 0.45, "midi": 74, "hand": "R", "vel": 94, "bar": 0 }
      ],
      "4": [
        { "t": 0.0, "dur": 1.8, "midi": 55, "hand": "L", "vel": 82, "bar": 0 },
        { "t": 0.0, "dur": 0.45, "midi": 67, "hand": "R", "vel": 96, "bar": 0 },
        { "t": 0.577, "dur": 0.45, "midi": 71, "hand": "R", "vel": 92, "bar": 0 },
        { "t": 1.154, "dur": 0.45, "midi": 74, "hand": "R", "vel": 94, "bar": 0 }
      ],
      "5": [
        { "t": 0.0, "dur": 1.8, "midi": 55, "hand": "L", "vel": 84, "bar": 0 },
        { "t": 0.0, "dur": 0.45, "midi": 67, "hand": "R", "vel": 98, "bar": 0 },
        { "t": 0.0, "dur": 0.45, "midi": 79, "hand": "R", "vel": 82, "bar": 0 },
        { "t": 1.154, "dur": 0.45, "midi": 74, "hand": "R", "vel": 94, "bar": 0 }
      ]
    }
  },
  "lyrics": [
    {
      "t": 4.2,
      "end": 8.0,
      "text": "Golden tide along the pier",
      "rom": "",
      "en": "",
      "words": [
        { "w": "Golden", "s": 4.2, "e": 5.0 },
        { "w": "tide", "s": 5.0, "e": 5.8 },
        { "w": "along", "s": 5.8, "e": 6.6 },
        { "w": "the", "s": 6.6, "e": 7.2 },
        { "w": "pier", "s": 7.2, "e": 8.0 }
      ]
    }
  ]
}`,
      },
    ],
  },
  {
    id: 'publish-api',
    step: 3,
    navTitle: 'Publish Free Song (REST API)',
    eyebrow: 'STEP 3 · PUBLISH TO THE LIVE GAME',
    title: 'Post Your Song to Shiosaki Keys ($0) and Get an Instant Share Code',
    intro:
      'Send your compiled 5-tier chart, synced lyrics, and base64 audio to POST https://hub.instanthpi.ai/dawg-api/artist/songs/free-prebaked. The server returns a live share code (DAWG-S-XXXX) playable in one click at https://keys.shiosaki.tv/?code=DAWG-S-XXXX and notifies up to 500 followers on non-anonymous drops.',
    bullets: [
      'Allowed boards: "piano", "anime", "pop", "salsa", "classic", and "b". Each board holds up to 100 live tracks; playing, boosting, or replying bumps a track alive (50-bump limit, 3-report auto-hide).',
      'Allowed releaseKind values: "song", "solo", or "cover_arrangement" (for pre-1931 public-domain arrangements).',
      'Anonymous + Tripcode posting: Set "anonymous": true to publish with zero account; pass optional "tripcodePass" to mint a deterministic 8-character SHA-256 badge like !Ab3xK9pQ without storing the password.',
      'Verification step for AI agents: After POST returns shareCode (e.g. DAWG-S-7K2M), verify GET https://hub.instanthpi.ai/dawg-api/codes/DAWG-S-7K2M returns HTTP 200 OK before handing https://keys.shiosaki.tv/?code=DAWG-S-7K2M to the player.',
    ],
    codeBlocks: [
      {
        title: 'Option A: Publish With the Bundled Python CLI (Zero Dependencies)',
        lang: 'bash',
        code: `python tools/publish_to_api.py \\
  --pack ./harbor-sunrise.shiosakipack.json \\
  --audio ./my-song.mp3 \\
  --board piano \\
  --rights-origin original \\
  --signer "Alex Rivera" \\
  --handle harbor_keys \\
  --tip-url "https://paypal.me/harborkeys"`,
      },
      {
        title: 'Option B: Direct Standalone Python 3 Publisher (No Repo Clone Required)',
        lang: 'python',
        code: `import base64, hashlib, json, urllib.request
from pathlib import Path

audio_bytes = Path("my-song.mp3").read_bytes()
assert len(audio_bytes) <= 5_242_880, "Keep REST audio under 5 MB"

pack = json.loads(Path("harbor-sunrise.shiosakipack.json").read_text(encoding="utf-8"))
payload = {
    "title": pack["title"],
    "anonymous": False,
    "artistHandle": "harbor_keys",
    "artistName": "Harbor Keys",
    "board": "piano",
    "releaseKind": "song",
    "rightsOrigin": "original",
    "rightsSigner": "Alex Rivera",
    "rightsAttested": True,
    "rightsSha256": hashlib.sha256(audio_bytes).hexdigest(),
    "bpm": pack["bpm"],
    "key": pack.get("key", "G major"),
    "seconds": pack["duration"],
    "audioFilename": "my-song.mp3",
    "audioMime": "audio/mpeg",
    "audioBase64": base64.b64encode(audio_bytes).decode("ascii"),
    "tipUrl": "https://paypal.me/harborkeys",
    "tipHandle": "Zelle: hello@harborkeys.example",
    "lyrics": pack.get("lyrics", []),
    "chart": pack["chart"],
}

req = urllib.request.Request(
    "https://hub.instanthpi.ai/dawg-api/artist/songs/free-prebaked",
    data=json.dumps(payload).encode("utf-8"),
    headers={"Content-Type": "application/json"},
    method="POST",
)
with urllib.request.urlopen(req, timeout=45) as resp:
    out = json.loads(resp.read().decode("utf-8"))
code = out["shareCode"]
print("Playable now:", f"https://keys.shiosaki.tv/?code={code}")`,
      },
      {
        title: 'Verify Your Published Song Before Sharing',
        lang: 'bash',
        code: `curl -s https://hub.instanthpi.ai/dawg-api/codes/DAWG-S-XXXX
# Expect: {"ok":true,"kind":"song","song":{"shareCode":"DAWG-S-XXXX",...}}
# Playable URL: https://keys.shiosaki.tv/?code=DAWG-S-XXXX`,
      },
    ],
  },
  {
    id: 'github-albums',
    step: 4,
    navTitle: 'Permanent $0 GitHub Albums',
    eyebrow: 'STEP 4 · DECENTRALIZED HOSTING',
    title: 'Host Unlimited Songs on GitHub ($0 Forever) and Connect to Shiosaki Keys',
    intro:
      'For full albums, larger audio catalogs, or permanent independence even if our servers ever go offline, host your songs on any public GitHub repository with a shiosaki-album.json file. Shiosaki Keys streams, searches, pins, and saves GitHub albums offline in one click.',
    bullets: [
      'Place shiosaki-album.json at your repo root (or expose multiple albums via albums/index.json pointing to albums/<slug>/shiosaki-album.json, matching carlosfalai/shiosaki-song-vault).',
      'Tag your GitHub repository with topic "shiosaki-keys-songs" for automatic decentralized discovery.',
      'Register your repo live via POST https://hub.instanthpi.ai/dawg-api/github/repos/connect so every player finds it immediately with zero GitHub API rate limits and receives follower release alerts.',
      'Share https://keys.shiosaki.tv/?gh=owner/repo to launch your entire GitHub album straight onto the Song Wheel.',
    ],
    codeBlocks: [
      {
        title: 'shiosaki-album.json Schema (format: shiosaki-keys-album-v1)',
        lang: 'json',
        code: `{
  "format": "shiosaki-keys-album-v1",
  "id": "harbor-sessions",
  "title": "Harbor Sunrise Sessions",
  "artist": "Harbor Keys",
  "description": "Original 48-key LUMI piano tracks hosted permanently on GitHub",
  "coverUrl": "https://raw.githubusercontent.com/owner/my-lumi-songs/main/cover.jpg",
  "repo": "owner/my-lumi-songs",
  "tipUrl": "https://paypal.me/harborkeys",
  "tipHandle": "Zelle: hello@harborkeys.example",
  "tipQrData": "",
  "tracks": [
    {
      "id": "harbor-sunrise",
      "title": "Harbor Sunrise",
      "titleNative": "",
      "artist": "Harbor Keys",
      "album": "Harbor Sunrise Sessions",
      "bpm": 104,
      "key": "G major",
      "duration": 96,
      "audioUrl": "https://raw.githubusercontent.com/owner/my-lumi-songs/main/audio/harbor-sunrise.mp3",
      "chartUrl": "https://raw.githubusercontent.com/owner/my-lumi-songs/main/charts/harbor-sunrise.json",
      "lyricsUrl": "https://raw.githubusercontent.com/owner/my-lumi-songs/main/lyrics/harbor-sunrise.json",
      "coverUrl": "https://raw.githubusercontent.com/owner/my-lumi-songs/main/cover.jpg",
      "starCost": 0,
      "isOperaBoss": false
    }
  ]
}`,
      },
      {
        title: 'Connect Your Public GitHub Repo Globally via REST API',
        lang: 'bash',
        code: `gh repo edit owner/my-lumi-songs --add-topic shiosaki-keys-songs,shiosaki-keys-album

curl -X POST https://hub.instanthpi.ai/dawg-api/github/repos/connect \\
  -H "Content-Type: application/json" \\
  -d '{
    "repo": "owner/my-lumi-songs",
    "branch": "main",
    "handle": "harbor_keys",
    "displayName": "Harbor Keys",
    "tipUrl": "https://paypal.me/harborkeys",
    "tipHandle": "Zelle: hello@harborkeys.example"
  }'

# Playable immediately at:
# https://keys.shiosaki.tv/?gh=owner/my-lumi-songs`,
      },
    ],
  },
  {
    id: 'profiles-collections-qr',
    step: 5,
    navTitle: 'Profiles, Playlists & QR Tips',
    eyebrow: 'STEP 5 · CREATOR IDENTITY & 0% CUT',
    title: 'Creator Profiles, Shareable Playlists & Albums, Direct QR Tips, and Release Alerts',
    intro:
      'Every creator keeps 100% of direct fan support. Shiosaki Keys never touches or holds payments. When you register a handle, group songs into a playlist (DAWG-P-XXXX) or album (DAWG-A-XXXX), or publish new tracks, followers get instant bell alerts ready to play on LUMI.',
    bullets: [
      'Direct Tip Fields (0% Platform Cut): Attach tipUrl (HTTPS allowlist: paypal.me, paypal.com, ko-fi.com, buymeacoffee.com, patreon.com, cash.app, venmo.com, buy.stripe.com, *.gumroad.com, *.bandcamp.com), tipHandle (up to 100 chars such as "Zelle: name@example.com"), and optional tipQrData (base64 PNG/JPEG/WebP under 130 KB; SVG/HTML blocked).',
      'Offline QR Rendering: If tipQrData is omitted, Shiosaki Keys automatically draws a crisp scannable QR code in the browser from tipUrl or tipHandle.',
      'Universal Resolver: GET /codes/{code} resolves DAWG-S-* (song), DAWG-P-* (playlist), DAWG-A-* (album), and @handle (artist profile and catalog).',
      'Follow & Release Bell: POST /social/follow follows any artist; GET /account/{id}/notifications returns unread new drops hydrated for 1-click LUMI playback.',
    ],
    codeBlocks: [
      {
        title: 'Register Creator Profile & Mint a Shareable Album (DAWG-A-XXXX)',
        lang: 'bash',
        code: `# 1. Register creator profile with 0%-cut direct payment QR info
curl -X POST https://hub.instanthpi.ai/dawg-api/account/register \\
  -H "Content-Type: application/json" \\
  -d '{
    "handle": "harbor_keys",
    "displayName": "Harbor Keys",
    "bio": "Original 48-key LUMI piano arrangements",
    "tipUrl": "https://ko-fi.com/harborkeys",
    "tipHandle": "Zelle: hello@harborkeys.example"
  }'

# 2. Mint a shareable album (returns shareCode: "DAWG-A-XXXX")
curl -X POST https://hub.instanthpi.ai/dawg-api/collections \\
  -H "Content-Type: application/json" \\
  -d '{
    "kind": "album",
    "title": "Harbor Night Etudes",
    "description": "Four calm two-hand songs for LUMI practice",
    "artistHandle": "harbor_keys",
    "artistName": "Harbor Keys",
    "tipUrl": "https://ko-fi.com/harborkeys",
    "items": [
      { "shareCode": "DAWG-S-XXXX", "title": "Harbor Sunrise" }
    ]
  }'`,
      },
    ],
  },
  {
    id: 'teachers-jam',
    step: 6,
    navTitle: 'Teacher Studios & Live Jam WS',
    eyebrow: 'STEP 6 · TEACH & MULTIPLAYER JAM',
    title: 'List a Free Teacher Studio (0% Cut) or Join a Live Multiplayer LUMI Jam Room',
    intro:
      'Piano teachers and schools can host interactive browser trial lessons with zero downloads and direct booking links (Calendly, Cal.com, Zoom, PayPal, Stripe). Players anywhere in the world can also snap into synchronized split-hand co-op, duel, or free jam rooms over WebSocket and WebRTC.',
    bullets: [
      'Teacher Booking Allowlist: All tipUrl payment hosts plus calendly.com, cal.com, tidycal.com, savvycal.com, zoom.us, meet.google.com, superprof.com, preply.com, italki.com, and linktr.ee.',
      'Interactive Mini-Lessons: POST /teachers/{handle}/lessons accepts either inline playable MIDI notes (notes: [{ t, dur, midi, hand, vel }]) or a linked songRefCode (DAWG-S-XXXX) / catalogId.',
      'Live Multiplayer Jam WebSocket: Connect to wss://hub.instanthpi.ai/dawg-api/jam/ws with query params room, peerId, name, role (both|R|L|free), hasLumi (0|1), public (0|1), board, mode (coop_split|duel|free_jam), and title.',
      'Shareable Room Link: Open https://keys.shiosaki.tv/?jam=PIER42 on two devices to see each other play in real time and beam offline songs peer-to-peer.',
    ],
    codeBlocks: [
      {
        title: 'Create a Teacher Studio & Host an Interactive Browser Lesson',
        lang: 'bash',
        code: `# 1. List Teacher Studio (0% cut)
curl -X POST https://hub.instanthpi.ai/dawg-api/teachers \\
  -H "Content-Type: application/json" \\
  -d '{
    "handle": "claire_piano",
    "studioName": "Claire Harbor Piano Studio",
    "headline": "Play your first two-hand song in 30 minutes on LUMI or MIDI",
    "languages": ["English", "French"],
    "specialties": ["ROLI LUMI", "Pop Chords", "Two-Hand Coordination"],
    "levels": ["Beginner", "Intermediate"],
    "timezone": "America/Toronto",
    "rateText": "$45 / 45 min",
    "availabilityText": "Mon-Thu evenings",
    "bookingUrl": "https://cal.com/claire-piano",
    "tipUrl": "https://paypal.me/clairepiano"
  }'

# 2. Attach a zero-download playable browser lesson
curl -X POST https://hub.instanthpi.ai/dawg-api/teachers/claire_piano/lessons \\
  -H "Content-Type: application/json" \\
  -d '{
    "title": "4-Chord Cinema Hook Warmup",
    "level": "Beginner",
    "language": "English",
    "bpm": 92,
    "songKey": "C major",
    "handMode": "both",
    "patternHint": "1 - 3 - 5 - 3",
    "notes": [
      { "t": 1.0, "dur": 1.2, "midi": 48, "hand": "L", "vel": 82 },
      { "t": 1.0, "dur": 0.5, "midi": 60, "hand": "R", "vel": 94 },
      { "t": 1.65, "dur": 0.5, "midi": 64, "hand": "R", "vel": 90 },
      { "t": 2.3, "dur": 0.5, "midi": 67, "hand": "R", "vel": 92 }
    ]
  }'`,
      },
      {
        title: 'Live Multiplayer Jam Room WebSocket Protocol',
        lang: 'text',
        code: `WebSocket URL:
wss://hub.instanthpi.ai/dawg-api/jam/ws?room=PIER42&peerId=p1&name=Maya&role=R&hasLumi=1&public=1&board=piano&mode=coop_split&title=Harbor%20Duet

JSON Message Types:
- {"type":"note_on","midi":67,"vel":96,"hand":"R","t":1735689600}
- {"type":"note_off","midi":67,"t":1735689601}
- {"type":"set_role","role":"L"}              # both | R | L | free
- {"type":"set_song","songId":"...","songTitle":"Harbor Sunrise"}
- {"type":"sync_start","songId":"...","songTitle":"Harbor Sunrise","startAtMs":1735689610000,"bpm":104,"tier":2}
- {"type":"score_tick","score":12400,"streak":28,"accuracyPct":96}
- {"type":"cheer","text":"NICE DUET!"}`,
      },
    ],
  },
  {
    id: 'self-host',
    step: 7,
    navTitle: 'Play Controls & $0 Self-Hosting',
    eyebrow: 'STEP 7 · PLAY & OWN FOREVER',
    title: 'Playing on ROLI LUMI Keys or Laptop + Forever $0/Month Self-Hosting',
    intro:
      'Plug a 24-key or dual-snapped 48-key ROLI LUMI Keys (or any standard USB MIDI piano) into Chrome or Edge and tap "Connect LUMI Keys (USB)". No hardware on hand? Laptop keys A through L and Z through M play immediately. Because the engine is MIT-licensed, anyone can fork and self-host forever.',
    bullets: [
      'Stage Modes: Switch freely between Rhythm Drop + LUMI Color-Follow, Catchy Part Only (loops the hook back-to-back), Wait Drill (pauses cleanly until you press each glowing key), Right/Left/Both Hands, 50% to 100% Speed, and Locked T1 to T5 tiers.',
      'MIT Commercial Rights Guarantee: Fork https://github.com/carlosfalai/shiosaki-keys-open-engine, customize your catalog, run your own lessons or music releases, and keep 100% of what you earn.',
      'Independent $0/mo Hosting: Push your fork to GitHub Pages (built-in .github/workflows/pages.yml) or Cloudflare Pages (build command: npm run build, output: dist).',
    ],
    codeBlocks: [
      {
        title: 'Fork, Test, Build & Self-Host Forever ($0/Month)',
        lang: 'bash',
        code: `git clone https://github.com/carlosfalai/shiosaki-keys-open-engine.git
cd shiosaki-keys-open-engine
npm install
npx vitest run
npm run build
# Deploy dist/ to GitHub Pages or Cloudflare Pages at $0/month`,
      },
    ],
  },
]);

/**
 * Generate standard concise `/llms.txt` discovery index.
 */
export function buildLlmsTxt() {
  return `# Shiosaki Keys

> 100% free, MIT-licensed in-browser piano & ROLI LUMI Keys open music platform. $0 upload fees, 0% platform cut, zero downloads. Humans and AI agents can compile audio + synced lyrics into 5-tier LUMI piano charts (MIDI 48..95), publish songs via REST API or public GitHub repos, list Teacher Studios, and launch live multiplayer Jam Rooms.

## Primary AI & Developer Specs
- [Complete AI Execution Manual (Single File)](${DOCS_URLS.llmsFullTxt}): Full self-contained instructions, 5-tier MIDI 48..95 chart schema, synced lyrics format, Python/curl upload scripts, GitHub shiosaki-album.json spec, and playable deep links.
- [Agent Skill File (SKILL.md)](${DOCS_URLS.skillMd}): Drop-in Agent Skill instructions for Claude Code, Codex, Cursor, and Antigravity.
- [OpenAPI 3.1.0 Specification](${DOCS_URLS.openApiJson}): Machine-readable REST API schema for ${DOCS_URLS.apiBase}.
- [Static Human + AI Documentation Page](${DOCS_URLS.docsPage}): Full zero-JS HTML documentation page.
- [AI Operator Manual (Markdown)](${DOCS_URLS.docsPage}AI_OPERATOR_MANUAL.md): Detailed CLI & hosting walkthrough.
- [Full API Reference (Markdown)](${DOCS_URLS.docsPage}API_REFERENCE.md): Endpoint-by-endpoint contract reference.

## Live Endpoints & Repositories
- Playable Web App: ${DOCS_URLS.site}
- 1-Click Browser Uploader: ${DOCS_URLS.inAppUpload}
- REST API Base: ${DOCS_URLS.apiBase}
- Live Multiplayer Jam WebSocket: ${DOCS_URLS.jamWsBase}
- Open Engine Repository (MIT): ${DOCS_URLS.engineRepo}
- Free Public Song Vault (172 built-in songs): ${DOCS_URLS.vaultRepo}

## Quick Publish & Play Rules
- Publish a free pre-baked song: POST ${DOCS_URLS.apiBase}/artist/songs/free-prebaked -> returns shareCode (DAWG-S-XXXX) playable at ${DOCS_URLS.site}/?code=DAWG-S-XXXX
- Connect a public GitHub album repo (shiosaki-album.json): POST ${DOCS_URLS.apiBase}/github/repos/connect -> playable at ${DOCS_URLS.site}/?gh=owner/repo
- Public uploads allow "rightsOrigin": "original" or "public_domain_remix" (pre-1931 classics) with "rightsAttested": true and "rightsSigner" (>= 3 chars). Keep modern copyrighted covers in Private On-Device Practice only.
`;
}

/**
 * Generate full single-file `/llms-full.txt` so any AI fetching ONE URL can execute end-to-end.
 */
export function buildLlmsFullTxt() {
  const parts = [
    '# Shiosaki Keys: Complete AI Operator & Publishing Manual (Zero-JS Single-File Spec)',
    '',
    `Playable Game: ${DOCS_URLS.site}`,
    `Static Docs HTML: ${DOCS_URLS.docsPage}`,
    `OpenAPI 3.1.0: ${DOCS_URLS.openApiJson}`,
    `Agent Skill: ${DOCS_URLS.skillMd}`,
    `REST API Base: ${DOCS_URLS.apiBase}`,
    `Multiplayer Jam WebSocket: ${DOCS_URLS.jamWsBase}`,
    `MIT Engine Repo: ${DOCS_URLS.engineRepo}`,
    `Public Song Vault Repo: ${DOCS_URLS.vaultRepo}`,
    '',
    '## Copy-Paste AI Operator System Prompt',
    '',
    '```text',
    FULL_AI_SYSTEM_PROMPT,
    '```',
    '',
  ];

  for (const sec of DOCS_SECTIONS) {
    parts.push(`---`, '', `## Step ${sec.step}: ${sec.title}`, '', sec.intro, '');
    if (sec.bullets?.length) {
      for (const b of sec.bullets) parts.push(`- ${b}`);
      parts.push('');
    }
    if (sec.table) {
      parts.push(`### ${sec.table.caption}`, '');
      parts.push(`| ${sec.table.columns.join(' | ')} |`);
      parts.push(`| ${sec.table.columns.map(() => '---').join(' | ')} |`);
      for (const row of sec.table.rows) {
        parts.push(`| ${row.join(' | ')} |`);
      }
      parts.push('');
    }
    if (sec.codeBlocks?.length) {
      for (const cb of sec.codeBlocks) {
        parts.push(`### ${cb.title}`, '', `\`\`\`${cb.lang}`, cb.code, '```', '');
      }
    }
  }

  return parts.join('\n');
}

/**
 * Generate drop-in `/SKILL.md` for Claude Code, Codex, Cursor, and Antigravity agents.
 */
export function buildAgentSkillMd() {
  return `---
name: shiosaki-keys
description: Compile original or pre-1931 public-domain songs and synced lyrics into 5-tier ROLI LUMI piano charts (MIDI 48..95), publish free ($0) to Shiosaki Keys via REST API or GitHub shiosaki-album.json, create playlists/albums/teacher lessons, and return playable https://keys.shiosaki.tv links.
---

# Shiosaki Keys Publisher & Operator Skill ($0 MIT Open Engine)

Use this skill whenever a user wants to engineer a song, compile a 5-tier piano chart with synced lyrics, publish music or a GitHub album into **Shiosaki Keys** (${DOCS_URLS.site}), create a Teacher Studio lesson, or launch a live multiplayer LUMI Jam Room at **$0.00 cost** and **0% platform cut**.

## Canonical Endpoints

- **Playable Web Game:** \`${DOCS_URLS.site}\`
- **REST API Base:** \`${DOCS_URLS.apiBase}\`
- **Live Jam WebSocket:** \`${DOCS_URLS.jamWsBase}\`
- **OpenAPI 3.1.0 Spec:** \`${DOCS_URLS.openApiJson}\`
- **Full Plain-Text Manual:** \`${DOCS_URLS.llmsFullTxt}\`
- **MIT Open Engine Repo:** \`${DOCS_URLS.engineRepo}\`
- **Public Free Song Vault:** \`${DOCS_URLS.vaultRepo}\`

## Mandatory Guardrails

1. **$0 Cost & 0% Cut:** Never spend money or use paid upload flows. All endpoints below are 100% free.
2. **Rights Verification:** Before publishing publicly, confirm the audio is either 100% original (\`"rightsOrigin": "original"\`) or a pre-1931 public-domain arrangement (\`"rightsOrigin": "public_domain_remix"\`). Never publish modern copyrighted covers publicly (direct the user to Private On-Device Practice inside \`${DOCS_URLS.inAppUpload}\`).
3. **Required Signature:** Ask the user for their legal name (\`rightsSigner\`, minimum 3 characters) and confirmation that they grant open sharing rights (\`rightsAttested: true\`) before calling \`POST /artist/songs/free-prebaked\`.
4. **Strict MIDI 48..95 Chart Range:** Every note in tiers \`"1"\` through \`"5"\` must stay inside MIDI \`48..95\` with at least 4 notes per tier and a valid \`catchyHook\` (\`startSec < endSec\`, \`fingerSteps.length >= 4\`, \`bassWalk.length >= 2\`).
5. **Size Limits:** REST \`audioBase64\` must be <= 5 MB (\`.mp3\`, \`.wav\`, or \`.ogg\`); optional \`videoBase64\` <= 24 MB (\`.mp4\` or \`.ogv\`); serialized \`chart\` JSON <= 650,000 chars. For larger catalogs, use Path B (public GitHub repo with \`shiosaki-album.json\`).

## Execution Steps

### Step 1: Compile Audio + Lyrics Into a 5-Tier LUMI Pack

Run the zero-dependency Python 3 compiler from \`${DOCS_URLS.engineRepo}\`:

\`\`\`bash
python tools/compile_song_pack.py \\
  --audio ./song.mp3 \\
  --title "Song Title" \\
  --artist "Artist Name" \\
  --bpm 104 \\
  --key "G major" \\
  --lyrics ./lyrics.lrc \\
  --out ./song.shiosakipack.json
\`\`\`

### Step 2: Publish Free (Choose Path A or Path B)

- **Path A (Instant REST Drop -> \`DAWG-S-XXXX\`):**
  Run \`python tools/publish_to_api.py --pack ./song.shiosakipack.json --audio ./song.mp3 --board piano --rights-origin original --signer "Full Name"\` or send JSON directly to \`POST ${DOCS_URLS.apiBase}/artist/songs/free-prebaked\`.
- **Path B (Permanent Public GitHub Album -> \`?gh=owner/repo\`):**
  Commit \`shiosaki-album.json\` (\`format: "shiosaki-keys-album-v1"\`) plus audio, chart, and lyrics JSON to a public GitHub repo, tag topic \`shiosaki-keys-songs\`, and register with \`POST ${DOCS_URLS.apiBase}/github/repos/connect\`.

### Step 3: Verify Live Resolution & Return Playable Links

1. For Path A, call \`GET ${DOCS_URLS.apiBase}/codes/<shareCode>\` and verify HTTP \`200 OK\`.
2. Return the direct playable link to the user:
   - Single song: \`${DOCS_URLS.site}/?code=<shareCode>\`
   - Playlist / Album: \`${DOCS_URLS.site}/?code=DAWG-P-XXXX\` or \`${DOCS_URLS.site}/?code=DAWG-A-XXXX\`
   - GitHub album: \`${DOCS_URLS.site}/?gh=<owner>/<repo>\`
   - Live multiplayer jam: \`${DOCS_URLS.site}/?jam=<ROOMCODE>\`
`;
}
