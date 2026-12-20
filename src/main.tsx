import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { StoreProvider } from './state/store.tsx'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
import { CaptureWindow } from './components/CaptureWindow.tsx'
import { PlayerWindow } from './components/PlayerWindow.tsx'
import { PrompterWindow } from './components/PrompterWindow.tsx'
import './index.css'
import { api } from './lib/api.ts'

// Errors that escape React still reach the log in Preferências → Dados → Diagnóstico.
window.addEventListener('error', (e) => { api.diag.log(String(e.error?.stack ?? e.message)).catch(() => {}) })
window.addEventListener('unhandledrejection', (e) => { api.diag.log(String(e.reason?.stack ?? e.reason)).catch(() => {}) })

// The global-shortcut capture box loads the same bundle with #capture.
const isCapture = location.hash === '#capture'
// The pop-out player loads it with #player=<id>.
const isPlayer = location.hash.startsWith('#player=')
// The teleprompter window loads it with #prompter=<script id>.
const isPrompter = location.hash.startsWith('#prompter=')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isPrompter ? <ErrorBoundary module="O teleprompter"><PrompterWindow /></ErrorBoundary> : isPlayer ? <PlayerWindow /> : isCapture ? (
      <ErrorBoundary module="A captura rápida">
        <CaptureWindow />
      </ErrorBoundary>
    ) : (
      <StoreProvider>
        <ErrorBoundary module="O VertigOS">
          <App />
        </ErrorBoundary>
      </StoreProvider>
    )}
  </StrictMode>,
)
