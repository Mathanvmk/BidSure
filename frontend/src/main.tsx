import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './index.css'
import App from './App'

async function start() {
  if (import.meta.env.VITE_DEMO === 'true') {
    const { installDemoServer } = await import('./demo/demoServer')
    const { API_BASE_URL } = await import('./api/client')
    await installDemoServer(API_BASE_URL, './demo-data.json')
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  )
}

start()
