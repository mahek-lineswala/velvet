// Loads and saves user settings as JSON in Electron's userData folder
// (%APPDATA%\Velvet\settings.json on Windows). Saving is debounced because
// sliders in the settings window send many updates per second.

import { app } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_SETTINGS, LYRIC_STYLES, type Settings } from '../shared/types'

const file = (): string => join(app.getPath('userData'), 'settings.json')

export const isFirstRun = (): boolean => !existsSync(file())

export function loadSettings(): Settings {
  try {
    const merged = sanitize(JSON.parse(readFileSync(file(), 'utf8')) as Partial<Settings>)
    // Values from older versions that no longer exist fall back to the defaults.
    const oldStyle = merged.style as string
    if (oldStyle === 'classic' || oldStyle === 'clean') merged.style = 'kinetic'
    if (oldStyle === 'editorial') merged.style = 'code'
    if (!LYRIC_STYLES.includes(merged.style)) merged.style = DEFAULT_SETTINGS.style
    merged.shuffleStyles = merged.shuffleStyles === true
    if (!['normal', 'lower', 'upper'].includes(merged.textCase)) merged.textCase = DEFAULT_SETTINGS.textCase
    if (!['led', 'running', 'soft', 'both'].includes(merged.glowStyle)) merged.glowStyle = DEFAULT_SETTINGS.glowStyle
    if (!['multi', 'single'].includes(merged.beamColors)) merged.beamColors = DEFAULT_SETTINGS.beamColors
    if (!['fit', 'cover', 'blur'].includes(merged.ambientBackground)) merged.ambientBackground = DEFAULT_SETTINGS.ambientBackground
    return merged
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

/** Keeps only known keys, so old or unexpected values can't sneak in. */
export function sanitize(patch: Partial<Settings>, base: Settings = DEFAULT_SETTINGS): Settings {
  const out = { ...base }
  for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    if (patch[k] !== undefined) (out as Record<string, unknown>)[k] = patch[k]
  }
  return out
}

let timer: NodeJS.Timeout | null = null
export function saveSettings(s: Settings): void {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    try {
      writeFileSync(file(), JSON.stringify(s, null, 2))
    } catch (e) {
      console.error('[settings] save failed', e)
    }
  }, 300)
}
