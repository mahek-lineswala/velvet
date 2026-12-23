// Code: the lyrics get written in a code editor, filmed like a screen recording.
//  • Editor: a tab named after the song, breadcrumbs, a minimap and a status bar.
//    The lyric being sung is typed into a string; the word being sung decodes
//    out of scrambled characters. Earlier lyrics become comments.
//  • Each line gets one "moment": a plain string, an IntelliSense dropdown that
//    suggests the next words, or an editor "problem" tooltip. Lines that repeat
//    (a chorus) show up as Copilot-style ghost text the typing fills in, and
//    earlier repeats turn into chorus() calls.
//  • The gutter has a breakpoint that pulses with the bass; finishing a line
//    "saves" the file (the tab's ● becomes ×).
//  • Some songs get a terminal instead: lyrics as output, a live progress bar.
//  • On the Now Playing screen the editor fills the whole screen.
//  • A camera films it from a new angle on every line, drifting handheld. On
//    every kick the editor glitches and the current line flashes (see .fx in styles.css).

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { LyricLine } from '../../../../shared/types'
import { wordsOf } from '../../lib/sync'
import { lineFinished, seeded, wordState, type StyleProps } from './common'

type Moment = 'string' | 'suggest' | 'problem' | 'ghost'

type Row =
  | { kind: 'code'; text: string }
  | { kind: 'past'; text: string; repeat: number }
  | { kind: 'current'; line: number; moment: Moment; repeat: number }

const NAMES = ['beat', 'pulse', 'tempo', 'echo', 'glow', 'frame', 'signal', 'track', 'queue', 'night', 'drift', 'wave']

// Made-up code (nothing copied). {a}/{b} become random names.
const JS = [
  'const {a} = await load({b});',
  'if (!{a}) return;',
  'for (const {a} of {b}s) {',
  '  {a}.push({b} * 0.5);',
  '}',
  'export function {a}({b}) {',
  '  return {b}.map((x) => x + 1);',
  'const {a} = new Map();',
  '{a}.on("{b}", () => sync());',
  'try { await {a}.play(); } catch (e) { console.warn(e); }',
  'let {a} = Math.min({b}, 120);',
  'setTimeout(() => {a}.fade(), 400);',
  'import { {a} } from "./{b}";',
  'return { {a}, {b} };'
]
const PY = [
  'def {a}({b}):',
  '    return [x * 2 for x in {b}]',
  'with open("{a}.txt") as f:',
  '    {b} = f.read().splitlines()',
  'for {a} in range(len({b})):',
  'if not {a}:',
  '    continue',
  '{a} = {b}.get("tempo", 120)',
  'import {a}',
  'print(f"{{{a}}} → {{{b}}}")',
  'async def {a}():',
  '    await {b}.sleep(0.4)'
]
const COMMANDS = ['$ npm run feel', '$ git commit -m "late night"', '$ python3 tune.py --loop', '$ pip install -r requirements.txt']

/** Camera angles; a new one on every lyric line. */
const POVS = ['flat', 'left', 'right', 'dutch', 'low', 'high'] as const

function fakeLine(rand: () => number, lang: 'js' | 'py'): string {
  const list = lang === 'js' ? JS : PY
  const pick = (): string => NAMES[Math.floor(rand() * NAMES.length)]
  return list[Math.floor(rand() * list.length)].replaceAll('{a}', pick()).replaceAll('{b}', pick())
}

const hash = (s: string): number => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
const norm = (t: string): string => t.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').trim()
const slug = (t: string): string => norm(t).replace(/\s+/g, '_').slice(0, 24) || 'untitled'

export function Code({ lines, sync, meta }: StyleProps) {
  const h = hash(meta.key || 'velvet')
  const terminal = h % 3 === 0
  const lang: 'js' | 'py' = h % 2 === 0 ? 'js' : 'py'
  const py = lang === 'py'

  // Every lyric line up to the current one, with 1–3 lines of code before each.
  const rows = useMemo(() => {
    const out: Row[] = []
    const seen = new Map<string, number>()
    let n = 0
    for (let i = 0; i <= sync.line && i < lines.length; i++) {
      if (!lines[i].text.trim()) continue
      const rand = seeded(h + i * 977)
      const filler = terminal ? (n % 3 === 0 ? 1 : 0) : 1 + Math.floor(rand() * 3)
      for (let f = 0; f < filler; f++) {
        out.push({ kind: 'code', text: terminal ? COMMANDS[Math.floor(rand() * COMMANDS.length)] : fakeLine(rand, lang) })
      }
      const key = norm(lines[i].text)
      const repeat = seen.get(key) ?? 0
      seen.set(key, repeat + 1)
      if (i === sync.line) {
        const moment: Moment = repeat ? 'ghost' : terminal ? 'string' : n % 4 === 2 ? 'problem' : n % 4 === 1 ? 'suggest' : 'string'
        out.push({ kind: 'current', line: i, moment, repeat })
      } else out.push({ kind: 'past', text: lines[i].text, repeat })
      n++
    }
    return out
  }, [lines, sync.line, h, terminal, lang])

  // Enough rows to fill the Now Playing screen; the desktop panel shows the last few.
  const visible = rows.slice(-40)
  const firstNumber = 40 + (h % 200) + rows.length - visible.length
  const current = rows[rows.length - 1]?.kind === 'current' ? (rows[rows.length - 1] as Extract<Row, { kind: 'current' }>) : null
  const words = current ? wordsOf(lines, current.line) : []
  const typedChars = words.slice(0, Math.max(0, sync.word + 1)).reduce((n, w) => n + w.text.length + 1, 0)
  const saved = !current || lineFinished(sync, words)
  const problems = rows.filter((r) => r.kind === 'current' && r.moment === 'problem').length + (h % 2)
  const lyricCount = lines.filter((l) => l.text.trim()).length || 1
  const lyricDone = lines.slice(0, Math.max(0, sync.line) + 1).filter((l) => l.text.trim()).length

  const pov = POVS[(Math.max(0, sync.line) * 5 + h) % POVS.length]
  const file = `${slug(meta.title)}.${py ? 'py' : 'ts'}`

  // The word being sung, so its other appearances on screen can light up.
  const activeWord = current && sync.word >= 0 && words[sync.word] ? norm(words[sync.word].text) : ''

  const rowText = (r: Row): ReactNode => {
    if (r.kind === 'code') return terminal ? <span className="tk-cmd">{r.text}</span> : highlight(r.text)
    if (r.kind === 'past') {
      if (terminal) return <span className="tk-out">{r.text}{r.repeat ? <span className="tk-dim">{`  (×${r.repeat + 1})`}</span> : null}</span>
      if (r.repeat) {
        return (
          <>
            <span className="tk-fn">chorus</span>(); <span className="tk-comment">{py ? '# ' : '// '}↺ {occurrences(r.text, activeWord)}</span>
          </>
        )
      }
      return <span className="tk-comment">{py ? '# ' : '// '}{occurrences(r.text, activeWord)}</span>
    }
    const typed = <Typed lines={lines} line={r.line} word={sync.word} ghost={r.moment === 'ghost'} />
    if (terminal) return <span className="tk-out">{'> '}{typed}</span>
    if (r.moment === 'problem') {
      return (
        <>
          {!py && <span className="tk-key">const </span>}
          <span className="tk-var">line</span> = <span className="tk-squiggle">mood</span>{py ? '' : ';'}
          <span className="code-pop code-tip">
            <span className="code-tip-msg">
              <span className="code-tip-icon">!</span>
              <span>{typed}</span>
            </span>
            <span className="code-tip-actions">View Problem · Quick Fix…</span>
          </span>
        </>
      )
    }
    const next = words.slice(Math.max(0, sync.word) + 1, Math.max(0, sync.word) + 5).map((w) => w.text)
    return (
      <>
        {!py && <span className="tk-key">const </span>}
        <span className="tk-var">line</span> = <span className="tk-str">"{typed}"</span>
        {py ? '' : ';'}
        {r.moment === 'ghost' && <span className="code-hint">{`Tab to accept · seen ${r.repeat}×`}</span>}
        {r.moment === 'suggest' && next.length > 0 && sync.word >= 0 && (
          <span className="code-pop code-suggest" key={sync.word}>
            {[...new Set(next)].map((w, i) => (
              <span key={w} className={`code-sug ${i === 0 ? 'on' : ''}`}>
                <span className="code-sug-icon">abc</span>
                <span className="code-sug-word">{w}</span>
                {i === 0 && <span className="code-sug-kind">lyric</span>}
              </span>
            ))}
          </span>
        )}
      </>
    )
  }

  const pct = Math.round((lyricDone / lyricCount) * 100)
  const bar = '█'.repeat(Math.round(pct / 5)).padEnd(20, '░')

  return (
    <div className="code-stage">
      <div className={`code-cam pov-${pov}`}>
        <div className="code-drift">
          <div className={`code ${terminal ? 'is-terminal' : 'is-editor'}`}>
            {terminal ? (
              <div className="code-titlebar">
                <span className="code-term-tab">{'>_ zsh'}</span>
                <span className="code-title">velvet — {slug(meta.title)}</span>
              </div>
            ) : (
              <>
                <div className="code-tabs">
                  <span className="code-tab on">
                    <span className={`code-tab-ic ${py ? 'is-py' : 'is-ts'}`}>{py ? 'py' : 'TS'}</span>
                    {file}
                    <span className="code-tab-x">{saved ? '×' : '●'}</span>
                  </span>
                  <span className="code-tab">
                    <span className="code-tab-ic is-md">M↓</span>
                    {slug(meta.artist || 'artist')}.md
                  </span>
                </div>
                <div className="code-crumbs">
                  src › {slug(meta.album || 'singles')} › <span>{file}</span> › <span className="tk-fn">line</span>
                </div>
              </>
            )}
            <div className="code-body">
              <div className="code-scroll">
                {visible.map((r, i) => (
                  <div
                    key={`${firstNumber + i}`}
                    className={`code-row is-${r.kind} ${r.kind === 'current' && saved ? 'is-saved' : ''}`}
                  >
                    {!terminal && <span className="code-num">{firstNumber + i}</span>}
                    <span className="code-text">{rowText(r)}</span>
                  </div>
                ))}
                {terminal && (
                  <div className="code-row is-progress">
                    <span className="tk-dim">[</span>
                    <span className="code-bar">{bar}</span>
                    <span className="tk-dim">]</span> {pct}% <span className="tk-dim">syncing {slug(meta.title)}</span>
                  </div>
                )}
              </div>
              {!terminal && <Minimap rows={rows} visible={visible.length} />}
              {!terminal && <DiffPane lines={lines} line={sync.line} title={meta.title} />}
            </div>
            {!terminal && (
              <div className="code-status">
                <span className="code-st-branch">⎇ main</span>
                <span>⊗ 0 ⚠ {problems}</span>
                <span className="code-st-gap" />
                <span>Ln {firstNumber + visible.length - 1}, Col {typedChars + (py ? 8 : 15)}</span>
                <span>UTF-8</span>
                <span>{py ? 'Python' : 'TypeScript'}</span>
                <span className="code-st-song">♪ {meta.title || 'Velvet'}</span>
                <StatusClock />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/** Wraps every appearance of `word` in `text` in a highlight (VS Code's "highlight occurrences"). */
function occurrences(text: string, word: string): ReactNode {
  if (!word) return text
  return text.split(/(\s+)/).map((t, i) => (norm(t) === word ? <span key={i} className="mc-hit">{t}</span> : t))
}

/**
 * Split view (Now Playing only): the right pane is a diff of the lyrics. The
 * line just sung is a red removal, the current line is context, and the next
 * lines slide in as green additions.
 */
function DiffPane({ lines, line, title }: { lines: LyricLine[]; line: number; title: string }) {
  const real = lines.map((l, i) => ({ i, text: l.text.trim() })).filter((l) => l.text)
  const at = Math.max(0, real.findIndex((l) => l.i >= line))
  const cur = real[at]
  const before = real.slice(Math.max(0, at - 6), Math.max(0, at - 1))
  const prev = at > 0 ? real[at - 1] : null
  const next = real.slice(at + 1, at + 3)
  const row = (sign: string, kind: string, l: { i: number; text: string }) => (
    <div key={`${kind}-${l.i}`} className={`diff-row is-${kind}`}>
      <span className="diff-num">{l.i + 1}</span>
      <span className="diff-sign">{sign}</span>
      <span className="diff-text">{l.text}</span>
    </div>
  )
  return (
    <div className="code-split">
      <div className="diff-head">
        <span>{slug(title)}.lrc</span>
        <span className="tk-dim">Working Tree</span>
      </div>
      <div className="diff-body">
        <div className="diff-hunk">
          @@ -{Math.max(1, at)},{before.length + 2} +{Math.max(1, at)},{before.length + 1 + next.length} @@
        </div>
        {before.map((l) => row(' ', 'ctx', l))}
        {prev && row('−', 'del', prev)}
        {cur && row(' ', 'cur', cur)}
        {next.map((l, k) => row('+', k === 0 ? 'add' : 'add2', l))}
      </div>
    </div>
  )
}

/** The time, in the status bar (the Now Playing clock is hidden behind the editor). */
function StatusClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 10_000)
    return () => clearInterval(t)
  }, [])
  return <span className="code-st-clock">{now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
}

/** The editor's minimap: a tiny bar per row, with the visible part highlighted. */
function Minimap({ rows, visible }: { rows: Row[]; visible: number }) {
  const shown = rows.slice(-48)
  const viewFrom = shown.length - visible
  return (
    <div className="code-minimap">
      {shown.map((r, i) => {
        const len = r.kind === 'code' ? r.text.length : r.kind === 'past' ? r.text.length + 3 : 30
        return <span key={i} className={`mm mm-${r.kind}`} style={{ width: `${Math.min(100, len * 2.2)}%` }} />
      })}
      <span className="mm-view" style={{ top: `${(viewFrom / Math.max(1, shown.length)) * 100}%` }} />
    </div>
  )
}

/**
 * Words typed out as they're sung; the word being sung decodes out of
 * scrambled characters. With `ghost`, the rest of the line is already there as
 * grey suggestion text (the editor "knows" a repeated line).
 *
 * Multi-cursor: if the word being sung comes up again later in the line
 * ("ik ik", "til til"), every copy is typed at once, each with its own cursor
 * and selection; the words in between show as ghost text so the cursors sit
 * where those copies belong. When the song reaches a copy, it's already there.
 */
function Typed({ lines, line, word, ghost }: { lines: LyricLine[]; line: number; word: number; ghost?: boolean }) {
  const words = wordsOf(lines, line)
  const active = word >= 0 && word < words.length ? word : -1
  const same = (a: number, b: number): boolean => norm(words[a].text) === norm(words[b].text)
  const copies = active < 0 ? [] : words.map((_, k) => k).filter((k) => k > active && same(k, active))
  const reach = copies.length ? copies[copies.length - 1] : active
  // A copy that was already typed by the multi-cursor earlier in the line.
  const typedEarlier = (k: number): boolean => words.some((_, i) => i < k && same(i, k))
  const ms = (k: number): number => Math.max(140, (words[k].end - words[k].start) * 1000)

  return (
    <>
      {words.map((w, k) => {
        const text = (k > 0 ? ' ' : '') + w.text
        if (wordState(k, word) === 'sung') return <span key={k}>{text}</span>
        if (k === active) {
          return (
            <span key={k}>
              {copies.length || typedEarlier(k) ? (
                <span className="mc-sel">{typedEarlier(k) ? text : <Decode text={text} ms={ms(k)} />}</span>
              ) : (
                <Decode text={text} ms={ms(k)} />
              )}
              <span className="caret">▍</span>
            </span>
          )
        }
        if (copies.includes(k)) {
          return (
            <span key={k}>
              <span className="mc-sel">
                <Decode text={text} ms={ms(active)} />
              </span>
              <span className="caret">▍</span>
            </span>
          )
        }
        if (k < reach || (ghost && k > active)) return <span key={k} className="code-ghost">{text}</span>
        return null
      })}
      {active < 0 && <span className="caret">▍</span>}
    </>
  )
}

const GLYPHS = '!<>-_\\/[]{}=+*^?#01ABCDEFxyz'

/**
 * The After Effects "decoder" text effect: letters flicker through random
 * characters and lock in one by one, left to right, over the word's duration.
 * Writes straight to the element (no React re-renders per frame).
 */
function Decode({ text, ms }: { text: string; ms: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const start = performance.now()
    let frame = 0
    let last = 0
    const tick = (now: number): void => {
      const p = Math.min(1, (now - start) / ms)
      if (now - last > 40 || p === 1) {
        last = now
        const locked = Math.floor(p * text.length)
        let out = text.slice(0, locked)
        for (let i = locked; i < text.length; i++) {
          out += text[i] === ' ' ? ' ' : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]
        }
        el.textContent = out
      }
      if (p < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [text, ms])
  return <span ref={ref} className="decode" />
}

/** Tiny syntax highlighter for the made-up code. */
const KEYWORDS = new Set(['const', 'let', 'if', 'return', 'for', 'of', 'export', 'function', 'await', 'async', 'new', 'try', 'catch', 'import', 'from', 'def', 'with', 'as', 'in', 'not', 'continue', 'print'])
function highlight(line: string): ReactNode[] {
  const out: ReactNode[] = []
  const re = /("[^"]*"|f"[^"]*"|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*\b|\s+|[^\w\s])/g
  let m: RegExpExecArray | null
  let i = 0
  while ((m = re.exec(line))) {
    const t = m[0]
    const next = line[re.lastIndex]
    let cls = ''
    if (t.startsWith('"') || t.startsWith('f"')) cls = 'tk-str'
    else if (/^\d/.test(t)) cls = 'tk-num'
    else if (KEYWORDS.has(t)) cls = 'tk-key'
    else if (/^[A-Za-z_]/.test(t) && next === '(') cls = 'tk-fn'
    else if (/^[A-Za-z_]/.test(t)) cls = 'tk-var'
    out.push(cls ? <span key={i++} className={cls}>{t}</span> : t)
  }
  return out
}
