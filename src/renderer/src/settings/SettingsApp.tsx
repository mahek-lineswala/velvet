// The settings window. Every change is sent to main, which saves it and
// applies it to the overlay immediately. "Preview" runs a demo song so you
// can try styles without playing music.

import { useEffect, useState, type CSSProperties } from 'react'
import {
  DEFAULT_SETTINGS,
  FONT_CHOICES,
  MULTI_HUES,
  type DisplayInfo,
  type LyricStyle,
  type Settings
} from '../../../shared/types'
import { useVelvetState, type TrackMeta } from '../hooks/useVelvetState'
import { Row, Section, Segmented, Slider, Toggle } from './controls'
import { StyleThumb } from './StyleThumb'

type Tab = 'style' | 'text' | 'glow' | 'screen' | 'timing' | 'general'
type Set = (patch: Partial<Settings>) => void

const TABS: { id: Tab; label: string; glyph: string }[] = [
  { id: 'style', label: 'Style', glyph: '◐' },
  { id: 'text', label: 'Text', glyph: 'Aa' },
  { id: 'glow', label: 'Edge light', glyph: '✦' },
  { id: 'screen', label: 'Now Playing', glyph: '▣' },
  { id: 'timing', label: 'Timing', glyph: '◷' },
  { id: 'general', label: 'General', glyph: '⚙' }
]

const STYLE_OPTIONS: { id: LyricStyle; name: string; blurb: string }[] = [
  { id: 'constellation', name: 'Constellation', blurb: 'Each line becomes its own constellation' },
  { id: 'kinetic', name: 'Kinetic', blurb: 'Words fly toward you, one after another' },
  { id: 'code', name: 'Code', blurb: 'Lyrics typed into a code editor' },
  { id: 'design', name: 'Design', blurb: 'An AI designs each line on a Figma-style canvas' },
  { id: 'chat', name: 'Chat', blurb: 'Lyrics arrive as text messages' },
  { id: 'vinyl', name: 'Vinyl', blurb: 'Words curve over a spinning record' }
]

export default function SettingsApp() {
  const { meta, playing, art, palette, settings: s, demo, ambient } = useVelvetState()
  const [tab, setTab] = useState<Tab>('style')
  const set: Set = (patch) => window.velvet.updateSettings(patch)

  return (
    <div className="settings-app" style={{ '--c1': palette[0], '--c2': palette[1] } as CSSProperties}>
      <header className="titlebar">
        <div className="brand">
          <svg className="brand-mark" viewBox="0 0 64 64" aria-hidden>
            <rect x="5" y="5" width="54" height="54" rx="14" fill="none" stroke="url(#bm)" strokeWidth="4" />
            <path d="M32 14C33 28 36 31 50 32C36 33 33 36 32 50C31 36 28 33 14 32C28 31 31 28 32 14Z" fill="#fff" />
            <defs>
              <linearGradient id="bm" x1="0" y1="1" x2="1" y2="0">
                <stop offset="0.1" stopColor="#7a3cff" stopOpacity="0.2" />
                <stop offset="0.7" stopColor="#ff3fa4" />
                <stop offset="1" stopColor="#ffd6ec" />
              </linearGradient>
            </defs>
          </svg>
          Velvet
        </div>
        <NowPlaying meta={meta} playing={playing} art={art} demo={demo} />
        <button className={`preview-btn ${demo ? 'on' : ''}`} onClick={() => window.velvet.setDemo(!demo)}>
          {demo ? '■ Stop preview' : '▶ Preview'}
        </button>
      </header>

      <div className="layout">
        <nav className="sidebar">
          {TABS.map((t) => (
            <button key={t.id} className={`nav ${tab === t.id ? 'on' : ''}`} onClick={() => setTab(t.id)}>
              <span className="nav-glyph">{t.glyph}</span>
              {t.label}
            </button>
          ))}
          <div className="sidebar-foot">Changes apply instantly.</div>
        </nav>

        <main className="panel" key={tab}>
          {tab === 'style' && <StyleTab s={s} set={set} />}
          {tab === 'text' && <TextTab s={s} set={set} />}
          {tab === 'glow' && <GlowTab s={s} set={set} />}
          {tab === 'screen' && <ScreenTab s={s} set={set} ambient={ambient} />}
          {tab === 'timing' && <TimingTab s={s} set={set} />}
          {tab === 'general' && <GeneralTab s={s} set={set} />}
        </main>
      </div>
    </div>
  )
}

function NowPlaying({ meta, playing, art, demo }: { meta: TrackMeta; playing: boolean; art: string | null; demo: boolean }) {
  const status = demo ? 'Preview' : !meta.title ? 'Nothing playing' : playing ? 'Now playing' : 'Paused'
  return (
    <div className="np">
      {art ? <img src={art} alt="" /> : <div className="np-art-empty" />}
      <div className="np-text">
        <small>{status}</small>
        <span>{meta.title ? `${meta.title} — ${meta.artist}` : 'Play something in Spotify, or hit Preview'}</span>
      </div>
    </div>
  )
}

/* ---------------- Tabs ---------------- */

function StyleTab({ s, set }: { s: Settings; set: Set }) {
  const pick = (style: LyricStyle): void => set({ style, shuffleStyles: false })
  return (
    <>
      <PanelHead title="Lyric style" sub="How lyrics appear on your screen. Hit Preview to see each one." />
      <div className="style-grid">
        {STYLE_OPTIONS.map((o) => (
          <button key={o.id} className={`style-card ${s.style === o.id && !s.shuffleStyles ? 'on' : ''}`} onClick={() => pick(o.id)}>
            <StyleThumb style={o.id} />
            <div className="style-name">{o.name}</div>
            <div className="style-blurb">{o.blurb}</div>
          </button>
        ))}
      </div>
      <Section title="Shuffle">
        <Row label="Shuffle styles" hint="Every song gets a random style">
          <Toggle checked={s.shuffleStyles} onChange={(shuffleStyles) => set({ shuffleStyles })} />
        </Row>
      </Section>
      <Section title="Colour">
        <Row label="Word colour" hint="Album colours tint the lyrics with the cover art">
          <Segmented
            value={s.colorMode}
            onChange={(colorMode) => set({ colorMode })}
            options={[
              { value: 'white', label: 'White' },
              { value: 'album', label: 'Album colours' }
            ]}
          />
        </Row>
      </Section>
    </>
  )
}

function TextTab({ s, set }: { s: Settings; set: Set }) {
  return (
    <>
      <PanelHead title="Text" sub="Fonts that come with Windows — nothing to download." />
      <div className="font-grid">
        {FONT_CHOICES.map((f) => (
          <button
            key={f.label}
            className={`font-card ${s.fontFamily === f.value ? 'on' : ''}`}
            onClick={() => set({ fontFamily: f.value })}
          >
            <span className="font-sample" style={{ fontFamily: f.value }}>
              Aa
            </span>
            <span className="font-label">{f.label}</span>
          </button>
        ))}
      </div>
      <Section title="Size & weight">
        <Row label="Text size">
          <Slider value={s.fontSizePx} min={20} max={110} onChange={(fontSizePx) => set({ fontSizePx })} format={(v) => `${v}px`} />
        </Row>
        <Row label="Weight" hint="Some fonts only have one weight">
          <Slider value={s.fontWeight} min={300} max={900} step={100} onChange={(fontWeight) => set({ fontWeight })} />
        </Row>
        <Row label="Letter case">
          <Segmented
            value={s.textCase}
            onChange={(textCase) => set({ textCase })}
            options={[
              { value: 'lower', label: 'lowercase' },
              { value: 'normal', label: 'As written' },
              { value: 'upper', label: 'CAPS' }
            ]}
          />
        </Row>
      </Section>
    </>
  )
}

function GlowTab({ s, set }: { s: Settings; set: Set }) {
  return (
    <>
      <PanelHead title="Edge light" sub="Light around your screen in the colours of the album cover." />
      <Section title="Light">
        <Row label="Edge light">
          <Toggle checked={s.glowEnabled} onChange={(glowEnabled) => set({ glowEnabled })} />
        </Row>
        <Row label="Keep on when minimised" hint="Off: the lights only run while the Now Playing screen is showing">
          <Toggle checked={s.glowWhenMinimized} onChange={(glowWhenMinimized) => set({ glowWhenMinimized })} />
        </Row>
        <Row label="Effect" hint="LED lights the whole edge; Running sends beams around it">
          <Segmented
            value={s.glowStyle}
            onChange={(glowStyle) => set({ glowStyle })}
            options={[
              { value: 'led', label: 'LED' },
              { value: 'running', label: 'Running' },
              { value: 'both', label: 'Running + glow' },
              { value: 'soft', label: 'Soft glow' }
            ]}
          />
        </Row>
        <Row label="Colours" hint={s.beamColors === 'multi' ? 'Red, blue, purple and green — one per edge' : 'Pick the beam and the glow separately'}>
          <div className="colour-choice">
            <Segmented
              value={s.beamColors}
              onChange={(beamColors) => set({ beamColors })}
              options={[
                { value: 'multi', label: 'Multicolour' },
                { value: 'single', label: 'Single colour' }
              ]}
            />
            {s.beamColors === 'multi' ? (
              <span className="swatches">
                {Object.values(MULTI_HUES).map((h) => (
                  <i key={h} style={{ background: `hsl(${h} 100% 60%)`, boxShadow: `0 0 10px hsl(${h} 100% 60%)` }} />
                ))}
              </span>
            ) : (
              <span className="pickers">
                <ColourPick label="Beam" value={s.beamColor} onChange={(beamColor) => set({ beamColor })} />
                <ColourPick label="Glow" value={s.glowColor} onChange={(glowColor) => set({ glowColor })} />
              </span>
            )}
          </div>
        </Row>
        <Row label="Mode" hint="Beat follows the bass of whatever is playing">
          <Segmented
            value={s.glowMode}
            onChange={(glowMode) => set({ glowMode })}
            options={[
              { value: 'beat', label: 'Beat' },
              { value: 'breathe', label: 'Breathe' },
              { value: 'static', label: 'Static' }
            ]}
          />
        </Row>
      </Section>
      <div className={s.glowEnabled ? '' : 'is-disabled-block'}>
        <Section title="Beams">
            <Row label="Number of beams">
              <Segmented
                value={String(s.beamCount)}
                onChange={(v) => set({ beamCount: Number(v) as 1 | 2 })}
                options={[
                  { value: '1', label: '1 beam' },
                  { value: '2', label: '2 beams' }
                ]}
              />
            </Row>
            <Row label="Brightness">
              <Slider
                value={Math.round(s.glowStrength * 100)}
                min={10}
                max={100}
                onChange={(v) => set({ glowStrength: v / 100 })}
                format={(v) => `${v}%`}
              />
            </Row>
            <Row label="Beam speed" hint="Seconds for one lap around the screen — lower is faster">
              <Slider
                value={s.beamSeconds}
                min={1.5}
                max={10}
                step={0.5}
                disabled={s.glowStyle === 'soft' || s.glowStyle === 'led'}
                onChange={(beamSeconds) => set({ beamSeconds })}
                format={(v) => `${v}s`}
              />
            </Row>
            <Row label="Beat sensitivity" hint="Higher reacts to softer beats">
              <Slider
                value={Math.round(s.glowSensitivity * 100)}
                min={0}
                max={100}
                disabled={s.glowMode !== 'beat'}
                onChange={(v) => set({ glowSensitivity: v / 100 })}
                format={(v) => `${v}%`}
              />
            </Row>
        </Section>
      </div>
    </>
  )
}

const IDLE_OPTIONS = [
  { value: '0', label: 'Hotkey only' },
  { value: '1', label: '1 min' },
  { value: '2', label: '2 min' },
  { value: '5', label: '5 min' },
  { value: '10', label: '10 min' }
]

function ScreenTab({ s, set, ambient }: { s: Settings; set: Set; ambient: boolean }) {
  return (
    <>
      <PanelHead
        title="Now Playing screen"
        sub="The album cover fills your whole screen with the lyrics on top — like a lock screen for your music."
      />
      <div className="screen-hero">
        <div className="screen-hero-art" />
        <div className="screen-hero-text">
          <strong>
            Press <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>L</kbd>
          </strong>
          <span>to open it, or bring it back. Esc minimises it (it stays in your taskbar with the lyrics running); Close ends it.</span>
        </div>
        <button className="preview-btn" disabled={!s.ambientEnabled} onClick={() => window.velvet.setAmbient(!ambient)}>
          {ambient ? 'Close' : 'Try it'}
        </button>
      </div>
      <Section title="Screen">
        <Row label="Now Playing screen">
          <Toggle checked={s.ambientEnabled} onChange={(ambientEnabled) => set({ ambientEnabled })} />
        </Row>
        <Row label="Cover" hint="Fit shows the whole cover; Fill covers the screen (crops a little)">
          <Segmented
            value={s.ambientBackground}
            onChange={(ambientBackground) => set({ ambientBackground })}
            options={[
              { value: 'fit', label: 'Fit' },
              { value: 'cover', label: 'Fill' },
              { value: 'blur', label: 'Blurred' }
            ]}
          />
        </Row>
        <Row label="Open automatically" hint="When music plays and you've been idle this long. Stays until you minimise or close it.">
          <Segmented
            value={String(s.ambientIdleMin)}
            onChange={(v) => set({ ambientIdleMin: Number(v) })}
            options={IDLE_OPTIONS}
          />
        </Row>
        <Row label="Clock">
          <Toggle checked={s.ambientClock} onChange={(ambientClock) => set({ ambientClock })} />
        </Row>
      </Section>
    </>
  )
}

function TimingTab({ s, set }: { s: Settings; set: Set }) {
  const nudge = (d: number): void => set({ offsetSec: Math.round((s.offsetSec + d) * 100) / 100 })
  const label = s.offsetSec === 0 ? 'In sync' : s.offsetSec > 0 ? `${s.offsetSec.toFixed(2)}s earlier` : `${Math.abs(s.offsetSec).toFixed(2)}s later`
  return (
    <>
      <PanelHead title="Timing" sub="If lyrics feel ahead of or behind the singer, shift them here while a song plays." />
      <div className="offset-hero">
        <div className="offset-value">
          {s.offsetSec > 0 ? '+' : ''}
          {s.offsetSec.toFixed(2)}s
        </div>
        <div className="offset-label">{label}</div>
        <div className="nudges">
          <button onClick={() => nudge(-0.25)}>−0.25</button>
          <button onClick={() => nudge(-0.05)}>−0.05</button>
          <button className="reset" onClick={() => set({ offsetSec: 0 })}>
            Reset
          </button>
          <button onClick={() => nudge(0.05)}>+0.05</button>
          <button onClick={() => nudge(0.25)}>+0.25</button>
        </div>
      </div>
      <Section title="Fine tune" hint="Lyrics late → move right. Lyrics early → move left.">
        <Slider value={s.offsetSec} min={-3} max={3} step={0.05} onChange={(offsetSec) => set({ offsetSec })} format={(v) => `${v.toFixed(2)}s`} />
      </Section>
    </>
  )
}

function GeneralTab({ s, set }: { s: Settings; set: Set }) {
  const [displays, setDisplays] = useState<DisplayInfo[]>([])
  useEffect(() => {
    void window.velvet.listDisplays().then(setDisplays)
  }, [])
  return (
    <>
      <PanelHead title="General" />
      <Section title="App">
        <Row label="Show lyrics" hint="Quick on/off — also in the tray menu">
          <Toggle checked={s.visible} onChange={(visible) => set({ visible })} />
        </Row>
        <Row label="Start with Windows" hint="Works in the installed app (not in dev mode)">
          <Toggle checked={s.startWithWindows} onChange={(startWithWindows) => set({ startWithWindows })} />
        </Row>
        <Row label="When you close Velvet" hint="Minimise always keeps it running">
          <Segmented
            value={s.closeAction}
            onChange={(closeAction) => set({ closeAction })}
            options={[
              { value: 'quit', label: 'Quit completely' },
              { value: 'tray', label: 'Keep lyrics & lights in tray' }
            ]}
          />
        </Row>
        <Row label="Monitor" hint="Where the lyrics, edge lights and Now Playing screen appear">
          <select
            className="select"
            value={s.displayId ?? ''}
            onChange={(e) => set({ displayId: e.target.value === '' ? null : Number(e.target.value) })}
          >
            <option value="">Primary monitor</option>
            {displays.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label} ({d.width}×{d.height}){d.primary ? ' · primary' : ''}
              </option>
            ))}
          </select>
        </Row>
      </Section>
      <Section title="Reset">
        <Row label="Restore default settings" hint="Your monitor choice is kept">
          <button className="danger-btn" onClick={() => set({ ...DEFAULT_SETTINGS, displayId: s.displayId })}>
            Reset
          </button>
        </Row>
      </Section>
      <p className="about">Velvet 0.1 · closing this window keeps Velvet running in the tray.</p>
    </>
  )
}

function ColourPick({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <span className="colour-pick">
      <label className="custom-colour" title={`Pick the ${label.toLowerCase()} colour`} style={{ boxShadow: `0 0 14px ${value}` }}>
        <span style={{ background: value }} />
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
      </label>
      <small>{label}</small>
    </span>
  )
}

function PanelHead({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="panel-head">
      <h2>{title}</h2>
      {sub && <p>{sub}</p>}
    </div>
  )
}
