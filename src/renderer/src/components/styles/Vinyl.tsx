// Vinyl: the cover becomes the label of a spinning record, with a tone arm.
//  • The line being sung curves along an arc over the record, each word
//    lighting up as it's sung. Every new line swings in around the record
//    while the last one swings away.
//  • The record spins while music plays and stops when it's paused; the tone
//    arm lifts off when paused. The record glows and the arm nudges with the beat.

import { useId, type CSSProperties } from 'react'
import { wordsOf } from '../../lib/sync'
import { lineFinished, wordState, type StyleProps } from './common'

/** SVG units: the stage is 1000 × 1000 with the record in the middle. */
const C = 500
const pt = (r: number, deg: number): string => {
  const a = (deg * Math.PI) / 180
  return `${(C + r * Math.cos(a)).toFixed(1)} ${(C + r * Math.sin(a)).toFixed(1)}`
}
/** A clockwise arc over the top of the record, from `from`° to `to`° (270° = top). */
const arc = (r: number, from: number, to: number): string => `M ${pt(r, from)} A ${r} ${r} 0 0 1 ${pt(r, to)}`

const CUR = { r: 372, from: 196, to: 344 }
const PREV = { r: 452, from: 206, to: 334 }
const arcLen = (a: { r: number; from: number; to: number }): number => (a.r * (a.to - a.from) * Math.PI) / 180

/** Font size that fits `text` along an arc. */
const fit = (text: string, a: typeof CUR, max: number): number => Math.min(max, arcLen(a) / (Math.max(4, text.length) * 0.56))

export function Vinyl({ lines, sync, playing }: StyleProps) {
  const id = useId().replace(/:/g, '')
  const cur = sync.line >= 0 && lines[sync.line]?.text.trim() ? sync.line : -1
  let prev = -1
  for (let i = (cur >= 0 ? cur : sync.line) - 1; i >= 0; i--) {
    if (lines[i]?.text.trim()) {
      prev = i
      break
    }
  }
  const words = cur >= 0 ? wordsOf(lines, cur) : []
  const done = cur >= 0 && lineFinished(sync, words)

  return (
    <div className={`vinyl ${playing ? 'is-playing' : ''} ${done ? 'is-done' : ''}`}>
      <div className="vy-stage">
        <div className="vy-disc">
          <div className="vy-label" />
          <div className="vy-hole" />
        </div>
        <div className="vy-shine" />
        <div className="vy-arm">
          <span className="vy-pivot" />
          <span className="vy-rod" />
          <span className="vy-head" />
        </div>
        <svg className="vy-text" viewBox="0 0 1000 1000" aria-hidden>
          <defs>
            <path id={`${id}c`} d={arc(CUR.r, CUR.from, CUR.to)} />
            <path id={`${id}p`} d={arc(PREV.r, PREV.from, PREV.to)} />
          </defs>
          {prev >= 0 && (
            <g key={`p${prev}`} className="vy-line is-prev">
              <text fontSize={fit(lines[prev].text, PREV, 40)}>
                <textPath href={`#${id}p`} startOffset="50%" textAnchor="middle">
                  {lines[prev].text}
                </textPath>
              </text>
            </g>
          )}
          {cur >= 0 && (
            <g key={`c${cur}`} className="vy-line is-cur" style={{ '--n': cur } as CSSProperties}>
              <text fontSize={fit(lines[cur].text, CUR, 64)}>
                <textPath href={`#${id}c`} startOffset="50%" textAnchor="middle">
                  {words.map((w, k) => (
                    <tspan key={k} className={`vy-w is-${wordState(k, sync.word)}`}>
                      {(k ? ' ' : '') + w.text}
                    </tspan>
                  ))}
                </textPath>
              </text>
            </g>
          )}
        </svg>
      </div>
    </div>
  )
}
