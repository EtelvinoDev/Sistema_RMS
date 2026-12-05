import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { '/api': 'http://127.0.0.1:3001' },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/testes/preparar.js'],
    include: ['src/**/*.test.{js,jsx}'],
    restoreMocks: true,
    coverage: { provider: 'v8', include: ['src/**/*.{js,jsx}'], exclude: ['src/**/*.test.*', 'src/testes/**', 'src/main.jsx'] },
  },
})
