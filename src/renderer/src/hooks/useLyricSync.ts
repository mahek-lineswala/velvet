// Works out the active line and word ~25 times a second.
// React only re-renders when the word actually changes, so between words the
// lyrics window doesn't repaint at all. Stops entirely while paused.

import { useEffect, useState } from 'react'
import type { LyricLine } from '../../../shared/types'
import type { PlaybackClock } from '../lib/clock'
import { syncAt } from '../lib/sync'

export interface Sync {
  line: number
  word: number
  gap: boolean
}

export function useLyricSync(lines: LyricLine[], clock: PlaybackClock, offsetSec: number, running: boolean): Sync {
  const [pos, setPos] = useState<Sync>({ line: -1, word: -1, gap: true })

  useEffect(() => {
    if (!running || !lines.length) return
    const tick = (): void => {
      const s = syncAt(lines, clock.now() + offsetSec)
      setPos((p) =>
        p.line === s.lineIndex && p.word === s.wordIndex && p.gap === s.gap
          ? p
          : { line: s.lineIndex, word: s.wordIndex, gap: s.gap }
      )
    }
    tick()
    const id = setInterval(tick, 40)
    return () => clearInterval(id)
  }, [lines, clock, offsetSec, running])

  return pos
}
