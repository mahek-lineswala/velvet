// Tiny illustrated preview of each lyric style for the style picker.
import type { LyricStyle } from '../../../shared/types'

const STAR = 'M12 0C12.9 8.2 15.8 11.1 24 12C15.8 12.9 12.9 15.8 12 24C11.1 15.8 8.2 12.9 0 12C8.2 11.1 11.1 8.2 12 0Z'

export function StyleThumb({ style }: { style: LyricStyle }) {
  if (style === 'constellation') {
    // Two faded old constellations and a bright current one.
    const groups: { pts: [number, number][]; on: boolean }[] = [
      { pts: [[8, 30], [18, 18], [28, 28], [24, 42]], on: false },
      { pts: [[72, 20], [82, 32], [92, 22]], on: false },
      { pts: [[34, 70], [48, 58], [60, 74], [72, 64]], on: true }
    ]
    return (
      <div className="thumb t-const">
        <div className="t-const-area">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="t-const-lines">
            {groups.map((g, i) => (
              <polyline key={i} className={g.on ? 'on' : ''} points={g.pts.map(([x, y]) => `${x},${y}`).join(' ')} />
            ))}
          </svg>
          {groups.flatMap((g, gi) =>
            g.pts.map(([x, y], i) => (
              <div
                key={`${gi}-${i}`}
                className={`t-node ${g.on ? 'on' : 'dim'} ${g.on && i === g.pts.length - 1 ? 'hot' : ''}`}
                style={{ left: `${x}%`, top: `${y}%` }}
              >
                <svg viewBox="0 0 24 24">
                  <path d={STAR} />
                </svg>
                {g.on && i === g.pts.length - 1 && <span>moment</span>}
              </div>
            ))
          )}
        </div>
      </div>
    )
  }
  if (style === 'kinetic') {
    return (
      <div className="thumb t-kin">
        <span className="k2">hold</span>
        <span className="k1">the</span>
        <span className="k0">moment</span>
      </div>
    )
  }
  if (style === 'chat') {
    return (
      <div className="thumb t-chat">
        <span className="tc in">we were never gone</span>
        <span className="tc out">hold the moment</span>
        <span className="tc in tc-dots">
          <i />
          <i />
          <i />
        </span>
      </div>
    )
  }
  if (style === 'vinyl') {
    return (
      <div className="thumb t-vinyl">
        <span className="tv-text">hold the moment</span>
        <span className="tv-disc" />
      </div>
    )
  }
  if (style === 'design') {
    return (
      <div className="thumb t-design">
        <div className="td-frame">
          <span className="td-circle" />
          <b>hold</b> the
          <br />
          <span className="td-sel">moment</span>
          <span className="td-skel" />
          <span className="td-cursor">Velvet AI</span>
        </div>
      </div>
    )
  }
  return (
    <div className="thumb t-code">
      <div>
        <i>41</i> <b>const</b> tempo = <u>120</u>;
      </div>
      <div className="c-dim">
        <i>42</i> // we were never gone
      </div>
      <div className="c-cur">
        <i>43</i> <b>const</b> line = <em>"hold the mo</em>▍
      </div>
    </div>
  )
}
