// One shared beat source per window. Whoever needs the beat (the edge lights,
// the lyric animations) subscribes; audio capture starts with the first
// subscriber and stops with the last, so it's never captured twice.

import { startLoopback, type LoopbackHandle } from './audio'
import { BeatDetector } from './beat'

export interface BeatFrame {
  /** 0..1, jumps to 1 on a kick and falls back smoothly. */
  level: number
  /** True on the frame a kick is detected. */
  beat: boolean
  now: number
}

type Listener = (f: BeatFrame) => void

class BeatBus {
  private listeners = new Set<Listener>()
  private audio: LoopbackHandle | null = null
  private detector: BeatDetector | null = null
  private starting = false
  private frame = 0
  /** 0..1 from settings: higher = softer kicks count as beats. */
  sensitivity = 0.5

  /** True once system audio is being analysed (false = capture unavailable). */
  get live(): boolean {
    return !!this.detector
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener)
    this.ensureRunning()
    return () => {
      this.listeners.delete(listener)
      if (!this.listeners.size) this.stop()
    }
  }

  private ensureRunning(): void {
    if (!this.audio && !this.starting) {
      this.starting = true
      startLoopback()
        .then((h) => {
          if (!this.listeners.size) return h.stop()
          this.audio = h
          this.detector = new BeatDetector(h.analyser)
        })
        .catch((e) => console.warn('[beat] loopback audio unavailable', e))
        .finally(() => (this.starting = false))
    }
    if (!this.frame) this.frame = requestAnimationFrame(this.tick)
  }

  private tick = (now: number): void => {
    let frame: BeatFrame = { level: 0, beat: false, now }
    if (this.detector) {
      this.detector.sensitivity = this.sensitivity
      const s = this.detector.sample(now)
      frame = { level: s.level, beat: s.beat, now }
    }
    for (const l of this.listeners) l(frame)
    this.frame = this.listeners.size ? requestAnimationFrame(this.tick) : 0
  }

  private stop(): void {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    this.audio?.stop()
    this.audio = null
    this.detector = null
  }
}

export const beatBus = new BeatBus()
