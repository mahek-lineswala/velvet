# Velvet

Synced lyrics, album covers and neon edge lights for your Windows desktop.

- **Now Playing screen** — the album cover fullscreen (high-res when available), a clock, and big word-by-word lyrics. Minimise it and it lives in your taskbar.
- **Neon edge lights** — an LED strip glowing around your screen, or beams racing around it (multicolour or your own colours), reacting to the beat.
- **Desktop lyrics** — a small, quiet lyrics line on your desktop while the screen is minimised.
- **Six lyric styles** — Constellation (every line becomes its own constellation; the sung word is big with a ring), Kinetic (words fly toward you, with warp streaks), Code (lyrics typed into a full-screen code editor or terminal, with multi-cursor, IntelliSense, ghost text and a lyrics diff), Design (an AI designs each line on a Figma-style canvas), Chat (lyrics arrive as iMessage bubbles), Vinyl (words curve over a spinning record with the cover as its label). Shuffle picks a style per song.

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
                                         │  new track → synced lyrics + high-res cover
                                         ▼
                                  IPC to the windows:
                                   • lyrics window   – small transparent box, bottom-centre
                                   • 4 edge windows  – thin strips for the neon lights
                                   • Now Playing     – fullscreen cover + lyrics (while open)
                                   • Settings        – while open
```

On Windows a transparent window costs CPU in proportion to its size whenever it repaints, so Velvet uses a small lyrics box and four thin edge strips instead of one full-screen overlay. The lyrics only repaint when a word changes, the lights stop completely when nothing plays, and the glow is blurred by the GPU.

Lyrics are timed per line; Velvet estimates per-word timing from the length of each word. If lyrics feel early or late, use **Settings → Timing**.

## Project structure

```
helper/NowPlaying/        C# helper: reads what's playing from Windows, prints JSON
resources/                App + tray icons (SVG sources included)
src/shared/types.ts       Types + default settings shared by every part
src/main/                 Electron main process
  index.ts                  Windows, IPC, now-playing → lyrics/cover, Now Playing screen, hotkey
  nowPlaying.ts             Runs the helper and parses its output
  lyrics.ts                 Lyrics lookup + LRC parsing
  artwork.ts                High-res cover lookup
  settings.ts               Load/save settings.json (%APPDATA%\Velvet)
  demo.ts                   The "Preview" song used in settings
  tray.ts                   Tray icon + menu
src/preload/index.ts      The window.velvet API exposed to the pages
src/renderer/             React UI — one page, three views (#overlay, #ambient, #settings)
  src/App.tsx               Desktop lyrics + drives the edge lights
  src/components/
    AmbientApp.tsx          Now Playing screen
    Lyrics.tsx              Picks the lyric style
    styles/                 Constellation, Kinetic, Code, Design, Chat, Vinyl (+ shared helpers)
    Warp.tsx                Warp-speed streaks behind Kinetic on the Now Playing screen
  src/hooks/                useVelvetState (all app state), useLyricSync (active line/word)
  src/lib/
    edgeLights.ts           Neon edge-light engine (canvas)
    audio.ts, beat.ts       Loopback audio capture + bass beat detection
    clock.ts, sync.ts       Playback position + word timing
    palette.ts              Accent colours from the album cover
  src/settings/             Settings window
```

## Known limits

- Word timing is estimated from line timing (the lyrics only have per-line timing).
- Spotify Canvas videos aren't available through any public API, so covers are still images.
- Exclusive-fullscreen games draw over the edge lights (borderless windowed is fine).

## Website

`website/` is a one-page download site (plain HTML, no build step). `.github/workflows/pages.yml` publishes it to GitHub Pages on every push to `main` (turn it on once in **Settings → Pages → Source: GitHub Actions**).

Its download buttons point to `https://github.com/mahek-lineswala/velvet/releases/latest/download/Velvet-Setup.exe`, so to make them work:

1. `npm run helper:build && npm run dist` — builds `dist/Velvet-Setup.exe` (the installer name is fixed in `package.json` → `build.nsis.artifactName`).
2. Create a GitHub release (e.g. tag `v0.1.0`) and attach `dist/Velvet-Setup.exe`.
