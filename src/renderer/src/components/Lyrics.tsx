// Picks the lyric style chosen in settings and feeds it the live sync state.
import type { LyricStyle } from '../../../shared/types'
import type { PlaybackClock } from '../lib/clock'
import { useLyricSync } from '../hooks/useLyricSync'
import type { StyleProps } from './styles/common'
import { Constellation } from './styles/Constellation'
import { Clean } from './styles/Clean'
import { Editorial } from './styles/Editorial'

const STYLES: Record<LyricStyle, (p: StyleProps) => React.JSX.Element> = {
  constellation: Constellation,
  clean: Clean,
  editorial: Editorial
}

type Props = Omit<StyleProps, 'sync'> & { clock: PlaybackClock; playing: boolean }

export function Lyrics({ clock, playing, ...props }: Props) {
  const sync = useLyricSync(props.lines, clock, props.settings.offsetSec, playing)
  const View = STYLES[props.settings.style] ?? Constellation
  return <View {...props} sync={sync} />
}
