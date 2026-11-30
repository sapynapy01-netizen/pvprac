import './bridge'
import '@fontsource/chakra-petch/500.css'
import '@fontsource/chakra-petch/700.css'
import '@fontsource/pixelify-sans/400.css'
import '@fontsource/pixelify-sans/700.css'
import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-sans/500.css'
import './index.css'
import { createRoot } from 'react-dom/client'
import App from './App'
import { LogWindow } from './LogWindow'

const q = new URLSearchParams(location.search)
const logId = q.get('log')
createRoot(document.getElementById('root')!).render(logId ? <LogWindow id={logId} title={q.get('title') ?? logId} /> : <App />)
