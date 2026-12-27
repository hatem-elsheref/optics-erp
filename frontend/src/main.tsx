import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { createQueryClient } from '@/api/queryClient'
import { App } from '@/App'
import { languageReady } from '@/i18n'
import { Providers } from '@/Providers'

import './index.css'

const queryClient = createQueryClient()

void languageReady.finally(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Providers client={queryClient}>
        <App />
      </Providers>
    </StrictMode>,
  ),
)
