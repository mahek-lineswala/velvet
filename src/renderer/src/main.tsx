// Renderer entry. Every window loads this page; the URL hash picks the view:
//   #overlay  → lyrics + edge-light engine (App)
//   #settings → the settings window (SettingsApp)
//   #ambient  → the full-screen Now Playing screen (AmbientApp)
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import SettingsApp from './settings/SettingsApp'
import { AmbientApp } from './components/AmbientApp'
import './styles.css'
import './settings/settings.css'

const hash = location.hash.replace('#', '')
const view = hash === 'settings' || hash === 'ambient' ? hash : 'overlay'
document.documentElement.dataset.view = view

createRoot(document.getElementById('root')!).render(
  <StrictMode>{view === 'settings' ? <SettingsApp /> : view === 'ambient' ? <AmbientApp /> : <App />}</StrictMode>
)
