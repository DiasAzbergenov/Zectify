/// <reference types="vitest/config" />
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Same-origin dev proxy (docs/architecture.md §6): the backend stays on loopback.
const backend = process.env.SPECGUARD_API ?? 'http://127.0.0.1:8000'
const proxy = {
  '/api': { target: backend, changeOrigin: false, rewrite: (p: string) => p.replace(/^\/api/, '') },
}

const frames = new URL('./public/assets/dias/', import.meta.url)
const proofFrames = Object.fromEntries(readdirSync(fileURLToPath(frames))
  .filter(name => /^proof_[a-z]+[.]png$/.test(name))
  .map(name => [name.slice(0, -4), 'data:image/png;base64,' + readFileSync(new URL(name, frames)).toString('base64')]))

export default defineConfig({
  plugins: [react()],
  // Reviewers can disconnect before selecting files. Keep all proof faces in the bundle.
  define: { __DIAS_PROOF_FRAMES__: JSON.stringify(proofFrames) },
  server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true, proxy },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
  },
})
