/// <reference types="vite/client" />
import type { Api } from './bridge'

declare global {
  interface Window { api: Api }
}
