import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { MotionConfig } from 'motion/react'
import { Direction } from 'radix-ui'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Toaster } from '@/components/ui/toast'
import { TooltipProvider } from '@/components/ui/tooltip'

/** Everything a screen needs around it; the app and the tests share it. */
export function Providers({ client, children }: { client: QueryClient; children: ReactNode }) {
  const { i18n } = useTranslation()
  return (
    <QueryClientProvider client={client}>
      <Direction.Provider dir={i18n.dir()}>
        {/* Motion follows the system's "reduce motion": movement is dropped, fades stay short. */}
        <MotionConfig reducedMotion="user">
          <TooltipProvider delayDuration={300} skipDelayDuration={150}>
            {children}
            <Toaster />
          </TooltipProvider>
        </MotionConfig>
      </Direction.Provider>
    </QueryClientProvider>
  )
}
