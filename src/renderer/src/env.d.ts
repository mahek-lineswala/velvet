// Tells TypeScript that window.velvet (from the preload script) exists.
import type { VelvetApi } from '../../shared/types'

declare global {
  interface Window {
    velvet: VelvetApi
  }
}
export {}
