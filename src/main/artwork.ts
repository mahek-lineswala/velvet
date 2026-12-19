// Finds a high-resolution cover for the current track.
// Windows only gives us Spotify's ~300px thumbnail, which looks blurry full-screen.
//
// Tries, in order, until one works:
//   1. iTunes Search in YOUR country's store (e.g. India), then the US store
//      – artwork URLs can be resized; we ask for 1500×1500
//   2. Same, searching by album instead of song
//   3. Deezer (1000×1000)
// All public, no keys. Titles are cleaned first ("Song (feat. X) - Remastered" → "Song").

import { app } from 'electron'
import { cleanTitle } from './lyrics'

const cache = new Map<string, string | null>()

interface ItunesResult {
  artistName: string
  trackName?: string
  collectionName?: string
  artworkUrl100?: string
}

const norm = (s: string): string =>
  s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim()

/** "Artist A, Artist B & C feat. D" → "Artist A" */
const mainArtist = (a: string): string => a.split(/,|&| feat\.| ft\.| x /i)[0].trim()

const sameArtist = (a: string, b: string): boolean => {
  const x = norm(a)
  const y = norm(b)
  return !!x && !!y && (x.includes(y) || y.includes(x))
}

async function json<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'Velvet/0.1 (desktop lyrics app)' } })
    return res.ok ? ((await res.json()) as T) : null
  } catch {
    return null
  }
}

async function itunes(term: string, entity: 'song' | 'album', country: string, artist: string, title: string, album?: string): Promise<string | null> {
  const q = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=${entity}&limit=15&country=${country}`
  const data = await json<{ results: ItunesResult[] }>(q)
  const results = (data?.results ?? []).filter((r) => r.artworkUrl100 && sameArtist(r.artistName, artist))
  const t = norm(title)
  const pick =
    (album && results.find((r) => r.collectionName && norm(r.collectionName) === norm(album))) ||
    results.find((r) => r.trackName && norm(r.trackName) === t) ||
    results.find((r) => r.trackName && (norm(r.trackName).startsWith(t) || t.startsWith(norm(r.trackName)))) ||
    (entity === 'album' ? results[0] : undefined) ||
    results[0]
  return pick?.artworkUrl100 ? pick.artworkUrl100.replace(/\/\d+x\d+bb\./, '/1500x1500bb.') : null
}

async function deezer(artist: string, title: string): Promise<string | null> {
  const q = `https://api.deezer.com/search?q=${encodeURIComponent(`artist:"${artist}" track:"${title}"`)}&limit=10`
  const data = await json<{ data?: { artist?: { name: string }; album?: { cover_xl?: string } }[] }>(q)
  const hit = (data?.data ?? []).find((d) => d.artist && sameArtist(d.artist.name, artist) && d.album?.cover_xl)
  return hit?.album?.cover_xl ?? null
}

export async function fetchHqArt(trackKey: string, title: string, artist: string, album?: string): Promise<string | null> {
  if (cache.has(trackKey)) return cache.get(trackKey)!

  const t = cleanTitle(title)
  const a = mainArtist(artist)
  const local = (app.getLocaleCountryCode() || 'US').toUpperCase()
  const countries = [...new Set([local, 'US'])]

  const attempts: [string, () => Promise<string | null>][] = []
  for (const c of countries) attempts.push([`iTunes ${c} song`, () => itunes(`${a} ${t}`, 'song', c, a, t, album)])
  if (album) for (const c of countries) attempts.push([`iTunes ${c} album`, () => itunes(`${a} ${album}`, 'album', c, a, t, album)])
  attempts.push(['Deezer', () => deezer(a, t)])

  let url: string | null = null
  for (const [name, run] of attempts) {
    url = await run()
    if (url) {
      console.log(`[artwork] ${a} – ${t}: high-res cover from ${name}`)
      break
    }
  }
  if (!url) console.log(`[artwork] ${a} – ${t}: no high-res cover found, using Spotify's small one`)
  cache.set(trackKey, url)
  if (cache.size > 300) cache.delete(cache.keys().next().value!) // keep memory small
  return url
}
