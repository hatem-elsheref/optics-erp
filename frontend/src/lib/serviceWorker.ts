import { toast } from 'sonner'

import i18n from '@/i18n'

/** How often an open tab asks whether a new version was deployed. */
const CHECK_EVERY = 60 * 60 * 1000

/**
 * Registers the app-shell worker (production builds only). A new version downloads in the background and waits; a
 * calm toast offers to reload into it, so nothing half-typed is thrown away by a reload the person did not ask for.
 */
export async function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const { registerSW } = await import('virtual:pwa-register')
  const update = registerSW({
    onNeedRefresh() {
      toast(i18n.t('pwa.newVersion'), {
        description: i18n.t('pwa.newVersionHint'),
        duration: Infinity,
        action: { label: i18n.t('pwa.reload'), onClick: () => void update(true) },
      })
    },
    onRegisteredSW(_url, registration) {
      if (registration) window.setInterval(() => void registration.update(), CHECK_EVERY)
    },
  })
}
