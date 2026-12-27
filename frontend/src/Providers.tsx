import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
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
        <TooltipProvider delayDuration={300} skipDelayDuration={150}>
          {children}
          <Toaster />
        </TooltipProvider>
      </Direction.Provider>
    </QueryClientProvider>
  )
}
