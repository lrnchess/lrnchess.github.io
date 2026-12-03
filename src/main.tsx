import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './app/App.tsx'
import { loadStore } from './data/store.ts'
import './ui/tokens.css'
import './ui/base.css'
import './ui/components.css'
import './ui/salon.css'
import './ui/living.css'

// After a new release, a tab that was already open may ask for page files that no longer exist. Reload once to pick up
// the new release instead of showing a blank page; the flag stops a reload loop if the files are truly missing.
addEventListener('vite:preloadError', (event) => {
  if (sessionStorage.getItem('lrnchess:reloaded')) return
  sessionStorage.setItem('lrnchess:reloaded', '1')
  event.preventDefault()
  location.reload()
})
setTimeout(() => sessionStorage.removeItem('lrnchess:reloaded'), 10_000)

void loadStore()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => { void navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => { /* offline support is optional */ }) })
}
