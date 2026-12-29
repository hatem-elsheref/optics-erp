import { cleanup, configure } from '@testing-library/react'
import { MotionGlobalConfig } from 'motion/react'
import { toast } from 'sonner'
import { afterAll, afterEach, beforeAll } from 'vitest'

import { resetHttpState } from '@/api/http'
import i18n from '@/i18n'
import en from '@/i18n/en.json'
import { syncAppearance } from '@/lib/appearance'
import { branchStore } from '@/lib/branchStore'

import { server } from './server'

// English at hand too, so that a test never waits for its file.
i18n.addResourceBundle('en', 'translation', en)

// Motion is checked by its own test (reduced motion); elsewhere it would only make the tests wait.
MotionGlobalConfig.skipAnimations = true

// A screen's first render loads its lazy chunk; under a full parallel run that can pass the default 1 s.
configure({ asyncUtilTimeout: 3000 })

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))

afterEach(async () => {
  cleanup()
  // The toast store is global: without this a later test finds an earlier one's message.
  toast.dismiss()
  server.resetHandlers()
  resetHttpState()
  branchStore.clear()
  localStorage.clear()
  sessionStorage.clear()
  // Storage is empty again: back to the house look.
  syncAppearance()
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
  if (i18n.language !== 'ar') await i18n.changeLanguage('ar')
})

afterAll(() => server.close())
