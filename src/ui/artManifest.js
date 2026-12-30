/**
 * Shiosaki Keys UI artwork manifest for the
 * "Minato Sound Harbor Conservatory" UI overhaul.
 *
 * All files are staged verbatim in `public/art/ui/` and served at `/art/ui/*`.
 */

export const UI_ART = Object.freeze({
  brandCrest: '/art/ui/hero-piano-tide.jpg',
  heroPianoTide: '/art/ui/hero-piano-tide.jpg',
  heroShibaDj: '/art/ui/hero-shiba-dj.jpg',
  vaultTapeSwap: '/art/ui/vault-tape-swap.jpg',
  tipTicket: '/art/ui/tip-ticket.jpg',
  foundersCrest: '/art/ui/founders-crest.jpg',
  stampHankoPaw: '/art/ui/stamp-hanko-paw.jpg',
  bgShotengaiRain: '/art/ui/bg-shotengai-rain.jpg',
  bgPier2Dawn: '/art/ui/bg-pier2-dawn.jpg',
  bgListeningBar: '/art/ui/bg-listening-bar.jpg',
  bgCounterGoro: '/art/ui/bg-counter-goro.jpg',
  bgVinylNight: '/art/ui/bg-vinyl-night.jpg',
  bgRenBedroom: '/art/ui/bg-ren-bedroom.jpg',
  bgMinatoEntrance: '/art/ui/bg-minato-entrance.jpg',
  albumXmasPiano: '/art/ui/album-xmas-piano.jpg',
  albumOperaOrgan: '/art/ui/album-opera-organ.jpg',
  albumOstBreakwater: '/art/ui/album-ost-breakwater.jpg',
  albumChineseLantern: '/art/ui/album-chinese-lantern.jpg',
  doorBasicSynth: '/art/ui/door-basic-synth.jpg',
  doorPremiumReel: '/art/ui/door-premium-reel.jpg',
  doorOptimusArena: '/art/ui/door-optimus-arena.jpg',
  voiceRhodesJazz: '/art/ui/voice-rhodes-jazz.jpg',
  voiceHarborSynth: '/art/ui/voice-harbor-synth.jpg',
  voiceMidnightFelt: '/art/ui/voice-midnight-felt.jpg',
  partCdDisc: '',
  partPlayKey: '',
  loopVinylSpin: '',
  loopTapeSwap: '',
});

export const ALBUM_BANNER_ART = Object.freeze({
  'Christmas Classics': UI_ART.albumXmasPiano,
  Chinese: UI_ART.albumChineseLantern,
  'Shiosaki Pet': UI_ART.albumOstBreakwater,
  'Shiosaki Operas': UI_ART.albumOperaOrgan,
  'Shiosaki OST': UI_ART.albumOstBreakwater,
  'Community Uploads': UI_ART.vaultTapeSwap,
  'Downloaded Offline': UI_ART.bgMinatoEntrance,
});

export const PIANO_VOICE_ART = Object.freeze({
  concert_grand: UI_ART.albumXmasPiano,
  felt_upright: UI_ART.voiceMidnightFelt,
  rhodes_electric: UI_ART.voiceRhodesJazz,
  cathedral_opera: UI_ART.albumOperaOrgan,
  harbor_synth: UI_ART.voiceHarborSynth,
});

export const VENUE_BACKDROP_ART = Object.freeze({
  harbor_practice: UI_ART.bgRenBedroom,
  shotengai_lounge: UI_ART.bgShotengaiRain,
  minato_studio: UI_ART.bgListeningBar,
  pier2_sunset: UI_ART.bgPier2Dawn,
  opera_cathedral: UI_ART.bgCounterGoro,
});
