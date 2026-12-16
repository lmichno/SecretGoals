import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './index.css'
import App from './App'
import { initFaro } from './faro'
import { initReducedMotion } from './lib/motion'

initFaro()
initReducedMotion()

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('Brak elementu #root w index.html')
}

createRoot(rootElement).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
)
