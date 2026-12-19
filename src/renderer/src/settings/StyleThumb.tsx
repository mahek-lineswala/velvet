// Tiny illustrated preview of each lyric style for the style picker.
import type { LyricStyle } from '../../../shared/types'

const STAR = 'M12 0C12.9 8.2 15.8 11.1 24 12C15.8 12.9 12.9 15.8 12 24C11.1 15.8 8.2 12.9 0 12C8.2 11.1 11.1 8.2 12 0Z'

export function StyleThumb({ style }: { style: LyricStyle }) {
  if (style === 'constellation') {
    const pts: [number, number, string][] = [
      [14, 62, 'hold'], [34, 34, 'the'], [54, 64, 'moment'], [76, 36, 'make']
    ]
    return (
      <div className="thumb t-const">
        <div className="t-const-area">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="t-const-lines">
            <polyline points={pts.slice(0, 3).map(([x, y]) => `${x},${y}`).join(' ')} />
          </svg>
          {pts.map(([x, y, word], i) => (
            <div key={i} className={`t-node ${i < 3 ? 'on' : ''} ${i === 2 ? 'hot' : ''}`} style={{ left: `${x}%`, top: `${y}%` }}>
              <svg viewBox="0 0 24 24"><path d={STAR} /></svg>
              <span className={y < 45 ? 'below' : ''}>{word}</span>
            </div>
          ))}
        </div>
      </div>
    )
  }
  if (style === 'editorial') {
    return (
      <div className="thumb t-ed">
        <div className="t-ed-prev">we were never gone</div>
        <div className="t-ed-line">
          hold the <span className="hot">moment</span> <span className="dim">make it</span>
        </div>
      </div>
    )
  }
  return (
    <div className="thumb t-clean">
      <div className="t-clean-line">
        hold the <span className="hot">moment</span> <span className="dim">make it last</span>
      </div>
      <div className="t-clean-next">we were never really gone</div>
    </div>
  )
}
