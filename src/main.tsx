import '@fontsource-variable/recursive/full.css'
import '@fontsource-variable/grenze-gotisch/wght.css'
import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import './ui/style.css'

// Une nouvelle version efface les fichiers de la précédente. Un onglet resté ouvert ne trouve alors plus l'éditeur :
// il se recharge, mais pas en boucle si le fichier manque pour une autre raison.
addEventListener('vite:preloadError', () => {
  const last = Number(sessionStorage.getItem('reloaded'))
  if (Date.now() - last < 10_000) return
  sessionStorage.setItem('reloaded', String(Date.now()))
  location.reload()
})

createRoot(document.getElementById('root')!).render(<App />)
