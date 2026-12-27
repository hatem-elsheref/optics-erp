import type { VitePWAOptions } from 'vite-plugin-pwa'

/**
 * The installable app: a manifest from the brand mark and a service worker that keeps only the app shell (the built
 * scripts, styles, fonts and icons). It never caches the API, the CSRF cookie route or files from the server: every
 * figure, every sign-in and every permission is always asked of the shop live. The worker is scoped to the host it
 * is served from, so each shop's subdomain gets its own.
 */
export const pwaOptions: Partial<VitePWAOptions> = {
  registerType: 'prompt',
  injectRegister: false,
  includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
  manifest: {
    id: '/',
    name: 'نظّارة — إدارة محل النظارات',
    short_name: 'نظّارة',
    description: 'إدارة محل النظارات: الفروع والموظفون والصلاحيات وسجل النشاط.',
    lang: 'ar',
    dir: 'rtl',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#0c111d',
    theme_color: '#0c111d',
    categories: ['business', 'productivity'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
    navigateFallback: '/index.html',
    // Server routes are never answered by the shell.
    navigateFallbackDenylist: [/^\/api\//, /^\/sanctum\//, /^\/storage\//, /^\/up$/],
    runtimeCaching: [],
    cleanupOutdatedCaches: true,
    clientsClaim: true,
  },
  devOptions: { enabled: false },
}
