// Subscribes to everything main sends (now playing, lyrics, art, settings, preview)
// and exposes it as React state. Used by both the overlay and the settings window.

import { useEffect, useMemo, useState } from 'react'
import {
  DEFAULT_SETTINGS,
  trackKeyOf,
  type LyricLine,
  type LyricsPayload,
  type NowPlaying,
  type Settings
} from '../../../shared/types'
import { PlaybackClock } from '../lib/clock'
import { DEFAULT_PALETTE, paletteFromCover, type Palette } from '../lib/palette'

export interface TrackMeta {
  key: string
  title: string
  artist: string
  album: string
  durationSec: number
}

const EMPTY_META: TrackMeta = { key: '', title: '', artist: '', album: '', durationSec: 0 }

export function useVelvetState() {
  const clock = useMemo(() => new PlaybackClock(), [])
  const [meta, setMeta] = useState<TrackMeta>(EMPTY_META)
  const [playing, setPlaying] = useState(false)
  const [lyrics, setLyrics] = useState<LyricsPayload | null>(null)
  const [art, setArt] = useState<string | null>(null)
  const [palette, setPalette] = useState<Palette>(DEFAULT_PALETTE)
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [demo, setDemo] = useState(false)
  const [artHq, setArtHq] = useState<{ trackKey: string; url: string | null } | null>(null)
  const [ambient, setAmbient] = useState(false)

  useEffect(() => {
    const api = window.velvet
    const off = [
      api.onNowPlaying((np: NowPlaying) => {
        clock.update(np) // the clock needs every update; React state only the changes
        setPlaying(!!(np.active && np.playing))
        const key = np.active ? trackKeyOf(np) : ''
        setMeta((m) =>
          m.key === key && m.durationSec === (np.durationSec ?? 0)
            ? m
            : {
                key,
                title: np.title ?? '',
                artist: np.artist ?? '',
                album: np.album ?? '',
                durationSec: np.durationSec ?? 0
              }
        )
      }),
      api.onLyrics(setLyrics),
      api.onSettings(setSettings),
      api.onDemo(setDemo),
      api.onArtHq(setArtHq),
      api.onAmbient(setAmbient),
      api.onArt((a) => {
        setArt(a)
        void paletteFromCover(a).then(setPalette)
      })
    ]
    api.ready()
    return () => off.forEach((f) => f())
  }, [clock])

  // Only lyrics that belong to the track that's playing right now.
  const lines: LyricLine[] | null = lyrics && lyrics.trackKey === meta.key ? lyrics.lines : null

  // High-res cover lookup for the current track:
  //   pending – still searching   found – url to load   none – only the small thumbnail exists
  // (The preview song's cover is a vector image, so it's always sharp.)
  const forTrack = artHq && artHq.trackKey === meta.key ? artHq : null
  const hq: { status: 'pending' | 'found' | 'none'; url: string | null } = art?.startsWith('data:image/svg')
    ? { status: 'found', url: art }
    : !forTrack
      ? { status: 'pending', url: null }
      : forTrack.url
        ? { status: 'found', url: forTrack.url }
        : { status: 'none', url: null }

  return { clock, meta, playing, lines, art, hq, palette, settings, demo, ambient }
}
