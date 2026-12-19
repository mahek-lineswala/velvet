# Velvet

Synced lyrics, album covers and neon edge lights for your Windows desktop.

- **Now Playing screen** — the album cover fullscreen (high-res when available), a clock, and big word-by-word lyrics. Minimise it and it lives in your taskbar.
- **Neon edge lights** — beams racing around your screen border (multicolour or your own colours), reacting to the beat of whatever is playing.
- **Desktop lyrics** — a small, quiet lyrics line on your desktop while the screen is minimised.
- **Three lyric styles** — Constellation (words as stars), Clean, Editorial.

Works with Spotify, Apple Music, YouTube Music in a browser, and anything else that shows up in the Windows media controls.

## Run it

Needs **Windows 10/11**, **Node 20+** and the **.NET 8 SDK** (`winget install Microsoft.DotNet.SDK.8`).

```powershell
npm install
npm run helper:build   # builds the C# now-playing helper into resources/helper/
npm start              # production build + run
```

| Script | What it does |
|---|---|
| `npm run dev` | Dev mode with hot reload (uses more RAM — don't judge performance here) |
| `npm start` | Builds and runs the production version |
| `npm run helper:build` | Rebuilds the C# helper (only needed after changing `Program.cs`) |
| `npm run dist` | Builds a Windows installer into `dist/` |
| `npm run typecheck` | TypeScript check |

**Shortcuts:** `Ctrl+Alt+L` opens / minimises the Now Playing screen. On that screen: `Esc` minimises, **Close** quits Velvet.

If `npm install` doesn't download Electron (error: *Electron uninstall*), run `node node_modules/electron/install.js`.

## How it works

```
Spotify / any player
   │  Windows media controls (SMTC)
   ▼
helper/NowPlaying.exe ──JSON lines──►  Electron main process
                                         │  new track → lyrics (LRCLIB) + high-res cover (iTunes / Deezer)
                                         ▼
                                  IPC to the windows:
                                   • lyrics window   – small transparent box, bottom-centre
                                   • 4 edge windows  – thin strips for the neon lights
                                   • Now Playing     – fullscreen cover + lyrics (while open)
                                   • Settings        – while open
```

On Windows a transparent window costs CPU in proportion to its size whenever it repaints, so Velvet uses a small lyrics box and four thin edge strips instead of one full-screen overlay. The lyrics only repaint when a word changes, the lights stop completely when nothing plays, and the glow is blurred by the GPU.

Lyrics come from [LRCLIB](https://lrclib.net) and are timed per line; Velvet estimates per-word timing from the length of each word. If lyrics feel early or late, use **Settings → Timing**.

## Project structure

```
helper/NowPlaying/        C# helper: reads what's playing from Windows, prints JSON
resources/                App + tray icons (SVG sources included)
src/shared/types.ts       Types + default settings shared by every part
src/main/                 Electron main process
  index.ts                  Windows, IPC, now-playing → lyrics/cover, Now Playing screen, hotkey
  nowPlaying.ts             Runs the helper and parses its output
  lyrics.ts                 LRCLIB lookup + LRC parsing
  artwork.ts                High-res cover lookup (iTunes in your country, then US, then Deezer)
  settings.ts               Load/save settings.json (%APPDATA%\Velvet)
  demo.ts                   The "Preview" song used in settings
  tray.ts                   Tray icon + menu
src/preload/index.ts      The window.velvet API exposed to the pages
src/renderer/             React UI — one page, three views (#overlay, #ambient, #settings)
  src/App.tsx               Desktop lyrics + drives the edge lights
  src/components/
    AmbientApp.tsx          Now Playing screen
    Lyrics.tsx              Picks the lyric style
    styles/                 Constellation, Clean, Editorial (+ shared helpers)
  src/hooks/                useVelvetState (all app state), useLyricSync (active line/word)
  src/lib/
    edgeLights.ts           Neon edge-light engine (canvas)
    audio.ts, beat.ts       Loopback audio capture + bass beat detection
    clock.ts, sync.ts       Playback position + word timing
    palette.ts              Accent colours from the album cover
  src/settings/             Settings window
```

## Known limits

- Word timing is estimated from line timing (LRCLIB has no per-word timing).
- Spotify Canvas videos aren't available through any public API, so covers are still images.
- Exclusive-fullscreen games draw over the edge lights (borderless windowed is fine).
