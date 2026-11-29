import { readFileSync } from 'fs'
import { resolve } from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [react()],
  clearScreen: false,
  server: { port: 5173, strictPort: true },
  resolve: { alias: { '@shared': resolve('src/shared'), '@': resolve('src') } },
  build: { target: 'es2021', sourcemap: false, chunkSizeWarningLimit: 1500 }
})
