// Turns the analyser's frequency data into a 0..1 "glow level" that kicks on beats.
//
// How: measure bass energy (20–150 Hz) every frame, compare it with a slow
// running average. A sudden jump above the average = a beat → level jumps to 1,
// then decays smoothly. Between beats the level follows the bass loosely.

export interface BeatSample {
  level: number
  beat: boolean
}

export class BeatDetector {
  private bins: Uint8Array<ArrayBuffer>
  private average = 0
  private level = 0
  private lastBeatMs = 0

  private analyser: AnalyserNode
  /** 0..1 from settings: higher = softer kicks also count as beats. */
  sensitivity = 0.5

  constructor(analyser: AnalyserNode) {
    this.analyser = analyser
    this.bins = new Uint8Array(analyser.frequencyBinCount)
  }

  sample(nowMs: number): BeatSample {
    this.analyser.getByteFrequencyData(this.bins)

    // Which FFT bins cover 20–150 Hz depends on the sample rate (usually 48 kHz).
    const hzPerBin = this.analyser.context.sampleRate / this.analyser.fftSize
    const first = Math.max(1, Math.floor(20 / hzPerBin))
    const last = Math.max(first + 1, Math.ceil(150 / hzPerBin))
    let sum = 0
    for (let i = first; i <= last; i++) sum += this.bins[i]
    const bass = sum / (last - first + 1) / 255 // 0..1

    // Slow average (~0.5 s at 60 fps) = what "normal" bass sounds like right now.
    this.average = this.average * 0.97 + bass * 0.03

    // Sensitivity 0 → needs a 50% jump and loud bass; 1 → a 15% jump is enough.
    const jump = 1.5 - 0.35 * this.sensitivity
    const floor = 0.28 - 0.16 * this.sensitivity
    const beat = bass > floor && bass > this.average * jump && nowMs - this.lastBeatMs > 250
    if (beat) this.lastBeatMs = nowMs

    // Fast attack, slow release: jump up instantly, fall back gently.
    const target = beat ? 1 : Math.min(0.7, bass / Math.max(this.average * 1.5, 0.05)) * 0.7
    this.level = Math.max(this.level * 0.93, target)
    return { level: this.level, beat }
  }
}
