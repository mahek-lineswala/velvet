// Picks the lyric style chosen in settings, feeds it the live sync state, and
// wraps it in an element that carries the beat (--beat / .kick) for the
// motion-graphics effects in styles.css.
import { useRef } from 'react'
import type { LyricStyle } from '../../../shared/types'
import type { PlaybackClock } from '../lib/clock'
import { useLyricSync } from '../hooks/useLyricSync'
import { useBeatPulse } from '../hooks/useBeatPulse'
import type { StyleProps } from './styles/common'
import { Constellation } from './styles/Constellation'
import { Kinetic } from './styles/Kinetic'
import { Code } from './styles/Code'
import { Design } from './styles/Design'
import { Chat } from './styles/Chat'
import { Vinyl } from './styles/Vinyl'

const STYLES: Record<LyricStyle, (p: StyleProps) => React.JSX.Element> = {
  constellation: Constellation,
  kinetic: Kinetic,
  code: Code,
  design: Design,
  chat: Chat,
  vinyl: Vinyl
}

type Props = Omit<StyleProps, 'sync'> & { clock: PlaybackClock }

export function Lyrics({ clock, playing, ...props }: Props) {
  const sync = useLyricSync(props.lines, clock, props.settings.offsetSec, playing)
  const fx = useRef<HTMLDivElement>(null)
  useBeatPulse(fx, playing, props.settings.glowSensitivity)
  const View = STYLES[props.settings.style] ?? Constellation
  return (
    <div ref={fx} className="fx">
      <View {...props} playing={playing} sync={sync} />
    </div>
  )
}
