// Editorial: a quiet serif italic. Each word fades in softly as it's sung, like
// type appearing on a page; the previous line stays faintly above.
import { currentWords, prevLine, wordState, type StyleProps } from './common'

export function Editorial({ lines, sync }: StyleProps) {
  const words = currentWords(lines, sync)
  const prev = prevLine(lines, sync.line - 1)
  return (
    <div className="editorial">
      {prev && sync.line > 0 && (
        <div key={`p${sync.line}`} className="ed-prev">
          {prev.text}
        </div>
      )}
      <div key={sync.line} className="ed-line">
        {words.map((w, k) => (
          <span key={k} className={`word ${wordState(k, sync.word)}`}>
            {w.text}
          </span>
        ))}
      </div>
    </div>
  )
}
