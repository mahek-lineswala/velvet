// Electron main process.
//
// Windows (all click-through, always on top):
//   lyrics   – a small transparent box where the lyrics sit (sized to the chosen position).
//              It's also the "engine": it opens the 4 edge windows below with window.open,
//              so they share its process, and draws the neon lights into them.
//   edges ×4 – thin strips along the screen borders for the edge lights.
//   ambient  – the full-screen Now Playing screen; only exists while it's showing.
//   settings – the normal settings window; only exists while it's open.
//
// Why so many windows? On Windows, a transparent window costs CPU in proportion to
// its size every time it repaints. Thin strips and a small box are ~5x cheaper than
// one full-screen transparent window.

import {
  app,
  BrowserWindow,
  desktopCapturer,
  globalShortcut,
  ipcMain,
  powerMonitor,
  screen,
  session,
  type WebContents
} from 'electron'
import { join } from 'node:path'
import { NowPlayingWatcher } from './nowPlaying'
import { fetchLyrics } from './lyrics'
import { isFirstRun, loadSettings, sanitize, saveSettings } from './settings'
import { createTray, iconPath } from './tray'
import { startDemo, type DemoHandle } from './demo'
import { fetchHqArt } from './artwork'
import {
  AMBIENT_HOTKEY,
  SIDES,
  trackKeyOf,
  type DisplayInfo,
  type EdgesGeom,
  type LyricsPayload,
  type NowPlaying,
  type Rect,
  type Settings,
  type Side
} from '../shared/types'

let lyricsWin: BrowserWindow | null = null
let ambientWin: BrowserWindow | null = null
let settingsWin: BrowserWindow | null = null
const edgeWins = new Map<Side, BrowserWindow>()
let tray: ReturnType<typeof createTray> | null = null
let settings: Settings

// What's really playing (kept up to date even while the preview runs).
let realNp: NowPlaying = { active: false }
let realArt: string | null = null
let realArtHq: { trackKey: string; url: string | null } | null = null
let realLyrics: LyricsPayload | null = null
let currentKey = ''
let demo: DemoHandle | null = null

let ambientOn = false
/** True while Velvet itself closes the Now Playing screen (not the user closing it). */
let closingAmbientQuietly = false

// The edge lights analyse audio without playing it; don't wait for a click first.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

// Only one copy may run; launching it again just opens settings.
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) app.quit()
app.on('second-instance', () => openMain())

const webPreferences = {
  preload: join(__dirname, '../preload/index.js'),
  sandbox: true,
  contextIsolation: true
}

/** All windows load the same renderer; the URL hash picks the view. */
function loadView(win: BrowserWindow, view: 'overlay' | 'settings' | 'ambient'): void {
  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}#${view}`)
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'), { hash: view })
  }
}

function targetDisplay(): Electron.Display {
  return screen.getAllDisplays().find((d) => d.id === settings.displayId) ?? screen.getPrimaryDisplay()
}

/** Makes a window float above everything and ignore the mouse. Higher level = more on top. */
function makeOverlay(win: BrowserWindow, level: number): void {
  win.setAlwaysOnTop(true, 'screen-saver', level)
  win.setIgnoreMouseEvents(true, { forward: true })
  win.setVisibleOnAllWorkspaces(true)
}

/* ---------------- Geometry ---------------- */

/** How far the lyrics sit above the bottom of the screen (px). */
const LYRICS_MARGIN = 110
/** Thickness of each edge-light strip (px). */
const EDGE_THICKNESS = 60

/** The box the lyrics live in: bottom-centre of the chosen monitor. */
function lyricsRect(): Rect {
  const wa = targetDisplay().workArea
  const width = Math.round(Math.min(wa.width * 0.86, Math.max(640, settings.fontSizePx * 30)))
  const height = Math.round(Math.min(wa.height * 0.6, settings.fontSizePx * 7.5 + 60))
  return {
    x: Math.round(wa.x + (wa.width - width) / 2),
    y: Math.round(wa.y + wa.height - height - LYRICS_MARGIN),
    width,
    height
  }
}

/** Four strips around the full screen (over the taskbar too), relative to the display. */
function edgesGeom(): EdgesGeom {
  const { width, height } = targetDisplay().bounds
  const t = EDGE_THICKNESS
  return {
    width,
    height,
    thickness: t,
    rects: {
      top: { x: 0, y: 0, width, height: t },
      bottom: { x: 0, y: height - t, width, height: t },
      left: { x: 0, y: t, width: t, height: height - 2 * t },
      right: { x: width - t, y: t, width: t, height: height - 2 * t }
    }
  }
}

function layout(): void {
  lyricsWin?.setBounds(lyricsRect())
  const d = targetDisplay().bounds
  const g = edgesGeom()
  for (const [side, win] of edgeWins) {
    const r = g.rects[side]
    win.setBounds({ x: d.x + r.x, y: d.y + r.y, width: r.width, height: r.height })
  }
  ambientWin?.setBounds(d)
  send(lyricsWin, 'edges-geom', g)
}

/* ---------------- Windows ---------------- */

function createLyricsWindow(): BrowserWindow {
  const win = new BrowserWindow({
    ...lyricsRect(),
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    focusable: false,
    skipTaskbar: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    webPreferences
  })
  makeOverlay(win, 3)

  // The lyrics page opens the edge windows itself (window.open), so they run in the
  // same process and it can draw into them directly. Here we style and place them.
  win.webContents.setWindowOpenHandler(({ frameName }) => {
    if (!frameName.startsWith('velvet-edge-')) return { action: 'deny' }
    return {
      action: 'allow',
      overrideBrowserWindowOptions: {
        transparent: true,
        frame: false,
        resizable: false,
        movable: false,
        focusable: false,
        skipTaskbar: true,
        hasShadow: false,
        show: true,
        backgroundColor: '#00000000'
      }
    }
  })
  win.webContents.on('did-create-window', (child, { frameName }) => {
    const side = frameName.replace('velvet-edge-', '') as Side
    if (!SIDES.includes(side)) return child.close()
    edgeWins.get(side)?.destroy()
    edgeWins.set(side, child)
    makeOverlay(child, 3)
    child.on('closed', () => {
      if (edgeWins.get(side) === child) edgeWins.delete(side)
    })
    layout()
  })
  win.webContents.on('did-finish-load', () => send(win, 'edges-geom', edgesGeom()))

  loadView(win, 'overlay')
  return win
}

/**
 * The Now Playing screen is a real fullscreen app window: it has a taskbar icon,
 * you can minimise it (Esc, the button, Win+D, the taskbar) and bring it back,
 * and it shows its own big lyrics. Only the edge beams float above it.
 */
function openAmbient(): void {
  if (ambientWin && !ambientWin.isDestroyed()) {
    if (ambientWin.isMinimized()) ambientWin.restore()
    ambientWin.show()
    ambientWin.focus()
    return
  }
  const win = new BrowserWindow({
    ...targetDisplay().bounds,
    title: 'Velvet — Now Playing',
    icon: iconPath(),
    frame: false,
    fullscreen: true,
    backgroundColor: '#000000', // opaque = cheap to draw
    show: false,
    webPreferences
  })
  ambientWin = win
  win.setMenuBarVisibility(false)
  win.once('ready-to-show', () => {
    win.show()
    win.focus()
  })
  // "ambient" = the screen is actually on screen (open and not minimised).
  // Windows doesn't always send every event when a window goes fullscreen, so we
  // check on each of these and also once a second (see watchIdle).
  for (const ev of ['show', 'hide', 'minimize', 'restore', 'focus', 'enter-full-screen', 'leave-full-screen'] as const) {
    win.on(ev as 'show', refreshAmbientVisible)
  }
  win.on('closed', () => {
    if (ambientWin === win) ambientWin = null
    refreshAmbientVisible()
    // You closed it yourself (Close button, Alt+F4): quit everything, unless
    // you chose to keep Velvet running in the tray.
    if (!closingAmbientQuietly && settings.closeAction === 'quit') app.quit()
    closingAmbientQuietly = false
  })
  loadView(win, 'ambient')
}

function refreshAmbientVisible(): void {
  const w = ambientWin
  setAmbientVisible(!!w && !w.isDestroyed() && w.isVisible() && !w.isMinimized())
}

function setAmbientVisible(on: boolean): void {
  if (on === ambientOn) return
  ambientOn = on
  broadcast('ambient', ambientOn)
  tray?.rebuild()
}

/** Hotkey: open it, bring it back if minimised, or minimise it if it's in front. */
function toggleAmbient(): void {
  const w = ambientWin
  if (!w || w.isDestroyed()) return setAmbient(true)
  if (w.isMinimized() || !w.isFocused()) openAmbient()
  else w.minimize()
}

function openSettings(): void {
  if (settingsWin && !settingsWin.isDestroyed()) {
    if (settingsWin.isMinimized()) settingsWin.restore()
    settingsWin.show()
    settingsWin.focus()
    return
  }
  settingsWin = new BrowserWindow({
    width: 1020,
    height: 720,
    minWidth: 860,
    minHeight: 580,
    title: 'Velvet',
    icon: iconPath(),
    backgroundColor: '#0b0a0f',
    show: false,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0b0a0f', symbolColor: '#cfc9de', height: 44 },
    webPreferences
  })
  settingsWin.setMenuBarVisibility(false)
  settingsWin.once('ready-to-show', () => {
    settingsWin?.show()
    settingsWin?.focus()
  })
  settingsWin.on('closed', () => {
    settingsWin = null
    setDemo(false) // closing settings ends the preview
  })
  loadView(settingsWin, 'settings')
}

/* ---------------- Messaging ---------------- */

function send(win: BrowserWindow | null, channel: string, payload: unknown): void {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload)
}

function broadcast(channel: string, payload: unknown): void {
  for (const w of [lyricsWin, settingsWin, ambientWin]) send(w, channel, payload)
}

function sendStateTo(wc: WebContents): void {
  const s = demo ? demo.state() : { np: realNp, art: realArt, lyrics: realLyrics }
  wc.send('settings', settings)
  wc.send('ambient', ambientOn)
  wc.send('now-playing', s.np)
  wc.send('art', s.art)
  if (!demo && realArtHq) wc.send('art-hq', realArtHq)
  if (s.lyrics) wc.send('lyrics', s.lyrics)
  wc.send('demo', !!demo)
}

function updateSettings(patch: Partial<Settings>): void {
  const prev = settings
  settings = sanitize(patch, settings)
  saveSettings(settings)
  broadcast('settings', settings)
  tray?.rebuild()
  const geometryKeys: (keyof Settings)[] = ['displayId', 'fontSizePx']
  if (geometryKeys.some((k) => settings[k] !== prev[k])) layout()
  if (!settings.ambientEnabled) setAmbient(false)
  if (settings.startWithWindows !== prev.startWithWindows && app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: settings.startWithWindows })
  }
}

/* ---------------- Now playing, lyrics, art ---------------- */

async function onNowPlaying(np: NowPlaying): Promise<void> {
  if (np.artDataUrl && np.artDataUrl !== realArt) {
    realArt = np.artDataUrl
    if (!demo) broadcast('art', realArt)
  }
  realNp = { ...np, artDataUrl: undefined }
  if (!demo) broadcast('now-playing', realNp)

  if (!np.active || !np.title || !np.artist) return
  const key = trackKeyOf(np)
  if (key === currentKey) return

  // New track: clear old lyrics right away, then fetch the new ones.
  currentKey = key
  realLyrics = { trackKey: key, lines: null, source: 'none' }
  if (!demo) broadcast('lyrics', realLyrics)

  // High-res cover for the Now Playing screen, looked up in parallel with the lyrics.
  void fetchHqArt(key, np.title, np.artist, np.album).then((url) => {
    if (key !== currentKey) return
    realArtHq = { trackKey: key, url }
    if (!demo) broadcast('art-hq', realArtHq)
  })

  const result = await fetchLyrics(key, np.title, np.artist, np.album, np.durationSec)
  if (key !== currentKey) return // the track changed again while we were fetching
  realLyrics = result
  if (!demo) broadcast('lyrics', result)
  console.log(`[velvet] ${np.artist} – ${np.title}: ${result.lines ? `${result.lines.length} lines` : 'no synced lyrics'}`)
}

function setDemo(on: boolean): void {
  if (on && !demo) {
    demo = startDemo((np) => broadcast('now-playing', np))
    const s = demo.state()
    broadcast('art', s.art)
    broadcast('lyrics', s.lyrics)
    broadcast('now-playing', s.np)
  } else if (!on && demo) {
    demo.stop()
    demo = null
    broadcast('art', realArt)
    broadcast('now-playing', realNp)
    if (realLyrics) broadcast('lyrics', realLyrics)
    if (realArtHq) broadcast('art-hq', realArtHq)
  }
  broadcast('demo', !!demo)
}

/* ---------------- Now Playing screen ---------------- */

function setAmbient(on: boolean): void {
  if (on) {
    if (settings.ambientEnabled) openAmbient()
  } else if (ambientWin && !ambientWin.isDestroyed()) {
    closingAmbientQuietly = true // e.g. turned off in settings: don't quit the app
    ambientWin.close()
  }
}

/**
 * Every few seconds: open the Now Playing screen once you've been idle long enough
 * while music plays. It stays open until you close it (Esc, double-click,
 * Ctrl+Alt+L or the tray); moving the mouse doesn't close it.
 */
let idleTriggered = false
function watchIdle(): void {
  setInterval(() => {
    refreshAmbientVisible() // safety net so desktop lyrics never double up with the screen's
    const idleSec = powerMonitor.getSystemIdleTime()
    const playing = demo ? true : !!realNp.playing
    const idleEnough = settings.ambientIdleMin > 0 && idleSec >= settings.ambientIdleMin * 60
    // Only once per idle period, so closing it while away doesn't make it pop back.
    if (idleEnough && !idleTriggered && !ambientOn && settings.ambientEnabled && playing) {
      // Opens it, or brings it back if it was minimised.
      idleTriggered = true
      setAmbient(true)
    }
    if (idleSec < 5) idleTriggered = false
  }, 1000)
}

/** The main thing Velvet shows when you open it: the Now Playing screen (or settings if it's turned off). */
function openMain(): void {
  if (settings.ambientEnabled) openAmbient()
  else openSettings()
}

function listDisplays(): DisplayInfo[] {
  const primaryId = screen.getPrimaryDisplay().id
  return screen.getAllDisplays().map((d, i) => ({
    id: d.id,
    label: d.label || `Display ${i + 1}`,
    width: d.size.width,
    height: d.size.height,
    primary: d.id === primaryId
  }))
}

/* ---------------- Start ---------------- */

app.whenReady().then(() => {
  if (!gotLock) return
  app.setAppUserModelId('com.velvet.app') // taskbar grouping + correct icon on Windows
  const firstRun = isFirstRun()
  settings = loadSettings()

  // When the overlay asks for screen capture (getDisplayMedia), answer with the
  // primary screen + "loopback" audio = everything your PC is playing.
  // Only the audio is used; the page stops the video track immediately.
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    const [primary] = await desktopCapturer.getSources({ types: ['screen'] })
    callback({ video: primary, audio: 'loopback' })
  })

  lyricsWin = createLyricsWindow()
  tray = createTray({
    isVisible: () => settings.visible,
    toggleVisible: () => updateSettings({ visible: !settings.visible }),
    isAmbient: () => !!ambientWin && !ambientWin.isDestroyed(),
    toggleAmbient: () => (ambientWin && !ambientWin.isDestroyed() ? setAmbient(false) : setAmbient(true)),
    openMain,
    openSettings
  })

  ipcMain.on('renderer-ready', (e) => sendStateTo(e.sender))
  ipcMain.on('settings:update', (_e, patch: Partial<Settings>) => updateSettings(patch))
  ipcMain.on('demo:set', (_e, on: boolean) => setDemo(!!on))
  ipcMain.on('ambient:set', (_e, on: boolean) => setAmbient(!!on))
  ipcMain.on('ambient:minimize', () => ambientWin?.minimize())
  ipcMain.on('settings:open', () => openSettings())
  ipcMain.on('app:close', () => {
    if (settings.closeAction === 'quit') app.quit()
    else setAmbient(false)
  })
  ipcMain.handle('displays:list', () => listDisplays())

  // Ctrl+Alt+L toggles the Now Playing screen from anywhere.
  if (!globalShortcut.register(AMBIENT_HOTKEY, toggleAmbient)) {
    console.warn(`[velvet] ${AMBIENT_HOTKEY} is taken by another app`)
  }
  watchIdle()

  // Keep everything placed correctly when monitors or scaling change.
  screen.on('display-metrics-changed', layout)
  screen.on('display-added', layout)
  screen.on('display-removed', layout)

  const watcher = new NowPlayingWatcher()
  watcher.on('update', (np: NowPlaying) => void onNowPlaying(np))
  watcher.start()
  app.on('before-quit', () => watcher.stop())
  app.on('will-quit', () => globalShortcut.unregisterAll())

  if (firstRun) saveSettings(settings)
  // Opening Velvet shows the cover + lyrics + beams first; settings are one click away.
  openMain()
})

// The tray keeps the app alive; closing settings doesn't quit.
app.on('window-all-closed', () => {})
