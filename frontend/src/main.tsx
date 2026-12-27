import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { createQueryClient } from '@/api/queryClient'
import { App } from '@/App'
import { languageReady } from '@/i18n'
import { initAppearance } from '@/lib/appearance'
import { registerServiceWorker } from '@/lib/serviceWorker'
import { Providers } from '@/Providers'

import './index.css'

const queryClient = createQueryClient()
initAppearance()
void registerServiceWorker()

void languageReady.finally(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Providers client={queryClient}>
        <App />
      </Providers>
    </StrictMode>,
  ),
)
