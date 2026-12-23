// Warp-speed streaks for the Kinetic style on the Now Playing screen: thin
// light streaks flying out from the centre, tinted with the album colour.
// Pauses when the music pauses.

import { useEffect, useRef } from 'react'

interface Streak {
  angle: number
  dist: number // 0..1 from the centre to the corner
  speed: number
  len: number
}

export function Warp({ playing, color }: { playing: boolean; color: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const live = useRef({ playing, color })
  live.current = { playing, color }

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const streaks: Streak[] = Array.from({ length: 90 }, () => spawn(Math.random()))
    let frame = 0
    let last = performance.now()

    const tick = (now: number): void => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const dpr = window.devicePixelRatio || 1
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr)
      if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      const cx = w / 2
      const cy = h * 0.55
      const R = Math.hypot(w, h) / 2
      ctx.lineCap = 'round'
      for (const s of streaks) {
        if (live.current.playing) s.dist += s.speed * dt * (0.3 + s.dist) // speeds up as it flies out
        if (s.dist > 1.1) Object.assign(s, spawn(0))
        const r0 = s.dist * R
        const r1 = Math.max(0, r0 - s.len * R * (0.2 + s.dist))
        const a = Math.min(1, s.dist * 2.5) * 0.55
        ctx.strokeStyle = `rgba(255,255,255,${a.toFixed(3)})`
        ctx.lineWidth = 0.6 + s.dist * 1.6
        ctx.beginPath()
        ctx.moveTo(cx + Math.cos(s.angle) * r1, cy + Math.sin(s.angle) * r1)
        ctx.lineTo(cx + Math.cos(s.angle) * r0, cy + Math.sin(s.angle) * r0)
        ctx.stroke()
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  return <canvas ref={ref} className="warp" style={{ ['--warp' as string]: color }} />
}

function spawn(dist: number): Streak {
  return { angle: Math.random() * Math.PI * 2, dist: 0.05 + dist, speed: 0.25 + Math.random() * 0.45, len: 0.04 + Math.random() * 0.08 }
}
