// Kinetic: the lyrics fly toward you, like driving forward through them.
//  • The next words wait small and faint up ahead (higher on screen).
//  • Each new word pulls every word one step closer — bigger and lower — so the
//    word being sung is big in the middle, and the one before it rushes down
//    past the camera with a motion blur.
//  • Words alternate left and right of centre with a gap between them, a random distance each time.
//  • On every kick the word being sung punches, splits into red/cyan and the
//    frame shakes; between kicks it breathes with the bass (see .fx in styles.css).
// Every word keeps its element while it moves, so CSS transitions do the flying.

import type { CSSProperties } from 'react'
import type { LyricLine } from '../../../../shared/types'
import { wordsOf } from '../../lib/sync'
import { lineFinished, seeded, type StyleProps } from './common'

/** How many upcoming words are visible ahead of the current one. */
const AHEAD = 2

/** Position of a word by distance from the current one (-1 = just passed, 0 = now, 1.. = coming). */
const DEPTH: Record<number, { y: number; s: number; o: number; blur: number }> = {
  [-1]: { y: 110, s: 1.9, o: 0, blur: 14 },
  0: { y: 0, s: 1, o: 1, blur: 0 },
  1: { y: -125, s: 0.46, o: 0.78, blur: 0 },
  2: { y: -205, s: 0.3, o: 0.45, blur: 0.5 }
}

interface Flow {
  id: string
  text: string
  /** Distance from the current word. */
  d: number
  /** Sideways offset, % of the width from the centre (alternates left/right). */
  x: number
}

/** The words around the current one, across line boundaries. */
function flowOf(lines: LyricLine[], line: number, word: number): Flow[] {
  const out: Flow[] = []
  const push = (i: number, k: number, d: number): void => {
    const w = wordsOf(lines, i)[k]
    const rand = seeded(i * 31 + k * 7 + 3)
    const side = (i + k) % 2 ? 1 : -1
    out.push({ id: `${i}-${k}`, text: w.text, d, x: side * (7 + rand() * 6) })
  }
  // The word just passed.
  if (word > 0) push(line, word - 1, -1)
  else
    for (let i = line - 1; i >= 0; i--) {
      const n = wordsOf(lines, i).length
      if (n) {
        push(i, n - 1, -1)
        break
      }
    }
  // The current word and the ones coming up.
  let d = 0
  for (let i = line; i < lines.length && d <= AHEAD; i++) {
    const words = wordsOf(lines, i)
    for (let k = i === line ? Math.max(0, word) : 0; k < words.length && d <= AHEAD; k++) push(i, k, d++)
  }
  return out
}

export function Kinetic({ lines, sync }: StyleProps) {
  if (sync.line < 0 || !lines[sync.line]) return <div className="kinetic" />
  const flow = flowOf(lines, sync.line, sync.word)
  const done = lineFinished(sync, wordsOf(lines, sync.line))

  return (
    <div className={`kinetic ${done ? 'is-done' : ''}`}>
      <div className="kin-ride">
        {flow.map((f) => {
          const p = DEPTH[f.d]
          const style = {
            // Words further away sit closer to the centre, like a vanishing point.
            left: `calc(50% + ${(f.x * p.s).toFixed(2)}%)`,
            transform: `translate(-50%, -50%) translate(0, ${p.y}%) scale(${p.s})`,
            opacity: p.o,
            filter: p.blur ? `blur(${p.blur}px)` : 'none'
          } as CSSProperties
          return (
            <span key={f.id} className={`kin-word ${f.d === 0 ? 'kin-0' : f.d < 0 ? 'kin-out' : 'kin-ahead'}`} style={style}>
              <span className="kin-breathe">
                <span className="kin-punch">{f.text}</span>
              </span>
            </span>
          )
        })}
      </div>
    </div>
  )
}
