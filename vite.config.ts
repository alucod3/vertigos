import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  // The CSP lives in src-tauri/tauri.conf.json (Tauri adds it to the page).
  clearScreen: false,
  server: { port: 5199, strictPort: true },
})
