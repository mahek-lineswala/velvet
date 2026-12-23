// Chat: the lyrics as an iMessage conversation.
//  • Each lyric line arrives as a text bubble; typing dots "…" show up before it
//    and its words appear as they're sung.
//  • Lines go back and forth in pairs (and after pauses), like two people
//    texting, and bracketed backing vocals — "(oh, no)" — come back as replies
//    from the other side.
//  • The cover is the contact photo and the artist is the contact. The latest
//    sent bubble gets "Read", and lines that come back (a chorus) get a ❤️.
//  • The chat opens with a contact card, the song shared as a music card (with
//    a live progress bar) and a voice note whose waveform moves with the bass.
//  • On the Now Playing screen it's the whole app: header, chat and input bar.

import { useMemo, type CSSProperties } from 'react'
import type { LyricLine } from '../../../../shared/types'
import { wordsOf } from '../../lib/sync'
import { lineFinished, wordState, type StyleProps } from './common'

type Side = 'in' | 'out'

const norm = (t: string): string => t.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').trim()

const other = (s: Side): Side => (s === 'in' ? 'out' : 'in')

/**
 * Which side each line's bubbles are on. Lines go in pairs, like two people
 * texting back and forth; a pause or a blank line also passes the turn over.
 */
function sidesOf(lines: LyricLine[]): Side[] {
  const sides: Side[] = []
  let side: Side = 'in'
  let inTurn = 0
  let prevEnd = -1
  let blank = false
  lines.forEach((l, i) => {
    if (!l.text.trim()) {
      blank = true
      sides[i] = side
      return
    }
    if (prevEnd >= 0 && (blank || l.time - prevEnd > 3.2 || inTurn >= 2)) {
      side = other(side)
      inTurn = 0
    }
    sides[i] = side
    inTurn++
    const w = wordsOf(lines, i)
    prevEnd = w.length ? w[w.length - 1].end : l.time
    blank = false
  })
  return sides
}

interface Msg {
  key: string
  line: number
  side: Side
  /** The words of the line in this bubble. */
  ks: number[]
  /** A backing-vocal reply (the line's bracketed part). */
  reply: boolean
  repeat: boolean
}

/**
 * Splits a line into its main bubble and replies: bracketed backing vocals,
 * like "(dress is karma)" or "(oh, no)", come back from the other person.
 */
function splitLine(lines: LyricLine[], i: number): { main: number[]; replies: number[][] } {
  const main: number[] = []
  const replies: number[][] = []
  let depth = 0
  let open = false
  wordsOf(lines, i).forEach((w, k) => {
    const opens = (w.text.match(/\(/g) ?? []).length
    const closes = (w.text.match(/\)/g) ?? []).length
    const inParen = depth > 0 || opens > 0
    if (inParen) {
      if (!open) replies.push([])
      replies[replies.length - 1].push(k)
      open = true
    } else {
      main.push(k)
      open = false
    }
    depth = Math.max(0, depth + opens - closes)
    if (depth === 0) open = open && opens > closes
  })
  return { main, replies }
}

const clean = (t: string): string => t.replace(/[()]/g, '')

/** Bar heights of the voice note's waveform. */
const WAVE = [0.3, 0.55, 0.8, 0.45, 1, 0.7, 0.35, 0.9, 0.6, 0.4, 0.75, 0.5, 0.95, 0.65, 0.3, 0.55, 0.85, 0.45, 0.25, 0.6, 0.4, 0.7, 0.35, 0.5]

export function Chat({ lines, sync, meta, playing }: StyleProps) {
  const sides = useMemo(() => sidesOf(lines), [lines])
  // How far through the song we are, for the shared music card's progress bar.
  const at = lines[Math.max(0, sync.line)]?.time ?? 0
  const progress = meta.durationSec ? Math.min(100, (at / meta.durationSec) * 100) : 0

  const cur = sync.line >= 0 && lines[sync.line]?.text.trim() ? sync.line : -1
  const curWords = cur >= 0 ? wordsOf(lines, cur) : []
  const started = cur >= 0 && sync.word >= 0
  const done = cur >= 0 && lineFinished(sync, curWords)

  // Messages: each line's main bubble, plus a reply bubble for each bracketed
  // backing vocal. The current line's bubbles appear once their words are sung.
  const msgs: Msg[] = []
  const seen = new Set<string>()
  const heard = (k: number, i: number): boolean => i !== cur || wordState(k, sync.word) !== 'unsung'
  for (let i = 0; i <= sync.line && i < lines.length; i++) {
    if (!lines[i].text.trim()) continue
    const { main, replies } = splitLine(lines, i)
    const key = norm(lines[i].text)
    if (main.length && heard(main[0], i)) msgs.push({ key: `${i}m`, line: i, side: sides[i], ks: main, reply: false, repeat: seen.has(key) })
    replies.forEach((ks, g) => {
      if (heard(ks[0], i)) msgs.push({ key: `${i}r${g}`, line: i, side: other(sides[i]), ks, reply: true, repeat: false })
    })
    seen.add(key)
  }
  const shown = msgs.slice(-10)

  // Typing dots: before the current line starts, or once it's done and the next is coming.
  let typing: Side | null = null
  if (cur >= 0 && !started) typing = sides[cur]
  else if (done || sync.gap) {
    const next = lines.findIndex((l, i) => i > sync.line && l.text.trim())
    if (next >= 0 && lines[next].time - (curWords[curWords.length - 1]?.end ?? 0) < 6) typing = sides[next]
  }

  const lastOut = [...shown].reverse().find((m) => m.side === 'out' && (m.line !== cur || done))
  const avatar = { backgroundImage: 'var(--art)' } as CSSProperties

  return (
    <div className="chat">
      <div className="chat-head">
        <span className="chat-back">‹</span>
        <span className="chat-avatar" style={avatar} />
        <span className="chat-who">
          <b>{meta.artist || 'Velvet'}</b>
          <small>{typing ? 'typing…' : 'online'}</small>
        </span>
      </div>

      <div className="chat-scroll">
        {/* The start of the conversation: contact card, the song shared as a music
            card, and a voice note. Scrolls off the top as the lyrics fill up. */}
        <div className="chat-contact">
          <span className="chat-contact-pic" style={avatar} />
          <b>{meta.artist || 'Velvet'}</b>
          <small>iMessage</small>
          <span className="chat-contact-acts">
            <i>📞 audio</i>
            <i>🎥 FaceTime</i>
            <i>ⓘ info</i>
          </span>
        </div>
        <div className="chat-day">Yesterday 11:48 PM</div>
        <div className="chat-row is-in is-last">
          <span className="chat-mini" style={avatar} />
          <div className="chat-bubble chat-music">
            <span className="chat-music-art" style={avatar} />
            <span className="chat-music-info">
              <b>{meta.title || 'Velvet'}</b>
              <small>
                {meta.artist}
                {meta.album ? ` · ${meta.album}` : ''}
              </small>
              <span className="chat-music-bar">
                <i style={{ width: `${progress}%` }} />
              </span>
            </span>
            <span className="chat-music-play">{playing ? '❚❚' : '▶'}</span>
          </div>
        </div>
        <div className="chat-row is-out is-last">
          <div className="chat-bubble chat-voice">
            <span className="chat-voice-play">▶</span>
            <span className="chat-wave">
              {WAVE.map((h, k) => (
                <i key={k} style={{ '--h': h } as CSSProperties} />
              ))}
            </span>
            <small>0:{String(14 + (meta.title.length % 40)).padStart(2, '0')}</small>
          </div>
          <div className="chat-read">Delivered</div>
        </div>
        <div className="chat-day">Today {new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</div>
        {shown.map((m, n) => {
          const isCur = m.line === cur
          const next = shown[n + 1]
          const last = !next || next.side !== m.side
          const words = wordsOf(lines, m.line)
          return (
            <div key={m.key} className={`chat-row is-${m.side} ${last ? 'is-last' : ''}`}>
              {m.side === 'in' && <span className={`chat-mini ${last ? '' : 'is-hidden'}`} style={avatar} />}
              <div className={`chat-bubble ${m.reply ? 'is-reply' : ''} ${isCur && !done ? 'is-current' : ''}`}>
                {m.ks.map((k, j) => {
                  const st = isCur ? wordState(k, sync.word) : 'sung'
                  if (st === 'unsung') return null
                  return (
                    <span key={k} className={`chat-w is-${st}`}>
                      {(j ? ' ' : '') + clean(words[k].text)}
                    </span>
                  )
                })}
                {m.repeat && <span className="chat-react">❤️</span>}
              </div>
              {m === lastOut && <div className="chat-read">Read</div>}
            </div>
          )
        })}
        {typing && (
          <div className={`chat-row is-${typing} is-last`}>
            {typing === 'in' && <span className="chat-mini" style={avatar} />}
            <div className="chat-bubble chat-typing">
              <i />
              <i />
              <i />
            </div>
          </div>
        )}
      </div>

      <div className="chat-input">
        <span className="chat-plus">+</span>
        <span className="chat-field">iMessage</span>
        <span className="chat-mic">🎙</span>
      </div>
    </div>
  )
}
