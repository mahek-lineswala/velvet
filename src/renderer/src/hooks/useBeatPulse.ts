// Puts the beat on an element so CSS can animate with the music:
//   --beat  0..1 bass level (updated ~30x a second, only when it changes)
//   .kick   class re-added on every kick, which restarts CSS "punch" animations
// No React re-renders — it writes straight to the element.

import { useEffect, type RefObject } from 'react'
import { beatBus } from '../lib/beatBus'

export function useBeatPulse(ref: RefObject<HTMLElement | null>, enabled: boolean, sensitivity: number): void {
  useEffect(() => {
    if (!enabled) return
    beatBus.sensitivity = sensitivity
    let lastLevel = -1
    let lastWrite = 0
    const off = beatBus.subscribe(({ level, beat, now }) => {
      const el = ref.current
      if (!el) return
      if (beat) {
        el.classList.remove('kick')
        void el.offsetWidth // restart the animation
        el.classList.add('kick')
      }
      if (now - lastWrite > 33 && Math.abs(level - lastLevel) > 0.02) {
        el.style.setProperty('--beat', level.toFixed(2))
        lastLevel = level
        lastWrite = now
      }
    })
    return () => {
      off()
      ref.current?.style.setProperty('--beat', '0')
    }
  }, [enabled, sensitivity, ref])
}
