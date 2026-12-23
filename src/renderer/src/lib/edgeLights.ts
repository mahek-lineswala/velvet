// Neon edge lights.
//
// The lyrics window opens four thin, transparent, click-through windows along the
// screen borders (window.open → same process, so we can draw into them directly)
// and paints them from ONE animation loop:
//   • beams – one or two neon comets racing around the border, white-hot head,
//             long fading tail; each edge has its own colour (or your picked colour)
//   • led   – a bright LED strip all the way around with a soft bloom of light
//   • glow  – a thin neon line around the screen with soft light spilling inward
// In beat mode the beams get brighter and thicker on every kick.
// When nothing is playing the loop fades out and stops completely (0% CPU).
//
// Speed: each edge window has two canvases. The soft light is drawn as plain wide
// lines on a "glow" canvas that the GPU blurs with a CSS filter; the sharp line
// goes on a "core" canvas. No per-stroke blur, so it stays smooth at 60 fps.

import type { BeamColors, EdgesGeom, GlowMode, GlowStyle, Side } from '../../../shared/types'
import { MULTI_HUES, SIDES } from '../../../shared/types'
import { beatBus } from './beatBus'

export interface EdgeOptions {
  enabled: boolean
  playing: boolean
  style: GlowStyle
  mode: GlowMode
  strength: number
  sensitivity: number
  beamSeconds: number
  colors: BeamColors
  /** Single-colour mode: beam colour and glow colour (hex). */
  color: string
  glowColor: string
  beamCount: 1 | 2
}

/** A colour: hue + saturation (lightness is set per layer). */
interface Tint {
  h: number
  s: number
}

interface Layer {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
}

/** One edge window: a GPU-blurred glow canvas under a sharp core canvas. */
interface Surface {
  win: Window
  glow: Layer
  core: Layer
}

const INSET = 3 // px from the very edge of the screen (keeps the whole beam visible)
const BEAM_WIDTH = 0.5 // beam thickness (fixed)
const GLOW_BLUR = 9 // softness of the glow in px (done by the GPU)

export class EdgeLights {
  private surfaces = new Map<Side, Surface>()
  private geom: EdgesGeom | null = null
  private opts: EdgeOptions
  private frame = 0
  private intensity = 0
  private level = 0
  /** Unsubscribe from the shared beat (null = not listening). */
  private beatOff: (() => void) | null = null
  private beatLevel = 0

  constructor(opts: EdgeOptions) {
    this.opts = opts
  }

  setGeom(g: EdgesGeom): void {
    this.geom = g
    this.kick()
  }

  update(opts: EdgeOptions): void {
    this.opts = opts
    this.syncWindows()
    this.syncAudio()
    this.kick()
  }

  destroy(): void {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    for (const s of this.surfaces.values()) s.win.close()
    this.surfaces.clear()
    this.beatOff?.()
    this.beatOff = null
  }

  /* ---------- windows ---------- */

  private syncWindows(): void {
    for (const side of SIDES) {
      const has = this.surfaces.get(side)
      if (this.opts.enabled && (!has || has.win.closed)) this.open(side)
      if (!this.opts.enabled && has) {
        has.win.close()
        this.surfaces.delete(side)
      }
    }
  }

  private open(side: Side): void {
    const win = window.open('about:blank', `velvet-edge-${side}`)
    if (!win) return
    const doc = win.document
    doc.documentElement.style.cssText = 'margin:0;height:100%;background:transparent;overflow:hidden'
    doc.body.style.cssText = 'margin:0;height:100%;background:transparent;overflow:hidden;position:relative'
    const layer = (filter: string): Layer | null => {
      const canvas = doc.createElement('canvas')
      canvas.style.cssText = `position:absolute;inset:0;width:100%;height:100%;${filter}`
      doc.body.appendChild(canvas)
      const ctx = canvas.getContext('2d')
      return ctx ? { canvas, ctx } : null
    }
    const glow = layer(`filter:blur(${GLOW_BLUR}px)`)
    const core = layer('')
    if (glow && core) this.surfaces.set(side, { win, glow, core })
  }

  /* ---------- audio ---------- */

  private syncAudio(): void {
    const want = this.opts.enabled && this.opts.mode === 'beat'
    if (want && !this.beatOff) this.beatOff = beatBus.subscribe((f) => (this.beatLevel = f.level))
    if (!want && this.beatOff) {
      this.beatOff()
      this.beatOff = null
    }
  }

  /* ---------- loop ---------- */

  private kick(): void {
    if (!this.frame && this.opts.enabled) this.frame = requestAnimationFrame(this.tick)
  }

  private tick = (now: number): void => {
    const o = this.opts
    if (o.mode === 'beat' && beatBus.live) {
      beatBus.sensitivity = o.sensitivity
      this.level = o.playing ? this.beatLevel : 0
    } else if (o.mode === 'breathe' || o.mode === 'beat') {
      this.level = 0.5 + 0.5 * Math.sin(now / 800)
    } else {
      this.level = 0
    }

    const base = o.mode === 'static' ? 1 : 0.62 + 0.38 * this.level
    const target = o.enabled && o.playing ? o.strength * base : 0
    this.intensity += (target - this.intensity) * (target > this.intensity ? 0.35 : 0.06)

    if (target === 0 && this.intensity < 0.004) {
      // Faded out: clear once and stop the loop until music plays again.
      for (const s of this.surfaces.values()) {
        for (const l of [s.glow, s.core]) l.ctx.clearRect(0, 0, l.canvas.width, l.canvas.height)
      }
      this.intensity = 0
      this.frame = 0
      return
    }

    for (const [side, s] of this.surfaces) this.draw(side, s, now / 1000)
    this.frame = requestAnimationFrame(this.tick)
  }

  /* ---------- drawing ---------- */

  /** Colour of each edge: red/blue/purple/green, or the picked beam / glow colour everywhere. */
  private edgeTints(kind: 'beam' | 'glow'): Record<Side, Tint> {
    if (this.opts.colors === 'single') {
      const t = hexToTint(kind === 'beam' ? this.opts.color : this.opts.glowColor)
      return { top: t, right: t, bottom: t, left: t }
    }
    return {
      top: { h: MULTI_HUES.top, s: 100 },
      right: { h: MULTI_HUES.right, s: 100 },
      bottom: { h: MULTI_HUES.bottom, s: 100 },
      left: { h: MULTI_HUES.left, s: 100 }
    }
  }

  private draw(side: Side, s: Surface, t: number): void {
    const g = this.geom
    if (!g) return
    const r = g.rects[side]
    const dpr = s.win.devicePixelRatio || 1
    const pw = Math.max(1, Math.round(r.width * dpr))
    const ph = Math.max(1, Math.round(r.height * dpr))
    for (const l of [s.glow, s.core]) {
      // Keep each canvas at the screen's real pixel density (Windows display scaling
      // can apply after the window opens; a too-small canvas would look jagged).
      if (l.canvas.width !== pw || l.canvas.height !== ph) {
        l.canvas.width = pw
        l.canvas.height = ph
      }
      l.ctx.setTransform(1, 0, 0, 1, 0, 0)
      l.ctx.clearRect(0, 0, pw, ph)
      // Draw in whole-screen coordinates; each strip only shows its own part.
      l.ctx.setTransform(dpr, 0, 0, dpr, -r.x * dpr, -r.y * dpr)
      l.ctx.globalCompositeOperation = 'lighter' // light adds up, like real neon
    }

    const I = this.intensity
    const beam = this.edgeTints('beam')
    const glow = this.edgeTints('glow')
    const path = new Perimeter(g.width, g.height)
    const style = this.opts.style
    const widen = BEAM_WIDTH * (1 + 0.6 * this.level)

    if (style === 'led') this.drawLed(s, path, r, g.width, g.height, g.thickness, beam, glow, I)
    if (style === 'soft' || style === 'both') this.drawSoft(s, path, r, g.width, g.height, g.thickness, glow, I)
    if (style === 'running' || style === 'both') {
      // A faint line so the border is always hinted, then the beams.
      for (const p of path.pieces(0, path.length)) if (crosses(p, r)) tube(s, p, glow[p.side], 1, 1, I * 0.18, BEAM_WIDTH)
      this.drawBeams(s, path, r, t, beam, I, widen)
    }
  }

  /** LED strip: a solid bright line all round (beam colour) with a wide bloom (glow colour). */
  private drawLed(
    s: Surface,
    path: Perimeter,
    view: Box,
    W: number,
    H: number,
    T: number,
    beam: Record<Side, Tint>,
    glow: Record<Side, Tint>,
    I: number
  ): void {
    // Light spilling onto the screen (on the blurred layer, so it's extra soft).
    const g = s.glow.ctx
    const a = 0.42 * I
    const fill = (x0: number, y0: number, x1: number, y1: number, tint: Tint, rx: number, ry: number, rw: number, rh: number): void => {
      const lg = g.createLinearGradient(x0, y0, x1, y1)
      lg.addColorStop(0, neon(tint, a, 62))
      lg.addColorStop(0.45, neon(tint, a * 0.25, 62))
      lg.addColorStop(1, neon(tint, 0))
      g.fillStyle = lg
      g.fillRect(rx, ry, rw, rh)
    }
    fill(0, 0, 0, T, glow.top, 0, 0, W, T)
    fill(0, H, 0, H - T, glow.bottom, 0, H - T, W, T)
    fill(0, 0, T, 0, glow.left, 0, 0, T, H)
    fill(W, 0, W - T, 0, glow.right, W - T, 0, T, H)

    for (const p of path.pieces(0, path.length)) {
      if (!crosses(p, view)) continue
      const line = (ctx: CanvasRenderingContext2D, width: number, color: string): void => {
        ctx.beginPath()
        ctx.moveTo(p.x0, p.y0)
        ctx.lineTo(p.x1, p.y1)
        ctx.lineWidth = width
        ctx.lineCap = 'square'
        ctx.strokeStyle = color
        ctx.stroke()
      }
      line(g, 22, neon(glow[p.side], 0.9 * I, 60)) // bloom (GPU-blurred)
      line(s.core.ctx, 5, neon(beam[p.side], 0.95 * I, 66)) // the LED strip
      line(s.core.ctx, 1.6, `rgba(255,255,255,${(0.85 * I).toFixed(3)})`) // hot centre
    }
  }

  private drawSoft(s: Surface, path: Perimeter, view: Box, W: number, H: number, T: number, tints: Record<Side, Tint>, I: number): void {
    const ctx = s.core.ctx
    const a = 0.28 * I
    const fill = (x0: number, y0: number, x1: number, y1: number, tint: Tint, rx: number, ry: number, rw: number, rh: number): void => {
      const lg = ctx.createLinearGradient(x0, y0, x1, y1)
      lg.addColorStop(0, neon(tint, a))
      lg.addColorStop(1, neon(tint, 0))
      ctx.fillStyle = lg
      ctx.fillRect(rx, ry, rw, rh)
    }
    fill(0, 0, 0, T, tints.top, 0, 0, W, T)
    fill(0, H, 0, H - T, tints.bottom, 0, H - T, W, T)
    fill(0, 0, T, 0, tints.left, 0, 0, T, H)
    fill(W, 0, W - T, 0, tints.right, W - T, 0, T, H)
    // Thin neon line along each edge.
    for (const p of path.pieces(0, path.length)) if (crosses(p, view)) tube(s, p, tints[p.side], 1, 1, I * 0.6, BEAM_WIDTH)
  }

  private drawBeams(s: Surface, path: Perimeter, view: Box, t: number, tints: Record<Side, Tint>, I: number, widen: number): void {
    const speed = path.length / this.opts.beamSeconds
    const tail = path.length * (0.18 + 0.06 * this.level)
    // Tail brightness: 0 at the end → 1 at the head.
    const fade = (f: number): number => Math.pow(Math.max(0, Math.min(1, f)), 1.35)
    const count = this.opts.beamCount

    for (let i = 0; i < count; i++) {
      const head = t * speed + (i * path.length) / count
      // Split at the corners; each straight piece takes the colour of its edge.
      for (const p of path.pieces(head - tail, head)) {
        if (crosses(p, view)) tube(s, p, tints[p.side], fade(p.s0 / tail), fade(p.s1 / tail), I, widen)
      }
      // White-hot head in the colour of the edge it's on.
      const [hx, hy, side] = path.at(head)
      if (hx > view.x - 80 && hx < view.x + view.width + 80 && hy > view.y - 80 && hy < view.y + view.height + 80) {
        const tint = tints[side]
        for (const [ctx, rad, a] of [
          [s.glow.ctx, 36, 0.9],
          [s.core.ctx, 12, 1]
        ] as const) {
          const rg = ctx.createRadialGradient(hx, hy, 0, hx, hy, rad)
          rg.addColorStop(0, `rgba(255,255,255,${(a * I).toFixed(3)})`)
          rg.addColorStop(0.35, neon(tint, 0.8 * a * I, 72))
          rg.addColorStop(1, neon(tint, 0))
          ctx.fillStyle = rg
          ctx.fillRect(hx - rad, hy - rad, rad * 2, rad * 2)
        }
      }
    }
  }
}

type Box = { x: number; y: number; width: number; height: number }

/**
 * One straight neon tube. f0/f1 = brightness at each end (for fading tails).
 * Glow canvas: a wide coloured line (the GPU blurs it into soft light).
 * Core canvas: the sharp coloured line and a thin white-hot centre.
 */
function tube(s: Surface, p: Piece, tint: Tint, f0: number, f1: number, I: number, widen: number): void {
  if (Math.max(f0, f1) * I < 0.004) return
  const line = (ctx: CanvasRenderingContext2D, width: number, c0: string, c1: string): void => {
    const g = ctx.createLinearGradient(p.x0, p.y0, p.x1, p.y1)
    g.addColorStop(0, c0)
    g.addColorStop(1, c1)
    ctx.beginPath()
    ctx.moveTo(p.x0, p.y0)
    ctx.lineTo(p.x1, p.y1)
    ctx.lineWidth = width
    ctx.lineCap = 'butt'
    ctx.strokeStyle = g
    ctx.stroke()
  }
  const w = Math.max(0.5, widen)
  line(s.glow.ctx, 16 * w, neon(tint, 0.8 * f0 * I, 58), neon(tint, 0.8 * f1 * I, 58))
  line(s.core.ctx, 4 * w, neon(tint, f0 * I, 64), neon(tint, f1 * I, 64))
  line(s.core.ctx, 1.3, `rgba(255,255,255,${(f0 * f0 * I).toFixed(3)})`, `rgba(255,255,255,${(f1 * f1 * I).toFixed(3)})`)
}

/** A glowing version of a colour (multicolour hues are fully saturated). */
function neon(t: Tint, alpha: number, light = 60): string {
  return `hsla(${t.h.toFixed(0)}, ${t.s.toFixed(0)}%, ${light}%, ${Math.max(0, alpha).toFixed(3)})`
}

/** "#00e5ff" → hue + saturation. Greys/white keep 0% saturation, so white stays white. */
function hexToTint(hex: string): Tint {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex)
  if (!m) return { h: 330, s: 100 }
  const [r, g, b] = [1, 2, 3].map((i) => parseInt(m[i], 16) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  if (d < 0.08) return { h: 0, s: 0 }
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) * 60 : max === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60
  return { h, s: 100 }
}

/** A straight piece of the border; s0/s1 = distance from the start of the stretch. */
interface Piece {
  x0: number
  y0: number
  x1: number
  y1: number
  s0: number
  s1: number
  side: Side
}

/** Does a straight piece pass near this strip? */
function crosses(p: Piece, v: { x: number; y: number; width: number; height: number }): boolean {
  const pad = 60
  const minX = Math.min(p.x0, p.x1), maxX = Math.max(p.x0, p.x1)
  const minY = Math.min(p.y0, p.y1), maxY = Math.max(p.y0, p.y1)
  return maxX > v.x - pad && minX < v.x + v.width + pad && maxY > v.y - pad && minY < v.y + v.height + pad
}

/** The screen border as one loop: top (→), right (↓), bottom (←), left (↑). */
class Perimeter {
  readonly length: number
  private w: number
  private h: number
  private corners: number[]

  constructor(
    private W: number,
    private H: number
  ) {
    this.w = W - 2 * INSET
    this.h = H - 2 * INSET
    this.length = 2 * (this.w + this.h)
    this.corners = [0, this.w, this.w + this.h, 2 * this.w + this.h]
  }

  /** Point at distance s along the loop, and which edge it's on. */
  at(s: number): [number, number, Side] {
    const L = this.length
    let d = ((s % L) + L) % L
    const { w, h, W, H } = this
    if (d < w) return [INSET + d, INSET, 'top']
    d -= w
    if (d < h) return [W - INSET, INSET + d, 'right']
    d -= h
    if (d < w) return [W - INSET - d, H - INSET, 'bottom']
    d -= w
    return [INSET, H - INSET - d, 'left']
  }

  /** The stretch from a to b split into straight pieces at the corners. */
  pieces(a: number, b: number): Piece[] {
    const L = this.length
    const start = ((a % L) + L) % L
    const span = b - a
    // Break points: the start, every corner inside the stretch, the end.
    const cuts = [0]
    for (const c of [...this.corners, ...this.corners.map((x) => x + L), ...this.corners.map((x) => x + 2 * L)]) {
      const off = c - start
      if (off > 0 && off < span) cuts.push(off)
    }
    cuts.push(span)
    cuts.sort((x, y) => x - y)
    const out: Piece[] = []
    for (let i = 1; i < cuts.length; i++) {
      const s0 = cuts[i - 1]
      const s1 = cuts[i]
      if (s1 - s0 < 0.01) continue
      const [x0, y0, side] = this.at(a + s0 + 0.001) // side of the piece = side just after its start
      const [x1, y1] = this.at(a + s1 - 0.001)
      out.push({ x0, y0, x1, y1, s0, s1, side })
    }
    return out
  }
}
