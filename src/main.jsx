import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import OpenAnatomyPreview from './OpenAnatomyPreview.jsx'
import './styles.css'

const Root = window.location.pathname.includes('/open-anatomy-preview') ? OpenAnatomyPreview : App

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)

// Offline cache + install (see the service worker emitted in vite.config.js). Production only,
// so the dev server always serves fresh code.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => {}))
}
