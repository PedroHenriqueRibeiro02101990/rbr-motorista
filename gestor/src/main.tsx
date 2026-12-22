import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

async function iniciar() {
  // Prévia sem login (build com --mode demo): dados inventados, sem banco e sem chaves reais.
  if (import.meta.env.VITE_DEMO === 'true') await (await import('./demo/ativar')).ativarDemo()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
void iniciar()
