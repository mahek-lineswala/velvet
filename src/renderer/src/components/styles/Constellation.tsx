// Constellation: small, quiet words scattered like stars. Each word gets a tiny
// sparkle when it's sung and a hairline joins it to the previous one.

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { currentWords, lineFinished, seeded, wordState, type StyleProps } from './common'

interface StarNode {
  x: number // 0..100 (%)
  y: number
  /** Index of the star this one is joined to (-1 = first star). */
  parent: number
  labelBelow: boolean
  /** Star size, like the bright and faint stars in a real constellation. */
  size: number
}

type P = { x: number; y: number }

/**
 * Builds a real-looking constellation for a line of lyrics.
 *
 * Works in a box `aspect` wide and 1 tall (so distances are the same in every
 * direction). Each new word grows out of the previous word's star at a random
 * angle and distance, so the shape twists like a constellation but the line
 * always runs word → next word. A spot is only used if it stays inside the box, keeps clear of other
 * words (labels are wide, so we keep more room sideways) and its line doesn't
 * cross another line. The finished shape is centred and kept compact.
 */
function layout(count: number, seed: number, aspect: number): StarNode[] {
  if (count === 0) return []
  const rand = seeded(seed * 7919 + 3)
  const A = Math.max(1.2, aspect)
  // Start left of centre and drift generally rightwards (the way we read),
  // twisting and branching along the way.
  const pts: P[] = [{ x: count > 7 ? A * 0.4 : A * 0.3, y: 0.5 + (rand() - 0.5) * 0.4 }]
  const parent: number[] = [-1]
  const heading: number[] = [(rand() - 0.5) * 0.9]

  const clearOf = (p: P, rx: number, ry: number): boolean =>
    pts.every((q) => ((p.x - q.x) / rx) ** 2 + ((p.y - q.y) / ry) ** 2 >= 1)
  const crossesAny = (a: P, b: P): boolean =>
    pts.some((q, i) => parent[i] >= 0 && segmentsCross(a, b, pts[parent[i]], q))

  // Long lines can't just run rightwards; they curl back towards the middle instead.
  const long = count > 7
  const forward = long ? 0.15 : 0.55
  const centrePull = long ? 0.35 : 0.05

  for (let k = 1; k < count; k++) {
    // Every word joins only the word before it, so the line traces the lyric in order.
    const from = k - 1
    let best: { p: P; ang: number; score: number } | null = null
    // First try a natural twist; if there's no room, allow sharper turns
    // (even doubling back), then relax the spacing a little.
    for (const [relax, freeTurn] of [
      [1, false],
      [1, true],
      [0.8, true],
      [0.62, true]
    ] as const) {
      for (let tries = 0; tries < 48; tries++) {
        const ang = freeTurn
          ? heading[from] + (rand() - 0.5) * Math.PI * 2
          : Math.max(-2.1, Math.min(2.1, heading[from] + (rand() - 0.5) * Math.PI * 1.4))
        const len = 0.26 + rand() * 0.24
        const p = { x: pts[from].x + Math.cos(ang) * len * 1.25, y: pts[from].y + Math.sin(ang) * len }
        if (p.x < 0.12 || p.x > A - 0.12 || p.y < 0.08 || p.y > 0.92) continue
        // Room around each word: wide sideways (labels are wide), less up/down.
        if (!clearOf(p, 0.44 * relax, 0.2 * relax)) continue
        if (crossesAny(pts[from], p)) continue
        const score =
          (p.x - pts[from].x) * forward - Math.abs(p.x - A / 2) * centrePull - Math.abs(p.y - 0.5) * 0.35 + rand() * 0.5
        if (!best || score > best.score) best = { p, ang, score }
      }
      if (best) break
    }
    if (!best) {
      // Still nowhere: take the free spot that's furthest from every other word.
      let far = { p: { x: A / 2, y: 0.5 }, d: -1 }
      for (let gx = 0.15; gx < A - 0.1; gx += 0.1) {
        for (let gy = 0.1; gy <= 0.9; gy += 0.1) {
          const d = Math.min(...pts.map((q) => Math.hypot((gx - q.x) / 0.44, (gy - q.y) / 0.2)))
          if (d > far.d) far = { p: { x: gx, y: gy }, d }
        }
      }
      best = { p: far.p, ang: heading[from], score: 0 }
    }
    pts.push(best.p)
    parent.push(from)
    heading.push(best.ang)
  }

  // Centre the shape in the box.
  const xs = pts.map((p) => p.x)
  const ys = pts.map((p) => p.y)
  const dx = A / 2 - (Math.min(...xs) + Math.max(...xs)) / 2
  const dy = 0.5 - (Math.min(...ys) + Math.max(...ys)) / 2

  return pts.map((p, k) => {
    // Label on whichever side (above/below) has fewer lines leaving the star.
    const neighbours = pts.filter((_, i) => parent[i] === k || i === parent[k])
    const up = neighbours.filter((q) => q.y < p.y - 0.03).length
    const down = neighbours.filter((q) => q.y > p.y + 0.03).length
    return {
      x: ((p.x + dx) / A) * 100,
      y: (p.y + dy) * 100,
      parent: parent[k],
      labelBelow: up > down,
      size: k === 0 ? 1.25 : 0.7 + rand() * 0.55
    }
  })
}

/** Do segments ab and cd cross (sharing an end point doesn't count)? */
function segmentsCross(a: P, b: P, c: P, d: P): boolean {
  const same = (p: P, q: P): boolean => Math.abs(p.x - q.x) < 1e-6 && Math.abs(p.y - q.y) < 1e-6
  if (same(a, c) || same(a, d) || same(b, c) || same(b, d)) return false
  const cross = (o: P, p: P, q: P): number => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x)
  const d1 = cross(c, d, a)
  const d2 = cross(c, d, b)
  const d3 = cross(a, b, c)
  const d4 = cross(a, b, d)
  return d1 * d2 < 0 && d3 * d4 < 0
}

const STAR = 'M12 0C12.9 8.2 15.8 11.1 24 12C15.8 12.9 12.9 15.8 12 24C11.1 15.8 8.2 12.9 0 12C8.2 11.1 11.1 8.2 12 0Z'

/** Element size in px, so the SVG hairlines stay exactly 1px. */
function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ w: 1, h: 1 })
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, size] as const
}

export function Constellation({ lines, sync }: StyleProps) {
  const words = currentWords(lines, sync)
  const [skyRef, { w, h }] = useSize<HTMLDivElement>()
  const aspect = Math.round((w / Math.max(1, h)) * 4) / 4 // rounded so tiny resizes don't reshuffle
  const nodes = useMemo(() => layout(words.length, sync.line, aspect), [words.length, sync.line, aspect])

  return (
    <div className={`sky ${lineFinished(sync, words) ? 'is-done' : ''}`}>
      {/* Measured area: stars and hairlines share exactly the same box. */}
      <div ref={skyRef} className="sky-area">
      <div key={sync.line} className="sky-inner">
        <svg className="sky-lines" viewBox={`0 0 ${w} ${h}`}>
          {nodes.map((n, k) => {
            if (n.parent < 0) return null
            const a = nodes[n.parent]
            // The line to a star draws in when that star's word is sung.
            return (
              <line
                key={k}
                x1={(a.x / 100) * w}
                y1={(a.y / 100) * h}
                x2={(n.x / 100) * w}
                y2={(n.y / 100) * h}
                pathLength={1}
                className={`sky-link ${k <= sync.word ? 'on' : ''}`}
              />
            )
          })}
        </svg>
        {words.map((wd, k) => {
          const n = nodes[k]
          if (!n) return null
          const state = wordState(k, sync.word)
          return (
            <div
              key={k}
              className={`star is-${state}`}
              style={{ left: `${n.x}%`, top: `${n.y}%`, '--sz': n.size.toFixed(2) } as CSSProperties}
            >
              <svg className="star-glyph" viewBox="0 0 24 24" aria-hidden>
                <path d={STAR} />
              </svg>
              <span className={`word ${state} star-label ${n.labelBelow ? 'below' : ''}`}>{wd.text}</span>
            </div>
          )
        })}
      </div>
      </div>
    </div>
  )
}
