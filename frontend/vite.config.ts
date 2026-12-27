import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { loadEnv, type ProxyOptions } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

import { pwaOptions } from './src/pwa.config'

export default defineConfig(({ mode }) => {
  // In production Laravel is served from the shop's own host, so only development needs a proxy.
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const origin = env.VITE_DEV_TENANT_ORIGIN || 'http://test.optics.test'

  // The Host header picks the shop. Sanctum only starts a session when Origin/Referer is that host too,
  // so both are rewritten: left alone they would say localhost and every sign-in would be refused.
  const backend: ProxyOptions = { target: origin, changeOrigin: true, headers: { origin, referer: `${origin}/` } }

  return {
    plugins: [react(), tailwindcss(), VitePWA(pwaOptions)],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      proxy: { '/api': backend, '/sanctum': backend },
    },
    test: {
      environment: 'happy-dom',
      environmentOptions: { happyDOM: { url: 'http://test.optics.test' } },
      include: ['src/**/*.test.{ts,tsx}'],
      setupFiles: ['./src/test/setup.ts'],
    },
  }
})
