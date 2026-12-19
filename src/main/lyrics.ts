// Fetches synced (LRC) lyrics from LRCLIB (https://lrclib.net), a free, open lyrics database.
// LRCLIB timings are per line; the renderer estimates per-word timing from them.

import type { LyricLine, LyricsPayload } from '../shared/types'

const UA = 'Velvet/0.1 (personal desktop lyrics overlay)'
const cache = new Map<string, LyricsPayload>()

interface LrclibTrack {
  trackName: string
  artistName: string
  duration: number
  syncedLyrics: string | null
}

export async function fetchLyrics(
  trackKey: string,
  title: string,
  artist: string,
  album: string | undefined,
  durationSec: number | undefined
): Promise<LyricsPayload> {
  const hit = cache.get(trackKey)
  if (hit) return hit

  const lrc =
    (await exactMatch(title, artist, album, durationSec)) ??
    (await searchMatch(cleanTitle(title), artist, durationSec))

  const payload: LyricsPayload = lrc
    ? { trackKey, lines: parseLrc(lrc), source: 'lrclib' }
    : { trackKey, lines: null, source: 'none' }
  cache.set(trackKey, payload)
  if (cache.size > 300) cache.delete(cache.keys().next().value!) // keep memory small
  return payload
}

async function exactMatch(title: string, artist: string, album?: string, duration?: number) {
  const q = new URLSearchParams({ track_name: title, artist_name: artist })
  if (album) q.set('album_name', album)
  if (duration && duration > 0) q.set('duration', String(Math.round(duration)))
  const track = await get<LrclibTrack>(`https://lrclib.net/api/get?${q}`)
  return track?.syncedLyrics ?? null
}

// Fallback: fuzzy search, then pick the synced result whose length is closest.
async function searchMatch(title: string, artist: string, duration?: number) {
  const q = new URLSearchParams({ track_name: title, artist_name: artist })
  const results = (await get<LrclibTrack[]>(`https://lrclib.net/api/search?${q}`)) ?? []
  const synced = results.filter((r) => r.syncedLyrics)
  if (!synced.length) return null
  if (duration) synced.sort((a, b) => Math.abs(a.duration - duration) - Math.abs(b.duration - duration))
  return synced[0].syncedLyrics
}

async function get<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA } })
    if (!res.ok) return null
    return (await res.json()) as T
  } catch (e) {
    console.error('[lyrics] request failed', e)
    return null
  }
}

/** "Song - Remastered 2011" / "Song (feat. X)" → "Song" so the search finds it. */
export function cleanTitle(t: string): string {
  return t
    .replace(/\s*[([].*?(feat\.|ft\.|with |remaster|live|version|edit|mix).*?[)\]]/gi, '')
    .replace(/\s+-\s+.*(remaster|live|version|edit|mix).*$/i, '')
    .trim()
}

/** Parses "[mm:ss.xx] text" lines. Lines with several timestamps are expanded. */
export function parseLrc(lrc: string): LyricLine[] {
  const out: LyricLine[] = []
  for (const raw of lrc.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)]
    if (!stamps.length) continue
    const text = raw.replace(/\[\d+:\d+(?:\.\d+)?\]/g, '').trim()
    for (const m of stamps) out.push({ time: Number(m[1]) * 60 + Number(m[2]), text })
  }
  return out.sort((a, b) => a.time - b.time)
}
