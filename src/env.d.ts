/// <reference types="vite/client" />
declare const __APP_VERSION__: string
import type { Api } from './bridge'

declare global {
  interface Window { api: Api }
}
