// Preload: the only bridge between the main process and the pages.
// Exposes a small, typed API as window.velvet (no Node access in the pages).

import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { VelvetApi } from '../shared/types'

function on<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_e: IpcRendererEvent, payload: T): void => cb(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api: VelvetApi = {
  onNowPlaying: (cb) => on('now-playing', cb),
  onLyrics: (cb) => on('lyrics', cb),
  onSettings: (cb) => on('settings', cb),
  onArt: (cb) => on('art', cb),
  onDemo: (cb) => on('demo', cb),
  onArtHq: (cb) => on('art-hq', cb),
  onAmbient: (cb) => on('ambient', cb),
  onEdgesGeom: (cb) => on('edges-geom', cb),
  ready: () => ipcRenderer.send('renderer-ready'),
  updateSettings: (patch) => ipcRenderer.send('settings:update', patch),
  listDisplays: () => ipcRenderer.invoke('displays:list'),
  setDemo: (on) => ipcRenderer.send('demo:set', on),
  setAmbient: (on) => ipcRenderer.send('ambient:set', on),
  minimizeAmbient: () => ipcRenderer.send('ambient:minimize'),
  openSettings: () => ipcRenderer.send('settings:open'),
  closeApp: () => ipcRenderer.send('app:close')
}

contextBridge.exposeInMainWorld('velvet', api)
