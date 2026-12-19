// Clean: one line, word by word, with the next line faintly underneath.
import { currentWords, lineFinished, nextLine, Words, type StyleProps } from './common'

export function Clean({ lines, sync, settings }: StyleProps) {
  const words = currentWords(lines, sync)
  const next = settings.showNextLine ? nextLine(lines, sync.line + 1) : undefined
  return (
    <div className="clean">
      {words.length > 0 && (
        <div key={sync.line} className={`clean-line ${lineFinished(sync, words) ? 'is-done' : ''}`}>
          <Words words={words} active={sync.word} />
        </div>
      )}
      {next && (
        <div key={`n${sync.line}`} className="next-line">
          {next.text}
        </div>
      )}
    </div>
  )
}
