// Lyrics window ("overlay"): the lyrics in the chosen style, plus the engine
// that drives the neon edge lights in the four thin edge windows.

import { useEffect, useRef, type CSSProperties } from 'react'
import type { EdgesGeom } from '../../shared/types'
import { useVelvetState } from './hooks/useVelvetState'
import { Lyrics } from './components/Lyrics'
import { EdgeLights, type EdgeOptions } from './lib/edgeLights'

export default function App() {
  const { clock, meta, playing, lines, palette, settings: s, ambient } = useVelvetState()

  // ----- edge lights -----
  const edgeOpts: EdgeOptions = {
    // By default the lights only run while the Now Playing screen is on screen.
    enabled: s.glowEnabled && (ambient || s.glowWhenMinimized),
    playing,
    style: s.glowStyle,
    mode: s.glowMode,
    strength: s.glowStrength,
    sensitivity: s.glowSensitivity,
    beamSeconds: s.beamSeconds,
    colors: s.beamColors,
    color: s.beamColor,
    glowColor: s.glowColor,
    beamCount: s.beamCount
  }
  const engine = useRef<EdgeLights | null>(null)
  useEffect(() => {
    const e = new EdgeLights(edgeOpts)
    engine.current = e
    const off = window.velvet.onEdgesGeom((g: EdgesGeom) => e.setGeom(g))
    const close = (): void => e.destroy()
    window.addEventListener('beforeunload', close)
    return () => {
      off()
      window.removeEventListener('beforeunload', close)
      e.destroy()
      engine.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    engine.current?.update(edgeOpts)
  })

  // ----- lyrics -----
  // While the Now Playing screen is up it shows its own (bigger) lyrics.
  const visible = s.visible && playing && !!lines?.length && !ambient
  const vars = {
    '--c1': palette[0],
    '--c2': palette[1],
    '--font': s.fontFamily,
    '--weight': s.fontWeight,
    '--size': `${s.fontSizePx}px`
  } as CSSProperties

  return (
    <div className={`stage color-${s.colorMode} case-${s.textCase} style-${s.style}`} style={vars}>
      <div className={`anchor ${visible ? 'is-visible' : ''}`}>
        <Lyrics key={`${s.style}|${meta.key}`} lines={lines ?? []} clock={clock} meta={meta} playing={playing} settings={s} />
      </div>
    </div>
  )
}
