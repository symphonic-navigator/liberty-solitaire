import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Relative paths, so that one build runs as an artifact, on GitHub Pages and in Electron.
export default defineConfig({
  base: './',
  plugins: [react(), tailwind()],
  test: { include: ['tests/**/*.test.ts'] },
})
