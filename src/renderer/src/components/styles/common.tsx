// Pieces every lyric style shares: the props and small helpers.

import type { LyricLine, Settings } from '../../../../shared/types'
import type { TrackMeta } from '../../hooks/useVelvetState'
import type { Sync } from '../../hooks/useLyricSync'
import type { WordTiming } from '../../lib/sync'

export interface StyleProps {
  lines: LyricLine[]
  sync: Sync
  meta: TrackMeta
  settings: Settings
  /** Music is playing (paused = false). */
  playing: boolean
}

/** The active line has been fully sung and we're waiting for the next one. */
export const lineFinished = (sync: Sync, words: WordTiming[]): boolean => sync.gap && sync.word >= words.length

/** sung / active / unsung for word k when word `active` is being sung. */
export const wordState = (k: number, active: number): 'sung' | 'active' | 'unsung' =>
  k < active ? 'sung' : k === active ? 'active' : 'unsung'

/** Small deterministic random generator, so a line always gets the same "random" layout. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
