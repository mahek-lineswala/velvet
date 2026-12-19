// Pieces every lyric style shares: the props, the word renderer, and helpers.

import type { LyricLine, Settings } from '../../../../shared/types'
import type { TrackMeta } from '../../hooks/useVelvetState'
import type { Sync } from '../../hooks/useLyricSync'
import { wordsOf, type WordTiming } from '../../lib/sync'

export interface StyleProps {
  lines: LyricLine[]
  sync: Sync
  meta: TrackMeta
  settings: Settings
}

/** Words of the active line (empty before the first line or on a break). */
export function currentWords(lines: LyricLine[], sync: Sync): WordTiming[] {
  return sync.line >= 0 ? wordsOf(lines, sync.line) : []
}

/** The active line has been fully sung and we're waiting for the next one. */
export const lineFinished = (sync: Sync, words: WordTiming[]): boolean => sync.gap && sync.word >= words.length

export function nextLine(lines: LyricLine[], from: number): LyricLine | undefined {
  for (let i = Math.max(0, from); i < lines.length; i++) if (lines[i].text.trim()) return lines[i]
  return undefined
}

export function prevLine(lines: LyricLine[], from: number): LyricLine | undefined {
  for (let i = Math.min(lines.length - 1, from); i >= 0; i--) if (lines[i].text.trim()) return lines[i]
  return undefined
}

export const wordState = (k: number, active: number): 'sung' | 'active' | 'unsung' =>
  k < active ? 'sung' : k === active ? 'active' : 'unsung'

/** Renders words with sung / active / unsung classes. */
export function Words({ words, active }: { words: WordTiming[]; active: number }) {
  return (
    <>
      {words.map((w, k) => (
        <span key={k} className={`word ${wordState(k, active)}`}>
          {w.text}
        </span>
      ))}
    </>
  )
}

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
