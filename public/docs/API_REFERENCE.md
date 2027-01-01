# Shiosaki Keys & DAWG Open API Reference

Machine-readable specification: [`openapi.json`](./openapi.json) (OpenAPI 3.1.0).

## 100% Free Creator Platform

Shiosaki Keys charges **$0 upload fees** and takes a **0% platform cut**. Zero money flows through the platform. Creators and teachers receive 100% of tips and lesson bookings on their own links, handles, and QR codes.

## Base URLs

- **REST API:** `https://hub.instanthpi.ai/dawg-api`
- **Live Jam WebSocket:** `wss://hub.instanthpi.ai/dawg-api/jam/ws`
- **Official Public Song Vault (GitHub):** `https://github.com/carlosfalai/shiosaki-song-vault` (raw CDN `https://raw.githubusercontent.com/carlosfalai/shiosaki-song-vault/main/`)
- **Format:** JSON (`Content-Type: application/json`), CORS open (`*`), UTF-8.

## Global Limits and Policies

- **Audio upload (`audioBase64`):** `.mp3`, `.wav`, or `.ogg`, max **5 MB** (`5,242,880` bytes).
- **Video upload (`videoBase64`):** `.mp4` or `.ogv`, max **24 MB** (`25,165,824` bytes).
- **Chart JSON:** max **650,000** serialized characters; must include `tiers["1"]` (>= 4 notes) and `catchyHook`.
- **Rights:** Public uploads require `rightsAttested: true`, `rightsSigner` (>= 3 chars), and `rightsOrigin` set to `"original"` or `"public_domain_remix"`. `"modern_cover"` returns `400 modern_cover_not_allowed_publicly`.
- **Content filter:** Clean tracks, display names, handles, board replies, tip handles, and teacher studios run through a profanity/safety check (`400 content_policy`).
- **Auto-hide moderation:** Any community song reaching `3` unique reports (`POST /artist/songs/{id}/report`) switches to `status: "hidden"`.

## Direct Peer-to-Peer Creator Tips and QR Codes (0% Platform Cut)

Every profile, song drop, collection, GitHub album manifest, and Teacher Studio accepts three optional peer-to-peer payment fields with zero platform custody or oversight (hidden on iOS App Store builds for Apple 3.1.1 compliance):

1. **`tipUrl` (HTTPS allowlist, max 220 chars, no embedded credentials):**
   - `paypal.me`, `paypal.com`, `www.paypal.com`, `ko-fi.com`, `www.ko-fi.com`, `buymeacoffee.com`, `www.buymeacoffee.com`, `patreon.com`, `www.patreon.com`, `cash.app`, `venmo.com`, `account.venmo.com`, `buy.stripe.com`, `gumroad.com` (`*.gumroad.com`), `bandcamp.com` (`*.bandcamp.com`).
2. **`tipHandle` (printable text, max 100 chars, kosher-checked):**
   - Examples: `"Zelle: artist@domain.com"`, `"PayPal: @myband"`, `"Venmo: @harborkeys"`.
   - When `tipQrData` is empty, the browser client (`src/creator/qrCodeSvg.js`) generates a scannable ISO/IEC 18004 QR SVG offline from `tipUrl` or `tipHandle`.
3. **`tipQrData` (custom uploaded QR image data URL):**
   - Empty string or exact match to `^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]{32,130000}$`.
   - Payloads containing `svg`, `html`, `javascript`, or oversized bytes return `400 { "error": "invalid_qr_image" }`.
4. **Teacher `bookingUrl` (max 240 chars):**
   - Allows all `tipUrl` domains above plus `calendly.com`, `cal.com`, `tidycal.com`, `savvycal.com`, `zoom.us`, `meet.google.com`, `superprof.com`, `preply.com`, `italki.com`, `linktr.ee`.

---

## 1. Health and Accounts

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Service status check |
| `POST` | `/account/register` | Create or update creator profile (`handle`, `displayName`, `bio`, `ageTier`, `tipUrl`, `tipLabel`, `tipHandle`, `tipQrData`) |
| `GET` | `/account/{id}` | Fetch public account profile, tip link, `tipHandle`, and `tipQrData` |
| `PATCH` | `/account/{id}/preferences` | Update `displayName`, `bio`, `breed`, `explicitOptIn`, `tipUrl`, `tipLabel`, `tipHandle`, `tipQrData` |
| `GET` | `/account/{id}/notifications?limit=25` | List followed-artist release alerts (`unreadCount`, `notifications[]`) across `song`, `solo`, `cover_arrangement`, `album`, `playlist`, and `lesson` (hydrated with `song` or `collection` for 1-click LUMI play) |
| `POST` | `/account/{id}/notifications/ack` | Mark one (`{ notifId }`) or all (`{ all: true }`) release notifications read and return updated `unreadCount` |
| `DELETE` | `/account/{id}` | Delete account, hosted songs, collections, follows, notifications, and teacher listings/lessons |

---

## 2. Free Songs and 1-Click AI Auto-Wired Drops ($0)

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/artist/songs?limit=30&code=&includeExplicit=0` | List live community songs (default clean, max `limit=50`) |
| `POST` | `/artist/songs/free-prebaked` | Publish a `$0` client-prebaked 5-tier song with audio, optional video, synced lyrics, `releaseKind` (`song` \| `solo` \| `cover_arrangement`), `board`, `anonymous`, `tripcodePass`, `tipUrl`, `tipHandle`, and `tipQrData` (non-anonymous drops notify up to 500 followers) |
| `GET` | `/artist/songs/by-code/{code}` | Look up a live song by `DAWG-S-XXXX` code |
| `POST` | `/artist/songs/{id}/play` | Increment play counter and bump board timestamp (if `bumpCount < 50`) |
| `POST` | `/artist/songs/{id}/motion` | Boost/like a song once per `accountId` and bump board timestamp (if `bumpCount < 50`) |
| `POST` | `/artist/songs/{id}/share` | Increment share counter |
| `POST` | `/artist/songs/{id}/report` | Report a song (`{ reason, reporterId? }`); auto-hides at 3 unique reports |
| `GET` | `/artist/songs/{id}/replies` | List jam notes / replies on a song thread |
| `POST` | `/artist/songs/{id}/replies` | Post a 2 to 180 char reply (`{ body, authorName?, tripcodePass?, sage? }`); bumps thread unless `sage: true` or `bumpCount >= 50` |

### Free Pre-Baked Request Body Example

```json
{
  "title": "Harbor Sunrise",
  "anonymous": false,
  "artistHandle": "harbor_keys",
  "artistName": "Harbor Keys",
  "board": "piano",
  "releaseKind": "solo",
  "tripcodePass": "optional-secret",
  "rightsOrigin": "original",
  "rightsSigner": "Alex Rivera",
  "rightsAttested": true,
  "rightsSha256": "<64-hex-sha256>",
  "bpm": 104,
  "seconds": 96,
  "tipUrl": "https://paypal.me/harborkeys",
  "tipLabel": "Tip on PayPal",
  "tipHandle": "Zelle: hello@harborkeys.com",
  "tipQrData": "",
  "audioBase64": "<base64-mp3-wav-or-ogg>",
  "videoBase64": "<optional-base64-mp4-or-ogv>",
  "lyrics": [
    {
      "t": 4.2,
      "end": 8.0,
      "text": "Golden tide along the pier",
      "rom": "",
      "en": "",
      "words": [{ "w": "Golden", "s": 4.2, "e": 5.1 }]
    }
  ],
  "chart": {
    "songId": "custom-harbor-sunrise",
    "bpm": 104,
    "duration": 96,
    "key": "G major",
    "scalePcs": [0, 2, 4, 6, 7, 9, 11],
    "catchyHook": {
      "label": "Chorus 1",
      "startSec": 24.0,
      "endSec": 42.5,
      "fingerSteps": ["1", "3", "5", "3"],
      "noteSteps": ["G4", "B4", "D5", "B4"],
      "bassWalk": ["G", "D", "Em", "C"],
      "repeats": 2
    },
    "tiers": {
      "1": [{ "t": 0.0, "dur": 0.5, "midi": 67, "hand": "R", "vel": 94, "bar": 0 }],
      "2": [],
      "3": [],
      "4": [],
      "5": []
    }
  }
}
```

---

## 3. In-Game GitHub Song and Album Discovery (`topic:shiosaki-keys-songs`)

Shiosaki Keys (`src/creator/githubCatalogSearch.js`) discovers and streams albums hosted on public GitHub repositories at $0:

- **Official Vault Index:** `https://raw.githubusercontent.com/carlosfalai/shiosaki-song-vault/main/albums/index.json` (hosts **Shiosaki Pet** and all 172 built-in songs).
- **Connected Community GitHub Repos Registry:** Creators connect any public repo (`POST /github/repos/connect`) so every player sees it via `GET /github/repos` with zero GitHub search rate limits, automatic follower release alerts (`github_release`), and 1-click `?gh=owner/repo` browser share links.
- **Community Repo Search:** Queries public GitHub repositories tagged with topic **`shiosaki-keys-songs`** (`https://api.github.com/search/repositories?q=topic:shiosaki-keys-songs`).
- **Custom Repo Loader:** Accepts `owner/repo`, `owner/repo@branch`, or `https://github.com/owner/repo` and probes `albums/index.json`, `shiosaki-album.json`, `songs/index.json`, and `*.shiosakipack.json`.
- **Decentralized GitHub Release Watching:** Players who pin any creator's GitHub album (`savePinnedGithubAlbum`) get client-side new-track alerts (`checkPinnedGithubAlbumsForNewTracks`) whenever the creator pushes new tracks to their `shiosaki-album.json`, with zero central server required.

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/github/repos/connect` | Verify a public GitHub repo's `shiosaki-album.json` or `albums/index.json` live, list it for all players, link to creator `@handle`, and notify followers |
| `GET` | `/github/repos?q=&limit=40` | List all community-connected GitHub song/album repositories |
| `DELETE` | `/github/repos/{owner}/{repo}` | Owner removes a connected GitHub repo from the directory |

### `shiosaki-album.json` Schema (`format: "shiosaki-keys-album-v1"`)

```json
{
  "format": "shiosaki-keys-album-v1",
  "id": "shiosaki-pet",
  "title": "Shiosaki Pet",
  "artist": "Shiosaki Pet Studio",
  "description": "40 original Shiosaki Pet town, harbor, and sanctuary tracks",
  "coverUrl": "https://raw.githubusercontent.com/<owner>/<repo>/main/library/covers/cover.jpg",
  "repo": "<owner>/<repo>",
  "tipUrl": "https://ko-fi.com/<handle>",
  "tipHandle": "Zelle: me@music.com",
  "tipQrData": "",
  "tracks": [
    {
      "id": "theme_bunta",
      "title": "Bunta's Harbor Walk",
      "titleNative": "",
      "artist": "Shiosaki Pet Studio",
      "album": "Shiosaki Pet",
      "bpm": 102,
      "key": "C major",
      "duration": 118,
      "audioUrl": "https://raw.githubusercontent.com/<owner>/<repo>/main/library/audio/theme_bunta.mp3",
      "chartUrl": "https://raw.githubusercontent.com/<owner>/<repo>/main/library/charts/theme_bunta.json",
      "lyricsUrl": "",
      "coverUrl": "https://raw.githubusercontent.com/<owner>/<repo>/main/library/covers/theme_bunta.jpg",
      "starCost": 0,
      "isOperaBoss": false
    }
  ]
}
```

---

## 4. Autopilot Music Boards (Rolling 100-Song Cap)

Allowed boards: `all`, `piano`, `anime`, `pop`, `salsa`, `classic`, `b`.

- Each board holds at most **100 live songs** (`AUTO_PRUNE_CAP = 100`). Posting song 101 archives the oldest unbumped song on that board (`status = "archived"`).
- Plays, boosts, and non-sage replies bump a track up to **50 bumps** (`BUMP_LIMIT = 50`).
- Passing `tripcodePass` computes a deterministic 8-character SHA-256 badge (`!Ab3xK9pQ`) without storing the password.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/boards` | Metadata, live count, and `autoPruneCap: 100` for all 7 boards |
| `GET` | `/boards/{board}?limit=40&sort=bump\|new\|top` | List live tracks on a board with `catalogPosition` (1..100), `tripcode`, `bumpedAt`, `bumpCount`, `replyCount` |

---

## 5. Collections, Universal Codes, Artists, and Social

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/collections` | Create shareable `playlist` (`DAWG-P-*`) or `album` (`DAWG-A-*`) with 1..50 items plus optional `tipUrl`, `tipHandle`, `tipQrData` |
| `GET` | `/collections?kind=all\|playlist\|album&owner=&limit=30` | List live collections |
| `GET` | `/collections/by-code/{code}` | Look up collection by `DAWG-P-XXXX` or `DAWG-A-XXXX` |
| `POST` | `/collections/{id}/download` | Increment offline DLC download count |
| `GET` | `/codes/{code}?viewerId=` | Universal resolver for `DAWG-S-*` (song), `DAWG-P-*` / `DAWG-A-*` (collection), or `@handle` (artist catalog) |
| `POST` | `/social/follow` | Follow or unfollow (`action: "follow" \| "unfollow"`) an artist handle or accountId |
| `GET` | `/social/{id}/friends` | List mutual `friends`, `following`, and `followers` |
| `GET` | `/artists?limit=30&viewerId=` | List public creator profiles sorted by catalog activity |
| `GET` | `/artists/{handleOrId}/catalog?viewerId=` | Full artist profile, songs, tip/QR info, and collections for 1-click offline download |

---

## 6. Airbnb-Style Teacher Studios and Hosted Lessons (Free, 0% Cut)

Teachers list studios and attach playable mini-lessons for $0. Students try a lesson in the browser without installing software and book paid sessions on the teacher's external URL or QR code.

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/teachers` | Create or update a teacher studio listing (validates `bookingUrl`, `tipUrl`, `tipHandle`, and `tipQrData`) |
| `GET` | `/teachers?lang=&level=&q=&limit=40` | Browse and filter live teacher studios with preview lessons |
| `GET` | `/teachers/{handleOrId}` | Full teacher studio profile and all hosted lessons |
| `POST` | `/teachers/{handleOrId}/lessons` | Host a song or interactive mini-lesson (`title`, `level`, `language`, `bpm`, `songKey`, `handMode`, `patternHint`, `songRefCode`, `catalogId`, `notes`) |
| `DELETE` | `/teachers/{handleOrId}/lessons/{lessonId}` | Owner removes a hosted lesson |

---

## 7. Live Multiplayer LUMI Jam Rooms (REST + WebSocket)

### REST Room Discovery

- `GET /jam/rooms` returns active public rooms (`roomCode`, `title`, `board`, `mode`, `songId`, `songTitle`, `hostName`, `peerCount`, `lumiCount`, `playing`, `createdAt`). Empty rooms prune when the last socket closes.

### WebSocket Upgrade

`GET wss://hub.instanthpi.ai/dawg-api/jam/ws`

Query parameters:

| Param | Values / Example | Meaning |
|---|---|---|
| `room` | `PIER42` | Room code (alphanumeric, uppercase) |
| `peerId` | `peer_a1b2` | Unique client peer ID |
| `name` | `Maya` | Display name |
| `tripcode` | `!Ab3xK9pQ` | Optional tripcode badge |
| `role` | `both`, `R`, `L`, `free` | Hand split assignment |
| `hasLumi` | `0` or `1` | Connected ROLI LUMI indicator |
| `public` | `0` or `1` | List room in `GET /jam/rooms` |
| `board` | `piano`, `anime`, `pop`, `salsa`, `classic`, `b` | Room board tag |
| `mode` | `coop_split`, `duel`, `free_jam` | Multiplayer mode |
| `title` | `Late Night Chords` | Room label |
| `songId` | `custom-harbor-sunrise` | Initial song ID |
| `songTitle` | `Harbor Sunrise` | Initial song display title |

### WebSocket JSON Message Protocol

All messages carry a `type` string. The server appends `fromPeerId` when relaying peer messages.

| Message `type` | Direction | Payload Fields | Behavior |
|---|---|---|---|
| `room_state` | Server -> All | `roomCode`, `title`, `board`, `mode`, `songId`, `songTitle`, `playing`, `peers[]` | Broadcast on join, leave, role change, or song change |
| `note_on` | Peer -> Others | `midi` (0..127), `velocity` (1..127), `hand` (`L`\|`R`), `t` | Live MIDI/LUMI key press relay (also lights remote partner keys) |
| `note_off` | Peer -> Others | `midi` (0..127), `t` | Live key release relay |
| `sync_start` | Host -> All | `songId`, `songTitle`, `startAtMs`, `bpm`, `tier` | Synchronized countdown start across peers |
| `sync_stop` | Host -> All | `reason` | Stop synchronized playback |
| `set_role` | Peer -> Server | `role` (`both`\|`R`\|`L`\|`free`) | Updates peer role and broadcasts `room_state` |
| `set_song` | Peer -> Server | `songId`, `songTitle`, `shareCode?` | Updates room song and broadcasts `room_state` |
| `score_tick` | Peer -> Others | `score`, `streak`, `accuracyPct` | Live scoreboard update in `duel` or `coop_split` |
| `cheer` | Peer -> All | `text` (kosher-filtered) | Live crowd / partner cheer toast |
| `rtc_signal` | Peer -> `toPeerId` | `toPeerId`, `signalType` (`offer`\|`answer`\|`ice`), `sdp` / `candidate` | Direct WebRTC DataChannel signaling for low-latency P2P MIDI mesh |
| `p2p_song_meta` | Peer -> Others | `songId`, `title`, `sha256`, `totalChunks`, `chunkIndex?`, `data?` | Direct P2P pack/metadata sync between jam partners |
