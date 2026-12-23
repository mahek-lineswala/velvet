// Turns timed lyric lines into "which line and which word is being sung right now".
// Synced lyrics only have a start time per line, so word timings are estimated:
// the line's singing time is split across its words by character count.

import type { LyricLine } from '../../../shared/types'

export interface WordTiming {
  text: string
  start: number
  end: number
}

export interface SyncState {
  lineIndex: number // -1 = before the first line
  wordIndex: number // -1 = line not started / instrumental gap
  /** 0..1 progress through the active word (drives the fill animation). */
  wordProgress: number
  /** True while nothing is being sung (intro, outro, instrumental break). */
  gap: boolean
}

const CHARS_PER_SEC = 11 // rough singing speed used when a line is followed by a long gap
const MIN_LINE_SEC = 1.2

/** Index of the last line whose start time is <= t (binary search). */
export function lineAt(lines: LyricLine[], t: number): number {
  let lo = 0
  let hi = lines.length - 1
  let ans = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (lines[mid].time <= t) {
      ans = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  return ans
}

const wordCache = new WeakMap<LyricLine, WordTiming[]>()

/** Estimated start/end for every word in a line. */
export function wordsOf(lines: LyricLine[], i: number): WordTiming[] {
  const line = lines[i]
  const cached = wordCache.get(line)
  if (cached) return cached

  const words = line.text.split(/\s+/).filter(Boolean)
  const nextStart = lines[i + 1]?.time ?? line.time + 6
  const gapToNext = nextStart - line.time
  const totalChars = words.reduce((n, w) => n + w.length, 0)

  // Don't stretch the words across a long instrumental gap after the line.
  const singingTime = Math.max(MIN_LINE_SEC, Math.min(gapToNext - 0.1, totalChars / CHARS_PER_SEC + 0.6))

  // Each word gets time in proportion to its length (+1 so short words aren't instant).
  const weights = words.map((w) => w.length + 1)
  const totalWeight = weights.reduce((a, b) => a + b, 0)
  let t = line.time
  const timings = words.map((text, k) => {
    const dur = (weights[k] / totalWeight) * singingTime
    const timing = { text, start: t, end: t + dur }
    t += dur
    return timing
  })
  wordCache.set(line, timings)
  return timings
}

export function syncAt(lines: LyricLine[], t: number): SyncState {
  const lineIndex = lineAt(lines, t)
  if (lineIndex < 0) return { lineIndex: -1, wordIndex: -1, wordProgress: 0, gap: true }

  const words = wordsOf(lines, lineIndex)
  if (!words.length) return { lineIndex, wordIndex: -1, wordProgress: 0, gap: true } // empty LRC line = break

  const lastEnd = words[words.length - 1].end
  // Keep the finished line on screen for a moment, then treat it as a gap.
  if (t > lastEnd + 1.5) return { lineIndex, wordIndex: words.length, wordProgress: 1, gap: true }

  let wordIndex = words.findIndex((w) => t < w.end)
  if (wordIndex === -1) wordIndex = words.length // all words sung
  const w = words[wordIndex]
  const wordProgress = w ? Math.min(1, Math.max(0, (t - w.start) / (w.end - w.start))) : 1
  return { lineIndex, wordIndex, wordProgress, gap: false }
}
