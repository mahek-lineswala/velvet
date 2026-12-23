// The Now Playing screen (its own fullscreen window, with a taskbar icon):
// the album cover fills the screen with a slow zoom (or blurred), a clock,
// the track info and big lyrics in your chosen style. Esc minimises it.

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { styleFor } from '../../../shared/types'
import { useVelvetState } from '../hooks/useVelvetState'
import { Lyrics } from './Lyrics'
import { Warp } from './Warp'

export function AmbientApp() {
  const { clock, art, hq, meta, lines, palette, playing, settings: s } = useVelvetState()
  const minimize = (): void => window.velvet.minimizeAmbient()
  const close = (): void => window.velvet.closeApp()

  // The blurred small cover shows straight away. The sharp high-res cover is
  // downloaded and decoded in the background, then fades in — no half-loaded image.
  const [sharp, setSharp] = useState<string | null>(null)
  useEffect(() => {
    setSharp(null)
    if (hq.status !== 'found' || !hq.url) return
    let live = true
    const img = new Image()
    img.src = hq.url
    img
      .decode()
      .then(() => live && setSharp(hq.url))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [hq.status, hq.url])
  // No high-res cover exists: show the small one crisp in the middle instead of stretched.
  const smallOnly = hq.status === 'none' && !!art

  // Moving the mouse just shows the cursor and the buttons for a moment.
  // They're also shown for a few seconds when the screen opens, so you can find Settings.
  const [awake, setAwake] = useState(true)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') minimize()
    }
    const onMove = (): void => {
      setAwake(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setAwake(false), 2200)
    }
    timer.current = setTimeout(() => setAwake(false), 4000)
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousemove', onMove)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousemove', onMove)
      clearTimeout(timer.current)
    }
  }, [])

  // With shuffle on, each song gets its own style.
  const style = styleFor(s, meta.key)
  const view = useMemo(() => ({ ...s, style }), [s, style])

  // Lyrics are drawn here, bigger than on the desktop.
  const cover = sharp ?? art
  const lyricVars = {
    // The album cover, for styles that use it inside their design (Design's frames).
    '--art': cover ? `url("${cover.replaceAll('"', '%22')}")` : 'none',
    '--c1': palette[0],
    '--c2': palette[1],
    '--font': s.fontFamily,
    '--weight': s.fontWeight,
    '--size': `${Math.round(s.fontSizePx * 1.45)}px`
  } as CSSProperties

  return (
    <div
      className={`ambient bg-${s.ambientBackground} is-${style} ${awake ? 'is-awake' : ''}`}
      style={{ ['--c1' as string]: palette[0], ['--c2' as string]: palette[1] }}
    >
      {art ? <img key={`b${art}`} className="ambient-backdrop" src={art} alt="" draggable={false} /> : <div className="ambient-backdrop cover-fallback" />}
      {s.ambientBackground !== 'blur' && sharp && <img key={sharp} className="ambient-cover" src={sharp} alt="" draggable={false} />}
      {s.ambientBackground !== 'blur' && smallOnly && <img key={`s${art}`} className="ambient-cover is-small" src={art!} alt="" draggable={false} />}
      <div className="ambient-shade" />
      {style === 'kinetic' && <Warp playing={playing} color={palette[0]} />}
      {s.ambientClock && <Clock />}

      {s.visible && !!lines?.length && (
        <div className={`ambient-lyrics stage color-${s.colorMode} case-${s.textCase} style-${style}`} style={lyricVars}>
          <div className="anchor is-visible">
            <Lyrics key={`${style}|${meta.key}`} lines={lines} clock={clock} meta={meta} playing={playing} settings={view} />
          </div>
        </div>
      )}

      {!meta.title && (
        <div className="ambient-empty">
          <span>Nothing playing</span>
          <small>Play something in Spotify and it'll show up here.</small>
        </div>
      )}

      {meta.title && (
        <div className="ambient-meta">
          <span className="ambient-title">{meta.title}</span>
          <span className="ambient-artist">
            {meta.artist}
            {!playing && ' · paused'}
          </span>
        </div>
      )}
      <div className="ambient-buttons">
        <button onClick={() => window.velvet.openSettings()}>Settings</button>
        <button onClick={minimize}>
          Minimise <kbd>Esc</kbd>
        </button>
        <button onClick={close}>Close</button>
      </div>
    </div>
  )
}

function Clock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="ambient-clock">
      <div className="ambient-date">{now.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</div>
      <div className="ambient-time">{now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/i, '')}</div>
    </div>
  )
}
