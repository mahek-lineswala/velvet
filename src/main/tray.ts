// Tray icon: click it to open settings. The menu only has the essentials;
// everything else lives in the settings window.

import { Menu, Tray, app, nativeImage } from 'electron'
import { join } from 'node:path'

const resource = (name: string): string =>
  app.isPackaged ? join(process.resourcesPath, name) : join(app.getAppPath(), 'resources', name)

/** App icon (window, taskbar). */
export const iconPath = (): string => resource('icon.png')

/** Tray glyph. Electron picks tray@2x.png automatically on high-DPI screens. */
const trayIconPath = (): string => resource('tray.png')

interface TrayOptions {
  isVisible: () => boolean
  toggleVisible: () => void
  isAmbient: () => boolean
  toggleAmbient: () => void
  openMain: () => void
  openSettings: () => void
}

export function createTray(opts: TrayOptions): { tray: Tray; rebuild: () => void } {
  const tray = new Tray(nativeImage.createFromPath(trayIconPath()))
  tray.setToolTip('Velvet')

  const rebuild = (): void => {
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: 'Open Velvet', click: opts.openMain },
        { label: 'Settings…', click: opts.openSettings },
        { label: 'Show lyrics', type: 'checkbox', checked: opts.isVisible(), click: opts.toggleVisible },
        { label: 'Now Playing screen    Ctrl+Alt+L', type: 'checkbox', checked: opts.isAmbient(), click: opts.toggleAmbient },
        { type: 'separator' },
        { label: 'Quit Velvet', click: () => app.quit() }
      ])
    )
  }

  rebuild()
  tray.on('click', opts.openMain)
  return { tray, rebuild }
}
