import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  base: './', // Works at a domain root and in a subfolder such as GitHub Pages.
  plugins: [react(), tailwindcss()],
  server: { port: 5188, strictPort: true, host: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 1600 },
})
