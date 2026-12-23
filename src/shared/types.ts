// Types shared by the main process, preload and both renderer views (overlay + settings).

/** One update from the NowPlaying helper (what Windows says is playing). */
export interface NowPlaying {
  active: boolean
  app?: string
  title?: string
  artist?: string
  album?: string
  positionSec?: number
  durationSec?: number
  /** Unix ms when Windows last updated positionSec. */
  updatedAtMs?: number
  playing?: boolean
  trackChanged?: boolean
  artDataUrl?: string | null
  error?: string
}

/** One timed lyric line. */
export interface LyricLine {
  /** Start time in seconds. */
  time: number
  text: string
}

export interface LyricsPayload {
  trackKey: string
  /** null = no synced lyrics found for this track. */
  lines: LyricLine[] | null
  source: 'lrclib' | 'demo' | 'none'
}

export type LyricStyle = 'constellation' | 'kinetic' | 'code' | 'design' | 'chat' | 'vinyl'

export const LYRIC_STYLES: LyricStyle[] = ['constellation', 'kinetic', 'code', 'design', 'chat', 'vinyl']

export type TextCase = 'normal' | 'lower' | 'upper'

/** white = classic white text; album = words tinted with the album's colours. */
export type ColorMode = 'white' | 'album'

/** beat = reacts to the music; breathe = slow pulse; static = steady light. */
export type GlowMode = 'beat' | 'breathe' | 'static'

/**
 * led     = a bright LED strip all around the screen with a soft bloom of light
 * running = neon beams racing around the edges
 * soft    = thin neon rim + light spilling inward
 * both    = running beams + soft glow
 */
export type GlowStyle = 'led' | 'running' | 'soft' | 'both'

/** multi = every edge its own neon colour; single = one colour you pick. */
export type BeamColors = 'multi' | 'single'



/** Fixed neon hues for multicolour mode: top, right, bottom, left. */
export const MULTI_HUES = { top: 355, right: 215, bottom: 275, left: 140 } as const

/** Background of the Now Playing screen: whole cover (fit), fill the screen, or blurred. */
export type AmbientBackground = 'fit' | 'cover' | 'blur'

export interface Settings {
  visible: boolean
  style: LyricStyle
  /** Pick a random lyric style for every song instead of always using `style`. */
  shuffleStyles: boolean
  /** Seconds added to the playback position. Positive = lyrics appear earlier. */
  offsetSec: number

  fontFamily: string
  fontSizePx: number
  fontWeight: number
  textCase: TextCase
  colorMode: ColorMode

  glowEnabled: boolean
  glowMode: GlowMode
  /** 0.1..1 overall brightness. */
  glowStrength: number
  /** 0..1, higher = reacts to softer beats. */
  glowSensitivity: number
  /** Keep the edge lights on the desktop while the Now Playing screen is minimised/closed to tray. */
  glowWhenMinimized: boolean
  glowStyle: GlowStyle
  beamColors: BeamColors
  /** Single-colour mode: colour of the running beams (hex). */
  beamColor: string
  /** Single-colour mode: colour of the glow along the edges (hex). */
  glowColor: string
  /** Seconds for a beam to go once around the screen. */
  beamSeconds: number
  /** How many beams race around the screen. */
  beamCount: 1 | 2

  /** Full-screen album-cover "Now Playing screen". */
  ambientEnabled: boolean
  ambientBackground: AmbientBackground
  /** Show it after this many idle minutes while music plays (0 = only by hotkey). */
  ambientIdleMin: number
  ambientClock: boolean

  /** Electron display id; null = primary monitor. */
  displayId: number | null
  startWithWindows: boolean
  /** What closing the Now Playing screen does: quit Velvet, or keep lyrics + lights running in the tray. */
  closeAction: 'quit' | 'tray'
}

export const DEFAULT_SETTINGS: Settings = {
  visible: true,
  style: 'constellation',
  shuffleStyles: false,
  offsetSec: 0,

  fontFamily: "'Segoe UI Variable Display', 'Segoe UI', system-ui, sans-serif",
  fontSizePx: 34,
  fontWeight: 500,
  textCase: 'lower',
  colorMode: 'album',

  glowEnabled: true,
  glowMode: 'beat',
  glowStrength: 0.9,
  glowSensitivity: 0.5,
  glowWhenMinimized: false,
  glowStyle: 'led',
  beamColors: 'multi',
  beamColor: '#ff2d95',
  glowColor: '#7b5cff',
  beamSeconds: 6,
  beamCount: 2,

  ambientEnabled: true,
  ambientBackground: 'fit',
  ambientIdleMin: 2,
  ambientClock: true,

  displayId: null,
  startWithWindows: false,
  closeAction: 'quit'
}

/** Fonts that ship with Windows 10/11, so no downloads are needed. */
export const FONT_CHOICES: { label: string; value: string }[] = [
  { label: 'Modern', value: "'Segoe UI Variable Display', 'Segoe UI', system-ui, sans-serif" },
  { label: 'Condensed', value: "Bahnschrift, 'Segoe UI', sans-serif" },
  { label: 'Elegant serif', value: "'Sitka Display', 'Sitka Heading', Georgia, serif" },
  { label: 'Classic serif', value: "Georgia, 'Times New Roman', serif" },
  { label: 'Mono', value: "'Cascadia Code', Consolas, monospace" },
  { label: 'Poster', value: "Impact, 'Arial Black', sans-serif" },
  { label: 'Handwritten', value: "'Ink Free', 'Segoe Print', cursive" },
  { label: 'Fancy', value: "Gabriola, 'Segoe Script', cursive" }
]

export interface DisplayInfo {
  id: number
  label: string
  width: number
  height: number
  primary: boolean
}

/** The API the preload script exposes to both views as window.velvet. */
export interface VelvetApi {
  onNowPlaying(cb: (np: NowPlaying) => void): () => void
  onLyrics(cb: (l: LyricsPayload) => void): () => void
  onSettings(cb: (s: Settings) => void): () => void
  /** Album art of the current track as a data URL (null = none). */
  onArt(cb: (dataUrl: string | null) => void): () => void
  /** Whether the preview (demo song) is running. */
  onDemo(cb: (on: boolean) => void): () => void
  /** High-resolution cover (https URL) for the given track, when found. */
  onArtHq(cb: (a: { trackKey: string; url: string | null }) => void): () => void
  /** Whether the full-screen Now Playing screen is showing. */
  onAmbient(cb: (on: boolean) => void): () => void
  /** Screen geometry for drawing the edge lights (overlay window only). */
  onEdgesGeom(cb: (g: EdgesGeom) => void): () => void
  /** Ask main to send the current state to this window. */
  ready(): void
  updateSettings(patch: Partial<Settings>): void
  listDisplays(): Promise<DisplayInfo[]>
  setDemo(on: boolean): void
  setAmbient(on: boolean): void
  minimizeAmbient(): void
  openSettings(): void
  /** The Close button on the Now Playing screen (quits or goes to the tray, per settings). */
  closeApp(): void
}

export type Side = 'top' | 'bottom' | 'left' | 'right'
export const SIDES: Side[] = ['top', 'bottom', 'left', 'right']

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** Where the four thin edge-light windows sit, in screen coordinates relative to the display. */
export interface EdgesGeom {
  width: number
  height: number
  thickness: number
  rects: Record<Side, Rect>
}

/** Global hotkey that toggles the Now Playing screen. */
export const AMBIENT_HOTKEY = 'Control+Alt+L'

export const trackKeyOf = (np: Pick<NowPlaying, 'title' | 'artist'>): string =>
  `${np.title ?? ''}|${np.artist ?? ''}`

/**
 * The lyric style to use for a song. With shuffle on, every song gets its own
 * style, picked from the song's title + artist so the desktop lyrics and the
 * Now Playing screen always agree.
 */
export function styleFor(s: Pick<Settings, 'style' | 'shuffleStyles'>, trackKey: string): LyricStyle {
  if (!s.shuffleStyles || !trackKey.replace('|', '')) return s.style
  let h = 2166136261
  for (let i = 0; i < trackKey.length; i++) h = Math.imul(h ^ trackKey.charCodeAt(i), 16777619)
  return LYRIC_STYLES[(h >>> 0) % LYRIC_STYLES.length]
}
