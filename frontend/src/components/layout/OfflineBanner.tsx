import { WifiOffIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useTranslation } from 'react-i18next'

import { quick } from '@/lib/motion'
import { useOnline } from '@/lib/online'

/** A thin line under the header while the browser is offline: what is on screen stays, saving waits. */
export function OfflineBanner() {
  const { t } = useTranslation()
  const online = useOnline()
  return (
    <AnimatePresence initial={false}>
      {!online && (
        <motion.output
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={quick}
          className="flex items-center justify-center gap-2 overflow-hidden border-b border-warning/25 bg-warning/10 px-4 py-2 text-center text-sm font-medium text-warning print:hidden"
        >
          <WifiOffIcon aria-hidden className="size-4 shrink-0" />
          {t('pwa.offline')}
        </motion.output>
      )}
    </AnimatePresence>
  )
}
