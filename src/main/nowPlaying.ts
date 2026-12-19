// Starts the C# NowPlaying helper and turns its stdout (one JSON object per line)
// into events. Restarts the helper if it crashes.

import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { EventEmitter } from 'node:events'
import readline from 'node:readline'
import { app } from 'electron'
import type { NowPlaying } from '../shared/types'

export function helperPath(): string {
  // Packaged app: electron-builder copies resources/helper → <install>/resources/helper
  // Dev: `npm run helper:build` publishes into ./resources/helper
  return app.isPackaged
    ? join(process.resourcesPath, 'helper', 'NowPlaying.exe')
    : join(app.getAppPath(), 'resources', 'helper', 'NowPlaying.exe')
}

export class NowPlayingWatcher extends EventEmitter {
  private child: ChildProcess | null = null
  private stopped = false

  start(): void {
    const exe = helperPath()
    if (!existsSync(exe)) {
      console.error(`[velvet] Helper not found at ${exe}. Run "npm run helper:build" first.`)
      this.emit('update', { active: false, error: 'helper-missing' } satisfies NowPlaying)
      return
    }

    this.child = spawn(exe, [], { windowsHide: true })
    readline.createInterface({ input: this.child.stdout! }).on('line', (line) => {
      try {
        this.emit('update', JSON.parse(line) as NowPlaying)
      } catch {
        // Ignore anything that isn't a JSON line.
      }
    })
    this.child.stderr?.on('data', (d) => console.error('[helper]', String(d)))
    this.child.on('exit', (code) => {
      this.child = null
      if (!this.stopped) {
        console.warn(`[velvet] Helper exited (${code}), restarting in 2s`)
        setTimeout(() => this.start(), 2000)
      }
    })
  }

  stop(): void {
    this.stopped = true
    this.child?.kill()
  }
}
