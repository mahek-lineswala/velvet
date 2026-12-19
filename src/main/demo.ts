// "Preview" mode: a fake 42-second song with original lyrics and generated cover
// art, so you can try styles in the settings window without playing music.

import { trackKeyOf, type LyricLine, type LyricsPayload, type NowPlaying } from '../shared/types'

const TITLE = 'Velvet Hours'
const ARTIST = 'Velvet Preview'
const DURATION = 42

const LINES: LyricLine[] = [
  { time: 1.0, text: 'Neon rain on the window glass' },
  { time: 5.2, text: 'Every streetlight hums our song' },
  { time: 9.6, text: 'Hold the moment, make it last' },
  { time: 14.0, text: 'We were never really gone' },
  { time: 18.4, text: '' },
  { time: 22.0, text: 'Turn it up and close your eyes' },
  { time: 26.4, text: 'Let the colours fill the room' },
  { time: 30.8, text: 'Midnight slowly paints the sky' },
  { time: 35.2, text: 'Velvet hours, ending soon' }
]

// A small generated cover (SVG) so the palette extraction has real colours to work with.
const ART =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#ff4f9a"/><stop offset="1" stop-color="#6a4cff"/></linearGradient></defs>
  <rect width="300" height="300" fill="url(#g)"/>
  <circle cx="190" cy="120" r="62" fill="#ffc861" opacity=".9"/>
  <rect y="210" width="300" height="90" fill="#1b1033" opacity=".55"/>
</svg>`)

export interface DemoState {
  np: NowPlaying
  art: string
  lyrics: LyricsPayload
}

export interface DemoHandle {
  state(): DemoState
  stop(): void
}

export function startDemo(onTick: (np: NowPlaying) => void): DemoHandle {
  let start = Date.now()
  const key = trackKeyOf({ title: TITLE, artist: ARTIST })
  const lyrics: LyricsPayload = { trackKey: key, lines: LINES, source: 'demo' }

  const np = (): NowPlaying => {
    let pos = (Date.now() - start) / 1000
    if (pos >= DURATION) {
      start = Date.now() // loop the song
      pos = 0
    }
    return {
      active: true,
      app: 'Velvet.Preview',
      title: TITLE,
      artist: ARTIST,
      album: 'Preview',
      positionSec: pos,
      durationSec: DURATION,
      updatedAtMs: Date.now(),
      playing: true
    }
  }

  const timer = setInterval(() => onTick(np()), 500)
  return {
    state: () => ({ np: np(), art: ART, lyrics }),
    stop: () => clearInterval(timer)
  }
}
