import './bridge'
import './index.css'
import './nocturne.css'
import { createRoot } from 'react-dom/client'
import App from './App'
import { LogWindow } from './LogWindow'

const q = new URLSearchParams(location.search)
const logId = q.get('log')
createRoot(document.getElementById('root')!).render(logId ? <LogWindow id={logId} title={q.get('title') ?? logId} /> : <App />)
// The window is created hidden; show it once the first screen has been drawn.
if (!logId) setTimeout(() => { void window.api.appReady().catch(() => undefined) }, 60)
