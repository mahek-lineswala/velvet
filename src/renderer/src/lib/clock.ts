// Works out the current playback position between helper updates.
// Windows reports a position plus the time it was measured (updatedAtMs).
// While playing, the real position is that plus the time that has passed since.

import type { NowPlaying } from '../../../shared/types'

export class PlaybackClock {
  private np: NowPlaying = { active: false }
  /** Local time when we received the last update (fallback if updatedAtMs is missing). */
  private receivedAt = 0

  update(np: NowPlaying): void {
    this.np = np
    this.receivedAt = Date.now()
  }

  get playing(): boolean {
    return !!(this.np.active && this.np.playing)
  }

  /** Current position in seconds. */
  now(): number {
    const { positionSec = 0, updatedAtMs, durationSec } = this.np
    if (!this.playing) return positionSec

    // Some apps send 0 or a stale timestamp; then count from when we got the update.
    const measuredAt = updatedAtMs && updatedAtMs > 0 ? updatedAtMs : this.receivedAt
    const t = positionSec + (Date.now() - measuredAt) / 1000
    return durationSec && durationSec > 0 ? Math.min(t, durationSec) : t
  }
}
