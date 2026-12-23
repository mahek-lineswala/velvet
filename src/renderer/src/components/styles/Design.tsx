// Design: an AI designs your lyrics live on a Figma-style canvas (like Google Stitch).
//  • Every lyric line becomes a new frame (artboard); the canvas pans to it and
//    the earlier frames stay on the canvas to the left.
//  • Words not sung yet are shimmering skeleton placeholders, like an AI that's
//    still generating. The "Velvet AI" multiplayer cursor moves to each word as
//    it's sung, draws a selection box with handles, and the word reveals.
//  • Each frame gets its own layout (left / centre / right / staggered), big
//    emphasis words, small filler words and a couple of generated shapes.
//  • On the Now Playing screen it's the full app: a top bar, a Layers panel and
//    a Design panel showing the selected word's X / Y / W / H, font and fill.
//  • On every kick the selection pulses and the AI cursor clicks (see .fx in styles.css).

import type { CSSProperties } from 'react'
import type { LyricLine } from '../../../../shared/types'
import { wordsOf } from '../../lib/sync'
import { seeded, wordState, type StyleProps } from './common'

/** Frame width is 100 units (cqw); height 62.5 (16:10). Text sits inside this box. */
const BOX = { x: 8, y: 9, w: 84, h: 44 }
const ALIGNS = ['left', 'center', 'right', 'stagger'] as const
const SMALL = new Set(['a', 'an', 'the', 'to', 'of', 'in', 'on', 'and', 'or', 'i', 'my', 'me', 'you', 'is', 'it', 'be', 'we', 'so', 'na', 've', 'ni', 'ke', 'ki', 'ka', 'te', 'nu', 'de'])

interface Placed {
  text: string
  /** Left / top in frame units. */
  x: number
  y: number
  /** Font size in frame units. */
  size: number
  /** Estimated width in frame units. */
  w: number
  accent: boolean
}

const charW = 0.56
const widthOf = (t: string, size: number): number => t.length * charW * size

/** Lays a line out as a small poster: sizes by emphasis, packed into rows, aligned per template. */
function layout(text: string[], seed: number): Placed[] {
  const rand = seeded(seed)
  const align = ALIGNS[seed % ALIGNS.length]
  const chars = text.reduce((n, t) => n + t.length, 0) || 1
  const base = Math.min(13, Math.sqrt((BOX.w * BOX.h * 0.42) / (0.6 * chars)))
  const longest = text.reduce((best, t, i) => (t.length > text[best].length ? i : best), 0)
  let sizes = text.map((t, i) =>
    i === longest ? base * 1.45 : SMALL.has(t.toLowerCase().replace(/[^a-z]/g, '')) ? base * 0.62 : base * (0.9 + rand() * 0.3)
  )
  sizes = sizes.map((s, i) => Math.min(s, BOX.w / (text[i].length * charW + 0.01)))

  const pack = (scale: number): { rows: number[][]; heights: number[] } => {
    const rows: number[][] = [[]]
    let used = 0
    text.forEach((t, i) => {
      const w = widthOf(t, sizes[i] * scale)
      const gap = rows[rows.length - 1].length ? 0.32 * sizes[i] * scale : 0
      if (rows[rows.length - 1].length && used + gap + w > BOX.w) {
        rows.push([])
        used = 0
      }
      used += (rows[rows.length - 1].length ? 0.32 * sizes[i] * scale : 0) + w
      rows[rows.length - 1].push(i)
    })
    return { rows, heights: rows.map((r) => Math.max(...r.map((i) => sizes[i] * scale)) * 1.02) }
  }
  let scale = 1
  let { rows, heights } = pack(scale)
  for (let tries = 0; tries < 6 && heights.reduce((a, b) => a + b, 0) > BOX.h; tries++) {
    scale *= 0.88
    ;({ rows, heights } = pack(scale))
  }

  const total = heights.reduce((a, b) => a + b, 0)
  let y = BOX.y + (BOX.h - total) / 2
  const out: Placed[] = []
  rows.forEach((row, r) => {
    const ws = row.map((i) => widthOf(text[i], sizes[i] * scale))
    const gaps = row.map((i, k) => (k ? 0.32 * sizes[i] * scale : 0))
    const rowW = ws.reduce((a, b) => a + b, 0) + gaps.reduce((a, b) => a + b, 0)
    const mode = align === 'stagger' ? (r % 2 ? 'right' : 'left') : align
    let x = mode === 'left' ? BOX.x : mode === 'right' ? BOX.x + BOX.w - rowW : BOX.x + (BOX.w - rowW) / 2
    row.forEach((i, k) => {
      x += gaps[k]
      const size = sizes[i] * scale
      // Sit words on a shared baseline within the row.
      out[i] = { text: text[i], x, y: y + heights[r] - size * 1.02, size, w: ws[k], accent: i === longest }
      x += ws[k]
    })
    y += heights[r]
  })
  return out
}

/** Non-empty lyric lines up to and including the current one, as [line index, ordinal]. */
function framesOf(lines: LyricLine[], line: number): number[] {
  const out: number[] = []
  for (let i = 0; i <= line && i < lines.length; i++) if (lines[i].text.trim()) out.push(i)
  return out
}

export function Design({ lines, sync, meta }: StyleProps) {
  const frames = framesOf(lines, sync.line)
  const ord = frames.length - 1
  const shown = frames.slice(-3)
  const cur = sync.line >= 0 && lines[sync.line]?.text.trim() ? sync.line : -1

  const words = cur >= 0 ? wordsOf(lines, cur) : []
  const placed = cur >= 0 ? layout(words.map((w) => w.text), cur * 7919 + 13) : []
  const active = sync.word >= 0 && sync.word < placed.length ? placed[sync.word] : null
  const generating = sync.word < words.length - 1

  // Selection numbers, as if the frame were 1440 px wide.
  const px = (v: number): number => Math.round(v * 14.4)

  return (
    <div className={`design ${generating ? 'is-generating' : ''}`}>
      <div className="ds-top">
        <span className="ds-logo">◆</span>
        <span className="ds-tools">
          <i>▸</i>
          <i>#</i>
          <i>▢</i>
          <i>T</i>
          <i>✎</i>
        </span>
        <span className="ds-file">
          {meta.album || 'Velvet'} / <b>{meta.title || 'Untitled'}</b>
        </span>
        <span className={`ds-ai ${generating ? 'on' : ''}`}>✦ {generating ? 'Velvet AI is designing…' : 'Design ready'}</span>
        <span className="ds-avatars">
          <i className="av-ai">AI</i>
          <i className="av-you">{(meta.artist || 'V')[0]}</i>
        </span>
      </div>

      <div className="ds-main">
        <aside className="ds-layers">
          <div className="ds-panel-title">Layers</div>
          {shown
            .slice(0, -1)
            .reverse()
            .map((i) => (
              <div key={i} className="ds-layer is-frame">
                <span className="ds-ic">#</span> {frameName(lines[i].text, frames.indexOf(i) + 1)}
              </div>
            ))}
          {cur >= 0 && (
            <>
              <div className="ds-layer is-frame is-open">
                <span className="ds-ic">#</span> {frameName(lines[cur].text, ord + 1)}
              </div>
              <div className="ds-layer is-child">
                <span className="ds-ic">○</span> Ellipse
              </div>
              {words.map((w, k) => (
                <div key={k} className={`ds-layer is-child is-${wordState(k, sync.word)}`}>
                  <span className="ds-ic">T</span> {w.text}
                </div>
              ))}
            </>
          )}
        </aside>

        <div className="ds-canvas">
          <div className="ds-pan" style={{ '--ord': ord } as CSSProperties}>
            {shown.map((i) => {
              const n = frames.indexOf(i)
              const isCur = i === cur
              const ws = wordsOf(lines, i)
              const pl = isCur ? placed : layout(ws.map((w) => w.text), i * 7919 + 13)
              const rand = seeded(i * 131 + 7)
              const shape = { '--sx': `${10 + rand() * 75}cqw`, '--sy': `${4 + rand() * 40}cqw`, '--sr': `${9 + rand() * 10}cqw` } as CSSProperties
              return (
                <div key={i} className={`ds-frame-wrap ${isCur ? 'is-current' : 'is-past'}`} style={{ '--n': n } as CSSProperties}>
                  <div className="ds-frame-label">
                    # {frameName(lines[i].text, n + 1)}
                  </div>
                  <div className="ds-frame">
                    <span className="ds-shape" style={shape} />
                    <span className="ds-tag">♪ {meta.title || 'Velvet'}</span>
                    <span className="ds-num">{String(n + 1).padStart(2, '0')}</span>
                    {pl.map((p, k) => {
                      const state = isCur ? wordState(k, sync.word) : 'sung'
                      const style = { left: `${p.x}cqw`, top: `${p.y}cqw`, fontSize: `${p.size}cqw` } as CSSProperties
                      if (state === 'unsung') {
                        return <span key={k} className="ds-skel" style={{ ...style, width: `${p.w}cqw`, height: `${p.size * 0.72}cqw`, top: `${p.y + p.size * 0.2}cqw` }} />
                      }
                      const dur = isCur ? Math.max(0.2, ws[k].end - ws[k].start) : 0
                      return (
                        <span
                          key={k}
                          className={`ds-word ${p.accent ? 'is-accent' : ''} ${state === 'active' ? 'is-active' : ''}`}
                          style={{ ...style, '--dur': `${dur}s` } as CSSProperties}
                        >
                          <span className="ds-txt">{p.text}</span>
                          {state === 'active' && (
                            <span className="ds-sel">
                              <i className="h tl" />
                              <i className="h tr" />
                              <i className="h bl" />
                              <i className="h br" />
                              <span className="ds-dim">
                                {px(p.w)} × {px(p.size)}
                              </span>
                            </span>
                          )}
                        </span>
                      )
                    })}
                    {active && (
                      <span className="ds-cursor" style={{ left: `${active.x + active.w}cqw`, top: `${active.y + active.size}cqw` } as CSSProperties}>
                        <svg viewBox="0 0 16 16" aria-hidden>
                          <path d="M1 1l5.2 13 1.9-5.4L13.5 6.7z" />
                        </svg>
                        <span className="ds-cursor-name">Velvet AI</span>
                        <span className="ds-click" />
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
          <span className="ds-you">
            <svg viewBox="0 0 16 16" aria-hidden>
              <path d="M1 1l5.2 13 1.9-5.4L13.5 6.7z" />
            </svg>
            <span className="ds-cursor-name">{meta.artist || 'You'}</span>
          </span>
        </div>

        <aside className="ds-props">
          <div className="ds-panel-title">Design</div>
          {active ? (
            <>
              <div className="ds-sec">Layer · Text</div>
              <div className="ds-grid">
                <span><i>X</i> {px(active.x)}</span>
                <span><i>Y</i> {px(active.y)}</span>
                <span><i>W</i> {px(active.w)}</span>
                <span><i>H</i> {px(active.size)}</span>
              </div>
              <div className="ds-sec">Typography</div>
              <div className="ds-field">Inter Display</div>
              <div className="ds-grid">
                <span>{active.accent ? 'Black' : 'Bold'}</span>
                <span>{px(active.size)}</span>
              </div>
              <div className="ds-sec">Fill</div>
              <div className="ds-field ds-fill">
                <i className={active.accent ? 'is-accent' : ''} /> {active.accent ? 'Album' : 'FFFFFF'} <em>100%</em>
              </div>
              <div className="ds-sec">Effects</div>
              <div className="ds-field">Drop shadow</div>
            </>
          ) : (
            <div className="ds-sec">Nothing selected</div>
          )}
        </aside>
      </div>
    </div>
  )
}

/** "Frame 12 — every streetlight…" */
function frameName(text: string, n: number): string {
  const short = text.split(/\s+/).slice(0, 3).join(' ')
  return `Frame ${n} — ${short.toLowerCase()}${text.split(/\s+/).length > 3 ? '…' : ''}`
}
