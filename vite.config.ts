import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Relative paths, so that one build runs as an artifact, on GitHub Pages and in Electron.
export default defineConfig({
  base: './',
  worker: { format: 'es' },
  plugins: [react(), tailwind()],
  // The solver has real work to do, and the machines of GitHub are slow.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 30_000 },
})
