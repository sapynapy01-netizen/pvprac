import { resolve } from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { port: 5173, strictPort: true },
  resolve: { alias: { '@shared': resolve('src/shared'), '@': resolve('src') } },
  build: { target: 'es2021', sourcemap: false, chunkSizeWarningLimit: 1500 }
})
